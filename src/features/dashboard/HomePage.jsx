import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useAuth } from '../../shared/auth/AuthContext'
import Icon from '../../shared/ui/Icon'
import { MODULES, accessibleModuleIds, canOpen, enabledModuleIds, moduleHome, navForRole, permissionsFor, isModulePaused } from '../../shared/security/roles'
import { workspace } from '../workspace/workspaceApi'
import { mailApi } from './mailApi'
import { GoogleConnectPrompt } from '../calendar/GoogleConnect'
import { TodayMeetingsList } from '../calendar/TodayMeetings'
import { useTodayMeetings } from '../calendar/useTodayMeetings'
import { relativeDay, timeAgo } from '../workspace/kit'

const DOT = {
  teal: 'bg-brand-600',
  amber: 'bg-sun-600',
  red: 'bg-danger-600',
  green: 'bg-brand-800',
  blue: 'bg-info-700',
  ink: 'bg-iris-700',
}

/** Widgets the user can show/hide in "Edit dashboard" mode (saved per user in this browser). */
const WIDGETS = [
  { id: 'overview', label: 'Module overview', hint: 'Live numbers from the modules you use' },
  { id: 'pages', label: 'Your pages', hint: 'Every page your role can open' },
  { id: 'mywork', label: 'My work', hint: 'Tasks assigned to you' },
  { id: 'inbox', label: 'Inbox', hint: 'Unread email and team emails assigned to you' },
  { id: 'meetings', label: "Today's meetings", hint: 'Your Google meetings today, with Join' },
  { id: 'calendar', label: 'Coming up', hint: 'Events in the next two weeks' },
  { id: 'attention', label: 'Needs attention', hint: 'Alerts from your modules' },
  { id: 'actions', label: 'Quick actions', hint: 'Shortcuts for common work' },
  { id: 'board', label: 'Team board', hint: 'Latest announcements' },
  { id: 'discover', label: 'Discover modules', hint: 'Modules you have not turned on' },
]
const DEFAULT_WIDGETS = WIDGETS.map((w) => w.id)

/* Module KPI cards — only rendered for modules the practice picked */
const MODULE_KPIS = {
  crm: [
    { key: 'leads', field: 'activePatientLeads', label: 'Open patient leads', to: '/app/crm/leads', perm: 'patients' },
    { key: 'followups', field: 'openLeadFollowUps', label: 'Leads awaiting contact', to: '/app/crm/tasks', perm: 'crmtasks' },
  ],
  ops: [
    { key: 'providers', field: 'providerCount', label: 'Providers registered', to: '/app/providers', perm: 'creds' },
    { key: 'onboarding', field: 'staffOnboarding', label: 'Staff onboarding', to: '/app/staff', perm: 'staff' },
    { key: 'licenses', field: 'expiringLicenses', label: 'Licenses ≤ 60 days', to: '/app/providers', perm: 'creds' },
    { key: 'vendors', field: 'vendorsNeedingBaa', label: 'Vendors needing BAA', to: '/app/vendors', perm: 'vendors' },
    { key: 'visitsWaiting', field: 'visitsWaitingApproval', label: 'Visits waiting for a payer approval', to: '/app/providers/payers?view=list', perm: 'creds' },
    { key: 'invItems', field: 'inventoryItems', label: 'Supplies tracked', to: '/app/inventory', perm: 'inventory' },
    { key: 'invLow', field: 'inventoryLowStock', label: 'Low on stock', to: '/app/inventory', perm: 'inventory', danger: true },
    { key: 'invRequests', field: 'inventoryOpenRequests', label: 'Open supply requests', to: '/app/inventory', perm: 'inventory' },
  ],
}

