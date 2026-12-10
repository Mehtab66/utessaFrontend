import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, Card, DataTable, Empty, Loading, Modal, PageHeader, Pill, PromptModal, Tabs, bulkResult, eachRow, useToast } from '../crm/ui'
import { tc } from './timeclockApi'
import { fmtDay, todayIn } from './tcShared'

/*
 * Phase 4: attendance points. Points are added by the system after each shift (late, left early,
 * no-show, missed clock-out), fall off after a set time, are earned back after a clean stretch, and
 * reaching a step alerts the manager and the person. Managers only excuse and adjust.
 */

const INPUT = 'mt-1 w-full rounded-[5px] border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

export const KIND = {
  LATE: { label: 'Late', tone: 'amber' },
  LEFT_EARLY: { label: 'Left early', tone: 'amber' },
  NO_SHOW: { label: 'No-show', tone: 'red' },
  MISSED_PUNCH: { label: 'Missed clock-out', tone: 'gray' },
  MANUAL: { label: 'Added by a manager', tone: 'blue' },
  EARN_BACK: { label: 'Earned back', tone: 'green' },
}

/** 0.5 → "0.5", 2.00 → "2", 0.25 → "0.25" */
const pts = (v) => String(Number((Number(v) || 0).toFixed(2)))
const signed = (v) => (Number(v) > 0 ? `+${pts(v)}` : pts(v))

/** Status of a single point in someone's record. */
function PointState({ ev }) {
  if (ev.excused) return <Pill tone="gray">Excused</Pill>
  if (!ev.counts) return <Pill tone="gray">Fell off</Pill>
  return <Pill tone="teal" dot>Counts until {fmtDay(ev.expiresOn, { month: 'short', day: 'numeric', year: 'numeric' })}</Pill>
}

function KindPill({ kind }) {
  const k = KIND[kind] || { label: kind, tone: 'gray' }
  return <Pill tone={k.tone}>{k.label}</Pill>
}

