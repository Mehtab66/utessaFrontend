import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { Wordmark } from '../../shared/ui/Logo'
import { Alert, Button } from '../crm/ui'
import { BackupCodes, TwoStepScan } from './TwoStepParts'
import { myAccount } from './teamApi'

/**
 * When the practice requires two-step sign-in and this person hasn't set it up, the app shows only
 * this setup screen (the server refuses everything else too). Once it's on, the app opens as usual.
 */
export default function TwoStepGate({ children }) {
  const { user } = useAuth()
  if (user?.twoStepSetupRequired) return <TwoStepRequiredScreen />
  return children
}

function TwoStepRequiredScreen() {
  const { user, refresh, logout } = useAuth()
  const navigate = useNavigate()
  const [setup, setSetup] = useState(null)
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    myAccount.twoStepSetup().then(setSetup).catch((e) => setErr(e.message))
  }, [])

  async function confirm(e) {
    e.preventDefault()
    if (code.length !== 6) { setErr('Enter the 6-digit code from your app.'); return }
    setBusy(true)
    setErr('')
    try {
      const res = await myAccount.twoStepEnable(code)
      setCodes(res.codes)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-mist-25 px-4 py-10">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <Wordmark />
          <button type="button" className="text-[13px] font-semibold text-mist-600 hover:text-ink-950" onClick={async () => { await logout(); navigate('/login') }}>Sign out</button>
        </div>
        <div className="rounded-[5px] border border-mist-200 bg-white p-6">
          {!codes ? (
            <form onSubmit={confirm} className="space-y-4">
              <div>
                <h1 className="m-0 text-[22px] font-semibold text-ink-950">Set up two-step sign-in</h1>
                <p className="m-0 mt-1 text-[13.5px] text-mist-700">
                  {user?.organizationName || 'Your practice'} requires two-step sign-in for everyone. It takes a minute: you need an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or Authy.
                </p>
              </div>
              <Alert>{err}</Alert>
              {setup && (
                <>
                  <TwoStepScan setup={setup} code={code} onCode={(v) => { setCode(v); setErr('') }} />
                  <Button type="submit" disabled={busy}>{busy ? 'Checking…' : 'Turn on and continue'}</Button>
                </>
              )}
            </form>
          ) : (
            <div className="space-y-4">
              <div>
                <h1 className="m-0 text-[22px] font-semibold text-ink-950">Save your backup codes</h1>
                <p className="m-0 mt-1 text-[13.5px] text-mist-700">Use one if your phone isn't with you. Each code works once. You won't see them again.</p>
              </div>
              <BackupCodes codes={codes} email={user?.email} />
              <Button onClick={() => refresh()}>I saved them. Open Utessa</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
