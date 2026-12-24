import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { Frame } from '../marketing/PublicPages'

/** /s/:token: the unsubscribe link in Utessa's suggestion emails. Works without signing in. */
export default function SuggestionStopPage() {
  const { token } = useParams()
  const url = `/api/v1/public/suggestions/${encodeURIComponent(token)}`
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { api(url).then(setD).catch((e) => setError(e.message || 'This link is not valid.')) }, [url])

  async function choose(on) {
    setBusy(true)
    setError('')
    try {
      setD(await api(url, { method: 'POST', body: { on } }))
      setDone(on ? 'Done. You will get module suggestions again.' : 'Done. You won’t get module suggestions any more.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!d) return <Frame title={error ? 'Link not found' : null}><p className="m-0 text-[14px] text-mist-700">{error || 'Loading…'}</p></Frame>
  return (
    <Frame title="Utessa">
      <p className="m-0 mb-1 text-[14px] text-navy">Module suggestions for <b>{d.email}</b></p>
      <p className="m-0 mb-5 text-[13px] text-mist-600">{d.on ? 'You get at most one every 14 days.' : 'Suggestions are off.'} Billing emails and work alerts are not affected.</p>
      {error && <p className="m-0 mb-4 text-[13.5px] font-semibold text-danger-700" role="alert">{error}</p>}
      {done && <p className="m-0 mb-4 rounded-[5px] bg-success-50 p-3 text-[13.5px] font-semibold text-success-700" role="status">{done}</p>}
      <button type="button" disabled={busy} onClick={() => choose(!d.on)}
        className={`w-full rounded-[5px] px-4 py-2.5 text-[14px] font-semibold disabled:opacity-60 ${d.on ? 'bg-brand-700 text-white hover:bg-brand-800' : 'border border-mist-300 bg-white text-navy hover:border-mist-400'}`}>
        {d.on ? 'Unsubscribe' : 'Turn on again'}
      </button>
    </Frame>
  )
}
