import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { PRIORITIES, crm } from './crmApi'
import { DOC_FILES, isOut } from './referralShared'
import { Alert, Button, Field, SidePanel, formatPhone, nullify, useCrmRefs, useDebounced } from './ui'
import { normalizePersonName, personNameError } from '../../shared/validation/personName'
import { icd10Error, npiError, phoneError } from '../../shared/validation/contact'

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
  const [record, setRecord] = useState('') // what the patient record said about insurance, see INSURANCE_HINTS
  const partner = partners.find((p) => p.id === values.referralPartnerId)
  const service = useDebounced(values.serviceRequested, 400)
  const askDocs = out && !row

  useEffect(() => {
    if (!askDocs) return undefined
    let alive = true
    crm.referralRequiredDocs({ specialty: partner?.specialty, service }).then((d) => alive && setRequired(d)).catch(() => {})
    return () => { alive = false }
  }, [askDocs, partner?.specialty, service])

  // A new referral takes the insurance from the chosen patient's record; what a person typed stays.
  const patientId = !row && values.mode === 'existing' ? values.patientId : ''
  useEffect(() => {
    if (row) return undefined
    let alive = true
    setValues((prev) => withInsurance(prev, null))
    setRecord(patientId ? 'loading' : '')
    if (patientId) {
      crm.patient(patientId)
        .then((p) => {
          if (!alive) return
          setValues((prev) => withInsurance(prev, p))
          setRecord(!p.insurancePayer ? (p.coverageType === 'SELF_PAY' ? 'selfPay' : out ? 'noneOut' : 'none') : p.insuranceMemberId ? 'full' : out ? 'noMemberOut' : 'noMember')
        })
        .catch(() => alive && setRecord('failed'))
    }
    return () => { alive = false }
  }, [row, patientId, out])

  const set = (name) => (v) => setValues((prev) => ({ ...prev, [name]: v }))
  const field = (name, label, extra = {}) => (
    <Field key={name} field={{ name, label, ...extra }} value={values[name]} values={values} onChange={set(name)} team={team} partners={partners} />
  )

  function problem() {
    if (values.mode === 'existing' && !values.patientId) return 'Choose the patient.'
    if (values.mode === 'new') {
      const firstMessage = personNameError(values.patientFirstName, { required: true, label: 'First name' })
      const lastMessage = personNameError(values.patientLastName, { required: false, label: 'Last name' })
      if (firstMessage) return firstMessage
      if (lastMessage) return lastMessage
      if (!values.patientPhone.trim()) return 'Enter the patient’s phone.'
    }
    const noOffice = !values.referralPartnerId && !values.officeName.trim()
    if (noOffice && out) return 'Choose the specialist’s office.'
    if (noOffice && !values.referringProviderName.trim()) return 'Enter the referring office or doctor.'
    if (out && (!values.serviceRequested.trim() || !values.reason.trim())) return 'Enter the service and the reason.'
    if (fromAi && !checked) return 'Compare the details with the fax, then tick the box.'
    const fax = phoneError(values.officeFax, { label: 'Office fax' })
    if (fax) return fax
    const npi = npiError(values.referringProviderNpi, { label: 'NPI' })
    if (npi) return npi
    const icd = icd10Error(values.diagnosisCodes)
    if (icd) return icd
    return ''
  }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget
    // The side panel shows the message at the top, away from the buttons, so bring it into view
    const showError = (message) => {
      flushSync(() => setError(message))
      if (message && !inline) form.scrollIntoView({ block: 'start' })
    }
    const action = e.nativeEvent.submitter?.value || 'save'
    const wrong = problem()
    showError(wrong)
    if (wrong) return
    setBusy(action)
    const { mode, filled, ...rest } = values
    const body = nullify({
      ...rest,
      direction: out ? 'OUTBOUND' : 'INBOUND',
      patientFirstName: mode === 'new' ? normalizePersonName(values.patientFirstName) : rest.patientFirstName,
      patientLastName: mode === 'new' ? normalizePersonName(values.patientLastName) : rest.patientLastName,
    })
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
      showError(err.message || 'Could not save.')
      setBusy('')
    }
  }

  const doctor = (
    <>
      {field('referringProviderName', out ? 'Our referring doctor' : 'Referring doctor')}
      {field('referringProviderNpi', out ? 'Our doctor’s NPI' : 'Doctor’s NPI')}
    </>
  )
  const sent = out && row && row.status !== 'DRAFT'
  return (
    <form id={id} onSubmit={submit} noValidate className="scroll-mt-4">
      {!inline && <Alert>{error}</Alert>}
      {fromAi && <Alert tone="warn">The AI filled this form. It can make mistakes, so compare every value with the fax.</Alert>}
      <div className="grid grid-cols-1 gap-4">
        <Section title="Patient">
          {!row && !out && field('mode', 'Patient type', { type: 'select', noEmpty: true, options: [{ value: 'new', label: 'New patient' }, { value: 'existing', label: 'Already in Utessa' }], span: 2 })}
          {values.mode === 'existing' ? (
            field('patientId', 'Patient *', { type: 'patient', span: 2 })
          ) : (
            <>
              {field('patientFirstName', 'First name *', { personName: true, autoComplete: 'given-name' })}
              {field('patientLastName', 'Last name', { personName: true, autoComplete: 'family-name', hint: 'Leave blank if this person has a single legal name.' })}
              {field('patientPhone', 'Phone *', { type: 'tel' })}
              {field('patientDateOfBirth', 'Date of birth', { type: 'date' })}
              {field('patientEmail', 'Email', { type: 'email', span: 2 })}
            </>
          )}
        </Section>

        <Section title={out ? 'Refer to' : 'Referred by'} hint={out ? 'The specialist who will see the patient.' : 'The office and doctor who sent the patient.'}>
          {sent
            ? field('office', '', { type: 'info', text: `Office: ${row.referralPartnerName || row.officeName}. To use another office, wait for their answer and choose “Send to another specialist”.` })
            : field('referralPartnerId', out ? 'Specialist’s office *' : 'Referring office', { type: 'partner', emptyLabel: 'Not in the partner list', span: 2, hint: partner ? partnerLine(partner) : null })}
          {!values.referralPartnerId && field('officeName', out ? 'Office name *' : 'Office name')}
          {(!partner?.fax || values.officeFax) && field('officeFax', 'Office fax', { type: 'tel', placeholder: '(555) 555-0100' })}
          {(!partner?.email || values.officeEmail) && field('officeEmail', 'Office email', { type: 'email', hint: row?.officeEmail ? 'If you change it, the old secure link stops working.' : 'For secure links.' })}
          {out ? field('referredToProvider', 'Specialist') : doctor}
        </Section>

        {out && <Section title="Referred by" hint="The doctor in your practice who is sending the patient.">{doctor}</Section>}

        <Section title="Service and diagnosis">
          {field('serviceRequested', out ? 'Service needed *' : 'Service needed', { placeholder: 'Cardiology consult' })}
          {field('diagnosisCodes', 'Diagnosis (ICD-10)', { placeholder: 'I10' })}
          {field('reason', out ? 'Reason *' : 'Reason', { type: 'textarea' })}
          {field('priority', 'Priority', { type: 'select', options: PRIORITIES, noEmpty: true })}
        </Section>

        <Section title="Insurance and authorization" hint={row ? null : INSURANCE_HINTS[/full|noMember/.test(record) && !values.filled?.insurancePayer ? '' : record]}>
          {field('insurancePayer', 'Insurance')}
          {field('memberId', 'Member ID')}
          {field('authorizationNumber', 'Authorization number')}
          {field('authorizationExpiresOn', 'Authorization expires', { type: 'date' })}
        </Section>

        {askDocs && required.length > 0 && (
          <Section title="Documents" hint="PDF, TIFF, JPG or PNG, up to 10 MB each. You can also add them later.">
            <ul className="m-0 -my-2.5 list-none p-0 sm:col-span-2">
              {required.map((type) => <DocumentRow key={type} type={type} file={files[type]} onChange={(file) => setFiles((f) => ({ ...f, [type]: file }))} />)}
            </ul>
          </Section>
        )}

        <Section title="For your team">
          {field('assignedUserId', 'Owner', { type: 'member', emptyLabel: row ? 'Nobody' : 'Choose later' })}
          {!out && field('receivedOn', 'Received on', { type: 'date' })}
          {field('notes', 'Internal notes', { type: 'textarea', rows: 2, hint: 'Only your team sees these. They are never faxed.' })}
        </Section>
      </div>
      {fromAi && (
        <div className="mt-4">
          <Field field={{ name: 'checked', label: 'I compared every value with the fax', type: 'checkbox' }} value={checked} onChange={setChecked} />
        </div>
      )}
      {inline && error && <div className="mt-4"><Alert>{error}</Alert></div>}
    </form>
  )
}

