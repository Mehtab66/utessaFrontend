import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Alert, Button, ConfirmModal, DataTable, Field, FilterSelect, FormModal, Modal, PageHeader, Pill, SearchInput,
  Segmented, Toolbar, bulkResult, deleteAction, fmtDate, useToast,
} from '../crm/ui'
import { ops } from './opsApi'
import { downloadCsv } from '../crm/spreadsheet'
import PayerNames from './PayerNames'
import PrepareApplication from './PrepareApplication'
import { useAuth } from '../../shared/auth/AuthContext'
import { accessServices, isModuleEnabled } from '../../shared/security/roles'
import { US_STATES } from '../../shared/usStates'
import { DueCell, HistoryList, LinkButton, personName, personOptions, searchHit, today } from './opsShared'
import { notFutureDateError } from '../../shared/validation/contact'

/** Small icon and one-line description for each column in the + list. */
const ENROLL_COLUMN_INFO = {
  provider: ['person', 'Provider being enrolled'],
  payer: ['text', 'Insurance payer'],
  status: ['status', 'Where the enrollment is now'],
  waitingVisits: ['number', 'Booked visits that need this approval'],
  firstVisit: ['date', 'Day of the first booked visit that needs it'],
  submittedOn: ['date', 'Date the application was sent'],
  followUpOn: ['date', 'Next follow-up, red when overdue'],
  effectiveOn: ['date', 'Date the provider can bill the payer'],
  recredDue: ['date', 'Next re-credentialing date'],
  ownerName: ['person', 'Who is working it'],
}

export const ENROLL_TONE = {
  'Not started': 'gray',
  'Application submitted': 'blue',
  'In process': 'blue',
  'Additional info requested': 'red',
  Approved: 'green',
  Denied: 'red',
  'Not participating (by choice)': 'gray',
  Terminated: 'gray',
}
const OPEN = ['Application submitted', 'In process', 'Additional info requested']
const SHORT = { Approved: '✓', 'Additional info requested': '!', 'In process': '…', 'Application submitted': '…', Denied: '✕', 'Not started': '—', Terminated: '✕', 'Not participating (by choice)': '–' }

/* Most urgent first: decides which status a matrix box shows when a provider has the payer more than once */
const URGENCY = ['Additional info requested', 'Denied', 'In process', 'Application submitted', 'Not started', 'Approved', 'Terminated', 'Not participating (by choice)']
const mostUrgent = (list) => [...list].sort((a, b) => URGENCY.indexOf(a.status) - URGENCY.indexOf(b.status))[0]

/** State, group and plan: what makes two enrollments with the same payer different. */
export const enrollmentScope = (e) => [e.state, e.groupInfo, e.products].filter(Boolean).join(' · ')

const ENROLLMENT_TYPES = ['Individual, linked to group', 'Reassignment to group (CMS-855I)', 'Individual only', 'Group']

