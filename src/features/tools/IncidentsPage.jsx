import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Button, Card, DataTable, DetailGrid, FilterSelect, FormModal, INPUT, PageHeader, Pill, SearchInput, SidePanel,
  Toolbar, fmtDate, fmtDateTime, fmtRelative, fromLocalInput, toLocalInput, useAsync, useCanOpen, useCrmRefs, useToast,
} from '../crm/ui'
import { workspace } from '../workspace/workspaceApi'
import { tools } from './toolsApi'

export const INCIDENT_TYPES = [
  { value: 'PATIENT_SAFETY', label: 'Patient safety event' },
  { value: 'FALL', label: 'Fall' },
  { value: 'MEDICATION', label: 'Medication error' },
  { value: 'NEEDLESTICK', label: 'Needle stick or sharps injury' },
  { value: 'STAFF_INJURY', label: 'Staff injury or illness' },
  { value: 'PRIVACY', label: 'Privacy or HIPAA breach' },
  { value: 'EQUIPMENT', label: 'Equipment problem' },
  { value: 'VIOLENCE', label: 'Workplace violence or security' },
  { value: 'COMPLAINT', label: 'Patient complaint' },
  { value: 'NEAR_MISS', label: 'Near miss (caught in time)' },
  { value: 'OTHER', label: 'Other' },
]
const SEVERITY = [
  { value: 'NONE', label: 'No harm', tone: 'gray' },
  { value: 'MINOR', label: 'Minor', tone: 'teal' },
  { value: 'MODERATE', label: 'Moderate', tone: 'amber' },
  { value: 'SEVERE', label: 'Severe', tone: 'red' },
]
const STATUS = [
  { value: 'NEW', label: 'New', tone: 'blue' },
  { value: 'REVIEWING', label: 'Reviewing', tone: 'amber' },
  { value: 'CLOSED', label: 'Closed', tone: 'green' },
]
const find = (list, v) => list.find((x) => x.value === v) || { label: v, tone: 'gray' }
const num = (n) => `INC-${String(n).padStart(4, '0')}`
const daysLeft = (d) => Math.ceil((new Date(`${d}T00:00:00`) - new Date(new Date().toDateString())) / 86400000)

function DueText({ date }) {
  if (!date) return <span className="text-mist-400">—</span>
  const left = daysLeft(date)
  const cls = left < 0 ? 'font-semibold text-danger-600' : left <= 7 ? 'font-semibold text-sun-700' : 'text-ink-950'
  return <span className={cls}>{fmtDate(date)}{left < 0 ? ' · overdue' : left <= 7 ? ` · ${left === 0 ? 'today' : `${left}d left`}` : ''}</span>
}

