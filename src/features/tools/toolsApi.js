import { API_ROOT } from '../../shared/auth/practiceAddress'
import { api } from '../../shared/api/client'

const API_BASE = API_ROOT
const BASE = '/api/v1/tools'
const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

export const tools = {
  aiStatus: () => api(`${BASE}/ai-status`),
  confirmBaa: (confirmed) => api(`${BASE}/ai-baa`, { method: 'PUT', body: { confirmed } }),

  directory: () => api(`${BASE}/directory`),
  contact: (id) => api(`${BASE}/directory/contacts/${id}`),
  addContact: (body) => api(`${BASE}/directory/contacts`, { method: 'POST', body }),
  updateContact: (id, body) => api(`${BASE}/directory/contacts/${id}`, { method: 'PUT', body }),
  deleteContact: (id) => api(`${BASE}/directory/contacts/${id}`, { method: 'DELETE' }),

  draft: (body) => api(`${BASE}/writer/draft?tz=${encodeURIComponent(tz())}`, { method: 'POST', body }),
  revise: (body) => api(`${BASE}/writer/revise`, { method: 'POST', body }),
  drafts: () => api(`${BASE}/writer/drafts`),
  deleteDraft: (id) => api(`${BASE}/writer/drafts/${id}`, { method: 'DELETE' }),

  incidents: () => api(`${BASE}/incidents`),
  incidentAlerts: () => api(`${BASE}/incidents/alerts`),
  incident: (id) => api(`${BASE}/incidents/${id}`),
  report: (body) => api(`${BASE}/incidents`, { method: 'POST', body }),
  review: (id, body) => api(`${BASE}/incidents/${id}`, { method: 'PUT', body }),
  incidentNote: (id, body) => api(`${BASE}/incidents/${id}/notes`, { method: 'POST', body: { body } }),

  /** Sends a file to the AI reader. Nothing is stored. */
  async read(file, question) {
    const form = new FormData()
    form.append('file', file)
    if (question) form.append('question', question)
    const res = await fetch(`${API_BASE}${BASE}/reader`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'Utessa' },
      body: form,
    })
    const text = await res.text()
    const data = text ? JSON.parse(text) : null
    if (!res.ok) {
      const err = new Error(data?.message || 'Something went wrong')
      err.status = res.status
      throw err
    }
    return data
  },
}
