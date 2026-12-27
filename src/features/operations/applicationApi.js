import { api } from '../../shared/api/client'

/* The application file of one provider: their own ("me") or one the office opened. */
export function applicationApi(staffId) {
  const base = staffId ? `/api/v1/operations/application/${staffId}` : '/api/v1/me/application'
  const send = (method, path, body) => api(`${base}${path}`, { method, body })
  return {
    get: () => api(base),
    basics: (body) => send('PUT', '/basics', body),
    details: (body) => send('PUT', '/details', body),
    locations: (body) => send('PUT', '/locations', body),
    saveEntry: (id, kind, vals) => send(id ? 'PUT' : 'POST', `/entries${id ? `/${id}` : ''}`, { kind, vals }),
    removeEntry: (id) => send('DELETE', `/entries/${id}`),
    saveRecord: (id, tabId, vals) => send(id ? 'PUT' : 'POST', `/records${id ? `/${id}` : ''}`, { tabId, vals }),
    removeRecord: (id) => send('DELETE', `/records/${id}`),
    remind: () => send('POST', '/remind'),
    openDisclosures: () => send('POST', '/disclosures/open'),
    disclosures: () => api(`${base}/disclosures`),
    saveDisclosures: (body) => send('PUT', '/disclosures', body),
    confirmDisclosures: (body) => send('POST', '/disclosures/confirm', body),
  }
}
