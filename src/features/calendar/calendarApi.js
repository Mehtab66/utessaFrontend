import { api } from '../../shared/api/client'

/** Google Calendar connection (each person's own account) and practice calendar settings. */
export const calendarApi = {
  googleStatus: () => api('/api/v1/calendar/google/status'),
  googleAuthorizeUrl: () => api('/api/v1/calendar/google/oauth/url'),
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
 * Opens Google's consent screen in a popup and resolves when it reports back (or is closed).
 * Resolves { ok: true|false|null, message }: null means the popup was closed without an answer.
 */
export async function connectGoogle() {
  const popup = window.open('', 'utessa-google', 'width=520,height=720')
  try {
    const { url } = await calendarApi.googleAuthorizeUrl()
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
      if (e.origin !== API_ORIGIN || e.data?.type !== 'utessa-google') return
      done({ ok: Boolean(e.data.ok), message: e.data.message })
    }
    window.addEventListener('message', onMessage)
    const poll = setInterval(() => {
      if (popup && popup.closed) done({ ok: null, message: '' })
    }, 800)
  })
}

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
