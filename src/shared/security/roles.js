/**
 * Role catalog aligned with the Practice CRM prototype.
 * Access comes only from the authenticated session role (server cookie / JWT claims).
 * There is no client-side “Viewing as” override for normal use.
 */

/** Organization roles only — platform SUPERADMIN is users.platform_role, not memberships.role */
export const ROLE_META = {
  OWNER: { id: 'OWNER', label: 'Owner / admin', group: 'owner' },
  ADMIN: { id: 'ADMIN', label: 'Admin', group: 'owner' },
  MANAGER: { id: 'MANAGER', label: 'Office manager', group: 'manager' },
  FRONT: { id: 'FRONT', label: 'Front desk', group: 'front' },
  CLINICAL: { id: 'CLINICAL', label: 'Clinical staff', group: 'clinical' },
  PROVIDER: { id: 'PROVIDER', label: 'Provider', group: 'provider' },
  BILLING: { id: 'BILLING', label: 'Billing', group: 'billing' },
  OUTREACH: { id: 'OUTREACH', label: 'Outreach', group: 'outreach' },
  HR: { id: 'HR', label: 'HR / staff admin', group: 'hr' },
  MEMBER: { id: 'MEMBER', label: 'Team member', group: 'front' },
}

/*
 * Built-in defaults only. The real list comes from the server (practice "Roles and permissions"
 * settings) through setSessionPermissions / setPracticeRolePermissions below; these mirror the
 * backend PermissionCatalog defaults so the menu is right before the server answers.
 */
const CRM_PAGES = ['crmdash', 'calls', 'patients', 'recalls', 'referrals', 'opportunities', 'appointments', 'crmtasks']
const OPS_ALL = ['creds', 'staff', 'vendors', 'docvault', 'resources', 'training', 'inventory']
const MKT_ALL = ['leads', 'cms', 'email', 'reviews', 'social', 'agents']
const ALWAYS = ['dash', 'inbox']
const OWNER_ADMIN_ONLY = ['settings', 'billing', 'team', 'access', 'setup', 'voip', 'mail', 'mobile', 'brand']
const EVERYTHING = [...CRM_PAGES, ...OPS_ALL, ...MKT_ALL, 'timeclock', 'tcadmin', 'crmadmin', 'mktadmin', 'projects', 'pmadmin', 'incidents', 'disclosures']
const BASIC = ['resources', 'training', 'inventory', 'timeclock', 'projects']
const PERMS = {
  OWNER: [...ALWAYS, ...EVERYTHING, ...OWNER_ADMIN_ONLY],
  ADMIN: [...ALWAYS, ...EVERYTHING, ...OWNER_ADMIN_ONLY],
  MANAGER: [...ALWAYS, ...CRM_PAGES, ...OPS_ALL, ...MKT_ALL, 'timeclock', 'tcadmin', 'crmadmin', 'mktadmin', 'projects', 'pmadmin', 'incidents'],
  FRONT: [...ALWAYS, ...CRM_PAGES, 'reviews', ...BASIC],
  CLINICAL: [...ALWAYS, ...CRM_PAGES, ...BASIC],
  PROVIDER: [...ALWAYS, ...CRM_PAGES, ...BASIC],
  BILLING: [...ALWAYS, ...BASIC],
  OUTREACH: [...ALWAYS, ...MKT_ALL, ...BASIC],
  HR: [...ALWAYS, 'creds', 'staff', 'docvault', ...BASIC, 'tcadmin', 'incidents'],
  MEMBER: [...ALWAYS, ...BASIC],
}

/* Practice settings from the server: the signed-in role's list, and (for owner/admin screens) every role's. */
let sessionPerms = null
let practicePerms = null
/* The signed-in owner doesn't track their own time (Time Clock setting): hide the "own time" pages. */
let ownTimeOff = false
/* No paid plan for Patient Access: the referral pages work, faxes don't. */
let referralsOnly = false
/* Pages the role may use but the practice hasn't paid for (from /auth/me). */
let lockedPerms = new Set()

/** Called by AuthContext with /auth/me: what the signed-in person's role may use. */
export function setSessionPermissions(role, permissions, tracksOwnTime = true, onlyReferrals = false, lockedPages = []) {
  lockedPerms = new Set(lockedPages || [])
  referralsOnly = onlyReferrals === true
  ownTimeOff = tracksOwnTime === false
  sessionPerms = role && Array.isArray(permissions) && permissions.length ? { role: normalizeRole(role), set: new Set(permissions) } : null
}

