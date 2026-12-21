import { api } from '../../shared/api/client'
import { connectPopup } from '../calendar/calendarApi'

/** Inbox: your own Gmail / Outlook mail and shared team mailboxes, linked to records. */
export const mailApi = {
  status: () => api('/api/v1/mail/status'),
  sync: () => api('/api/v1/mail/sync', { method: 'POST' }),
  /** mailbox: a team mailbox id (null = your own mail). status: OPEN | DONE. assigned: 'me' | 'none'. */
  list: ({ folder = 'INBOX', q = '', unread = false, linked = null, page = 0, size = 50, mailbox = null, status = '', assigned = '' } = {}) => {
    const p = new URLSearchParams({ folder, page: String(page), size: String(size) })
    if (q) p.set('q', q)
    if (mailbox) p.set('mailbox', mailbox)
    if (status) p.set('status', status)
    if (assigned) p.set('assigned', assigned)
    if (unread) p.set('unread', 'true')
    if (linked !== null) p.set('linked', String(linked))
    return api(`/api/v1/mail/messages?${p}`)
  },
  open: (id) => api(`/api/v1/mail/messages/${id}`),
  /** Own unread, team unread, and team emails assigned to you. */
  counts: () => api('/api/v1/mail/counts'),
  /** Team mailboxes: userId null = nobody. */
  assign: (id, userId) => api(`/api/v1/mail/messages/${id}/assign`, { method: 'POST', body: { userId } }),
  done: (id, done) => api(`/api/v1/mail/messages/${id}/done`, { method: 'POST', body: { done } }),
  /** Owners and admins: team mailboxes, people to choose from, and which services are on. */
  team: () => api('/api/v1/mail/team'),
  updateTeam: (id, body) => api(`/api/v1/mail/team/${id}`, { method: 'PUT', body }),
  removeTeam: (id) => api(`/api/v1/mail/team/${id}`, { method: 'DELETE' }),
  markRead: (id, read) => api(`/api/v1/mail/messages/${id}/read`, { method: 'POST', body: { read } }),
  /** type null clears the link. */
  link: (id, type, recordId) => api(`/api/v1/mail/messages/${id}/link`, { method: 'PUT', body: { type, id: recordId } }),
  /** types: optional list such as ['STAFF', 'PROVIDER']. */
  records: (q, types) => api(`/api/v1/mail/records?q=${encodeURIComponent(q)}${types?.length ? `&types=${types.join(',')}` : ''}`),
  /** Patients among these recipients (consent and do-not-contact warnings). */
  checkRecipients: (to, cc) => api('/api/v1/mail/recipients/check', { method: 'POST', body: { to, cc } }),
  attachments: (id) => api(`/api/v1/mail/messages/${id}/attachments`),
  /** staffId: whose staff/provider record the file goes on (optional when the email is linked to staff). */
  saveToVault: (id, key, staffId) => api(`/api/v1/mail/messages/${id}/attachments/vault?key=${encodeURIComponent(key)}${staffId ? `&staffId=${staffId}` : ''}`, { method: 'POST' }),
  /** mode: NEW | REPLY | REPLY_ALL | FORWARD. files: File objects. */
  send: async (message, files = []) => {
    const form = new FormData()
    form.append('message', new Blob([JSON.stringify(message)], { type: 'application/json' }))
    files.forEach((f) => form.append('files', f))
    const res = await fetch(`${API_ROOT}/api/v1/mail/send`, {
      method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'Utessa' }, body: form,
    })
    const text = await res.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = null }
    if (!res.ok) {
      throw new Error(data?.message || (res.status === 413 ? 'Attachments are too large (10 MB in total).' : 'The email was not sent.'))
    }
    return data
  },
  /** A picture placed inside an email (cid: link), as a temporary browser URL. Null when it can't be loaded. */
  inlineImage: async (id, cid) => {
    const res = await fetch(`${API_ROOT}/api/v1/mail/messages/${id}/inline?cid=${encodeURIComponent(cid)}`, {
      credentials: 'include', headers: { 'X-Requested-With': 'Utessa' },
    })
    if (!res.ok) return null
    return URL.createObjectURL(await res.blob())
  },
  /** Downloads an attachment and saves it in the browser. */
  download: async (id, key, name) => {
    const res = await fetch(`${API_ROOT}/api/v1/mail/messages/${id}/attachments/download?key=${encodeURIComponent(key)}`, {
      credentials: 'include', headers: { 'X-Requested-With': 'Utessa' },
    })
    if (!res.ok) {
      let message = 'The attachment could not be opened.'
      try { message = (await res.json()).message || message } catch { /* keep default */ }
      throw new Error(message)
    }
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = name || 'attachment'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  },
}

const API_ROOT = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

/** Opens Google's or Microsoft's sign-in to add mail access. The calendar callback pages report back. */
export function connectMail(provider) {
  const google = provider === 'GOOGLE'
  const type = google ? 'utessa-google' : 'utessa-microsoft'
  return connectPopup(type, type, () => api(`/api/v1/mail/connect-url?provider=${provider}`))
}

/** Opens Google's or Microsoft's account chooser to connect a shared team mailbox (email only). */
export function connectTeamMail(provider) {
  const type = provider === 'GOOGLE' ? 'utessa-google' : 'utessa-microsoft'
  return connectPopup(type, type, () => api(`/api/v1/mail/team/connect-url?provider=${provider}`))
}

/** Fired when Inbox counts may have changed (read, done, assigned), so the top bar badge refreshes. */
export const MAIL_CHANGED = 'utessa:mail-changed'

export const LINK_TYPES = {
  PATIENT: { label: 'Patient', tone: 'green', to: (id) => `/app/crm/patients/${id}` },
  PARTNER: { label: 'Referral partner', tone: 'blue', to: () => '/app/crm/referrals?tab=partners' },
  PROVIDER: { label: 'Provider', tone: 'ink', to: (id) => `/app/providers/${id}` },
  STAFF: { label: 'Staff', tone: 'gray', to: (id) => `/app/staff/${id}` },
  VENDOR: { label: 'Vendor', tone: 'amber', to: (id) => `/app/vendors/${id}` },
  CONTACT: { label: 'Directory contact', tone: 'gray', to: () => '/app/directory' },
}

export const PROVIDER_NAMES = { GOOGLE: 'Gmail', MICROSOFT: 'Outlook' }
