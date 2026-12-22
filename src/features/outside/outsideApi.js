import { api } from '../../shared/api/client'

/*
 * Pages for offices without Utessa. The link's secret and the session stay in this browser tab only and travel in
 * the body or a header, never in a web address.
 */
const BASE = '/api/v1/public/referrals'
const API_ROOT = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

function keep(key) {
  return {
    get: () => { try { return sessionStorage.getItem(key) || '' } catch { return '' } },
    set: (v) => { try { if (v) sessionStorage.setItem(key, v); else sessionStorage.removeItem(key) } catch { /* private mode: it lasts until the page is closed */ } },
  }
}
export const savedToken = keep('utessa.outside.token')
export const savedSession = keep('utessa.outside.session')
export function forgetLink() {
  savedSession.set('')
  savedToken.set('')
}
/** The page inside Utessa for a referral that came by secure link. The id is not a secret: only its owner can open it. */
export const inAppPath = (linkId) => `/app/crm/referrals/shared/${linkId}`

const withSession = (session) => ({ headers: { 'X-Referral-Session': session } })

async function failed(res, fallback) {
  const error = new Error((await res.json().catch(() => null))?.message || fallback)
  error.status = res.status
  return error
}
async function upload(path, form, headers) {
  const res = await fetch(`${API_ROOT}${path}`, { method: 'POST', headers: { 'X-Requested-With': 'Utessa', ...headers }, body: form })
  if (!res.ok) throw await failed(res, 'The file could not be sent.')
  return res.json()
}
async function blobUrl(path, session) {
  const res = await fetch(`${API_ROOT}${path}`, withSession(session))
  if (!res.ok) throw await failed(res, 'The file could not be opened.')
  return URL.createObjectURL(await res.blob())
}

export const outside = {
  link: (token) => api(`${BASE}/link`, { method: 'POST', body: { token } }),
  sendCode: (token) => api(`${BASE}/link/code`, { method: 'POST', body: { token } }),
  open: (token, code, name) => api(`${BASE}/link/open`, { method: 'POST', body: { token, code, name } }),
  reference: (reference, email) => api(`${BASE}/reference`, { method: 'POST', body: { reference, email } }),

  view: (s) => api(`${BASE}/shared`, withSession(s)),
  answer: (s, body) => api(`${BASE}/shared/answer`, { method: 'POST', body: { ...body, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, ...withSession(s) }),
  message: (s, text) => api(`${BASE}/shared/messages`, { method: 'POST', body: { text }, ...withSession(s) }),
  addFile: (s, file) => {
    const form = new FormData()
    form.append('file', file)
    return upload(`${BASE}/shared/files`, form, { 'X-Referral-Session': s })
  },
  createAccount: (s, body) => api(`${BASE}/shared/account`, { method: 'POST', body, ...withSession(s) }),
  fileUrl: (s, id) => blobUrl(`${BASE}/shared/files/${id}`, s),
  downloadUrl: (s) => blobUrl(`${BASE}/shared/download`, s),

  form: (slug) => api(`${BASE}/forms/${encodeURIComponent(slug)}`),
  formCode: (slug, email) => api(`${BASE}/forms/${encodeURIComponent(slug)}/code`, { method: 'POST', body: { email } }),
  formCheck: (slug, email, code) => api(`${BASE}/forms/${encodeURIComponent(slug)}/check`, { method: 'POST', body: { email, code } }),
  sendForm: (slug, ticket, values, files) => {
    const form = new FormData()
    form.append('form', new Blob([JSON.stringify(values)], { type: 'application/json' }))
    files.forEach((f) => form.append('files', f))
    return upload(`${BASE}/forms/${encodeURIComponent(slug)}`, form, { 'X-Form-Ticket': ticket })
  },
}