/* The practice's role list (built-in roles and roles it added), from /team/roles. */
let practiceRoles = null

/** Default icon of each built-in role (the practice can change it in Customize roles). */
export const ROLE_ICON = {
  OWNER: 'shield', ADMIN: 'settings', MANAGER: 'building', FRONT: 'phone', CLINICAL: 'heartUser',
  PROVIDER: 'stethoscope', BILLING: 'creditCard', OUTREACH: 'megaphone', HR: 'users', MEMBER: 'user',
}

/** Called by the Team page with /team/roles: every role in this practice, its name, icon and pages. */
export function setPracticeRolePermissions(rows) {
  if (!Array.isArray(rows)) { practicePerms = null; practiceRoles = null; return }
  practicePerms = Object.fromEntries(rows.map((r) => {
    const extra = r.role === 'OWNER' || r.role === 'ADMIN' ? OWNER_ADMIN_ONLY : []
    return [r.role, new Set([...ALWAYS, ...r.permissions, ...extra])]
  }))
  practiceRoles = rows.map((r) => ({
    key: r.role, name: r.label, icon: r.icon || ROLE_ICON[r.role] || 'user', builtIn: r.builtIn !== false,
    hidden: !!r.hidden, locked: !!r.locked,
  }))
}

/** The practice's roles in its order (built-in defaults until the server answers). */
export function practiceRoleList() {
  return practiceRoles || Object.keys(ROLE_META).map((k) => ({
    key: k, name: k === 'OWNER' ? 'Owner' : ROLE_META[k].label, icon: ROLE_ICON[k], builtIn: true, hidden: false, locked: k === 'OWNER',
  }))
}

/** Roles an owner or admin can give out now: every role except owner and hidden ones. */
export function assignableRoles() {
  return practiceRoleList().filter((r) => !r.locked && !r.hidden)
}

function findPracticeRole(key) {
  if (!practiceRoles || key == null) return null
  const k = String(key)
  return practiceRoles.find((r) => r.key === k) || practiceRoles.find((r) => r.key.toUpperCase() === k.toUpperCase()) || null
}

export function roleIcon(role) {
  return findPracticeRole(role)?.icon || ROLE_ICON[normalizeRole(role)] || 'user'
}

const FEATURE_SERVICE = {
  dash: null,
  inbox: null,
  crmdash: 'crm',
  calls: 'crm',
  recalls: 'crm',
  referrals: 'crm',
  faxes: 'crm',
  referralreports: 'crm',
  opportunities: 'crm',
  appointments: 'crm',
  crmtasks: 'crm',
  creds: 'ops',
  staff: 'ops',
  vendors: 'ops',
  docvault: 'ops',
  resources: 'ops',
  training: 'ops',
  timeclock: 'tc',
  tcadmin: 'tc',
  projects: 'pm',
  pmadmin: 'pm',
  inventory: 'ops',
  patients: 'crm',
  noshows: 'crm',
  crmadmin: 'crm',
  incidents: null,
  disclosures: 'ops',
  leads: 'mkt',
  cms: 'mkt',
  email: 'mkt',
  social: 'mkt',
  reviews: 'mkt',
  mktadmin: 'mkt',
  agents: 'mkt',
  setup: null,
  voip: null,
  mail: null,
  mobile: null,
  brand: null,
  access: null,
  team: null,
}

function normalizeEnabledServices(enabledServices) {
  if (!enabledServices) return []
  if (Array.isArray(enabledServices)) return enabledServices
  if (enabledServices instanceof Set) return [...enabledServices]
  if (typeof enabledServices === 'object') return Object.keys(enabledServices).filter((key) => enabledServices[key])
  return []
}

function resolveEnabledServices(enabledServices) {
  const normalized = normalizeEnabledServices(enabledServices)
  if (enabledServices == null && normalized.length === 0) {
    return ['crm', 'ops', 'mkt', 'tc', 'pm']
  }
  return normalized
}

/**
 * Module catalog — the five products a practice can pick at signup.
 * The sidebar, home dashboard and the Apps & modules page all read from here,
 * so a module the practice did not choose never shows up anywhere.
 */
