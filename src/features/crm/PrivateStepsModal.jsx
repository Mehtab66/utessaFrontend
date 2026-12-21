import { useState } from 'react'
import { crm } from './crmApi'
import { Alert, Button, INPUT, Modal } from './ui'

let nextKey = 0
const row = (s) => ({ key: ++nextKey, id: null, name: '', dueDays: '', used: 0, ...s, ...(s && { dueDays: s.dueDays ?? '' }) })

/** Owners and admins name the practice's own steps for incoming referrals. */
export function PrivateStepsModal({ steps, onClose, onSaved }) {
  const [rows, setRows] = useState(() => (steps.length ? steps.map(row) : [row()]))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const change = (key, patch) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const up = (i) => setRows((list) => list.map((r, n) => (n === i - 1 ? list[i] : n === i ? list[i - 1] : r)))
  const gone = steps.filter((s) => s.used > 0 && !rows.some((r) => r.id === s.id))

  async function save() {
    setBusy(true)
    setError('')
    try {
      const filled = rows.filter((r) => r.id || r.name.trim() || r.dueDays !== '')
      await crm.saveReferralPrivateSteps(filled.map((r) => ({ id: r.id, name: r.name, dueDays: r.dueDays === '' ? null : Number(r.dueDays) })))
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      size="md"
      title="Private steps"
      subtitle="Your own steps for incoming referrals. Only your team sees them."
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <Alert>{error}</Alert>
      <ul className="m-0 list-none space-y-3 p-0">
        {rows.map((r, i) => (
          <li key={r.key} className="flex flex-wrap items-end gap-2">
            <label className="min-w-[180px] flex-1 text-[12.5px] font-semibold text-navy">
              Step name
              <input className={INPUT} value={r.name} maxLength={60} placeholder="For example: Waiting for MRI" onChange={(e) => change(r.key, { name: e.target.value })} />
            </label>
            <label className="w-[110px] text-[12.5px] font-semibold text-navy">
              Late after
              <input className={INPUT} type="number" min={1} max={60} value={r.dueDays} placeholder="Days" onChange={(e) => change(r.key, { dueDays: e.target.value })} />
            </label>
            <span className="flex gap-1 pb-1">
              <Button size="sm" variant="ghost" disabled={i === 0} aria-label={`Move ${r.name || 'step'} up`} onClick={() => up(i)}>Up</Button>
              <Button size="sm" variant="ghost" aria-label={`Remove ${r.name || 'step'}`} onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}>Remove</Button>
            </span>
          </li>
        ))}
      </ul>
      <Button size="sm" variant="secondary" className="mt-3" disabled={rows.length >= 20} onClick={() => setRows((list) => [...list, row()])}>Add step</Button>
      <p className="m-0 mt-4 text-[13px] text-mist-700">“Late after” is in business days. Leave it empty to keep the normal date. A private step ends when the status of the referral changes.</p>
      {gone.length > 0 && (
        <div className="mt-3"><Alert tone="warn">{`Referrals on a step you remove go back to the normal next step: ${gone.map((s) => `${s.name} (${s.used})`).join(', ')}.`}</Alert></div>
      )}
    </Modal>
  )
}
