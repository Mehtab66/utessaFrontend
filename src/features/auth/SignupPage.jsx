import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useAuth } from '../../shared/auth/AuthContext'
import { inAppPath, outside, savedSession } from '../outside/outsideApi'
import { formatPhone } from '../crm/ui'
import { Wordmark } from '../../shared/ui/Logo'
import { composeFullName, normalizePersonName, personNameError } from '../../shared/validation/personName'

const SIZE_OPTIONS = [
  { value: 5, label: '1–10' },
  { value: 18, label: '11–25' },
  { value: 33, label: '26–40' },
  { value: 58, label: '41–75' },
  { value: 113, label: '76–150' },
  { value: 225, label: '151–300' },
  { value: 301, label: '300+' },
]

/** The normal sign-up, also for an office that opened a referral and has no account yet (see OutsideReferralPage). */
export default function SignupPage() {
  const { state } = useLocation()
  return state?.referral ? <FromReferral /> : <SignupForm />
}

/** The code from the referral email proved the address, so it is filled in, fixed, and not checked a second time. */
function FromReferral() {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const [referral, setReferral] = useState(null)
  useEffect(() => {
    let gone = false
    outside.view(savedSession.get()).then((v) => {
      if (gone) return
      if (v.account && !v.account.hasAccount) setReferral(v)
      else navigate(isAuthenticated ? inAppPath(v.account.linkId) : '/referral', { replace: true })
    }).catch(() => {
      if (gone) return
      savedSession.set('')
      navigate('/referral', { replace: true }) // the short visit ended: a new code
    })
    return () => { gone = true }
  }, [navigate, isAuthenticated])
  return referral && <SignupForm referral={referral} />
}

function splitPersonName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') }
}