/** Report safety events, injuries, privacy breaches and complaints; reviewers follow them up and close them. */
export default function IncidentsPage() {
  const canOpen = useCanOpen()
  const [toast, showToast] = useToast()
  const { data, loading, error, reload } = useAsync(() => tools.incidents(), [])
  const [reporting, setReporting] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [status, setStatus] = useState('OPEN')
  const [type, setType] = useState('ALL')
  const [query, setQuery] = useState('')
  const reviewer = Boolean(data?.reviewer)
  const rows = useMemo(() => data?.rows || [], [data])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows
      .filter((r) => status === 'ALL' || (status === 'OPEN' ? r.status !== 'CLOSED' : r.status === status))
      .filter((r) => type === 'ALL' || r.type === type)
      .filter((r) => !q || `${num(r.number)} ${r.title} ${r.location || ''} ${r.reporterName || ''}`.toLowerCase().includes(q))
  }, [rows, status, type, query])
  const openCount = rows.filter((r) => r.status !== 'CLOSED').length
  const dueSoon = rows.filter((r) => r.nextDeadline && daysLeft(r.nextDeadline) <= 7).length

  const columns = [
    { key: 'number', label: 'Report', nowrap: true, render: (r) => <span className="font-mono text-[12.5px] text-mist-700">{num(r.number)}</span>, sortValue: (r) => r.number },
    {
      key: 'title',
      label: 'What happened',
      render: (r) => (
        <span className="block min-w-0">
          <b className="font-semibold text-ink-950">{r.title}</b>
          <span className="block text-[12px] text-mist-600">{find(INCIDENT_TYPES, r.type).label}{r.location ? ` · ${r.location}` : ''}</span>
        </span>
      ),
    },
    { key: 'severity', label: 'Severity', nowrap: true, render: (r) => <Pill tone={find(SEVERITY, r.severity).tone}>{find(SEVERITY, r.severity).label}</Pill>, sortValue: (r) => SEVERITY.findIndex((s) => s.value === r.severity) },
    { key: 'status', label: 'Status', nowrap: true, render: (r) => <Pill tone={find(STATUS, r.status).tone} dot>{find(STATUS, r.status).label}</Pill> },
    { key: 'occurredAt', label: 'Happened', nowrap: true, render: (r) => fmtDate(r.occurredAt), sortValue: (r) => r.occurredAt },
    reviewer && { key: 'reporterName', label: 'Reported by', render: (r) => (r.anonymous ? <span className="text-mist-500">No name</span> : r.reporterName) },
    reviewer && { key: 'assignedName', label: 'Assigned', render: (r) => r.assignedName || <span className="text-mist-400">—</span> },
    reviewer && { key: 'nextDeadline', label: 'Next deadline', nowrap: true, render: (r) => <DueText date={r.nextDeadline} />, sortValue: (r) => r.nextDeadline || '9999' },
  ].filter(Boolean)

  return (
    <div>
      {toast}
      <PageHeader
        title="Incident reports"
        subtitle={reviewer
          ? 'Safety events, injuries, privacy breaches and complaints reported by your team. Follow each one up and close it.'
          : 'Report a safety event, injury, privacy breach or complaint. Only you and the people who review reports can see it.'}
        actions={<Button onClick={() => setReporting(true)}>Report an incident</Button>}
      />
      <Alert>{error}</Alert>
      {reviewer && (openCount > 0 || dueSoon > 0) && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-sun-100 bg-sun-50 px-3.5 py-2.5 text-[13px] text-sun-700">
          <b className="font-semibold">Needs attention:</b>
          <span>{[openCount > 0 && `${openCount} open ${openCount === 1 ? 'report' : 'reports'}`, dueSoon > 0 && `${dueSoon} with a legal deadline in the next 7 days`].filter(Boolean).join(' · ')}</span>
        </div>
      )}
      <Toolbar right={<span className="text-[12.5px] text-mist-600">{filtered.length} of {rows.length}</span>}>
        <SearchInput value={query} onChange={setQuery} placeholder="Search number, title, place…" className="w-64" />
        <FilterSelect label="Status" value={status} onChange={setStatus} allLabel="All" options={[{ value: 'OPEN', label: 'Open' }, ...STATUS]} />
        <FilterSelect label="Type" value={type} onChange={setType} options={INCIDENT_TYPES} />
      </Toolbar>
      <DataTable
        loading={loading && !data}
        rows={filtered}
        columns={columns}
        onRowClick={(r) => setOpenId(r.id)}
        empty={rows.length ? 'No reports match.' : reviewer ? 'No incidents reported yet.' : "You haven't reported anything yet. Reports you file without your name don't show here."}
      />

      <ReportModal open={reporting} canPatients={canOpen('/app/crm/patients')} onClose={() => setReporting(false)} onDone={(saved) => {
        setReporting(false)
        showToast(saved.anonymous ? `Report ${num(saved.number)} sent without your name` : `Report ${num(saved.number)} sent`)
        reload()
      }}
      />
      <IncidentPanel id={openId} reviewer={reviewer} onClose={() => setOpenId(null)} onChanged={reload} showToast={showToast} />
    </div>
  )
}

function ReportModal({ open, canPatients, onClose, onDone }) {
  return (
    <FormModal
      open={open}
      size="md"
      title="Report an incident"
      subtitle="Report what happened as soon as you can, even if no one was hurt. Reporting is about fixing problems, not blame."
      submitLabel="Send report"
      initial={{ type: '', severity: 'NONE', title: '', occurredAt: toLocalInput(new Date().toISOString()), location: '', description: '', patientId: null, peopleInvolved: '', witnesses: '', immediateActions: '', anonymous: false }}
      sections={[
        { title: 'What happened', fields: [
          { name: 'type', label: 'Type *', type: 'select', required: true, options: INCIDENT_TYPES },
          { name: 'severity', label: 'How serious *', type: 'select', required: true, noEmpty: true, options: SEVERITY },
          { name: 'title', label: 'Short title *', required: true, span: 2, placeholder: 'For example: Patient slipped in the waiting room' },
          { name: 'occurredAt', label: 'When *', type: 'datetime', required: true },
          { name: 'location', label: 'Where', placeholder: 'Room, area or address' },
          { name: 'description', label: 'What happened *', type: 'textarea', required: true, rows: 5, placeholder: 'Facts only: what you saw, in order. No guesses about blame.' },
        ] },
        { title: 'People', fields: [
          canPatients && { name: 'patientId', label: 'Patient involved', type: 'patient', span: 2 },
          { name: 'peopleInvolved', label: 'Other people involved', type: 'textarea', rows: 2, placeholder: 'Staff, visitors, anyone hurt' },
          { name: 'witnesses', label: 'Witnesses', type: 'textarea', rows: 2 },
        ].filter(Boolean) },
        { title: 'Right away', fields: [
          { name: 'immediateActions', label: 'What was done right away', type: 'textarea', rows: 3, placeholder: 'First aid given, provider told, fax recalled…' },
          { name: 'anonymous', label: 'Send without my name', type: 'checkbox', hint: "Reviewers won't see who reported it. You won't be able to open the report again or add to it." },
        ] },
      ]}
      onClose={onClose}
      onSubmit={async (v) => {
        const saved = await tools.report({
          ...v,
          occurredAt: fromLocalInput(v.occurredAt),
          patientId: v.patientId || null,
        })
        onDone(saved)
      }}
    />
  )
}

