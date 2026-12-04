import { useEffect, useRef, useState } from 'react'
import { Button } from '../crm/ui'
import { billing, newIdempotencyKey } from './billingApi'

const BRANDS = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  discover: 'Discover',
  diners: 'Diners Club',
  jcb: 'JCB',
  unionpay: 'UnionPay',
}

export function brandName(brand) {
  return BRANDS[String(brand || '').toLowerCase()] || (brand ? brand[0].toUpperCase() + brand.slice(1) : 'Card')
}

function expired(card) {
  if (!card?.expYear || !card?.expMonth) return false
  const now = new Date()
  return card.expYear < now.getFullYear() || (card.expYear === now.getFullYear() && card.expMonth < now.getMonth() + 1)
}

/**
 * The saved card (brand, last 4, expiry) with a "Change card" button. The new card is typed on
 * Stripe's own page; Stripe sends the user back to /app/billing?card=updated, which confirms it.
 * `compact` is the one-row version used inside the plans dialog.
 */
export default function PaymentCard({ compact = false, reloadKey = 0 }) {
  const [card, setCard] = useState(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const keyRef = useRef(null)

  useEffect(() => {
    let alive = true
    billing.paymentMethod()
      .then((r) => alive && setCard(r.card || null))
      .catch((err) => alive && (setCard(null), setError(err.message)))
    return () => {
      alive = false
    }
  }, [reloadKey])

  async function change() {
    setBusy(true)
    setError('')
    keyRef.current = keyRef.current || newIdempotencyKey()
    try {
      const res = await billing.startCardUpdate(keyRef.current)
      window.location.assign(res.url)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const old = expired(card)
  const summary = card === undefined
    ? <span className="text-mist-500">Loading card…</span>
    : card
      ? (
        <span className="min-w-0">
          <span className="font-semibold text-ink-950">{brandName(card.brand)}</span>
          <span className="ml-1.5 font-mono text-ink-800">•••• {card.last4}</span>
          <span className={`ml-2 text-[12.5px] ${old ? 'font-semibold text-danger-600' : 'text-mist-600'}`}>
            {old ? 'Expired' : 'Expires'} {String(card.expMonth).padStart(2, '0')}/{String(card.expYear).slice(-2)}
          </span>
        </span>
      )
      : <span className="text-mist-600">No card saved yet.</span>

  const button = (
    <Button size="sm" variant="secondary" disabled={busy || card === undefined} onClick={change}>
      {busy ? 'Opening Stripe…' : card === null ? 'Add card' : 'Change card'}
    </Button>
  )

  if (compact) {
    return (
      <div>
        <div className="flex items-center justify-between gap-3 rounded-[5px] border border-mist-200 bg-white px-3.5 py-2.5 text-[13.5px]">
          {summary}
          {button}
        </div>
        {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-medium text-danger-600">{error}</p>}
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-[13.5px]">
        {summary}
        {button}
      </div>
      <p className="m-0 mt-2 text-[12.5px] text-mist-600">
        Your next payment is taken from this card. You enter the new card on Stripe's secure page — Utessa never sees the full number.
      </p>
      {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-medium text-danger-600">{error}</p>}
    </div>
  )
}
