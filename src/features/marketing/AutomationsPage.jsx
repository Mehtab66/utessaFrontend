import { useEffect, useState } from 'react'
import {
  Alert, Button, DataTable, Modal, PageHeader, Segmented, SidePanel, bulkResult, deleteAction, fmtDateTime, useAsync, useDebounced, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { mkt } from './marketingApi'
import { CHANNELS, INPUT, IssueList, LABEL, MERGE_HELP, PURPOSES, SendStatus, channelLabel, purposeLabel } from './mktShared'

export const TRIGGERS = [
  { value: 'LEAD_NOT_BOOKED', label: 'Lead not booked', days: 'days after the lead came in', hint: 'New leads with no visit booked yet.' },
  { value: 'NO_VISIT', label: 'No visit in a while', days: 'days after the last visit', hint: 'Patients whose last completed visit was this long ago and nothing is booked.' },
  { value: 'AFTER_VISIT', label: 'After a visit', days: 'days after a completed visit', hint: 'Thank-you notes or review requests.' },
  { value: 'BIRTHDAY', label: 'Birthday', days: null, hint: 'On the birthday. Counts as marketing.' },
]

const ruleText = (a) => {
  const t = TRIGGERS.find((x) => x.value === a.triggerType)
  return t ? (t.days ? `${t.label} · ${a.triggerDays} ${t.days}` : t.label) : a.triggerType
}

/** One message, or a review request, when a rule matches. Each person gets it once per occasion. */
export default function AutomationsPage() {
  const { data, loading, error, reload } = useAsync(() => mkt.automations(), [])
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [toast, showToast] = useToast()

  const columns = [
    { key: 'name', label: 'Automation', locked: true, render: (a) => <span className="font-semibold">{a.name}</span> },
    { key: 'rule', label: 'When', sortable: false, render: ruleText },
    { key: 'action', label: 'Sends', render: (a) => `${a.action === 'REVIEW' ? 'Review request' : purposeLabel(a.purpose) + ' message'} by ${channelLabel(a.channel).toLowerCase()}` },
    { key: 'active', label: 'Status', tone: (a) => (a.active ? 'green' : 'gray'), render: (a) => (a.active ? 'On' : 'Off') },
    { key: 'sent', label: 'Sent', align: 'right' },
    { key: 'skipped', label: 'Skipped', align: 'right' },
    { key: 'lastRunAt', label: 'Last run', render: (a) => fmtDateTime(a.lastRunAt) || '—' },
  ]

  const toggle = async (a, on) => {
    try {
      await mkt.saveAutomation(a.id, { ...a, active: on })
      showToast(on ? 'Turned on. It checks every few minutes.' : 'Turned off.')
      reload()
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  return (
    <div>
      {toast}
      <PageHeader
        title="Automations"
        subtitle="Send one message when something happens, like a lead not booking or a patient overdue for a visit. Consent, opt-outs and quiet hours always apply."
        actions={<Button onClick={() => setEditing({})}><Icon name="plus" className="h-4 w-4" /> New automation</Button>}
      />
      <Alert>{error}</Alert>
      <DataTable
        columns={columns}
        rows={data || []}
        loading={loading}
        empty="No automations yet. A good first one: nudge leads who haven’t booked after 3 days."
        onRowClick={setViewing}
        actions={(sel) => [
          sel.length === 1 && { label: 'Edit', onClick: () => setEditing(sel[0]) },
          sel.length === 1 && { label: 'Who matches now', onClick: () => setViewing(sel[0]) },
          sel.length === 1 && !sel[0].active && { label: 'Turn on', tone: 'primary', onClick: () => toggle(sel[0], true) },
          sel.length === 1 && sel[0].active && { label: 'Turn off', onClick: () => toggle(sel[0], false) },
          deleteAction(sel, {
            one: 'automation', many: 'automations', message: 'Messages already sent stay in the history.',
            remove: (a) => mkt.deleteAutomation(a.id),
            after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : 'ok'); reload() },
          }),
        ]}
      />
      <AutomationEditor automation={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); showToast('Saved.'); reload() }} />
      <AutomationPanel automation={viewing} onClose={() => setViewing(null)} onRan={(msg) => { showToast(msg); reload() }} />
    </div>
  )
}