const INSURANCE_HINTS = {
  '': 'Optional. Add an authorization only if the insurance already approved this visit.',
  loading: 'Reading the patient record…',
  full: 'Insurance filled from the patient record. Check it before you save.',
  noMember: 'The patient record has no member ID. Add it here if you have it.',
  none: 'The patient record has no insurance. Add it here if you have it.',
  noMemberOut: 'The patient record has no member ID. What you add here is also saved to the record.',
  noneOut: 'The patient record has no insurance. What you add here is also saved to the record.',
  selfPay: 'This patient is marked as self-pay. Insurance added here stays on this referral only.',
  failed: 'Could not read the patient record. Empty insurance fields are filled from it when you save.',
}

/**
 * The form values with the patient's insurance in the empty fields. `filled` remembers what came from a record,
 * so choosing another patient replaces it. A member ID is only used with its own insurance.
 */
function withInsurance(values, patient) {
  const own = (name) => (values[name] === values.filled?.[name] ? '' : values[name] || '')
  const payer = own('insurancePayer')
  const member = own('memberId')
  const recordPayer = patient?.insurancePayer || ''
  const samePayer = !payer.trim() || payer.trim().toLowerCase() === recordPayer.trim().toLowerCase()
  const filled = {}
  if (!payer.trim() && recordPayer) filled.insurancePayer = recordPayer
  if (!member.trim() && samePayer && patient?.insuranceMemberId) filled.memberId = patient.insuranceMemberId
  return { ...values, insurancePayer: payer, memberId: member, ...filled, filled }
}

