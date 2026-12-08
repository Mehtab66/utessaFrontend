import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, ConfirmModal, Loading, Modal, PageHeader, SearchInput, Toolbar, useToast } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { tc } from './timeclockApi'
import { addDays, fmtClock, fmtDay, fmtMins, fmtRange, matchSearch, todayIn, zonedIso, zonedParts } from './tcShared'

const INPUT = 'mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

/** Monday-first (or the practice's workweek start) week containing a date. */
function weekStartOf(date, weekStart) {
  const order = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const back = (dow - order.indexOf(weekStart || 'MONDAY') + 7) % 7
  return addDays(date, -back)
}

/**
 * The weekly schedule. Managers plan shifts for everyone (click a day to add one, click a shift to change
 * it, copy last week); everyone else sees their own shifts.
 */
export default function SchedulePage() {
  const [settings, setSettings] = useState(null)
  const [week, setWeek] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null) // { shift? , userId?, date? }
  const [copying, setCopying] = useState(false)
  const [toast, showToast] = useToast()
  const tz = settings?.timezone

  useEffect(() => {
    tc.settings().then((s) => {
      setSettings(s)
      setWeek(weekStartOf(todayIn(s.timezone), s.weekStart))
    }).catch((e) => setError(e.message || 'Could not load the schedule.'))
  }, [])

  const load = useCallback(async () => {
    if (!week) return
    try {
      setData(await tc.schedule({ from: week, to: addDays(week, 6) }))
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load the schedule.')
    }
  }, [week])
  useEffect(() => { load() }, [load])

  const days = useMemo(() => (week ? Array.from({ length: 7 }, (_, i) => addDays(week, i)) : []), [week])
  const byCell = useMemo(() => {
    const m = {}
    ;(data?.shifts || []).forEach((s) => { (m[`${s.userId}|${s.date}`] ||= []).push(s) })
    return m
  }, [data])
  const people = (data?.people || []).filter((p) => matchSearch(q, [p.name, p.roleName]))

  if (!data && !error) return <Loading label="Loading schedule…" />

  const today = tz ? todayIn(tz) : ''
  const canEdit = Boolean(data?.canEdit)
  const weekTotal = (data?.shifts || []).reduce((s, x) => s + x.minutes, 0)

  async function copyLastWeek() {
    try {
      const r = await tc.copyWeek(addDays(week, -7), week)
      setCopying(false)
      showToast(r.copied ? `Copied ${r.copied} shift${r.copied === 1 ? '' : 's'}` : 'Nothing to copy (or every shift is already here)')
      load()
    } catch (e) {
      setCopying(false)
      showToast(e.message, 'error')
    }
  }

  return (
    <div>
      {toast}
      <PageHeader
        title={canEdit ? 'Schedule' : 'My schedule'}
        subtitle={`${canEdit ? 'Plan shifts. Punches are compared with them (late, left early, no-show).' : 'Your planned shifts.'} Times in ${tz}.`}
        actions={canEdit && (
          <Button variant="secondary" onClick={() => setCopying(true)}><Icon name="calendar" className="h-4 w-4" /> Copy last week</Button>
        )}
      />
      <Alert>{error}</Alert>
      <Toolbar
        right={<span className="text-[13px] text-mist-600">{fmtMins(weekTotal)} scheduled this week</span>}
      >
        <Button variant="secondary" size="sm" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week"><Icon name="chevronLeft" className="h-4 w-4" /></Button>
        <span className="min-w-[170px] text-center text-[13.5px] font-semibold text-ink-950">{week && fmtRange(week, addDays(week, 6))}</span>
        <Button variant="secondary" size="sm" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week"><Icon name="chevronRight" className="h-4 w-4" /></Button>
        {week !== weekStartOf(today, settings?.weekStart) && (
          <Button variant="ghost" size="sm" onClick={() => setWeek(weekStartOf(today, settings?.weekStart))}>This week</Button>
        )}
        {canEdit && <SearchInput value={q} onChange={setQ} placeholder="Search person or role…" />}
      </Toolbar>

      <div className="overflow-x-auto rounded-[5px] border border-mist-200 bg-white">
        <table className="w-full min-w-[900px] border-collapse text-[13px]">
          <thead>
            <tr className="bg-mist-50">
              <th className="w-[180px] border-b border-r border-mist-200 px-3 py-2 text-left font-semibold text-ink-900">Person</th>
              {days.map((d) => (
                <th key={d} className={`border-b border-r border-mist-200 px-2 py-2 text-left font-semibold last:border-r-0 ${d === today ? 'bg-brand-50 text-brand-800' : 'text-ink-900'}`}>
                  {fmtDay(d)}
                </th>
              ))}
              <th className="w-[80px] border-b border-mist-200 px-3 py-2 text-right font-semibold text-ink-900">Hours</th>
            </tr>
          </thead>
          <tbody>
            {people.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-6 text-center text-mist-600">{q ? 'Nobody matches this search.' : 'No team members yet.'}</td></tr>
            )}
            {people.map((p) => {
              const total = days.reduce((s, d) => s + (byCell[`${p.userId}|${d}`] || []).reduce((a, x) => a + x.minutes, 0), 0)
              return (
                <tr key={p.userId} className="align-top">
                  <td className="border-b border-r border-mist-200 px-3 py-2">
                    <span className="block font-semibold text-ink-950">{p.name}</span>
                    <span className="block text-[12px] text-mist-500">{p.roleName}</span>
                  </td>
                  {days.map((d) => {
                    const shifts = byCell[`${p.userId}|${d}`] || []
                    return (
                      <td key={d} className={`group border-b border-r border-mist-200 px-1.5 py-1.5 ${d === today ? 'bg-brand-50/40' : ''}`}>
                        <div className="flex min-h-[44px] flex-col gap-1">
                          {shifts.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              disabled={!canEdit}
                              onClick={() => setEditing({ shift: s })}
                              title={s.note || undefined}
                              className="rounded-[5px] border border-brand-200 bg-brand-50 px-2 py-1 text-left text-[12.5px] font-semibold text-brand-800 enabled:hover:border-brand-400"
                            >
                              {fmtClock(s.startsAt, tz)} – {fmtClock(s.endsAt, tz)}
                              {s.note && <span className="block truncate text-[11.5px] font-normal text-brand-700">{s.note}</span>}
                            </button>
                          ))}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setEditing({ userId: p.userId, date: d })}
                              className="rounded-[5px] px-2 py-1 text-left text-[12px] font-semibold text-mist-400 opacity-0 transition hover:bg-mist-50 hover:text-brand-700 focus:opacity-100 group-hover:opacity-100"
                              aria-label={`Add a shift for ${p.name} on ${fmtDay(d)}`}
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      </td>
                    )
                  })}
                  <td className="border-b border-mist-200 px-3 py-2 text-right font-mono font-semibold text-ink-950">{total ? fmtMins(total) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <ShiftModal
        state={editing}
        people={data?.people || []}
        tz={tz}
        onClose={() => setEditing(null)}
        onSaved={(msg) => { setEditing(null); showToast(msg); load() }}
      />
      <ConfirmModal
        open={copying}
        title="Copy last week's shifts?"
        message={`Every shift from ${fmtRange(addDays(week || today, -7), addDays(week || today, -1))} is copied into this week at the same times. Shifts that would overlap one already here are skipped.`}
        confirmLabel="Copy shifts"
        danger={false}
        onConfirm={copyLastWeek}
        onClose={() => setCopying(false)}
      />
    </div>
  )
}

