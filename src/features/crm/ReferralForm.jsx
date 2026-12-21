import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PRIORITIES, crm } from './crmApi'
import { DOC_FILES, isOut } from './referralShared'
import { Alert, Button, Field, SidePanel, formatPhone, nullify, useCrmRefs, useDebounced } from './ui'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const EMPTY = {
  patientId: '', patientFirstName: '', patientLastName: '', patientPhone: '', patientDateOfBirth: '', patientEmail: '',
  referralPartnerId: '', officeName: '', officeFax: '', officeEmail: '', referringProviderName: '', referringProviderNpi: '', referredToProvider: '',
  serviceRequested: '', diagnosisCodes: '', reason: '', insurancePayer: '', memberId: '', authorizationNumber: '', authorizationExpiresOn: '',
  priority: 'MEDIUM', receivedOn: '', dueOn: '', assignedUserId: '', notes: '', sourceFaxId: '',
}

/** Side panel to create a referral (outgoing or incoming, also from a received fax) or to change its details. */
export default function ReferralForm({ open, row, defaults, onClose, onSaved }) {
  const out = row ? isOut(row) : defaults?.direction === 'OUTBOUND'
  const fromFax = !row && defaults?.sourceFaxId
  const [busy, setBusy] = useState('')
  const formId = out ? 'referral-out' : 'referral-in'
  return (
    <SidePanel
      open={open}
      onClose={busy ? () => {} : onClose}
      width="w-[640px]"
      title={row ? 'Edit referral' : fromFax ? 'Create referral from fax' : out ? 'New referral' : 'Log incoming referral'}
      subtitle={row ? row.patientName
        : fromFax ? `From the fax sent by ${defaults.__faxFrom || 'an outside office'}. The fax stays attached to the referral.`
          : out ? 'Send a patient to a specialist.' : 'For referrals that came by phone, paper or walk-in.'}
      footer={
        <>
          <Button variant="secondary" disabled={Boolean(busy)} onClick={onClose}>Cancel</Button>
          {out && !row ? (
            <>
              <Button variant="secondary" type="submit" form={formId} value="draft" disabled={Boolean(busy)}>{busy === 'draft' ? 'Saving…' : 'Save draft'}</Button>
              <Button type="submit" form={formId} value="send" disabled={Boolean(busy)}>{busy === 'send' ? 'Saving…' : 'Save and send'}</Button>
            </>
          ) : <Button type="submit" form={formId} value="save" disabled={Boolean(busy)}>{busy ? 'Saving…' : 'Save'}</Button>}
        </>
      }
    >
      {open && <Form key={row?.id || 'new'} id={formId} row={row} defaults={defaults || {}} out={out} busy={busy} setBusy={setBusy} onSaved={onSaved} />}
    </SidePanel>
  )
}

/** The incoming-referral form beside an open fax. fromAi: the AI filled it, so a person confirms the check before saving. */
export function InlineReferralForm({ defaults, fromAi, onSaved }) {
  const [busy, setBusy] = useState('')
  return (
    <>
      <Form id="referral-fax" inline defaults={defaults} fromAi={fromAi} out={false} busy={busy} setBusy={setBusy} onSaved={onSaved} />
      <div className="mt-4 flex justify-end">
        <Button type="submit" form="referral-fax" value="save" disabled={Boolean(busy)}>{busy ? 'Saving…' : 'Create referral'}</Button>
      </div>
    </>
  )
}

