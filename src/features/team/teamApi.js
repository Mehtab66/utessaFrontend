import { API_ROOT } from '../../shared/auth/practiceAddress'
import { useEffect, useState } from 'react'
import { api } from '../../shared/api/client'

const API_BASE = API_ROOT

export const team = {
  overview: () => api('/api/v1/team'),
  records: () => api('/api/v1/team/records'),
  history: () => api('/api/v1/team/history'),
  invite: (body) => api('/api/v1/team/invites', { method: 'POST', body }),
  resend: (id) => api(`/api/v1/team/invites/${id}/resend`, { method: 'POST' }),
  cancel: (id) => api(`/api/v1/team/invites/${id}`, { method: 'DELETE' }),
  updateMember: (userId, body) => api(`/api/v1/team/members/${userId}`, { method: 'PUT', body }),
  removeMember: (userId) => api(`/api/v1/team/members/${userId}`, { method: 'DELETE' }),
  security: () => api('/api/v1/team/security'),
  saveSecurity: (body) => api('/api/v1/team/security', { method: 'PUT', body }),
  resetTwoStep: (userId) => api(`/api/v1/team/members/${userId}/two-step/reset`, { method: 'POST' }),
  roles: () => api('/api/v1/team/roles'),
  saveRole: (role, permissions) => api(`/api/v1/team/roles/${role}`, { method: 'PUT', body: { permissions } }),
  resetRole: (role) => api(`/api/v1/team/roles/${role}`, { method: 'DELETE' }),
  saveRoleLayout: (body) => api('/api/v1/team/roles/layout', { method: 'PUT', body }),
  resetRoleLayout: () => api('/api/v1/team/roles/layout', { method: 'DELETE' }),
}

export const invites = {
  preview: (token) => api(`/api/v1/invites/${encodeURIComponent(token)}`),
  accept: (token, body) => api(`/api/v1/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body }),
}

export const myProfile = {
  get: () => api('/api/v1/me/profile'),
  fileUrl: (id, download = false) => `${API_BASE}/api/v1/me/profile/files/${id}/content${download ? '?download=true' : ''}`,
  async upload(file, { category, docType, expiresOn, notes } = {}) {
    const form = new FormData()
    form.append('file', file)
    if (category) form.append('category', category)
    if (docType) form.append('docType', docType)
    if (expiresOn) form.append('expiresOn', expiresOn)
    if (notes) form.append('notes', notes)
    const res = await fetch(`${API_BASE}/api/v1/me/profile/files`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'Utessa' },
      body: form,
    })
    const text = await res.text()
    const data = text ? JSON.parse(text) : null
    if (!res.ok) throw new Error(data?.message || 'Could not upload the file.')
    return data
  },
}

/** Fired after the person changes their name, photo or bell settings, so the top bar refreshes. */
export const ACCOUNT_CHANGED = 'utessa:account-changed'
const accountChanged = (data) => { window.dispatchEvent(new Event(ACCOUNT_CHANGED)); return data }

/** My profile: the signed-in person's own login account. */
export const myAccount = {
  get: () => api('/api/v1/me/account'),
  update: (body) => api('/api/v1/me/account', { method: 'PUT', body }).then(accountChanged),
  changePassword: (currentPassword, newPassword) => api('/api/v1/me/account/password', { method: 'POST', body: { currentPassword, newPassword } }),
  security: () => api('/api/v1/me/account/security'),
  endSession: (id) => api(`/api/v1/me/account/sessions/${id}`, { method: 'DELETE' }),
  endOtherSessions: () => api('/api/v1/me/account/sessions/sign-out-others', { method: 'POST' }),
  twoStepSetup: () => api('/api/v1/me/account/two-step/setup', { method: 'POST' }),
  twoStepEnable: (code) => api('/api/v1/me/account/two-step/enable', { method: 'POST', body: { code } }),
  twoStepDisable: (password) => api('/api/v1/me/account/two-step/disable', { method: 'POST', body: { password } }),
  twoStepBackupCodes: (password) => api('/api/v1/me/account/two-step/backup-codes', { method: 'POST', body: { password } }),
  saveBell: (prefs) => api('/api/v1/me/account/bell', { method: 'PUT', body: prefs }).then(accountChanged),
  photoUrl: (version) => `${API_BASE}/api/v1/me/account/photo${version ? `?v=${encodeURIComponent(version)}` : ''}`,
  removePhoto: () => api('/api/v1/me/account/photo', { method: 'DELETE' }).then(accountChanged),
  async uploadPhoto(file) {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch(`${API_BASE}/api/v1/me/account/photo`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'Utessa' },
      body: form,
    })
    const text = await res.text()
    const data = text ? JSON.parse(text) : null
    if (!res.ok) throw new Error(data?.message || 'Could not upload the photo.')
    return accountChanged(data)
  },
}

/** The person's own account (photo, bell settings), kept fresh when they change it on My profile. */
export function useMyAccount(enabled = true) {
  const [account, setAccount] = useState(null)
  useEffect(() => {
    if (!enabled) { setAccount(null); return undefined }
    let alive = true
    const load = () => myAccount.get().then((a) => { if (alive) setAccount(a) }).catch(() => {})
    load()
    window.addEventListener(ACCOUNT_CHANGED, load)
    return () => { alive = false; window.removeEventListener(ACCOUNT_CHANGED, load) }
  }, [enabled])
  return account
}

export const myProfileSave = {
  personal: (body) => api('/api/v1/me/profile/personal', { method: 'PUT', body }),
  caqh: (body) => api('/api/v1/me/profile/caqh', { method: 'POST', body }),
}
