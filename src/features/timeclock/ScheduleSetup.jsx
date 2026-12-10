import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, DataTable, Loading, Modal, bulkResult, deleteAction, useToast } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { tc } from './timeclockApi'
import { fmtDay, fmtMins } from './tcShared'

const INPUT = 'mt-1 w-full rounded-[5px] border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']]
const DAY_NAME = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday', 7: 'Sunday' }

/** "09:00:00" → "9:00 AM". */
export function fmtTime(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

function daysText(list) {
  const s = [...list].sort().join(',')
  if (s === '1,2,3,4,5') return 'Mon – Fri'
  if (s === '1,2,3,4,5,6,7') return 'Every day'
  if (s === '6,7') return 'Weekends'
  return list.map((d) => DAYS.find((x) => x[0] === d)?.[1]).join(', ')
}

/* ── Repeating shifts ──────────────────────────────────────────────── */

export function PatternsTab() {
  const [data, setData] = useState(null)
  const [people, setPeople] = useState([])
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [toast, showToast] = useToast()

  const load = useCallback(async () => {
    try {
      const [d, s] = await Promise.all([tc.patterns(), tc.schedule({})])
      setData(d)
      setPeople(s.people || [])
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load repeating shifts.')
    }
  }, [])
  useEffect(() => { load() }, [load])

  if (!data && !error) return <Loading label="Loading…" />
  return (
    <div>
      {toast}
      <Alert>{error}</Alert>
      <Card
        title="Repeating shifts"
        subtitle={`Set someone's regular hours once. Their shifts are added ${data?.weeksAhead || 2} weeks ahead and kept filled, skipping company holidays and approved time off.${data && !data.publishRightAway ? ' New shifts wait as drafts until you publish.' : ''}`}
        actions={<Button size="sm" onClick={() => setEditing({})}><Icon name="plus" className="h-4 w-4" /> Add repeating shift</Button>}
      >
        <DataTable
          rows={data?.patterns || []}
          empty="No repeating shifts yet. Add one for each person's regular hours."
          onRowClick={(r) => setEditing(r)}
          columns={[
            { key: 'userName', label: 'Person', render: (r) => <b className="text-ink-950">{r.userName}</b> },
            { key: 'weekdays', label: 'Days', render: (r) => daysText(r.weekdays) },
            { key: 'startTime', label: 'Time', render: (r) => `${fmtTime(r.startTime)} – ${fmtTime(r.endTime)} (${fmtMins(r.minutes)})` },
            { key: 'everyWeeks', label: 'Repeats', render: (r) => (r.everyWeeks === 1 ? 'Every week' : `Every ${r.everyWeeks} weeks`) },
            { key: 'startsOn', label: 'Runs', render: (r) => `${fmtDay(r.startsOn, { month: 'short', day: 'numeric', year: 'numeric' })}${r.endsOn ? ` – ${fmtDay(r.endsOn, { month: 'short', day: 'numeric', year: 'numeric' })}` : ' onwards'}` },
            { key: 'generatedUntil', label: 'On the schedule until', render: (r) => (r.generatedUntil ? fmtDay(r.generatedUntil) : '—') },
          ]}
          actions={(rows) => [deleteAction(rows, {
            one: 'repeating shift',
            many: 'repeating shifts',
            message: 'Its upcoming shifts are taken off the schedule too (except ones you changed by hand).',
            remove: (r) => tc.deletePattern(r.id),
            after: (res) => { showToast(bulkResult('deleted', res), res.failed ? 'error' : undefined); load() },
          })]}
        />
      </Card>
      {editing && <PatternModal pattern={editing.id ? editing : null} people={people} onClose={() => setEditing(null)} onSaved={(msg) => { setEditing(null); showToast(msg); load() }} />}
    </div>
  )
}

function PatternModal({ pattern, people, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    userId: pattern?.userId || people[0]?.userId || '',
    weekdays: pattern?.weekdays || [1, 2, 3, 4, 5],
    startTime: pattern?.startTime?.slice(0, 5) || '09:00',
    endTime: pattern?.endTime?.slice(0, 5) || '17:00',
    everyWeeks: pattern?.everyWeeks || 1,
    startsOn: pattern?.startsOn || '',
    endsOn: pattern?.endsOn || '',
    note: pattern?.note || '',
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const toggle = (d) => setForm((f) => ({ ...f, weekdays: f.weekdays.includes(d) ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d].sort() }))

  async function save() {
    setBusy(true)
    setError('')
    const body = { ...form, everyWeeks: Number(form.everyWeeks), startsOn: form.startsOn || null, endsOn: form.endsOn || null }
    try {
      if (pattern) await tc.updatePattern(pattern.id, body)
      else await tc.createPattern(body)
      onSaved(pattern ? 'Repeating shift updated. Upcoming shifts were rebuilt.' : 'Repeating shift added. Shifts are on the schedule.')
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      size="md"
      onClose={onClose}
      title={pattern ? 'Change repeating shift' : 'Add a repeating shift'}
      subtitle={pattern ? 'Upcoming shifts are rebuilt. Ones you changed by hand stay as they are.' : 'For example "Maria, Mon – Fri, 8:00 AM – 4:30 PM".'}
      footer={(
        <>
          {error && <p className="mr-auto max-w-[55%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Person
          <select className={INPUT} value={form.userId} onChange={set('userId')}>
            {people.map((p) => <option key={p.userId} value={p.userId}>{p.name} · {p.roleName}</option>)}
          </select>
        </label>
        <div className="sm:col-span-2">
          <p className="m-0 text-[13px] font-medium text-ink-900">Days</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {DAYS.map(([d, label]) => (
              <button key={d} type="button" onClick={() => toggle(d)}
                className={`min-w-11 rounded-[5px] border px-2.5 py-1.5 text-[12.5px] font-semibold ${form.weekdays.includes(d) ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-mist-300 bg-white text-ink-900 hover:bg-mist-25'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <label className="text-[13px] font-medium text-ink-900">Starts<input type="time" className={INPUT} value={form.startTime} onChange={set('startTime')} /></label>
        <label className="text-[13px] font-medium text-ink-900">
          Ends<input type="time" className={INPUT} value={form.endTime} onChange={set('endTime')} />
          {form.endTime <= form.startTime && <span className="mt-1 block text-[12px] text-mist-600">Ends the next day</span>}
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Repeats
          <select className={INPUT} value={form.everyWeeks} onChange={set('everyWeeks')}>
            <option value={1}>Every week</option>
            <option value={2}>Every 2 weeks</option>
            <option value={3}>Every 3 weeks</option>
            <option value={4}>Every 4 weeks</option>
          </select>
        </label>
        <label className="text-[13px] font-medium text-ink-900">Note <span className="font-normal text-mist-500">(optional)</span><input className={INPUT} value={form.note} onChange={set('note')} maxLength={500} placeholder="Front desk" /></label>
        <label className="text-[13px] font-medium text-ink-900">First day <span className="font-normal text-mist-500">(blank = today)</span><input type="date" className={INPUT} value={form.startsOn} onChange={set('startsOn')} /></label>
        <label className="text-[13px] font-medium text-ink-900">Last day <span className="font-normal text-mist-500">(optional)</span><input type="date" className={INPUT} value={form.endsOn} onChange={set('endsOn')} /></label>
      </div>
    </Modal>
  )
}

/* ── Availability ──────────────────────────────────────────────────── */

export function AvailabilityTab({ manager }) {
  const [rows, setRows] = useState(null)
  const [people, setPeople] = useState([])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [toast, showToast] = useToast()

  const load = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([tc.availability(), manager ? tc.schedule({}) : Promise.resolve(null)])
      setRows(a)
      setPeople(s?.people || [])
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load availability.')
    }
  }, [manager])
  useEffect(() => { load() }, [load])

  if (!rows && !error) return <Loading label="Loading…" />
  return (
    <div>
      {toast}
      <Alert>{error}</Alert>
      <Card
        title={manager ? 'When people can’t work' : 'When I can’t work'}
        subtitle={manager
          ? 'Staff add these themselves. The schedule warns about shifts at these times, and open shifts aren’t offered to them.'
          : 'Add the regular times you can’t work. Your manager sees them, and you won’t be asked to pick up shifts at those times.'}
        actions={<Button size="sm" onClick={() => setAdding(true)}><Icon name="plus" className="h-4 w-4" /> Add a time</Button>}
      >
        <DataTable
          rows={rows || []}
          empty={manager ? 'Nobody has added times they can’t work.' : 'You haven’t added any times. You can be scheduled any time.'}
          columns={[
            ...(manager ? [{ key: 'userName', label: 'Person', render: (r) => <b className="text-ink-950">{r.userName}</b> }] : []),
            { key: 'weekday', label: 'Day', render: (r) => `${DAY_NAME[r.weekday]}s` },
            { key: 'startTime', label: 'Time', render: (r) => (r.startTime ? `${fmtTime(r.startTime)} – ${fmtTime(r.endTime)}` : 'All day') },
            { key: 'note', label: 'Note', render: (r) => r.note || '—' },
          ]}
          actions={(sel) => [deleteAction(sel, {
            one: 'time',
            many: 'times',
            message: 'Shifts can be planned at this time again.',
            remove: (r) => tc.deleteAvailability(r.id),
            after: (res) => { showToast(bulkResult('deleted', res), res.failed ? 'error' : undefined); load() },
          })]}
        />
      </Card>
      {adding && <AvailabilityModal manager={manager} people={people} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); showToast('Saved'); load() }} />}
    </div>
  )
}

function AvailabilityModal({ manager, people, onClose, onSaved }) {
  const [form, setForm] = useState({ userId: '', weekday: 1, allDay: true, startTime: '08:00', endTime: '12:00', note: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  async function save() {
    setBusy(true)
    setError('')
    try {
      await tc.addAvailability({
        userId: manager && form.userId ? form.userId : null,
        weekday: Number(form.weekday),
        startTime: form.allDay ? null : form.startTime,
        endTime: form.allDay ? null : form.endTime,
        note: form.note,
      })
      onSaved()
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title="Add a time someone can’t work"
      footer={(
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <div className="grid gap-3">
        {manager && (
          <label className="text-[13px] font-medium text-ink-900">
            Person
            <select className={INPUT} value={form.userId} onChange={set('userId')}>
              <option value="">Me</option>
              {people.map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
            </select>
          </label>
        )}
        <label className="text-[13px] font-medium text-ink-900">
          Every
          <select className={INPUT} value={form.weekday} onChange={set('weekday')}>
            {DAYS.map(([d]) => <option key={d} value={d}>{DAY_NAME[d]}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[13px] text-ink-900">
          <input type="checkbox" checked={form.allDay} onChange={(e) => setForm((f) => ({ ...f, allDay: e.target.checked }))} /> All day
        </label>
        {!form.allDay && (
          <div className="grid grid-cols-2 gap-3">
            <label className="text-[13px] font-medium text-ink-900">From<input type="time" className={INPUT} value={form.startTime} onChange={set('startTime')} /></label>
            <label className="text-[13px] font-medium text-ink-900">To<input type="time" className={INPUT} value={form.endTime} onChange={set('endTime')} /></label>
          </div>
        )}
        <label className="text-[13px] font-medium text-ink-900">Note <span className="font-normal text-mist-500">(optional)</span><input className={INPUT} value={form.note} onChange={set('note')} maxLength={300} placeholder="School run" /></label>
      </div>
    </Modal>
  )
}

/* ── Rules ─────────────────────────────────────────────────────────── */

export function ScheduleRulesTab() {
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, showToast] = useToast()

  useEffect(() => {
    tc.scheduleRules().then((r) => setForm({
      ...r, minRestHours: r.minRestHours ?? '', appointmentsPerStaff: r.appointmentsPerStaff ?? '',
      restOn: r.minRestHours != null, apptsOn: r.appointmentsPerStaff != null,
    })).catch((e) => setError(e.message))
  }, [])

  if (!form && !error) return <Loading label="Loading…" />
  if (!form) return <Alert>{error}</Alert>
  const check = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }))
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save() {
    setBusy(true)
    setError('')
    try {
      await tc.saveScheduleRules({
        weeksAhead: Number(form.weeksAhead),
        publishPatternShifts: form.publishPatternShifts,
        autoApproveTrades: form.autoApproveTrades,
        openShiftOnTimeOff: form.openShiftOnTimeOff,
        minRestHours: form.restOn ? Number(form.minRestHours) || null : null,
        appointmentsPerStaff: form.apptsOn ? Number(form.appointmentsPerStaff) || null : null,
      })
      showToast('Rules saved')
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  const row = ({ k, title, hint, children }) => (
    <label key={k} className="flex items-start gap-2.5 py-2">
      <input type="checkbox" className="mt-0.5" checked={Boolean(form[k])} onChange={check(k)} />
      <span className="text-[13.5px] text-ink-950">
        {title}
        <span className="block text-[12.5px] text-mist-600">{hint}</span>
        {form[k] && children}
      </span>
    </label>
  )

  return (
    <div>
      {toast}
      <Alert>{error}</Alert>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Filling the schedule" subtitle="So you don’t build each week by hand.">
          <label className="block py-2 text-[13.5px] text-ink-950">
            Keep repeating shifts on the schedule this many weeks ahead
            <input type="number" min={1} max={12} className={`${INPUT} max-w-28`} value={form.weeksAhead} onChange={set('weeksAhead')} />
          </label>
          {row({ k: "publishPatternShifts", title: "Publish repeating shifts right away", hint: "Off: they wait as drafts until you publish the week." })}
          {row({ k: "openShiftOnTimeOff", title: "Turn shifts into open shifts when time off is approved", hint: "The people who can work it are asked to pick it up." })}
        </Card>
        <Card title="Swaps and checks" subtitle="Managers only see what needs a decision.">
          {row({ k: "autoApproveTrades", title: "Approve pick-ups and swaps that pass every check", hint: "No overlap, time off, availability, overtime, rest, role or license problem. Anything else waits for a manager, with the reason." })}
          {row({ k: "restOn", title: "Need rest between shifts", hint: "Warn when someone has too little time off between two shifts.", children: (
            <span className="mt-1 flex items-center gap-2 text-[13px]">At least <input type="number" min={1} max={24} className={`${INPUT} mt-0 max-w-20`} value={form.minRestHours} onChange={set('minRestHours')} /> hours</span>
          ) })}
          {row({ k: "apptsOn", title: "Staff by appointments", hint: "Compare booked appointments with people on shift each day.", children: (
            <span className="mt-1 flex items-center gap-2 text-[13px]">One person per <input type="number" min={1} max={200} className={`${INPUT} mt-0 max-w-20`} value={form.appointmentsPerStaff} onChange={set('appointmentsPerStaff')} /> appointments</span>
          ) })}
        </Card>
      </div>
      <div className="mt-4 flex justify-end">
        <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save rules'}</Button>
      </div>
    </div>
  )
}