function Form({ id, row, defaults, out, busy, setBusy, onSaved, inline = false, fromAi = false }) {
  const navigate = useNavigate()
  const { team, partners } = useCrmRefs()
  const [values, setValues] = useState(() => {
    const start = { ...EMPTY, ...(row ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, row[k] ?? ''])) : { receivedOn: today(), ...defaults }) }
    if (row) start.__patientIdLabel = row.patientName
    start.mode = row || out || start.patientId ? 'existing' : 'new'
    return start
  })
  const [error, setError] = useState('')
  const [files, setFiles] = useState({})
  const [checked, setChecked] = useState(false)
  const [required, setRequired] = useState([])
  const partner = partners.find((p) => p.id === values.referralPartnerId)
  const service = useDebounced(values.serviceRequested, 400)
  const askDocs = out && !row

  useEffect(() => {
    if (!askDocs) return undefined
    let alive = true
    crm.referralRequiredDocs({ specialty: partner?.specialty, service }).then((d) => alive && setRequired(d)).catch(() => {})
    return () => { alive = false }
  }, [askDocs, partner?.specialty, service])

  const set = (name) => (v) => setValues((prev) => ({ ...prev, [name]: v }))
  const field = (name, label, extra = {}) => (
    <Field key={name} field={{ name, label, ...extra }} value={values[name]} values={values} onChange={set(name)} team={team} partners={partners} />
  )

  function problem() {
    if (values.mode === 'existing' && !values.patientId) return 'Choose the patient.'
    if (values.mode === 'new' && (!values.patientFirstName.trim() || !values.patientPhone.trim())) return 'Enter the patient’s first name and phone.'
    const noOffice = !values.referralPartnerId && !values.officeName.trim()
    if (noOffice && out) return 'Choose the specialist’s office.'
    if (noOffice && !values.referringProviderName.trim()) return 'Enter the referring office or doctor.'
    if (out && (!values.serviceRequested.trim() || !values.reason.trim())) return 'Enter the service and the reason.'
    if (fromAi && !checked) return 'Compare the details with the fax, then tick the box.'
    return ''
  }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const action = e.nativeEvent.submitter?.value || 'save'
    const wrong = problem()
    setError(wrong)
    if (wrong) return
    setBusy(action)
    const { mode, ...rest } = values
    const body = nullify({ ...rest, direction: out ? 'OUTBOUND' : 'INBOUND' })
    if (mode === 'new') body.patientId = null
    else body.patientFirstName = null
    if (body.referralPartnerId) body.officeName = null
    try {
      const saved = row ? await crm.updateReferral(row.id, body) : await crm.createReferral(body)
      // The referral exists now; a file that fails must not look like the referral failed
      const failed = []
      for (const type of required) {
        if (!files[type]) continue
        try {
          await crm.addReferralDocument(saved.id, type, files[type])
        } catch (err) {
          failed.push(`${type}: ${err.message}`)
        }
      }
      setBusy('')
      await onSaved(saved, row ? 'Referral saved' : out ? 'Draft saved' : 'Referral logged')
      if (action === 'send' || failed.length) {
        navigate(`/app/crm/referrals/${saved.id}`, {
          state: { send: action === 'send' && !failed.length, problem: failed.length ? `Not added. ${failed.join(' ')}` : '' },
        })
      }
    } catch (err) {
      setError(err.message || 'Could not save.')
      setBusy('')
    }
  }

  const sent = out && row && row.status !== 'DRAFT'
  return (
    <form id={id} onSubmit={submit} noValidate>
      {!inline && <Alert>{error}</Alert>}
      {fromAi && <Alert tone="warn">The AI filled this form. It can make mistakes, so compare every value with the fax.</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        {!row && !out && field('mode', 'Patient', { type: 'select', noEmpty: true, options: [{ value: 'new', label: 'New patient' }, { value: 'existing', label: 'Already in Utessa' }], span: 2 })}
        {values.mode === 'existing' ? (
          field('patientId', 'Patient *', { type: 'patient', span: 2 })
        ) : (
          <>
            {field('patientFirstName', 'First name *')}
            {field('patientLastName', 'Last name')}
            {field('patientPhone', 'Phone *', { type: 'tel' })}
            {field('patientDateOfBirth', 'Date of birth', { type: 'date' })}
            {field('patientEmail', 'Email', { type: 'email', span: 2 })}
          </>
        )}
        {sent
          ? field('office', '', { type: 'info', text: `Office: ${row.referralPartnerName || row.officeName}. To use another office, wait for their answer and choose “Send to another specialist”.` })
          : field('referralPartnerId', out ? 'Specialist’s office *' : 'Referring office', { type: 'partner', emptyLabel: 'Not in the partner list', span: 2, hint: partner ? partnerLine(partner) : null })}
        {!values.referralPartnerId && field('officeName', out ? 'Office name *' : 'Office name')}
        {(!partner?.fax || values.officeFax) && field('officeFax', 'Office fax', { type: 'tel', placeholder: '(555) 555-0100' })}
        {(!partner?.email || values.officeEmail) && field('officeEmail', 'Office email', { type: 'email', hint: row?.officeEmail ? 'If you change it, the old secure link stops working.' : 'For secure links.' })}
        {out && field('referredToProvider', 'Specialist')}
        {field('referringProviderName', out ? 'Our referring doctor' : 'Referring doctor')}
        {field('referringProviderNpi', out ? 'Our doctor’s NPI' : 'Doctor’s NPI')}
        {field('serviceRequested', out ? 'Service needed *' : 'Service needed', { placeholder: 'Cardiology consult' })}
        {field('diagnosisCodes', 'Diagnosis (ICD-10)', { placeholder: 'I10' })}
        {field('reason', out ? 'Reason *' : 'Reason', { type: 'textarea' })}
        {field('insurancePayer', 'Insurance', { hint: row ? null : 'Empty: taken from the patient record.' })}
        {field('memberId', 'Member ID')}
        {field('authorizationNumber', 'Authorization number')}
        {field('authorizationExpiresOn', 'Authorization expires', { type: 'date' })}
        {field('priority', 'Priority', { type: 'select', options: PRIORITIES, noEmpty: true })}
        {field('assignedUserId', 'Owner', { type: 'member', emptyLabel: row ? 'Nobody' : 'Choose later' })}
        {!out && field('receivedOn', 'Received on', { type: 'date' })}
        {field('notes', 'Internal notes', { type: 'textarea', rows: 2, hint: 'Only your team sees these. They are never faxed.' })}
      </div>
      {askDocs && required.length > 0 && (
        <section className="mt-4 rounded-[5px] border border-mist-200 bg-mist-25 p-4">
          <h3 className="m-0 text-[13.5px] font-semibold text-ink-950">Documents</h3>
          <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">PDF, TIFF, JPG or PNG, up to 10 MB each. You can also add them later.</p>
          <div className="mt-3 grid gap-3">
            {required.map((type) => (
              <label key={type} className="grid items-center gap-1 text-[13px] font-medium text-navy sm:grid-cols-[180px_minmax(0,1fr)]">
                {type}
                <input type="file" accept={DOC_FILES} className="min-w-0 text-[12.5px] font-normal text-mist-700" onChange={(e) => setFiles((f) => ({ ...f, [type]: e.target.files[0] }))} />
              </label>
            ))}
          </div>
        </section>
      )}
      {fromAi && (
        <div className="mt-4">
          <Field field={{ name: 'checked', label: 'I compared every value with the fax', type: 'checkbox' }} value={checked} onChange={setChecked} />
        </div>
      )}
      {inline && error && <div className="mt-4"><Alert>{error}</Alert></div>}
    </form>
  )
}

function partnerLine(p) {
  return [p.specialty, p.contactName, p.fax ? `fax ${formatPhone(p.fax)}` : 'no fax number yet', p.phone && `phone ${formatPhone(p.phone)}`].filter(Boolean).join(' · ')
}
