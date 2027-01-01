import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, matchPath, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../shared/auth/AuthContext'
import { api } from '../shared/api/client'
import { Wordmark } from '../shared/ui/Logo'
import LogoLoader from '../shared/ui/LogoLoader'
import { accessibleModuleIds, moduleHome, navForRole, paidPages, permissionsFor, roleLabel, serviceAllowed, isModulePaused } from '../shared/security/roles'
import { tc as timeclock } from '../features/timeclock/timeclockApi'
import { pm as projectsApi } from '../features/projects/projectsApi'
import { workspace, WORKSPACE_CHANGED } from '../features/workspace/workspaceApi'
import { calendarApi, safeUrl } from '../features/calendar/calendarApi'
import UiIcon from '../shared/ui/Icon'
import countTone from '../shared/ui/countTone'
import PricingModal from '../features/dashboard/PricingModal'
import { clickedSuggestion } from '../features/workspace/suggestions'
import { billing } from '../features/billing/billingApi'
import GlobalSearch from '../features/crm/GlobalSearch'
import { RingCentralPhoneProvider } from '../features/crm/RingCentralPhone'
import { ModuleSidebarCard, ModuleTopRow, SaveShortcutButton, TrialCard, sidebarOrder, useModuleModel, useSidebarCollapse } from './ModuleNav'
import { LogoCRM, LogoMarketing, LogoOps, LogoProjects, LogoTimeClock } from '../shared/ui/ModuleLogos'
import WelcomeTour, { saveToursSeen, savedTourProgress, takeLegacyToursSeen } from '../features/onboarding/WelcomeTour'
import WelcomeAnimation from './WelcomeAnimation'
import { AssistantButton, AssistantPanel } from '../features/assistant/AssistantPanel'
import { tools as toolsApi } from '../features/tools/toolsApi'
import { myAccount, useMyAccount } from '../features/team/teamApi'
import { MAIL_CHANGED, mailApi } from '../features/dashboard/mailApi'

/* The sign-up animation plays once per user, right after signup. */
const welcomeSeenKey = (userId) => `utessa.welcomeLoaderSeen.${userId || 'me'}`