/** Shared editor for one payer enrollment (create or update, with history). */
export function EnrollmentModal({ open, record, waiting, providers, payers, statuses, onClose, onSaved, fixedStaffId, presetPayerId }) {
  const isNew = !record?.id
  const [v, setV] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [people, setPeople] = useState([])
  const [groups, setGroups] = useState([])
  useEffect(() => {
    if (!open) return
    ops.credPeople().then(setPeople).catch((e) => setError(e.message))
    ops.groups.list().then(setGroups).catch((e) => setError(e.message))
  }, [open])
  useEffect(() => {
    if (!open) return
    setError('')
    setV(record?.id ? { ...record, note: '' } : {
      staffId: fixedStaffId || '', payerId: presetPayerId || '', allPayers: false, status: 'Application submitted', submittedOn: today(),
      enrollmentType: 'Individual, linked to group', ownerUserId: '', ownerName: '', groupId: '', state: '', followUpOn: '', note: '',
    })
  }, [open, record, fixedStaffId, presetPayerId])
  const set = (k, val) => setV((p) => {
    const n = { ...p, [k]: val }
    if (k === 'status' && val === 'Approved' && !n.effectiveOn) n.effectiveOn = today()
    return n
  })
  const payer = payers.find((p) => p.id === v.payerId)

  async function save() {
    if (!v.staffId) return setError('Pick the provider.')
    if (isNew && !v.allPayers && !v.payerId) return setError('Pick a payer or “All payers”.')
    const sent = notFutureDateError(v.submittedOn, { label: 'Submitted date' })
    if (sent) return setError(sent)
    if (v.submittedOn && v.effectiveOn && v.effectiveOn < v.submittedOn) return setError('Effective date cannot be before the submitted date.')
    if (v.effectiveOn && v.recredDue && v.recredDue <= v.effectiveOn) return setError('Re-credentialing due must be after the effective date.')
    if (v.followUpOn && v.followUpOn < today() && v.followUpOn !== record?.followUpOn) return setError('Follow-up date cannot be in the past.')
    setSaving(true)
    setError('')
    try {
      const body = { ...v }
      ;['submittedOn', 'effectiveOn', 'recredDue', 'followUpOn'].forEach((k) => { if (!body[k]) body[k] = null })
      body.ownerUserId = body.ownerUserId || null
      body.groupId = body.groupId || null
      // No group any more: its name goes too. What was typed before groups existed stays.
      if (!body.groupId && record?.groupId) body.groupInfo = null
      // Nobody any more: the old name goes too. A name typed before people could be picked stays.
      if (!body.ownerUserId && record?.ownerUserId) body.ownerName = null
      if (isNew) await ops.enrollments.create(body)
      else await ops.enrollments.update(record.id, body)
      onSaved?.()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const fields = [
    ...(isNew ? [
      { name: 'staffId', label: 'Provider *', type: 'select', options: personOptions(providers), show: () => !fixedStaffId },
      { name: 'allPayers', label: 'Open a record with every active payer', type: 'checkbox' },
      { name: 'payerId', label: 'Payer *', type: 'select', options: payers.filter((p) => p.active).map((p) => ({ value: p.id, label: p.name })), show: (x) => !x.allPayers },
    ] : []),
    { name: 'status', label: 'Status *', type: 'select', noEmpty: true, options: statuses },
    {
      name: 'ownerUserId', label: 'Assigned to', type: 'select', emptyLabel: record?.ownerName && !record?.ownerUserId ? `${record.ownerName} (typed before)` : 'Nobody',
      // Someone who left or lost access stays visible until another person is picked
      options: [...people.map((p) => ({ value: p.userId, label: p.name })), ...(record?.ownerUserId && !people.some((p) => p.userId === record.ownerUserId) ? [{ value: record.ownerUserId, label: record.ownerName }] : [])],
      hint: 'Gets the reminders. With nobody assigned, the owner and compliance managers get them.',
    },
    { name: 'state', label: 'State', type: 'select', options: US_STATES },
    { name: 'enrollmentType', label: 'Enrollment type', type: 'select', options: record?.enrollmentType && !ENROLLMENT_TYPES.includes(record.enrollmentType) ? [...ENROLLMENT_TYPES, record.enrollmentType] : ENROLLMENT_TYPES },
    { name: 'products', label: 'Products / lines of business', placeholder: payer?.payerType || 'PPO, HMO, EPO' },
    { name: 'method', label: 'How submitted', placeholder: payer?.method || 'Portal, CAQH, paper' },
    {
      name: 'groupId', label: 'Group', type: 'select', emptyLabel: record?.groupInfo && !record?.groupId ? `${record.groupInfo} (typed before)` : 'No group',
      options: groups.filter((g) => g.active || g.id === record?.groupId).map((g) => ({ value: g.id, label: g.name })),
      hint: groups.length ? undefined : 'Add your groups on the Groups and locations page.',
    },
    { name: 'submittedOn', label: 'Submitted', type: 'date' },
    { name: 'reference', label: 'Application / reference #' },
    { name: 'followUpOn', label: 'Next follow-up', type: 'date' },
    { name: 'providerPin', label: 'Provider ID / PIN', show: (x) => x.status === 'Approved' },
    { name: 'effectiveOn', label: 'Effective date', type: 'date', show: (x) => x.status === 'Approved' },
    { name: 'recredDue', label: 'Re-credentialing due', type: 'date', show: (x) => x.status === 'Approved', hint: 'Left empty, it is set from the payer’s cycle.' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
    { name: 'note', label: isNew ? 'First history note' : 'Add to history', type: 'textarea', rows: 2, placeholder: 'What happened? e.g. “Payer asked for an updated COI.”' },
  ]

  return (
    <Modal
      open={open}
      size="lg"
      title={isNew ? 'Start a payer enrollment' : `${personName(providers.find((p) => p.id === v.staffId))} · ${payer?.name || ''}`}
      subtitle={isNew ? 'Pick the provider and payer, or “All payers” to open a record with every payer at once. For a payer they already have, choose another state, group or plan.' : 'Update the status as the payer responds. Each status change and note is saved to the history.'}
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-warn" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : isNew ? 'Create enrollment' : 'Save update'}</Button>
        </>
      }
    >
      {waiting && (
        <p className="m-0 mb-4 rounded-[5px] border border-sun-100 bg-sun-50 px-3.5 py-3 text-[13px] font-semibold text-sun-700">
          {waiting.visits === 1 ? '1 booked visit is' : `${waiting.visits} booked visits are`} waiting for this approval. {waiting.visits === 1 ? 'It' : 'The first'} is on {fmtDate(waiting.first)}.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.filter((f) => !f.show || f.show(v)).map((f) => (
          <Field key={f.name} field={f} value={v[f.name]} values={v} onChange={(val) => set(f.name, val)} />
        ))}
      </div>
      {!isNew && (
        <section className="mt-5">
          <h3 className="m-0 mb-2 text-[12px] font-semibold text-brand-700">History</h3>
          <HistoryList items={record.history} />
        </section>
      )}
    </Modal>
  )
}

const ENROLL_DEFAULT_COLUMNS = ['provider', 'payer', 'status', 'submittedOn', 'followUpOn', 'effectiveOn', 'recredDue', 'ownerName', 'actions']
const ENROLL_COLUMN_TABS = [
  { key: 'details', label: 'Enrollment details', caption: 'Provider, payer, status and dates' },
  { key: 'more', label: 'Application', caption: 'How it was submitted, IDs and the latest update' },
]

export default function InsuranceCredentialingPage() {
  const [params] = useSearchParams()
  const [view, setView] = useState(params.get('view') === 'list' ? 'list' : 'matrix')
  // Extra help, so the page works without it. Off without Patient Access: no columns, normal order
  const [waiting, setWaiting] = useState(null)
  // Insurance names are on patient records, so there is nothing to match without Patient Access
  const withPatients = isModuleEnabled(accessServices(useAuth().user), 'crm')
  const [providers, setProviders] = useState([])
  const [payers, setPayers] = useState([])
  const [rows, setRows] = useState([])
  const [statuses, setStatuses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [fPayer, setFPayer] = useState('ALL')
  const [fStatus, setFStatus] = useState('ALL')
  const [fOwner, setFOwner] = useState('ALL')
  const [editing, setEditing] = useState(null)
  const [preparing, setPreparing] = useState(null)
  const [several, setSeveral] = useState(null) // { staffId, payerId }: a matrix box with more than one enrollment
  const [payerForm, setPayerForm] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [toast, showToast] = useToast()

  async function load() {
    setLoading(true)
    ops.waitingVisits().then(setWaiting).catch(() => setWaiting(null))
    try {
      const [p, py, en, opt] = await Promise.all([ops.providers(), ops.payers.list(), ops.enrollments.list(), ops.credOptions()])
      setProviders(p.filter((m) => m.status !== 'INACTIVE'))
      setPayers(py)
      setRows(en)
      setStatuses(opt.enrollmentStatuses)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const provById = useMemo(() => Object.fromEntries(providers.map((m) => [m.id, m])), [providers])
  const payerById = useMemo(() => Object.fromEntries(payers.map((p) => [p.id, p])), [payers])
  const owners = useMemo(() => [...new Set(rows.map((r) => r.ownerName).filter(Boolean))].sort(), [rows])
  const now = today()

  /* Search: every detail of an enrollment, its payer and its history, and every date (as shown or as written) */
  const enrollHit = (r) => {
    const m = provById[r.staffId]
    const p = payerById[r.payerId]
    return searchHit(q, [
      personName(m), m?.specialty, p?.name, p?.shortName, p?.payerType, r.status, r.enrollmentType, r.products, r.state, r.reference,
      r.providerPin, r.groupInfo, r.ownerName, r.notes, ...(r.history || []).flatMap((h) => [h.status, h.note]),
    ], [r.submittedOn, r.followUpOn, r.effectiveOn, r.recredDue])
  }

  const waits = waiting?.applications || {}
  const list = rows.filter((r) => {
    const m = provById[r.staffId]
    if (!m) return false
    if (!enrollHit(r)) return false
    if (fPayer !== 'ALL' && r.payerId !== fPayer) return false
    if (fStatus !== 'ALL' && r.status !== fStatus) return false
    if (fOwner !== 'ALL' && (r.ownerName || '') !== fOwner) return false
    return true
  }).map((r) => ({
    ...r, provider: personName(provById[r.staffId]), payer: payerById[r.payerId]?.shortName || '',
    waitingVisits: waits[r.id]?.visits, firstVisit: waits[r.id]?.first,
  }))
  // What to do first: most waiting visits, then the earliest visit. The rest keeps its order
  if (waiting?.on) list.sort((a, b) => (b.waitingVisits || 0) - (a.waitingVisits || 0) || (a.firstVisit || '').localeCompare(b.firstVisit || ''))

  // Grid: a provider shows when their own name / specialty matches, or any of their enrollments does
  const matrixProviders = providers.filter((m) => searchHit(q, [personName(m), m.specialty]) || rows.some((r) => r.staffId === m.id && enrollHit(r)))
  const payerList = payers.filter((p) => searchHit(q, [p.name, p.shortName, p.payerType, p.method, p.notes, p.typicalDays && `${p.typicalDays} days`, p.recredMonths && `${p.recredMonths} months`]))
  // Matrix columns: active payers marked "Show in matrix"; picking one payer in the filter shows it either way
  const activePayers = payers.filter((p) => p.active && (fPayer === 'ALL' ? p.showInMatrix !== false : p.id === fPayer))
  const hiddenPayers = payers.filter((p) => p.active && p.showInMatrix === false)
  const cell = (staffId, payerId) => rows.filter((r) => r.staffId === staffId && r.payerId === payerId)

  const listColumns = [
    { key: 'provider', label: 'Provider', locked: true, render: (r) => <b className="font-semibold">{r.provider}</b> },
    { key: 'payer', label: 'Payer' },
    { key: 'status', label: 'Status', render: (r) => <Pill tone={ENROLL_TONE[r.status]} dot>{r.status}</Pill> },
    ...(waiting?.on ? [
      { key: 'waitingVisits', label: 'Waiting visits', render: (r) => (r.waitingVisits ? <Pill tone="amber">{r.waitingVisits}</Pill> : '—'), sortValue: (r) => r.waitingVisits || 0 },
      { key: 'firstVisit', label: 'First visit', nowrap: true, render: (r) => fmtDate(r.firstVisit) },
    ] : []),
    { key: 'submittedOn', label: 'Submitted', render: (r) => fmtDate(r.submittedOn) },
    { key: 'followUpOn', label: 'Follow-up', render: (r) => (r.followUpOn ? <span className={r.followUpOn < now && OPEN.includes(r.status) ? 'font-semibold text-danger-600' : ''}>{fmtDate(r.followUpOn)}</span> : '—') },
    { key: 'effectiveOn', label: 'Effective', render: (r) => fmtDate(r.effectiveOn) },
    { key: 'recredDue', label: 'Re-credentialing', render: (r) => <DueCell date={r.recredDue} /> },
    { key: 'ownerName', label: 'Assigned to' },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'specialty', label: 'Specialty', desc: 'Provider’s specialty', render: (r) => provById[r.staffId]?.specialty },
    { key: 'payerName', label: 'Payer full name', desc: 'Full name of the payer', render: (r) => payerById[r.payerId]?.name },
    { key: 'payerType', label: 'Payer type', desc: 'Medicare, Medicaid, commercial…', type: 'status', render: (r) => payerById[r.payerId]?.payerType },
    { key: 'enrollmentType', label: 'Enrollment type', desc: 'Individual, group or reassignment', tab: 'more' },
    { key: 'state', label: 'State', desc: 'State of this enrollment', tab: 'more' },
    { key: 'products', label: 'Products', desc: 'Lines of business', tab: 'more' },
    { key: 'method', label: 'How submitted', desc: 'Portal, CAQH or paper', tab: 'more' },
    { key: 'groupInfo', label: 'Group', desc: 'The practice group it is for', tab: 'more' },
    { key: 'reference', label: 'Reference #', desc: 'Application or reference number', type: 'number', tab: 'more' },
    { key: 'providerPin', label: 'Provider ID / PIN', desc: 'ID the payer gave the provider', type: 'number', tab: 'more' },
    { key: 'lastNote', label: 'Last update', desc: 'Latest history note', tab: 'more', render: (r) => r.history?.[r.history.length - 1]?.note },
  ]
  const done = (verb) => (r) => { showToast(bulkResult(verb, r), r.failed ? 'error' : undefined); load() }
  const enrollActions = (sel) => [
    sel.length === 1 && { label: 'Open', tone: 'primary', onClick: () => setEditing(sel[0]) },
    sel.length === 1 && { label: 'Prepare application', onClick: () => setPreparing(sel[0]) },
    deleteAction(sel, { one: 'enrollment', many: 'enrollments', message: 'This removes the enrollment records and their history.', remove: (r) => ops.enrollments.remove(r.id), after: done('deleted') }),
  ]
  const payerActions = (sel) => [
    sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => setPayerForm(sel[0]) },
    deleteAction(sel, {
      one: sel[0].name, many: 'payers',
      message: sel.length === 1 ? 'This also removes every enrollment record with this payer.' : 'This also removes every enrollment record with these payers.',
      remove: (p) => ops.payers.remove(p.id), after: done('deleted'),
    }),
  ]

  function exportList() {
    const d = (r, k) => r[k] || ''
    downloadCsv(`enrollments-${now}.csv`, [
      ['Provider', 'Payer', 'State', 'Group', 'Products', 'Status', 'Enrollment type', 'How submitted', 'Submitted', 'Reference #', 'Follow-up', 'Effective', 'Provider ID / PIN', 'Re-credentialing', 'Assigned to', 'Last update'],
      ...list.map((r) => [r.provider, payerById[r.payerId]?.name, ...['state', 'groupInfo', 'products', 'status', 'enrollmentType', 'method', 'submittedOn', 'reference', 'followUpOn', 'effectiveOn', 'providerPin', 'recredDue', 'ownerName'].map((k) => d(r, k)), r.history?.[r.history.length - 1]?.note]),
    ])
  }

  const payerColumns = [
    { key: 'name', label: 'Payer', render: (p) => <b className="font-semibold">{p.name}</b> },
    { key: 'shortName', label: 'Short name' },
    { key: 'payerType', label: 'Type' },
    { key: 'method', label: 'How to enroll' },
    { key: 'typicalDays', label: 'Typical days', render: (p) => (p.typicalDays ? `${p.typicalDays} days` : '—') },
    { key: 'recredMonths', label: 'Re-credential every', render: (p) => (p.recredMonths ? `${p.recredMonths} months` : '—') },
    { key: 'enrolled', label: 'Approved providers', render: (p) => rows.filter((r) => r.payerId === p.id && r.status === 'Approved').length },
    { key: 'active', label: 'Active', render: (p) => (p.active ? 'Yes' : 'No') },
    { key: 'showInMatrix', label: 'In matrix', render: (p) => (!p.active ? '—' : p.showInMatrix !== false ? 'Yes' : 'No') },
  ]

  return (
    <div>
      <PageHeader
        title="Insurance credentialing"
        subtitle="Payer enrollment for every provider: what was submitted, what the payer asked for, when it was approved and when re-credentialing is due."
        actions={
          <>
            {view === 'payers' && <Button variant="secondary" onClick={() => setPayerForm({})}>Add payer</Button>}
            {view === 'list' && <Button variant="secondary" onClick={exportList} disabled={!list.length}>Export</Button>}
            <Button onClick={() => setEditing({})}>Start enrollment</Button>
          </>
        }
      />
      <Alert>{error}</Alert>
      <Toolbar right={<Segmented value={view} onChange={setView} options={[{ value: 'matrix', label: 'By provider and payer' }, { value: 'list', label: 'Enrollment list' }, { value: 'payers', label: 'Payers' }, ...(withPatients ? [{ value: 'names', label: 'Names to match' }] : [])]} />}>
        <SearchInput value={q} onChange={setQ} placeholder={view === 'payers' ? 'Search payer, type or how to enroll…' : view === 'names' ? 'Search insurance name or payer…' : 'Search provider, payer, status, reference, date…'} />
        {view !== 'payers' && view !== 'names' && (
          <>
            <FilterSelect label="Payer" value={fPayer} onChange={setFPayer} allLabel="Any payer" allCount={rows.length} options={payers.map((p) => ({ value: p.id, label: p.shortName, count: rows.filter((r) => r.payerId === p.id).length }))} />
            {view === 'list' && <FilterSelect label="Status" value={fStatus} onChange={setFStatus} allLabel="Any status" allCount={rows.length} options={statuses.map((s) => ({ value: s, label: s, count: rows.filter((r) => r.status === s).length }))} />}
            {view === 'list' && owners.length > 0 && <FilterSelect label="Assigned to" value={fOwner} onChange={setFOwner} allLabel="Anyone" allCount={rows.length} options={owners.map((o) => ({ value: o, label: o, count: rows.filter((r) => (r.ownerName || '') === o).length }))} />}
          </>
        )}
      </Toolbar>

      {view === 'matrix' && (
        <div className="overflow-hidden rounded-[5px] border border-mist-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-mist-25">
                  <th className="sticky left-0 whitespace-nowrap border-b border-mist-200 bg-mist-25 px-3 py-2.5 text-[12px] font-semibold text-mist-600">Provider</th>
                  {activePayers.map((p) => (
                    <th key={p.id} className="whitespace-nowrap border-b border-mist-200 px-2 py-2.5 text-center text-[12px] font-semibold text-mist-600" title={p.name}>{p.shortName}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!loading && matrixProviders.length === 0 && (
                  <tr><td colSpan={activePayers.length + 1} className="px-3 py-10 text-center text-sm text-mist-700">{providers.length ? 'No providers match this search.' : 'No providers yet. Register providers on the Providers page.'}</td></tr>
                )}
                {matrixProviders.map((m) => (
                  <tr key={m.id} className="hover:bg-mist-25">
                    <td className="sticky left-0 whitespace-nowrap border-b border-mist-100 bg-white px-3 py-2.5 text-[13.5px] font-semibold text-ink-950">{personName(m)}</td>
                    {activePayers.map((p) => {
                      const all = cell(m.id, p.id)
                      const r = mostUrgent(all)
                      return (
                        <td key={p.id} className="border-b border-mist-100 px-1.5 py-2 text-center">
                          <button
                            type="button"
                            title={all.length > 1 ? `${p.name}: ${all.length} enrollments, most urgent: ${r.status}` : r ? `${p.name}: ${r.status}${waits[r.id] ? `. Waiting visits: ${waits[r.id].visits}` : ''}` : `Start ${p.name} enrollment`}
                            onClick={() => (all.length > 1 ? setSeveral({ staffId: m.id, payerId: p.id }) : setEditing(r || { __new: true, staffId: m.id, payerId: p.id }))}
                            className="inline-flex min-w-9 items-center justify-center gap-1"
                          >
                            {r ? <Pill tone={ENROLL_TONE[r.status]}>{SHORT[r.status] || '·'}</Pill> : <span className="rounded-md px-2 py-1 text-[12px] font-semibold text-mist-300 hover:bg-brand-50 hover:text-brand-700">+</span>}
                            {all.length > 1 && <span className="text-[11.5px] font-semibold text-mist-600">{all.length}</span>}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {fPayer === 'ALL' && hiddenPayers.length > 0 && (
            <div className="border-t border-mist-200 px-3 py-2 text-[12px] text-mist-600">
              {hiddenPayers.length} hidden: {hiddenPayers.map((p) => p.shortName).join(', ')} ·{' '}
              <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setView('payers')}>Manage in Payers</button>
            </div>
          )}
        </div>
      )}
      {view === 'list' && <DataTable columns={listColumns} actions={enrollActions} tableKey="payers" columnInfo={ENROLL_COLUMN_INFO} defaultColumns={waiting?.on ? ENROLL_DEFAULT_COLUMNS.toSpliced(3, 0, 'waitingVisits', 'firstVisit') : ENROLL_DEFAULT_COLUMNS} columnTabs={ENROLL_COLUMN_TABS} rows={list} loading={loading} empty={rows.length ? 'No enrollments match this search or these filters.' : 'No enrollments yet. Start one with “Start enrollment”.'} />}
      {view === 'payers' && <DataTable columns={payerColumns} actions={payerActions} rows={payerList} loading={loading} empty={payers.length ? 'No payers match this search.' : 'No payers yet.'} />}

      {view === 'names' && <PayerNames payers={payers} q={q} showToast={showToast} />}

      <Modal
        open={Boolean(several)}
        size="md"
        title={several ? `${personName(provById[several.staffId])} · ${payerById[several.payerId]?.name || ''}` : ''}
        subtitle="Enrollments by state, group and plan."
        onClose={() => setSeveral(null)}
        footer={<Button onClick={() => { setEditing({ __new: true, ...several }); setSeveral(null) }}>Add another</Button>}
      >
        <ul className="m-0 list-none divide-y divide-mist-100 p-0">
          {several && cell(several.staffId, several.payerId).map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-2.5 text-[13.5px]">
              <span className="min-w-0 flex-1 text-ink-950">{enrollmentScope(e) || 'No state, group or plan'}</span>
              <Pill tone={ENROLL_TONE[e.status]} dot>{e.status}</Pill>
              <LinkButton onClick={() => { setEditing(e); setSeveral(null) }}>Open</LinkButton>
            </li>
          ))}
        </ul>
      </Modal>
      {preparing && <PrepareApplication enrollment={preparing} payer={payerById[preparing.payerId]} name={preparing.provider} showToast={showToast} onChanged={load} onClose={() => setPreparing(null)} />}
      <EnrollmentModal
        open={Boolean(editing)}
        record={editing?.__new ? null : editing}
        waiting={waits[editing?.id]}
        fixedStaffId={editing?.__new ? editing.staffId : undefined}
        presetPayerId={editing?.__new ? editing.payerId : undefined}
        providers={providers}
        payers={editing?.__new ? payers.filter((p) => p.id === editing.payerId) : payers}
        statuses={statuses}
        onClose={() => setEditing(null)}
        onSaved={() => { showToast('Enrollment saved'); load() }}
      />
      <FormModal
        open={Boolean(payerForm)}
        title={payerForm?.id ? 'Edit payer' : 'Add a payer'}
        size="md"
        initial={payerForm?.id ? { ...payerForm, showInMatrix: payerForm.showInMatrix !== false } : { active: true, showInMatrix: true, recredMonths: 36, typicalDays: 60 }}
        sections={[{
          fields: [
            { name: 'name', label: 'Payer name *', required: true, span: 2 },
            { name: 'shortName', label: 'Short name *', required: true },
            { name: 'payerType', label: 'Type', type: 'select', options: ['Medicare', 'Medicaid', 'Commercial', 'Medicare Advantage', 'Medicaid managed care', 'Military', 'Marketplace', 'Workers comp', 'Other'] },
            { name: 'method', label: 'How to enroll', span: 2, placeholder: 'e.g. Availity + CAQH ProView' },
            { name: 'typicalDays', label: 'Typical days to approval', type: 'number', min: 1, max: 365, minMessage: 'Typical days to approval must be at least 1.', maxMessage: 'Typical days to approval cannot be more than 365.' },
            { name: 'recredMonths', label: 'Re-credential every (months)', type: 'number', min: 1, max: 120, minMessage: 'Re-credential months must be at least 1.', maxMessage: 'Re-credential months cannot be more than 120.' },
            { name: 'active', label: 'Active payer', type: 'checkbox', hint: 'Can be used for new enrollments' },
            { name: 'showInMatrix', label: 'Show in matrix', type: 'checkbox', hint: 'Gives this payer a column in the matrix', disabled: (v) => !v.active },
          ],
        }]}
        extraFooter={payerForm?.id ? <Button variant="danger" className="mr-auto" onClick={() => { setConfirm({ payer: payerForm }); setPayerForm(null) }}>Delete</Button> : null}
        onClose={() => setPayerForm(null)}
        onSubmit={async (v) => {
          const body = { ...v, typicalDays: v.typicalDays === '' ? null : v.typicalDays, recredMonths: v.recredMonths === '' ? null : v.recredMonths }
          if (payerForm.id) await ops.payers.update(payerForm.id, body)
          else await ops.payers.create(body)
          setPayerForm(null)
          showToast('Payer saved')
          load()
        }}
      />
      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.payer ? 'Delete payer?' : 'Delete enrollment?'}
        message={confirm?.payer ? `This removes ${confirm.payer.name} and every enrollment record with it.` : 'This removes the enrollment record and its history.'}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (confirm.payer) await ops.payers.remove(confirm.payer.id)
          else await ops.enrollments.remove(confirm.id)
          setConfirm(null)
          showToast('Deleted')
          load()
        }}
      />
      {toast}
    </div>
  )
}