function AutomationEditor({ automation, onClose, onSaved }) {
  const open = Boolean(automation)
  const [form, setForm] = useState({})
  const [check, setCheck] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    setForm({
      name: automation.name || '', triggerType: automation.triggerType || 'LEAD_NOT_BOOKED', triggerDays: automation.triggerDays ?? 3,
      action: automation.action || 'MESSAGE', channel: automation.channel || 'SMS', purpose: automation.purpose || 'CARE',
      subject: automation.subject || '', body: automation.body || '', active: automation.active || false,
    })
    setError('')
  }, [open, automation])
  const key = useDebounced(`${form.channel}|${form.purpose}|${form.subject}|${form.body}`, 400)
  useEffect(() => {
    if (!open || !form.body || form.action === 'REVIEW') { setCheck(null); return }
    mkt.checkContent(form).then(setCheck).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open, form.action])
  if (!open || !Object.keys(form).length) return null
  const set = (k, v) => setForm((f) => {
    const next = { ...f, [k]: v }
    if (k === 'triggerType' && v === 'BIRTHDAY') next.purpose = 'MARKETING'
    if (k === 'triggerType' && v !== 'AFTER_VISIT') next.action = 'MESSAGE'
    return next
  })
  const trig = TRIGGERS.find((t) => t.value === form.triggerType)
  return (
    <Modal open size="lg" title={automation.id ? 'Edit automation' : 'New automation'} onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <label className="mr-auto flex items-center gap-2 text-[13px] font-semibold text-navy">
            <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} /> Turn on now
          </label>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={async () => { try { await mkt.saveAutomation(automation.id, { ...form, triggerDays: Number(form.triggerDays) || 0 }); onSaved() } catch (e) { setError(e.message) } }}>Save</Button>
        </>
      }>
      <div className="space-y-4">
        <label className={LABEL}>Name<input className={INPUT} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Nudge new leads" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>When
            <select className={INPUT} value={form.triggerType} onChange={(e) => set('triggerType', e.target.value)}>
              {TRIGGERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <span className="mt-1 block text-[11.5px] font-normal text-mist-500">{trig?.hint}</span>
          </label>
          {trig?.days && (
            <label className={LABEL}>How many {trig.days}
              <input className={INPUT} type="number" min={0} max={1095} value={form.triggerDays} onChange={(e) => set('triggerDays', e.target.value)} />
            </label>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <Segmented options={CHANNELS} value={form.channel} onChange={(v) => set('channel', v)} />
          {form.triggerType === 'AFTER_VISIT' && (
            <Segmented options={[{ value: 'MESSAGE', label: 'Send a message' }, { value: 'REVIEW', label: 'Ask for a review' }]} value={form.action} onChange={(v) => set('action', v)} />
          )}
          {form.action === 'MESSAGE' && form.triggerType !== 'BIRTHDAY' && (
            <Segmented options={PURPOSES.map((p) => ({ value: p.value, label: p.label }))} value={form.purpose} onChange={(v) => set('purpose', v)} />
          )}
        </div>
        {form.action === 'REVIEW' ? (
          <p className="m-0 rounded-[5px] bg-mist-25 p-3 text-[13px] text-mist-700">Uses the standard review request with your public review link. Patients asked in the last 90 days are skipped.</p>
        ) : (
          <>
            {form.channel === 'EMAIL' && <label className={LABEL}>Subject<input className={INPUT} value={form.subject} onChange={(e) => set('subject', e.target.value)} /></label>}
            <label className={LABEL}>Message
              <textarea className={INPUT} rows={5} value={form.body} onChange={(e) => set('body', e.target.value)} />
              <span className="mt-1 block text-[11.5px] font-normal text-mist-500">{MERGE_HELP}</span>
            </label>
            {check?.preview && <div className="whitespace-pre-wrap rounded-[5px] bg-brand-50 p-3 text-[13px] text-navy">{check.preview}</div>}
            <IssueList issues={check?.issues} />
          </>
        )}
        <p className="m-0 text-[12px] text-mist-600">When first turned on, it only looks back 30 days past the start, so old records are not messaged all at once.</p>
      </div>
    </Modal>
  )
}

function AutomationPanel({ automation, onClose, onRan }) {
  const [preview, setPreview] = useState(null)
  const [runs, setRuns] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = (a) => {
    setError('')
    Promise.all([mkt.previewAutomation(a.id), mkt.automationRuns(a.id)]).then(([p, r]) => { setPreview(p); setRuns(r) }).catch((e) => setError(e.message))
  }
  useEffect(() => { if (automation) { setPreview(null); load(automation) } }, [automation])
  if (!automation) return null
  return (
    <SidePanel open title={automation.name} subtitle={ruleText(automation)} onClose={onClose}
      footer={automation.active && preview?.eligible > 0 && (
        <Button disabled={busy} onClick={async () => {
          setBusy(true)
          try { const r = await mkt.runAutomation(automation.id); onRan(`${r.sent} sent, ${r.skipped} skipped.`); load(automation) } catch (e) { setError(e.message) } finally { setBusy(false) }
        }}>Run now for {preview.eligible}</Button>
      )}>
      <Alert>{error}</Alert>
      {!automation.active && <Alert tone="warn">This automation is off. Turn it on to start sending.</Alert>}
      <h3 className="m-0 mb-2 text-[13px] font-semibold text-ink-950">Matches right now {preview && `(${preview.matches}, ${preview.eligible} can get it)`}</h3>
      <div className="mb-5 max-h-64 overflow-y-auto rounded-[5px] border border-mist-200">
        {preview?.rows.length === 0 && <p className="m-0 px-3 py-3 text-[13px] text-mist-500">Nobody matches right now.</p>}
        {preview?.rows.map((r) => (
          <div key={r.patientId} className="flex items-center justify-between gap-2 border-b border-mist-100 px-3 py-2 text-[13px] last:border-0">
            <b>{r.name}</b><span className="flex items-center gap-2">{r.reason && <span className="text-[12px] text-mist-600">{r.reason}</span>}<SendStatus value={r.status} /></span>
          </div>
        ))}
      </div>
      <h3 className="m-0 mb-2 text-[13px] font-semibold text-ink-950">History</h3>
      <div className="rounded-[5px] border border-mist-200">
        {runs.length === 0 && <p className="m-0 px-3 py-3 text-[13px] text-mist-500">Nothing sent yet.</p>}
        {runs.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-2 border-b border-mist-100 px-3 py-2 text-[13px] last:border-0">
            <span><b>{r.name}</b> <span className="text-[12px] text-mist-500">{fmtDateTime(r.createdAt)}</span></span>
            <span className="flex items-center gap-2">{r.skipReason && <span className="text-[12px] text-mist-600">{r.skipReason}</span>}<SendStatus value={r.status} /></span>
          </div>
        ))}
      </div>
    </SidePanel>
  )
}
