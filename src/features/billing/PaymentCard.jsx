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

function expiryLabel(card) {
  if (!card?.expMonth || !card?.expYear) return ''
  return `${String(card.expMonth).padStart(2, '0')}/${String(card.expYear).slice(-2)}`
}

/**
 * Saved cards (brand, last 4, cardholder, expiry) with add, default, replace and remove.
 * Full card numbers and CVV are never shown; new cards are typed on Stripe's page.
 * `compact` is the one-row version used inside the plans dialog.
 */
export default function PaymentCard({ compact = false, reloadKey = 0 }) {
  const [cards, setCards] = useState(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [openingStripe, setOpeningStripe] = useState(false)
  const keyRef = useRef(null)

  useEffect(() => {
    const resetBusy = () => {
      setBusy(false)
      setOpeningStripe(false)
    }
    window.addEventListener('pageshow', resetBusy)
    return () => window.removeEventListener('pageshow', resetBusy)
  }, [])

  useEffect(() => {
    let alive = true
    setBusy(false)
    setOpeningStripe(false)
    const load = compact ? billing.paymentMethod().then((r) => (r.card ? [r.card] : [])) : billing.paymentMethods().then((r) => r.cards || [])
    load
      .then((list) => alive && setCards(list))
      .catch((err) => alive && (setCards([]), setError(err.message)))
    return () => {
      alive = false
    }
  }, [reloadKey, compact])

  async function openStripe(replacePaymentMethodId) {
    setBusy(true)
    setOpeningStripe(true)
    setError('')
    keyRef.current = keyRef.current || newIdempotencyKey()
    try {
      const res = await billing.startCardUpdate(keyRef.current, replacePaymentMethodId)
      window.location.assign(res.url)
    } catch (err) {
      setError(err.message)
      setBusy(false)
      setOpeningStripe(false)
    }
  }

  async function makeDefault(id) {
    setBusy(true)
    setError('')
    try {
      const res = await billing.makeDefaultCard(id, newIdempotencyKey())
      setCards(res.cards || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    if (!window.confirm('Remove this card?')) return
    setBusy(true)
    setError('')
    try {
      const res = await billing.removeCard(id, newIdempotencyKey())
      setCards(res.cards || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const card = cards?.[0] || null
  const old = expired(card)
  const summary = cards === undefined
    ? <span className="text-mist-500">Loading card…</span>
    : card
      ? (
        <span className="min-w-0">
          <span className="font-semibold text-ink-950">{brandName(card.brand)}</span>
          <span className="ml-1.5 font-mono text-ink-800">•••• {card.last4}</span>
          <span className={`ml-2 text-[12.5px] ${old ? 'font-semibold text-danger-600' : 'text-mist-600'}`}>
            {old ? 'Expired' : 'Expires'} {expiryLabel(card)}
          </span>
        </span>
      )
      : <span className="text-mist-600">No card saved yet.</span>

  if (compact) {
    return (
      <div>
        <div className="flex items-center justify-between gap-3 rounded-[5px] border border-mist-200 bg-white px-3.5 py-2.5 text-[13.5px]">
          {summary}
          <Button size="sm" variant="secondary" disabled={busy || cards === undefined} onClick={() => openStripe()}>
            {openingStripe ? 'Opening Stripe…' : card === null ? 'Add card' : 'Change card'}
          </Button>
        </div>
        {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-medium text-danger-600">{error}</p>}
      </div>
    )
  }

  return (
    <div>
      {cards === undefined && <p className="m-0 text-[13.5px] text-mist-500">Loading cards…</p>}
      {cards && cards.length === 0 && <p className="m-0 text-[13.5px] text-mist-600">No card saved yet.</p>}
      {cards && cards.length > 0 && (
        <ul className="m-0 list-none divide-y divide-mist-100 p-0">
          {cards.map((c) => {
            const stale = expired(c)
            return (
              <li key={c.id || c.last4} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13.5px]">
                <span className="min-w-0">
                  <span className="font-semibold text-ink-950">{brandName(c.brand)}</span>
                  <span className="ml-1.5 font-mono text-ink-800">•••• {c.last4}</span>
                  {c.defaultCard && <span className="ml-2 rounded-[4px] bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700">Default</span>}
                  <span className="mt-0.5 block text-[12.5px] text-mist-600">
                    {c.name ? `${c.name} · ` : ''}
                    <span className={stale ? 'font-semibold text-danger-600' : ''}>{stale ? 'Expired' : 'Expires'} {expiryLabel(c)}</span>
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {!c.defaultCard && (
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => makeDefault(c.id)}>Make default</Button>
                  )}
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => openStripe(c.id)}>Replace</Button>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(c.id)}>Remove</Button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-3">
        <Button size="sm" variant="secondary" disabled={busy || cards === undefined} onClick={() => openStripe()}>
          {openingStripe ? 'Opening Stripe…' : cards?.length ? 'Add another card' : 'Add card'}
        </Button>
      </div>
      <p className="m-0 mt-2 text-[12.5px] text-mist-600">
        The default card is charged for the next payment. You enter card details on Stripe's secure page — Utessa never sees the full number or CVV.
      </p>
      {error && <p role="alert" className="m-0 mt-1.5 text-[12.5px] font-medium text-danger-600">{error}</p>}
    </div>
  )
}
