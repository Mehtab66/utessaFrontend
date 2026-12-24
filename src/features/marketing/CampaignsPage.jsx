import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert, Button, Card, DataTable, DetailGrid, Modal, PageHeader, SearchInput, Segmented, Toolbar,
  bulkResult, deleteAction, fmtDate, fmtDateTime, useAsync, useDebounced, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { mkt } from './marketingApi'
import {
  CHANNELS, INPUT, IssueList, LABEL, MERGE_HELP, PURPOSES, SendStatus, campaignTone, channelLabel, fmtPct, purposeLabel,
} from './mktShared'

const STATUS_LABEL = { DRAFT: 'Draft', SCHEDULED: 'Scheduled', SENDING: 'Sending', SENT: 'Sent', CANCELLED: 'Stopped' }

/** Email and text campaigns: drafts, the pre-send check, sending and results. */
export default function CampaignsPage() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => mkt.campaigns(), [])
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('ALL')
  const [editing, setEditing] = useState(null)
  const [checking, setChecking] = useState(null)
  const [toast, showToast] = useToast()

  const rows = (data || []).filter((c) => (status === 'ALL' || c.status === status)
    && (!q || `${c.name} ${c.audienceName || ''}`.toLowerCase().includes(q.toLowerCase())))

  const columns = [
    { key: 'name', label: 'Campaign', locked: true, render: (c) => <span className="font-semibold">{c.name}</span> },
    { key: 'channel', label: 'Channel', render: (c) => channelLabel(c.channel) },
    { key: 'purpose', label: 'Type', render: (c) => purposeLabel(c.purpose) },
    { key: 'audienceName', label: 'Audience', render: (c) => c.audienceName || '—' },
    { key: 'status', label: 'Status', tone: (c) => campaignTone(c.status), render: (c) => STATUS_LABEL[c.status] || c.status },
    { key: 'sent', label: 'Sent', align: 'right', sortValue: (c) => c.stats.sent + c.stats.queued, render: (c) => c.stats.sent + c.stats.queued || '—' },
    { key: 'skipped', label: 'Skipped', align: 'right', sortValue: (c) => c.stats.skipped, render: (c) => c.stats.skipped || '—' },
    { key: 'booked', label: 'Booked visits', align: 'right', sortValue: (c) => c.stats.booked, render: (c) => c.stats.booked || '—' },
    { key: 'when', label: 'Sent / scheduled', sortValue: (c) => c.sentAt || c.scheduledAt || '', render: (c) => fmtDateTime(c.sentAt || c.scheduledAt) || '—' },
  ]

  return (
    <div>
      {toast}
      <PageHeader
        title="Campaigns"
        subtitle="Email and text messages to a group of patients or leads. Every send is checked against consent, opt-outs and quiet hours first."
        count={data ? `${data.length}` : null}
        actions={<Button onClick={() => setEditing({})}><Icon name="plus" className="h-4 w-4" /> New campaign</Button>}
      />
      <Alert>{error}</Alert>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search campaigns…" />
        <Segmented
          value={status}
          onChange={setStatus}
          options={[{ value: 'ALL', label: 'All' }, { value: 'DRAFT', label: 'Drafts' }, { value: 'SCHEDULED', label: 'Scheduled' }, { value: 'SENT', label: 'Sent' }]}
        />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        empty={data?.length ? 'No campaigns match.' : 'No campaigns yet. Start with an audience, then write your message.'}
        onRowClick={(c) => (c.status === 'DRAFT' ? setEditing(c) : navigate(`/app/email-campaigns/${c.id}`))}
        actions={(sel) => [
          sel.length === 1 && { label: sel[0].status === 'DRAFT' ? 'Edit' : 'Open results', onClick: () => (sel[0].status === 'DRAFT' ? setEditing(sel[0]) : navigate(`/app/email-campaigns/${sel[0].id}`)) },
          sel.length === 1 && sel[0].status === 'DRAFT' && { label: 'Check and send', tone: 'primary', onClick: () => setChecking(sel[0]) },
          sel.length === 1 && sel[0].status === 'SCHEDULED' && {
            label: 'Cancel schedule',
            onClick: async () => { await mkt.cancelCampaign(sel[0].id); showToast('Schedule cancelled. The campaign is a draft again.'); reload() },
          },
          sel.every((c) => c.status === 'DRAFT' || c.status === 'CANCELLED') && deleteAction(sel, {
            one: 'campaign', many: 'campaigns', message: 'Drafts are removed for good.',
            remove: (c) => mkt.deleteCampaign(c.id),
            after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : 'ok'); reload() },
          }),
        ]}
      />
      <CampaignEditor
        campaign={editing}
        onClose={() => setEditing(null)}
        onSaved={(c, next) => { setEditing(null); reload(); if (next) setChecking(c); else showToast('Draft saved.') }}
      />
      <SendCheckModal
        campaign={checking}
        onClose={() => setChecking(null)}
        onSent={(c) => { setChecking(null); reload(); showToast(c.status === 'SCHEDULED' ? 'Campaign scheduled.' : 'Campaign sent.'); if (c.status !== 'SCHEDULED') navigate(`/app/email-campaigns/${c.id}`) }}
      />
    </div>
  )
}