function IncidentPanel({ id, reviewer, onClose, onChanged, showToast }) {
  const { team } = useCrmRefs()
  const [inc, setInc] = useState(null)
  const [form, setForm] = useState(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setInc(null)
    setErr('')
    setNote('')
    if (!id) return
    tools.incident(id).then((d) => { setInc(d); setForm(formOf(d)) }).catch((e) => setErr(e.message))
  }, [id])

  function formOf(d) {
    return {
      status: d.status, severity: d.severity, type: d.type, assignedTo: d.assignedTo || '', rootCause: d.rootCause || '',
      correctiveActions: d.correctiveActions || '', hipaaBreach: d.hipaaBreach, oshaRecordable: d.oshaRecordable,
      peopleAffected: d.peopleAffected ?? '', discoveredOn: d.discoveredOn,
    }
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function save() {
    setBusy(true)
    setErr('')
    try {
      const d = await tools.review(inc.id, {
        ...form,
        assignedTo: form.assignedTo || null,
        peopleAffected: form.peopleAffected === '' ? null : Number(form.peopleAffected),
      })
      setInc(d)
      setForm(formOf(d))
      showToast('Report saved')
      onChanged()
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function addNote() {
    if (!note.trim()) return
    try {
      const d = await tools.incidentNote(inc.id, note)
      setInc(d)
      setNote('')
    } catch (e) {
      setErr(e.message)
    }
  }

  async function followUp() {
    try {
      await workspace.createTask({
        title: `Follow up ${num(inc.number)}: ${inc.title}`.slice(0, 255),
        notes: inc.correctiveActions || inc.description,
        priority: inc.severity === 'SEVERE' ? 'URGENT' : 'HIGH',
        dueDate: inc.deadlines.map((x) => x.due).sort()[0] || null,
        assigneeUserId: inc.assignedTo || null,
      })
      showToast(inc.assignedName ? `Task added for ${inc.assignedName}` : 'Task added to My work')
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  return (
    <SidePanel
      open={Boolean(id)}
      width="w-[640px]"
      title={inc ? `${num(inc.number)} · ${inc.title}` : 'Report'}
      subtitle={inc && `${find(INCIDENT_TYPES, inc.type).label} · reported ${fmtRelative(inc.createdAt)}`}
      onClose={onClose}
      footer={reviewer && inc && (
        <>
          <Button variant="secondary" onClick={followUp}>Create follow-up task</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <Alert>{err}</Alert>
      {inc && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Pill tone={find(STATUS, inc.status).tone} dot>{find(STATUS, inc.status).label}</Pill>
            <Pill tone={find(SEVERITY, inc.severity).tone}>{find(SEVERITY, inc.severity).label}</Pill>
            {inc.hipaaBreach && <Pill tone="red">Possible HIPAA breach</Pill>}
            {inc.oshaRecordable && <Pill tone="amber">OSHA recordable</Pill>}
          </div>
          <DetailGrid items={[
            ['Happened', fmtDateTime(inc.occurredAt)],
            ['Discovered', fmtDate(inc.discoveredOn)],
            ['Where', inc.location],
            ['Reported by', inc.anonymous ? 'No name (sent anonymously)' : inc.reporterName],
            inc.patientName && ['Patient', inc.patientName],
            ['Assigned to', inc.assignedName],
            inc.closedAt && ['Closed', `${fmtDate(inc.closedAt)}${inc.closedByName ? ` by ${inc.closedByName}` : ''}`],
          ].filter(Boolean)}
          />
          <Section title="What happened" text={inc.description} />
          <Section title="Other people involved" text={inc.peopleInvolved} />
          <Section title="Witnesses" text={inc.witnesses} />
          <Section title="What was done right away" text={inc.immediateActions} />

          {inc.deadlines.length > 0 && (
            <div>
              <p className="m-0 mb-2 text-[13px] font-semibold text-ink-950">Legal deadlines</p>
              <ul className="m-0 list-none space-y-2 p-0">
                {inc.deadlines.map((d) => (
                  <li key={d.label} className="rounded-[5px] border border-mist-200 px-3 py-2">
                    <span className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                      <b className="font-semibold text-ink-950">{d.label}</b>
                      {inc.status === 'CLOSED' ? <span className="text-mist-600">{fmtDate(d.due)}</span> : <DueText date={d.due} />}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-mist-600">{d.note}</span>
                  </li>
                ))}
              </ul>
              <p className="m-0 mt-2 text-[11.5px] text-mist-500">These are general federal rules. State laws can be stricter. Check with your compliance officer.</p>
            </div>
          )}

          {reviewer && form && (
            <Card title="Review">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-[13px] font-medium text-ink-950">Status
                  <select className={INPUT} value={form.status} onChange={set('status')}>{STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
                </label>
                <label className="block text-[13px] font-medium text-ink-950">Severity
                  <select className={INPUT} value={form.severity} onChange={set('severity')}>{SEVERITY.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
                </label>
                <label className="block text-[13px] font-medium text-ink-950">Type
                  <select className={INPUT} value={form.type} onChange={set('type')}>{INCIDENT_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
                </label>
                <label className="block text-[13px] font-medium text-ink-950">Assigned to
                  <select className={INPUT} value={form.assignedTo} onChange={set('assignedTo')}>
                    <option value="">Nobody yet</option>
                    {team.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
                  </select>
                </label>
                <label className="block text-[13px] font-medium text-ink-950 sm:col-span-2">Cause
                  <textarea className={INPUT} rows={3} value={form.rootCause} onChange={set('rootCause')} placeholder="Why did it happen? Look at systems and steps, not only people." />
                </label>
                <label className="block text-[13px] font-medium text-ink-950 sm:col-span-2">What was done about it
                  <textarea className={INPUT} rows={3} value={form.correctiveActions} onChange={set('correctiveActions')} placeholder="Changes made so it doesn't happen again. Needed before closing." />
                </label>
                <label className="flex items-center gap-2 text-[13px] font-medium text-ink-950"><input type="checkbox" checked={form.hipaaBreach} onChange={set('hipaaBreach')} />Possible HIPAA breach</label>
                <label className="flex items-center gap-2 text-[13px] font-medium text-ink-950"><input type="checkbox" checked={form.oshaRecordable} onChange={set('oshaRecordable')} />OSHA recordable injury</label>
                {form.hipaaBreach && (
                  <>
                    <label className="block text-[13px] font-medium text-ink-950">Patients affected
                      <input className={INPUT} type="number" min="0" value={form.peopleAffected} onChange={set('peopleAffected')} />
                    </label>
                    <label className="block text-[13px] font-medium text-ink-950">Breach discovered on
                      <input className={INPUT} type="date" value={form.discoveredOn || ''} onChange={set('discoveredOn')} />
                    </label>
                  </>
                )}
              </div>
            </Card>
          )}

          <div>
            <p className="m-0 mb-2 text-[13px] font-semibold text-ink-950">History</p>
            <ul className="m-0 list-none space-y-2 p-0">
              {inc.updates.map((u) => (
                <li key={u.id} className="rounded-[5px] bg-mist-25 px-3 py-2 text-[13px]">
                  <span className="block text-[12px] text-mist-600">{u.authorName || 'No name'} · {fmtDateTime(u.createdAt)}</span>
                  <span className="whitespace-pre-wrap text-ink-950">{u.body}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <input className={`${INPUT} mt-0`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reviewer ? 'Add a note' : 'Add more information'} onKeyDown={(e) => e.key === 'Enter' && addNote()} />
              <Button variant="secondary" onClick={addNote} disabled={!note.trim()}>Add</Button>
            </div>
          </div>
        </div>
      )}
    </SidePanel>
  )
}

function Section({ title, text }) {
  if (!text) return null
  return (
    <div>
      <p className="m-0 mb-1 text-[13px] font-semibold text-ink-950">{title}</p>
      <p className="m-0 whitespace-pre-wrap text-[13.5px] text-ink-950">{text}</p>
    </div>
  )
}