const ACTIONS = [
  { to: '/app/crm/call-desk', label: 'Take a patient call', icon: 'phoneIn', module: 'crm', perm: 'calls' },
  { to: '/app/crm/leads?new=1', label: 'Add a patient lead', icon: 'userPlus', module: 'crm', perm: 'patients' },
  { to: '/app/providers', label: 'Register a provider', icon: 'stethoscope', module: 'ops', perm: 'creds' },
  { to: '/app/staff', label: 'Add staff member', icon: 'userPlus', module: 'ops', perm: 'staff' },
  { to: '/app/vendors', label: 'Add vendor + BAA', icon: 'building', module: 'ops', perm: 'vendors' },
  { to: '/app/inventory', label: 'Check supplies and requests', icon: 'grid', module: 'ops', perm: 'inventory' },
  { to: '/app/document-vault', label: 'Open the document vault', icon: 'folder', module: 'ops', perm: 'docvault' },
  { to: '/app/training', label: 'Continue training', icon: 'star', module: 'ops', perm: 'training' },
  { to: '/app/resources', label: 'Browse resources', icon: 'bookmark', module: 'ops', perm: 'resources' },
  { to: '/app/email-campaigns', label: 'Plan an email campaign', icon: 'mail', module: 'mkt', perm: 'email' },
  { to: '/app/timeclock', label: 'Open the time clock', icon: 'clock', module: 'tc', perm: 'timeclock' },
  { to: '/app/timeclock/approvals', label: 'Approve timesheets', icon: 'checkSquare', module: 'tc', perm: 'tcadmin' },
  { to: '/app/projects/my-tasks', label: 'See my project tasks', icon: 'board', module: 'pm', perm: 'projects' },
  { to: '/app/my-work?new=1', label: 'Add a task', icon: 'checkSquare', always: true },
  { to: '/app/calendar?new=1', label: 'Schedule a team event', icon: 'calendar', always: true },
  { to: '/app/board?new=1', label: 'Post a team update', icon: 'board', always: true },
]

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** Widgets added after a person saved their layout: shown once, then their choice is kept. */
const ADDED_LATER = ['inbox']

function readWidgets(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return DEFAULT_WIDGETS
    const saved = JSON.parse(raw)
    const known = JSON.parse(localStorage.getItem(`${key}.known`) || '[]')
    const fresh = ADDED_LATER.filter((id) => !known.includes(id) && !saved.includes(id))
    if (fresh.length) {
      localStorage.setItem(`${key}.known`, JSON.stringify([...known, ...fresh]))
      const next = [...saved, ...fresh]
      localStorage.setItem(key, JSON.stringify(next))
      return next
    }
    return saved
  } catch {
    return DEFAULT_WIDGETS
  }
}