/** Write or change a draft. The message is checked as you type. */
export function CampaignEditor({ campaign, onClose, onSaved }) {
  const open = Boolean(campaign)
  const [form, setForm] = useState({})
  const [audiences, setAudiences] = useState([])
  const [templates, setTemplates] = useState([])
  const [check, setCheck] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm({
      name: campaign.name || '',
      channel: campaign.channel || 'SMS',
      purpose: campaign.purpose || 'CARE',
      audienceId: campaign.audienceId || '',
      subject: campaign.subject || '',
      body: campaign.body || '',
      attributionDays: campaign.attributionDays || 30,
    })
    setError('')
    setCheck(null)
    Promise.all([mkt.audiences(), mkt.templates()]).then(([a, t]) => { setAudiences(a); setTemplates(t) }).catch(() => {})
  }, [open, campaign])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const text = useDebounced(`${form.channel}|${form.purpose}|${form.subject}|${form.body}`, 400)
  useEffect(() => {
    if (!open || !form.body) { setCheck(null); return }
    let alive = true
    mkt.checkContent({ channel: form.channel, purpose: form.purpose, subject: form.subject, body: form.body })
      .then((r) => alive && setCheck(r)).catch(() => {})
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, open])

  if (!open || !Object.keys(form).length) return null
  const usable = templates.filter((t) => t.channel === form.channel)
  const audience = audiences.find((a) => a.id === form.audienceId)

  async function save(next) {
    setBusy(true)
    setError('')
    try {
      const saved = await mkt.saveCampaign(campaign.id, { ...form, audienceId: form.audienceId || null, attributionDays: Number(form.attributionDays) || 30 })
      onSaved(saved, next)
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      size="xl"
      title={campaign.id ? 'Edit campaign' : 'New campaign'}
      subtitle="Nothing is sent until you run the check and confirm."
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" disabled={busy} onClick={() => save(false)}>Save draft</Button>
          <Button disabled={busy} onClick={() => save(true)}>Save and check</Button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <label className={LABEL}>Campaign name
            <input className={INPUT} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="For example: Flu shot season" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className={`${LABEL} m-0 mb-1`}>Send by</p>
              <Segmented options={CHANNELS} value={form.channel} onChange={(v) => set('channel', v)} />
            </div>
            <label className={LABEL}>Audience
              <select className={INPUT} value={form.audienceId} onChange={(e) => set('audienceId', e.target.value)}>
                <option value="">Choose an audience…</option>
                {audiences.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.count})</option>)}
              </select>
            </label>
          </div>
          <fieldset className="m-0 border-0 p-0">
            <legend className={`${LABEL} mb-1`}>What kind of message is this?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PURPOSES.map((p) => (
                <label key={p.value} className={`flex cursor-pointer gap-2 rounded-[5px] border px-3 py-2.5 text-[13px] ${form.purpose === p.value ? 'border-brand-600 bg-brand-50' : 'border-mist-200'}`}>
                  <input type="radio" name="purpose" className="mt-0.5" checked={form.purpose === p.value} onChange={() => set('purpose', p.value)} />
                  <span>
                    <b className="block text-navy">{p.label}</b>
                    <span className="text-[12px] text-mist-600">{p.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {usable.length > 0 && (
            <label className={LABEL}>Start from a template
              <select className={INPUT} value="" onChange={(e) => {
                const t = usable.find((x) => x.id === e.target.value)
                if (t) setForm((f) => ({ ...f, subject: t.subject || f.subject, body: t.body, purpose: t.purpose }))
              }}>
                <option value="">Choose…</option>
                {usable.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
          {form.channel === 'EMAIL' && (
            <label className={LABEL}>Subject
              <input className={INPUT} value={form.subject} onChange={(e) => set('subject', e.target.value)} />
            </label>
          )}
          <label className={`${LABEL} mt-1`}>Message
            <textarea className={INPUT} rows={form.channel === 'EMAIL' ? 9 : 5} value={form.body} onChange={(e) => set('body', e.target.value)} />
            <span className="mt-1 block text-[11.5px] font-normal text-mist-500">
              {MERGE_HELP} {form.channel === 'SMS' ? 'Texts always start with your practice name and end with "Reply STOP to opt out."' : 'Emails always end with your address and an unsubscribe link.'}
            </span>
          </label>
          <label className={`${LABEL} max-w-xs`}>Count visits booked within (days)
            <input className={INPUT} type="number" min={1} max={180} value={form.attributionDays} onChange={(e) => set('attributionDays', e.target.value)} />
          </label>
        </div>
        <aside className="space-y-3">
          <Card title="Preview" bodyClassName="p-4">
            {check?.preview ? (
              <div className={`whitespace-pre-wrap rounded-[5px] p-3 text-[13px] ${form.channel === 'SMS' ? 'bg-brand-50 text-navy' : 'border border-mist-200 bg-white text-navy'}`}>
                {form.channel === 'EMAIL' && form.subject && <b className="mb-2 block">{form.subject}</b>}
                {check.preview}
              </div>
            ) : <p className="m-0 text-[13px] text-mist-500">Write a message to see it here.</p>}
            <IssueList issues={check?.issues} />
          </Card>
          {audience && (
            <p className="m-0 text-[12.5px] text-mist-600">
              {audience.count} people in “{audience.name}”. The check shows exactly who can get it and why others can’t.
            </p>
          )}
        </aside>
      </div>
    </Modal>
  )
}

/** Shows who will get the message and who won't (and why) before anything is sent. */
export function SendCheckModal({ campaign, onClose, onSent }) {
  const [res, setRes] = useState(null)
  const [error, setError] = useState('')
  const [when, setWhen] = useState('now')
  const [at, setAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState('SKIP')

  useEffect(() => {
    if (!campaign) return
    setRes(null)
    setError('')
    setWhen('now')
    mkt.checkCampaign(campaign.id).then(setRes).catch((e) => setError(e.message))
  }, [campaign])

  const rows = useMemo(() => (res?.rows || []).filter((r) => show === 'ALL' || r.status === show), [res, show])
  if (!campaign) return null
  const blocked = !res || res.blockers.length > 0

  async function go() {
    setBusy(true)
    setError('')
    try {
      const scheduledAt = when === 'later' && at ? new Date(at).toISOString() : null
      if (when === 'later' && !scheduledAt) throw new Error('Pick a date and time.')
      onSent(await mkt.sendCampaign(campaign.id, scheduledAt))
    } catch (e) {
      setError(e.message || 'Could not send.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      title={`Check before sending: ${campaign.name}`}
      subtitle={`${channelLabel(campaign.channel)} · ${purposeLabel(campaign.purpose)}`}
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[55%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Back</Button>
          <Button disabled={blocked || busy} onClick={go}>
            {when === 'later' ? 'Schedule' : (res ? `Send to ${res.willSend + res.willWait} ${res.willSend + res.willWait === 1 ? 'person' : 'people'}` : 'Send')}
          </Button>
        </>
      }
    >
      {!res && !error && <p className="text-[13px] text-mist-600">Checking everyone in the audience…</p>}
      {res && (
        <div className="space-y-4">
          {res.blockers.map((b) => <Alert key={b}>{b}</Alert>)}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['In audience', res.total], ['Will get it now', res.willSend], ['Wait for quiet hours', res.willWait], ['Skipped', res.skipped]].map(([l, v]) => (
              <div key={l} className="rounded-[5px] border border-mist-200 px-3 py-2.5">
                <div className="text-[12px] font-medium text-mist-600">{l}</div>
                <div className="font-mono text-[20px] font-semibold text-ink-950">{v}</div>
              </div>
            ))}
          </div>
          {res.reasons.length > 0 && (
            <Card title="Why some people are skipped" bodyClassName="p-0">
              <ul className="m-0 list-none p-0">
                {res.reasons.map((r) => (
                  <li key={r.reason} className="flex justify-between border-b border-mist-100 px-4 py-2 text-[13px] last:border-0">
                    <span>{r.reason}</span><b>{r.count}</b>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <IssueList issues={res.contentIssues} />
          {res.preview && (
            <div>
              <p className={`${LABEL} m-0 mb-1`}>What people will see</p>
              <div className="whitespace-pre-wrap rounded-[5px] bg-mist-25 p-3 text-[13px] text-navy">{res.preview}</div>
            </div>
          )}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className={`${LABEL} m-0`}>People</p>
              <Segmented value={show} onChange={setShow} options={[{ value: 'SKIP', label: 'Skipped' }, { value: 'SEND', label: 'Will send' }, { value: 'WAIT', label: 'Will wait' }, { value: 'ALL', label: 'All' }]} />
            </div>
            <div className="max-h-56 overflow-y-auto rounded-[5px] border border-mist-200">
              {rows.length === 0 && <p className="m-0 px-3 py-3 text-[13px] text-mist-500">Nobody here.</p>}
              {rows.map((r) => (
                <div key={r.patientId} className="flex items-center justify-between gap-2 border-b border-mist-100 px-3 py-2 text-[13px] last:border-0">
                  <span className="font-semibold">{r.name}</span>
                  <span className="flex items-center gap-2 text-mist-600">{r.reason && <span className="text-[12px]">{r.reason}</span>}<SendStatus value={r.status} /></span>
                </div>
              ))}
            </div>
          </div>
          {!blocked && (
            <div className="flex flex-wrap items-end gap-3 rounded-[5px] border border-mist-200 p-3">
              <Segmented value={when} onChange={setWhen} options={[{ value: 'now', label: 'Send now' }, { value: 'later', label: 'Schedule' }]} />
              {when === 'later' && <input className={`${INPUT} mt-0 max-w-xs`} type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />}
              <span className="text-[12px] text-mist-600">Texts outside 8 AM–9 PM in the patient’s time zone wait until morning.</span>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/** Results of one campaign: who got it, who was skipped and why, and visits booked afterwards. */
const withPct = (n, total) => (total ? `${n} (${fmtPct(n, total)})` : `${n}`)

export function CampaignDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => mkt.campaign(id), [id])
  const [show, setShow] = useState('ALL')
  const [toast, showToast] = useToast()
  const c = data?.campaign
  const s = c?.stats
  const rows = (data?.sends || []).filter((r) => show === 'ALL' || r.status === show || (show === 'SENT' && r.status === 'QUEUED'))

  const columns = [
    { key: 'name', label: 'Person', locked: true, render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'contact', label: 'Sent to', render: (r) => r.contact || '—' },
    { key: 'status', label: 'Result', tone: (r) => ({ SENT: 'green', QUEUED: 'amber', DEFERRED: 'amber', FAILED: 'red' }[r.status] || 'gray'), render: (r) => ({ SENT: 'Sent', QUEUED: 'Waiting for phone line', DEFERRED: 'Waiting (quiet hours)', FAILED: 'Failed', SKIPPED: 'Skipped' }[r.status] || r.status) },
    { key: 'reason', label: 'Why', render: (r) => r.skipReason || r.error || '—' },
    { key: 'sentAt', label: 'Sent', render: (r) => fmtDateTime(r.sentAt) || '—' },
    { key: 'booked', label: 'Booked a visit', render: (r) => (r.booked ? 'Yes' : '—') },
    { key: 'converted', label: 'Became a patient', render: (r) => (r.converted ? 'Yes' : '—') },
  ]

  return (
    <div>
      {toast}
      <button type="button" onClick={() => navigate('/app/email-campaigns')} className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline">
        <Icon name="arrowLeft" className="h-3.5 w-3.5" /> All campaigns
      </button>
      <Alert>{error}</Alert>
      {c && (
        <>
          <PageHeader
            title={c.name}
            subtitle={`${channelLabel(c.channel)} · ${purposeLabel(c.purpose)} · ${c.audienceName || 'No audience'} · by ${c.createdByName || '—'}`}
            actions={(c.status === 'SENT' && s.waiting > 0) || c.status === 'SCHEDULED' ? (
              <Button variant="danger" onClick={async () => {
                try { await mkt.cancelCampaign(c.id); showToast('Stopped.'); reload() } catch (e) { showToast(e.message, 'error') }
              }}>{c.status === 'SCHEDULED' ? 'Cancel schedule' : 'Stop waiting texts'}</Button>
            ) : null}
          />
          <div className="mb-5 grid gap-4 lg:grid-cols-[1fr_1fr]">
            <Card title="Delivery">
              <DetailGrid items={[
                ['Status', STATUS_LABEL[c.status]],
                ['Sent', c.sentAt ? fmtDateTime(c.sentAt) : c.scheduledAt ? `Scheduled for ${fmtDateTime(c.scheduledAt)}` : '—'],
                ['Delivered', `${s.sent + s.queued} of ${s.total}`],
                ['Waiting for quiet hours', s.waiting],
                ['Skipped (no consent, opted out…)', s.skipped],
                ['Failed', s.failed],
              ]} />
            </Card>
            <Card title={`Results within ${c.attributionDays} days`}>
              <DetailGrid items={[
                ['Booked a visit', withPct(s.booked, s.sent + s.queued)],
                ['Lead became a patient', s.converted],
                ['Opted out after this message', withPct(s.optOuts, s.sent + s.queued)],
                ['Created', fmtDate(c.createdAt)],
              ]} />
            </Card>
          </div>
          <Card title="Message" className="mb-5">
            {c.subject && <b className="mb-2 block text-[13.5px]">{c.subject}</b>}
            <p className="m-0 whitespace-pre-wrap text-[13.5px] text-navy">{c.body}</p>
          </Card>
          <Toolbar>
            <Segmented value={show} onChange={setShow} options={[{ value: 'ALL', label: 'Everyone' }, { value: 'SENT', label: 'Sent' }, { value: 'SKIPPED', label: 'Skipped' }, { value: 'DEFERRED', label: 'Waiting' }, { value: 'FAILED', label: 'Failed' }]} />
          </Toolbar>
        </>
      )}
      <DataTable columns={columns} rows={rows} loading={loading} empty="Nobody in this view." />
    </div>
  )
}