export const MODULES = [
  {
    id: 'crm',
    name: 'Patient Access',
    fullName: 'Patient Access',
    icon: 'heartUser',
    home: '/app/crm',
    accent: '#07ADB8',
    tagline: 'Leads, calls, referrals, appointments and follow-ups in one patient record.',
    features: ['Caller-ID screen pop', 'Lead → patient pipeline', 'Referrals out and in, tracked to the report', 'Recall & no-show recovery'],
  },
  {
    id: 'ops',
    name: 'Operations',
    fullName: 'Practice operations',
    icon: 'building',
    home: '/app/providers',
    accent: '#7678E1',
    tagline: 'Providers, credentials, staff, vendors with BAAs and the document vault.',
    features: ['License expiry alerts', 'Staff onboarding', 'Vendor BAA tracking', 'Document vault'],
  },
  {
    id: 'mkt',
    name: 'Marketing',
    fullName: 'Digital marketing',
    icon: 'megaphone',
    home: '/app/marketing',
    accent: '#BF9002',
    tagline: 'Text and email campaigns with consent built in, reviews, provider outreach and social posts.',
    features: ['Consent and opt-out tracking', 'Text and email campaigns', 'Review requests', 'NPI provider search'],
  },
  {
    id: 'tc',
    name: 'Time Clock',
    fullName: 'Time clock',
    icon: 'clock',
    home: '/app/timeclock',
    accent: '#02985F',
    tagline: 'Clock in/out, timesheets, PTO and payroll export.',
    features: ['Web & mobile punch', 'Timesheet approval', 'PTO requests', 'Payroll export'],
  },
  {
    id: 'pm',
    name: 'Projects',
    fullName: 'Projects',
    icon: 'board',
    home: '/app/projects',
    accent: '#4F7FD8',
    tagline: 'Plan work as tasks: give each one to someone, set dates and move it along a board.',
    features: ['Board and list views', 'Ready-made practice templates', 'Checklists and comments', 'Due date reminders'],
  },
]

export const MODULE_BY_ID = Object.fromEntries(MODULES.map((m) => [m.id, m]))

/** NAV_SECTIONS title → module id */
export const SECTION_MODULE = {
  'Patient Access': 'crm',
  Operations: 'ops',
  'Marketing & outreach': 'mkt',
  'Time clock': 'tc',
  Projects: 'pm',
}

/** Module ids this practice turned on (falls back to all only when the server sent nothing). */
export function enabledModuleIds(enabledServices) {
  const on = new Set(resolveEnabledServices(enabledServices))
  // Catalog order (CRM, Operations, Marketing, Time clock), not the server's unordered set
  return MODULES.map((m) => m.id).filter((id) => on.has(id))
}

export function isModuleEnabled(enabledServices, moduleId) {
  return enabledModuleIds(enabledServices).includes(moduleId)
}

/** Can this role invite people, change roles and remove access? Mirrors backend RoleGuard "team". */
export function canManageTeam(role) {
  return permissionsFor(role).has('team')
}

/** Roles an owner or admin can hand out (nobody can give away the owner role). */
export const ASSIGNABLE_ROLES = Object.keys(ROLE_META).filter((r) => r !== 'OWNER')

/**
 * Strict role-based access for a page: the role must hold the permission AND the practice must
 * have the module turned on. A module id (crm/ops/mkt/tc) used as a permission only checks the module.
 */
/** Pages that open with any one of several permissions. Mirrors the backend (FaxInboxService.requireFaxes). */
const EITHER = { faxes: ['calls', 'referrals'], referralreports: ['referrals'] }
/** Pages that need the paid plan; a free referral account doesn't have them. */
const PAID_PAGES = ['faxes', 'referralreports']
const holds = (perms, perm) => !(PAID_PAGES.includes(perm) && referralsOnly) && (EITHER[perm] ? EITHER[perm].some((p) => perms.has(p)) : perms.has(perm))

export function canOpen(role, enabledServices, perm) {
  if (MODULE_BY_ID[perm]) return isModuleEnabled(enabledServices, perm)
  return holds(permissionsFor(role), perm) && serviceAllowed(enabledServices, perm)
}

/** A page the role would have if the practice paid: it gets the yellow crown and opens a short preview. */
export function isPaidPage(role, enabledServices, perm) {
  if (!referralsOnly || !serviceAllowed(enabledServices, perm)) return false
  const perms = permissionsFor(role)
  if (holds(perms, perm)) return false
  if (PAID_PAGES.includes(perm)) return EITHER[perm].some((p) => perms.has(p) || lockedPerms.has(p))
  return lockedPerms.has(perm)
}

