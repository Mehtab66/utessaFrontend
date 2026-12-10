import { api } from '../../shared/api/client'

const BASE = '/api/v1/marketing'
const PUBLIC = '/api/v1/public/mkt'
const qs = (params = {}) => {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => v != null && v !== '' && sp.set(k, v))
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const mkt = {
  overview: () => api(`${BASE}/overview`),
  settings: () => api(`${BASE}/settings`),
  saveSettings: (body) => api(`${BASE}/settings`, { method: 'PUT', body }),
  audit: (patientId) => api(`${BASE}/audit${qs({ patientId })}`),

  consent: (q) => api(`${BASE}/consent${qs({ q })}`),
  patientConsent: (id) => api(`${BASE}/consent/patients/${id}`),
  recordConsent: (id, body) => api(`${BASE}/consent/patients/${id}`, { method: 'POST', body }),
  optOuts: () => api(`${BASE}/opt-outs`),
  addOptOut: (body) => api(`${BASE}/opt-outs`, { method: 'POST', body }),
  removeOptOut: (id, reason) => api(`${BASE}/opt-outs/${id}/remove`, { method: 'POST', body: { reason } }),

  audiences: () => api(`${BASE}/audiences`),
  audienceOptions: () => api(`${BASE}/audiences/options`),
  previewAudience: (filters) => api(`${BASE}/audiences/preview`, { method: 'POST', body: filters }),
  saveAudience: (id, body) => (id ? api(`${BASE}/audiences/${id}`, { method: 'PUT', body }) : api(`${BASE}/audiences`, { method: 'POST', body })),
  deleteAudience: (id) => api(`${BASE}/audiences/${id}`, { method: 'DELETE' }),
  templates: () => api(`${BASE}/templates`),
  saveTemplate: (id, body) => (id ? api(`${BASE}/templates/${id}`, { method: 'PUT', body }) : api(`${BASE}/templates`, { method: 'POST', body })),
  deleteTemplate: (id) => api(`${BASE}/templates/${id}`, { method: 'DELETE' }),
  checkContent: (body) => api(`${BASE}/content-check`, { method: 'POST', body }),

  campaigns: () => api(`${BASE}/campaigns`),
  campaign: (id) => api(`${BASE}/campaigns/${id}`),
  saveCampaign: (id, body) => (id ? api(`${BASE}/campaigns/${id}`, { method: 'PUT', body }) : api(`${BASE}/campaigns`, { method: 'POST', body })),
  deleteCampaign: (id) => api(`${BASE}/campaigns/${id}`, { method: 'DELETE' }),
  checkCampaign: (id) => api(`${BASE}/campaigns/${id}/check`, { method: 'POST' }),
  sendCampaign: (id, scheduledAt) => api(`${BASE}/campaigns/${id}/send`, { method: 'POST', body: { scheduledAt: scheduledAt || null } }),
  cancelCampaign: (id) => api(`${BASE}/campaigns/${id}/cancel`, { method: 'POST' }),

  reviews: () => api(`${BASE}/reviews`),
  requestReviews: (patientIds, channel) => api(`${BASE}/reviews/request`, { method: 'POST', body: { patientIds, channel } }),
  followUp: (id, status, note) => api(`${BASE}/reviews/${id}/follow-up`, { method: 'POST', body: { status, note } }),
  replyCheck: (text) => api(`${BASE}/reviews/reply-check`, { method: 'POST', body: { text } }),

  npiSearch: (params) => api(`${BASE}/npi/search${qs(params)}`),
  providerLeads: () => api(`${BASE}/provider-leads`),
  providerLead: (id) => api(`${BASE}/provider-leads/${id}`),
  members: () => api(`${BASE}/provider-leads/members`),
  saveProviderLead: (id, body) => (id ? api(`${BASE}/provider-leads/${id}`, { method: 'PUT', body }) : api(`${BASE}/provider-leads`, { method: 'POST', body })),
  deleteProviderLead: (id) => api(`${BASE}/provider-leads/${id}`, { method: 'DELETE' }),
  touch: (id, kind, note) => api(`${BASE}/provider-leads/${id}/touches`, { method: 'POST', body: { kind, note } }),
  convertProvider: (id) => api(`${BASE}/provider-leads/${id}/convert`, { method: 'POST' }),

  automations: () => api(`${BASE}/automations`),
  saveAutomation: (id, body) => (id ? api(`${BASE}/automations/${id}`, { method: 'PUT', body }) : api(`${BASE}/automations`, { method: 'POST', body })),
  deleteAutomation: (id) => api(`${BASE}/automations/${id}`, { method: 'DELETE' }),
  previewAutomation: (id) => api(`${BASE}/automations/${id}/preview`),
  automationRuns: (id) => api(`${BASE}/automations/${id}/runs`),
  runAutomation: (id) => api(`${BASE}/automations/${id}/run`, { method: 'POST' }),

  socialPosts: () => api(`${BASE}/social-posts`),
  saveSocialPost: (id, body) => (id ? api(`${BASE}/social-posts/${id}`, { method: 'PUT', body }) : api(`${BASE}/social-posts`, { method: 'POST', body })),
  deleteSocialPost: (id) => api(`${BASE}/social-posts/${id}`, { method: 'DELETE' }),
}

/** Pages patients open from a link, without signing in. */
export const mktPublic = {
  prefs: (token) => api(`${PUBLIC}/prefs/${encodeURIComponent(token)}`),
  choose: (token, choice) => api(`${PUBLIC}/prefs/${encodeURIComponent(token)}`, { method: 'POST', body: { choice } }),
  review: (token) => api(`${PUBLIC}/review/${encodeURIComponent(token)}`),
  rate: (token, rating, feedback) => api(`${PUBLIC}/review/${encodeURIComponent(token)}`, { method: 'POST', body: { rating, feedback } }),
  clicked: (token) => api(`${PUBLIC}/review/${encodeURIComponent(token)}/clicked`, { method: 'POST' }),
}
