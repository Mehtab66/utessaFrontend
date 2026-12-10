import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Button, Card, DataTable, PageHeader, SearchInput, Tabs, Toolbar, fmtDateTime, useAsync, useToast } from '../crm/ui'
import { mkt } from './marketingApi'
import { INPUT, LABEL } from './mktShared'

const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Puerto_Rico']
const HOURS = Array.from({ length: 14 }, (_, i) => i + 8)
const hourLabel = (h) => (h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`)

/** Marketing settings (sender, address, quiet hours, review link, consent wording) and the audit trail. */
export default function MarketingSettingsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'audit' ? 'audit' : 'settings'
  return (
    <div>
      <PageHeader title="Marketing settings" subtitle="What every message needs to meet the rules, and a record of every change." />
      <Tabs tabs={[{ value: 'settings', label: 'Settings' }, { value: 'audit', label: 'Audit trail' }]} value={tab} onChange={(v) => setParams(v === 'audit' ? { tab: v } : {})} />
      {tab === 'settings' ? <Settings /> : <Audit />}
    </div>
  )
}

function Settings() {
  const [form, setForm] = useState(null)
  const [meta, setMeta] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, showToast] = useToast()
  useEffect(() => {
    mkt.settings().then((s) => { setForm(s); setMeta(s) }).catch((e) => setError(e.message))
  }, [])
  if (!form) return <Alert>{error}</Alert>
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const ro = !meta.canEdit
  const input = (k, props = {}) => <input className={INPUT} disabled={ro} value={form[k] || ''} onChange={(e) => set(k, e.target.value)} {...props} />

  async function save() {
    setBusy(true)
    setError('')
    try {
      const s = await mkt.saveSettings(form)
      setForm(s)
      setMeta(s)
      showToast('Settings saved.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      {toast}
      <Alert>{error}</Alert>
      {ro && <Alert tone="warn">Only owners, admins and people with the marketing settings right can change these.</Alert>}
      {meta.missing.length > 0 && <Alert tone="warn">Still needed: {meta.missing.join('; ')}.</Alert>}
      <Card title="Sender" subtitle="How your practice appears in texts and emails.">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>Practice name in messages{input('senderName', { placeholder: meta.practiceName })}</label>
          <label className={LABEL}>Reply-to email{input('replyToEmail', { type: 'email', placeholder: 'frontdesk@yourpractice.com' })}</label>
        </div>
      </Card>
      <Card title="Mailing address" subtitle="The CAN-SPAM law requires a real postal address in every marketing email. Emails can’t be sent without it.">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`${LABEL} sm:col-span-2`}>Street{input('street')}</label>
          <label className={LABEL}>City{input('city')}</label>
          <div className="grid grid-cols-2 gap-3">
            <label className={LABEL}>State{input('state')}</label>
            <label className={LABEL}>ZIP{input('zip')}</label>
          </div>
        </div>
      </Card>
      <Card title="Quiet hours for texts" subtitle="Texts only go out in this window, in each patient’s own time zone (from their state). Federal rules allow 8 AM to 9 PM; some states are stricter.">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={LABEL}>Practice time zone
            <select className={INPUT} disabled={ro} value={form.timezone} onChange={(e) => set('timezone', e.target.value)}>
              {[...new Set([form.timezone, ...ZONES])].map((z) => <option key={z} value={z}>{z.replace('America/', '').replace('Pacific/', '').replace('_', ' ')}</option>)}
            </select>
          </label>
          <label className={LABEL}>Earliest
            <select className={INPUT} disabled={ro} value={form.quietStartHour} onChange={(e) => set('quietStartHour', Number(e.target.value))}>
              {HOURS.slice(0, -1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
          </label>
          <label className={LABEL}>Latest
            <select className={INPUT} disabled={ro} value={form.quietEndHour} onChange={(e) => set('quietEndHour', Number(e.target.value))}>
              {HOURS.slice(1).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
            </select>
          </label>
        </div>
      </Card>
      <Card title="Reviews" subtitle="Where patients leave a public review. Everyone asked gets this link.">
        <label className={LABEL}>Public review link{input('reviewUrl', { placeholder: 'https://g.page/r/your-practice/review' })}</label>
      </Card>
      <Card title="Text replies and consent wording">
        <div className="space-y-3">
          <label className={LABEL}>Reply to HELP (optional)
            {input('smsHelpText', { placeholder: `${meta.practiceName}: For help, call our office. Reply STOP to opt out. Msg & data rates may apply.` })}
          </label>
          <label className={LABEL}>Marketing text consent wording
            <textarea className={INPUT} rows={3} disabled={ro} value={form.consentTextSms || ''} onChange={(e) => set('consentTextSms', e.target.value)} />
            <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Use this on intake forms and web forms. It is saved with each consent so you can prove what was agreed.</span>
          </label>
          <label className={LABEL}>Marketing email consent wording
            <textarea className={INPUT} rows={3} disabled={ro} value={form.consentTextEmail || ''} onChange={(e) => set('consentTextEmail', e.target.value)} />
          </label>
        </div>
      </Card>
      {!ro && <div className="flex justify-end"><Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save settings'}</Button></div>}
    </div>
  )
}

const ACTIONS = {
  CONSENT_GRANTED: 'Consent given', CONSENT_REVOKED: 'Consent withdrawn', OPT_OUT: 'Opted out', OPT_OUT_REMOVED: 'Opt-out removed',
  CAMPAIGN_CREATED: 'Campaign created', CAMPAIGN_UPDATED: 'Campaign changed', CAMPAIGN_SENT: 'Campaign sent', CAMPAIGN_SCHEDULED: 'Campaign scheduled',
  CAMPAIGN_CANCELLED: 'Campaign stopped', CAMPAIGN_DELETED: 'Campaign deleted', CAMPAIGN_NOT_SENT: 'Campaign not sent',
  SETTINGS_UPDATED: 'Settings changed', REVIEWS_REQUESTED: 'Reviews requested', REVIEW_RATED: 'Review rated', REVIEW_FOLLOW_UP: 'Review follow-up',
  AUTOMATION_CREATED: 'Automation created', AUTOMATION_UPDATED: 'Automation changed', AUTOMATION_ON: 'Automation turned on',
  AUTOMATION_RUN: 'Automation run', AUTOMATION_DELETED: 'Automation deleted', AUDIENCE_CREATED: 'Audience created',
  AUDIENCE_UPDATED: 'Audience changed', AUDIENCE_DELETED: 'Audience deleted',
  PROVIDER_LEAD_ADDED: 'Provider added', PROVIDER_LEAD_UPDATED: 'Provider changed', PROVIDER_LEAD_DELETED: 'Provider deleted',
  PROVIDER_LEAD_CONVERTED: 'Provider made a referral partner', SOCIAL_DELETED: 'Social post deleted',
}
const actionLabel = (a) => {
  if (ACTIONS[a]) return ACTIONS[a]
  const t = a.replace(/^SOCIAL_/, 'Social post ').replaceAll('_', ' ').toLowerCase()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function Audit() {
  const { data, loading, error } = useAsync(() => mkt.audit(), [])
  const [q, setQ] = useState('')
  const rows = (data || []).filter((r) => !q || `${r.action} ${r.detail || ''} ${r.actorName || ''}`.toLowerCase().includes(q.toLowerCase()))
  const columns = [
    { key: 'createdAt', label: 'When', locked: true, render: (r) => fmtDateTime(r.createdAt) },
    { key: 'action', label: 'What', render: (r) => actionLabel(r.action) },
    { key: 'detail', label: 'Details', render: (r) => <span className="text-[13px] text-mist-700">{r.detail || '—'}</span> },
    { key: 'actorName', label: 'By' },
  ]
  return (
    <>
      <Alert>{error}</Alert>
      <Alert tone="info">This record can’t be edited or deleted. It shows the last 500 changes.</Alert>
      <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search the audit trail…" /></Toolbar>
      <DataTable columns={columns} rows={rows} loading={loading} empty="Nothing recorded yet." />
    </>
  )
}