/** A line under the points: where they stand against the steps. */
function StepLine({ points, steps }) {
  if (!steps?.length) return null
  const max = Math.max(...steps.map((s) => Number(s.points)), Number(points) || 0)
  return (
    <div className="mt-3">
      <div className="relative h-2 rounded-full bg-mist-100">
        <div className="absolute inset-y-0 left-0 rounded-full bg-brand-600" style={{ width: `${Math.min(100, ((Number(points) || 0) / max) * 100)}%` }} />
        {steps.map((s) => (
          <span key={s.points} className="absolute -top-0.5 h-3 w-px bg-ink-700" style={{ left: `${(Number(s.points) / max) * 100}%` }} />
        ))}
      </div>
      <div className="relative mt-1 h-4 text-[11.5px] text-mist-600">
        {steps.map((s) => (
          <span key={s.points} className={`absolute ${Number(s.points) / max > 0.9 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${(Number(s.points) / max) * 100}%` }}>
            {pts(s.points)}
          </span>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-mist-600">{steps.map((s) => `${pts(s.points)} = ${s.label}`).join(' · ')}</p>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   One person's record (their own page, or a manager looking at someone)
   ═══════════════════════════════════════════════════════════════════════ */

export default function AttendancePage() {
  const [params] = useSearchParams()
  const userId = params.get('user') || undefined
  return <PersonRecord userId={userId} />
}

/** Opened from the team page (a manager looking at someone), or as "My attendance". */
function PersonRecord({ userId }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [excusing, setExcusing] = useState(null)
  const [adding, setAdding] = useState(false)
  const [toast, showToast] = useToast()

  const load = () => tc.attendance(userId).then(setData).catch((e) => setError(e.message))
  useEffect(() => { setData(null); setError(''); load() }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !data) return <div className="p-6"><Alert>{error}</Alert></div>
  if (!data) return <Loading label="Loading attendance…" />

  const mine = !userId
  const open = data.notices.filter((n) => !n.clearedAt)
  const toAck = data.notices.filter((n) => n.canAcknowledge && !n.clearedAt)

  async function acknowledge(n) {
    try {
      await tc.acknowledgeNotice(n.id)
      showToast('Thanks, acknowledged')
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {toast}
      <PageHeader
        eyebrow="Time clock"
        title={mine ? 'My attendance' : `Attendance: ${data.name}`}
        subtitle={`Points are added automatically after each shift and fall off after ${data.expireDays} days.`}
        actions={(
          <>
            {!mine && <Button variant="secondary" onClick={() => navigate('/app/timeclock/attendance/team')}>Back to team</Button>}
            {data.canManage && <Button onClick={() => setAdding(true)}>Add or remove points</Button>}
          </>
        )}
      />
      <Alert>{error}</Alert>
      {!data.enabled && <Alert tone="info">Attendance points are turned off for this practice.</Alert>}

      {toAck.map((n) => (
        <div key={n.id} className="flex flex-wrap items-center gap-3 rounded-[5px] border border-amber-300 bg-amber-50 px-4 py-3 text-[13.5px] text-ink-950">
          <span className="flex-1">
            You reached <b>{pts(n.stepPoints)} points: {n.label}</b>. Your manager has been told. Points fall off after {data.expireDays} days, and clean stretches earn points back.
          </span>
          <Button size="sm" onClick={() => acknowledge(n)}>I have read this</Button>
        </div>
      ))}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Points now" className="lg:col-span-2">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-[34px] font-semibold leading-none text-ink-950">{pts(data.points)}</span>
            {data.currentStep ? <Pill tone="red" dot>{data.currentStep}</Pill> : <Pill tone="green" dot>In good standing</Pill>}
          </div>
          <p className="mt-2 text-[13px] text-mist-600">
            {data.nextStep ? `${pts(Number(data.nextStep.points) - Number(data.points))} more point(s) to "${data.nextStep.label}".` : data.steps.length ? 'At the highest step.' : ''}
            {data.nextEarnBackOn && ` If nothing new happens, points start coming back on ${fmtDay(data.nextEarnBackOn, { month: 'short', day: 'numeric' })}.`}
          </p>
          <StepLine points={data.points} steps={data.steps} />
        </Card>
        <Card title="Steps reached">
          {open.length === 0 ? (
            <p className="text-[13px] text-mist-600">None right now.</p>
          ) : (
            <ul className="space-y-2 text-[13px]">
              {open.map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-2">
                  <span className="text-ink-950">{n.label} <span className="text-mist-600">({pts(n.stepPoints)})</span></span>
                  {n.acknowledgedAt ? <Pill tone="green">Read</Pill> : <Pill tone="amber">Not read yet</Pill>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Record" subtitle="The last 12 months. Excused points and points that fell off stay on the record but don't count.">
        <DataTable
          rows={data.events}
          empty={mine ? 'No attendance points. Nice work.' : 'No attendance points.'}
          selectable={data.canManage}
          columns={[
            { key: 'date', label: 'Date', render: (e) => <span className="font-semibold text-ink-950">{fmtDay(e.date)}</span> },
            { key: 'kind', label: 'What', render: (e) => <KindPill kind={e.kind} /> },
            { key: 'points', label: 'Points', align: 'right', render: (e) => <span className={`font-mono ${e.excused || !e.counts ? 'text-mist-500 line-through' : 'font-semibold'}`}>{signed(e.points)}</span> },
            { key: 'note', label: 'Details', render: (e) => (
              <span className="text-[13px]">
                {e.note}
                {e.excused && <span className="block text-mist-600">Excused by {e.excusedByName}{e.excuseNote ? `: ${e.excuseNote}` : ''}</span>}
                {!e.automatic && <span className="block text-mist-600">By {e.createdByName}</span>}
              </span>
            ) },
            { key: 'counts', label: 'Status', render: (e) => <PointState ev={e} /> },
          ]}
          actions={(rows) => (rows.every((r) => r.canExcuse) ? [{ label: 'Excuse', tone: 'primary', onClick: () => setExcusing(rows) }] : [])}
        />
      </Card>

      <ExcuseModal rows={excusing} onClose={() => setExcusing(null)} onDone={(msg) => { setExcusing(null); showToast(msg); load() }} />
      <AddPointsModal open={adding} person={adding ? { userId: data.userId, name: data.name } : null} onClose={() => setAdding(false)} onDone={(msg) => { setAdding(false); showToast(msg); load() }} />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Managers: excuse, add points
   ═══════════════════════════════════════════════════════════════════════ */

function ExcuseModal({ rows, onClose, onDone }) {
  return (
    <PromptModal
      open={Boolean(rows)}
      title={rows?.length > 1 ? `Excuse ${rows.length} points?` : 'Excuse this point?'}
      label="Why? This stays on their record, and they are told."
      required
      confirmLabel="Excuse"
      onClose={onClose}
      onConfirm={async (note) => {
        const r = await eachRow(rows, (e) => tc.excusePoint(e.id, note))
        if (r.failed && !r.ok) throw new Error(r.error)
        onDone(bulkResult('excused', r))
      }}
    />
  )
}

function AddPointsModal({ open, person, people, onClose, onDone }) {
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) {
      setForm({ userId: person?.userId || '', date: todayIn(), points: '1', note: '' })
      setError('')
    }
  }, [open, person])
  if (!open) return null
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save() {
    if (!form.userId) return setError('Choose who it is for.')
    if (!Number(form.points)) return setError('Points can’t be 0. Use a minus number to take points away.')
    if (!form.note.trim()) return setError('Say what happened. It is kept on their record.')
    setBusy(true)
    setError('')
    try {
      await tc.addPoints({ userId: form.userId, date: form.date, points: Number(form.points), note: form.note.trim() })
      onDone('Points saved')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      size="sm"
      title={person ? `Points for ${person.name}` : 'Add or remove points'}
      subtitle="Most points are added automatically. Use this for things the clock can't see."
      onClose={onClose}
      footer={(
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <div className="space-y-3">
        {!person && (
          <label className="block text-[13px] font-medium text-ink-900">
            Person
            <select className={INPUT} value={form.userId} onChange={set('userId')}>
              <option value="">Choose…</option>
              {(people || []).map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
            </select>
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[13px] font-medium text-ink-900">
            Date
            <input type="date" className={INPUT} value={form.date} max={todayIn()} onChange={set('date')} />
          </label>
          <label className="block text-[13px] font-medium text-ink-900">
            Points (minus to remove)
            <input type="number" step="0.25" min={-10} max={10} className={INPUT} value={form.points} onChange={set('points')} />
          </label>
        </div>
        <label className="block text-[13px] font-medium text-ink-900">
          What happened
          <textarea rows={3} className={INPUT} value={form.note} onChange={set('note')} />
        </label>
      </div>
    </Modal>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Team view (managers)
   ═══════════════════════════════════════════════════════════════════════ */

export function TeamAttendancePage() {
  const [params] = useSearchParams()
  const user = params.get('user')
  return user ? <PersonRecord userId={user} /> : <TeamView />
}

function TeamView() {
  const [tab, setTab] = useState('team')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(null)
  const [excusing, setExcusing] = useState(null)
  const [toast, showToast] = useToast()
  const navigate = useNavigate()

  const load = () => tc.attendanceTeam().then((d) => setData({ ...d, rows: d.rows.map((r) => ({ ...r, id: r.userId })) })).catch((e) => setError(e.message))
  useEffect(() => { load() }, [])

  const done = (msg) => { setAdding(null); setExcusing(null); showToast(msg); load() }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {toast}
      <PageHeader
        eyebrow="Time clock"
        title="Attendance"
        subtitle="Points add themselves after each shift. You only excuse what was out of someone’s hands."
        actions={data && tab === 'team' ? <Button onClick={() => setAdding({})}>Add or remove points</Button> : null}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'team', label: 'Team' },
          { value: 'recent', label: 'Last 2 weeks' },
          { value: 'rules', label: 'Rules' },
        ]}
      />
      <Alert>{error}</Alert>
      {tab === 'rules' ? <AttendanceRulesTab onSaved={load} /> : !data ? <Loading label="Loading…" /> : (
        <>
          {!data.enabled && <Alert tone="info">Attendance points are turned off. Turn them on in the Rules tab.</Alert>}
          {tab === 'team' ? (
            <Card>
              <DataTable
                rows={data.rows}
                tableKey="tc-attendance-team"
                empty="No one on the team yet."
                onRowClick={(r) => navigate(`/app/timeclock/attendance/team?user=${r.userId}`)}
                columns={[
                  { key: 'name', label: 'Person', render: (r) => (
                    <span>
                      <span className="font-semibold text-ink-950">{r.name}</span>
                      {r.roleName && <span className="block text-[12px] text-mist-600">{r.roleName}</span>}
                    </span>
                  ) },
                  { key: 'points', label: 'Points', align: 'right', render: (r) => <span className="font-mono font-semibold">{pts(r.points)}</span> },
                  { key: 'currentStep', label: 'Step', render: (r) => (
                    <span className="flex flex-wrap gap-1">
                      {r.currentStep ? <Pill tone="red" dot>{r.currentStep}</Pill> : <Pill tone="green" dot>Good standing</Pill>}
                      {r.unacknowledged && <Pill tone="amber">Not read yet</Pill>}
                    </span>
                  ) },
                  { key: 'late', label: 'Late', align: 'right' },
                  { key: 'leftEarly', label: 'Left early', align: 'right' },
                  { key: 'noShow', label: 'No-shows', align: 'right' },
                  { key: 'missedPunch', label: 'Missed clock-outs', align: 'right' },
                  { key: 'lastEventOn', label: 'Last point', render: (r) => (r.lastEventOn ? fmtDay(r.lastEventOn) : '—') },
                ]}
                actions={(rows) => [
                  ...(rows.length === 1 ? [{ label: 'Open record', onClick: () => navigate(`/app/timeclock/attendance/team?user=${rows[0].userId}`) }] : []),
                  ...(rows.length === 1 ? [{ label: 'Add or remove points', tone: 'primary', onClick: () => setAdding({ person: rows[0] }) }] : []),
                ]}
              />
            </Card>
          ) : (
            <Card subtitle={`Counted points fall off after ${data.expireDays} days.`}>
              {data.recent.length === 0 ? <Empty title="No points in the last 2 weeks" /> : (
                <DataTable
                  rows={data.recent}
                  columns={[
                    { key: 'date', label: 'Date', render: (e) => fmtDay(e.date) },
                    { key: 'userName', label: 'Person', render: (e) => <span className="font-semibold text-ink-950">{e.userName}</span> },
                    { key: 'kind', label: 'What', render: (e) => <KindPill kind={e.kind} /> },
                    { key: 'points', label: 'Points', align: 'right', render: (e) => <span className={`font-mono ${e.excused ? 'text-mist-500 line-through' : 'font-semibold'}`}>{signed(e.points)}</span> },
                    { key: 'note', label: 'Details', render: (e) => (
                      <span className="text-[13px]">
                        {e.note}
                        {e.excused && <span className="block text-mist-600">Excused by {e.excusedByName}{e.excuseNote ? `: ${e.excuseNote}` : ''}</span>}
                      </span>
                    ) },
                    { key: 'counts', label: 'Status', render: (e) => <PointState ev={e} /> },
                  ]}
                  actions={(rows) => (rows.every((r) => r.canExcuse) ? [{ label: 'Excuse', tone: 'primary', onClick: () => setExcusing(rows) }] : [])}
                />
              )}
            </Card>
          )}
        </>
      )}
      <AddPointsModal
        open={Boolean(adding)}
        person={adding?.person ? { userId: adding.person.userId, name: adding.person.name } : null}
        people={data?.rows}
        onClose={() => setAdding(null)}
        onDone={done}
      />
      <ExcuseModal rows={excusing} onClose={() => setExcusing(null)} onDone={done} />
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Rules
   ═══════════════════════════════════════════════════════════════════════ */

function AttendanceRulesTab({ onSaved }) {
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, showToast] = useToast()

  useEffect(() => {
    tc.attendanceRules().then((r) => setForm({
      ...r,
      earnBackOn: r.earnBackDays != null,
      earnBackDays: r.earnBackDays ?? 30,
      steps: r.steps.map((s) => ({ ...s })),
    })).catch((e) => setError(e.message))
  }, [])

  if (!form && !error) return <Loading label="Loading…" />
  if (!form) return null
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const check = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }))
  const setStep = (i, k) => (e) => setForm((f) => ({ ...f, steps: f.steps.map((s, j) => (j === i ? { ...s, [k]: e.target.value } : s)) }))

  async function save() {
    setBusy(true)
    setError('')
    try {
      const r = await tc.saveAttendanceRules({
        enabled: form.enabled,
        latePoints: Number(form.latePoints) || 0,
        leftEarlyPoints: Number(form.leftEarlyPoints) || 0,
        noShowPoints: Number(form.noShowPoints) || 0,
        missedPunchPoints: Number(form.missedPunchPoints) || 0,
        pointsExpireDays: Number(form.pointsExpireDays) || 90,
        earnBackDays: form.earnBackOn ? Number(form.earnBackDays) || 0 : 0,
        earnBackPoints: Number(form.earnBackPoints) || 0,
        tellStaff: form.tellStaff,
        steps: form.steps.map((s) => ({ points: Number(s.points), label: s.label })),
      })
      setForm((f) => ({ ...f, ...r, earnBackOn: r.earnBackDays != null, earnBackDays: r.earnBackDays ?? f.earnBackDays, steps: r.steps.map((s) => ({ ...s })) }))
      showToast('Rules saved')
      onSaved?.()
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  const pointRow = (k, title, hint) => (
    <label key={k} className="flex items-center justify-between gap-3 py-2 text-[13.5px] text-ink-950">
      <span>{title}<span className="block text-[12.5px] text-mist-600">{hint}</span></span>
      <input type="number" min={0} max={10} step="0.25" className={`${INPUT} mt-0 max-w-24`} value={form[k]} onChange={set(k)} />
    </label>
  )

  return (
    <div>
      {toast}
      <Alert>{error}</Alert>
      <label className="mb-4 flex items-start gap-2.5 rounded-[5px] border border-mist-200 bg-white px-4 py-3">
        <input type="checkbox" className="mt-0.5" checked={form.enabled} onChange={check('enabled')} />
        <span className="text-[13.5px] text-ink-950">
          Track attendance points
          <span className="block text-[12.5px] text-mist-600">
            Counted from {form.since ? fmtDay(form.since, { month: 'short', day: 'numeric', year: 'numeric' }) : 'today'}. Only published shifts count; approved time off and holidays never add points.
          </span>
        </span>
      </label>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Points added automatically" subtitle="0 means it is not counted. If the time is fixed later, the point is removed by itself.">
          {pointRow('latePoints', 'Late clock-in', `More than ${form.lateGraceMinutes} min after the shift starts (grace time is in Time Clock settings).`)}
          {pointRow('leftEarlyPoints', 'Left early', `Clocked out more than ${form.lateGraceMinutes} min before the shift ends.`)}
          {pointRow('noShowPoints', 'No-show', 'A scheduled shift with no clock-in.')}
          {pointRow('missedPunchPoints', 'Missed clock-out', 'The shift was closed automatically.')}
        </Card>
        <Card title="Points going away">
          <label className="flex items-center justify-between gap-3 py-2 text-[13.5px] text-ink-950">
            <span>Points fall off after<span className="block text-[12.5px] text-mist-600">Days (a rolling window).</span></span>
            <input type="number" min={7} max={730} className={`${INPUT} mt-0 max-w-24`} value={form.pointsExpireDays} onChange={set('pointsExpireDays')} />
          </label>
          <label className="flex items-start gap-2.5 py-2">
            <input type="checkbox" className="mt-0.5" checked={form.earnBackOn} onChange={check('earnBackOn')} />
            <span className="text-[13.5px] text-ink-950">
              Earn points back for good attendance
              <span className="block text-[12.5px] text-mist-600">Rewards a clean stretch with no new points.</span>
              {form.earnBackOn && (
                <span className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
                  <input type="number" min={0} max={10} step="0.25" className={`${INPUT} mt-0 max-w-20`} value={form.earnBackPoints} onChange={set('earnBackPoints')} />
                  point(s) back every
                  <input type="number" min={1} max={365} className={`${INPUT} mt-0 max-w-20`} value={form.earnBackDays} onChange={set('earnBackDays')} /> clean days
                </span>
              )}
            </span>
          </label>
          <label className="flex items-start gap-2.5 py-2">
            <input type="checkbox" className="mt-0.5" checked={form.tellStaff} onChange={check('tellStaff')} />
            <span className="text-[13.5px] text-ink-950">
              Tell the person when they reach a step
              <span className="block text-[12.5px] text-mist-600">Managers are always told. The person is asked to confirm they read it.</span>
            </span>
          </label>
        </Card>
      </div>

      <Card title="Steps" subtitle="What each level of points means at your practice. Reaching one alerts managers once." className="mt-4">
        <div className="space-y-2">
          {form.steps.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input type="number" min={0.25} max={100} step="0.25" aria-label="Points" className={`${INPUT} mt-0 max-w-24`} value={s.points} onChange={setStep(i, 'points')} />
              <span className="text-[13px] text-mist-600">points =</span>
              <input aria-label="Step name" maxLength={100} className={`${INPUT} mt-0 max-w-72`} value={s.label} onChange={setStep(i, 'label')} />
              <Button variant="secondary" size="sm" onClick={() => setForm((f) => ({ ...f, steps: f.steps.filter((_, j) => j !== i) }))}>Remove</Button>
            </div>
          ))}
          {form.steps.length < 8 && (
            <Button variant="secondary" size="sm" onClick={() => setForm((f) => ({ ...f, steps: [...f.steps, { points: '', label: '' }] }))}>Add step</Button>
          )}
        </div>
      </Card>
      <div className="mt-4 flex justify-end">
        <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save rules'}</Button>
      </div>
    </div>
  )
}
