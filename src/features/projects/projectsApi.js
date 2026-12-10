import { api } from '../../shared/api/client'

const API_ROOT = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

async function upload(path, form) {
  const res = await fetch(`${API_ROOT}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-Requested-With': 'Utessa' },
    body: form,
  })
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  if (!res.ok) {
    const error = new Error(data?.message || (res.status === 413 ? 'That file is too large (10 MB max).' : 'Upload failed'))
    error.status = res.status
    throw error
  }
  return data
}

const BASE = '/api/v1/projects'
const qs = (params = {}) => {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => v != null && v !== '' && v !== false && sp.set(k, v))
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const pm = {
  meta: () => api(`${BASE}/meta`),

  // Projects
  projects: () => api(BASE),
  project: (id) => api(`${BASE}/${id}`),
  createProject: (body) => api(BASE, { method: 'POST', body }),
  updateProject: (id, body) => api(`${BASE}/${id}`, { method: 'PUT', body }),
  deleteProject: (id) => api(`${BASE}/${id}`, { method: 'DELETE' }),
  archiveProject: (id) => api(`${BASE}/${id}/archive`, { method: 'POST' }),
  unarchiveProject: (id) => api(`${BASE}/${id}/unarchive`, { method: 'POST' }),
  bulkProjects: (body) => api(`${BASE}/bulk`, { method: 'POST', body }),
  saveTemplate: (id, body) => api(`${BASE}/${id}/save-template`, { method: 'POST', body }),

  // People and milestones of a project
  addMember: (projectId, userId, role) => api(`${BASE}/${projectId}/members`, { method: 'POST', body: { userId, role } }),
  updateMember: (projectId, userId, role) => api(`${BASE}/${projectId}/members/${userId}`, { method: 'PUT', body: { role } }),
  projectInvites: (projectId) => api(`${BASE}/${projectId}/invites`),
  inviteToProject: (projectId, body) => api(`${BASE}/${projectId}/invites`, { method: 'POST', body }),
  cancelProjectInvite: (projectId, inviteId) => api(`${BASE}/${projectId}/invites/${inviteId}`, { method: 'DELETE' }),
  removeMember: (projectId, userId) => api(`${BASE}/${projectId}/members/${userId}`, { method: 'DELETE' }),
  addMilestone: (projectId, body) => api(`${BASE}/${projectId}/milestones`, { method: 'POST', body }),
  updateMilestone: (id, body) => api(`${BASE}/milestones/${id}`, { method: 'PUT', body }),
  deleteMilestone: (id) => api(`${BASE}/milestones/${id}`, { method: 'DELETE' }),

  // Tasks
  tasks: (params) => api(`${BASE}/tasks${qs(params)}`),
  summary: () => api(`${BASE}/summary`),
  task: (id) => api(`${BASE}/tasks/${id}`),
  createTask: (projectId, body) => api(`${BASE}/${projectId}/tasks`, { method: 'POST', body }),
  updateTask: (id, body) => api(`${BASE}/tasks/${id}`, { method: 'PUT', body }),
  moveTask: (id, statusId, index) => api(`${BASE}/tasks/${id}/move`, { method: 'PATCH', body: { statusId, index } }),
  deleteTask: (id) => api(`${BASE}/tasks/${id}`, { method: 'DELETE' }),
  addCheck: (taskId, text) => api(`${BASE}/tasks/${taskId}/checks`, { method: 'POST', body: { text } }),
  updateCheck: (id, body) => api(`${BASE}/checks/${id}`, { method: 'PUT', body }),
  deleteCheck: (id) => api(`${BASE}/checks/${id}`, { method: 'DELETE' }),
  addComment: (taskId, body) => api(`${BASE}/tasks/${taskId}/comments`, { method: 'POST', body: { body } }),
  deleteComment: (id) => api(`${BASE}/comments/${id}`, { method: 'DELETE' }),
  bulkTasks: (body) => api(`${BASE}/tasks/bulk`, { method: 'POST', body }),
  watch: (id, on) => api(`${BASE}/tasks/${id}/watch`, { method: on ? 'POST' : 'DELETE' }),
  upload: (taskId, file) => {
    const form = new FormData()
    form.append('file', file)
    return upload(`${BASE}/tasks/${taskId}/attachments`, form)
  },
  addLink: (taskId, body) => api(`${BASE}/tasks/${taskId}/links`, { method: 'POST', body }),
  deleteAttachment: (id) => api(`${BASE}/attachments/${id}`, { method: 'DELETE' }),
  attachmentUrl: (id, download = false) => `${API_ROOT}${BASE}/attachments/${id}/content${download ? '?download=true' : ''}`,

  // Practice lists: categories, departments, locations, labels
  options: () => api(`${BASE}/options`),
  addOption: (kind, name, tone) => api(`${BASE}/options`, { method: 'POST', body: { kind, name, tone } }),
  saveOptions: (kind, items) => api(`${BASE}/options/${kind}`, { method: 'PUT', body: { items } }),

  // Trash and audit trail
  trash: () => api(`${BASE}/trash`),
  restoreProject: (id) => api(`${BASE}/trash/projects/${id}/restore`, { method: 'POST' }),
  restoreTask: (id) => api(`${BASE}/trash/tasks/${id}/restore`, { method: 'POST' }),
  purge: (type, id) => api(`${BASE}/trash/${type === 'PROJECT' ? 'projects' : 'tasks'}/${id}`, { method: 'DELETE' }),
  emptyTrash: () => api(`${BASE}/trash`, { method: 'DELETE' }),
  audit: (params) => api(`${BASE}/audit${qs(params)}`),

  // Customize
  statuses: () => api(`${BASE}/statuses`),
  saveStatuses: (statuses) => api(`${BASE}/statuses`, { method: 'PUT', body: { statuses } }),
  templates: () => api(`${BASE}/templates`),
  deleteTemplate: (id) => api(`${BASE}/templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  settings: () => api(`${BASE}/settings`),
  saveSettings: (body) => api(`${BASE}/settings`, { method: 'PUT', body }),

  // Alerts (bell)
  alerts: () => api(`${BASE}/alerts`),
  readAlert: (id) => api(`${BASE}/alerts/${id}/read`, { method: 'POST' }),
  readAllAlerts: () => api(`${BASE}/alerts/read-all`, { method: 'POST' }),

  // Phase 2 — healthcare ops
  queues: () => api(`${BASE}/queues`),
  createQueue: (body) => api(`${BASE}/queues`, { method: 'POST', body }),
  updateQueue: (id, body) => api(`${BASE}/queues/${id}`, { method: 'PUT', body }),
  deleteQueue: (id) => api(`${BASE}/queues/${id}`, { method: 'DELETE' }),
  queueTasks: () => api(`${BASE}/queues/tasks`),
  claimTask: (id) => api(`${BASE}/tasks/${id}/claim`, { method: 'POST' }),

  slaPolicies: () => api(`${BASE}/sla-policies`),
  createSla: (body) => api(`${BASE}/sla-policies`, { method: 'POST', body }),
  updateSla: (id, body) => api(`${BASE}/sla-policies/${id}`, { method: 'PUT', body }),
  deleteSla: (id) => api(`${BASE}/sla-policies/${id}`, { method: 'DELETE' }),

  recurrences: (projectId) => api(`${BASE}/${projectId}/recurrences`),
  createRecurrence: (projectId, body) => api(`${BASE}/${projectId}/recurrences`, { method: 'POST', body }),
  updateRecurrence: (id, body) => api(`${BASE}/recurrences/${id}`, { method: 'PUT', body }),
  deleteRecurrence: (id) => api(`${BASE}/recurrences/${id}`, { method: 'DELETE' }),

  checklistTemplates: () => api(`${BASE}/checklist-templates`),
  saveChecklistTemplate: (id, body) => api(id ? `${BASE}/checklist-templates/${id}` : `${BASE}/checklist-templates`, { method: id ? 'PUT' : 'POST', body }),
  deleteChecklistTemplate: (id) => api(`${BASE}/checklist-templates/${id}`, { method: 'DELETE' }),
  todaysChecklists: () => api(`${BASE}/checklists/today`),
  updateChecklistItem: (id, body) => api(`${BASE}/checklist-items/${id}`, { method: 'PUT', body }),

  handovers: () => api(`${BASE}/handovers`),
  createHandover: (body) => api(`${BASE}/handovers`, { method: 'POST', body }),
  acknowledgeHandover: (id) => api(`${BASE}/handovers/${id}/acknowledge`, { method: 'POST' }),

  compliance: (params) => api(`${BASE}/compliance${qs(params)}`),
  saveCompliance: (id, body) => api(id ? `${BASE}/compliance/${id}` : `${BASE}/compliance`, { method: id ? 'PUT' : 'POST', body }),
  deleteCompliance: (id) => api(`${BASE}/compliance/${id}`, { method: 'DELETE' }),

  // Phase 3 — views and reports
  calendar: (from, to) => api(`${BASE}/views/calendar${qs({ from, to })}`),
  timeline: (projectId) => api(`${BASE}/${projectId}/timeline`),
  addDep: (projectId, body) => api(`${BASE}/${projectId}/deps`, { method: 'POST', body }),
  removeDep: (id) => api(`${BASE}/deps/${id}`, { method: 'DELETE' }),
  workload: (params) => api(`${BASE}/views/workload${qs(params)}`),
  filters: () => api(`${BASE}/filters`),
  saveFilter: (id, body) => api(id ? `${BASE}/filters/${id}` : `${BASE}/filters`, { method: id ? 'PUT' : 'POST', body }),
  deleteFilter: (id) => api(`${BASE}/filters/${id}`, { method: 'DELETE' }),
  taskTime: (taskId) => api(`${BASE}/tasks/${taskId}/time`),
  addTime: (body) => api(`${BASE}/time`, { method: 'POST', body }),
  deleteTime: (id) => api(`${BASE}/time/${id}`, { method: 'DELETE' }),
  customFields: () => api(`${BASE}/custom-fields`),
  saveCustomField: (id, body) => api(id ? `${BASE}/custom-fields/${id}` : `${BASE}/custom-fields`, { method: id ? 'PUT' : 'POST', body }),
  deleteCustomField: (id) => api(`${BASE}/custom-fields/${id}`, { method: 'DELETE' }),
  customValues: (entityType, entityId) => api(`${BASE}/custom-values/${entityType}/${entityId}`),
  saveCustomValues: (entityType, entityId, body) => api(`${BASE}/custom-values/${entityType}/${entityId}`, { method: 'PUT', body }),
  projectStatuses: (projectId) => api(`${BASE}/${projectId}/statuses`),
  saveProjectStatuses: (projectId, statuses) => api(`${BASE}/${projectId}/statuses`, { method: 'PUT', body: { statuses } }),
  dashboard: () => api(`${BASE}/reports/dashboard`),
  reportByProject: () => api(`${BASE}/reports/by-project`),
  exportUrl: (type, format) => `${API_ROOT}${BASE}/export${qs({ type, format })}`,

  // Phase 4 — automation
  automationRules: () => api(`${BASE}/automation/rules`),
  saveAutomationRule: (id, body) => api(id ? `${BASE}/automation/rules/${id}` : `${BASE}/automation/rules`, { method: id ? 'PUT' : 'POST', body }),
  deleteAutomationRule: (id) => api(`${BASE}/automation/rules/${id}`, { method: 'DELETE' }),
  approvals: (status) => api(`${BASE}/approvals${qs({ status })}`),
  approve: (id, note) => api(`${BASE}/approvals/${id}/approve`, { method: 'POST', body: { note: note || null } }),
  reject: (id, note) => api(`${BASE}/approvals/${id}/reject`, { method: 'POST', body: { note: note || null } }),
  imports: () => api(`${BASE}/imports`),
  importJob: (id) => api(`${BASE}/imports/${id}`),
  importTasks: (projectId, file) => {
    const form = new FormData()
    form.append('file', file)
    return upload(`${BASE}/${projectId}/import/tasks`, form)
  },
  aiSummary: (taskId) => api(`${BASE}/tasks/${taskId}/ai/summary`, { method: 'POST' }),
  aiDeadlineRisk: (taskId) => api(`${BASE}/tasks/${taskId}/ai/deadline-risk`, { method: 'POST' }),
}

export const PROJECT_STATUSES = [
  { value: 'PLANNED', label: 'Planned', tone: 'blue' },
  { value: 'ACTIVE', label: 'Active', tone: 'teal' },
  { value: 'ON_HOLD', label: 'On hold', tone: 'amber' },
  { value: 'COMPLETED', label: 'Completed', tone: 'green' },
  { value: 'ARCHIVED', label: 'Archived', tone: 'gray' },
]

/** Task priorities. STAT = needs attention now: red flag, sound, and it goes to the project leads. */
export const PRIORITIES = [
  { value: 'LOW', label: 'Low', tone: 'gray' },
  { value: 'NORMAL', label: 'Normal', tone: 'blue' },
  { value: 'HIGH', label: 'High', tone: 'amber' },
  { value: 'URGENT', label: 'Urgent', tone: 'red' },
  { value: 'STAT', label: 'STAT', tone: 'red' },
]
export const PRIORITY_ORDER = ['LOW', 'NORMAL', 'HIGH', 'URGENT', 'STAT']
export const PROJECT_PRIORITIES = PRIORITIES.filter((p) => p.value !== 'STAT')

/** Project colours (dot next to the name). */
export const PROJECT_COLORS = [
  { value: 'blue', label: 'Blue', hex: '#2E7FD9' },
  { value: 'teal', label: 'Teal', hex: '#1E8E94' },
  { value: 'green', label: 'Green', hex: '#1FA971' },
  { value: 'amber', label: 'Yellow', hex: '#E0A100' },
  { value: 'red', label: 'Red', hex: '#E5484D' },
  { value: 'purple', label: 'Purple', hex: '#6E56CF' },
  { value: 'pink', label: 'Pink', hex: '#D6409F' },
  { value: 'gray', label: 'Gray', hex: '#8B8FA8' },
]
export const colorHex = (c) => (PROJECT_COLORS.find((x) => x.value === c) || PROJECT_COLORS[0]).hex

/** Roles inside one project. */
export const PROJECT_ROLES = [
  { value: 'LEAD', label: 'Project lead', help: 'Changes the project, its people and milestones; archives or deletes it.' },
  { value: 'EDITOR', label: 'Editor', help: 'Works on every task, deletes tasks and manages milestones.' },
  { value: 'MEMBER', label: 'Member', help: 'Adds tasks and works on them.' },
  { value: 'VIEWER', label: 'Viewer', help: 'Reads and comments only.' },
]
export const roleLabel = (r) => PROJECT_ROLES.find((x) => x.value === r)?.label || 'Member'
export const ROLE_RANK = { VIEWER: 1, MEMBER: 2, EDITOR: 3, LEAD: 4 }
export const atLeast = (role, needed) => (ROLE_RANK[role] || 0) >= ROLE_RANK[needed]

export const OPTION_KINDS = [
  { value: 'CATEGORY', label: 'Categories', one: 'category' },
  { value: 'DEPARTMENT', label: 'Departments', one: 'department' },
  { value: 'LOCATION', label: 'Locations', one: 'location' },
  { value: 'LABEL', label: 'Labels', one: 'label' },
]

/** Colours a status can have (the same tones as the rest of the app). */
export const STATUS_TONES = [
  { value: 'gray', label: 'Gray' },
  { value: 'blue', label: 'Blue' },
  { value: 'amber', label: 'Yellow' },
  { value: 'green', label: 'Green' },
  { value: 'teal', label: 'Teal' },
  { value: 'ink', label: 'Purple' },
  { value: 'red', label: 'Red' },
]