/** The Patient Access menu pages behind the paid plan, marked paid. Empty when the practice pays. */
export function paidPages(role, enabledServices) {
  return NAV_SECTIONS.find((s) => s.title === 'Patient Access').items
    .filter((i) => isPaidPage(role, enabledServices, i.perm))
    .map((i) => ({ ...i, paid: true }))
}

/** Can this role turn modules on/off? Mirrors backend RoleGuard "settings". */
export function canManageModules(role) {
  return ['OWNER', 'ADMIN'].includes(normalizeRole(role))
}

/**
 * Always-on workspace — every practice gets these, whatever modules were chosen
 * (the same idea as HubSpot / monday / Zoho's core workspace tools).
 */
export const WORKSPACE_NAV = [
  { id: 'home', label: 'Home', to: '/app', icon: 'home', end: true },
  { id: 'my-work', label: 'My work', to: '/app/my-work', icon: 'checkSquare' },
  { id: 'inbox', label: 'Inbox', to: '/app/inbox', icon: 'mail' },
  { id: 'calendar', label: 'Calendar', to: '/app/calendar', icon: 'calendar' },
  { id: 'notes', label: 'Notes', to: '/app/notes', icon: 'note' },
  { id: 'board', label: 'Team board', to: '/app/board', icon: 'board' },
  { id: 'team', label: 'Team', to: '/app/team', icon: 'users' },
]

