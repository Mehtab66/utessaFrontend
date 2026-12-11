import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { Alert, Button, INPUT, SidePanel } from '../crm/ui'
import { useTeam } from '../workspace/kit'
import { calendarApi } from './calendarApi'

/*
 * New / edit meeting side panel (Google Calendar, with an optional Google Meet link).
 * Times are entered as wall-clock values in the chosen time zone, the way Google Calendar does it.
 */

const LABEL = 'block text-[12.5px] font-semibold text-navy'
const pad = (n) => String(n).padStart(2, '0')
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const localTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const BROWSER_ZONE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' } })()
const ZONES = (() => {
  let all = []
  try { all = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [] } catch { all = [] }
  return [BROWSER_ZONE, ...all.filter((z) => z !== BROWSER_ZONE)]
})()
const REMINDERS = [
  { value: '', label: 'Calendar default' },
  { value: '0', label: 'At the start' },
  { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
]
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Wall-clock date and time of an instant in a time zone. */
function partsIn(date, zone) {
  try {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]))
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
  } catch {
    return { date: localDate(date), time: localTime(date) }
  }
}

const addDaysIso = (iso, n) => { const d = new Date(`${iso}T00:00`); d.setDate(d.getDate() + n); return localDate(d) }
const minutesOf = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m }
const timeOf = (mins) => `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00`) - new Date(`${a}T00:00`)) / 86400000)

/** Form values from a new slot or an existing event. */
function initialValues({ detail, start, end }) {
  if (detail) {
    const e = detail.event
    const zone = e.timeZone || BROWSER_ZONE
    const s = partsIn(new Date(e.startsAt), zone)
    const en = partsIn(new Date(e.endsAt), zone)
    const lastDay = e.allDay && e.endDate ? addDaysIso(e.endDate, -1) : s.date
    return {
      calendarId: e.calendarId, title: e.title || '', description: detail.description || '', location: e.location || '',
      allDay: e.allDay, date: e.allDay ? e.startDate : s.date, startTime: e.allDay ? '09:00' : s.time,
      endTime: e.allDay ? '10:00' : en.time, endDate: e.allDay ? lastDay : en.date, timeZone: zone,
      meet: Boolean(e.meetUrl) || e.meetStatus === 'PENDING', notify: true,
      reminder: e.reminderMinutes == null ? '' : String(e.reminderMinutes),
      guests: (detail.attendees || []).filter((a) => !a.self).map((a) => ({ email: a.email, name: a.name, optional: a.optional })),
      repeat: 'NONE', ends: 'NEVER', until: '', count: '10',
    }
  }
  const s = start || (() => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d })()
  const en = end || new Date(s.getTime() + 30 * 60000)
  return {
    calendarId: null, title: '', description: '', location: '', allDay: false,
    date: localDate(s), startTime: localTime(s), endTime: localTime(en), endDate: localDate(en), timeZone: BROWSER_ZONE,
    meet: true, notify: true, reminder: '', guests: [], repeat: 'NONE', ends: 'NEVER', until: '', count: '10',
  }
}

/** The CRM records a meeting belongs to: from the edited meeting, or the record it is booked from. */
function linkOf(detail, link) {
  const c = detail?.crm
  if (c) {
    return {
      patientId: c.patientId, opportunityId: c.opportunityId, referralId: c.referralId, appointmentId: c.appointmentId,
      patientName: c.patientName, opportunityName: c.opportunityName, referralLabel: c.referralLabel, appointmentLabel: c.appointmentLabel,
      patientEmail: c.patientEmail, consentEmail: c.patientEmailConsent, doNotContact: c.patientDoNotContact,
      agreed: c.patientInvite === 'AGREED',
    }
  }
  return detail ? null : link || null
}

/**
 * New meeting (detail = null) or edit (detail = the event's detail). onSaved(detail) after a successful save;
 * onChanged() whenever the calendar should reload (also after a conflict).
 * link: for a new meeting booked from a CRM record — { patientId, opportunityId, referralId, appointmentId,
 * patientName, opportunityName, referralLabel, patientEmail, consentEmail, doNotContact, title }.
 */
