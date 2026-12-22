import Icon from '../../shared/ui/Icon'
import { QrCode } from '../../shared/ui/QrCode'
import { Button, INPUT } from '../crm/ui'

/* The two screens of setting up two-step sign-in, shared by My profile, the "required" screen and the Utessa network. */

/** Scan the QR code, then type the first code. setup: { secret, otpauthUrl } */
export function TwoStepScan({ setup, code, onCode }) {
  return (
    <>
      <p className="m-0 mb-3 text-[13px] text-mist-700"><b className="font-semibold text-ink-950">1.</b> In your authenticator app, add an account and scan this QR code.</p>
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
          className={`${INPUT} block max-w-[180px] font-mono tracking-[0.2em]`}
          value={code}
          onChange={(e) => onCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          autoFocus
        />
      </label>
    </>
  )
}

/** The backup codes, shown once, with Copy and Download. */
export function BackupCodes({ codes, email, onCopied }) {
  const text = codes.join('\n')
  function download() {
    const blob = new Blob([`Utessa backup codes for ${email}\nEach code works once.\n\n${text}\n`], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'utessa-backup-codes.txt'
    a.click()
    URL.revokeObjectURL(a.href)
  }
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 rounded-[5px] border border-mist-200 bg-mist-25 p-3 font-mono text-[14px] text-ink-950">
        {codes.map((c) => <span key={c}>{c}</span>)}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(text); onCopied?.() }}>Copy</Button>
        <Button size="sm" variant="secondary" onClick={download}><Icon name="download" className="h-4 w-4" />Download</Button>
      </div>
    </div>
  )
}