/** Full practice sidebar — aligned with Practice-CRM wireframe */
export const NAV_SECTIONS = [
  {
    title: 'Patient Access',
    items: [
      { id: 'crm-dashboard', label: 'Dashboard', to: '/app/crm', perm: 'crmdash', service: 'crm' },
      { id: 'crm-call-desk', label: 'Calls', to: '/app/crm/call-desk', perm: 'calls', service: 'crm' },
      { id: 'crm-phone', label: 'Phone', to: '/app/crm/phone', perm: 'calls', service: 'crm' },
      { id: 'crm-leads', label: 'Patient leads', to: '/app/crm/leads', perm: 'patients', service: 'crm' },
      { id: 'crm-patients', label: 'Patients', to: '/app/crm/patients', perm: 'patients', service: 'crm' },
      { id: 'crm-recalls', label: 'No-shows & cancellations', to: '/app/crm/recalls', perm: 'recalls', service: 'crm' },
      { id: 'crm-referral-dashboard', label: 'Referral dashboard', to: '/app/crm/referral-dashboard', perm: 'referrals', service: 'crm' },
      { id: 'crm-referrals', label: 'Referrals', to: '/app/crm/referrals', perm: 'referrals', service: 'crm' },
      { id: 'crm-referral-reports', label: 'Referral reports', to: '/app/crm/referral-reports', perm: 'referralreports', service: 'crm' },
      { id: 'crm-faxes', label: 'Faxes', to: '/app/crm/faxes', perm: 'faxes', service: 'crm' },
      { id: 'crm-opportunities', label: 'Opportunities', to: '/app/crm/opportunities', perm: 'opportunities', service: 'crm' },
      { id: 'crm-appointments', label: 'Appointments', to: '/app/crm/appointments', perm: 'appointments', service: 'crm' },
      { id: 'crm-tasks', label: 'Tasks', to: '/app/crm/tasks', perm: 'crmtasks', service: 'crm' },
      { id: 'crm-call-analytics', label: 'Call analytics', to: '/app/crm/call-analytics', perm: 'calls', service: 'crm' },
      { id: 'crm-targets', label: 'Targets & quotas', to: '/app/crm/targets-quotas', perm: 'crmdash', service: 'crm' },
      { id: 'crm-integrations', label: 'Integrations', to: '/app/crm/integrations', perm: 'calls', service: 'crm' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { id: 'creds', label: 'Providers', to: '/app/providers', perm: 'creds', service: 'ops' },
      { id: 'creds-compliance', label: 'Compliance', to: '/app/providers/compliance', perm: 'creds', service: 'ops' },
      { id: 'creds-checks', label: 'Official checks', to: '/app/providers/checks', perm: 'creds', service: 'ops' },
      { id: 'creds-payers', label: 'Insurance credentialing', to: '/app/providers/payers', perm: 'creds', service: 'ops' },
      { id: 'creds-groups', label: 'Groups and locations', to: '/app/providers/groups', perm: 'creds', service: 'ops' },
      { id: 'creds-privileges', label: 'Hospital privileges', to: '/app/providers/privileges', perm: 'creds', service: 'ops' },
      { id: 'creds-trackers', label: 'Provider trackers', to: '/app/providers/trackers', perm: 'creds', service: 'ops' },
      { id: 'creds-import', label: 'Import providers', to: '/app/providers/import', perm: 'creds', service: 'ops' },
      { id: 'staff', label: 'Staff', to: '/app/staff', perm: 'staff', service: 'ops' },
      { id: 'staff-onboarding', label: 'Onboarding & reviews', to: '/app/staff/onboarding', perm: 'staff', service: 'ops' },
      { id: 'staff-import', label: 'Bulk import', to: '/app/staff/import', perm: 'staff', service: 'ops' },
      { id: 'vendors', label: 'Vendors', to: '/app/vendors', perm: 'vendors', service: 'ops' },
      { id: 'vendor-invoices', label: 'Vendor invoices', to: '/app/vendors/invoices', perm: 'vendors', service: 'ops' },
      { id: 'vendor-specialties', label: 'Specialty templates', to: '/app/vendors/specialties', perm: 'vendors', service: 'ops' },
      { id: 'docvault', label: 'Document vault', to: '/app/document-vault', perm: 'docvault', service: 'ops' },
      { id: 'resources', label: 'Resources', to: '/app/resources', perm: 'resources', service: 'ops' },
      { id: 'training', label: 'Training', to: '/app/training', perm: 'training', service: 'ops' },
      { id: 'inventory', label: 'Inventory', to: '/app/inventory', perm: 'inventory', service: 'ops' },
    ],
  },
  {
    title: 'Marketing & outreach',
    items: [
      { id: 'mkt-overview', label: 'Marketing overview', to: '/app/marketing', perm: 'email', service: 'mkt' },
      { id: 'email', label: 'Campaigns', to: '/app/email-campaigns', perm: 'email', service: 'mkt' },
      { id: 'mkt-automations', label: 'Automations', to: '/app/marketing/automations', perm: 'email', service: 'mkt' },
      { id: 'mkt-audiences', label: 'Audiences & templates', to: '/app/marketing/audiences', perm: 'email', service: 'mkt' },
      { id: 'mkt-consent', label: 'Consent & opt-outs', to: '/app/marketing/consent', perm: 'email', service: 'mkt' },
      { id: 'mkt-reviews', label: 'Reviews', to: '/app/marketing/reviews', perm: 'reviews', service: 'mkt' },
      { id: 'leads', label: 'Provider outreach', to: '/app/provider-leads', perm: 'leads', service: 'mkt' },
      { id: 'cms', label: 'Find providers', to: '/app/cms-search', perm: 'cms', service: 'mkt' },
      { id: 'social', label: 'Social posts', to: '/app/social', perm: 'social', service: 'mkt' },
      { id: 'agents', label: 'AI agents', to: '/app/agents', perm: 'agents', service: 'mkt' },
      { id: 'mkt-settings', label: 'Marketing settings', to: '/app/marketing/settings', perm: 'mktadmin', service: 'mkt' },
    ],
  },
  {
    title: 'Time clock',
    items: [
      { id: 'timeclock', label: 'Clock in & out', to: '/app/timeclock', perm: 'timeclock', service: 'tc', ownTime: true },
      { id: 'tc-timesheet', label: 'My timesheet', to: '/app/timeclock/timesheet', perm: 'timeclock', service: 'tc', ownTime: true },
      { id: 'tc-timeoff', label: 'Time off', to: '/app/timeclock/time-off', perm: 'timeclock', service: 'tc' },
      { id: 'tc-schedule', label: 'Schedule', to: '/app/timeclock/schedule', perm: 'timeclock', service: 'tc' },
      { id: 'tc-attendance', label: 'My attendance', to: '/app/timeclock/attendance', perm: 'timeclock', service: 'tc', ownTime: true },
      { id: 'tc-team', label: "Who's working", to: '/app/timeclock/team', perm: 'tcadmin', service: 'tc' },
      { id: 'tc-attendance-team', label: 'Attendance', to: '/app/timeclock/attendance/team', perm: 'tcadmin', service: 'tc' },
      { id: 'tc-approvals', label: 'Timesheet approvals', to: '/app/timeclock/approvals', perm: 'tcadmin', service: 'tc' },
      { id: 'tc-policies', label: 'Time off policies', to: '/app/timeclock/time-off-policies', perm: 'tcadmin', service: 'tc' },
      { id: 'tc-payroll', label: 'Payroll', to: '/app/timeclock/payroll', perm: 'tcadmin', service: 'tc' },
      { id: 'tc-payrates', label: 'Pay rates', to: '/app/timeclock/pay-rates', perm: 'tcadmin', service: 'tc' },
      { id: 'tc-settings', label: 'Time clock settings', to: '/app/timeclock/settings', perm: 'tcadmin', service: 'tc' },
    ],
  },
  {
    title: 'Projects',
    items: [
      { id: 'pm-projects', label: 'Projects', to: '/app/projects', perm: 'projects', service: 'pm' },
      { id: 'pm-my-tasks', label: 'My tasks', to: '/app/projects/my-tasks', perm: 'projects', service: 'pm' },
      { id: 'pm-calendar', label: 'Calendar', to: '/app/projects/calendar', perm: 'projects', service: 'pm' },
      { id: 'pm-workload', label: 'Workload', to: '/app/projects/workload', perm: 'projects', service: 'pm' },
      { id: 'pm-reports', label: 'Reports', to: '/app/projects/reports', perm: 'projects', service: 'pm' },
      { id: 'pm-approvals', label: 'Approvals', to: '/app/projects/approvals', perm: 'projects', service: 'pm' },
      { id: 'pm-checklists', label: 'Daily checklists', to: '/app/projects/checklists', perm: 'projects', service: 'pm' },
      { id: 'pm-compliance', label: 'Compliance calendar', to: '/app/projects/compliance', perm: 'projects', service: 'pm' },
      { id: 'pm-handovers', label: 'Shift handover', to: '/app/projects/handovers', perm: 'projects', service: 'pm' },
      { id: 'pm-settings', label: 'Customize', to: '/app/projects/settings', perm: 'pmadmin', service: 'pm' },
    ],
  },
]

export function normalizeRole(role) {
  const custom = findPracticeRole(role)
  if (custom && !custom.builtIn) return custom.key
  const key = String(role || 'MEMBER').toUpperCase()
  return ROLE_META[key] ? key : 'MEMBER'
}

export function roleLabel(role) {
  const r = findPracticeRole(role)
  if (r) return r.name
  return ROLE_META[normalizeRole(role)]?.label || 'Team member'
}

export function permissionsFor(role) {
  const r = normalizeRole(role)
  if (sessionPerms && sessionPerms.role === r) return sessionPerms.set
  if (practicePerms && practicePerms[r]) return practicePerms[r]
  return new Set(PERMS[r] || PERMS.MEMBER)
}

/** An owner whose practice doesn't track the owner's time: no clock-in, own timesheet or own attendance. */
export function hidesOwnTime(role) {
  return ownTimeOff && normalizeRole(role) === 'OWNER'
}

export function navForRole(role, enabledServices = []) {
  const perms = permissionsFor(role)
  const allowed = new Set(resolveEnabledServices(enabledServices))

  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (!holds(perms, item.perm)) return false
      if (item.ownTime && hidesOwnTime(role)) return false
      const required = FEATURE_SERVICE[item.perm] ?? item.service ?? null
      return required == null || allowed.has(required)
    }),
  })).filter((section) => section.items.length > 0)
}

