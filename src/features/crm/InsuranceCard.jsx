import { useEffect, useRef, useState } from 'react'
import { crm } from './crmApi'
import {
  Alert, Button, Card, ConfirmModal, DetailGrid, FormModal, INPUT, Loading, Pill, fmtDate, fmtDateTime, nullify, useAsync, useDebounced,
} from './ui'

const OUTCOMES = { ACTIVE: ['green', 'Active'], INACTIVE: ['red', 'Not active'], UNCONFIRMED: ['amber', 'Could not confirm'] }
const HOLDERS = [
  { value: 'SELF', label: 'Patient' },
  { value: 'SPOUSE', label: 'Spouse' },
  { value: 'PARENT', label: 'Parent' },
  { value: 'OTHER', label: 'Other' },
]
const REASONS = { STAFF: null, ACCEPTED: 'after accepting the referral', BEFORE_VISIT: 'before the visit' }

/**
 * The patient's insurance and what the insurer says about it. On a referral, pass its id, payer and member ID.
 * verified: the old hand-made mark on the patient, shown while there is no answer from the insurer.
 */
export function InsuranceCard({ patientId, referral, verified, toast, onChanged }) {
  const referralId = referral?.id
  const { data: d, loading, error, setData } = useAsync(() => crm.insurance(patientId, referralId), [patientId, referralId])
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(false)
  const [older, setOlder] = useState(false)
  const [busy, setBusy] = useState(false)

  // The insurer may take up to two minutes
  const running = d?.checks.find((c) => c.status !== 'DONE')
  const waiting = running?.status === 'QUEUED' && running.errorText // it did not answer, the next try is later
  const every = running ? (waiting ? 30000 : 3000) : 0
  const wasRunning = useRef(false)
  useEffect(() => {
    if (!every) return undefined
    const t = setInterval(() => { if (!document.hidden) crm.insurance(patientId, referralId).then(setData).catch(() => {}) }, every)
    return () => clearInterval(t)
  }, [every, patientId, referralId, setData])
  useEffect(() => {
    if (wasRunning.current && !running) onChanged?.()
    wasRunning.current = Boolean(running)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])

  async function check(rank) {
    setBusy(true)
    try {
      setData(await crm.checkInsurance(patientId, { rank, referralId }))
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!d) return <Card title="Insurance">{loading ? <Loading /> : <Alert>{error}</Alert>}</Card>

  const latest = { PRIMARY: d.checks.find((c) => c.rank === 'PRIMARY'), SECONDARY: d.checks.find((c) => c.rank === 'SECONDARY') }
  const past = d.checks.filter((c) => c.status === 'DONE' && c !== latest.PRIMARY && c !== latest.SECONDARY)
  const differs = referral?.insurancePayer && d.primary && lower(referral.insurancePayer) !== lower(d.primary.payerName)
  return (
    <Card
      title="Insurance"
      actions={d.primary && !d.secondary && <Button size="sm" variant="ghost" onClick={() => setEditing('SECONDARY')}>Add second insurance</Button>}
    >
      <div className="space-y-4">
        {differs && <Alert tone="warn">The referral says {referral.insurancePayer}, the patient’s record says {d.primary.payerName}. Check the insurance card.</Alert>}
        {d.primary
          ? <Coverage c={d.primary} rank="PRIMARY" missing={d.missingPrimary} check={latest.PRIMARY} verified={verified} info={d} busy={busy} onEdit={setEditing} onCheck={check} />
          : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="m-0 text-[13.5px] text-mist-700">{d.selfPay ? 'The patient pays without insurance.' : 'No insurance entered.'}</p>
              <Button size="sm" variant="secondary" onClick={() => setEditing('PRIMARY')}>Add insurance</Button>
            </div>
          )}
        {d.secondary && (
          <div className="border-t border-mist-200 pt-4">
            <p className="m-0 mb-2 text-[13px] font-semibold text-navy">Second insurance</p>
            <Coverage c={d.secondary} rank="SECONDARY" missing={d.missingSecondary} check={latest.SECONDARY} info={d} busy={busy} onEdit={setEditing} onCheck={check} onRemove={() => setRemoving(true)} />
          </div>
        )}
        {past.length > 0 && (
          <div className="border-t border-mist-200 pt-2">
            <Button size="sm" variant="ghost" onClick={() => setOlder(!older)}>{older ? 'Hide earlier checks' : `Earlier checks (${past.length})`}</Button>
            {older && (
              <ul className="m-0 mt-1 list-none p-0">
                {past.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-mist-100 py-2 text-[13px] last:border-0">
                    <span className="min-w-0 text-navy">
                      {c.payerName || 'No insurance'}{c.memberId ? `, ID ${c.memberId}` : ''}
                      <span className="block text-[12px] text-mist-600">{fmtDateTime(c.finishedAt)}, {c.requestedByName}</span>
                    </span>
                    {c.testMode ? <Pill tone="gray">Test answer</Pill> : <Outcome value={c.outcome} />}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <InsuranceForm
        rank={editing}
        info={d}
        onClose={() => setEditing(null)}
        onSave={async (body) => {
          setData(await crm.saveInsurance(patientId, editing, { ...body, referralId }))
          setEditing(null)
          toast('Insurance saved')
          onChanged?.()
        }}
      />
      <ConfirmModal
        open={removing}
        title="Remove the second insurance?"
        message="Earlier checks stay in the list."
        confirmLabel="Remove"
        onClose={() => setRemoving(false)}
        onConfirm={async () => {
          setData(await crm.removeSecondInsurance(patientId, referralId))
          setRemoving(false)
          toast('Second insurance removed')
        }}
      />
    </Card>
  )
}

const lower = (s) => (s || '').trim().toLowerCase()

function Outcome({ value }) {
  const [tone, label] = OUTCOMES[value] || ['gray', 'Not checked']
  return <Pill tone={tone}>{label}</Pill>
}

/** One insurance: the details, the latest answer and the button to ask again. */
function Coverage({ c, rank, missing, check, verified, info, busy, onEdit, onCheck, onRemove }) {
  const running = check && check.status !== 'DONE'
  const answer = check?.status === 'DONE' && check.current ? check : null
  const holder = HOLDERS.find((h) => h.value === c.holder)?.label
  return (
    <div className="space-y-3">
      <DetailGrid items={[
        ['Insurance company', c.payerName],
        ['Member ID', c.memberId || 'Not entered'],
        ['Plan', (!answer?.testMode && answer?.summary?.plan) || c.planName || 'Not entered'],
        c.groupNumber && ['Group number', c.groupNumber],
        c.holder !== 'SELF' && ['Insurance belongs to', [holder, c.holderFirstName && `${c.holderFirstName} ${c.holderLastName || ''}`.trim()].filter(Boolean).join(', ')],
        ['Coverage', running ? <Pill key="r" tone="blue">Asking the insurer</Pill>
          : answer?.testMode ? <Pill key="t" tone="gray">Test answer</Pill>
          : answer ? <Outcome key="o" value={answer.outcome} />
          : <Pill key="v" tone={verified ? 'green' : 'gray'}>{verified ? 'Confirmed by staff' : 'Not checked'}</Pill>],
      ]} />
      {running && <p className="m-0 text-[13px] text-mist-700">{check.errorText || 'This can take up to two minutes. You can leave this page.'}</p>}
      {!running && check && !check.current && <p className="m-0 text-[13px] text-mist-700">The insurance was changed after the last check. Please check again.</p>}
      {answer && <Answer a={answer} />}
      {!running && info.problem && <p className="m-0 text-[13px] text-mist-700">{info.problem}</p>}
      {!running && !info.problem && missing.length > 0 && <p className="m-0 text-[13px] text-warn">To check the coverage, add: {missing.join(', ')}.</p>}
      <div className="flex flex-wrap gap-2">
        {!info.problem && (
          <Button size="sm" disabled={busy || missing.length > 0 || (running && !check.errorText)} onClick={() => onCheck(rank)}>
            {running ? (check.errorText ? 'Try now' : 'Checking…') : check ? 'Check again' : 'Check now'}
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={() => onEdit(rank)}>Edit insurance</Button>
        {onRemove && <Button size="sm" variant="ghost" onClick={onRemove}>Remove</Button>}
      </div>
    </div>
  )
}

/** What the insurer said. */
function Answer({ a }) {
  const s = a.summary
  const amounts = s ? [
    ['Copay', s.copay],
    ['Patient’s share', s.coinsurance],
    ['Deductible', s.deductible],
    ['Most the patient pays', s.outOfPocket],
  ].filter(([, rows]) => rows?.length) : []
  return (
    <div className="rounded-[5px] border border-mist-200 px-3 py-3 text-[13px]">
      {a.testMode && <p className="m-0 mb-2 font-medium text-navy">This is a made-up answer from Availity’s demo. It says nothing about this patient.{s?.plan ? ` Plan: ${s.plan}.` : ''}</p>}
      {a.errorText && <p className="m-0 mb-2 font-medium text-navy">{a.errorText}</p>}
      {s && (s.starts || s.ends) && (
        <p className="m-0 mb-2 text-navy">{[s.starts && `Covered since ${fmtDate(s.starts)}`, s.ends && `ends ${fmtDate(s.ends)}`].filter(Boolean).join(', ')}</p>
      )}
      {amounts.length > 0 && (
        <dl className="m-0 mb-2">
          {amounts.map(([title, rows]) => (
            <div key={title} className="border-b border-mist-100 py-1.5 last:border-0">
              <dt className="text-mist-700">{title}</dt>
              <dd className="m-0 space-y-1">
                {rows.map((x, i) => (
                  <p key={i} className="m-0 break-words text-mist-700">
                    <b className="mr-2 font-semibold text-navy">{x.amount.replace(/\d(?=(\d{3})+(\.|$))/g, '$&,')}</b>
                    {[x.what, x.period, x.network, x.note].filter(Boolean).join(', ')}
                  </p>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {s?.authorization?.length > 0 && <p className="m-0 mb-2 font-medium text-navy">Authorization is needed for: {s.authorization.join(', ')}</p>}
      {s?.notes?.length > 0 && <p className="m-0 mb-2 text-mist-700">{s.notes.join(' ')}</p>}
      <p className="m-0 text-[12px] text-mist-600">
        Checked {fmtDateTime(a.finishedAt)}{REASONS[a.reason] ? ` ${REASONS[a.reason]}` : ''}, {a.requestedByName}. This is not a guarantee of payment.
        Ask the insurer if you are in its network and if the visit needs authorization.
      </p>
    </div>
  )
}

function InsuranceForm({ rank, info, onClose, onSave }) {
  const c = (rank === 'SECONDARY' ? info.secondary : info.primary) || {}
  const other = (v) => v.holder !== 'SELF'
  return (
    <FormModal
      open={Boolean(rank)}
      title={rank === 'SECONDARY' ? 'Second insurance' : 'Insurance'}
      subtitle="Copy it exactly from the insurance card."
      size="md"
      onClose={onClose}
      initial={{
        payer: { name: c.payerName || '', id: c.payerId || null }, memberId: c.memberId || '', planName: c.planName || '', groupNumber: c.groupNumber || '',
        holder: c.holder || 'SELF', holderFirstName: c.holderFirstName || '', holderLastName: c.holderLastName || '', holderBirthDate: c.holderBirthDate || '',
      }}
      sections={[{
        fields: [
          {
            name: 'payer', label: 'Insurance company *', type: 'custom', span: 2,
            render: (value, onChange) => <PayerPicker value={value} onChange={onChange} list={info.mode === 'LIVE' || info.mode === 'TEST'} />,
          },
          { name: 'memberId', label: 'Member ID' },
          { name: 'groupNumber', label: 'Group number' },
          { name: 'planName', label: 'Plan' },
          { name: 'holder', label: 'Whose insurance is it?', type: 'select', noEmpty: true, options: HOLDERS },
          { name: 'holderFirstName', label: 'Their first name', show: other },
          { name: 'holderLastName', label: 'Their last name', show: other },
          { name: 'holderBirthDate', label: 'Their date of birth', type: 'date', show: other },
        ],
      }]}
      onSubmit={({ payer, ...v }) => onSave({ ...nullify(v), payerName: payer.name, payerId: payer.id })}
    />
  )
}

/** Type a name and choose the insurer from Availity's list. Typing alone works too, but then Utessa can't ask the insurer. */
function PayerPicker({ value, onChange, list }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [problem, setProblem] = useState('')
  const query = useDebounced(value.name.trim(), 350)
  const ref = useRef(null)

  useEffect(() => {
    if (!open || !list || query.length < 2) return undefined
    let alive = true
    crm.insurancePayers(query)
      .then((found) => { if (alive) { setRows(found); setProblem('') } })
      .catch((err) => { if (alive) { setRows([]); setProblem(err.message) } })
    return () => { alive = false }
  }, [open, list, query])
  useEffect(() => {
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [])

  const show = open && list && query.length >= 2
  return (
    <div className="relative" ref={ref}>
      <input
        className={INPUT}
        value={value.name}
        placeholder="e.g. Aetna"
        autoComplete="off"
        aria-label="Insurance company"
        onFocus={() => setOpen(true)}
        onChange={(e) => { onChange({ name: e.target.value, id: null }); setOpen(true) }}
      />
      {show && (
        <div className="menu-surface absolute left-0 right-0 top-full z-20 mt-1.5 max-h-56 overflow-y-auto">
          {rows.length === 0 && <p className="m-0 px-3 py-3 text-[13px] font-normal text-mist-600">{problem || 'Nothing found. Try the name on the insurance card.'}</p>}
          {rows.map((p) => (
            <button key={`${p.id}${p.name}`} type="button" className="menu-item justify-between" onClick={() => { onChange({ name: p.name, id: p.id }); setOpen(false) }}>
              <span><b className="text-navy">{p.name}</b><span className="ml-2 text-mist-600">{p.id}</span></span>
            </button>
          ))}
        </div>
      )}
      {list && (
        <span className="mt-1 block text-[11.5px] font-normal text-mist-600">
          {value.id ? `Chosen from the list, payer ID ${value.id}` : 'Choose it from the list, so Utessa can ask the insurer.'}
        </span>
      )}
    </div>
  )
}

const STATES = { NOT_NEEDED: ['gray', 'Not needed'], REQUESTED: ['amber', 'Requested'], APPROVED: ['green', 'Approved'], DENIED: ['red', 'Denied'] }

/** The insurer's permission for the visit, recorded by hand. */
export function AuthorizationCard({ r, onEdit }) {
  const [tone, label] = STATES[r.authorizationStatus] || ['gray', 'Not checked yet']
  const more = r.authorizationStatus && r.authorizationStatus !== 'NOT_NEEDED'
  const dates = [r.authorizationStartsOn && `from ${fmtDate(r.authorizationStartsOn)}`, r.authorizationExpiresOn && `until ${fmtDate(r.authorizationExpiresOn)}`].filter(Boolean).join(' ')
  // Nothing to show but the status: one line instead of an empty card
  if (!more && !r.authorizationNumber && !dates && !r.authorizationVisits && !r.authorizationProblem) {
    return <Card title="Authorization" actions={<><Pill tone={tone}>{label}</Pill>{r.open && <Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button>}</>} />
  }
  return (
    <Card title="Authorization" actions={r.open && <Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button>}>
      {r.authorizationProblem && <div className="mb-3"><Alert tone="warn">{r.authorizationProblem}.</Alert></div>}
      <DetailGrid items={[
        ['Status', <Pill key="s" tone={tone}>{label}</Pill>],
        (more || r.authorizationNumber) && ['Number', r.authorizationNumber || 'Not entered'],
        more && r.authorizationRequestedOn && ['Requested', fmtDate(r.authorizationRequestedOn)],
        (dates || r.authorizationStatus === 'APPROVED') && ['Valid', dates || 'Not entered'],
        r.authorizationVisits && ['Visits', `${r.authorizationVisitsUsed} of ${r.authorizationVisits} used`],
      ]} />
    </Card>
  )
}
