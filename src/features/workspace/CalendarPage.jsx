import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import CalendarTimeGrid from '../../shared/ui/CalendarTimeGrid'
import { useAuth } from '../../shared/auth/AuthContext'
import { canOpen, permissionsFor, serviceAllowed } from '../../shared/security/roles'
import { pm } from '../projects/projectsApi'
import { crm } from '../crm/crmApi'
import { Alert, Button, ConfirmModal, Loading, Modal, Pill, Segmented, SidePanel, useToast } from '../crm/ui'
import { Hero, SelectField, TextArea, TextField, Toggle, useNewParam, useTeam } from './kit'
import { APPOINTMENT_COLOR, EVENT_CATEGORIES, workspace } from './workspaceApi'
import { AI_NOTES_LABEL, KIND_LABEL, MEETING_KINDS, calendarApi, eventCallName, safeUrl } from '../calendar/calendarApi'
import { useGoogleStatus, useMicrosoftStatus, useZoomStatus } from '../calendar/GoogleConnect'
import { ConnectCalendarsCard, GOOGLE_FALLBACK_COLOR, GoogleCalendarList, GoogleEventPanel } from '../calendar/GoogleCalendarPanels'
import { MeetingPanel } from '../calendar/MeetingPanel'

const PM_COLOR = '#4F7FD8'
const MINE_COLOR = '#8B5CF6'
const CATEGORY = Object.fromEntries(EVENT_CATEGORIES.map((c) => [c.value, c]))
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const VIEWS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'agenda', label: 'Agenda' },
]
const AGENDA_DAYS = 30
const DAY_MS = 86400000

