import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { Alert, Button, Loading, Pill, Segmented } from '../crm/ui'
import { billing, formatDate, formatMoney, LIVE_STATUSES, MODULE_INFO, newIdempotencyKey } from '../billing/billingApi'
import PaymentCard from '../billing/PaymentCard'
import { looked } from '../workspace/suggestions'

/*
 * Plans & pricing. Prices come from the backend (GET /api/v1/billing/pricing, read from Stripe) —
 * nothing is hard-coded here. Without a subscription it starts Stripe Checkout; with one it
 * previews and applies a plan change on the existing subscription.
 */

const ORDER = ['crm', 'ops', 'mkt', 'tc', 'pm']
const MAX_SEATS = 10000
const DRAFT_KEY = 'utessa:plan-draft'

function readDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeDraft(draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* ignore quota / private mode */
  }
}

export default function PricingModal({ isOpen, onClose, canManage = true, suggested = null }) {
  const [pricing, setPricing] = useState(null)
  const [sub, setSub] = useState(null)
  const [ent, setEnt] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [modules, setModules] = useState(['crm'])
  const [seats, setSeats] = useState(0)
  // What is typed in the seats box. Kept apart from `seats` so the box can be empty while typing.
  const [seatText, setSeatText] = useState('0')
  const [interval, setInterval] = useState('MONTHLY')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [done, setDone] = useState(null)
  const [draftReady, setDraftReady] = useState(false)
  // One key per user action; reused if the same action is retried.
  const keyRef = useRef({ action: null, key: null })

  function setSeatCount(n) {
    setPreview(null)
    setSeats(n)
    setSeatText(String(n))
  }

  // Whole numbers only: no decimals, signs or leading zeros ("012" becomes "12").
  function onSeatInput(raw) {
    if (!/^\d*$/.test(raw)) return
    const clean = raw.replace(/^0+(?=\d)/, '').slice(0, 5)
    const n = clean === '' ? 0 : Math.min(MAX_SEATS, Number(clean))
    setPreview(null)
    setSeats(n)
    setSeatText(clean === '' ? '' : String(n))
  }

  const keyFor = (action) => {
    if (keyRef.current.action !== action) keyRef.current = { action, key: newIdempotencyKey() }
    return keyRef.current.key
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape' && isOpen) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  useEffect(() => {
    const resetBusy = () => setBusy(false)
    window.addEventListener('pageshow', resetBusy)
    return () => window.removeEventListener('pageshow', resetBusy)
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setDraftReady(false)
      return
    }
    let alive = true
    setBusy(false)
    setError('')
    setPreview(null)
    setDone(null)
    setLoadError('')
    setDraftReady(false)
    ;(async () => {
      try {
        const [p, e] = await Promise.all([billing.pricing(), billing.entitlements()])
        let s = null
        if (canManage) {
          try {
            s = await billing.subscription()
          } catch {
            s = null
          }
        }
        if (!alive) return
        setPricing(p)
        setEnt(e)
        setSub(s)
        const live = s && LIVE_STATUSES.includes(s.status) && s.items?.length
        if (live) {
          // Start from the plan booked for the next renewal, if any: new changes go on top of it.
          const plan = plannedFrom(s)
          const own = plan.modules.length ? plan.modules : ['crm']
          // From a suggestion email: that module is ticked, and nothing changes until they confirm.
          setModules(suggested && p.modules.some((m) => m.key === suggested) && !own.includes(suggested) ? [...own, suggested] : own)
          setSeatCount(plan.seats)
          setInterval(plan.interval)
        } else {
          const draft = readDraft()
          const members = Math.max(e?.members ?? 0, 0)
          if (draft?.modules?.length) {
            setModules(draft.modules)
            setSeatCount(Math.max(members, Number(draft.seats) || 0))
            setInterval(draft.interval === 'YEARLY' ? 'YEARLY' : 'MONTHLY')
          } else {
            setModules((prev) => (prev.length ? prev : ['crm']))
            setSeatCount(Math.max(members, seats))
            setInterval((prev) => (prev === 'YEARLY' ? 'YEARLY' : 'MONTHLY'))
          }
        }
        setDraftReady(true)
      } catch (err) {
        if (alive) setLoadError(err.message || 'Could not load plans.')
      }
    })()
    return () => {
      alive = false
    }
  }, [isOpen, canManage, suggested])

  const hasSubscription = !!(sub && LIVE_STATUSES.includes(sub.status) && sub.items?.length)

  // Persist the current selection only after the saved draft (or live plan) has been applied.
  // Writing on open would replace Yearly with the default Monthly before restore finishes.
  useEffect(() => {
    if (!isOpen || !draftReady || hasSubscription) return
    writeDraft({ modules, seats, interval })
  }, [isOpen, draftReady, hasSubscription, modules, seats, interval])
  const members = ent?.members ?? 0
  const yearly = interval === 'YEARLY'
  const currency = pricing?.currency || 'usd'

  const quote = useMemo(() => {
    if (!pricing) return null
    const sold = ORDER.filter((k) => modules.includes(k) && pricing.modules.some((m) => m.key === k))
    if (sold.length === 0) return { lines: [], total: 0, saving: 0 }
    const lines = sold.map((k) => {
      const p = pricing.modules.find((m) => m.key === k)
      const price = yearly ? p.yearly : p.monthly
      return { key: k, name: MODULE_INFO[k]?.name || p.label, amount: price.amount, note: yearly ? 'per year' : 'per month' }
    })
    const seat = yearly ? pricing.seatYearly : pricing.seatMonthly
    if (seats > 0) lines.push({ key: 'seat', name: `Team members × ${seats}`, amount: seat.amount * seats, note: `${formatMoney(seat.amount, currency)} each` })
    const total = lines.reduce((s, l) => s + l.amount, 0)
    // What the same plan would cost on the other cycle, for the yearly saving hint.
    const monthlyTotal = sold
      .reduce((s, k) => s + pricing.modules.find((m) => m.key === k).monthly.amount, 0) + pricing.seatMonthly.amount * seats
    const yearlyTotal = sold
      .reduce((s, k) => s + pricing.modules.find((m) => m.key === k).yearly.amount, 0) + pricing.seatYearly.amount * seats
    return { lines, total, saving: Math.max(0, monthlyTotal * 12 - yearlyTotal) }
  }, [pricing, modules, seats, yearly, currency])

  if (!isOpen) return null

  const toggle = (k) => {
    setPreview(null)
    if (hasSubscription && !modules.includes(k)) looked(k)
    setModules((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))
  }

  const change = { modules, seats, interval }

  async function startCheckout() {
    setBusy(true)
    setError('')
    writeDraft({ modules, seats, interval })
    try {
      const res = await billing.startCheckout(change, keyFor(`checkout:${JSON.stringify(change)}`))
      window.location.assign(res.checkoutUrl)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function runPreview() {
    setBusy(true)
    setError('')
    try {
      setPreview(await billing.preview(change))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function confirmChange() {
    setBusy(true)
    setError('')
    const body = { ...change, previewToken: preview.previewToken }
    const key = keyFor(`change:${preview.previewToken}`)
    try {
      let res
      if (preview.changeType === 'INTERVAL') res = await billing.changeCycle({ interval, timing: preview.timing, previewToken: preview.previewToken }, key)
      else if (preview.changeType === 'DOWNGRADE') res = await billing.downgrade({ ...body, timing: preview.timing }, key)
      else res = await billing.upgrade(body, key)
      if (res.result === 'PAYMENT_REQUIRED') {
        setDone(res.paymentUrl
          ? { text: "The payment didn't go through, so nothing has changed yet. Complete the payment and the change is applied straight away.", url: res.paymentUrl }
          : { text: "The payment didn't go through, so nothing has changed. Update your payment method in Billing and try again." })
      } else if (res.result === 'SCHEDULED') {
        setDone({ text: `Done — your plan changes on ${formatDate(res.effectiveAt)}. You keep everything until then.` })
      } else {
        setDone({ text: 'Your plan has been updated.' })
      }
      setPreview(null)
      if (res.subscription) setSub(res.subscription)
    } catch (err) {
      setError(err.message)
      if (err.status === 409) setPreview(null)
    } finally {
      setBusy(false)
    }
  }

  const trialActive = ent?.trialActive
  const planned = hasSubscription && sub ? plannedFrom(sub) : null
  const changed = !!planned && (
    interval !== planned.interval
    || seats !== planned.seats
    || [...modules].sort().join() !== [...planned.modules].sort().join()
  )

  const seatPrice = yearly ? pricing?.seatYearly.amount : pricing?.seatMonthly.amount
  const per = yearly ? 'yr' : 'mo'
  const tooFewSeats = seats < members
  const sectionLabel = 'mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-mist-500'

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink-950/45 px-3 py-6 font-sans text-ink-950 sm:py-10"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Plans and pricing"
        className="w-full max-w-4xl overflow-hidden rounded-[5px] border border-mist-200 bg-white shadow-[0_24px_48px_-16px_rgba(17,20,58,0.28)]">
        <div className="flex items-start justify-between gap-3 border-b border-mist-200 px-5 py-4">
          <div>
            <h2 className="m-0 text-lg font-semibold text-ink-950">Plans & pricing</h2>
            <p className="m-0 mt-0.5 text-[13px] text-mist-700">Pick the modules you need. You can change them at any time.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-[5px] px-2 py-1 text-mist-700 hover:bg-mist-50 hover:text-navy">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        {loadError && <div className="px-5 py-6"><Alert>{loadError}</Alert></div>}
        {!loadError && !pricing && <Loading label="Loading prices…" />}

        {pricing && quote && (
          <div className="grid md:grid-cols-[minmax(0,1fr)_320px]">
            {/* ── choose ── */}
            <div className="space-y-6 px-5 py-5">
              {trialActive && !hasSubscription && (
                <div className="rounded-[5px] border border-brand-100 bg-brand-50 px-3.5 py-3 text-[13px] text-brand-800">
                  You're on the free trial until <b>{formatDate(ent.trialEndsAt)}</b> with every module. Subscribing ends
                  the trial: you're charged today and switch straight to the plan you choose.
                </div>
              )}
              {hasSubscription && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-mist-700">
                  <span className="font-medium">Current plan</span>
                  <Pill tone="teal">{sub.interval === 'YEARLY' ? 'Yearly' : 'Monthly'}</Pill>
                  <Pill tone="gray">{sub.seats?.purchased ?? 0} seat{(sub.seats?.purchased ?? 0) === 1 ? '' : 's'}</Pill>
                  {sub.status !== 'active' && sub.status !== 'trialing' && <Pill tone="amber">{sub.status.replace('_', ' ')}</Pill>}
                </div>
              )}

              <section>
                <h3 className={sectionLabel}>Modules</h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {ORDER.filter((k) => pricing.modules.some((m) => m.key === k)).map((k) => {
                    const p = pricing.modules.find((m) => m.key === k)
                    const on = modules.includes(k)
                    return (
                      <button key={k} type="button" onClick={() => toggle(k)} aria-pressed={on}
                        className={`group relative flex flex-col rounded-[5px] border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                          on ? 'border-brand-600 bg-brand-50/60 ring-1 ring-brand-600' : 'border-mist-200 bg-white hover:border-mist-300 hover:bg-mist-25'}`}>
                        <span className="flex items-start justify-between gap-3">
                          <span className="flex items-center gap-2.5">
                            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-mist-300 bg-white'}`}>
                              {on && <Icon name="check" className="h-3 w-3" strokeWidth={3} />}
                            </span>
                            <span className="text-[14px] font-semibold text-ink-950">{MODULE_INFO[k].name}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[13px] font-semibold text-ink-950">
                            {formatMoney(yearly ? p.yearly.amount : p.monthly.amount, currency)}<span className="font-sans font-normal text-mist-500">/{per}</span>
                          </span>
                        </span>
                        <span className="mt-1.5 block pl-[26px] text-[12.5px] leading-snug text-mist-600">{MODULE_INFO[k].desc}</span>
                      </button>
                    )
                  })}
                </div>
              </section>

              <div className="grid gap-6 sm:grid-cols-2">
                <section>
                  <h3 className={sectionLabel}>Team members</h3>
                  <div className={`inline-flex h-9 items-stretch overflow-hidden rounded-[5px] border bg-white ${tooFewSeats ? 'border-danger-300' : 'border-mist-300'} focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-600/15`}>
                    <button type="button" aria-label="Fewer seats" disabled={seats <= members}
                      onClick={() => setSeatCount(Math.max(members, seats - 1))}
                      className="w-9 text-lg text-mist-700 hover:bg-mist-25 disabled:cursor-not-allowed disabled:text-mist-300">−</button>
                    <input type="text" inputMode="numeric" pattern="[0-9]*" value={seatText} aria-label="Paid team member seats"
                      onChange={(e) => onSeatInput(e.target.value)}
                      onKeyDown={(e) => { if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) e.preventDefault() }}
                      onBlur={() => setSeatCount(Math.max(members, seats))}
                      className="w-16 border-x border-mist-200 text-center font-mono text-[15px] font-semibold text-ink-950 outline-none" />
                    <button type="button" aria-label="More seats" disabled={seats >= MAX_SEATS}
                      onClick={() => setSeatCount(Math.min(MAX_SEATS, seats + 1))}
                      className="w-9 text-lg text-mist-700 hover:bg-mist-25 disabled:cursor-not-allowed disabled:text-mist-300">+</button>
                  </div>
                  <p className="m-0 mt-2 text-[12.5px] leading-snug text-mist-600">
                    {formatMoney(seatPrice, currency)} per member / {yearly ? 'year' : 'month'}. The owner is free.
                    {members > 0 ? ` You have ${members} team member${members === 1 ? '' : 's'} now.` : ''}
                  </p>
                  {tooFewSeats && <p className="m-0 mt-1 text-[12.5px] font-medium text-danger-600">You need at least {members} seat{members === 1 ? '' : 's'} for your current team.</p>}
                </section>
                <section>
                  <h3 className={sectionLabel}>Billing cycle</h3>
                  <Segmented
                    options={[{ value: 'MONTHLY', label: 'Monthly' }, { value: 'YEARLY', label: 'Yearly' }]}
                    value={interval}
                    onChange={(v) => { setPreview(null); setInterval(v) }}
                  />
                  {quote.saving > 0 && <p className="m-0 mt-2 text-[12.5px] font-medium text-success-600">Yearly saves {formatMoney(quote.saving, currency)} a year.</p>}
                </section>
              </div>

              {hasSubscription && canManage && (
                <section>
                  <h3 className={sectionLabel}>Payment card</h3>
                  <PaymentCard compact />
                </section>
              )}
            </div>

            {/* ── summary ── */}
            <aside className="flex flex-col border-t border-mist-200 bg-mist-25 px-5 py-5 md:border-l md:border-t-0">
              <h3 className={sectionLabel}>Your plan</h3>
              <ul className="m-0 list-none divide-y divide-mist-200 p-0">
                {quote.lines.map((l) => (
                  <li key={l.key} className="flex items-start justify-between gap-3 py-2.5 text-[13.5px]">
                    <span className="min-w-0">
                      <span className="block font-medium text-ink-950">{l.name}</span>
                      <span className="block text-[12px] text-mist-500">{l.note}</span>
                    </span>
                    <span className="shrink-0 font-mono font-semibold text-ink-950">{formatMoney(l.amount, currency)}</span>
                  </li>
                ))}
                {quote.lines.length === 0 && <li className="py-2.5 text-[13px] text-mist-600">Choose at least one module.</li>}
              </ul>
              <div className="mt-2 border-t border-mist-300 pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-medium text-mist-700">Total</span>
                  <span className="font-mono text-[26px] font-semibold tracking-[-0.03em] text-ink-950">
                    {formatMoney(quote.total, currency)}<span className="font-sans text-[13px] font-normal text-mist-500">/{per}</span>
                  </span>
                </div>
                {!hasSubscription && <p className="m-0 mt-1 text-[12.5px] text-mist-600">Charged today, then every {yearly ? 'year' : 'month'}.</p>}
              </div>

              {preview && (
                <div className="mt-4 rounded-[5px] border border-mist-200 bg-white p-3 text-[12.5px]">
                  <p className="m-0 font-semibold text-ink-950">
                    {preview.timing === 'IMMEDIATE'
                      ? `Due now: ${formatMoney(preview.amountDueNow.amount, preview.amountDueNow.currency)}`
                      : `Takes effect ${formatDate(preview.effectiveAt)} — nothing charged now`}
                  </p>
                  {preview.lines?.length > 0 && (
                    <ul className="m-0 mt-2 list-none space-y-1 p-0 text-mist-700">
                      {preview.lines.map((l, i) => (
                        <li key={i} className="flex justify-between gap-2"><span className="min-w-0">{l.description}</span><span className="shrink-0 font-mono">{formatMoney(l.amount.amount, l.amount.currency)}</span></li>
                      ))}
                    </ul>
                  )}
                  <p className="m-0 mt-2 text-mist-600">Next invoice: {formatMoney(preview.nextInvoiceAmount.amount, preview.nextInvoiceAmount.currency)}{preview.nextInvoiceAt ? ` on ${formatDate(preview.nextInvoiceAt)}` : ''}</p>
                </div>
              )}
              {done && (
                <div className="mt-4 rounded-[5px] border border-brand-100 bg-brand-50 p-3 text-[12.5px] text-brand-800">
                  {done.text} {done.url && <a href={done.url} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">Complete payment</a>}
                </div>
              )}
              {error && <p role="alert" className="m-0 mt-3 rounded-[5px] border border-danger-200 bg-danger-50 px-3 py-2 text-[12.5px] font-medium text-danger-600">{error}</p>}

              <div className="mt-auto space-y-2 pt-5">
                {!canManage ? (
                  <p className="m-0 text-[12.5px] text-mist-600">Only the practice owner or an admin can change the plan.</p>
                ) : !hasSubscription ? (
                  <Button size="lg" className="w-full" disabled={busy || modules.length === 0 || tooFewSeats} onClick={startCheckout}>
                    {busy ? 'Opening secure checkout…' : 'Continue to secure checkout'}
                  </Button>
                ) : preview ? (
                  <Button size="lg" className="w-full" disabled={busy} onClick={confirmChange}>
                    {busy ? 'Applying…' : preview.timing === 'IMMEDIATE' && preview.amountDueNow.amount > 0 ? `Confirm and pay ${formatMoney(preview.amountDueNow.amount, preview.amountDueNow.currency)}` : 'Confirm change'}
                  </Button>
                ) : (
                  <Button size="lg" className="w-full" disabled={busy || !changed || modules.length === 0 || tooFewSeats} onClick={runPreview}>
                    {busy ? 'Calculating…' : changed ? 'Preview change' : 'This is your current plan'}
                  </Button>
                )}
                <Button variant="secondary" className="w-full" onClick={onClose}>Close</Button>
                <p className="m-0 flex items-center justify-center gap-1.5 pt-1 text-[12px] text-mist-500">
                  <Icon name="lock" className="h-3 w-3" /> Payments are processed securely by Stripe.
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * The plan the subscription will have after the next renewal: today's plan with any booked change
 * applied (modules leaving are SCHEDULED_REMOVAL, new or changed lines are SCHEDULED_ADD).
 */
function plannedFrom(sub) {
  const items = sub.items || []
  const added = items.filter((i) => i.status === 'SCHEDULED_ADD')
  const modules = [...new Set(items
    .filter((i) => i.key !== 'seat' && (i.status === 'ACTIVE' || i.status === 'SCHEDULED_ADD'))
    .map((i) => i.key))]
  const bookedSeat = added.find((i) => i.key === 'seat')
  const activeSeat = items.find((i) => i.key === 'seat' && i.status === 'ACTIVE')
  const seats = bookedSeat ? bookedSeat.quantity : activeSeat ? activeSeat.quantity : 0
  return { modules, seats, interval: sub.scheduledInterval || sub.interval || 'MONTHLY' }
}
