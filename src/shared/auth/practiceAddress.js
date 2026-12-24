/*
 * Practice web addresses: smith-clinic.<domain> for a practice, app.<domain> for sign-in and platform staff.
 * VITE_PRACTICE_DOMAIN turns this on (empty = off). For a local domain, http://localhost:5173 moves to app.<domain>.
 * The address is a label; the server decides access from the account.
 */
const DOMAIN = (import.meta.env.VITE_PRACTICE_DOMAIN || '').trim().toLowerCase()
const MAIN = 'app'

const host = typeof window === 'undefined' ? '' : window.location.hostname.toLowerCase()

/** The app is open on app.<domain> or on a practice's address. */
export const usesPracticeAddress = !!DOMAIN && host.endsWith(`.${DOMAIN}`)

/** The new address for a page opened on plain localhost, or null. Only for a local practice domain. */
export const movedFromLocalhost = DOMAIN.endsWith('.localhost') && (host === 'localhost' || host === '127.0.0.1')
  ? window.location.href.replace(/^(https?:\/\/)[^/:]+/i, `$1${MAIN}.${DOMAIN}`)
  : null

/** Where the server is. On the practice domain it must share that domain, so one sign-in works on every address. */
export const API_ROOT = (
  (usesPracticeAddress && import.meta.env.VITE_PRACTICE_API_URL) || import.meta.env.VITE_API_URL || ''
).replace(/\/+$/, '')

/**
 * Where a provider's "connected" page may answer from: the server, or the fixed return address inside the sign-in link
 * the server made. That address can differ from the one this window uses for the server.
 */
export function returnOrigins(authorizeUrl) {
  const origins = new Set()
  for (const read of [() => API_ROOT || window.location.origin, () => new URL(authorizeUrl).searchParams.get('redirect_uri')]) {
    try { origins.add(new URL(read()).origin) } catch { /* not a full address */ }
  }
  return origins
}

const hostFor = (user) => `${user?.organizationSlug || MAIN}.${DOMAIN}`
const isSignedInPage = (path) => /^\/(app|welcome|platform)(\/|$)/.test(path)
/** A sign-in or sign-up page on a practice's address: these live on app.<domain>, so the visitor always moves on. */
export const isPracticeEntry = (path) =>
  usesPracticeAddress && host !== `${MAIN}.${DOMAIN}` && (path === '/' || path === '/login' || path === '/signup')

/**
 * The full address this page should move to, or null when it is already in the right place.
 * Public pages (invites, referral links, password reset) open on any address.
 */
export function rightAddress(user, location) {
  if (!usesPracticeAddress) return null
  const { pathname, search = '', hash = '', state } = location
  const origin = (h) => `${window.location.protocol}//${h}${window.location.port ? `:${window.location.port}` : ''}`

  if (user) {
    const target = hostFor(user)
    // The main sign-in page moves on by itself once signing in is finished
    if (isPracticeEntry(pathname)) return `${origin(target)}/app`
    return target !== host && isSignedInPage(pathname) ? `${origin(target)}${pathname}${search}${hash}` : null
  }

  if (!isPracticeEntry(pathname)) return null
  const next = typeof state?.next === 'string' ? `?next=${encodeURIComponent(state.next)}` : search
  return `${origin(`${MAIN}.${DOMAIN}`)}/login${next}`
}

/*
 * Small values every address must share, like "last active". Browser storage is separate for each address, so on the
 * practice domain they are kept in a cookie for the whole domain. Never put anything private here.
 */
export const sharedStore = {
  get(key) {
    if (!usesPracticeAddress) return null
    const hit = document.cookie.split('; ').find((c) => c.startsWith(`${key}=`))
    return hit ? hit.slice(key.length + 1) : null
  },
  set(key, value) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${key}=${value}; Domain=${DOMAIN}; Path=/; Max-Age=${value === '' ? 0 : 86400 * 30}; SameSite=Lax${secure}`
  },
}
