import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { mktPublic } from './marketingApi'

/** Plain page frame for patients who open a link from a text or email. The practice name is the heading. */
export function Frame({ title, children }) {
  return (
    <div className="flex min-h-screen items-start justify-center bg-mist-25 px-4 py-12">
      <main className="w-full max-w-md rounded-[5px] border border-mist-200 bg-white p-6">
        {title && <h1 className="m-0 mb-4 text-[20px] font-semibold text-ink-950">{title}</h1>}
        {children}
      </main>
    </div>
  )
}

const BTN = 'w-full rounded-[5px] px-4 py-2.5 text-[14px] font-semibold disabled:opacity-60'

/** /u/:token: manage text or email preferences, one click away from every marketing message. */
export function PublicPrefsPage() {
  const { token } = useParams()
  const [p, setP] = useState(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { mktPublic.prefs(token).then(setP).catch((e) => setError(e.message || 'This link is not valid.')) }, [token])

  async function choose(choice, msg) {
    setBusy(true)
    try {
      setP(await mktPublic.choose(token, choice))
      setDone(msg)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <Frame title="Link not found"><p className="m-0 text-[14px] text-mist-700">{error}</p></Frame>
  if (!p) return <Frame><p className="m-0 text-[14px] text-mist-600">Loading…</p></Frame>
  const what = p.channel === 'SMS' ? 'texts' : 'emails'
  return (
    <Frame title={p.practiceName}>
      <p className="m-0 mb-1 text-[14px] text-navy">Message settings for <b>{p.contact}</b></p>
      <p className="m-0 mb-5 text-[13px] text-mist-600">
        {p.allOn
          ? (p.marketingOn ? `You can stop offers and news only, or stop all ${what}.` : `Offers and news are off. You still get care ${what}, like visit reminders.`)
          : `All ${what} from us are off.`}
      </p>
      {done && <p className="m-0 mb-4 rounded-[5px] bg-success-50 p-3 text-[13.5px] font-semibold text-success-700" role="status">{done}</p>}
      <div className="space-y-2">
        {p.allOn && p.marketingOn && (
          <button type="button" disabled={busy} className={`${BTN} bg-brand-700 text-white hover:bg-brand-800`}
            onClick={() => choose('MARKETING', `Done. You won’t get offers or news by ${p.channel === 'SMS' ? 'text' : 'email'}. Care messages still come.`)}>
            Stop offers and news
          </button>
        )}
        {p.allOn && (
          <button type="button" disabled={busy} className={`${BTN} border border-mist-300 bg-white text-navy hover:border-mist-400`}
            onClick={() => choose('ALL', `Done. You won’t get any ${what} from us, including reminders.`)}>
            Stop all {what}
          </button>
        )}
        {!p.allOn && (
          <button type="button" disabled={busy} className={`${BTN} border border-mist-300 bg-white text-navy hover:border-mist-400`}
            onClick={() => choose('RESUBSCRIBE', `Done. Care ${what}, like visit reminders, will start again.`)}>
            Get care {what} again
          </button>
        )}
      </div>
      {p.address && <p className="m-0 mt-6 border-t border-mist-100 pt-3 text-[12px] text-mist-500">{p.practiceName} · {p.address}</p>}
    </Frame>
  )
}

/** /r/:token: rate the visit. Everyone sees the public review link, whatever they choose (no review gating). */
export function PublicReviewPage() {
  const { token } = useParams()
  const [r, setR] = useState(null)
  const [error, setError] = useState('')
  const [rating, setRating] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { mktPublic.review(token).then((v) => { setR(v); if (v.rating) setRating(v.rating) }).catch((e) => setError(e.message || 'This link is not valid.')) }, [token])

  async function submit() {
    setBusy(true)
    try {
      setR(await mktPublic.rate(token, rating, feedback))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <Frame title="Link not found"><p className="m-0 text-[14px] text-mist-700">{error}</p></Frame>
  if (!r) return <Frame><p className="m-0 text-[14px] text-mist-600">Loading…</p></Frame>
  const reviewLink = r.reviewUrl && (
    <a href={r.reviewUrl} target="_blank" rel="noopener noreferrer" onClick={() => mktPublic.clicked(token).catch(() => {})}
      className={`${BTN} mt-3 block bg-brand-700 text-center text-white no-underline hover:bg-brand-800`}>
      Leave a public review
    </a>
  )
  return (
    <Frame title={r.practiceName}>
      {r.rated ? (
        <>
          <p className="m-0 text-[14px] text-navy">Thank you for your feedback.{r.rating <= 3 && ' Someone from our team may reach out to make things right.'}</p>
          {r.reviewUrl && <p className="m-0 mt-4 text-[13.5px] text-mist-700">You can also share your experience publicly. Every review helps.</p>}
          {reviewLink}
        </>
      ) : (
        <>
          <p className="m-0 mb-3 text-[14px] text-navy">How was your visit?</p>
          <div className="mb-4 flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)}
                className={`text-[34px] leading-none ${n <= rating ? 'text-sun-400' : 'text-mist-300'} hover:text-sun-300`}>★</button>
            ))}
          </div>
          <label className="block text-[13px] font-semibold text-navy">Anything to tell us? (optional)
            <textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)}
              className="mt-1 w-full rounded-[5px] border border-mist-300 px-3 py-2 text-[14px] font-normal outline-none focus:border-brand-600" />
          </label>
          <p className="m-0 mt-1 text-[12px] text-mist-500">Please don’t include medical details here.</p>
          <button type="button" disabled={busy || !rating} onClick={submit} className={`${BTN} mt-4 bg-brand-700 text-white hover:bg-brand-800`}>Send</button>
          {r.reviewUrl && <p className="m-0 mt-5 text-[13px] text-mist-600">Prefer to post a public review right away?</p>}
          {reviewLink}
        </>
      )}
    </Frame>
  )
}
