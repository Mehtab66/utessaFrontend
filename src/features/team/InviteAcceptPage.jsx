import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { roleLabel } from '../../shared/security/roles'
import { Wordmark } from '../../shared/ui/Logo'
import { AUTH_STYLES } from '../auth/LoginPage'
import { invites } from './teamApi'
import { composeFullName, normalizePersonName, personNameError, splitFullName } from '../../shared/validation/personName'

/** Public page behind the emailed invite link: set a name and password, then land in the app. */
export default function InviteAcceptPage() {
  const { token } = useParams()
  const navigate = useNavigate()
  const { setSessionUser } = useAuth()
  const [invite, setInvite] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [firstError, setFirstError] = useState('')
  const [lastError, setLastError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let alive = true
    invites.preview(token)
      .then((inv) => {
        if (!alive) return
        setInvite(inv)
        const parts = splitFullName(inv.fullName || '')
        setFirstName(parts.firstName)
        setLastName(parts.lastName)
      })
      .catch((e) => alive && setLoadError(e.message))
    return () => { alive = false }
  }, [token])

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    const nextFirst = normalizePersonName(firstName)
    const nextLast = normalizePersonName(lastName)
    setFirstName(nextFirst)
    setLastName(nextLast)
    const firstMessage = personNameError(nextFirst, { required: true, label: 'First name' })
    const lastMessage = personNameError(nextLast, { required: true, label: 'Last name' })
    setFirstError(firstMessage)
    setLastError(lastMessage)
    if (firstMessage || lastMessage) return
    if (password.length < 8) return setError('Use a password of at least 8 characters.')
    setSubmitting(true)
    try {
      const res = await invites.accept(token, { fullName: composeFullName(nextFirst, nextLast), firstName: nextFirst, lastName: nextLast, password })
      setSessionUser(res.user)
      navigate('/app', { replace: true, state: { bootDashboard: true } })
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <main className="auth-form-panel">
        <div className="auth-topbar">
          <Wordmark />
          <span>
            Already have access? <Link to="/login">Sign in</Link>
          </span>
        </div>

        {!invite && !loadError && <div className="auth-form-wrap"><p className="auth-subtitle">Checking your invite…</p></div>}

        {loadError && (
          <div className="auth-form-wrap">
            <h1>Invite not available</h1>
            <p className="auth-subtitle">{loadError}</p>
            <Link to="/login" className="auth-primary-btn inline-flex items-center justify-center no-underline">Go to sign in</Link>
          </div>
        )}

        {invite && (
          <form className="auth-form-wrap" onSubmit={onSubmit} noValidate>
            <h1>Join {invite.practiceName}</h1>
            <p className="auth-subtitle">
              {invite.invitedByName ? `${invite.invitedByName} invited you` : 'You were invited'} as {invite.roleName || roleLabel(invite.role)}.
              {invite.existingAccount ? ' Set a new password to finish joining.' : ''}
            </p>

            <div className="space-y-4">
              <div className="auth-field">
                <label htmlFor="invite-email">Email address</label>
                <div className="auth-icon-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                  </svg>
                  <input id="invite-email" type="email" value={invite.email} readOnly disabled />
                </div>
              </div>
              <div className="auth-field">
                <label htmlFor="invite-first-name">First name</label>
                <div className="auth-icon-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  <input
                    id="invite-first-name"
                    value={firstName}
                    onChange={(e) => { setFirstName(e.target.value); setFirstError(''); if (error) setError('') }}
                    onBlur={() => { const next = normalizePersonName(firstName); setFirstName(next); setFirstError(personNameError(next, { required: true, label: 'First name' })) }}
                    autoComplete="given-name"
                    autoFocus
                    placeholder="Your first name"
                  />
                </div>
                {firstError && <p className="auth-field-status" role="alert">{firstError}</p>}
              </div>
              <div className="auth-field">
                <label htmlFor="invite-last-name">Last name</label>
                <div className="auth-icon-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  <input
                    id="invite-last-name"
                    value={lastName}
                    onChange={(e) => { setLastName(e.target.value); setLastError(''); if (error) setError('') }}
                    onBlur={() => { const next = normalizePersonName(lastName); setLastName(next); setLastError(personNameError(next, { required: true, label: 'Last name' })) }}
                    autoComplete="family-name"
                    placeholder="Your last name"
                  />
                </div>
                {lastError && <p className="auth-field-status" role="alert">{lastError}</p>}
              </div>
              <div className="auth-field">
                <label htmlFor="invite-password">Create password</label>
                <div className="auth-icon-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  <input
                    id="invite-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); if (error) setError('') }}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="auth-with-toggle"
                  />
                  <button type="button" className="auth-show-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
            </div>

            {error && <div className="auth-error" role="alert">{error}</div>}

            <button type="submit" disabled={submitting} className="auth-primary-btn">
              {submitting ? 'Joining…' : 'Join practice'}
            </button>
          </form>
        )}
      </main>

      <aside className="auth-visual" aria-label="Utessa platform preview">
        <div className="auth-visual-overlay" />
        <img src="/login.webp" alt="" className="auth-visual-image" />
      </aside>
      <style>{AUTH_STYLES}</style>
    </div>
  )
}