export function dashboardCopy(role) {
  const r = normalizeRole(role)
  const map = {
    OWNER: {
      title: 'Practice dashboard',
      subtitle: 'Patients, referral partners, staffing and compliance at a glance.',
      kpis: [
        { n: '128', l: 'Active patient leads', tone: 'teal' },
        { n: '14', l: 'Open credential items', tone: 'amber' },
        { n: '6', l: 'Staff onboarding', tone: 'ink' },
        { n: '3', l: 'Expiring BAAs', tone: 'red' },
      ],
    },
    ADMIN: {
      title: 'Admin dashboard',
      subtitle: 'Operations health across credentials, vendors, and access.',
      kpis: [
        { n: '14', l: 'Open credential items', tone: 'amber' },
        { n: '9', l: 'Vendor BAAs due', tone: 'red' },
        { n: '22', l: 'Active staff logins', tone: 'teal' },
        { n: '4', l: 'Policy updates', tone: 'ink' },
      ],
    },
    MANAGER: {
      title: 'Office manager dashboard',
      subtitle: 'Front desk load, staffing, and what needs a decision today.',
      kpis: [
        { n: '37', l: 'Calls waiting follow-up', tone: 'teal' },
        { n: '8', l: 'No-shows to recover', tone: 'amber' },
        { n: '5', l: 'PTO requests', tone: 'ink' },
        { n: '12', l: 'Inventory requests', tone: 'blue' },
      ],
    },
    FRONT: {
      title: 'Front desk dashboard',
      subtitle: 'Patient leads, callbacks, and today’s schedule pressure.',
      kpis: [
        { n: '18', l: 'New leads today', tone: 'teal' },
        { n: '11', l: 'Callbacks due', tone: 'amber' },
        { n: '4', l: 'No-shows open', tone: 'red' },
        { n: '2', l: 'Unread inbox', tone: 'blue' },
      ],
    },
    CLINICAL: {
      title: 'Clinical dashboard',
      subtitle: 'Patient prep, training, and items that need clinical attention.',
      kpis: [
        { n: '9', l: 'Patients to prep', tone: 'teal' },
        { n: '6', l: 'Chart reviews open', tone: 'amber' },
        { n: '3', l: 'Training reminders', tone: 'ink' },
        { n: '1', l: 'Care gap alert', tone: 'red' },
      ],
    },
    PROVIDER: {
      title: 'Provider dashboard',
      subtitle: 'Patient flow, treatment plans, and care coordination touchpoints.',
      kpis: [
        { n: '21', l: 'Patients scheduled', tone: 'teal' },
        { n: '7', l: 'Follow-ups due', tone: 'amber' },
        { n: '3', l: 'Care escalations', tone: 'red' },
        { n: '4', l: 'Training items', tone: 'ink' },
      ],
    },
    BILLING: {
      title: 'Billing dashboard',
      subtitle: 'Claims, accounts, and operational blockers across the billing queue.',
      kpis: [
        { n: '41', l: 'Claims in review', tone: 'teal' },
        { n: '17', l: 'Aging accounts', tone: 'amber' },
        { n: '5', l: 'Insurance issues', tone: 'red' },
        { n: '2', l: 'Policy updates', tone: 'ink' },
      ],
    },
    OUTREACH: {
      title: 'Outreach dashboard',
      subtitle: 'Pipeline velocity, campaign health, and conversion signals.',
      kpis: [
        { n: '54', l: 'New lead inquiries', tone: 'teal' },
        { n: '12', l: 'Campaigns active', tone: 'amber' },
        { n: '7', l: 'AI agents running', tone: 'ink' },
        { n: '3', l: 'Follow-up risks', tone: 'red' },
      ],
    },
    HR: {
      title: 'HR dashboard',
      subtitle: 'Staffing, credentialing, and onboarding across the practice.',
      kpis: [
        { n: '16', l: 'Staff onboarding', tone: 'teal' },
        { n: '9', l: 'Credential items', tone: 'amber' },
        { n: '6', l: 'Open documents', tone: 'ink' },
        { n: '2', l: 'Compliance checks', tone: 'red' },
      ],
    },
    MEMBER: {
      title: 'Team dashboard',
      subtitle: 'Your operations summary and the work you need to complete today.',
      kpis: [
        { n: '7', l: 'Tasks due', tone: 'teal' },
        { n: '4', l: 'New updates', tone: 'amber' },
        { n: '2', l: 'Resources shared', tone: 'ink' },
        { n: '1', l: 'Training reminder', tone: 'blue' },
      ],
    },
  }

  return map[r] || map.MEMBER
}

