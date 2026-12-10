import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { Wordmark } from '../../shared/ui/Logo'
import { AUTH_STYLES } from './LoginPage'

function AuthLayout({ children }) {
  return (
    <div className="auth-shell">
      <main className="auth-form-panel">
        <div className="auth-topbar">
          <Wordmark />
          <span>
            Remembered it? <Link to="/login">Sign in</Link>
          </span>
        </div>
        {children}
      </main>
      <aside className="auth-visual" aria-label="Utessa platform preview">
        <div className="auth-visual-overlay" />
        <img src="/login.webp" alt="" className="auth-visual-image" />
      </aside>
      <style>{AUTH_STYLES}</style>
      <style>{EXTRA}</style>
    </div>
  )
}

const EXTRA = `
  .auth-ok { margin-top: 18px; padding: 12px 14px; border-radius: 5px; background: #F0F9F8; border: 1px solid #BFE3E1; color: #0A5F65; font-size: 14px; line-height: 1.5; }
  .auth-help { margin-top: 6px; font-size: 12.5px; color: #6B7194; }
`

/** Step 1: ask for a reset link by email. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError('Enter the email you sign in with.')
    setSubmitting(true)
    try {
      await api('/api/v1/auth/forgot-password', { method: 'POST', body: { email: email.trim() } })
      setSent(true)
    } catch (err) {
      setError(err.message || 'Could not send the email. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <form className="auth-form-wrap" onSubmit={onSubmit} noValidate>
        <h1>Forgot your password?</h1>
        <p className="auth-subtitle">Enter the email you sign in with and we will send you a link to choose a new password.</p>
        {sent ? (
          <>
            <div className="auth-ok" role="status">
              If <b>{email.trim()}</b> has a Utessa account, a reset link is on its way. It works once and expires in 30 minutes.
              Check your spam folder if you don&apos;t see it.
            </div>
            <button type="button" className="auth-primary-btn" onClick={() => setSent(false)}>Send another link</button>
          </>
        ) : (
          <>
            <div className="auth-field">
              <label htmlFor="email">Email address</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
                <input
                  id="email"
                  type="email"
                  value={email}
                  autoFocus
                  autoComplete="email"
                  placeholder="your@email.com"
                  onChange={(e) => { setEmail(e.target.value); if (error) setError('') }}
                />
              </div>
            </div>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button type="submit" disabled={submitting} className="auth-primary-btn">
              {submitting ? 'Sending…' : 'Send reset link'}
            </button>
          </>
        )}
      </form>
    </AuthLayout>
  )
}

/** Step 2: the emailed link opens this page to choose a new password. */
export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [check, setCheck] = useState({ loading: true, email: '', error: '' })
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!token) { setCheck({ loading: false, email: '', error: 'This reset link is not complete. Ask for a new one.' }); return }
    api('/api/v1/auth/reset-password/check', { method: 'POST', body: { token } })
      .then((d) => setCheck({ loading: false, email: d.email, error: '' }))
      .catch((e) => setCheck({ loading: false, email: '', error: e.message || 'This reset link has expired or was already used.' }))
  }, [token])

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    if (password.length < 8) return setError('Use a password of at least 8 characters.')
    if (password.length > 64) return setError('Use a password of 64 characters or fewer.')
    if (password !== confirm) return setError('The two passwords don\'t match.')
    setSubmitting(true)
    try {
      await api('/api/v1/auth/reset-password', { method: 'POST', body: { token, password } })
      navigate('/login', { replace: true, state: { notice: 'Your password was changed. Sign in with your new password.' } })
    } catch (err) {
      setError(err.message || 'Could not change the password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <form className="auth-form-wrap" onSubmit={onSubmit} noValidate>
        <h1>Choose a new password</h1>
        {check.loading && <p className="auth-subtitle">Checking your link…</p>}
        {!check.loading && check.error && (
          <>
            <div className="auth-error" role="alert">{check.error}</div>
            <Link to="/forgot-password" className="auth-primary-btn" style={{ display: 'inline-flex', justifyContent: 'center', textDecoration: 'none' }}>
              Ask for a new link
            </Link>
          </>
        )}
        {!check.loading && !check.error && (
          <>
            <p className="auth-subtitle">For {check.email}. This signs you out on every other device.</p>
            <div className="space-y-4">
              <div className="auth-field">
                <label htmlFor="password">New password</label>
                <div className="auth-icon-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  <input
                    id="password"
                    type={show ? 'text' : 'password'}
                    value={password}
                    autoFocus
                    autoComplete="new-password"
                    className="auth-with-toggle"
                    placeholder="At least 8 characters"
                    onChange={(e) => { setPassword(e.target.value); if (error) setError('') }}
                  />
                  <button type="button" className="auth-show-toggle" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'}>
                    {show ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
              <div className="auth-field">
                <label htmlFor="confirm">Type it again</label>
                <div className="auth-icon-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  </svg>
                  <input
                    id="confirm"
                    type={show ? 'text' : 'password'}
                    value={confirm}
                    autoComplete="new-password"
                    placeholder="Same password"
                    onChange={(e) => { setConfirm(e.target.value); if (error) setError('') }}
                  />
                </div>
              </div>
            </div>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button type="submit" disabled={submitting} className="auth-primary-btn">
              {submitting ? 'Saving…' : 'Save new password'}
            </button>
          </>
        )}
      </form>
    </AuthLayout>
  )
}
