import { api } from '../../shared/api/client'

/** Fired after any workspace mutation so the shell can refresh badges + notifications. */
export const WORKSPACE_CHANGED = 'utessa:workspace-changed'
export function notifyWorkspaceChanged() {
  window.dispatchEvent(new Event(WORKSPACE_CHANGED))
}

const BASE = '/api/v1/workspace'
const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}
const qs = (params) => {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => v != null && v !== '' && sp.set(k, v))
  const s = sp.toString()
  return s ? `?${s}` : ''
}

async function mutate(promise) {
  const result = await promise
  notifyWorkspaceChanged()
  return result
}

export const workspace = {
  summary: () => api(`${BASE}/summary${qs({ tz: tz() })}`),
  team: () => api(`${BASE}/team`),

  tasks: () => api(`${BASE}/tasks`),
  createTask: (body) => mutate(api(`${BASE}/tasks`, { method: 'POST', body })),
  updateTask: (id, body) => mutate(api(`${BASE}/tasks/${id}`, { method: 'PUT', body })),
  setTaskStatus: (id, status) => mutate(api(`${BASE}/tasks/${id}/status`, { method: 'PATCH', body: { status } })),
  deleteTask: (id) => mutate(api(`${BASE}/tasks/${id}`, { method: 'DELETE' })),

  events: (from, to) => api(`${BASE}/events${qs({ from, to })}`),
  createEvent: (body) => mutate(api(`${BASE}/events`, { method: 'POST', body })),
  updateEvent: (id, body) => mutate(api(`${BASE}/events/${id}`, { method: 'PUT', body })),
  deleteEvent: (id) => mutate(api(`${BASE}/events/${id}`, { method: 'DELETE' })),

  notes: () => api(`${BASE}/notes`),
  createNote: (body) => mutate(api(`${BASE}/notes`, { method: 'POST', body })),
  updateNote: (id, body) => mutate(api(`${BASE}/notes/${id}`, { method: 'PUT', body })),
  deleteNote: (id) => mutate(api(`${BASE}/notes/${id}`, { method: 'DELETE' })),

  announcements: () => api(`${BASE}/announcements`),
  createAnnouncement: (body) => mutate(api(`${BASE}/announcements`, { method: 'POST', body })),
  updateAnnouncement: (id, body) => mutate(api(`${BASE}/announcements/${id}`, { method: 'PUT', body })),
  deleteAnnouncement: (id) => mutate(api(`${BASE}/announcements/${id}`, { method: 'DELETE' })),

  setModules: (enabledServices) => api('/api/v1/org/services', { method: 'PATCH', body: { enabledServices } }),
}

export const TASK_STATUSES = [
  { value: 'TODO', label: 'To do', tone: 'blue' },
  { value: 'IN_PROGRESS', label: 'In progress', tone: 'amber' },
  { value: 'DONE', label: 'Done', tone: 'green' },
]

export const PRIORITIES = [
  { value: 'LOW', label: 'Low', tone: 'gray' },
  { value: 'MEDIUM', label: 'Medium', tone: 'blue' },
  { value: 'HIGH', label: 'High', tone: 'amber' },
  { value: 'URGENT', label: 'Urgent', tone: 'red' },
]

export const EVENT_CATEGORIES = [
  { value: 'MEETING', label: 'Meeting', color: '#0E6EE6' },
  { value: 'HUDDLE', label: 'Team huddle', color: '#03767E' },
  { value: 'TRAINING', label: 'Training', color: '#5C57D0' },
  { value: 'TIME_OFF', label: 'Time off', color: '#38308F' },
  { value: 'REMINDER', label: 'Reminder', color: '#BF9002' },
  { value: 'OTHER', label: 'Other', color: '#555D88' },
]
export const APPOINTMENT_COLOR = '#07ADB8'

export const NOTE_COLORS = {
  yellow: { bg: '#FFE184', border: '#FFD75B', label: 'Sunshine' },
  mint: { bg: '#A1EBC0', border: '#67D89C', label: 'Mint' },
  sky: { bg: '#B0D0FF', border: '#86B6FD', label: 'Sky' },
  lavender: { bg: '#CCD1FD', border: '#9398EE', label: 'Lavender' },
  rose: { bg: '#FFBFB7', border: '#F98478', label: 'Rose' },
  white: { bg: '#FFFFFF', border: '#C8CDE2', label: 'Paper' },
}

export const POST_CATEGORIES = [
  { value: 'GENERAL', label: 'General', tone: 'gray', icon: 'message' },
  { value: 'POLICY', label: 'Policy update', tone: 'ink', icon: 'shield' },
  { value: 'SCHEDULE', label: 'Schedule', tone: 'blue', icon: 'calendar' },
  { value: 'CELEBRATION', label: 'Celebration', tone: 'green', icon: 'sparkles' },
  { value: 'URGENT', label: 'Urgent', tone: 'red', icon: 'alert' },
]

/** yyyy-mm-dd in the browser's zone */
export function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
