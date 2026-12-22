import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ACCESS_CHANGED, api } from '../api/client'
import { commitPracticeScope } from './practiceSession'
import { accessServices, setSessionPermissions } from '../security/roles'
import { forgetIdleSignOut, idleTooLong, markActive, rememberIdleSignOut } from './idle'

const AuthContext = createContext(null)

/* How often an open app re-reads the signed-in person's access, so a role change made by the
   owner reaches people who already have the app open (the server applies it at once). */
const ACCESS_POLL_MS = 60_000

/** The /auth/me answer plus accessServices: modules turned on AND allowed by the plan. */
function withAccess(me) {
  return me ? { ...me, accessServices: accessServices(me) } : me
}

/** The parts of the session that decide what the person may see. */
function accessKey(me) {
  if (!me) return ''
  return JSON.stringify([
    me.userId, me.organizationId, me.role, me.roleKey, me.roleName,
    [...(me.permissions || [])].sort(), [...(me.enabledServices || [])].sort(), [...(me.entitledModules || [])].sort(),
    me.onboardingDone, me.emailVerified, me.tracksOwnTime, me.referralsOnly, [...(me.lockedPages || [])].sort(),
  ])
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const userRef = useRef(null)
  userRef.current = user

  const apply = useCallback((me) => {
    const next = withAccess(me)
    commitPracticeScope(next)
    setSessionPermissions(next?.role, next?.permissions, next?.tracksOwnTime, next?.referralsOnly, next?.lockedPages)
    setUser(next)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const me = await api('/api/v1/auth/me')
      // Opened again after a long pause: ask for the password, like a page that stayed open
      if (idleTooLong()) {
        await api('/api/v1/auth/logout', { method: 'POST' })
        rememberIdleSignOut()
        throw new Error('Signed out after no activity')
      }
      apply(me)
      return me
    } catch {
      commitPracticeScope(null)
      setUser(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [apply])

  /* Quiet re-check: updates the session only when access really changed, keeps it on a network
     blip, and signs out only when the server says the session is no longer valid. */
  const inFlight = useRef(null)
  const recheck = useCallback(() => {
    if (!userRef.current || inFlight.current) return inFlight.current
    inFlight.current = api('/api/v1/auth/me')
      .then((me) => {
        if (accessKey(me) !== accessKey(userRef.current)) apply(me)
      })
      .catch((err) => {
        if (err?.status === 401 || err?.status === 403) {
          commitPracticeScope(null)
          setSessionPermissions(null)
          setUser(null)
        }
      })
      .finally(() => { inFlight.current = null })
    return inFlight.current
  }, [apply])

  useEffect(() => {
    // Clear legacy localStorage tokens — session is cookie-based now.
    try {
      localStorage.removeItem('utessa_token')
    } catch {
      /* ignore */
    }
    refresh()
  }, [refresh])

  const signedIn = !!user && !user.superAdmin
  useEffect(() => {
    if (!signedIn) return undefined
    let timer = null
    const onAccessChanged = () => {
      clearTimeout(timer)
      timer = setTimeout(recheck, 300)
    }
    const onVisible = () => { if (document.visibilityState === 'visible') recheck() }
    window.addEventListener(ACCESS_CHANGED, onAccessChanged)
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', onVisible)
    const poll = setInterval(() => { if (document.visibilityState === 'visible') recheck() }, ACCESS_POLL_MS)
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
      window.removeEventListener(ACCESS_CHANGED, onAccessChanged)
      window.removeEventListener('focus', recheck)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [signedIn, recheck])

  const setSessionUser = useCallback((me) => {
    markActive()
    forgetIdleSignOut()
    apply(me)
  }, [apply])

  const logout = useCallback(async () => {
    try {
      await api('/api/v1/auth/logout', { method: 'POST' })
    } catch {
      /* still clear local session */
    }
    commitPracticeScope(null)
    setSessionPermissions(null)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      refresh,
      recheck,
      setSessionUser,
      // backwards-compatible alias used by older pages
      loginWithToken: (_token, me) => setSessionUser(me),
      logout,
      isAuthenticated: !!user,
    }),
    [user, loading, refresh, recheck, setSessionUser, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
