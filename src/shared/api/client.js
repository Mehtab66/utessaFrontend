import { API_ROOT } from '../auth/practiceAddress'
/** Fired when the server says the role or plan no longer allows something, so the app re-reads access. */
export const ACCESS_CHANGED = 'utessa:access-changed'

const API_BASE = API_ROOT

/** Turn a dropped connection into a message a person can act on. */
export function reachError(err) {
  const msg = String(err?.message || err || '')
  if (err?.name === 'TypeError' || /failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
    return new Error('Could not reach the server. Check your connection and try again.')
  }
  return err instanceof Error ? err : new Error(msg || 'Something went wrong')
}

export async function api(path, { method = 'GET', body, headers: extra } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'Utessa',
    ...(extra || {}),
  }

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    throw reachError(err)
  }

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