function ShiftModal({ state, people, tz, onClose, onSaved }) {
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const shift = state?.shift

  useEffect(() => {
    if (!state) return
    const s = zonedParts(shift?.startsAt, tz)
    const e = zonedParts(shift?.endsAt, tz)
    setForm({
      userId: shift?.userId || state.userId || people[0]?.userId || '',
      date: s.date || state.date || todayIn(tz),
      start: s.time || '09:00',
      end: e.time || '17:00',
      note: shift?.note || '',
    })
    setError('')
  }, [state, shift, tz, people])

  if (!state) return null
  const set = (k) => (ev) => setForm((f) => ({ ...f, [k]: ev.target.value }))
  const overnight = form.end && form.start && form.end <= form.start

  async function save(ev) {
    ev?.preventDefault()
    if (!form.userId) return setError('Choose who the shift is for.')
    if (!form.date || !form.start || !form.end) return setError('Enter the date, start and end time.')
    const startsAt = zonedIso(form.date, form.start, tz)
    const endsAt = zonedIso(overnight ? addDays(form.date, 1) : form.date, form.end, tz)
    setBusy(true)
    setError('')
    try {
      const body = { userId: form.userId, startsAt, endsAt, note: form.note }
      if (shift) await tc.updateShift(shift.id, body)
      else await tc.createShift(body)
      onSaved(shift ? 'Shift updated' : 'Shift added')
    } catch (e) {
      setError(e.message || 'Could not save the shift.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await tc.deleteShift(shift.id)
      onSaved('Shift removed')
    } catch (e) {
      setError(e.message || 'Could not remove the shift.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={shift ? 'Change shift' : 'Add a shift'}
      subtitle={`Times are in ${tz}`}
      footer={(
        <>
          {error && <p className="mr-auto max-w-[50%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          {shift && <Button variant="danger" onClick={remove} disabled={busy}>Remove</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : shift ? 'Save changes' : 'Add shift'}</Button>
        </>
      )}
    >
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Person
          <select className={INPUT} value={form.userId || ''} onChange={set('userId')}>
            {people.map((p) => <option key={p.userId} value={p.userId}>{p.name} · {p.roleName}</option>)}
          </select>
        </label>
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Date
          <input type="date" className={INPUT} value={form.date || ''} onChange={set('date')} required />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Starts
          <input type="time" className={INPUT} value={form.start || ''} onChange={set('start')} required />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Ends
          <input type="time" className={INPUT} value={form.end || ''} onChange={set('end')} required />
          {overnight && <span className="mt-1 block text-[12px] text-mist-600">Ends the next day</span>}
        </label>
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Note <span className="font-normal text-mist-500">(optional)</span>
          <input className={INPUT} value={form.note || ''} onChange={set('note')} maxLength={500} placeholder="Front desk" />
        </label>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  )
}