export function attentionItems(role) {
  const r = normalizeRole(role)
  const shared = {
    OWNER: [
      { title: 'DEA renewals due in 30 days', meta: '2 providers · Credentials', tone: 'amber' },
      { title: 'Vendor BAA missing signature', meta: 'Imaging courier · Vendors', tone: 'red' },
      { title: '3 staff still onboarding', meta: 'HR / Staff', tone: 'ink' },
    ],
    FRONT: [
      { title: 'Call back Rivera family', meta: 'Lead · left voicemail yesterday', tone: 'amber' },
      { title: 'Confirm Thursday new-patient slots', meta: 'Schedule', tone: 'teal' },
      { title: 'Recover 2 no-shows from Monday', meta: 'No-shows', tone: 'red' },
    ],
    OUTREACH: [
      { title: 'Follow up Dr. Patel intro', meta: 'Provider lead · Qualified', tone: 'teal' },
      { title: 'Review AI agent draft emails', meta: 'Agents', tone: 'amber' },
      { title: 'Campaign “Spring cardiac” needs assets', meta: 'Marketing', tone: 'ink' },
    ],
    HR: [
      { title: 'Finish onboarding checklist for Maya Chen', meta: 'Staff', tone: 'teal' },
      { title: 'License expiring — RN Torres', meta: 'Credentials', tone: 'amber' },
      { title: 'Approve PTO for front desk', meta: 'Time clock', tone: 'blue' },
    ],
  }
  return shared[r] || shared.OWNER.map((x) => ({ ...x, title: x.title.replace('providers', 'items') })).slice(0, 3)
}

