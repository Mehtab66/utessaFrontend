import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { Wordmark } from '../../shared/ui/Logo'
import { QrCode } from '../../shared/ui/QrCode'
import Icon from '../../shared/ui/Icon'
import { Alert, Button, INPUT } from '../crm/ui'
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
  const codesText = (codes || []).join('\n')
  function download() {
    const blob = new Blob([`Utessa backup codes for ${user?.email}\nEach code works once.\n\n${codesText}\n`], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'utessa-backup-codes.txt'
    a.click()
    URL.revokeObjectURL(a.href)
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
                  <p className="m-0 text-[13px] text-mist-700"><b className="font-semibold text-ink-950">1.</b> In your authenticator app, add an account and scan this QR code.</p>
                  <div className="flex flex-wrap items-center gap-5">
                    <div className="rounded-[5px] border border-mist-200 p-2"><QrCode text={setup.otpauthUrl} size={176} /></div>
                    <div className="min-w-0 flex-1 text-[12.5px] text-mist-600">
                      Can't scan it? Choose "Enter a setup key" in the app and type this key:
                      <code className="mt-1.5 block break-all rounded-[5px] bg-mist-50 px-2.5 py-2 font-mono text-[13px] text-ink-950">{setup.secret}</code>
                    </div>
                  </div>
                  <label className="block text-[13px] text-mist-700">
                    <b className="font-semibold text-ink-950">2.</b> Enter the 6-digit code the app shows for Utessa.
                    <input
                      className={`${INPUT} max-w-[180px] font-mono tracking-[0.2em]`}
                      value={code}
                      onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr('') }}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="123456"
                      autoFocus
                    />
                  </label>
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
              <div className="grid grid-cols-2 gap-2 rounded-[5px] border border-mist-200 bg-mist-25 p-3 font-mono text-[14px] text-ink-950">
                {codes.map((c) => <span key={c}>{c}</span>)}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => navigator.clipboard?.writeText(codesText)}>Copy</Button>
                <Button size="sm" variant="secondary" onClick={download}><Icon name="download" className="h-4 w-4" />Download</Button>
              </div>
              <Button onClick={() => refresh()}>I saved them. Open Utessa</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