const pad = (n) => String(n).padStart(2, '0')
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const toLocalInput = (d) => `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const fmtTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
/** Shown in the all-day row (and as a bar in Month): all-day items and anything 24 hours or longer. */
const isAllDayRow = (it) => it.allDay || it.end - it.start >= DAY_MS
/** Does the item fall on this day? (end is exclusive) */
const coversDay = (it, d) => it.start < addDays(d, 1) && it.end > d

/** The days a view shows, from its anchor date. */
function rangeFor(view, anchor) {
  const a = startOfDay(anchor)
  if (view === 'day') return [a]
  if (view === 'week') { const s = addDays(a, -a.getDay()); return Array.from({ length: 7 }, (_, i) => addDays(s, i)) }
  if (view === 'agenda') return Array.from({ length: AGENDA_DAYS }, (_, i) => addDays(a, i))
  const first = new Date(a.getFullYear(), a.getMonth(), 1)
  const s = addDays(first, -first.getDay())
  return Array.from({ length: 42 }, (_, i) => addDays(s, i))
}

function rangeLabel(view, anchor, days) {
  if (view === 'day') return anchor.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  if (view === 'month') return anchor.toLocaleDateString([], { month: 'long', year: 'numeric' })
  const a = days[0]
  const b = days[days.length - 1]
  const month = (d) => d.toLocaleDateString([], { month: 'short' })
  const left = `${month(a)} ${a.getDate()}${a.getFullYear() !== b.getFullYear() ? `, ${a.getFullYear()}` : ''}`
  const right = `${a.getMonth() === b.getMonth() ? '' : `${month(b)} `}${b.getDate()}, ${b.getFullYear()}`
  return `${left} – ${right}`
}

const prefsKey = (userId) => `utessa:calendar-view:${userId}`
function readPrefs(userId) {
  try { return JSON.parse(localStorage.getItem(prefsKey(userId))) || {} } catch { return {} }
}

/** Google event (API shape) → calendar item. All-day events use their dates, shown in local time. */
function fromGoogle(e) {
  const allDay = e.allDay && e.startDate
  const start = allDay ? new Date(`${e.startDate}T00:00`) : new Date(e.startsAt)
  const end = allDay ? new Date(`${e.endDate || e.startDate}T00:00`) : new Date(e.endsAt)
  return {
    key: `g-${e.id}`, id: e.id, source: 'google', google: e, allDay: Boolean(allDay),
    title: e.title || (e.privateEvent ? 'Busy' : '(No title)'),
    start, end: end > start ? end : new Date(start.getTime() + (allDay ? DAY_MS : 0)),
    color: e.color || GOOGLE_FALLBACK_COLOR,
    description: [e.calendarName, e.location].filter(Boolean).join(' · '),
  }
}

export default function CalendarPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [toast, showToast] = useToast()
  const saved = useMemo(() => readPrefs(user?.userId), [user?.userId])
  const [view, setView] = useState(() => (VIEWS.some((v) => v.value === saved.view) ? saved.view : 'week'))
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()))
  const [layers, setLayers] = useState(() => ({ mine: true, appts: true, tasks: true, ...(saved.layers || {}) }))
  const [items, setItems] = useState([])
  const [googleItems, setGoogleItems] = useState([])
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [googleEvent, setGoogleEvent] = useState(null)
  const [openNotes, setOpenNotes] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const team = useTeam()
  // Meeting form: { detail } to edit, { start, end } for a new meeting
  const [meeting, setMeeting] = useState(null)
  const { status: google, reload: reloadGoogle } = useGoogleStatus()
  const { status: microsoft, reload: reloadMicrosoft } = useMicrosoftStatus()
  const { status: zoom, reload: reloadZoom } = useZoomStatus()
  const msOn = Boolean(microsoft?.connected)
  // Google or Outlook: either one turns on meetings.
  const googleOn = Boolean(google?.connected) || msOn

  const crmOn = permissionsFor(user?.role).has('appointments') && serviceAllowed(user?.accessServices, 'appointments')
  const pmOn = canOpen(user?.role, user?.accessServices, 'projects')

  useEffect(() => {
    try { localStorage.setItem(prefsKey(user?.userId), JSON.stringify({ view, layers })) } catch { /* private mode */ }
  }, [user?.userId, view, layers])

  const days = useMemo(() => rangeFor(view, anchor), [view, anchor])
  const from = days[0].toISOString()
  const to = addDays(days[days.length - 1], 1).toISOString()

  const load = useCallback(async () => {
    setError('')
    try {
      const [events, appts, due] = await Promise.all([
        workspace.events(from, to),
        crmOn ? crm.appointments({ from, to }).catch(() => []) : Promise.resolve([]),
        pmOn ? pm.tasks({ from: from.slice(0, 10), to: dayKey(new Date(new Date(to).getTime() - 1)) }).catch(() => []) : Promise.resolve([]),
      ])
      setItems([
        ...events.map((e) => ({ ...e, key: `w-${e.id}`, source: 'utessa', start: new Date(e.startsAt), end: new Date(e.endsAt), color: CATEGORY[e.category]?.color || '#555D88' })),
        ...(appts || []).filter((a) => a.status !== 'CANCELLED').map((a) => {
          const start = new Date(a.startsAt)
          return {
            key: `appt-${a.id}`, id: `appt-${a.id}`, source: 'crm', title: a.patientName ? `${a.patientName}` : (a.title || 'Appointment'),
            description: [a.appointmentType, a.providerName].filter(Boolean).join(' · '),
            start, end: new Date(start.getTime() + (a.durationMinutes || 30) * 60000), color: APPOINTMENT_COLOR, patientId: a.patientId,
          }
        }),
        // Project tasks show on their due date as all-day items
        ...(due || []).map((t) => {
          const start = new Date(`${t.dueDate}T00:00`)
          return {
            key: `task-${t.id}`, id: `task-${t.id}`, source: 'pm', allDay: true, title: t.title,
            description: [t.projectName, (t.assignees || []).map((a) => a.name).join(', '), t.priority === 'STAT' ? 'STAT' : null, t.done ? 'Done' : t.overdue ? 'Overdue' : null].filter(Boolean).join(' · '),
            start, end: new Date(start.getTime() + DAY_MS), color: t.overdue ? '#DF2225' : PM_COLOR, projectId: t.projectId, taskId: t.id,
          }
        }),
      ])
    } catch (err) {
      setError(err.message || 'Could not load the calendar.')
    }
  }, [from, to, crmOn, pmOn])

  const loadGoogle = useCallback(async () => {
    if (!googleOn) { setGoogleItems([]); return }
    try {
      setGoogleItems((await calendarApi.events(from, to)).map(fromGoogle))
    } catch {
      setGoogleItems([])
    }
  }, [googleOn, from, to])

  useEffect(() => { load() }, [load])
  useEffect(() => { loadGoogle() }, [loadGoogle])

  // When the page opens, catch up with Google if the last sync is more than 2 minutes old,
  // then keep the Google layer fresh while the page stays open (the server syncs every 10 minutes).
  useEffect(() => {
    if (!googleOn) return undefined
    let live = true
    const syncs = [
      google?.connected ? calendarApi.googleSync(120).finally(() => { if (live) reloadGoogle() }) : null,
      msOn ? calendarApi.microsoftSync(120).finally(() => { if (live) reloadMicrosoft() }) : null,
    ].filter(Boolean).map((p) => p.catch(() => ({})))
    Promise.all(syncs).then((all) => { if (live && all.some((res) => res?.changed || res?.removed)) loadGoogle() })
    const t = setInterval(() => { loadGoogle(); reloadGoogle(); reloadMicrosoft() }, 5 * 60000)
    return () => { live = false; clearInterval(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleOn, msOn, loadGoogle, reloadGoogle, reloadMicrosoft])

  const newEvent = useCallback((at) => {
    const start = at ? new Date(at) : new Date()
    if (!at) { start.setMinutes(0, 0, 0); start.setHours(start.getHours() + 1) }
    const end = new Date(start.getTime() + 3600000)
    setEditing({ title: '', description: '', location: '', category: 'MEETING', allDay: false, startsAt: toLocalInput(start), endsAt: toLocalInput(end) })
  }, [])
  useNewParam(() => newEvent(null))
  // ?event=<id> (from a bell alert) opens that meeting; &notes=1 opens its AI notes review.
  // ?meetings=1 opens Team meetings; ?meet=<userId> starts a one-to-one with that team member (Team page).
  const location = useLocation()
  const [meetWith, setMeetWith] = useState(null)
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const id = q.get('event')
    const withId = q.get('meet')
    if (!id && !withId && !q.get('meetings')) return
    if (id) { setGoogleEvent(id); setOpenNotes(q.get('notes') === '1') }
    if (q.get('meetings')) setTeamOpen(true)
    if (withId) setMeetWith(withId)
    navigate(location.pathname, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search])
  // The one-to-one waits for the team list (for the person's email) and a connected calendar.
  useEffect(() => {
    if (!meetWith || !team.length || !google || !microsoft) return
    const m = team.find((x) => x.userId === meetWith)
    setMeetWith(null)
    if (!googleOn) { showToast('Connect Google or Outlook Calendar in My profile to book meetings.', 'error'); return }
    if (!m?.email) return
    setMeeting({ start: null, end: null, preset: { kind: 'ONE_TO_ONE', title: `${m.fullName?.split(' ')[0] || 'Catch-up'} / one-to-one`, guests: [{ email: m.email, name: m.fullName }] } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetWith, team, google, microsoft, googleOn])
  const newMeeting = (at) => {
    const start = at ? new Date(at) : null
    setMeeting({ start, end: start ? new Date(start.getTime() + 30 * 60000) : null })
  }
  // An empty slot starts a Google meeting when Google is connected, otherwise a practice event.
  const onSlot = (at) => (googleOn ? newMeeting(at) : newEvent(at))
  const newOnDay = (d) => { const s = new Date(d); s.setHours(9, 0, 0, 0); newEvent(s) }

  const visible = useMemo(() => [
    ...items.filter((i) => (layers.mine || i.source !== 'utessa') && (layers.appts || i.source !== 'crm') && (layers.tasks || i.source !== 'pm')),
    ...googleItems,
  ].sort((a, b) => a.start - b.start || b.end - a.end), [items, googleItems, layers])

  function shift(n) {
    setAnchor((a) => {
      if (view === 'day') return addDays(a, n)
      if (view === 'week') return addDays(a, 7 * n)
      if (view === 'agenda') return addDays(a, AGENDA_DAYS * n)
      return new Date(a.getFullYear(), a.getMonth() + n, 1)
    })
  }
  const goDay = (d) => { setAnchor(startOfDay(d)); setView('day') }

  function open(item) {
    if (item.source === 'google') { setGoogleEvent(item.id); return }
    if (item.source === 'pm') { navigate(`/app/projects/${item.projectId}?task=${item.taskId}`); return }
    if (item.source === 'crm') { navigate(item.patientId ? `/app/crm/patients/${item.patientId}` : '/app/crm/appointments'); return }
    setEditing({ ...item, startsAt: toLocalInput(item.start), endsAt: toLocalInput(item.end) })
  }

  async function save(values) {
    const body = {
      title: values.title,
      description: values.description,
      location: values.location,
      category: values.category,
      allDay: values.allDay,
      startsAt: new Date(values.allDay ? `${values.startsAt.slice(0, 10)}T00:00` : values.startsAt).toISOString(),
      endsAt: new Date(values.allDay ? `${(values.endsAt || values.startsAt).slice(0, 10)}T23:59` : values.endsAt).toISOString(),
    }
    if (values.id) await workspace.updateEvent(values.id, body)
    else await workspace.createEvent(body)
    setEditing(null)
    showToast(values.id ? 'Event updated' : 'Event added')
    load()
  }

  async function remove(item) {
    await workspace.deleteEvent(item.id)
    setConfirm(null)
    setEditing(null)
    showToast('Event deleted')
    load()
  }

  const timed = useMemo(() => visible.filter((it) => !isAllDayRow(it)), [visible])
  const allDayItems = useMemo(() => visible.filter(isAllDayRow), [visible])

  return (
    <div>
      {toast}
      <Hero
        icon="calendar"
        title="Calendar"
        subtitle={googleOn ? 'Your events, appointments, tasks and connected calendars in one place.' : crmOn ? 'Team meetings, huddles, trainings and time off — with CRM patient appointments layered in.' : 'Team meetings, huddles, trainings and time off for the whole practice.'}
        actions={
          <>
            <Button variant={googleOn ? 'secondary' : 'primary'} onClick={() => newEvent(view === 'day' ? (() => { const s = new Date(anchor); s.setHours(9, 0, 0, 0); return s })() : null)}>
              <Icon name="plus" className="h-4 w-4" /> {googleOn ? 'Practice event' : 'New event'}
            </Button>
            {googleOn && <Button variant="secondary" onClick={() => setTeamOpen(true)}>Team meetings</Button>}
            {googleOn && <Button onClick={() => newMeeting(null)}><Icon name="plus" className="h-4 w-4" /> New meeting</Button>}
          </>
        }
      />
      <Alert>{error}</Alert>

      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[5px] border border-mist-200 bg-white px-3 py-2">
        <Button variant="secondary" size="sm" onClick={() => setAnchor(view === 'month' ? new Date(new Date().getFullYear(), new Date().getMonth(), 1) : startOfDay(new Date()))}>Today</Button>
        <button type="button" onClick={() => shift(-1)} className="flex h-8 w-8 items-center justify-center rounded-[5px] border border-mist-200 text-mist-600 hover:bg-mist-50" aria-label="Previous"><Icon name="chevronLeft" className="h-4 w-4" /></button>
        <button type="button" onClick={() => shift(1)} className="flex h-8 w-8 items-center justify-center rounded-[5px] border border-mist-200 text-mist-600 hover:bg-mist-50" aria-label="Next"><Icon name="chevronRight" className="h-4 w-4" /></button>
        <h2 className="m-0 ml-1 text-[16px] font-semibold text-navy">{rangeLabel(view, anchor, days)}</h2>
        <div className="ml-auto"><Segmented options={VIEWS} value={view} onChange={setView} /></div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="grid gap-3">
          <MiniMonth anchor={anchor} days={days} view={view} onPick={(d) => setAnchor(view === 'month' ? new Date(d.getFullYear(), d.getMonth(), 1) : startOfDay(d))} />
          <section className="rounded-[5px] border border-mist-200 bg-white pb-1.5">
            <h3 className="m-0 px-3 pb-1.5 pt-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-mist-500">Utessa</h3>
            <Layer color={MINE_COLOR} label="Practice events" checked={layers.mine} onChange={(v) => setLayers((l) => ({ ...l, mine: v }))} />
            {crmOn && <Layer color={APPOINTMENT_COLOR} label="Appointments" checked={layers.appts} onChange={(v) => setLayers((l) => ({ ...l, appts: v }))} />}
            {pmOn && <Layer color={PM_COLOR} label="Project tasks" checked={layers.tasks} onChange={(v) => setLayers((l) => ({ ...l, tasks: v }))} />}
          </section>
          <GoogleCalendarList status={google} reloadStatus={reloadGoogle} onChanged={loadGoogle} onToast={showToast} />
          <GoogleCalendarList provider="MICROSOFT" status={microsoft} reloadStatus={reloadMicrosoft} onChanged={loadGoogle} onToast={showToast} />
          <ConnectCalendarsCard
            google={google} microsoft={microsoft} zoom={zoom}
            reloadGoogle={reloadGoogle} reloadMicrosoft={reloadMicrosoft} reloadZoom={reloadZoom}
            onChanged={loadGoogle} onToast={showToast}
          />
        </aside>

        <section className="min-w-0 overflow-hidden rounded-[5px] border border-mist-200 bg-white">
          {(view === 'week' || view === 'day') && (
            <div className="flex h-[calc(100vh-250px)] min-h-[520px] flex-col">
              <CalendarTimeGrid
                days={days}
                items={timed}
                onSlot={onSlot}
                slotLabel={(at) => `${googleOn ? 'New meeting' : 'Add event'} ${at.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })} at ${fmtTime(at)}`}
                allDay={(d) => {
                  const list = allDayItems.filter((it) => coversDay(it, d))
                  return list.length ? list.map((it) => <AllDayChip key={`${it.key}-${dayKey(d)}`} item={it} onOpen={open} />) : null
                }}
                renderItem={(it, box) => <TimedBlock item={it} box={box} wide={view === 'day'} onOpen={open} />}
              />
            </div>
          )}
          {view === 'month' && <MonthView days={days} anchor={anchor} items={visible} onOpen={open} onDay={goDay} onNew={newOnDay} />}
          {view === 'agenda' && <AgendaView days={days} items={visible} onOpen={open} />}
        </section>
      </div>

      <TeamMeetingsPanel
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        onOpen={(id, notes) => { setTeamOpen(false); setOpenNotes(Boolean(notes)); setGoogleEvent(id) }}
        onNew={(kind) => { setTeamOpen(false); setMeeting({ start: null, end: null, preset: { kind } }) }}
      />
      <GoogleEventPanel
        eventId={googleEvent}
        openNotes={openNotes}
        onClose={() => { setGoogleEvent(null); setOpenNotes(false) }}
        onEdit={(detail) => { setGoogleEvent(null); setMeeting({ detail }) }}
        onChanged={loadGoogle}
        onToast={showToast}
      />
      <MeetingPanel
        open={Boolean(meeting)}
        detail={meeting?.detail || null}
        start={meeting?.start || null}
        end={meeting?.end || null}
        preset={meeting?.preset || null}
        onClose={() => setMeeting(null)}
        onChanged={loadGoogle}
        onSaved={(saved) => {
          setMeeting(null)
          showToast(saved?.event?.writeStatus === 'PENDING' ? 'Saved. It will reach Google as soon as Google can be reached.'
            : saved?.event?.provider === 'MICROSOFT' ? 'Meeting saved to Outlook' : 'Meeting saved to Google Calendar')
          loadGoogle()
        }}
      />
      <EventModal event={editing} onClose={() => setEditing(null)} onSave={save} onDelete={(e) => setConfirm(e)} />
      <ConfirmModal open={!!confirm} title="Delete event?" message={`"${confirm?.title}" will be removed from the practice calendar.`} onConfirm={() => remove(confirm)} onClose={() => setConfirm(null)} />
    </div>
  )
}

function Layer({ color, label, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 px-3 py-1 text-[13px] hover:bg-mist-25">
      <input type="checkbox" className="h-[15px] w-[15px]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: checked ? color : '#757DA7' }} />
      <span className={checked ? 'text-navy' : 'text-mist-500'}>{label}</span>
    </label>
  )
}

/** Small month to jump to a date; the days in view are tinted. */
function MiniMonth({ anchor, days, view, onPick }) {
  const [month, setMonth] = useState(() => new Date(anchor.getFullYear(), anchor.getMonth(), 1))
  const [seen, setSeen] = useState(anchor)
  if (seen !== anchor) {
    setSeen(anchor)
    setMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
  }
  const start = addDays(month, -month.getDay())
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const inView = view === 'month' ? new Set() : new Set(days.slice(0, view === 'agenda' ? 1 : days.length).map(dayKey))
  const today = dayKey(new Date())
  return (
    <section className="rounded-[5px] border border-mist-200 bg-white p-2.5">
      <div className="mb-1.5 flex items-center justify-between px-0.5">
        <span className="text-[13px] font-semibold text-navy">{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</span>
        <span className="flex">
          <button type="button" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} className="flex h-6 w-6 items-center justify-center rounded-[5px] text-mist-500 hover:bg-mist-50" aria-label="Previous month"><Icon name="chevronLeft" className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} className="flex h-6 w-6 items-center justify-center rounded-[5px] text-mist-500 hover:bg-mist-50" aria-label="Next month"><Icon name="chevronRight" className="h-3.5 w-3.5" /></button>
        </span>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px]">
        {WEEKDAYS.map((w) => <div key={w} className="py-0.5 text-mist-500">{w[0]}</div>)}
        {cells.map((d) => {
          const k = dayKey(d)
          const out = d.getMonth() !== month.getMonth()
          return (
            <button key={k} type="button" onClick={() => onPick(d)} className={`py-[3px] ${inView.has(k) ? 'bg-brand-50' : ''}`} aria-label={d.toDateString()}>
              <span className={`mx-auto flex h-5 w-5 items-center justify-center rounded-full ${k === today ? 'bg-brand-600 font-semibold text-white' : out ? 'text-mist-300 hover:bg-mist-100' : 'text-mist-700 hover:bg-mist-100'}`}>{d.getDate()}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

const RESPONSE_NOTE = { tentative: 'maybe', declined: 'declined', needsAction: 'not answered' }
const WRITE_NOTE = { PENDING: 'saving…', FAILED: 'not saved to Google' }

const fmtMeetingDay = (d) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })

/**
 * Team meetings (phase 6): meetings with a type that you organize or are invited to, from every practice member's
 * calendar, filtered by type. Upcoming (next 60 days) or past (last 60 days).
 */
function TeamMeetingsPanel({ open, onClose, onOpen, onNew }) {
  const [kind, setKind] = useState('')
  const [when, setWhen] = useState('upcoming')
  const [state, setState] = useState({ key: '', rows: null, error: '' })
  const key = `${kind}|${when}`
  useEffect(() => {
    if (!open) return undefined
    let live = true
    const now = new Date()
    const from = when === 'upcoming' ? now : new Date(now.getTime() - 60 * DAY_MS)
    const to = when === 'upcoming' ? new Date(now.getTime() + 60 * DAY_MS) : now
    calendarApi.teamMeetings({ kind, from: from.toISOString(), to: to.toISOString() })
      .then((rows) => { if (live) setState({ key, rows: when === 'past' ? [...rows].reverse() : rows, error: '' }) })
      .catch((err) => { if (live) setState({ key, rows: [], error: err.message || 'Could not load team meetings.' }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key])
  const rows = state.key === key ? state.rows : null
  const now = Date.now()
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      width="w-[560px]"
      title="Team meetings"
      subtitle="Team, one-to-one, management, provider and project meetings you organize or are invited to."
      footer={<Button onClick={() => onNew(kind || 'TEAM')}><Icon name="plus" className="h-4 w-4" /> New {(KIND_LABEL[kind] || 'team meeting').toLowerCase()}</Button>}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} value={when} onChange={setWhen} />
        <select className="ml-auto rounded-[5px] border border-mist-300 bg-white px-2 py-1.5 text-[13px] text-navy" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Meeting type">
          <option value="">All types</option>
          {MEETING_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </div>
      {state.error && <Alert>{state.error}</Alert>}
      {!rows && !state.error && <Loading />}
      {rows && rows.length === 0 && !state.error && (
        <p className="m-0 rounded-[5px] border border-dashed border-mist-200 px-3 py-8 text-center text-[13px] text-mist-600">
          No {when} {kind ? KIND_LABEL[kind].toLowerCase() + 's' : 'team meetings'}.
        </p>
      )}
      {rows && rows.length > 0 && (
        <ul className="m-0 list-none divide-y divide-mist-100 rounded-[5px] border border-mist-200 p-0">
          {rows.map((m) => {
            const start = m.allDay && m.startDate ? new Date(`${m.startDate}T00:00`) : new Date(m.startsAt)
            const end = new Date(m.endsAt)
            const live = !m.allDay && start.getTime() - 10 * 60000 <= now && end.getTime() > now
            const join = safeUrl(m.meetUrl)
            return (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2.5 text-[13px]">
                <div className="w-[92px] shrink-0 text-[12px] text-mist-600">
                  <div className="font-semibold text-navy">{fmtMeetingDay(start)}</div>
                  {m.allDay ? 'All day' : `${fmtTime(start)} – ${fmtTime(end)}`}
                </div>
                <button type="button" onClick={() => onOpen(m.id)} className="min-w-0 flex-1 text-left">
                  <div className={`truncate font-semibold text-navy hover:text-brand-700 ${m.status === 'cancelled' ? 'line-through' : ''}`}>{m.title || '(No title)'}</div>
                  <div className="truncate text-[12px] text-mist-600">
                    {[KIND_LABEL[m.kind], m.projectName, m.mine ? 'You organize' : m.organizerName, `${m.guestCount} guest${m.guestCount === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                  </div>
                </button>
                {m.aiNotesStatus && (
                  <button type="button" onClick={() => onOpen(m.id, m.aiNotesStatus === 'DRAFT')} title="AI meeting notes">
                    <Pill tone={m.aiNotesStatus === 'DRAFT' ? 'amber' : m.aiNotesStatus === 'APPROVED' ? 'green' : 'gray'}>{AI_NOTES_LABEL[m.aiNotesStatus] || m.aiNotesStatus}</Pill>
                  </button>
                )}
                {join && when === 'upcoming' && (
                  <a href={join} target="_blank" rel="noopener noreferrer" className={`inline-flex h-8 shrink-0 items-center rounded-[5px] px-3 text-[12.5px] font-semibold ${live ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-mist-300 bg-white text-navy hover:bg-mist-50'}`}>
                    Join {eventCallName(m)}
                  </a>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <p className="m-0 mt-3 text-[11.5px] text-mist-500">Only meetings with a type show here. Set the type in the meeting form.</p>
    </SidePanel>
  )
}

/** A timed block in the week / day grid. Google: tentative is striped, declined is struck through. */
function TimedBlock({ item, box, wide, onOpen }) {
  const response = item.google?.myResponse
  const declined = response === 'declined'
  const tentative = response === 'tentative' || response === 'needsAction'
  const sub = [`${fmtTime(item.start)} – ${fmtTime(item.end)}`, wide && item.source === 'google' ? item.google.calendarName : null, WRITE_NOTE[item.google?.writeStatus] || RESPONSE_NOTE[response]].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      title={`${item.title} · ${sub}`}
      className={`absolute z-[1] flex flex-col overflow-hidden rounded-[5px] border-l-[3px] px-2 py-[3px] text-left shadow-[0_1px_2px_rgba(17,20,58,0.08)] transition hover:z-[2] hover:shadow-[0_4px_12px_-2px_rgba(17,20,58,0.18)] focus-visible:outline-2 focus-visible:outline-brand-500 ${declined ? 'opacity-60' : ''}`}
      style={{
        ...box.style,
        borderLeftColor: item.color,
        backgroundColor: `color-mix(in srgb, ${item.color} 14%, white)`,
        backgroundImage: tentative ? 'repeating-linear-gradient(45deg, transparent 0 6px, rgba(255,255,255,.65) 6px 12px)' : undefined,
      }}
    >
      {box.height < 32 ? (
        <div className="truncate text-[12px] leading-[16px] text-ink-950">
          <span className={`font-semibold ${declined ? 'line-through' : ''}`}>{item.title}</span>
          <span className="ml-1.5 text-[11px] text-mist-600">{fmtTime(item.start)}</span>
        </div>
      ) : (
        <>
          <div className={`truncate text-[12.5px] font-semibold leading-[15px] text-ink-950 ${declined ? 'line-through' : ''}`}>{item.title}</div>
          <div className="truncate text-[11px] leading-[14px] text-mist-600">{sub}</div>
          {box.height >= 56 && item.google?.meetUrl && <div className="mt-0.5 text-[10.5px] font-semibold text-mist-700">{{ Zoom: 'Zoom', Teams: 'Microsoft Teams', Meet: 'Google Meet' }[eventCallName(item.google)]}</div>}
          {box.height >= 56 && !item.google && item.description && <div className="mt-0.5 truncate text-[11px] leading-[14px] text-mist-600">{item.description}</div>}
        </>
      )}
    </button>
  )
}