/* Detail and extra pages that are not in the menu, mapped to the page key that opens them. */
const EXTRA_PATHS = [
  ['/app/crm/patients/', 'patients'],
  ['/app/crm/opportunities/', 'opportunities'],
  ['/app/providers/', 'creds'],
  ['/app/staff/', 'staff'],
  ['/app/vendors/', 'vendors'],
  ['/app/timeclock/', 'timeclock'],
  ['/app/projects/', 'projects'],
  ['/app/billing', 'billing'],
  ['/app/modules', 'settings'],
  ['/app/automations', 'settings'],
  ['/app/setup', 'setup'],
]

/**
 * The page key needed to open an /app URL, or null for the always-on workspace (Home, My work,
 * Calendar, Notes, Team board, Team, Inbox, My profile).
 */
export function pathPermission(path) {
  const clean = String(path || '').split(/[?#]/)[0].replace(/\/+$/, '')
  const items = NAV_SECTIONS.flatMap((s) => s.items)
  const exact = items.find((i) => i.to === clean)
  if (exact) return exact.perm
  const extra = EXTRA_PATHS.find(([prefix]) => clean === prefix.replace(/\/$/, '') || clean.startsWith(prefix))
  if (extra) return extra[1]
  // Longest menu page the URL sits under, e.g. /app/crm/referrals?open=… → referrals
  const parent = items.filter((i) => clean.startsWith(`${i.to}/`)).sort((a, b) => b.to.length - a.to.length)[0]
  return parent ? parent.perm : null
}

/** Can this person open the /app URL? */
export function canOpenPath(role, services, path) {
  const perm = pathPermission(path)
  return perm == null || canOpen(role, services, perm)
}

/**
 * Modules this person can really use: turned on by the practice, allowed by the plan (the caller
 * passes accessServices) and holding at least one page their role can open. Catalog order.
 */
export function accessibleModuleIds(role, services) {
  const nav = navForRole(role, services)
  return MODULES.map((m) => m.id).filter((id) => {
    const title = Object.keys(SECTION_MODULE).find((t) => SECTION_MODULE[t] === id)
    return nav.some((s) => s.title === title && s.items.length > 0)
  })
}

/** First page of a module the role can open (null when none), e.g. Inventory for an inventory-only role. */
export function moduleHome(role, services, moduleId) {
  const title = Object.keys(SECTION_MODULE).find((t) => SECTION_MODULE[t] === moduleId)
  const section = navForRole(role, services).find((s) => s.title === title)
  if (!section?.items.length) return null
  const preferred = MODULE_BY_ID[moduleId]?.home
  return (section.items.find((i) => i.to === preferred) || section.items[0]).to
}

/**
 * Modules the practice can use right now: the ones it turned on that its plan or trial also
 * allows. Pages, menus and dashboards use this; module settings use enabledServices.
 */
export function accessServices(user) {
  if (!user) return []
  const on = normalizeEnabledServices(user.enabledServices)
  if (!Array.isArray(user.entitledModules)) return user.enabledServices
  const paid = new Set(user.entitledModules)
  return on.filter((id) => paid.has(id))
}

export function serviceAllowed(enabledServices, perm) {
  const allowed = new Set(resolveEnabledServices(enabledServices))
  const required = FEATURE_SERVICE[perm] ?? null
  return required == null || allowed.has(required)
}

/**
 * Modules shown but not clickable for now ("Coming soon"). Their pages, data and logic are unchanged;
 * remove an id from this list to turn the module back on.
 */
export const PAUSED_MODULES = ['mkt']
export const isModulePaused = (moduleId) => PAUSED_MODULES.includes(moduleId)