export default function HomePage() {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [ws, setWs] = useState(null)
  const [mail, setMail] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const todayMeetings = useTodayMeetings()
  const widgetKey = `utessa.home.${user?.userId}.widgets`
  const [shown, setShown] = useState(() => readWidgets(widgetKey))

  /* Home is built from the person's role: only modules, numbers, alerts and shortcuts the role can
     open appear. A role with just Inventory sees an Inventory overview, not the whole practice. */
  const services = user?.accessServices
  const perms = permissionsFor(user?.role)
  const canModules = perms.has('settings')
  const enabled = accessibleModuleIds(user?.role, services)
  const myModules = MODULES.filter((m) => enabled.includes(m.id)).map((m) => ({ ...m, home: moduleHome(user?.role, services, m.id) || m.home }))
  // Modules the practice hasn't turned on: only people who can turn modules on are shown these.
  const practiceModules = enabledModuleIds(user?.enabledServices)
  const otherModules = canModules ? MODULES.filter((m) => !practiceModules.includes(m.id)) : []
  const pageGroups = navForRole(user?.role, services)
  const pageCount = pageGroups.reduce((n, g) => n + g.items.length, 0)
  const sees = (perm) => canOpen(user?.role, services, perm)

  useEffect(() => {
    let alive = true
    ;(async () => {
      setLoading(true)
      setError('')
      const [dash, work, counts] = await Promise.allSettled([api(`/api/v1/dashboard/summary?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')}`), workspace.summary(), mailApi.counts()])
      if (!alive) return
      if (counts.status === 'fulfilled') setMail(counts.value)
      if (dash.status === 'fulfilled') setSummary(dash.value)
      else setError(dash.reason?.message || 'Could not load dashboard')
      if (work.status === 'fulfilled') setWs(work.value)
      setLoading(false)
    })()
    return () => { alive = false }
  }, [])

  function toggleWidget(id) {
    setShown((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      try { localStorage.setItem(widgetKey, JSON.stringify(next)) } catch { /* optional */ }
      return next
    })
  }
  /* In edit mode every widget is rendered (hidden ones dimmed) so it can be switched back on in place */
  const show = (id) => editing || shown.includes(id)
  const wprops = (id) => ({ editing, visible: shown.includes(id), onToggle: () => toggleWidget(id) })
  const hiddenCount = WIDGETS.filter((w) => !shown.includes(w.id)).length

  const kpiGroups = myModules
    .map((m) => ({ module: m, kpis: (MODULE_KPIS[m.id] || []).filter((k) => sees(k.perm) && (summary == null || summary[k.field] != null)) }))
    .filter((g) => g.kpis.length)
  const roleActions = ACTIONS.filter((a) => !a.always && sees(a.perm) && !(a.module && isModulePaused(a.module)))
  const actions = [...roleActions, ...ACTIONS.filter((a) => a.always)].slice(0, 6)
  const attention = (summary?.attention || []).filter((a) => !a.module || enabled.includes(a.module))
  const today = new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
  const firstName = (user?.fullName || '').split(/\s+/)[0]

  return (
    <div className="mx-auto w-full max-w-[1180px] pb-6">
      {!user?.emailVerified && (
        <div className="mb-5 rounded-[5px] border border-danger-100 bg-danger-50 px-4 py-3 text-[13.5px] text-danger-700">
          <b>Verify your email</b> to unlock patient-information features for this practice.
        </div>
      )}
      <GoogleConnectPrompt />

      {/* Greeting header */}
      <div className="mb-7 mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="m-0 text-[13.5px] text-mist-600">{today}</p>
          <h1 className="page-title m-0 mt-1">{greeting()}, {firstName}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            {myModules.map((m) => (
              <PausableLink key={m.id} to={m.home} paused={isModulePaused(m.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-mist-200 bg-white px-3 py-1 text-[12px] font-semibold text-mist-600 no-underline transition hover:border-brand-200">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.accent }} />
                {m.name}
              </PausableLink>
            ))}
          </div>
        </div>
        {editing ? (
          <button type="button" onClick={() => setEditing(false)} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-[13.5px] font-semibold text-white transition hover:bg-brand-700">
            <Icon name="check" className="h-4 w-4" strokeWidth={2.4} />
            Done editing
          </button>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="flex min-h-9 items-center gap-1.5 rounded-lg border border-mist-300 bg-white px-3.5 text-[13.5px] font-semibold text-ink-950 transition hover:bg-mist-50">
            <Icon name="edit" className="h-4 w-4" />
            Edit dashboard
            {hiddenCount > 0 && <span className="rounded-md bg-mist-50 px-1.5 text-[11px] text-mist-500">{hiddenCount} hidden</span>}
          </button>
        )}
      </div>

      {editing && (
        <div className="mb-6 flex items-center gap-3 rounded-[5px] border border-dashed border-brand-200 bg-mist-25 px-4 py-3 text-[13px] text-mist-600">
          <Icon name="info" className="h-4 w-4 shrink-0 text-brand-700" />
          Use the eye button on each card to show or hide it. Hidden cards are dimmed while you edit and disappear when you are done.
        </div>
      )}

      {error && (
        <p className="mb-5 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-[13.5px] font-semibold text-danger-600">{error}</p>
      )}

      <div className="space-y-5">
        {/* Module overview — only modules the practice picked */}
        {show('overview') && kpiGroups.map(({ module: m, kpis }) => (
          <Widget key={m.id} {...wprops('overview')} icon={m.icon} title={`${m.name} overview`} right={isModulePaused(m.id) ? <span className="text-[13px] text-mist-500">Coming soon</span> : <Link to={m.home} className="text-[13px] font-medium text-mist-600 no-underline hover:text-ink-950">Open {m.name} →</Link>}>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
              {kpis.map((k) => (
                <PausableLink key={k.key} to={k.to} paused={isModulePaused(m.id)} className="group rounded-[5px] border border-mist-200 bg-white p-4 no-underline transition hover:border-brand-200">
                  <div className={`font-mono text-[28px] font-semibold leading-tight tracking-[-0.03em] ${k.danger && summary?.[k.field] > 0 ? 'text-danger-600' : 'text-ink-950'}`}>
                    {loading && summary == null ? '—' : (summary?.[k.field] ?? 0)}
                  </div>
                  <div className="mt-1 text-[13px] text-mist-600">{k.label}</div>
                </PausableLink>
              ))}
            </div>
          </Widget>
        ))}

        {/* Your pages — what this role can open, grouped by module (small roles only; big ones use the menu) */}
        {show('pages') && pageCount > 0 && pageCount <= 12 && (
          <Widget {...wprops('pages')} icon="grid" title="Your pages">
            <div className="grid gap-4 md:grid-cols-2">
              {pageGroups.map((g) => (
                <div key={g.title}>
                  <p className="m-0 mb-2 text-[12.5px] font-semibold text-mist-600">{g.title}</p>
                  <div className="flex flex-col gap-1.5">
                    {g.items.map((i) => (
                      <PausableLink key={i.id} to={i.to} paused={isModulePaused(i.service)} className="group flex items-center justify-between rounded-[5px] border border-mist-200 bg-white px-3 py-2.5 text-[13.5px] font-semibold text-ink-950 no-underline transition hover:border-brand-200 hover:bg-mist-25">
                        {i.label}
                        <span className="text-mist-500 transition group-hover:translate-x-0.5 group-hover:text-ink-950">{isModulePaused(i.service) ? 'Coming soon' : '→'}</span>
                      </PausableLink>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Widget>
        )}

        {/* My work */}
        {show('mywork') && (
          <Widget {...wprops('mywork')} icon="checkSquare" title="My work" right={<Link to="/app/my-work" className="text-[13px] font-medium text-mist-600 no-underline hover:text-ink-950">Open My work →</Link>}>
            <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
              <div className="grid grid-cols-3 gap-2 lg:grid-cols-1">
                <MiniStat label="Open" value={ws?.myOpenTasks} />
                <MiniStat label="Due today" value={ws?.dueToday} />
                <MiniStat label="Overdue" value={ws?.overdue} danger={ws?.overdue > 0} />
              </div>
              <div className="rounded-[5px] border border-mist-200">
                {(ws?.myTasks || []).length ? (
                  <ul className="m-0 list-none p-0">
                    {ws.myTasks.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 border-b border-info-50 px-4 py-3 last:border-0">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${t.priority === 'URGENT' ? DOT.red : t.priority === 'HIGH' ? DOT.amber : DOT.teal}`} />
                        <Link to="/app/my-work" className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink-950 no-underline">{t.title}</Link>
                        {t.dueDate && <span className="shrink-0 text-[12px] text-mist-500">{relativeDay(t.dueDate)}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Promo
                    title="Plan your day in one place"
                    text="Add personal to-dos or hand work to a teammate. Everything assigned to you lands here."
                    cta="Add a task"
                    to="/app/my-work?new=1"
                  />
                )}
              </div>
            </div>
          </Widget>
        )}

        {/* Inbox (only once an email account or team mailbox is connected) */}
        {show('inbox') && (editing || mail?.connected) && (
          <Widget {...wprops('inbox')} icon="inbox" title="Inbox" right={<Link to="/app/inbox" className="text-[13px] font-medium text-mist-600 no-underline hover:text-ink-950">Open Inbox →</Link>}>
            <div className="grid grid-cols-3 gap-2">
              <MiniStat to="/app/inbox" label="Unread in your email" value={mail?.unread} />
              <MiniStat to="/app/inbox" label="Unread in team mailboxes" value={mail?.teamUnread} />
              <MiniStat to="/app/inbox" label="Team emails assigned to you" value={mail?.assignedToMe} />
            </div>
          </Widget>
        )}

        {/* Today's meetings (only with Google Calendar connected) */}
        {show('meetings') && todayMeetings.connected && (
          <Widget {...wprops('meetings')} icon="calendar" title="Today's meetings" right={<Link to="/app/calendar" className="text-[13px] font-medium text-mist-600 no-underline hover:text-ink-950">Open calendar →</Link>}>
            <TodayMeetingsList rows={todayMeetings.rows} />
          </Widget>
        )}

        {/* Coming up */}
        {show('calendar') && (
          <Widget {...wprops('calendar')} icon="calendar" title="Coming up" right={<Link to="/app/calendar" className="text-[13px] font-medium text-mist-600 no-underline hover:text-ink-950">Open calendar →</Link>}>
            {(ws?.upcomingEvents || []).length ? (
              <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
                {ws.upcomingEvents.map((e) => {
                  const d = new Date(e.startsAt)
                  return (
                    <li key={e.id} className="flex items-center gap-3 rounded-[5px] border border-mist-200 p-3">
                      <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-mist-50 leading-none">
                        <span className={`text-[12px] font-semibold ${d.toDateString() === new Date().toDateString() ? 'text-sun-600' : 'text-brand-600'}`}>{d.toLocaleDateString([], { month: 'short' })}</span>
                        <span className="text-[15px] font-semibold text-ink-950">{d.getDate()}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold text-ink-950">{e.title}</span>
                        <span className="block text-[12.5px] text-mist-500">{e.allDay ? 'All day' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}{e.location ? ` · ${e.location}` : ''}</span>
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="overflow-hidden rounded-[5px] border border-mist-200">
                <div className="grid md:grid-cols-[1fr_300px]">
                  <Promo
                    title="Keep the whole practice in sync"
                    text={`Schedule huddles, trainings and time off on the shared calendar.${sees('appointments') ? ' CRM appointments show up there too.' : ''}`}
                    cta="Schedule an event"
                    to="/app/calendar?new=1"
                  />
                  <CalendarArt />
                </div>
              </div>
            )}
          </Widget>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Needs attention */}
          {show('attention') && (
            <Widget {...wprops('attention')} icon="alert" title="Needs attention" right={<span className="rounded-md bg-brand-50 px-2.5 py-1 text-[12px] font-semibold text-brand-700">Live</span>}>
              <ul className="m-0 list-none p-0">
                {attention.map((item) => (
                  <li key={item.title} className="flex gap-3 border-b border-info-50 py-3 last:border-0">
                    <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[item.tone] || DOT.teal}`} />
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-[13.5px] font-semibold text-ink-950">{item.title}</p>
                      <p className="m-0 mt-0.5 text-[13px] text-mist-600">{item.meta}</p>
                    </div>
                  </li>
                ))}
                {!loading && !attention.length && <li className="py-3 text-[13.5px] text-mist-600">You&apos;re all caught up.</li>}
              </ul>
            </Widget>
          )}

          {/* Quick actions */}
          {show('actions') && (
            <Widget {...wprops('actions')} icon="sparkles" title="Quick actions">
              <div className="grid gap-2 sm:grid-cols-2">
                {actions.map((a) => (
                  <Link key={a.label} to={a.to} className="group flex items-center gap-3 rounded-[5px] border border-mist-200 px-3 py-2.5 text-[13.5px] font-semibold text-ink-950 no-underline transition hover:border-brand-200 hover:bg-mist-25">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-brand-600/20 bg-white text-brand-700">
                      <Icon name={a.icon} className="h-4 w-4" />
                    </span>
                    <span className="flex-1">{a.label}</span>
                    <span className="text-mist-500 transition group-hover:translate-x-0.5 group-hover:text-ink-950">→</span>
                  </Link>
                ))}
              </div>
            </Widget>
          )}
        </div>

        {/* Team board */}
        {show('board') && (
          <Widget {...wprops('board')} icon="board" title="Team board" right={<Link to="/app/board" className="text-[13px] font-medium text-mist-600 no-underline hover:text-ink-950">View all →</Link>}>
            {(ws?.announcements || []).length ? (
              <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3">
                {ws.announcements.map((a) => (
                  <li key={a.id} className={`rounded-[5px] border p-4 ${a.category === 'URGENT' ? 'border-danger-200 bg-danger-50' : 'border-mist-200'}`}>
                    <p className="m-0 flex items-center gap-1.5 text-[12px] font-semibold text-mist-500">
                      {a.pinned && <Icon name="pin" className="h-3 w-3 text-brand-700" />}{a.category.toLowerCase()} · {timeAgo(a.createdAt)}
                    </p>
                    <p className="m-0 mt-1.5 text-[13.5px] font-semibold text-ink-950">{a.title}</p>
                    <p className="m-0 mt-1 line-clamp-2 text-[13px] text-mist-600">{a.body}</p>
                    <p className="m-0 mt-2 text-[12px] text-mist-500">— {a.authorName || 'Team'}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-[5px] border border-mist-200">
                <Promo title="Share updates with everyone" text="Post schedule changes, policy reminders and team wins. Everyone sees them here and on the Team board." cta="Post an update" to="/app/board?new=1" />
              </div>
            )}
          </Widget>
        )}

        {/* Discover modules */}
        {show('discover') && otherModules.length > 0 && (
          <Widget {...wprops('discover')} icon="apps" title="Discover modules" right={<Link to="/app/modules" className="text-[13px] font-medium text-mist-600 no-underline hover:text-ink-950">Apps & modules →</Link>}>
            <div className="grid gap-3 md:grid-cols-3">
              {otherModules.map((m) => (
                <Link key={m.id} to="/app/modules" className="flex items-start gap-3 rounded-[5px] border border-mist-200 p-4 no-underline transition hover:border-brand-200">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-white" style={{ borderColor: `${m.accent}33`, color: m.accent }}>
                    <Icon name={m.icon} className="h-[18px] w-[18px]" />
                  </span>
                  <span>
                    <span className="block text-[13.5px] font-semibold text-ink-950">{m.fullName}</span>
                    <span className="block text-[12.5px] text-mist-500">{m.tagline}</span>
                  </span>
                </Link>
              ))}
            </div>
          </Widget>
        )}

        {!editing && !shown.length && (
          <div className="rounded-[5px] border border-dashed border-mist-200 px-6 py-14 text-center">
            <p className="m-0 text-[14px] font-semibold text-ink-950">Your Home is empty</p>
            <p className="m-0 mt-1 text-[13.5px] text-mist-500">Click <b>Edit dashboard</b> to bring cards back.</p>
          </div>
        )}
      </div>
    </div>
  )
}

/* Card frame used by every widget. In edit mode it shows a show/hide control and dims when hidden. */
function Widget({ icon, title, right, children, editing, visible = true, onToggle }) {
  return (
    <section className={`relative rounded-[5px] border bg-white p-5 transition md:p-6 ${editing ? (visible ? 'border-brand-200 ring-2 ring-brand-200/25' : 'border-dashed border-mist-200 opacity-50') : 'border-mist-200'}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="m-0 flex items-center gap-2 text-[15px] font-semibold text-ink-950">
          <Icon name={icon} className="h-4 w-4 text-mist-600" />
          {title}
        </h2>
        {editing ? (
          <button
            type="button"
            onClick={onToggle}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-semibold transition ${visible ? 'border-brand-200 bg-brand-50 text-brand-700' : 'border-mist-200 bg-white text-mist-500'}`}
          >
            <EyeIcon off={!visible} />
            {visible ? 'Shown' : 'Hidden'}
          </button>
        ) : right}
      </div>
      {children}
    </section>
  )
}

function EyeIcon({ off }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  )
}

function MiniStat({ label, value, danger, to = '/app/my-work' }) {
  return (
    <Link to={to} className="rounded-[5px] border border-mist-200 bg-mist-25 px-4 py-3 no-underline transition hover:border-brand-200">
      <span className={`block font-mono text-[22px] font-semibold leading-tight ${danger ? 'text-danger-600' : 'text-ink-950'}`}>{value ?? '—'}</span>
      <span className="mt-1 block text-[12.5px] text-mist-500">{label}</span>
    </Link>
  )
}

function Promo({ title, text, cta, to }) {
  return (
    <div className="p-6">
      <p className="m-0 text-[14px] font-semibold text-ink-950">{title}</p>
      <p className="m-0 mt-1.5 max-w-md text-[13.5px] leading-relaxed text-mist-600">{text}</p>
      <Link to={to} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-mist-200 px-3.5 py-2 text-[13.5px] font-semibold text-ink-950 no-underline transition hover:bg-mist-50">
        <Icon name="plus" className="h-4 w-4" />
        {cta}
      </Link>
    </div>
  )
}

/* Small decorative calendar mock for the empty "Coming up" state */
function CalendarArt() {
  return (
    <div className="relative hidden min-h-[180px] overflow-hidden bg-brand-50 md:block">
      <div className="absolute right-0 top-5 w-[230px] rounded-l-xl bg-white p-3">
        <p className="m-0 flex items-center gap-1.5 text-[11px] font-semibold text-mist-600"><Icon name="calendar" className="h-3.5 w-3.5" /> This week</p>
        {[['Mon', 'Team huddle', '#03767E'], ['Wed', 'HIPAA training', '#5C57D0'], ['Fri', 'Provider meeting', '#0E6EE6']].map(([day, label, color]) => (
          <div key={day} className="mt-2 flex items-center gap-2">
            <span className="w-7 text-[10px] font-semibold text-mist-500">{day}</span>
            <span className="flex-1 truncate rounded-md px-2 py-1 text-[10.5px] font-semibold" style={{ backgroundColor: `${color}1F`, color }}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* A link that is shown but can't be clicked while its module is paused ("coming soon"). */
function PausableLink({ paused, to, className, children }) {
  if (!paused) return <Link to={to} className={className}>{children}</Link>
  return (
    <span aria-disabled="true" title="Coming soon" className={`${className} cursor-not-allowed opacity-50`}>
      {children}
    </span>
  )
}
