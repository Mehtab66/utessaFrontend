import { useState } from 'react'
import {
  Alert, Button, Card, Empty, INPUT, Loading, Modal, PageHeader, Pill, useAsync, useToast,
} from '../crm/ui'
import Select from '../../shared/ui/Select'
import { pm } from './projectsApi'
import { todayIso } from './pmShared'

export default function HandoversPage() {
  const { data, loading, error, reload } = useAsync(() => pm.handovers(), [])
  const meta = useAsync(() => pm.meta(), [])
  const queues = useAsync(() => pm.queues(), [])
  const [toastNode, toast] = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ toUserId: '', toQueueId: '', notes: '', shiftDate: todayIso() })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(null)

  async function create() {
    setSaving(true)
    setErr('')
    try {
      await pm.createHandover({
        toUserId: form.toUserId || null,
        toQueueId: form.toQueueId || null,
        notes: form.notes || null,
        shiftDate: form.shiftDate,
      })
      setOpen(false)
      toast('Handover sent')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not create handover.')
    } finally {
      setSaving(false)
    }
  }

  async function ack(id) {
    setBusy(id)
    try {
      await pm.acknowledgeHandover(id)
      toast('Acknowledged')
      reload()
    } catch (e) {
      toast(e.message || 'Could not acknowledge.', 'error')
    } finally {
      setBusy(null)
    }
  }

  const pending = (data || []).filter((h) => !h.acknowledgedAt && h.canAcknowledge)

  return (
    <div>
      <PageHeader
        title="Shift handover"
        subtitle="Pass open work to the next person or queue. Summaries list task titles only — never patient details."
        actions={<Button onClick={() => setOpen(true)}>Start handover</Button>}
      />
      <Alert>{error}</Alert>
      {pending.length > 0 && (
        <Card title="Waiting for you" className="mb-4">
          <ul className="m-0 list-none space-y-3 p-0">
            {pending.map((h) => (
              <li key={h.id} className="flex items-start justify-between gap-3 border-b border-mist-100 pb-3 text-[13px]">
                <div>
                  <b className="text-ink-950">{h.fromName}</b>
                  <span className="text-mist-600"> · {h.shiftDate} · {h.openTaskCount} open task(s)</span>
                  <pre className="mt-2 whitespace-pre-wrap rounded-[5px] bg-mist-50 p-2 text-[12.5px] text-mist-700">{h.summary}</pre>
                </div>
                <Button size="sm" disabled={busy === h.id} onClick={() => ack(h.id)}>Acknowledge</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {loading && !data ? <Loading /> : !data?.length ? (
        <Empty title="No handovers yet" action={<Button onClick={() => setOpen(true)}>Start handover</Button>} />
      ) : (
        <Card title="Recent">
          <ul className="m-0 list-none space-y-2 p-0">
            {data.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
                <span>
                  <b className="text-ink-950">{h.fromName}</b>
                  <span className="text-mist-600"> → {h.toName || h.toQueueName || '—'}</span>
                  <span className="ml-2 text-mist-500">{h.shiftDate}</span>
                </span>
                <Pill tone={h.acknowledgedAt ? 'green' : 'amber'}>{h.acknowledgedAt ? 'Acknowledged' : 'Pending'}</Pill>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Start shift handover" footer={(
        <>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={saving || (!form.toUserId && !form.toQueueId)} onClick={create}>{saving ? 'Sending…' : 'Send handover'}</Button>
        </>
      )}
      >
        <Alert>{err}</Alert>
        <label className="mb-3 block text-[12.5px] font-semibold text-navy">
          To person
          <Select className={INPUT} value={form.toUserId} onChange={(e) => setForm((f) => ({ ...f, toUserId: e.target.value, toQueueId: '' }))}>
            <option value="">—</option>
            {(meta.data?.people || []).map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
          </Select>
        </label>
        <label className="mb-3 block text-[12.5px] font-semibold text-navy">
          Or queue
          <Select className={INPUT} value={form.toQueueId} onChange={(e) => setForm((f) => ({ ...f, toQueueId: e.target.value, toUserId: '' }))}>
            <option value="">—</option>
            {(queues.data || []).filter((q) => q.active).map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}
          </Select>
        </label>
        <label className="mb-3 block text-[12.5px] font-semibold text-navy">
          Shift date
          <input type="date" className={INPUT} value={form.shiftDate} onChange={(e) => setForm((f) => ({ ...f, shiftDate: e.target.value }))} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Notes
          <textarea className={INPUT} rows={3} value={form.notes} placeholder="No patient details" onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </label>
      </Modal>
      {toastNode}
    </div>
  )
}
