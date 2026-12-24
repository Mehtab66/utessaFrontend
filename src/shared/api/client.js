import { API_ROOT } from '../auth/practiceAddress'
/** Fired when the server says the role or plan no longer allows something, so the app re-reads access. */
export const ACCESS_CHANGED = 'utessa:access-changed'

const API_BASE = API_ROOT

export async function api(path, { method = 'GET', body, headers: extra } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'Utessa',
    ...(extra || {}),
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body ? JSON.stringify(body) : undefined,
  })

  if (res.status === 204) return null

  const text = await res.text()
  const data = text ? JSON.parse(text) : null

  if (!res.ok) {
    if ((res.status === 403 || res.status === 402) && typeof window !== 'undefined' && !path.startsWith('/api/v1/auth/')) {
      window.dispatchEvent(new CustomEvent(ACCESS_CHANGED))
    }
    const message = data?.message || 'Something went wrong'
    const error = new Error(message)
    error.status = res.status
    error.data = data
    throw error
  }

  return data
}