function AllDayChip({ item, onOpen }) {
  return (
    <button type="button" onClick={() => onOpen(item)} title={item.title} className="truncate rounded-[3px] px-1.5 py-[1px] text-left text-[11.5px] font-semibold text-white hover:opacity-90" style={{ background: item.color }}>
      {item.title}
    </button>
  )
}

function MonthView({ days, anchor, items, onOpen, onDay, onNew }) {
  const today = dayKey(new Date())
  return (
    <div>
      <div className="grid grid-cols-7 border-b border-mist-100 bg-mist-25">
        {WEEKDAYS.map((w) => <div key={w} className="px-2 py-2 text-center text-[12px] font-semibold text-mist-500">{w}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const key = dayKey(d)
          const inMonth = d.getMonth() === anchor.getMonth()
          const list = items.filter((it) => coversDay(it, d))
          return (
            <div key={key} onDoubleClick={() => onNew(d)} className={`flex min-h-[108px] min-w-0 flex-col gap-0.5 border-b border-r border-mist-100 p-1.5 [&:nth-child(7n)]:border-r-0 ${inMonth ? 'bg-white' : 'bg-mist-25'} ${key === today ? 'today-line' : ''}`}>
              <button type="button" onClick={() => onDay(d)} aria-label={`Open ${d.toDateString()}`} className={`mb-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold hover:bg-mist-100 ${key === today ? 'bg-brand-600 text-white hover:bg-brand-700' : inMonth ? 'text-navy' : 'text-mist-500'}`}>{d.getDate()}</button>
              {list.slice(0, 3).map((it) => (
                <button key={`${key}-${it.key}`} type="button" onClick={() => onOpen(it)} title={it.title} className={`flex min-w-0 items-center gap-1.5 rounded-[3px] px-1 text-left text-[11.5px] leading-5 hover:bg-mist-50 ${it.google?.myResponse === 'declined' ? 'opacity-60' : ''}`}>
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: it.color }} />
                  {!isAllDayRow(it) && <span className="shrink-0 text-mist-500">{fmtTime(it.start).replace(':00', '')}</span>}
                  <span className={`truncate text-ink-950 ${it.google?.myResponse === 'declined' ? 'line-through' : ''}`}>{it.title}</span>
                </button>
              ))}
              {list.length > 3 && <button type="button" onClick={() => onDay(d)} className="px-1 text-left text-[11.5px] font-semibold text-mist-500 hover:text-brand-700">+{list.length - 3} more</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const SOURCE_LABEL = { utessa: 'Practice event', crm: 'Appointment', pm: 'Project task due' }

function AgendaView({ days, items, onOpen }) {
  const groups = days.map((d) => ({ d, list: items.filter((it) => coversDay(it, d)) })).filter((g) => g.list.length)
  if (!groups.length) {
    return <p className="m-0 px-4 py-12 text-center text-[13px] text-mist-500">Nothing scheduled in the next {AGENDA_DAYS} days.</p>
  }
  return (
    <div>
      {groups.map(({ d, list }) => (
        <div key={dayKey(d)} className="grid grid-cols-[110px_minmax(0,1fr)] border-b border-mist-100 last:border-b-0">
          <div className="p-3 text-[12.5px] text-mist-600">
            <div className="text-[18px] font-semibold leading-6 text-navy">{d.getDate()}</div>
            {d.toLocaleDateString([], { weekday: 'short' })}, {d.toLocaleDateString([], { month: 'short' })}
          </div>
          <ul className="m-0 list-none border-l border-mist-100 p-0">
            {list.map((it) => {
              const declined = it.google?.myResponse === 'declined'
              return (
                <li key={`${dayKey(d)}-${it.key}`} className="border-b border-mist-100 last:border-b-0">
                  <button type="button" onClick={() => onOpen(it)} className="grid w-full grid-cols-[130px_10px_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 text-left text-[13px] hover:bg-mist-25">
                    <span className="text-[12.5px] text-mist-600">{isAllDayRow(it) ? 'All day' : `${fmtTime(it.start)} – ${fmtTime(it.end)}`}</span>
                    <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: it.color }} />
                    <span className={`truncate ${declined ? 'text-mist-500 line-through' : 'text-navy'}`}>{it.title}</span>
                    <span className="truncate text-[11.5px] text-mist-500">{it.source === 'google' ? `${it.google.provider === 'MICROSOFT' ? 'Outlook' : 'Google'} · ${it.google.calendarName}${declined ? ' · declined' : ''}` : SOURCE_LABEL[it.source]}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function EventModal({ event, onClose, onSave, onDelete }) {
  const [values, setValues] = useState(event)
  const [prev, setPrev] = useState(event)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (event !== prev) { setPrev(event); setValues(event); setError('') }
  if (!event || !values) return null
  const set = (k) => (v) => setValues((s) => ({ ...s, [k]: v }))

  async function submit(e) {
    e?.preventDefault()
    if (!values.title?.trim()) { setError('Give the event a title.'); return }
    if (!values.allDay && values.endsAt && values.endsAt < values.startsAt) { setError('The end must be after the start.'); return }
    setSaving(true)
    try { await onSave(values) } catch (err) { setError(err.message || 'Could not save.') } finally { setSaving(false) }
  }

  return (
    <Modal
      open
      size="md"
      title={values.id ? 'Edit event' : 'New event'}
      subtitle="Visible to everyone in the practice."
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-warn">{error}</p>}
          {values.id && <Button variant="danger" onClick={() => onDelete(values)}><Icon name="trash" className="h-4 w-4" /> Delete</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>{saving ? 'Saving…' : 'Save event'}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <TextField className="sm:col-span-2" label="Title" value={values.title} onChange={set('title')} autoFocus placeholder="e.g. Monday morning huddle" />
        <SelectField label="Type" value={values.category} onChange={set('category')} options={EVENT_CATEGORIES} />
        <TextField label="Location" value={values.location} onChange={set('location')} placeholder="Room, address or video link" />
        <div className="sm:col-span-2"><Toggle checked={values.allDay} onChange={set('allDay')} label="All-day event" /></div>
        <TextField label="Starts" type={values.allDay ? 'date' : 'datetime-local'} value={values.allDay ? values.startsAt?.slice(0, 10) : values.startsAt} onChange={(v) => set('startsAt')(values.allDay ? `${v}T00:00` : v)} />
        <TextField label="Ends" type={values.allDay ? 'date' : 'datetime-local'} value={values.allDay ? values.endsAt?.slice(0, 10) : values.endsAt} onChange={(v) => set('endsAt')(values.allDay ? `${v}T00:00` : v)} />
        <TextArea className="sm:col-span-2" label="Description" value={values.description} onChange={set('description')} rows={3} />
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  )
}
