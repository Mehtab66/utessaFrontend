import { api } from '../../shared/api/client'

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

export const team = {
  overview: () => api('/api/v1/team'),
  records: () => api('/api/v1/team/records'),
  history: () => api('/api/v1/team/history'),
  invite: (body) => api('/api/v1/team/invites', { method: 'POST', body }),
  resend: (id) => api(`/api/v1/team/invites/${id}/resend`, { method: 'POST' }),
  cancel: (id) => api(`/api/v1/team/invites/${id}`, { method: 'DELETE' }),
  updateMember: (userId, body) => api(`/api/v1/team/members/${userId}`, { method: 'PUT', body }),
  removeMember: (userId) => api(`/api/v1/team/members/${userId}`, { method: 'DELETE' }),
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