/* ─── Icons ─────────────────────────────────────────────────────────────── */
function IconDiamond({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 4h12l4 5.5L12 21 2 9.5 6 4z" />
      <path d="M2 9.5h20" />
      <path d="M10 4l-2.5 5.5L12 21l4.5-11.5L14 4" />
    </svg>
  )
}
function IconBell({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 4.5-2 6-2 6h16s-2-1.5-2-6" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}
function IconHelp({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><circle cx="12" cy="17" r="0.5" fill="currentColor" />
    </svg>
  )
}
function IconChevronDown({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}
/* Sidebar nav icons */
function IconHome({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12L12 3l9 9" /><path d="M9 21V12h6v9" /><path d="M5 10v11h14V10" />
    </svg>
  )
}

function IconApps({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><path d="M17 13.5v7M13.5 17h7" />
    </svg>
  )
}
function IconPlus({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

/* ─── Section definitions ───────────────────────────────────────────────── */
const MAIN_SECTIONS = [
  { id: 'dashboard', label: 'Home', icon: IconHome, to: '/app', color: '#03767E' },
  { id: 'ops', label: 'Operations', icon: LogoOps, to: '/app/providers', color: '#2F5D78', module: 'ops' },
  { id: 'crm', label: 'Patient Access', icon: LogoCRM, to: '/app/crm', color: '#2BBFBF', module: 'crm' },
  { id: 'mkt', label: 'Marketing', icon: LogoMarketing, to: '/app/marketing', color: '#7F88DD', module: 'mkt' },
  { id: 'tc', label: 'Time Clock', icon: LogoTimeClock, to: '/app/timeclock', color: '#E5AE1B', module: 'tc' },
  { id: 'pm', label: 'Projects', icon: LogoProjects, to: '/app/projects', color: '#4F7FD8', module: 'pm' },
]

/*
 * Always-on tools — every practice gets these, whatever modules were picked.
 * Each user picks which ones sit on the rail (Personalize sidebar); the rest open from "Tools".
 */
const CORE_TOOLS = [
  { id: 'my-work', label: 'My work', icon: 'checkSquare', to: '/app/my-work', hint: 'Your tasks across every module' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar', to: '/app/calendar', hint: 'Team events and appointments' },
  { id: 'inbox', label: 'Inbox', icon: 'inbox', to: '/app/inbox', hint: 'Team email linked to records', notInTools: true },
  { id: 'notes', label: 'Notes', icon: 'note', to: '/app/notes', hint: 'Private or shared notes' },
  { id: 'board', label: 'Team board', icon: 'board', to: '/app/board', hint: 'Announcements and updates' },
  { id: 'directory', label: 'Directory', icon: 'phone', to: '/app/directory', hint: 'Labs, pharmacies, payers: phone and fax' },
  { id: 'writer', label: 'AI Writer', icon: 'sparkles', to: '/app/writer', hint: 'Letters, appeals, prior auths, memos' },
  { id: 'reader', label: 'AI Document reader', icon: 'paperclip', to: '/app/reader', hint: 'Summary, dates and next steps from a file' },
  { id: 'incidents', label: 'Incident reports', icon: 'alert', to: '/app/incidents', hint: 'Safety events, injuries, privacy breaches' },
  // notInTools: each of these opens from one place only, never from Tools or the rail.
  // Inbox, Team and Apps & modules have icons in the top bar; Settings is in the profile menu.
  { id: 'team', label: 'Team', icon: 'users', to: '/app/team', hint: 'People in your practice', notInTools: true },
  { id: 'modules', label: 'Apps', icon: 'apps', to: '/app/modules', hint: 'Add or remove modules', notInTools: true },
  { id: 'setup', label: 'Setup', icon: 'settings', to: '/app/setup', hint: 'Practice profile and settings', notInTools: true },
]
const CORE_BY_ID = Object.fromEntries(CORE_TOOLS.map(t => [t.id, t]))
/* Planned tools: shown in the Tools panel as "Soon" only. Nothing opens yet; give one a page and move it into CORE_TOOLS when it is built. */
const SOON_TOOLS = [
  { id: 'eligibility', label: 'Eligibility check', icon: 'shield', hint: 'Check a patient’s insurance coverage before the visit' },
  { id: 'prior-auth', label: 'Prior auth tracker', icon: 'list', hint: 'Track each prior authorization from request to answer' },
  { id: 'codes', label: 'Code lookup', icon: 'hash', hint: 'Search ICD-10, CPT and HCPCS codes' },
  { id: 'estimates', label: 'Cost estimates', icon: 'chart', hint: 'Good faith estimates for self-pay patients' },
  { id: 'policies', label: 'Policies & SOPs', icon: 'bookmark', hint: 'Practice policies staff read and sign' },
  { id: 'forms', label: 'Form builder', icon: 'edit', hint: 'Intake, consent and survey forms' },
  { id: 'voice-notes', label: 'Voice notes', icon: 'message', hint: 'Speak a note and get clean text back' },
  { id: 'rooms', label: 'Room booking', icon: 'building', hint: 'Book exam rooms and shared equipment' },
]
/* Tools that need a page permission; the rest are the always-on workspace every role gets. */
const TOOL_PERMISSION = { modules: 'settings', setup: 'setup' }
const toolAllowed = (perms, tool) => !TOOL_PERMISSION[tool.id] || perms.has(TOOL_PERMISSION[tool.id])
const DEFAULT_PINNED = ['my-work', 'calendar', 'notes', 'board']

/* Page titles used by Shortcuts */
const PAGE_LABELS = {
  '/app': 'Home',
  '/app/automations': 'Automations',
  ...Object.fromEntries(CORE_TOOLS.map(t => [t.to, t.label === 'Apps' ? 'Apps & modules' : t.label])),
}

function readPref(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}
function writePref(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* preferences are optional */ }
}

const SECTION_TITLE_MAP = {
  dashboard: ['Dashboard'],
  ops: ['Operations'],
  crm: ['Patient Access'],
  mkt: ['Marketing & outreach'],
  tc: ['Time clock'],
  pm: ['Projects'],
}

/* True once someone was signed in since the page loaded. Someone who opens an emailed link while signed out gets that
   page after signing in; after a sign-out the next person starts at Home. */
let hadSession = false

/* ─── AppShell ──────────────────────────────────────────────────────────── */
export default function AppShell() {
  const { user, loading, logout, isAuthenticated, recheck } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => { if (isAuthenticated) hadSession = true }, [isAuthenticated])

  const [welcomeLoader, setWelcomeLoader] = useState(() => {
    if (!location.state?.firstDashboard) return false
    try { return !localStorage.getItem(welcomeSeenKey(user?.userId)) } catch { return true }
  })
  /* Guided tour: every module page by page right after signup (once the sign-up animation is done), and
     just one module's pages the first time someone opens that module. */
  const [signupTour, setSignupTour] = useState(() => Boolean(location.state?.firstDashboard))
  const [tour, setTour] = useState(null)
  // Tours this person has seen: from the server (user.toursSeen), updated right away when one closes.
  const [toursSeen, setToursSeen] = useState(() => new Set(user?.toursSeen || []))
  // Only ever grows, so merge: a profile refresh can't bring back a tour whose save is still on its way.
  useEffect(() => { setToursSeen((prev) => new Set([...prev, ...(user?.toursSeen || [])])) }, [user?.toursSeen])
  useEffect(() => {
    if (!user?.userId || user?.superAdmin) return
    const legacy = takeLegacyToursSeen(user.userId)
    if (legacy.length) saveToursSeen(legacy).then((all) => setToursSeen(new Set(all))).catch(() => {})
  }, [user?.userId, user?.superAdmin])
  const [profileOpen, setProfileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [pricingOpen, setPricingOpen] = useState(false)
  const [suggested, setSuggested] = useState(null)
  const [activeSection, setActiveSection] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [summary, setSummary] = useState(null)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [personalizeOpen, setPersonalizeOpen] = useState(false)
  const [pinned, setPinned] = useState(DEFAULT_PINNED)
  const [saved, setSaved] = useState([])
  const [recent, setRecent] = useState([])

  const [assistantOpen, setAssistantOpen] = useState(false)
  const [railOpen, setRailOpen] = useState(false)
  const closeAssistant = useCallback(() => setAssistantOpen(false), [])
  const profileRef = useRef(null)
  const notifRef = useRef(null)
  const createRef = useRef(null)
  const toolsRef = useRef(null)
  const shortcutsRef = useRef(null)

  /* Per-user rail preferences (pinned tools, saved shortcuts, recently viewed pages) */
  const prefKey = user?.userId ? `utessa.rail.${user.userId}` : null
  useEffect(() => {
    if (!prefKey) return
    setPinned(readPref(`${prefKey}.pinned`, DEFAULT_PINNED).filter(id => CORE_BY_ID[id]))
    setSaved(readPref(`${prefKey}.shortcuts`, []))
    setRecent(readPref(`${prefKey}.recent`, []))
  }, [prefKey])
  function savePinned(next) {
    setPinned(next)
    if (prefKey) writePref(`${prefKey}.pinned`, next)
  }
  function saveShortcuts(next) {
    setSaved(next)
    if (prefKey) writePref(`${prefKey}.shortcuts`, next)
  }

  /* Outside-click closes dropdowns */
  useEffect(() => {
    function h(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false)
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false)
      if (createRef.current && !createRef.current.contains(e.target)) setCreateOpen(false)
      if (toolsRef.current && !toolsRef.current.contains(e.target)) setToolsOpen(false)
      if (shortcutsRef.current && !shortcutsRef.current.contains(e.target)) setShortcutsOpen(false)
    }
    function onKey(e) {
      if (e.key !== 'Escape') return
      setProfileOpen(false)
      setNotifOpen(false)
      setCreateOpen(false)
      setToolsOpen(false)
      setShortcutsOpen(false)
    }
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', h)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  /* Signup → dashboard: mark the loader as seen and clear the one-time navigation flag,
     so a refresh or a later login never plays it again. */
  useEffect(() => {
    if (!location.state?.firstDashboard && !location.state?.bootDashboard) return
    if (location.state?.firstDashboard) {
      try { localStorage.setItem(welcomeSeenKey(user?.userId), '1') } catch { /* private mode: fine */ }
    }
    navigate(location.pathname, { replace: true, state: {} })
  }, [location.pathname, location.state, navigate, user?.userId])
  const finishWelcomeLoader = useCallback(() => setWelcomeLoader(false), [])

  /* Auto-detect active section from URL */
  useEffect(() => {
    const p = location.pathname
    if (p === '/app' || p === '/app/') { setActiveSection('dashboard'); return }
    const tool = CORE_TOOLS.find(t => p.startsWith(t.to))
    if (tool) { setActiveSection(tool.id); return }
    if (['/app/providers', '/app/staff', '/app/vendors', '/app/document-vault',
      '/app/resources', '/app/training', '/app/inventory', '/app/operations'].some(x => p.startsWith(x))) { setActiveSection('ops'); return }
    if (p.startsWith('/app/crm') || p.startsWith('/app/no-shows')) { setActiveSection('crm'); return }
    if (['/app/provider-leads', '/app/cms-search', '/app/email-campaigns',
      '/app/social', '/app/agents', '/app/marketing'].some(x => p.startsWith(x))) {
      // Paused module (coming soon): links, shortcuts and typed addresses go back to Home.
      if (isModulePaused('mkt')) { navigate('/app', { replace: true }); return }
      setActiveSection('mkt'); return
    }
    if (p.startsWith('/app/timeclock')) { setActiveSection('tc'); return }
    if (p.startsWith('/app/projects')) { setActiveSection('pm'); return }
  }, [location.pathname, navigate])

  /* The button of a suggestion email: count the click and open the plans on that module. Nothing is bought here. */
  useEffect(() => {
    if (!isAuthenticated || user?.superAdmin || !user?.onboardingDone) return
    const query = new URLSearchParams(location.search)
    const token = query.get('suggestion')
    if (!token) return
    clickedSuggestion(token)
    const plans = query.get('plans')
    if (plans) {
      setSuggested(plans)
      setPricingOpen(true)
    }
    navigate(location.pathname, { replace: true })
  }, [isAuthenticated, user?.superAdmin, user?.onboardingDone, location.pathname, location.search, navigate])

  /* Close rail popovers on navigation */
  useEffect(() => { setToolsOpen(false); setShortcutsOpen(false) }, [location.pathname])

  /* Recently viewed trail for Shortcuts */
  useEffect(() => {
    if (!prefKey) return undefined
    const path = location.pathname
    const t = setTimeout(() => {
      const label = PAGE_LABELS[path] || document.querySelector('main h1')?.textContent?.trim() || 'Page'
      const section = document.querySelector('[data-section-label]')?.getAttribute('data-section-label') || 'Workspace'
      setRecent(prev => {
        const next = [{ to: path, label, section }, ...prev.filter(r => r.to !== path)].slice(0, 8)
        writePref(`${prefKey}.recent`, next)
        return next
      })
    }, 600)
    return () => clearTimeout(t)
  }, [location.pathname, prefKey])

  /* The person's own photo and bell settings (My profile) */
  const account = useMyAccount(isAuthenticated && !user?.superAdmin && !!user?.onboardingDone)

  /* Workspace counters for real notifications */
  const loadSummary = useCallback(async () => {
    try {
      setSummary(await workspace.summary())
    } catch {
      /* notifications are optional */
    }
  }, [])
  useEffect(() => {
    setSummary(null)
    if (!isAuthenticated || user?.superAdmin || !user?.onboardingDone) return undefined
    loadSummary()
    const onChange = () => loadSummary()
    window.addEventListener(WORKSPACE_CHANGED, onChange)
    return () => window.removeEventListener(WORKSPACE_CHANGED, onChange)
  }, [isAuthenticated, user?.userId, user?.organizationId, user?.superAdmin, user?.onboardingDone, loadSummary])

  // Billing state from the backend: the trial banner shows only during a real trial.
  const [entitlements, setEntitlements] = useState(null)
  useEffect(() => {
    setEntitlements(null)
  }, [user?.userId, user?.organizationId])
  useEffect(() => {
    if (!isAuthenticated || user?.superAdmin || !user?.onboardingDone) return undefined
    let alive = true
    billing.entitlements().then((e) => { if (alive) setEntitlements(e) }).catch(() => {})
    return () => { alive = false }
  }, [isAuthenticated, user?.userId, user?.organizationId, user?.superAdmin, user?.onboardingDone, pricingOpen, location.pathname])

  // From a paid page's preview: the real page opens in its place as soon as the trial is on
  const startTrial = useCallback(async () => {
    const started = await billing.startTrial()
    await recheck()
    setEntitlements(started)
  }, [recheck])

  /* Everything below follows the person's role and the practice's plan: a page, module, tool or
     button the role can't open is not shown at all (instead of showing and then refusing). */
  const services = user?.accessServices
  const perms = permissionsFor(user?.role)
  const canBilling = perms.has('billing')
  const canManageTeam = perms.has('team')
  const canModules = perms.has('settings')
  const sections = useMemo(() => navForRole(user?.role, services), [user?.role, services, user?.tracksOwnTime])
  const enabledIds = useMemo(() => accessibleModuleIds(user?.role, services), [user?.role, services, sections])

  /* Incident reports for reviewers: new reports and HIPAA/OSHA deadlines */
  const canReviewIncidents = perms.has('incidents')
  const [incidentAlerts, setIncidentAlerts] = useState([])
  const loadIncidentAlerts = useCallback(async () => {
    if (!canReviewIncidents) { setIncidentAlerts([]); return }
    try {
      setIncidentAlerts(await toolsApi.incidentAlerts())
    } catch {
      /* alerts are optional */
    }
  }, [canReviewIncidents])
  useEffect(() => {
    setIncidentAlerts([])
    if (!isAuthenticated || user?.superAdmin || !user?.onboardingDone) return undefined
    loadIncidentAlerts()
    const t = setInterval(loadIncidentAlerts, 120000)
    return () => clearInterval(t)
  }, [isAuthenticated, user?.userId, user?.organizationId, user?.superAdmin, user?.onboardingDone, loadIncidentAlerts, location.pathname === '/app/incidents'])

  /* Inbox counts: own unread, team unread, team emails assigned to the person (top bar badge and bell) */
  const [mailCounts, setMailCounts] = useState(null)
  const loadMailCounts = useCallback(async () => {
    try {
      setMailCounts(await mailApi.counts())
    } catch {
      /* counts are optional */
    }
  }, [])
  useEffect(() => {
    setMailCounts(null)
    if (!isAuthenticated || user?.superAdmin || !user?.onboardingDone) return undefined
    loadMailCounts()
    const t = setInterval(loadMailCounts, 120000)
    window.addEventListener(MAIL_CHANGED, loadMailCounts)
    return () => { clearInterval(t); window.removeEventListener(MAIL_CHANGED, loadMailCounts) }
  }, [isAuthenticated, user?.userId, user?.organizationId, user?.superAdmin, user?.onboardingDone, loadMailCounts, location.pathname === '/app/inbox'])
  const inboxBadge = mailCounts ? (mailCounts.unread || 0) + (mailCounts.teamUnread || 0) : 0
  const mailItems = mailCounts?.assignedToMe > 0 ? [{
    id: 'mail-assigned',
    title: `${mailCounts.assignedToMe} team email${mailCounts.assignedToMe === 1 ? '' : 's'} assigned to you`,
    time: 'Inbox',
    to: '/app/inbox',
  }] : []

  /* Time Clock alerts (timesheets to approve, time off answers, missed clock-outs, late) under the bell */
  const tcOn = enabledIds.includes('tc')
  const [tcAlerts, setTcAlerts] = useState(null)
  const loadTcAlerts = useCallback(async () => {
    if (!tcOn) { setTcAlerts(null); return }
    try {
      setTcAlerts(await timeclock.alerts())
    } catch {
      setTcAlerts(null) /* alerts are optional */
    }
  }, [tcOn])
  useEffect(() => {
    loadTcAlerts()
    if (!tcOn) return undefined
    const t = setInterval(loadTcAlerts, 60000)
    return () => clearInterval(t)
  }, [loadTcAlerts, tcOn, user?.userId, user?.organizationId])
  const readTcAlert = (id) => { timeclock.readAlert(id).then(setTcAlerts).catch(() => {}) }
  const readAllTcAlerts = () => { timeclock.readAllAlerts().then(setTcAlerts).catch(() => {}) }

  /* Automation messages (credentials that expire, patients to call back) under the bell */
  const [autoAlerts, setAutoAlerts] = useState([])
  const autoOn = Boolean(isAuthenticated && user?.organizationId && !user?.superAdmin)
  const loadAutoAlerts = useCallback(async () => {
    if (!autoOn) { setAutoAlerts([]); return }
    try {
      setAutoAlerts(await api('/api/v1/automations/alerts'))
    } catch {
      setAutoAlerts([]) /* alerts are optional */
    }
  }, [autoOn])
  useEffect(() => {
    loadAutoAlerts()
    const t = setInterval(loadAutoAlerts, 120000)
    return () => clearInterval(t)
  }, [loadAutoAlerts, user?.userId, user?.organizationId])
  const readAutoAlerts = (id) => { api(`/api/v1/automations/alerts/read${id ? `?id=${id}` : ''}`, { method: 'POST' }).then(setAutoAlerts).catch(() => {}) }

  /* Calendar alerts: reconnect needed, meetings not saved, meetings starting soon (with Join), AI notes to review.
     They clear themselves once fixed or past. */
  const [calAlerts, setCalAlerts] = useState([])
  const calOn = Boolean(isAuthenticated && !user?.superAdmin && user?.onboardingDone)
  const loadCalAlerts = useCallback(async () => {
    if (!calOn) return
    try {
      const next = await calendarApi.googleAlerts()
      setCalAlerts(Array.isArray(next) ? next : [])
    } catch {
      setCalAlerts([]) /* alerts are optional */
    }
  }, [calOn])
  useEffect(() => {
    loadCalAlerts()
    const t = setInterval(loadCalAlerts, 60000)
    return () => clearInterval(t)
  }, [loadCalAlerts, user?.userId, user?.organizationId])

  /* Projects alerts (task given to you, comments, due soon, overdue) under the bell */
  const pmOn = enabledIds.includes('pm')
  const [pmAlerts, setPmAlerts] = useState(null)
  const seenStat = useRef(null)
  const loadPmAlerts = useCallback(async () => {
    if (!pmOn) { setPmAlerts(null); return }
    try {
      const next = await projectsApi.alerts()
      setPmAlerts(next)
      // A new STAT alert plays a short sound (once per alert)
      const stat = (next?.items || []).filter((a) => a.kind === 'STAT' && !a.read)
      const first = seenStat.current == null
      const fresh = stat.filter((a) => (first ? Date.now() - new Date(a.createdAt).getTime() < 10 * 60000 : !seenStat.current.has(a.id)))
      seenStat.current = new Set([...(seenStat.current || []), ...stat.map((a) => a.id)])
      if (fresh.length) playStatSound()
    } catch {
      setPmAlerts(null) /* alerts are optional */
    }
  }, [pmOn])
  useEffect(() => {
    loadPmAlerts()
    if (!pmOn) return undefined
    const t = setInterval(loadPmAlerts, 30000)
    return () => clearInterval(t)
  }, [loadPmAlerts, pmOn, user?.userId, user?.organizationId])
  const readPmAlert = (id) => { projectsApi.readAlert(id).then(setPmAlerts).catch(() => {}) }
  const readAllPmAlerts = () => { projectsApi.readAllAlerts().then(setPmAlerts).catch(() => {}) }

  /* A module added later (Apps & modules, Practice setup): play the short logo animation for just the
     new modules, over whatever page the user is on, then return them to it. */
  const [addLoader, setAddLoader] = useState(null)
  const [pageEl, setPageEl] = useState(null)
  const knownModules = useRef(null)
  const enabledKey = enabledIds.join(',')
  useEffect(() => {
    if (!user?.userId || !user?.onboardingDone || user?.superAdmin) return
    const ids = enabledKey ? enabledKey.split(',') : []
    const prev = knownModules.current
    knownModules.current = { userId: user.userId, ids }
    if (!prev || prev.userId !== user.userId) return
    const added = ids.filter((id) => !prev.ids.includes(id))
    if (added.length) setAddLoader(added)
  }, [enabledKey, user?.userId, user?.onboardingDone, user?.superAdmin])
  const finishAddLoader = useCallback(() => setAddLoader(null), [])
  /* Rail shows Home + only the modules this practice picked (and the role can open) */
  const railSections = MAIN_SECTIONS
    .filter(sec => !sec.module || enabledIds.includes(sec.module))
    // A module opens on the first page this role can use (e.g. Inventory), never on a page it can't.
    .map(sec => (sec.module ? { ...sec, to: moduleHome(user?.role, services, sec.module) || sec.to } : sec))
  const canSearchCrm = perms.has('patients') && serviceAllowed(services, 'patients')

  const activeSubItems = useMemo(() => {
    if (!activeSection) return []
    const titles = SECTION_TITLE_MAP[activeSection] || []
    return sections
      .filter(s => titles.some(t => s.title.toLowerCase() === t.toLowerCase()))
      .flatMap(s => s.items)
  }, [activeSection, sections])

  const tools = CORE_TOOLS.filter(t => !t.notInTools && toolAllowed(perms, t))
  const pinnedTools = pinned.map(id => CORE_BY_ID[id]).filter(t => t && !t.notInTools && toolAllowed(perms, t))
  const moreTools = tools.filter(t => !pinned.includes(t.id))
  const activeTool = CORE_BY_ID[activeSection]
  const toolsActive = !!activeTool && !activeTool.notInTools && !pinned.includes(activeTool.id)
  // A free account also sees the paid pages, with a crown
  const crmPages = sections.find(sec => sec.title === 'Patient Access')?.items
  const crmItems = (crmPages ? [...crmPages, ...paidPages(user?.role, services)] : []).map(item => ({
    ...item,
    end: item.to === '/app/crm' || !['/app/crm/leads', '/app/crm/patients', '/app/crm/opportunities', '/app/crm/referrals'].includes(item.to),
  }))
  const subItems = activeSection === 'crm' ? crmItems : activeSubItems
  const activeMeta = MAIN_SECTIONS.find(s => s.id === activeSection)
  const moduleMode = Boolean(activeMeta?.module && subItems.length > 0)
  const moduleModel = useModuleModel(moduleMode ? activeMeta : null, moduleMode ? subItems : [])
  const [pagesCollapsed, togglePagesCollapsed] = useSidebarCollapse()
  const showModuleSidebar = moduleMode && moduleModel.showSidebar

  /* Welcome tour — waits for any builder animation, then shows the signup tour once, or the
     module tour the first time this user opens a module. */
  // A paused module is left out and not marked as seen, so its tour still shows once it is back.
  const tourIds = useMemo(() => enabledIds.filter((id) => !isModulePaused(id)), [enabledIds])
  const tourProgressKey = user?.userId ? `utessa.tourProgress.${user.userId}` : null
  const tourModule = activeMeta?.module && tourIds.includes(activeMeta.module) ? activeMeta.module : null
  const loaderBusy = welcomeLoader || Boolean(addLoader)
  // A new office that came for a referral reads it first; the tour starts on the next page
  const openingReferral = location.pathname.startsWith('/app/crm/referrals/shared/')
  useEffect(() => {
    if (!user?.userId || user?.superAdmin || !user?.onboardingDone || loaderBusy || tour || openingReferral) return
    if (signupTour) { setSignupTour(false); setTour({ scope: 'full', modules: tourIds }); return }
    // A tour left half-way (browser closed) picks up where it stopped.
    const saved = savedTourProgress(tourProgressKey)
    const savedMods = (saved?.modules || []).filter((m) => tourIds.includes(m))
    const savedOnThisPage = saved?.scope === 'full' || (tourModule && savedMods.includes(tourModule))
    if (savedMods.length && savedOnThisPage && !(saved.scope === 'full' ? toursSeen.has('welcome') : savedMods.every((m) => toursSeen.has(m)))) {
      setTour({ scope: saved.scope, modules: saved.modules }); return
    }
    if (tourModule && !toursSeen.has(tourModule)) {
      setTour({ scope: 'module', modules: [tourModule] })
    }
  }, [user?.userId, user?.superAdmin, user?.onboardingDone, loaderBusy, tour, openingReferral, signupTour, tourModule, toursSeen, tourIds, tourProgressKey, location.pathname, location.search])
  const markToursSeen = useCallback((ids) => {
    setToursSeen((prev) => new Set([...prev, ...ids]))
    saveToursSeen(ids).catch(() => { /* not saved: the tour may show once more, that's fine */ })
  }, [])
  const markModuleToured = useCallback((id) => markToursSeen([id]), [markToursSeen])
  const finishTour = useCallback((to) => {
    if (tour) markToursSeen(tour.scope === 'full' ? ['welcome', ...tour.modules] : tour.modules)
    setTour(null)
    if (to) navigate(to)
  }, [tour, markToursSeen, navigate])
  // The pages each module's tour walks through: the sidebar pages this role can open.
  const tourPages = useMemo(() => Object.fromEntries(enabledIds.map((id) => [
    id,
    sidebarOrder(id, sections.filter(sec => (SECTION_TITLE_MAP[id] || []).some(t => t.toLowerCase() === sec.title.toLowerCase())).flatMap(sec => sec.items)),
  ])), [enabledIds, sections])

  if (loading) return <BootScreen label="Checking your secure session…" />
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={hadSession ? undefined : { next: location.pathname + location.search }} />
  }
  if (user?.superAdmin) return <Navigate to="/platform" replace />
  if (user && !user.onboardingDone) return <Navigate to="/welcome" replace />

  // "Days left · Upgrade" only while on the free trial without a plan chosen yet. Once the practice
  // has subscribed (even if Stripe still shows "trialing" until the first charge) there's nothing to upgrade.
  const planChosen = ['trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused'].includes(entitlements?.subscriptionStatus)
  const showTrial = canBilling && (entitlements ? entitlements.trialActive && !planChosen : false)
  const trialEnd = entitlements?.trialEndsAt ? new Date(entitlements.trialEndsAt) : user?.trialEndsAt ? new Date(user.trialEndsAt) : null
  const daysLeft = trialEnd ? Math.max(0, Math.ceil((trialEnd - Date.now()) / 86400000)) : 0
  const trialStart = user?.trialStartsAt ? new Date(user.trialStartsAt) : null
  const trialTotal = trialStart && trialEnd ? Math.max(1, Math.round((trialEnd - trialStart) / 86400000)) : 14
  const initials = user.fullName?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() ?? '??'
  const tcItems = (tcAlerts?.items || []).filter((a) => !a.read).slice(0, 6).map((a) => ({
    id: `tc-${a.id}`,
    tcId: a.id,
    urgent: ['AUTO_CLOCK_OUT', 'LATE', 'TIMESHEET_REJECTED', 'PTO_DENIED'].includes(a.kind),
    title: a.title,
    time: `Time clock · ${new Date(a.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`,
    to: a.link || '/app/timeclock',
  }))
  const pmItems = (pmAlerts?.items || []).filter((a) => !a.read).slice(0, 6).map((a) => ({
    id: `pm-${a.id}`,
    pmId: a.id,
    urgent: a.kind === 'OVERDUE' || a.kind === 'STAT',
    stat: a.kind === 'STAT',
    title: a.title,
    time: `Projects · ${new Date(a.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`,
    to: a.link || '/app/projects/my-tasks',
  }))
  const calItems = (calOn ? calAlerts : []).map((a) => ({
    id: `cal-${a.id}`,
    urgent: a.kind === 'RECONNECT',
    notice: a.kind === 'STARTING',
    title: a.kind === 'STARTING' ? `“${a.title}”` : a.title,
    // The Join button replaces the "· Join" hint.
    time: `Calendar · ${a.kind === 'STARTING' && a.joinUrl ? (a.detail || '').replace(/ · Join$/, '') : a.detail}`,
    to: a.link || '/app/calendar',
    join: a.kind === 'STARTING' ? safeUrl(a.joinUrl) : null,
  }))
  const autoItems = autoAlerts.slice(0, 6).map((a) => ({
    id: `auto-${a.id}`,
    autoId: a.id,
    urgent: a.urgent,
    notice: true,
    title: a.title,
    time: new Date(a.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
    to: a.link || '/app',
  }))
  // Incident reports to review and legal deadlines (reviewers only)
  const incidentItems = []
  const newIncidents = incidentAlerts.filter((a) => a.kind === 'NEW')
  if (newIncidents.length) {
    incidentItems.push({
      id: 'inc-new',
      urgent: newIncidents.some((a) => a.severe),
      notice: true,
      title: newIncidents.length === 1 ? `New incident report: ${newIncidents[0].title}` : `${newIncidents.length} new incident reports to review`,
      time: 'Incident reports',
      to: '/app/incidents',
    })
  }
  incidentAlerts.filter((a) => a.kind === 'DEADLINE').slice(0, 3).forEach((a) => {
    const left = Math.ceil((new Date(`${a.due}T00:00:00`) - new Date(new Date().toDateString())) / 86400000)
    incidentItems.push({
      id: `inc-due-${a.id}`,
      urgent: left <= 2,
      notice: true,
      title: `INC-${String(a.number).padStart(4, '0')}: legal deadline ${left < 0 ? 'missed' : left === 0 ? 'today' : `in ${left} day${left === 1 ? '' : 's'}`}`,
      time: a.title,
      to: '/app/incidents',
    })
  })
  // Groups the person turned off in My profile → Notifications stay out of the bell
  const bell = account?.bell || {}
  const notifications = [
    ...(bell.calendar === false ? [] : calItems),
    ...(bell.projects === false ? [] : pmItems),
    ...(bell.timeclock === false ? [] : tcItems),
    ...(bell.incidents === false ? [] : incidentItems),
    ...(bell.workspace === false ? [] : autoItems),
    ...(bell.workspace === false ? [] : buildNotifications(summary)),
    ...(bell.workspace === false ? [] : mailItems),
  ]
  const myWorkBadge = summary ? (summary.overdue || 0) + (summary.dueToday || 0) : 0

  /* Shortcuts — save any page, plus an automatic "recently viewed" trail */
  const currentPath = location.pathname
  const isSaved = saved.some(f => f.to === currentPath)
  function currentPageLabel() {
    if (PAGE_LABELS[currentPath]) return PAGE_LABELS[currentPath]
    const item = sections.flatMap(sec => sec.items).filter(i => currentPath === i.to || currentPath.startsWith(`${i.to}/`))
      .sort((a, b) => b.to.length - a.to.length)[0]
    const heading = document.querySelector('main h1')?.textContent?.trim()
    return heading || item?.label || 'Page'
  }
  function toggleShortcut() {
    if (isSaved) saveShortcuts(saved.filter(f => f.to !== currentPath))
    else saveShortcuts([...saved, { to: currentPath, label: currentPageLabel(), section: activeMeta?.label || 'Workspace' }].slice(-12))
  }
  const recentOthers = recent.filter(r => r.to !== currentPath && !saved.some(f => f.to === r.to)).slice(0, 5)
  const createActions = [
    { label: 'Task', icon: 'checkSquare', to: '/app/my-work?new=1' },
    { label: 'Calendar event', icon: 'calendar', to: '/app/calendar?new=1' },
    { label: 'Note', icon: 'note', to: '/app/notes?new=1' },
    { label: 'Team post', icon: 'board', to: '/app/board?new=1' },
    ...(canSearchCrm ? [{ label: 'Patient lead', icon: 'userPlus', to: '/app/crm/leads?new=1' }] : []),
  ]

  return (
    /* RingCentral browser phone: calls ring anywhere in the app for CRM users */
    <RingCentralPhoneProvider enabled={canSearchCrm && !user?.referralsOnly}>
    {/* Page shell — gray canvas */}
    <div ref={setPageEl} className="flex h-screen flex-col overflow-hidden bg-canvas text-ink-950">
      {welcomeLoader && (
        <WelcomeAnimation
          modules={enabledIds}
          practice={user.organizationName}
          person={user.role === 'OWNER' ? `${user.fullName || 'You'}, practice owner` : user.fullName}
          page={pageEl}
          onDone={finishWelcomeLoader}
        />
      )}
      {!welcomeLoader && addLoader && (
        <WelcomeAnimation key={addLoader.join(',')} mode="add" modules={addLoader} practice={user.organizationName} page={pageEl} onDone={finishAddLoader} />
      )}
      {tour && (
        <WelcomeTour
          key={`${tour.scope}:${tour.modules.join(',')}`}
          scope={tour.scope}
          modules={tour.modules}
          pages={tourPages}
          progressKey={tourProgressKey}
          firstName={(user.fullName || 'there').split(/\s+/)[0]}
          canInvite={perms.has('team')}
          onModuleDone={markModuleToured}
          onFinish={finishTour}
          onNavigate={navigate}
        />
      )}

      {/* ══ TOP ROW: one full-width bar · logo inside it ═════════════════ */}
      <div className="flex h-[80px] shrink-0 items-start pl-3 pr-3 pt-3">
      {/* ══════════════════════════════════════════════════════════════════
          TOP BAR  (floating card)
      ══════════════════════════════════════════════════════════════════ */}
      {/* Three columns: brand · search (centred in the bar) · actions. The side columns share the
          leftover width equally, so the search sits in the true middle whenever there is room. */}
      <header className="relative z-30 grid h-[68px] min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 overflow-hidden rounded-2xl border border-mist-200 bg-white pl-4 pr-2 shadow-[var(--shadow-card)]">

        <div className="flex min-w-0 items-center gap-2 justify-self-start sm:gap-3">
          <button
            type="button"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-mist-700 hover:bg-mist-50 md:hidden"
            aria-label={railOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={railOpen}
            onClick={() => setRailOpen((o) => !o)}
          >
            <UiIcon name="list" className="h-5 w-5" />
          </button>
          <Link to="/app" className="flex shrink-0 items-center no-underline" aria-label="Utessa home">
            <Wordmark large className="h-8 sm:h-11" />
          </Link>
          {user?.organizationName && (
            <span className="hidden max-w-[160px] truncate text-[13px] font-semibold text-navy lg:inline" title={user.organizationName}>
              {user.organizationName}
            </span>
          )}
          <span aria-hidden="true" className="hidden h-7 w-px shrink-0 bg-mist-200 md:block" />
          <span className="hidden md:inline-flex"><AssistantButton open={assistantOpen} onClick={() => setAssistantOpen(o => !o)} /></span>
          <span className="hidden xl:inline-flex"><UpNext events={summary?.upcomingEvents} onOpen={() => navigate('/app/calendar')} /></span>
        </div>

        {/* Global search (patients, leads, opportunities, partners) */}
        <div className="min-w-0">
          <GlobalSearch enabled={canSearchCrm} />
        </div>

        {/* Right: icon actions + avatar */}
        <div className="flex min-w-0 items-center gap-2.5 whitespace-nowrap justify-self-end">
          {/* Quick create */}
          <div className="relative" ref={createRef}>
            <button
              type="button"
              onClick={() => { setCreateOpen(o => !o); setNotifOpen(false); setProfileOpen(false) }}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-2.5 text-[13.5px] font-semibold text-white shadow-[0_4px_12px_-4px_rgba(30,142,148,0.55)] transition hover:bg-brand-700 sm:px-3.5"
            >
              <IconPlus className="h-4 w-4" />
              <span className="hidden sm:inline">New</span>
            </button>
            {createOpen && (
              <div className="menu-surface absolute right-0 top-12 z-50 w-56" role="menu">
                {createActions.map(a => (
                  <button
                    key={a.label}
                    type="button"
                    onClick={() => { setCreateOpen(false); navigate(a.to) }}
                    role="menuitem"
                    className="menu-item"
                  >
                    <UiIcon name={a.icon} />
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* See plans button — only for people who can change billing. Yellow = paid plan, like the crowns. */}
          {canBilling && <button
            type="button"
            onClick={() => setPricingOpen(true)}
            className="hidden h-9 items-center gap-1.5 rounded-lg border border-sun-400 bg-sun-400 px-3 text-[13.5px] font-semibold text-ink-950 transition hover:border-sun-300 hover:bg-sun-300 sm:flex"
          >
            <IconDiamond className="h-4 w-4" />
            See plans
          </button>}

          {/* Icon actions, grouped */}
          <div className="flex items-center gap-0.5 rounded-xl border border-mist-200 bg-mist-25 p-1">
          {/* Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => { setNotifOpen(o => !o); setProfileOpen(false); setCreateOpen(false); loadSummary(); loadTcAlerts(); loadCalAlerts(); loadIncidentAlerts(); loadAutoAlerts() }}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg text-mist-600 transition hover:bg-white hover:text-brand-700 hover:shadow-[0_1px_3px_rgba(17,20,58,0.1)]"
              aria-label="Notifications"
            >
              <IconBell className="h-5 w-5" />
              {notifications.length > 0 && (
                <span className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-mist-25 ${notifications.some(n => n.urgent) ? 'bg-danger-500' : 'bg-sun-400'}`} />
              )}
            </button>

            {notifOpen && (
              <div className="menu-panel absolute right-0 top-11 z-50 w-80">
                <div className="flex items-center justify-between border-b border-mist-100 px-4 py-3">
                  <p className="text-sm font-bold text-ink-950">Notifications</p>
                  {(tcItems.length > 0 || pmItems.length > 0 || autoItems.length > 0) && (
                    <button
                      type="button"
                      onClick={() => { if (tcItems.length) readAllTcAlerts(); if (pmItems.length) readAllPmAlerts(); if (autoItems.length) readAutoAlerts() }}
                      className="text-[11px] font-semibold text-info-600 hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <ul className="divide-y divide-mist-100">
                  {notifications.map(n => (
                    <li key={n.id} className="flex items-center hover:bg-mist-50">
                      <Link to={n.to} onClick={() => { setNotifOpen(false); if (n.tcId) readTcAlert(n.tcId); if (n.pmId) readPmAlert(n.pmId); if (n.autoId) readAutoAlerts(n.autoId) }} className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 no-underline">
                        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${n.urgent ? 'bg-danger-500' : n.notice ? 'bg-sun-500' : 'bg-info-600'}`} />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink-950">
                            {n.stat && <span className="mr-1.5 rounded-[5px] bg-danger-600 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-white">STAT</span>}
                            {n.title}
                          </p>
                          <p className="text-[11px] text-mist-500">{n.time}</p>
                        </div>
                      </Link>
                      {n.join && (
                        <a href={n.join} target="_blank" rel="noopener noreferrer" onClick={() => setNotifOpen(false)} className="mr-4 shrink-0 rounded-[5px] bg-brand-600 px-2.5 py-1 text-[11.5px] font-semibold text-white no-underline hover:bg-brand-700">
                          Join
                        </a>
                      )}
                    </li>
                  ))}
                  {!notifications.length && (
                    <li className="px-4 py-4 text-center text-xs text-mist-500">You&apos;re all caught up.</li>
                  )}
                </ul>
                <div className="px-4 py-2.5">
                  <Link to="/app/my-work" onClick={() => setNotifOpen(false)} className="block w-full text-center text-xs font-semibold text-info-600 hover:underline">
                    View my work
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Inbox */}
          <button
            type="button"
            onClick={() => navigate('/app/inbox')}
            className="relative flex h-8 w-8 items-center justify-center rounded-lg text-mist-600 transition hover:bg-white hover:text-brand-700 hover:shadow-[0_1px_3px_rgba(17,20,58,0.1)]"
            aria-label={inboxBadge ? `Inbox, ${inboxBadge} unread` : 'Inbox'}
            title={inboxBadge ? `Inbox: ${inboxBadge} unread` : 'Inbox'}
          >
            <UiIcon name="inbox" className="h-5 w-5" />
            {inboxBadge > 0 && (
              <span className={`absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none ring-2 ring-mist-50 ${countTone(false)}`}>
                {inboxBadge > 99 ? '99+' : inboxBadge}
              </span>
            )}
          </button>

          {/* Team — invite people (owner/admin) or see who is on the team (everyone else) */}
          <button
            type="button"
            onClick={() => navigate('/app/team')}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-white hover:text-brand-700 hover:shadow-[0_1px_3px_rgba(17,20,58,0.1)] ${location.pathname.startsWith('/app/team') ? 'bg-white text-brand-700 shadow-[0_1px_3px_rgba(17,20,58,0.1)]' : 'text-mist-600'}`}
            aria-label={canManageTeam ? 'Invite people' : 'Team'}
            title={canManageTeam ? 'Invite people' : 'Team'}
          >
            <UiIcon name={canManageTeam ? 'userPlus' : 'users'} className="h-5 w-5" />
          </button>

          {/* Apps & modules — only owner/admin can turn modules on or off */}
          {canModules && <button
            type="button"
            onClick={() => navigate('/app/modules')}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-white hover:text-brand-700 hover:shadow-[0_1px_3px_rgba(17,20,58,0.1)] ${location.pathname.startsWith('/app/modules') ? 'bg-white text-brand-700 shadow-[0_1px_3px_rgba(17,20,58,0.1)]' : 'text-mist-600'}`}
            aria-label="Apps and modules"
            title="Apps & modules"
          >
            <IconApps className="h-5 w-5" />
          </button>}

          {/* Help */}
          <button type="button" className="flex h-8 w-8 items-center justify-center rounded-lg text-mist-600 transition hover:bg-white hover:text-brand-700 hover:shadow-[0_1px_3px_rgba(17,20,58,0.1)]" aria-label="Help">
            <IconHelp className="h-5 w-5" />
          </button>

          </div>

          {/* Profile avatar */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => { setProfileOpen(o => !o); setNotifOpen(false); setCreateOpen(false) }}
              className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition hover:bg-brand-50 hover:ring-2 hover:ring-brand-200 ${profileOpen ? 'bg-brand-50 ring-2 ring-brand-200' : ''}`}
              aria-label="Profile"
              title={user.fullName}
            >
              {account?.hasPhoto ? (
                <img src={myAccount.photoUrl(account.photoUpdatedAt)} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-white outline outline-1 outline-brand-200" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink-900 text-[12.5px] font-bold text-white ring-2 ring-white outline outline-1 outline-brand-200">
                  {initials}
                </span>
              )}
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-[140px] truncate text-[13px] font-semibold text-ink-950">{user.fullName}</span>
                <span className="block max-w-[140px] truncate text-[11px] text-mist-500">{user.roleName || roleLabel(user.role)}</span>
              </span>
            </button>

            {profileOpen && (
              <div className="menu-panel absolute right-0 top-12 z-50 w-60" role="menu">
                <div className="border-b border-mist-100 px-4 py-3">
                  <p className="text-sm font-semibold text-ink-950">{user.fullName}</p>
                  <p className="text-xs text-mist-500">{user.roleName || roleLabel(user.role)}</p>
                </div>
                <ul className="py-1">
                  {[
                    { label: 'My profile', icon: 'user', to: '/app/profile' },
                    canBilling && { label: 'Billing', icon: 'creditCard', to: '/app/billing' },
                    perms.has('settings') && { label: 'Automations', icon: 'refresh', to: '/app/automations' },
                    perms.has('setup') && { label: 'Settings', icon: 'settings', to: '/app/setup' },
                    { label: 'Take the tour', icon: 'sparkles', action: () => { setTour({ scope: 'full', modules: tourIds }) } },
                  ].filter(Boolean).map(item => (
                    <li key={item.label} className="px-1.5">
                      <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); if (item.action) item.action(); else navigate(item.to) }} className="menu-item">
                        <UiIcon name={item.icon} />
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-mist-100 px-3 py-2">
                  <button
                    type="button"
                    onClick={logout}
                    className="w-full rounded-lg border border-danger-100 bg-danger-50 py-2 text-sm font-semibold text-danger-600 hover:bg-danger-100"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
      </div>

      <div className="flex min-h-0 flex-1">
      {railOpen && (
        <button type="button" className="fixed inset-0 z-30 bg-ink-950/30 md:hidden" aria-label="Close menu" onClick={() => setRailOpen(false)} />
      )}
      {/* ══ LEFT COLUMN: icon rail · module card ═════════════════════════ */}
      <div className={`shrink-0 flex-col ${railOpen ? 'fixed inset-y-0 left-0 z-40 flex bg-white pt-[80px] shadow-lg md:static md:bg-transparent md:pt-0 md:shadow-none' : 'hidden md:flex'}`}>
        <div className="flex min-h-0 flex-1 pb-3 pt-3">


        {/* ── Narrow icon sidebar (matches Monday's left icon rail) ─────── */}
        <nav
          aria-label="Main sections"
          className="hide-scrollbar relative z-20 flex w-[80px] flex-none flex-col items-center gap-1 overflow-y-auto py-1"
        >
          {/* Home + only the modules this practice picked */}
          <div className="flex w-full flex-col items-center gap-1.5">
            {railSections.map(sec => {
              const Icon = sec.icon
              const paused = sec.module && isModulePaused(sec.module)
              return (
                <RailItem
                  key={sec.id}
                  label={sec.label}
                  accent="#03767E"
                  active={!paused && activeSection === sec.id}
                  disabled={paused}
                  onClick={() => { setActiveSection(sec.id); setRailOpen(false); navigate(sec.to) }}
                >
                  {/* Every rail icon (Home and modules) uses one size, colour and stroke */}
                  <Icon className="h-[19px] w-[19px]" />
                </RailItem>
              )
            })}
          </div>

          <span className="my-1.5 h-px w-9 shrink-0 bg-mist-200" />

          {/* Always-on tools the user pinned (Personalize sidebar) */}
          <div className="flex w-full flex-col items-center gap-1.5">
            {pinnedTools.map(tool => (
              <RailButton
                key={tool.id}
                icon={tool.icon}
                label={tool.label}
                active={activeSection === tool.id}
                badge={tool.id === 'my-work' ? myWorkBadge : 0}
                badgeLate={summary?.overdue > 0}
                onClick={() => { setRailOpen(false); navigate(tool.to) }}
              />
            ))}

            {/* Shortcuts — saved pages + recently viewed */}
            <div className="relative" ref={shortcutsRef}>
              <RailButton icon="bookmark" label="Shortcuts" active={shortcutsOpen} onClick={() => { setShortcutsOpen(o => !o); setToolsOpen(false) }} />
              {shortcutsOpen && (
                <RailPopover width={288}>
                  <div className="flex items-center justify-between px-3 pb-1.5 pt-2">
                    <p className="m-0 text-[13px] font-bold text-ink-950">Shortcuts</p>
                    <button
                      type="button"
                      onClick={toggleShortcut}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <UiIcon name={isSaved ? 'check' : 'plus'} className="h-3.5 w-3.5" />
                      {isSaved ? 'This page saved' : 'Save this page'}
                    </button>
                  </div>
                  <ShortcutGroup title="Saved" empty="Save pages you open often — they show up here.">
                    {saved.map(f => (
                      <ShortcutRow key={f.to} item={f} icon="bookmark" onOpen={() => navigate(f.to)} onRemove={() => saveShortcuts(saved.filter(x => x.to !== f.to))} />
                    ))}
                  </ShortcutGroup>
                  <ShortcutGroup title="Recently viewed" empty="Pages you visit will appear here.">
                    {recentOthers.map(r => (
                      <ShortcutRow key={r.to} item={r} icon="history" onOpen={() => navigate(r.to)} />
                    ))}
                  </ShortcutGroup>
                </RailPopover>
              )}
            </div>

            {/* Tools — launcher for everything not on the rail */}
            <div className="relative" ref={toolsRef}>
              <RailButton icon="grid" label="Tools" active={toolsOpen || toolsActive} onClick={() => { setToolsOpen(o => !o); setShortcutsOpen(false) }} />
              {toolsOpen && (
                <RailPopover width={340}>
                  <div className="flex items-center justify-between px-3 pb-2 pt-2">
                    <p className="m-0 text-[13px] font-bold text-ink-950">Workspace tools</p>
                    <button
                      type="button"
                      onClick={() => { setToolsOpen(false); setPersonalizeOpen(true) }}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      <UiIcon name="edit" className="h-3.5 w-3.5" />
                      Personalize sidebar
                    </button>
                  </div>
                  {moreTools.length ? (
                    <div className="grid grid-cols-2 gap-1.5 p-1">
                      {moreTools.map(tool => (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => { setRailOpen(false); navigate(tool.to) }}
                          className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition hover:border-brand-200 hover:bg-mist-25 ${activeSection === tool.id ? 'border-brand-200 bg-mist-25' : 'border-mist-200'}`}
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-brand-600/20 bg-white text-brand-700">
                            <UiIcon name={tool.icon} className="h-4 w-4" />
                          </span>
                          <span className="text-[13px] font-semibold text-ink-950">{tool.id === 'modules' ? 'Apps & modules' : tool.label}</span>
                          <span className="text-[11px] leading-snug text-mist-500">{tool.hint}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="px-3 py-4 text-center text-[13px] text-mist-500">Every tool is already on your sidebar.</p>
                  )}
                  <p className="m-0 px-3 pb-1.5 pt-3 text-[12px] font-semibold text-mist-600">Coming soon</p>
                  <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-1">
                    {SOON_TOOLS.map(tool => (
                      <li key={tool.id} aria-disabled="true" className="flex cursor-default flex-col items-start gap-1.5 rounded-[5px] border border-dashed border-mist-200 p-3">
                        <span className="flex w-full items-center justify-between">
                          <span className="flex h-8 w-8 items-center justify-center rounded-[5px] border border-mist-200 bg-white text-mist-500">
                            <UiIcon name={tool.icon} className="h-4 w-4" />
                          </span>
                          <span className="rounded-[5px] bg-mist-100 px-1.5 py-px text-[10px] font-semibold text-mist-600">Soon</span>
                        </span>
                        <span className="text-[13px] font-semibold text-mist-700">{tool.label}</span>
                        <span className="text-[11px] leading-snug text-mist-500">{tool.hint}</span>
                      </li>
                    ))}
                  </ul>
                </RailPopover>
              )}
            </div>
          </div>
        </nav>

        {showModuleSidebar && (
          <ModuleSidebarCard module={activeMeta} model={moduleModel} collapsed={pagesCollapsed} onToggleCollapsed={togglePagesCollapsed} />
        )}
        </div>
      </div>

      {/* ══ RIGHT COLUMN: breadcrumb row · page card ═════════════════════ */}
      <div className="flex min-w-0 flex-1 flex-col pb-3 pl-4 pr-3">

        {moduleMode ? (
          <ModuleTopRow
            module={activeMeta}
            model={moduleModel}
            daysLeft={showTrial ? daysLeft : null}
            trialTotal={trialTotal}
            onUpgrade={() => setPricingOpen(true)}
            saved={isSaved}
            onToggleSave={toggleShortcut}
          />
        ) : (
          <SectionBar
            title={activeMeta?.label || activeTool?.label || 'Workspace'}
            items={[]}
            daysLeft={showTrial ? daysLeft : null}
            trialTotal={trialTotal}
            onUpgrade={() => setPricingOpen(true)}
            saved={isSaved}
            onToggleSave={toggleShortcut}
            sectionLabel={activeMeta?.label || 'Workspace'}
          />
        )}

        {/* Page card — scrollable */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-mist-200 bg-[#E9ECF4] shadow-[var(--shadow-card)]">
          <main className="min-w-0 flex-1 overflow-y-auto px-5 py-5">
            <Outlet context={{ openPlans: () => setPricingOpen(true), trialDays: entitlements?.trialDaysAvailable || 0, startTrial }} />
          </main>
        </div>
      </div>
      </div>

      <AssistantPanel open={assistantOpen} onClose={closeAssistant} userName={user.fullName} />

      {personalizeOpen && (
        <PersonalizeSidebar
          pinned={pinned.filter(id => tools.some(t => t.id === id))}
          tools={tools}
          onClose={() => setPersonalizeOpen(false)}
          onSave={(next) => { savePinned(next); setPersonalizeOpen(false) }}
        />
      )}

      {/* Pricing & Upgrade Plan Modal */}
      {canBilling && (
        <PricingModal
          isOpen={pricingOpen}
          onClose={() => { setPricingOpen(false); setSuggested(null) }}
          canManage={canBilling}
          suggested={suggested}
        />
      )}
    </div>
    </RingCentralPhoneProvider>
  )
}

/* ─── Section bar ───────────────────────────────────────────────────────── */
const TAB_GAP = 4
const MORE_WIDTH = 84

function SectionBar({ title, items, daysLeft, trialTotal, onUpgrade, saved, onToggleSave, sectionLabel }) {
  const location = useLocation()
  const navRef = useRef(null)
  const measureRef = useRef(null)
  const moreRef = useRef(null)
  const [fitCount, setFitCount] = useState(items.length)
  const [moreOpen, setMoreOpen] = useState(false)

  const isActive = useCallback(
    (item) => Boolean(matchPath({ path: item.to, end: item.end ?? true }, location.pathname)),
    [location.pathname],
  )

  /* Work out how many tabs fit; the rest go under "More". */
  useLayoutEffect(() => {
    const nav = navRef.current
    const measure = measureRef.current
    if (!nav || !measure) return undefined
    const compute = () => {
      const widths = [...measure.children].map((c) => c.offsetWidth)
      const available = nav.clientWidth
      const total = widths.reduce((a, w) => a + w, 0) + TAB_GAP * Math.max(0, widths.length - 1)
      if (total <= available) { setFitCount(widths.length); return }
      let used = 0
      let count = 0
      for (const w of widths) {
        if (used + w + (count ? TAB_GAP : 0) > available - MORE_WIDTH) break
        used += w + (count ? TAB_GAP : 0)
        count += 1
      }
      setFitCount(Math.max(1, count))
    }
    compute()
    const ro = new ResizeObserver(compute)
    ro.observe(nav)
    return () => ro.disconnect()
  }, [items])

  useEffect(() => { setMoreOpen(false) }, [location.pathname])
  useEffect(() => {
    if (!moreOpen) return undefined
    const h = (e) => { if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [moreOpen])

  /* Keep the active tab visible even when it would overflow. */
  let visible = items.slice(0, fitCount)
  let hidden = items.slice(fitCount)
  const activeHidden = hidden.find(isActive)
  if (activeHidden && visible.length) {
    const bumped = visible[visible.length - 1]
    visible = [...visible.slice(0, -1), activeHidden]
    hidden = [bumped, ...hidden.filter((i) => i !== activeHidden)]
  }

  const tabClass = (active) =>
    `shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13.5px] transition-colors ${
      active ? 'bg-brand-50 font-semibold text-brand-700' : 'font-medium text-mist-600 hover:bg-mist-50 hover:text-ink-950'
    }`

  return (
    <div className="flex min-h-[56px] shrink-0 items-center gap-3 px-1">
      <h2 className="m-0 shrink-0 text-[15px] font-semibold text-ink-950">{title}</h2>

      {items.length > 0 && <span className="h-5 w-px shrink-0 bg-mist-200" aria-hidden="true" />}

      <div ref={navRef} className="relative flex min-w-0 flex-1 items-center">
        {/* invisible copy used only to measure tab widths */}
        <div ref={measureRef} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 flex gap-1">
          {items.map((item) => (
            <span key={item.id} className="shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13.5px] font-semibold">{item.label}</span>
          ))}
        </div>

        {items.length > 0 && (
          <nav aria-label={`${title} tabs`} className="flex items-center gap-1">
            {visible.map((item) => (
              <NavLink key={item.id} to={item.to} end={item.end ?? true} className={({ isActive: a }) => tabClass(a)}>
                {item.label}
              </NavLink>
            ))}
            {hidden.length > 0 && (
              <div className="relative" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => setMoreOpen((o) => !o)}
                  aria-expanded={moreOpen}
                  className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors ${moreOpen ? 'bg-mist-50 text-ink-950' : 'text-mist-600 hover:bg-mist-50 hover:text-ink-950'}`}
                >
                  More
                  <UiIcon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
                </button>
                {moreOpen && (
                  <div className="menu-surface absolute left-0 top-10 z-40 min-w-[220px]">
                    {hidden.map((item) => (
                      <NavLink
                        key={item.id}
                        to={item.to}
                        end={item.end ?? true}
                        className={({ isActive: a }) =>
                          `menu-item ${a ? 'bg-brand-50 font-semibold text-brand-700' : ''}`
                        }
                      >
                        {item.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )}
          </nav>
        )}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {daysLeft != null && <TrialCard daysLeft={daysLeft} total={trialTotal} onUpgrade={onUpgrade} />}
        <SaveShortcutButton saved={saved} onToggle={onToggleSave} sectionLabel={sectionLabel} />
      </div>
    </div>
  )
}

/* ─── Rail building blocks ──────────────────────────────────────────────── */
/*
 * One rail entry: icon in its own rounded tile + label.
 * Active = solid tile in the item's accent (module color, teal for tools) with a soft glow
 * and an indicator bar on the rail's left edge. Hover = light tint of the same accent.
 */
function RailItem({ label, accent = '#03767E', active, badge, badgeLate = false, onClick, disabled = false, children }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      title={disabled ? `${label} · coming soon` : undefined}
      aria-label={disabled ? `${label} (coming soon)` : undefined}
      aria-current={active ? 'page' : undefined}
      style={{ '--rail-accent': accent }}
      className={`group relative flex w-[72px] flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${disabled ? 'pointer-events-auto cursor-not-allowed opacity-45 [&_*]:!bg-transparent [&_*]:!text-mist-500' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`absolute -left-1.5 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--rail-accent)] transition-opacity ${active ? 'opacity-100' : 'opacity-0'}`}
      />
      <span
        className={`flex h-[38px] w-[38px] items-center justify-center rounded-[5px] transition-all duration-150 ${
          active
            ? 'bg-[var(--rail-accent)] text-white shadow-[0_6px_14px_-6px_var(--rail-accent)]'
            : 'text-mist-600 group-hover:bg-[color-mix(in_srgb,var(--rail-accent)_12%,white)] group-hover:text-[var(--rail-accent)]'
        }`}
      >
        {children}
      </span>
      <span className={`line-clamp-2 max-w-full text-center text-[11px] leading-[1.15] transition-colors ${active ? 'font-semibold text-ink-950' : 'font-medium text-mist-600 group-hover:text-ink-950'}`}>
        {label}
      </span>
      {badge > 0 && (
        <span className={`absolute right-2 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-md px-1 text-[10px] font-bold ring-2 ring-mist-50 ${countTone(badgeLate)}`}>
          {badge}
        </span>
      )}
    </button>
  )
}

function RailButton({ icon, label, active, badge, badgeLate, onClick }) {
  return (
    <RailItem label={label} active={active} badge={badge} badgeLate={badgeLate} onClick={onClick}>
      <UiIcon name={icon} className="h-[19px] w-[19px]" />
    </RailItem>
  )
}

/* Flyout beside the rail button; opens upward when there isn't room below. */
function RailPopover({ width = 256, children }) {
  const ref = useRef(null)
  const [top, setTop] = useState(null)
  useLayoutEffect(() => {
    const el = ref.current
    const anchor = el?.parentElement?.getBoundingClientRect()
    if (!el || !anchor) return
    const height = el.offsetHeight
    const below = anchor.top
    setTop(below + height > window.innerHeight - 12 ? Math.max(12, anchor.bottom - height) : below)
  }, [children])
  return (
    <div
      ref={ref}
      style={{ top: top ?? 0, width, visibility: top == null ? 'hidden' : 'visible' }}
      className="menu-surface fixed left-[86px] z-50 max-h-[calc(100vh-24px)] overflow-y-auto"
    >
      {children}
    </div>
  )
}

function ShortcutGroup({ title, empty, children }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : []
  return (
    <div className="px-1 pb-1.5">
      <p className="m-0 px-2 pb-1 pt-1.5 text-[12px] font-semibold text-mist-600">{title}</p>
      {items.length ? items : <p className="m-0 px-2 py-2 text-[12px] text-mist-500">{empty}</p>}
    </div>
  )
}

function ShortcutRow({ item, icon, onOpen, onRemove }) {
  return (
    <div className="group/sc flex items-center rounded-lg hover:bg-mist-50">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left">
        <UiIcon name={icon} className="h-4 w-4 shrink-0 text-brand-700" />
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-ink-950">{item.label}</span>
          <span className="block truncate text-[11px] text-mist-500">{item.section}</span>
        </span>
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} className="mr-1 rounded-md p-1.5 text-mist-500 opacity-0 hover:bg-white hover:text-ink-950 group-hover/sc:opacity-100" aria-label={`Remove ${item.label} from shortcuts`}>
          <UiIcon name="x" className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

/* Pick which tools sit on the rail: "On your sidebar" (ordered) vs "Available in Tools". */
function PersonalizeSidebar({ pinned, tools = CORE_TOOLS, onClose, onSave }) {
  const [draft, setDraft] = useState(pinned)
  const add = (id) => setDraft(d => [...d, id])
  const remove = (id) => setDraft(d => d.filter(x => x !== id))
  const move = (id, dir) => setDraft(d => {
    const i = d.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= d.length) return d
    const next = [...d]
    ;[next[i], next[j]] = [next[j], next[i]]
    return next
  })
  const onRail = draft.map(id => CORE_BY_ID[id]).filter(Boolean)
  const available = tools.filter(t => !draft.includes(t.id))
  const name = (t) => (t.id === 'modules' ? 'Apps & modules' : t.label)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink-950/40 px-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-mist-100 px-6 py-4">
          <div>
            <h2 className="m-0 text-lg font-bold text-ink-950">Personalize sidebar</h2>
            <p className="m-0 mt-0.5 text-[13px] text-mist-500">Keep the tools you use most one click away. Anything you remove stays available under Tools. Your modules always show.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-mist-500 hover:bg-mist-50 hover:text-ink-950" aria-label="Close">
            <UiIcon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          <section className="rounded-xl bg-mist-50 p-3">
            <p className="m-0 mb-2 flex items-center justify-between text-[12.5px] font-semibold text-mist-700">
              On your sidebar <span className="rounded-md bg-white px-2 text-[11px]">{onRail.length}</span>
            </p>
            <ol className="m-0 list-none space-y-1.5 p-0">
              {onRail.map((tool, i) => (
                <li key={tool.id} className="flex items-center gap-2 rounded-lg border border-mist-200 bg-white px-2.5 py-2">
                  <span className="w-4 text-center text-[11px] font-bold text-mist-500">{i + 1}</span>
                  <UiIcon name={tool.icon} className="h-4 w-4 text-brand-700" />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink-950">{name(tool)}</span>
                  <button type="button" onClick={() => move(tool.id, -1)} disabled={i === 0} className="rounded p-1 text-mist-500 hover:text-ink-950 disabled:opacity-30" aria-label={`Move ${tool.label} up`}>
                    <UiIcon name="chevronUp" className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => move(tool.id, 1)} disabled={i === onRail.length - 1} className="rounded p-1 text-mist-500 hover:text-ink-950 disabled:opacity-30" aria-label={`Move ${tool.label} down`}>
                    <UiIcon name="chevronDown" className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => remove(tool.id)} className="rounded p-1 text-mist-500 hover:text-danger-600" aria-label={`Remove ${tool.label} from sidebar`}>
                    <UiIcon name="x" className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
              {!onRail.length && <li className="px-2 py-4 text-center text-[12.5px] text-mist-500">Nothing pinned — everything lives under Tools.</li>}
            </ol>
          </section>

          <section className="p-1">
            <p className="m-0 mb-2 text-[12.5px] font-semibold text-mist-700">Available in Tools</p>
            <ul className="m-0 list-none space-y-1.5 p-0">
              {available.map(tool => (
                <li key={tool.id} className="flex items-center gap-2.5 rounded-lg border border-dashed border-mist-200 px-2.5 py-2">
                  <UiIcon name={tool.icon} className="h-4 w-4 text-mist-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink-950">{name(tool)}</span>
                    <span className="block truncate text-[11px] text-mist-500">{tool.hint}</span>
                  </span>
                  <button type="button" onClick={() => add(tool.id)} className="inline-flex items-center gap-1 rounded-md border border-brand-200 px-2 py-1 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-50">
                    <UiIcon name="plus" className="h-3 w-3" /> Pin
                  </button>
                </li>
              ))}
              {!available.length && <li className="px-2 py-4 text-center text-[12.5px] text-mist-500">All tools are pinned.</li>}
            </ul>
          </section>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-mist-100 px-6 py-3">
          <button type="button" onClick={() => setDraft(DEFAULT_PINNED)} className="text-[13px] font-semibold text-mist-500 hover:text-ink-950">Restore defaults</button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-mist-200 px-4 py-2 text-sm font-semibold text-ink-950 hover:bg-mist-50">Cancel</button>
            <button type="button" onClick={() => onSave(draft)} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Save sidebar</button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─── Notifications (built from the workspace summary) ─────────────────── */
function buildNotifications(summary) {
  if (!summary) return []
  const list = []
  if (summary.overdue > 0) {
    list.push({ id: 'overdue', urgent: true, title: `${summary.overdue} overdue task${summary.overdue === 1 ? '' : 's'}`, time: 'My work', to: '/app/my-work' })
  }
  if (summary.dueToday > 0) {
    list.push({ id: 'today', notice: true, title: `${summary.dueToday} task${summary.dueToday === 1 ? '' : 's'} due today`, time: 'My work', to: '/app/my-work' })
  }
  ;(summary.upcomingEvents || []).slice(0, 3).forEach((e) => {
    list.push({
      id: `e-${e.id}`,
      title: e.title,
      time: new Date(e.startsAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
      to: '/app/calendar',
    })
  })
  ;(summary.announcements || []).slice(0, 2).forEach((a) => {
    list.push({ id: `a-${a.id}`, urgent: a.category === 'URGENT', title: a.title, time: `Team board · ${a.authorName || 'Team'}`, to: '/app/board' })
  })
  return list
}

/* ─── Boot screen ───────────────────────────────────────────────────────── */
function BootScreen({ label }) {
  return <LogoLoader fullScreen label={label} />
}

/* ─── Top-bar: next event today, counting down ("in 25 min"); after the last one it says the day is clear ─── */
function UpNext({ events, onOpen }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  if (!events) return null
  const endOfDay = new Date(now); endOfDay.setHours(23, 59, 59, 999)
  const next = events
    .map(e => ({ ...e, at: new Date(e.startsAt).getTime() }))
    .filter(e => e.at > now - 5 * 60000 && e.at <= endOfDay.getTime())
    .sort((a, b) => a.at - b.at)[0]

  let when = ''
  if (next) {
    const mins = Math.round((next.at - now) / 60000)
    when = mins <= 0 ? 'now' : mins < 60 ? `in ${mins} min` : new Date(next.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  const soon = next && next.at - now <= 15 * 60000

  return (
    <button type="button" onClick={onOpen} title={next ? `${next.title} · ${when}` : 'No more events today · open calendar'}
      className={`flex h-9 min-w-0 items-center gap-1.5 overflow-hidden rounded-lg border px-3 text-[13.5px] font-semibold transition ${soon ? 'border-sun-200 bg-sun-50 text-sun-700 hover:bg-sun-100' : 'border-mist-200 bg-white text-ink-900 hover:bg-mist-50'}`}>
      <UiIcon name="calendar" className="h-4 w-4 shrink-0" />
      {next ? (
        <span className="hidden min-w-0 items-center gap-1.5 xl:flex">
          <span className="truncate">{next.title}</span>
          <span className={`shrink-0 font-medium ${soon ? 'text-sun-700' : 'text-mist-500'}`}>· {when}</span>
        </span>
      ) : (
        <span className="hidden min-w-0 truncate font-medium text-mist-600 xl:block">No more events today</span>
      )}
    </button>
  )
}

/** Two short tones for a new STAT task. Browsers may block sound until the page has been clicked once. */
function playStatSound() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    ;[0, 0.22].forEach((at) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 880
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at)
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.18)
      osc.connect(gain).connect(ctx.destination)
      osc.start(ctx.currentTime + at)
      osc.stop(ctx.currentTime + at + 0.2)
    })
    setTimeout(() => ctx.close().catch(() => {}), 800)
  } catch {
    /* sound is optional */
  }
}
