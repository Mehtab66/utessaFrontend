import { useState } from 'react'
import { api } from '../../shared/api/client'
import { Alert, Button, ConfirmModal, DataTable, INPUT, Loading, Modal, useAsync, useToast } from '../crm/ui'
import { MODULE_INFO } from '../billing/billingApi'
import { PageHeader, Panel, StatusPill } from './ui'

const BASE = '/api/v1/platform/suggestions'
const LABEL = 'block text-[12.5px] font-semibold text-navy'
const COLUMNS = [
  {
    key: 'name',
    label: 'Email',
    render: (r) => (
      <div className="min-w-[220px]">
        <p className="m-0 font-semibold">{r.name}</p>
        <p className="m-0 mt-0.5 text-[12.5px] text-mist-700">{r.text.subject}</p>
      </div>
    ),
  },
  { key: 'paused', label: 'Status', nowrap: true, render: (r) => <StatusPill tone={r.paused ? 'warn' : 'ok'}>{r.paused ? 'Paused' : 'On'}</StatusPill> },
  { key: 'changed', label: 'Wording', nowrap: true, render: (r) => (r.changed ? 'Changed' : 'Standard') },
  { key: 'sent', label: 'Sent', align: 'right', render: (r) => String(r.sent) },
  { key: 'clicked', label: 'Clicked', align: 'right', render: (r) => String(r.clicked) },
  { key: 'bought', label: 'Bought within 30 days', align: 'right', nowrap: true, render: (r) => String(r.bought) },
]

/** The emails that tell practice owners about modules they do not have: wording, pauses and results. */
export default function SuggestionsPage() {
  const [toastNode, toast] = useToast()
  const { data, loading, error, reload } = useAsync(() => api(BASE), [])
  const [editing, setEditing] = useState(null)
  const [pausing, setPausing] = useState(false)

  const saveSetup = async (body, done) => {
    await api(BASE, { method: 'PUT', body })
    await reload()
    toast(done)
  }
  const pause = async (rows, paused) => {
    try {
      for (const r of rows) await api(`${BASE}/${r.kind}`, { method: 'PUT', body: { ...r.text, paused } })
      toast(paused ? 'Paused.' : 'Resumed.')
    } catch (e) {
      toast(e.message, 'error')
    }
    await reload()
  }

  if (loading && !data) return <Loading />
  if (!data) return <Alert>{error}</Alert>
  const state = data.paused ? ['warn', 'Paused'] : data.mailingAddress ? ['ok', 'On'] : ['warn', 'Not sending: no mailing address']
  return (
    <div>
      <PageHeader
        title="Suggestion emails"
        subtitle="One email at a time to a practice owner about a module they do not have. Sent Tuesday to Thursday from 10:00, at most one every 14 days, never on a US holiday."
        right={`${data.unsubscribed} unsubscribed or not reachable`}
      />
      <Setup key={`${data.mailingAddress}`} data={data} state={state} onSave={saveSetup} onPause={() => setPausing(true)} />
      <DataTable
        columns={COLUMNS}
        rows={data.emails.map((r) => ({ ...r, id: r.kind }))}
        onRowClick={setEditing}
        actions={(sel) => [
          sel.length === 1 && { label: 'Edit', onClick: () => setEditing(sel[0]) },
          sel.some((r) => !r.paused) && { label: 'Pause', onClick: () => pause(sel, true) },
          sel.some((r) => r.paused) && { label: 'Resume', onClick: () => pause(sel, false) },
        ].filter(Boolean)}
      />
      {editing && <Edit row={editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload(); toast('Saved.') }} />}
      <ConfirmModal
        open={pausing}
        title="Pause all suggestion emails?"
        message="No practice owner gets a suggestion until somebody resumes them. Billing emails and work alerts are not affected."
        confirmLabel="Pause"
        onClose={() => setPausing(false)}
        onConfirm={async () => { await saveSetup({ mailingAddress: data.mailingAddress, paused: true }, 'Paused.'); setPausing(false) }}
      />
      {toastNode}
    </div>
  )
}

function Setup({ data, state, onSave, onPause }) {
  const [address, setAddress] = useState(data.mailingAddress || '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function send(body, done) {
    setBusy(true)
    setError('')
    try {
      await onSave(body, done)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Sending" className="mb-6" right={<StatusPill tone={state[0]}>{state[1]}</StatusPill>}>
      <form onSubmit={(e) => { e.preventDefault(); send({ mailingAddress: address, paused: data.paused }, 'Saved.') }}>
        <Alert>{error}</Alert>
        <label className={LABEL}>Utessa mailing address
          <input className={INPUT} value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} placeholder="Company, street or PO box, city, state, ZIP" />
        </label>
        <p className="m-0 mt-1 text-[12.5px] text-mist-700">US law (CAN-SPAM) asks for a real mailing address in every advertising email. Nothing is sent without it.</p>
        <div className="mt-3 flex justify-end gap-2">
          {data.paused
            ? <Button type="button" variant="secondary" disabled={busy} onClick={() => send({ mailingAddress: data.mailingAddress, paused: false }, 'Resumed.')}>Resume all</Button>
            : <Button type="button" variant="secondary" disabled={busy} onClick={onPause}>Pause all</Button>}
          <Button type="submit" disabled={busy}>Save address</Button>
        </div>
      </form>
    </Panel>
  )
}

function Edit({ row, onClose, onSaved }) {
  const [text, setText] = useState(row.text)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const changed = JSON.stringify(text) !== JSON.stringify(row.standard)
  async function save() {
    setBusy(true)
    setError('')
    try {
      await api(`${BASE}/${row.kind}`, { method: 'PUT', body: { ...text, paused: row.paused } })
      await onSaved()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return (
    <Modal open size="lg" title={row.name} subtitle="Utessa adds the button, the unsubscribe link and the mailing address." onClose={onClose}
      footer={<>
        {changed && <Button variant="secondary" onClick={() => setText(row.standard)}>Use the standard wording</Button>}
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={busy} onClick={save}>Save</Button>
      </>}
    >
      <div className="space-y-4 text-sm text-brand-950">
        <Alert>{error}</Alert>
        <p className="m-0 text-mist-700">Utessa fills in the words in {'{ }'}. A line with a price is left out when the price can’t be read.</p>
        <label className={LABEL}>Subject<input className={INPUT} value={text.subject} onChange={(e) => setText({ ...text, subject: e.target.value })} /></label>
        <label className={LABEL}>Text<textarea className={INPUT} rows={11} value={text.body} onChange={(e) => setText({ ...text, body: e.target.value })} /></label>
        {text.firstLines && <p className="m-0 font-semibold">What {'{line}'} says, by the first module the practice bought</p>}
        {Object.entries(text.firstLines || {}).map(([k, v]) => (
          <label key={k} className={LABEL}>{MODULE_INFO[k]?.name || k}
            <textarea className={INPUT} rows={2} value={v} onChange={(e) => setText({ ...text, firstLines: { ...text.firstLines, [k]: e.target.value.replace(/\n/g, ' ') } })} />
          </label>
        ))}
      </div>
    </Modal>
  )
}