function SignupForm({ referral }) {
  const navigate = useNavigate()
  const { setSessionUser } = useAuth()
  const referredName = splitPersonName(referral?.personName)
  const [form, setForm] = useState({
    firstName: referredName.firstName,
    lastName: referredName.lastName,
    email: referral?.account.email || '',
    password: '',
    organizationName: referral?.officeName || '',
    teamSizeBand: '',
    phone: '',
    termsAccepted: false,
    newsOptIn: false,
  })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [passwordInfoOpen, setPasswordInfoOpen] = useState(false)
  const [fieldFocus, setFieldFocus] = useState({
    firstName: false,
    lastName: false,
    email: false,
    phone: false,
    organizationName: false,
    teamSizeBand: false,
  })
  const [fieldBlurred, setFieldBlurred] = useState({ firstName: false, lastName: false })

  const passwordRules = useMemo(() => {
    const value = form.password
    return [
      { label: 'At least 8 characters', valid: value.length >= 8 },
      { label: 'At least one letter', valid: /[A-Z]/.test(value) },
      { label: 'At least one lowercase letter', valid: /[a-z]/.test(value) },
      { label: 'At least one number', valid: /\d/.test(value) },
      { label: 'At least one special character', valid: /[^A-Za-z0-9]/.test(value) },
    ]
  }, [form.password])

  const fieldValidation = useMemo(() => ({
    firstName: personNameError(form.firstName, { required: true, label: 'First name' }),
    lastName: personNameError(form.lastName, { required: true, label: 'Last name' }),
    email: !form.email.trim() ? 'Please enter your work email.' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? 'Please enter a valid work email.' : '',
    phone: !form.phone.trim() ? 'Please enter your phone number.' : '',
    organizationName: !form.organizationName.trim() ? 'Please enter your practice name.' : '',
    teamSizeBand: !form.teamSizeBand ? 'Please select your team size.' : '',
  }), [form])

  const passwordFieldValidation = useMemo(() => {
    if (!form.password) return 'Please enter a password.'
    if (form.password.length < 8 || form.password.length > 64) return 'Password must be 8–64 characters long.'
    if (!/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/\d/.test(form.password) || !/[^A-Za-z0-9]/.test(form.password)) {
      return 'Password must include uppercase, lowercase, a number, and a special character.'
    }
    return ''
  }, [form.password])

  const passwordRequirementsText = 'Use 8–64 characters with at least one letter, one lowercase letter, one number, and one special character.'

  const passwordRequirements = [
    'At least 8 characters',
    'At least 1 letter',
    'At least 1 lowercase letter',
    'At least 1 number',
    'At least 1 special character',
  ]

  const requiredFieldHint = (field) => {
    const value = fieldValidation[field]
    if (!value) return ''
    if (field === 'firstName' || field === 'lastName') {
      return fieldFocus[field] || fieldBlurred[field] || (typeof form[field] === 'string' ? form[field].trim() : form[field]) ? value : ''
    }
    return fieldFocus[field] || (typeof form[field] === 'string' ? form[field].trim() : form[field]) ? value : ''
  }

  const passwordInlineError = useMemo(() => {
    if (!form.password) return ''
    if (form.password.length < 8) return 'Use at least 8 characters.'
    if (!/[A-Z]/.test(form.password)) return 'Add at least one letter.'
    if (!/[a-z]/.test(form.password)) return 'Add at least one lowercase letter.'
    if (!/\d/.test(form.password)) return 'Add at least one number.'
    if (!/[^A-Za-z0-9]/.test(form.password)) return 'Add at least one special character.'
    return ''
  }, [form.password])

  const passwordValid = passwordRules.every((rule) => rule.valid)

  async function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (error) setError('')
  }

  function blurName(field) {
    setForm((prev) => ({ ...prev, [field]: normalizePersonName(prev[field]) }))
    setFieldFocus((v) => ({ ...v, [field]: false }))
    setFieldBlurred((v) => ({ ...v, [field]: true }))
  }

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    const firstName = normalizePersonName(form.firstName)
    const lastName = normalizePersonName(form.lastName)
    setForm((prev) => ({ ...prev, firstName, lastName }))
    const firstError = personNameError(firstName, { required: true, label: 'First name' })
    const lastError = personNameError(lastName, { required: true, label: 'Last name' })
    if (firstError) return setError(firstError)
    if (lastError) return setError(lastError)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError('Enter a valid work email.')
    if (!form.phone.trim()) return setError('Enter your phone number.')
    const passwordMessage = passwordErrorMessage()
    if (passwordMessage) return setError(passwordMessage)
    if (!form.organizationName.trim()) return setError('Add your practice name.')
    if (!form.teamSizeBand) return setError('Choose your team size.')
    if (!form.termsAccepted) return setError('Accept the terms and BAA to create your account.')

    const fullName = composeFullName(firstName, lastName)
    setSubmitting(true)
    if (referral) {
      try {
        await outside.createAccount(savedSession.get(), {
          practiceName: form.organizationName.trim(),
          fullName,
          password: form.password,
          phone: form.phone.trim(),
          teamSizeBand: Number(form.teamSizeBand),
          termsAccepted: form.termsAccepted,
        })
        const me = await api('/api/v1/auth/me')
        setSessionUser(me)
        navigate(inAppPath(referral.account.linkId), { replace: true })
      } catch (err) {
        if (err.status === 401) {
          savedSession.set('')
          navigate('/referral', { replace: true })
          return
        }
        setError(err.message)
        setSubmitting(false)
      }
      return
    }
    try {
      const res = await api('/api/v1/auth/signup', {
        method: 'POST',
        body: {
          fullName,
          firstName,
          lastName,
          email: form.email,
          password: form.password,
          organizationName: form.organizationName,
          teamSizeBand: Number(form.teamSizeBand),
          phone: form.phone,
          termsAccepted: form.termsAccepted,
          newsOptIn: form.newsOptIn,
        },
      })
      navigate('/verify', { state: { email: res.email, requiresDemo: res.requiresDemo } })
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const isFormValid = useMemo(() => {
    return (
      !personNameError(form.firstName, { required: true, label: 'First name' }) &&
      !personNameError(form.lastName, { required: true, label: 'Last name' }) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) &&
      form.phone.trim() &&
      passwordValid &&
      form.organizationName.trim() &&
      form.teamSizeBand &&
      form.termsAccepted
    )
  }, [form, passwordValid])

  function passwordErrorMessage() {
    if (!form.password) return 'Enter a password.'
    if (form.password.length < 8 || form.password.length > 64) return 'Password must be 8–64 characters long.'
    if (!/[A-Z]/.test(form.password)) return 'Include at least one letter.'
    if (!/[a-z]/.test(form.password)) return 'Include at least one lowercase letter.'
    if (!/\d/.test(form.password)) return 'Include at least one number.'
    if (!/[^A-Za-z0-9]/.test(form.password)) return 'Include at least one special character.'
    return ''
  }

  return (
    <div className="auth-shell">
      <main className="auth-form-panel">
        <div className="auth-topbar">
          <Wordmark />
          {!referral && (
            <span>
              Have an account?{' '}
              <Link to="/login">Sign in</Link>
            </span>
          )}
        </div>

        <form className="auth-form-wrap" onSubmit={onSubmit} noValidate>
          <h1>Create your account</h1>
          <p className="auth-subtitle">
            {referral
              ? <><b>{referral.practiceName}</b> sent you a referral{referral.serviceRequested ? ` for ${referral.serviceRequested}` : ''}. Create your free account to open it. No credit card required.</>
              : 'Start your 14-day free trial. No credit card required.'}
          </p>
          {referral && (referral.urgent || !referral.open) && (
            <p role="status" style={{ margin: '0 0 16px', padding: '12px 14px', borderRadius: 5, background: 'var(--color-sun-50)', border: '1px solid var(--color-sun-100)', color: 'var(--color-sun-700)', fontSize: 14 }}>
              {referral.open ? `This referral is urgent.${referral.practicePhone ? ` You can also call the practice at ${formatPhone(referral.practicePhone)}.` : ''}` : referral.statusText}
            </p>
          )}

          <div className="auth-grid-2">
            <div className="auth-field">
              <label htmlFor="firstName">First name</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.7"/><path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
                <input
                  id="firstName"
                  type="text"
                  value={form.firstName}
                  onChange={(e) => update('firstName', e.target.value)}
                  onFocus={() => setFieldFocus((v) => ({ ...v, firstName: true }))}
                  onBlur={() => blurName('firstName')}
                  autoComplete="given-name"
                  placeholder="Enter your first name"
                />
              </div>
              <div className="auth-field-status">{requiredFieldHint('firstName') || ''}</div>
            </div>

            <div className="auth-field">
              <label htmlFor="lastName">Last name</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.7"/><path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
                <input
                  id="lastName"
                  type="text"
                  value={form.lastName}
                  onChange={(e) => update('lastName', e.target.value)}
                  onFocus={() => setFieldFocus((v) => ({ ...v, lastName: true }))}
                  onBlur={() => blurName('lastName')}
                  autoComplete="family-name"
                  placeholder="Enter your last name"
                />
              </div>
              <div className="auth-field-status">{requiredFieldHint('lastName') || ''}</div>
            </div>
          </div>

          <div className="auth-grid-2">
            <div className="auth-field">
              <label htmlFor="email">Work email</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg>
                <input
                  id="email"
                  type="email"
                  value={form.email}
                  readOnly={Boolean(referral)}
                  onChange={(e) => update('email', e.target.value)}
                  onFocus={() => setFieldFocus((v) => ({ ...v, email: true }))}
                  onBlur={() => setFieldFocus((v) => ({ ...v, email: false }))}
                  autoComplete="email"
                  placeholder="Enter your work email"
                />
              </div>
              <div className="auth-field-status" style={referral ? { color: '#424A73' } : undefined}>{referral ? 'The referral was sent here.' : requiredFieldHint('email') || ''}</div>
            </div>

            <div className="auth-field">
              <label htmlFor="phone">Phone</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/></svg>
                <input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value.replace(/\D/g, ''))}
                  onFocus={() => setFieldFocus((v) => ({ ...v, phone: true }))}
                  onBlur={() => setFieldFocus((v) => ({ ...v, phone: false }))}
                  onPaste={(e) => {
                    e.preventDefault()
                    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '')
                    const input = e.target
                    const start = input.selectionStart ?? form.phone.length
                    const end = input.selectionEnd ?? form.phone.length
                    update('phone', `${form.phone.slice(0, start)}${pasted}${form.phone.slice(end)}`.replace(/\D/g, ''))
                  }}
                  autoComplete="tel"
                  placeholder="Enter your phone number"
                />
              </div>
              <div className="auth-field-status">{requiredFieldHint('phone') || ''}</div>
            </div>
          </div>

          <div className="auth-grid-2">
            <div className="auth-field">
              <label htmlFor="password" className="auth-label-with-icon">
                <span>Password</span>
                <span className="auth-info-tooltip-wrap">
                  <button
                    type="button"
                    className="auth-info-button"
                    aria-label="Password requirements"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="auth-info-icon">
                      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
                      <path d="M12 10.5v5.2M12 7.5h.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </button>
                  <span className="auth-info-tooltip">
                    Use at least 8 characters with at least one uppercase letter, one lowercase letter, one number, and one special character.
                  </span>
                </span>
              </label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => update('password', e.target.value)}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  autoComplete="new-password"
                  placeholder="Enter a password"
                  className="auth-with-toggle"
                />
                <button type="button" className="auth-show-toggle" onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Hide' : 'Show'}</button>
              </div>
              <div className="auth-field-status">{(passwordFieldValidation && (passwordFocused || form.password)) ? passwordFieldValidation : ''}</div>
            </div>
          </div>

          <div className="auth-grid-2">
            <div className="auth-field">
              <label htmlFor="organizationName">Practice name</label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V5.5L12 3v17M12 8l8 2.5V20M2.5 20h19M7.5 8.5h1M7.5 12h1M7.5 15.5h1M15.5 13h1M15.5 16.5h1" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
                <input
                  id="organizationName"
                  type="text"
                  value={form.organizationName}
                  onChange={(e) => update('organizationName', e.target.value)}
                  onFocus={() => setFieldFocus((v) => ({ ...v, organizationName: true }))}
                  onBlur={() => setFieldFocus((v) => ({ ...v, organizationName: false }))}
                  autoComplete="organization"
                  placeholder="Enter your practice name"
                />
              </div>
              <div className="auth-field-status">{requiredFieldHint('organizationName') || ''}</div>
            </div>

            <div className="auth-field">
              <label htmlFor="teamSizeBand">Team size <span className="auth-optional">(users)</span></label>
              <div className="auth-icon-field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.7"/><path d="M2.5 19.5c.9-3 3.3-4.5 6.5-4.5s5.6 1.5 6.5 4.5M16 5.2a3.5 3.5 0 0 1 0 6.6M18 15.3c1.7.6 2.9 2 3.5 4.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
                <select
                  id="teamSizeBand"
                  value={form.teamSizeBand}
                  onChange={(e) => update('teamSizeBand', e.target.value)}
                  onFocus={() => setFieldFocus((v) => ({ ...v, teamSizeBand: true }))}
                  onBlur={() => setFieldFocus((v) => ({ ...v, teamSizeBand: false }))}
                >
                  <option value="">Choose…</option>
                  {SIZE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="auth-field-status">{requiredFieldHint('teamSizeBand') || ''}</div>
            </div>
          </div>

          <div className="auth-checks" style={{ marginTop: 8 }}>
            <label>
              <input type="checkbox" checked={form.termsAccepted} onChange={(e) => update('termsAccepted', e.target.checked)} />
              <span>
                I agree to the <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>, and I'm authorized to accept the <a href="#">Business Associate Agreement</a> on behalf of this practice.
              </span>
            </label>
          </div>

          {error && <div className="auth-error" role="alert">{error}</div>}

          <button
            type="submit"
            className="auth-primary-btn"
            disabled={submitting || !isFormValid}
          >
            {submitting ? 'Creating account…' : referral ? 'Create account and open the referral' : 'Create account'}
          </button>
        </form>
      </main>

      <aside className="auth-visual" aria-label="Utessa platform preview">
        <div className="auth-visual-overlay" />
        <div className="auth-visual-copy">
          <h2>
            <span>Run your whole practice</span>
            <span> from one place</span>
          </h2>
          <p>{referral
            ? 'Receive and answer referrals for free. Accept, book the visit and send your report in one place.'
            : 'Try CRM, Operations, Marketing, Time Clock and Projects free for 14 days. HIPAA-ready with a signed BAA, and no credit card to start.'}</p>
          <ul className="auth-pills">
            <li><i style={{ background: '#5CE1E6' }} />Patient Access</li>
            <li><i style={{ background: '#AEB4F7' }} />Operations</li>
            <li><i style={{ background: '#FFD23F' }} />Marketing</li>
            <li><i style={{ background: '#07ADB8' }} />Time Clock</li>
            <li><i style={{ background: '#8FB0EE' }} />Projects</li>
          </ul>
        </div>
        <img
          src="/login.webp"
          alt=""
          className="auth-visual-image"
        />
      </aside>

      <style>{`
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
        @media (max-width: 560px) {
          .auth-grid-2 { grid-template-columns: 1fr; }
        }
        .auth-grid-2 {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0 16px;
          margin-top: 0;
        }
        .auth-field {
          margin-bottom: 0;
        }
        .auth-field label {
          display: block;
          margin-bottom: 6px;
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
        .auth-icon-field input,
        .auth-icon-field select {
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
        .auth-show-toggle {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          border: none;
          background: transparent;
          color: #424A73;
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 400;
          letter-spacing: 0;
          cursor: pointer;
        }
        .auth-checks {
          margin-top: 8px;
          display: grid;
          gap: 10px;
        }
        .auth-checks label {
          display: flex;
          align-items: flex-start;
          gap: 11px;
          font-family: var(--font-sans);
          font-size: 14px;
          line-height: 1.5;
          color: #424A73;
        }
        .auth-checks input {
          width: 18px;
          height: 18px;
          margin-top: 2px;
          accent-color: #1B1F4B;
          flex: none;
        }
        .auth-checks a {
          color: #1B1F4B;
          font-weight: 600;
          text-decoration: underline;
          text-decoration-color: rgba(27,31,75,.25);
          text-underline-offset: 3px;
        }
        .auth-field-status {
          min-height: 16px;
          margin-top: 5px;
          font-family: var(--font-sans);
          font-size: 12.25px;
          font-weight: 400;
          line-height: 1.3;
          color: #B50B15;
        }
        .auth-field-status-error {
          color: #B50B15;
        }
        .auth-error {
          min-height: 22px;
          margin: 10px 0 0;
          color: #B50B15;
          font-family: var(--font-sans);
          font-size: 13.5px;
          font-weight: 400;
        }
        .auth-primary-btn {
          width: 100%;
          height: 52px;
          margin-top: 12px;
          border: 0;
          border-radius: 5px;
          background: #1B1F4B;
          color: white;
          font: inherit;
          font-size: 16px;
          font-weight: 600;
          box-shadow: 0 1px 0 rgba(255,255,255,.08) inset, 0 6px 16px -6px rgba(27,31,75,.55);
          cursor: pointer;
        }
        .auth-primary-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          box-shadow: none;
        }
        .auth-primary-btn:hover:not(:disabled) {
          background: #22265A;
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
        .auth-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 20px;
          padding: 0;
          list-style: none;
        }
        .auth-pills li {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 12px;
          border-radius: 5px;
          background: rgba(255,255,255,0.92);
          border: 1px solid #D6E2EE;
          box-shadow: 0 3px 8px rgba(17,20,58,0.08);
          color: #1B1F4B;
          font-size: 13px;
          font-weight: 700;
        }
        .auth-pills i {
          width: 10px;
          height: 10px;
          display: inline-block;
          border-radius: 50%;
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
        .auth-visual-image {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: 82% center;
          z-index: 0;
        }
        .auth-password-rules {
          display: grid;
          gap: 6px;
          margin-top: 10px;
          padding: 8px 10px;
          border: 1px solid #CCD1FD;
          border-radius: 5px;
          background: #F1F3FC;
          min-height: 118px;
        }
        .auth-password-rule {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12.5px;
          color: #555D88;
        }
        .auth-password-rule.is-valid {
          color: #006D42;
        }
        .auth-password-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: currentColor;
        }
        .auth-password-rule.is-valid .auth-password-dot {
          background: #006D42;
        }
        .auth-label-with-icon {
          display: inline-flex;
          align-items: baseline;
          justify-content: center;
          gap: 6px;
          margin-bottom: 0;
          line-height: 1;
          height: 18px;
        }
        .auth-info-tooltip-wrap {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 16px;
          height: 16px;
          min-width: 16px;
          min-height: 16px;
          flex: 0 0 16px;
          transform: translateY(1px);
          line-height: 1;
        }
        .auth-info-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 15px;
          height: 15px;
          padding: 0;
          margin: 0;
          border: none;
          background: transparent;
          color: #555D88;
          cursor: help;
          vertical-align: middle;
          transform: translateY(1px);
        }
        .auth-info-icon {
          display: block;
          width: 15px;
          height: 15px;
          transform: translateY(0.5px);
        }
        .auth-info-tooltip {
          position: absolute;
          left: 50%;
          bottom: calc(100% + 10px);
          transform: translateX(-50%);
          width: max-content;
          max-width: 260px;
          padding: 9px 10px;
          border: 1px solid rgba(27, 31, 75, 0.12);
          border-radius: 5px;
          background: #1B1F4B;
          color: #fff;
          font-size: 11.5px;
          line-height: 1.5;
          box-shadow: 0 16px 30px rgba(19, 25, 48, 0.18);
          opacity: 0;
          visibility: hidden;
          transition: opacity 0.15s ease, visibility 0.15s ease;
          pointer-events: none;
          white-space: normal;
          z-index: 20;
        }
        .auth-info-tooltip-wrap:hover .auth-info-tooltip,
        .auth-info-tooltip-wrap:focus-within .auth-info-tooltip {
          opacity: 1;
          visibility: visible;
        }
        .auth-info-tooltip::before {
          content: '';
          position: absolute;
          bottom: -5px;
          left: 50%;
          transform: translateX(-50%) rotate(45deg);
          width: 10px;
          height: 10px;
          background: #1B1F4B;
          border-right: 1px solid rgba(27, 31, 75, 0.12);
          border-bottom: 1px solid rgba(27, 31, 75, 0.12);
        }
      `}</style>
    </div>
  )
}
