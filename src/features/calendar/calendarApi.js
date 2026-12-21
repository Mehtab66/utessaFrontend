import { api } from '../../shared/api/client'

/** Google Calendar connection (each person's own account) and practice calendar settings. */
export const calendarApi = {
  googleStatus: () => api('/api/v1/calendar/google/status'),
  /** meet = also ask for Meet transcripts (for AI meeting notes). */
  googleAuthorizeUrl: (meet = false) => api(`/api/v1/calendar/google/oauth/url${meet ? '?meet=true' : ''}`),
  googleDisconnect: () => api('/api/v1/calendar/google/disconnect', { method: 'POST' }),
  googleCalendars: () => api('/api/v1/calendar/google/calendars'),
  googleRefreshCalendars: () => api('/api/v1/calendar/google/calendars/refresh', { method: 'POST' }),
  googleShowCalendar: (id, shown) => api(`/api/v1/calendar/google/calendars/${id}`, { method: 'PUT', body: { shown } }),
  /** Syncs the person's shown Google calendars; maxAgeSeconds > 0 skips ones synced more recently. */
  googleSync: (maxAgeSeconds = 0) => api(`/api/v1/calendar/google/sync?maxAgeSeconds=${maxAgeSeconds}`, { method: 'POST' }),
  /** The person's own Google events overlapping [from, to) (ISO strings, at most 100 days). */
  events: (from, to) => api(`/api/v1/calendar/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  event: (id) => api(`/api/v1/calendar/events/${id}`),
  createMeeting: (body) => api('/api/v1/calendar/meetings', { method: 'POST', body }),
  /** scope ONE = this event, ALL = every event of a repeating series. */
  updateMeeting: (id, body, scope = 'ONE') => api(`/api/v1/calendar/meetings/${id}?scope=${scope}`, { method: 'PUT', body }),
  deleteMeeting: (id, { scope = 'ONE', notify = true } = {}) => api(`/api/v1/calendar/meetings/${id}?scope=${scope}&notify=${notify}`, { method: 'DELETE' }),
  retryMeeting: (id) => api(`/api/v1/calendar/meetings/${id}/retry`, { method: 'POST' }),
  /** Busy blocks (no titles) for practice members, as Google shares them with you. */
  freeBusy: (userIds, from, to) => api('/api/v1/calendar/freebusy', { method: 'POST', body: { userIds, from, to } }),
  /** Bell alerts: Google needs reconnecting, meetings not saved to Google. */
  googleAlerts: () => api('/api/v1/calendar/google/alerts'),
  /** Last 50 sync runs of your own Google connection. */
  googleSyncHistory: () => api('/api/v1/calendar/google/sync-history'),
  /** Meetings linked to a CRM record. kind: patient | opportunity | referral | appointment. */
  linkedMeetings: (kind, id) => api(`/api/v1/calendar/meetings/linked?kind=${kind}&id=${encodeURIComponent(id)}`),
  /** Notes on the linked records' timeline (stay in Utessa). */
  meetingNotes: (id, text) => api(`/api/v1/calendar/meetings/${id}/notes`, { method: 'POST', body: { text } }),
  /** A follow-up task on the linked records, assigned to you. */
  meetingFollowUp: (id, title, dueAt) => api(`/api/v1/calendar/meetings/${id}/follow-up`, { method: 'POST', body: { title, dueAt } }),
  /** A Google Meet for a telehealth appointment. */
  appointmentMeeting: (appointmentId, invitePatient, patientAgreedToEmail = false) =>
    api(`/api/v1/calendar/appointments/${appointmentId}/meeting`, { method: 'POST', body: { invitePatient, patientAgreedToEmail } }),
  /** Team meetings you organize or are invited to. kind: TEAM | ONE_TO_ONE | MANAGEMENT | PROVIDER | PROJECT (or empty for all). */
  teamMeetings: ({ kind, projectId, from, to } = {}) => {
    const q = new URLSearchParams()
    if (kind) q.set('kind', kind)
    if (projectId) q.set('projectId', projectId)
    if (from) q.set('from', from)
    if (to) q.set('to', to)
    return api(`/api/v1/calendar/meetings/team?${q}`)
  },
  /** AI meeting notes (from the Google Meet transcript). */
  aiNotes: (id) => api(`/api/v1/calendar/meetings/${id}/ai-notes`),
  aiNotesCheck: (id) => api(`/api/v1/calendar/meetings/${id}/ai-notes/check`, { method: 'POST' }),
  aiNotesSave: (id, body) => api(`/api/v1/calendar/meetings/${id}/ai-notes`, { method: 'PUT', body }),
  aiNotesApprove: (id, body) => api(`/api/v1/calendar/meetings/${id}/ai-notes/approve`, { method: 'POST', body }),
  aiNotesDiscard: (id) => api(`/api/v1/calendar/meetings/${id}/ai-notes/discard`, { method: 'POST' }),
  /** Microsoft 365 / Outlook calendar (each person's own account). */
  microsoftStatus: () => api('/api/v1/calendar/microsoft/status'),
  microsoftAuthorizeUrl: () => api('/api/v1/calendar/microsoft/oauth/url'),
  microsoftDisconnect: () => api('/api/v1/calendar/microsoft/disconnect', { method: 'POST' }),
  microsoftCalendars: () => api('/api/v1/calendar/microsoft/calendars'),
  microsoftRefreshCalendars: () => api('/api/v1/calendar/microsoft/calendars/refresh', { method: 'POST' }),
  microsoftShowCalendar: (id, shown) => api(`/api/v1/calendar/microsoft/calendars/${id}`, { method: 'PUT', body: { shown } }),
  microsoftSync: (maxAgeSeconds = 0) => api(`/api/v1/calendar/microsoft/sync?maxAgeSeconds=${maxAgeSeconds}`, { method: 'POST' }),
  zoomStatus: () => api('/api/v1/calendar/zoom/status'),
  zoomAuthorizeUrl: () => api('/api/v1/calendar/zoom/oauth/url'),
  zoomDisconnect: () => api('/api/v1/calendar/zoom/disconnect', { method: 'POST' }),
  settings: () => api('/api/v1/calendar/settings'),
  saveSettings: (body) => api('/api/v1/calendar/settings', { method: 'PUT', body }),
}

/* The callback page is served by the backend, so its messages come from the API's origin. */
const API_ROOT = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/+$/, '')
const API_ORIGIN = (() => {
  try {
    return new URL(API_ROOT).origin
  } catch {
    return API_ROOT
  }
})()

/**
 * Opens a provider's consent screen in a popup and resolves when it reports back (or is closed).
 * Resolves { ok: true|false|null, message }: null means the popup was closed without an answer.
 */
export async function connectPopup(name, type, getUrl) {
  const popup = window.open('', name, 'width=520,height=720')
  try {
    const { url } = await getUrl()
    if (popup) popup.location.href = url
    else window.location.href = url
  } catch (err) {
    popup?.close()
    return { ok: false, message: err.message }
  }
  return new Promise((resolve) => {
    const done = (result) => {
      window.removeEventListener('message', onMessage)
      clearInterval(poll)
      resolve(result)
    }
    const onMessage = (e) => {
      if (e.origin !== API_ORIGIN || e.data?.type !== type) return
      done({ ok: Boolean(e.data.ok), message: e.data.message })
    }
    window.addEventListener('message', onMessage)
    const poll = setInterval(() => {
      if (popup && popup.closed) done({ ok: null, message: '' })
    }, 800)
  })
}

/** Google sign-in popup. { meet: true } also asks to read Meet transcripts (AI meeting notes). */
export function connectGoogle({ meet = false } = {}) {
  return connectPopup('utessa-google', 'utessa-google', () => calendarApi.googleAuthorizeUrl(meet))
}

/** Microsoft 365 sign-in popup. */
export function connectMicrosoft() {
  return connectPopup('utessa-microsoft', 'utessa-microsoft', () => calendarApi.microsoftAuthorizeUrl())
}

/** Zoom gives meeting links only (no calendar). */
export function connectZoom() {
  return connectPopup('utessa-zoom', 'utessa-zoom', () => calendarApi.zoomAuthorizeUrl())
}

/** Team meeting types (phase 6). */
export const MEETING_KINDS = [
  { value: 'TEAM', label: 'Team meeting', hint: 'Practice members only.' },
  { value: 'ONE_TO_ONE', label: 'One-to-one', hint: 'You and one practice member.' },
  { value: 'MANAGEMENT', label: 'Management', hint: 'Practice members only. Booked by owners, admins and managers.' },
  { value: 'PROVIDER', label: 'Provider meeting', hint: 'Can include people outside the practice. Keep patient details out.' },
  { value: 'PROJECT', label: 'Project meeting', hint: 'Members who can see the project.' },
]
export const KIND_LABEL = Object.fromEntries(MEETING_KINDS.map((k) => [k.value, k.label]))

export const AI_NOTES_LABEL = {
  WAITING: 'Waiting for transcript',
  NO_TRANSCRIPT: 'No transcript',
  DRAFT: 'Ready to review',
  APPROVED: 'Approved',
  DISCARDED: 'Discarded',
  FAILED: 'Failed',
}

/** Video call name by calendar provider. */
/** The video call's name: from the event's `video` (MEET, TEAMS, ZOOM) when known, else from its calendar provider. */
export const callName = (provider, video) =>
  video === 'ZOOM' ? 'Zoom' : video === 'TEAMS' || (!video && provider === 'MICROSOFT') ? 'Teams' : 'Meet'

/** Name for an event object (uses its video and provider). */
export const eventCallName = (e) => callName(e?.provider, e?.video || (/zoom\.us\//.test(e?.meetUrl || '') ? 'ZOOM' : null))

/** Only http(s) links from Google are ever rendered as links. */
export function safeUrl(value) {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null
  } catch {
    return null
  }
}

export const RESPONSE_LABEL = {
  accepted: 'Going',
  tentative: 'Maybe',
  declined: 'Not going',
  needsAction: 'Not answered',
}

export const ACCESS_LABEL = {
  owner: 'Owner',
  writer: 'Can edit',
  reader: 'View only',
  freeBusyReader: 'Busy times only',
}