/** One titled block of the form. */
function Section({ title, hint, children }) {
  return (
    <section className="min-w-0 rounded-[5px] border border-mist-200 bg-white">
      <div className="border-b border-mist-200 bg-mist-25 px-4 py-2.5">
        <h3 className="m-0 text-[13.5px] font-semibold text-ink-950">{title}</h3>
        {hint && <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">{hint}</p>}
      </div>
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">{children}</div>
    </section>
  )
}

const MAX_MB = 10

/** One document the specialist needs: its name, the chosen file under it, and Upload or Remove on the right. */
function DocumentRow({ type, file, onChange }) {
  const input = useRef(null)
  const [error, setError] = useState('')

  function pick(e) {
    const next = e.target.files[0]
    e.target.value = '' // so the same file can be chosen again after Remove
    if (!next) return
    const known = DOC_FILES.split(',').some((end) => next.name.toLowerCase().endsWith(end))
    const wrong = !known ? `“${next.name}” is not a PDF, TIFF, JPG or PNG file.`
      : next.size > MAX_MB * 1024 * 1024 ? `“${next.name}” is larger than ${MAX_MB} MB.` : ''
    setError(wrong)
    if (!wrong) onChange(next)
  }

  return (
    <li className="flex items-center justify-between gap-3 border-b border-mist-100 py-2.5 text-[13.5px] last:border-0">
      <input ref={input} type="file" accept={DOC_FILES} className="hidden" aria-label={type} onChange={pick} />
      <div className="min-w-0">
        <span className="block font-medium text-navy">{type}</span>
        {file
          ? <span className="block truncate text-[12px] text-mist-700" title={file.name}>{file.name}</span>
          : <span className="block text-[12px] text-mist-500">Not added yet</span>}
        {error && <span role="alert" className="block break-words text-[12px] text-danger-600">{error}</span>}
      </div>
      {file
        ? <Button size="sm" variant="danger" className="shrink-0" aria-label={`Remove ${type}`} onClick={() => onChange(null)}>Remove</Button>
        : <Button size="sm" variant="secondary" className="shrink-0" aria-label={`Upload ${type}`} onClick={() => input.current.click()}>Upload</Button>}
    </li>
  )
}

function partnerLine(p) {
  return [p.specialty, p.contactName, p.fax ? `fax ${formatPhone(p.fax)}` : 'no fax number yet', p.phone && `phone ${formatPhone(p.phone)}`].filter(Boolean).join(' · ')
}