export function MeetingPanel({ open, detail, start, end, link, onClose, onSaved, onChanged }) {
  const { user } = useAuth()
  const team = useTeam()
  const editing = Boolean(detail)
  const [v, setV] = useState(() => initialValues({ detail, start, end }))
  const [seen, setSeen] = useState({ open, detail, start })
  const [calendars, setCalendars] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [scope, setScope] = useState('ONE')
  const [newEmail, setNewEmail] = useState('')
  const [findOpen, setFindOpen] = useState(false)
  const linked = linkOf(detail, link)
  const [agreed, setAgreed] = useState(Boolean(linked?.agreed))
  if (seen.open !== open || seen.detail !== detail || seen.start !== start) {
    setSeen({ open, detail, start })
    setV({ ...initialValues({ detail, start, end }), ...(!detail && link?.title ? { title: link.title } : {}) })
    setAgreed(Boolean(linkOf(detail, link)?.agreed))
    setError('')
    setScope('ONE')
    setNewEmail('')
    setFindOpen(false)
  }

  useEffect(() => {
    if (!open) return undefined
    let live = true
    calendarApi.googleCalendars().then((list) => {
      if (!live) return
      const writable = (list || []).filter((c) => c.shown && (c.accessRole === 'owner' || c.accessRole === 'writer'))
      setCalendars(writable)
      setV((s) => (s.calendarId ? s : { ...s, calendarId: (writable.find((c) => c.primary) || writable[0])?.id || null }))
    }).catch(() => {})
    return () => { live = false }
  }, [open])

  const set = (k) => (value) => setV((s) => ({ ...s, [k]: value }))
  const teamByEmail = useMemo(() => Object.fromEntries(team.map((m) => [m.email?.toLowerCase(), m])), [team])
  const recurring = editing && detail.event.recurring
  const startDay = new Date(`${v.date}T00:00`)

  function setDate(date) {
    // Keep the meeting's length when the start day moves.
    setV((s) => ({ ...s, date, endDate: addDaysIso(date, Math.max(0, daysBetween(s.date, s.endDate))) }))
  }
  function setStartTime(t) {
    setV((s) => {
      const length = Math.max(15, minutesOf(s.endTime) + daysBetween(s.date, s.endDate) * 1440 - minutesOf(s.startTime))
      const endMins = minutesOf(t) + length
      return { ...s, startTime: t, endTime: timeOf(endMins % 1440), endDate: addDaysIso(s.date, Math.floor(endMins / 1440)) }
    })
  }

  function addGuest(email, name) {
    const clean = (email || '').trim().toLowerCase()
    if (!clean) return
    if (!EMAIL.test(clean)) { setError(`“${email}” is not a valid email address.`); return }
    setError('')
    setV((s) => (s.guests.some((g) => g.email.toLowerCase() === clean) ? s : { ...s, guests: [...s.guests, { email: clean, name, optional: false }] }))
    setNewEmail('')
  }

  function body() {
    const repeat = !editing && v.repeat !== 'NONE'
      ? { frequency: v.repeat, until: v.ends === 'DATE' ? v.until || null : null, count: v.ends === 'COUNT' ? Number(v.count) || null : null }
      : null
    return {
      calendarId: v.calendarId, title: v.title.trim(), description: v.description, location: v.location,
      allDay: v.allDay,
      start: v.allDay ? null : `${v.date}T${v.startTime}:00`,
      end: v.allDay ? null : `${v.endDate}T${v.endTime}:00`,
      startDate: v.allDay ? v.date : null, endDate: v.allDay ? v.endDate : null,
      timeZone: v.timeZone, attendees: v.guests.map((g) => ({ email: g.email, optional: g.optional })),
      meet: v.meet, notifyGuests: v.notify, repeat, reminderMinutes: v.reminder === '' ? null : Number(v.reminder),
      links: linked ? { patientId: linked.patientId || null, opportunityId: linked.opportunityId || null, referralId: linked.referralId || null, appointmentId: linked.appointmentId || null } : null,
      patientAgreedToEmail: Boolean(linked && agreed),
    }
  }

  const patientEmail = linked?.patientEmail?.trim().toLowerCase() || ''
  const patientInvited = Boolean(patientEmail) && v.guests.some((g) => g.email.toLowerCase() === patientEmail)
  const needsAgreement = patientInvited && !linked?.consentEmail

  async function save(e) {
    e?.preventDefault()
    if (!v.title.trim()) { setError('Give the meeting a title.'); return }
    if (!v.allDay && `${v.endDate}T${v.endTime}` <= `${v.date}T${v.startTime}`) { setError('The end must be after the start.'); return }
    if (v.allDay && v.endDate < v.date) { setError('The last day must be on or after the first day.'); return }
    if (newEmail.trim()) { setError('Add or clear the guest email first.'); return }
    if (patientInvited && linked?.doNotContact) { setError('This patient is marked do not contact. Remove their email from the guests.'); return }
    if (needsAgreement && !agreed) { setError('This patient has no email consent on file. Tick that they agreed to an email invite, or remove their email.'); return }
    setSaving(true)
    setError('')
    try {
      const saved = editing
        ? await calendarApi.updateMeeting(detail.event.id, body(), recurring ? scope : 'ONE')
        : await calendarApi.createMeeting(body())
      onSaved?.(saved)
    } catch (err) {
      setError(err.message || 'Could not save the meeting.')
      if (err.status === 409) onChanged?.()
    } finally {
      setSaving(false)
    }
  }

  const teamOptions = team.filter((m) => !m.you && m.email && !v.guests.some((g) => g.email.toLowerCase() === m.email.toLowerCase()))
  const weekday = startDay.toLocaleDateString([], { weekday: 'long' })

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      width="w-[560px]"
      title={editing ? 'Edit meeting' : 'New meeting'}
      subtitle="Saved to your Google Calendar."
      escapeEnabled={!saving}
      footer={
        <>
          {recurring && (
            <div className="mr-auto flex items-center gap-3 text-[12.5px] text-mist-700">
              <label className="flex items-center gap-1.5"><input type="radio" name="scope" checked={scope === 'ONE'} onChange={() => setScope('ONE')} />This event</label>
              <label className="flex items-center gap-1.5"><input type="radio" name="scope" checked={scope === 'ALL'} onChange={() => setScope('ALL')} />All events</label>
            </div>
          )}
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || !calendars.length}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save meeting'}</Button>
        </>
      }
    >
      <form onSubmit={save} className="grid gap-3.5">
        {error && <Alert>{error}</Alert>}
        {!calendars.length && <Alert tone="info">You need a Google calendar you can edit. Show one in the calendar list first.</Alert>}
        {linked && (
          <div className="rounded-[5px] border border-mist-200 bg-mist-25 px-3 py-2.5 text-[12.5px] text-mist-700">
            <div className="font-semibold text-navy">Linked to</div>
            <div className="mt-0.5 space-y-0.5">
              {linked.patientName && <div>Patient: {linked.patientName}</div>}
              {linked.opportunityName && <div>Opportunity: {linked.opportunityName}</div>}
              {linked.referralLabel && <div>{linked.referralLabel}</div>}
              {linked.appointmentLabel && <div>Appointment: {linked.appointmentLabel}</div>}
            </div>
            <p className="m-0 mt-1.5 text-[11.5px] text-mist-500">
              Google Calendar shows only “{v.meet ? 'Telehealth visit · Utessa' : 'Appointment · Utessa'}”. The title and details below stay in Utessa
              (unless an admin turned off neutral titles).
            </p>
          </div>
        )}

        <label className={LABEL}>Title
          <input className={INPUT} value={v.title} onChange={(e) => set('title')(e.target.value)} autoFocus placeholder="e.g. Billing review" maxLength={500} />
        </label>

        {!editing && calendars.length > 1 && (
          <label className={LABEL}>Calendar
            <select className={INPUT} value={v.calendarId || ''} onChange={(e) => set('calendarId')(e.target.value)}>
              {calendars.map((c) => <option key={c.id} value={c.id}>{c.name}{c.primary ? ' (main)' : ''}</option>)}
            </select>
          </label>
        )}

        <label className="flex items-center gap-2 text-[13px] text-navy">
          <input type="checkbox" checked={v.allDay} onChange={(e) => set('allDay')(e.target.checked)} /> All day
        </label>

        {v.allDay ? (
          <div className="grid grid-cols-2 gap-3">
            <label className={LABEL}>First day<input className={INPUT} type="date" value={v.date} onChange={(e) => setDate(e.target.value)} /></label>
            <label className={LABEL}>Last day<input className={INPUT} type="date" value={v.endDate} min={v.date} onChange={(e) => set('endDate')(e.target.value)} /></label>
          </div>
        ) : (
          <div className="grid grid-cols-[1.3fr_1fr_1fr_1.3fr] gap-2">
            <label className={LABEL}>Date<input className={INPUT} type="date" value={v.date} onChange={(e) => setDate(e.target.value)} /></label>
            <label className={LABEL}>Starts<input className={INPUT} type="time" step="900" value={v.startTime} onChange={(e) => setStartTime(e.target.value)} /></label>
            <label className={LABEL}>Ends<input className={INPUT} type="time" step="900" value={v.endTime} onChange={(e) => set('endTime')(e.target.value)} /></label>
            <label className={LABEL}>End date<input className={INPUT} type="date" value={v.endDate} min={v.date} onChange={(e) => set('endDate')(e.target.value)} /></label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          {!v.allDay && (
            <label className={LABEL}>Time zone
              <select className={INPUT} value={v.timeZone} onChange={(e) => set('timeZone')(e.target.value)}>
                {(ZONES.includes(v.timeZone) ? ZONES : [v.timeZone, ...ZONES]).map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
              </select>
            </label>
          )}
          {!editing && !linked && (
            <label className={LABEL}>Repeats
              <select className={INPUT} value={v.repeat} onChange={(e) => set('repeat')(e.target.value)}>
                <option value="NONE">Does not repeat</option>
                <option value="DAILY">Every day</option>
                <option value="WEEKDAYS">Every weekday (Mon–Fri)</option>
                <option value="WEEKLY">Every week on {weekday}</option>
                <option value="MONTHLY">Every month</option>
              </select>
            </label>
          )}
        </div>
        {!editing && !linked && v.repeat !== 'NONE' && (
          <div className="flex flex-wrap items-end gap-3 rounded-[5px] bg-mist-25 p-3">
            <label className={LABEL}>Ends
              <select className={INPUT} value={v.ends} onChange={(e) => set('ends')(e.target.value)}>
                <option value="NEVER">Never</option>
                <option value="DATE">On a date</option>
                <option value="COUNT">After a number of times</option>
              </select>
            </label>
            {v.ends === 'DATE' && <label className={LABEL}>Last date<input className={INPUT} type="date" min={v.date} value={v.until} onChange={(e) => set('until')(e.target.value)} /></label>}
            {v.ends === 'COUNT' && <label className={LABEL}>Times<input className={`${INPUT} w-24`} type="number" min="2" max="500" value={v.count} onChange={(e) => set('count')(e.target.value)} /></label>}
          </div>
        )}
        {recurring && <p className="m-0 text-[12px] text-mist-600">This meeting repeats. Choose below whether to change this event or all events. To change how it repeats, open it in Google.</p>}

        <label className="flex items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-3 py-2.5">
          <span>
            <span className="block text-[13px] font-semibold text-navy">Google Meet video call</span>
            <span className="block text-[11.5px] text-mist-500">Google adds a Meet link that guests can join.</span>
          </span>
          <input type="checkbox" checked={v.meet} onChange={(e) => set('meet')(e.target.checked)} className="h-4 w-4" />
        </label>

        <div>
          <span className={LABEL}>Guests</span>
          {v.guests.length > 0 && (
            <ul className="m-0 mt-1.5 list-none space-y-1 p-0">
              {v.guests.map((g) => {
                const member = teamByEmail[g.email.toLowerCase()]
                return (
                  <li key={g.email} className="flex items-center gap-2 rounded-[5px] border border-mist-100 px-2.5 py-1.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate text-navy">{member?.fullName || g.name || g.email}{(member || g.name) && <span className="ml-1.5 text-[11.5px] text-mist-500">{g.email}</span>}</span>
                    {g.email.toLowerCase() === patientEmail ? <span className="text-[11px] font-semibold text-brand-700">patient</span>
                      : !member && <span className="text-[11px] text-mist-500">outside the practice</span>}
                    <label className="flex items-center gap-1 text-[11.5px] text-mist-600"><input type="checkbox" checked={g.optional} onChange={(e) => setV((s) => ({ ...s, guests: s.guests.map((x) => (x.email === g.email ? { ...x, optional: e.target.checked } : x)) }))} />optional</label>
                    <button type="button" onClick={() => setV((s) => ({ ...s, guests: s.guests.filter((x) => x.email !== g.email) }))} className="px-1 text-[16px] leading-none text-mist-400 hover:text-danger-600" aria-label={`Remove ${g.email}`}>×</button>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="mt-1.5 grid grid-cols-[1fr_1fr] gap-2">
            <select className={`${INPUT} mt-0`} value="" onChange={(e) => { const m = team.find((x) => x.userId === e.target.value); if (m) addGuest(m.email, m.fullName) }}>
              <option value="">Add a team member…</option>
              {teamOptions.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
            </select>
            <div className="flex gap-1.5">
              <input className={`${INPUT} mt-0`} type="email" value={newEmail} placeholder="Add by email" onChange={(e) => setNewEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGuest(newEmail) } }} />
              <Button type="button" variant="secondary" size="sm" onClick={() => addGuest(newEmail)}>Add</Button>
            </div>
          </div>
          {patientEmail && !patientInvited && !linked.doNotContact && (
            <button type="button" onClick={() => addGuest(patientEmail, linked.patientName)} className="mt-1.5 text-[12.5px] font-semibold text-brand-700 hover:underline">
              Invite the patient ({patientEmail})
            </button>
          )}
          {patientEmail && !patientInvited && linked.doNotContact && (
            <p className="m-0 mt-1.5 text-[12px] text-mist-500">This patient is marked do not contact, so they can't be invited by email.</p>
          )}
          {needsAgreement && (
            <label className="mt-2 flex items-start gap-2 rounded-[5px] bg-sun-50 px-2.5 py-2 text-[12.5px] text-navy">
              <input type="checkbox" className="mt-0.5" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>The patient agreed to an email invite. There is no email consent on file, so this is noted on the patient's timeline.</span>
            </label>
          )}
          {v.guests.length > 0 && (
            <label className="mt-2 flex items-center gap-2 text-[12.5px] text-mist-700">
              <input type="checkbox" checked={v.notify} onChange={(e) => set('notify')(e.target.checked)} />
              Email {editing ? 'the update' : 'invitations'} to guests (Google sends them)
            </label>
          )}
        </div>

        {!v.allDay && (
          <FindATime
            open={findOpen}
            onToggle={() => setFindOpen((x) => !x)}
            day={v.date}
            startTime={v.startTime}
            endTime={v.endTime}
            people={[
              { userId: user?.userId, name: 'You' },
              ...v.guests.map((g) => teamByEmail[g.email.toLowerCase()]).filter(Boolean).map((m) => ({ userId: m.userId, name: m.fullName })),
            ]}
            onPick={setStartTime}
          />
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className={LABEL}>Location<input className={INPUT} value={v.location} onChange={(e) => set('location')(e.target.value)} placeholder="Room or address" /></label>
          <label className={LABEL}>Reminder
            <select className={INPUT} value={v.reminder} onChange={(e) => set('reminder')(e.target.value)}>
              {REMINDERS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
        </div>
        <label className={LABEL}>Agenda and details
          <textarea className={INPUT} rows={4} value={v.description} onChange={(e) => set('description')(e.target.value)} maxLength={8000} />
        </label>
        <p className="m-0 text-[11.5px] leading-[1.45] text-mist-500">Google shows the title, details and guest list to everyone invited. Keep patient information out of meetings with people outside the practice.</p>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </SidePanel>
  )
}

const GRID_FROM = 7 * 60
const GRID_TO = 20 * 60

/** Busy blocks (no titles) for you and the team members you invited, on the meeting's day. Click to pick a start. */
function FindATime({ open, onToggle, day, startTime, endTime, people, onPick }) {
  const [state, setState] = useState({ key: '', rows: null, error: '' })
  const ids = people.map((p) => p.userId).filter(Boolean)
  const key = `${day}|${ids.join(',')}`

  useEffect(() => {
    if (!open || !day || !ids.length || state.key === key) return undefined
    let live = true
    const from = new Date(`${day}T00:00`)
    const to = new Date(from.getTime() + 86400000)
    calendarApi.freeBusy(ids, from.toISOString(), to.toISOString())
      .then((rows) => { if (live) setState({ key, rows, error: '' }) })
      .catch((err) => { if (live) setState({ key, rows: [], error: err.message || 'Could not load busy times.' }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key])

  const span = GRID_TO - GRID_FROM
  const pct = (mins) => `${Math.min(100, Math.max(0, ((mins - GRID_FROM) / span) * 100))}%`
  const minsOfDate = (iso) => { const d = new Date(iso); const base = new Date(`${day}T00:00`); return Math.round((d - base) / 60000) }
  const selStart = minutesOf(startTime)
  const selEnd = Math.max(selStart + 15, minutesOf(endTime))
  const rows = state.key === key ? state.rows : null

  function pick(e) {
    const r = e.currentTarget.getBoundingClientRect()
    const mins = GRID_FROM + Math.round((((e.clientX - r.left) / r.width) * span) / 15) * 15
    onPick(timeOf(Math.min(GRID_TO - 15, Math.max(GRID_FROM, mins))))
  }

  return (
    <div className="rounded-[5px] border border-mist-200">
      <button type="button" onClick={onToggle} className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] font-semibold text-navy hover:bg-mist-25">
        Find a time
        <span className="text-[11.5px] font-normal text-mist-500">{open ? 'Hide' : 'See when people are busy'}</span>
      </button>
      {open && (
        <div className="border-t border-mist-100 px-3 py-2.5">
          {state.error && <p className="m-0 mb-2 text-[12px] text-danger-600">{state.error}</p>}
          {!rows && !state.error && <p className="m-0 text-[12px] text-mist-500">Loading busy times…</p>}
          {rows && rows.length > 0 && (
            <div className="grid gap-1.5">
              <div className="grid grid-cols-[90px_1fr] text-[10.5px] text-mist-400">
                <span />
                <div className="relative h-3">
                  {[8, 10, 12, 14, 16, 18].map((h) => <span key={h} className="absolute -translate-x-1/2" style={{ left: pct(h * 60) }}>{((h + 11) % 12) + 1}{h < 12 ? 'am' : 'pm'}</span>)}
                </div>
              </div>
              {rows.map((r) => (
                <div key={r.userId} className="grid grid-cols-[90px_1fr] items-center gap-0">
                  <span className="truncate pr-2 text-[12px] text-mist-700" title={r.email}>{people.find((p) => p.userId === r.userId)?.name || r.name}</span>
                  <div className="relative h-6 cursor-pointer rounded-[3px] bg-mist-50" onClick={pick} title={r.note || 'Click to choose a start time'}>
                    {r.busy.map((b, i) => (
                      <span key={i} className="absolute top-0 h-full rounded-[2px] bg-mist-300" style={{ left: pct(minsOfDate(b.start)), width: `calc(${pct(minsOfDate(b.end))} - ${pct(minsOfDate(b.start))})` }} />
                    ))}
                    <span className="pointer-events-none absolute top-0 h-full rounded-[2px] border-2 border-brand-600" style={{ left: pct(selStart), width: `calc(${pct(selEnd)} - ${pct(selStart)})` }} />
                    {r.note && <span className="absolute inset-0 flex items-center px-2 text-[11px] text-mist-500">Busy times not shared</span>}
                  </div>
                </div>
              ))}
              <p className="m-0 mt-1 text-[11px] text-mist-500">Grey = busy. Only busy times are shown, never what the meetings are. Click a free spot to move the meeting there.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
