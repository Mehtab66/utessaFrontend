import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useAuth } from '../../shared/auth/AuthContext'
import { IDLE_NOTICE, wasIdleSignOut } from '../../shared/auth/idle'
import { Wordmark } from '../../shared/ui/Logo'
import { emailError } from '../../shared/validation/contact'

const PASSWORD_MIN = 8
const PASSWORD_MAX = 64

function withoutSpaces(value) {
  return value.replace(/\s/g, '')
}

function blockSpaceKey(e) {
  if (e.key === ' ' || e.code === 'Space' || e.key === 'Spacebar') e.preventDefault()
}

function blockSpaceInput(e) {
  if (typeof e.data === 'string' && /\s/.test(e.data)) e.preventDefault()
}

function readWithoutSpaces(e, max) {
  const next = withoutSpaces(e.target.value)
  const clipped = max ? next.slice(0, max) : next
  if (e.target.value !== clipped) e.target.value = clipped
  return clipped
}

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const query = new URLSearchParams(location.search)
  const notice = location.state?.notice
    || (query.get('changed') === '1' ? 'Your password was changed. Sign in with your new password.' : '')
    || (wasIdleSignOut() ? IDLE_NOTICE : '')
  const { setSessionUser } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Two-step sign-in: the ticket from a right password, and the code typed next
  const [ticket, setTicket] = useState(null)
  const [code, setCode] = useState('')
  const [useBackup, setUseBackup] = useState(false)

  function finish(user) {
    setSessionUser(user)
    if (user.superAdmin) {
      navigate('/platform', { state: { bootDashboard: true } })
      return
    }
    const next = location.state?.next || query.get('next')
    if (user.onboardingDone && next?.startsWith('/app/')) {
      navigate(next, { replace: true })
      return
    }
    navigate(user.onboardingDone ? '/app' : '/welcome', {
      state: user.onboardingDone ? { bootDashboard: true } : undefined,
    })
  }

  async function onCode(e) {
    e.preventDefault()
    setError('')
    if (!code.trim()) return setError(useBackup ? 'Enter one of your backup codes.' : 'Enter the 6-digit code from your app.')
    setSubmitting(true)
    try {
      const res = await api('/api/v1/auth/login/two-step', { method: 'POST', body: { ticket, code, rememberMe } })
      finish(res.user)
    } catch (err) {
      setError(err.message)
      setCode('')
      // A timed-out or used-up ticket: start again from the password
      if (err.status === 401) { setTicket(null); setPassword('') }
    } finally {
      setSubmitting(false)
    }
  }

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    if (!email.trim()) return setError('Enter your work email.')
    if (emailError(email)) return setError('Enter a valid email address.')
    if (!password) return setError('Enter your password.')
    if (password.length < PASSWORD_MIN) return setError('Password must be at least 8 characters.')

    setSubmitting(true)
    try {
      const res = await api('/api/v1/auth/login', { method: 'POST', body: { email, password, rememberMe } })
      if (res.twoStepRequired) {
        setTicket(res.ticket)
        setCode('')
        setUseBackup(false)
        return
      }
      finish(res.user)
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
            Don't have an account?{' '}
            <Link to="/signup">Sign up</Link>
          </span>
        </div>

        {ticket ? (
          <form className="auth-form-wrap" onSubmit={onCode} noValidate>
            <h1>Two-step sign-in</h1>
            <p className="auth-subtitle">
              {useBackup
                ? 'Enter one of the backup codes you saved when you turned on two-step sign-in. Each code works once.'
                : 'Open your authenticator app and enter the 6-digit code for Utessa.'}
            </p>
            <div className="auth-field">
              <label htmlFor="code">{useBackup ? 'Backup code' : 'Code'}</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
                <input
                  id="code"
                  key={useBackup ? 'backup' : 'app'}
                  value={code}
                  onChange={(e) => {
                    setCode(useBackup ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6))
                    if (error) setError('')
                  }}
                  inputMode={useBackup ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  autoFocus
                  placeholder={useBackup ? 'xxxxx-xxxxx' : '123456'}
                />
              </div>
            </div>
            <div className="auth-row-between">
              <button type="button" className="auth-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => { setUseBackup((v) => !v); setCode(''); setError('') }}>
                {useBackup ? 'Use the code from my app' : 'Use a backup code'}
              </button>
              <button type="button" className="auth-link muted-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => { setTicket(null); setPassword(''); setError('') }}>
                Back to sign in
              </button>
            </div>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button type="submit" disabled={submitting} className="auth-primary-btn">
              {submitting ? 'Checking…' : 'Verify and sign in'}
            </button>
            <p style={{ marginTop: 16, fontSize: 13, color: '#424A73' }}>Lost your phone and your backup codes? Ask your practice owner or admin to turn off two-step sign-in for you.</p>
          </form>
        ) : (
        <form className="auth-form-wrap" onSubmit={onSubmit} noValidate>
          <h1>Sign in</h1>
          <p className="auth-subtitle">Welcome back! Please enter your email and password to continue.</p>
          {notice && (
            <div role="status" style={{ margin: '0 0 16px', padding: '12px 14px', borderRadius: 5, background: 'var(--color-brand-50)', border: '1px solid var(--color-brand-100)', color: 'var(--color-brand-800)', fontSize: 14 }}>
              {notice}
            </div>
          )}

          <div className="space-y-4">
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
                  onKeyDown={blockSpaceKey}
                  onBeforeInput={blockSpaceInput}
                  onChange={(e) => {
                    setEmail(readWithoutSpaces(e))
                    if (error) setError('')
                  }}
                  onPaste={(e) => {
                    e.preventDefault()
                    const pasted = withoutSpaces(e.clipboardData.getData('text'))
                    const input = e.target
                    const start = input.selectionStart ?? email.length
                    const end = input.selectionEnd ?? email.length
                    setEmail(email.slice(0, start) + pasted + email.slice(end))
                    if (error) setError('')
                  }}
                  autoComplete="email"
                  autoFocus
                  placeholder="Enter your email"
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </svg>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onKeyDown={blockSpaceKey}
                  onBeforeInput={blockSpaceInput}
                  onChange={(e) => {
                    setPassword(readWithoutSpaces(e, PASSWORD_MAX))
                    if (error) setError('')
                  }}
                  onPaste={(e) => {
                    e.preventDefault()
                    const pasted = withoutSpaces(e.clipboardData.getData('text'))
                    const input = e.target
                    const start = input.selectionStart ?? password.length
                    const end = input.selectionEnd ?? password.length
                    setPassword((password.slice(0, start) + pasted + password.slice(end)).slice(0, PASSWORD_MAX))
                    if (error) setError('')
                  }}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="auth-with-toggle"
                  maxLength={PASSWORD_MAX}
                  minLength={PASSWORD_MIN}
                />
                <button
                  type="button"
                  className="auth-show-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          </div>

          <div className="auth-row-between mt-5">
            <label className="auth-checkbox-row">
              <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
              <span>Remember me</span>
            </label>
            <Link to="/forgot-password" className="auth-link muted-link">
              Forgot password?
            </Link>
          </div>

          {error && <div className="auth-error" role="alert">{error}</div>}
          {error === 'Please verify your email address before signing in.' && (
            <p className="auth-form-foot">
              <button
                type="button"
                className="auth-link"
                style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
                onClick={() => navigate('/verify', { state: { email } })}
              >
                Enter verification code
              </button>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="auth-primary-btn"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>


        </form>
        )}
      </main>

      <aside className="auth-visual" aria-label="Utessa platform preview">
        <div className="auth-visual-overlay" />
        <div className="auth-visual-copy">
          <h2>
            <span>Get your sales lifecycle</span>
            <span> streamlined today</span>
          </h2>
          <p>“Utessa helped us optimize our lead management, deal tracking and sales forecasting.”</p>
          <div className="auth-avatar-row">
            {[1, 2, 3].map((i) => (
              <img key={i} src={`/avatars/person-${i}.webp`} alt="" className="auth-avatar" />
            ))}
          </div>
        </div>
        <img
          src="/login.webp"
          alt=""
          className="auth-visual-image"
        />
      </aside>

      <style>{AUTH_STYLES}</style>
    </div>
  )
}

/** Shared look of the sign-in style pages (also used by the invite accept page). */
export const AUTH_STYLES = `
        .auth-shell {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          min-height: 100vh;
          gap: 16px;
          padding: 12px;
          background: #ffffff;
        }
        .auth-form-panel {
          display: flex;
          flex-direction: column;
          background: transparent;
          border: 0;
          border-radius: 0;
          box-shadow: none;
          padding: 18px clamp(12px, 2vw, 28px) 20px;
        }
        .auth-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          font-size: 14px;
          color: #424A73;
        }
        .auth-topbar a {
          color: #1B1F4B;
          font-weight: 600;
          text-decoration: underline;
          text-decoration-color: rgba(27,31,75,.25);
          text-underline-offset: 3px;
        }
        .auth-form-wrap {
          width: 100%;
          max-width: 560px;
          margin: auto;
          padding: 26px 0 12px;
        }
        .auth-form-wrap h1 {
          margin: 0 0 8px;
          font-family: var(--font-sans);
          font-size: clamp(2.2rem, 3vw, 3.1rem);
          font-weight: 500;
          line-height: 1.1;
          letter-spacing: -0.02em;
          color: #1B1F4B;
        }
        .auth-subtitle {
          margin: 0 0 30px;
          font-size: 15.5px;
          line-height: 1.55;
          color: #424A73;
        }
        .auth-field {
          margin-bottom: 16px;
        }
        .auth-field label {
          display: block;
          margin-bottom: 7px;
          color: #1B1F4B;
          font-family: var(--font-sans);
          font-size: 13.5px;
          font-weight: 400;
          line-height: 1.4;
          letter-spacing: 0;
        }
        .auth-icon-field {
          position: relative;
          display: flex;
          align-items: center;
        }
        .auth-icon-field svg {
          position: absolute;
          left: 15px;
          top: 50%;
          transform: translateY(-50%);
          width: 19px;
          height: 19px;
          color: #555D88;
          pointer-events: none;
        }
        .auth-icon-field input {
          width: 100%;
          height: 52px;
          padding: 0 14px 0 46px;
          border: 1px solid #B0D0FF;
          border-radius: 5px;
          background: #EAF1FF;
          color: #11143A;
          font-family: var(--font-sans);
          font-size: 15px;
          font-weight: 400;
          letter-spacing: 0;
          transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
        }
        .auth-icon-field input::placeholder {
          color: #757DA7;
          font-family: var(--font-sans);
          font-size: 15px;
          font-weight: 400;
          letter-spacing: 0;
        }
        .auth-icon-field input.auth-with-toggle {
          padding-right: 72px;
        }
        .auth-show-toggle {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          z-index: 1;
          border: none;
          background: transparent;
          color: #424A73;
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 400;
          letter-spacing: 0;
          line-height: 1;
          padding: 4px 2px;
          white-space: nowrap;
          cursor: pointer;
        }
        .auth-row-between {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .auth-checkbox-row {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-family: var(--font-sans);
          font-size: 14px;
          font-weight: 400;
          color: #424A73;
        }
        .auth-checkbox-row input {
          width: 18px;
          height: 18px;
          accent-color: #1B1F4B;
        }
        .auth-link {
          font-family: var(--font-sans);
          font-size: 14px;
          font-weight: 400;
          color: #1B1F4B;
          text-decoration: underline;
          text-decoration-color: rgba(27,31,75,.25);
          text-underline-offset: 3px;
        }
        .auth-error {
          min-height: 22px;
          margin: 12px 0 0;
          color: #B50B15;
          font-family: var(--font-sans);
          font-size: 13.5px;
          font-weight: 400;
        }
        .auth-primary-btn {
          width: 100%;
          height: 52px;
          margin-top: 14px;
          border: 0;
          border-radius: 5px;
          background: #1B1F4B;
          color: white;
          font-family: var(--font-sans);
          font-size: 16px;
          font-weight: 500;
          box-shadow: 0 1px 0 rgba(255,255,255,.08) inset, 0 6px 16px -6px rgba(27,31,75,.55);
          cursor: pointer;
        }
        .auth-primary-btn:hover {
          background: #22265A;
        }
        .auth-form-foot {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 16px;
          font-size: 13px;
          color: #424A73;
        }
        .auth-form-foot svg {
          width: 14px;
          height: 14px;
          color: #07ADB8;
        }
        .auth-visual {
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          overflow: hidden;
          border-radius: 5px;
          min-height: 560px;
          background: #EEF4FA;
          border: 1px solid #D6E2EE;
          box-shadow: 0 18px 40px -22px rgba(17, 20, 58, 0.35);
        }
        .auth-visual::before {
          content: '';
          position: absolute;
          inset: 0;
          background:
            radial-gradient(
              ellipse 75% 55% at 0% 100%,
              rgba(246, 250, 255, 0.92) 0%,
              rgba(246, 250, 255, 0.6) 45%,
              rgba(246, 250, 255, 0) 100%
            ),
            linear-gradient(
              90deg,
              rgba(236, 244, 252, 0.72) 0%,
              rgba(244, 249, 255, 0.78) 28%,
              rgba(255, 255, 255, 0.4) 52%,
              rgba(255, 255, 255, 0) 72%
            ),
            linear-gradient(
              to top,
              rgba(244, 249, 255, 0.6) 0%,
              rgba(244, 249, 255, 0.3) 30%,
              rgba(255, 255, 255, 0) 55%
            );
          z-index: 1;
          pointer-events: none;
        }
        .auth-visual-overlay {
          position: absolute;
          inset: 0;
          background: none;
          z-index: 2;
        }
        .auth-visual-copy {
          position: relative;
          z-index: 2;
          padding: 30px clamp(22px, 3vw, 42px) clamp(24px, 4vw, 42px);
          color: #11143A;
        }
        .auth-visual-copy h2 {
          margin: 0;
          max-width: 360px;
          display: flex;
          flex-direction: column;
          gap: 0;
          font-size: clamp(2rem, 2.6vw, 3.4rem);
          line-height: 1.02;
          letter-spacing: -0.045em;
          color: #11143A;
          white-space: nowrap;
        }
        .auth-visual-copy h2 span {
          display: block;
          white-space: nowrap;
        }
        .auth-visual-copy h2 span + span {
          color: #03767E;
        }
        .auth-visual-copy h2::after {
          content: '';
          display: block;
          width: 64px;
          height: 4px;
          margin: 20px 0 18px;
          border-radius: 2px;
          background: linear-gradient(90deg, #03767E, #07ADB8);
        }
        .auth-visual-copy p {
          margin: 0;
          max-width: 420px;
          font-size: 16px;
          line-height: 1.6;
          color: #3B4363;
        }
        .auth-avatar-row {
          display: flex;
          align-items: center;
          gap: 0;
          margin-top: 22px;
        }
        .auth-avatar + .auth-avatar {
          margin-left: -12px;
        }
        .auth-avatar {
          width: 52px;
          height: 52px;
          border-radius: 50%;
          border: 3px solid #ffffff;
          display: block;
          object-fit: cover;
          background: #ffffff;
          box-shadow: 0 3px 8px rgba(17,20,58,0.14);
        }
        .auth-visual-image {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: 82% center;
          z-index: 0;
        }
        @media (max-width: 880px) {
          .auth-shell {
            grid-template-columns: 1fr;
          }
          .auth-form-panel {
            padding-top: 18px;
          }
          .auth-visual {
            min-height: 420px;
          }
          .auth-visual-copy h2,
          .auth-visual-copy h2 span {
            white-space: normal;
          }
          .auth-visual-copy h2 {
            max-width: none;
            font-size: clamp(1.75rem, 7vw, 2.6rem);
          }
        }
      `
