import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Alert, Button, DataTable, Modal, PageHeader, Segmented, Tabs, bulkResult, deleteAction, fmtDate, useAsync, useDebounced, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { mkt } from './marketingApi'
import { CHANNELS, INPUT, IssueList, LABEL, MERGE_HELP, PURPOSES, channelLabel, purposeLabel } from './mktShared'

const LIFECYCLES = [['LEAD', 'Leads'], ['PATIENT', 'Patients'], ['INACTIVE', 'Inactive']]
const LEAD_STATUSES = [
  ['NEW', 'New'], ['ATTEMPTING_CONTACT', 'Trying to reach'], ['CONTACTED', 'Contacted'], ['QUALIFIED', 'Qualified'],
  ['APPOINTMENT_SCHEDULED', 'Appointment set'], ['SHOWED', 'Showed'], ['CONVERTED', 'Converted'], ['NOT_QUALIFIED', 'Not qualified'], ['LOST', 'Lost'],
]

function describe(f = {}) {
  const parts = []
  if (f.lifecycle?.length) parts.push(f.lifecycle.map((v) => LIFECYCLES.find((l) => l[0] === v)?.[1] || v).join(' or '))
  if (f.leadStatus?.length) parts.push(`status: ${f.leadStatus.map((v) => LEAD_STATUSES.find((l) => l[0] === v)?.[1] || v).join(', ')}`)
  if (f.sources?.length) parts.push(`source: ${f.sources.join(', ')}`)
  if (f.services?.length) parts.push(`service: ${f.services.join(', ')}`)
  if (f.states?.length) parts.push(`state: ${f.states.join(', ')}`)
  if (f.tag) parts.push(`tag contains “${f.tag}”`)
  if (f.noVisitDays) parts.push(`no visit in ${f.noVisitDays} days`)
  if (f.visitedWithinDays) parts.push(`visited in last ${f.visitedWithinDays} days`)
  if (f.createdWithinDays) parts.push(`added in last ${f.createdWithinDays} days`)
  return parts.length ? parts.join(' · ') : 'Everyone'
}

/** Saved audiences (who a campaign goes to) and reusable message templates. */
export default function AudiencesPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'templates' ? 'templates' : 'audiences'
  return (
    <div>
      <PageHeader title="Audiences and templates" subtitle="Audiences pick who a campaign goes to, from your CRM leads and patients. Templates save messages you send often." />
      <Tabs tabs={[{ value: 'audiences', label: 'Audiences' }, { value: 'templates', label: 'Templates' }]} value={tab} onChange={(v) => setParams(v === 'templates' ? { tab: v } : {})} />
      {tab === 'audiences' ? <Audiences /> : <Templates />}
    </div>
  )
}

function Audiences() {
  const { data, loading, error, reload } = useAsync(() => mkt.audiences(), [])
  const [editing, setEditing] = useState(null)
  const [toast, showToast] = useToast()
  const columns = [
    { key: 'name', label: 'Audience', locked: true, render: (a) => <span className="font-semibold">{a.name}</span> },
    { key: 'rules', label: 'Who is in it', sortable: false, render: (a) => <span className="text-[13px] text-mist-700">{describe(a.filters)}</span> },
    { key: 'count', label: 'People now', align: 'right' },
    { key: 'updatedAt', label: 'Updated', render: (a) => fmtDate(a.updatedAt) },
  ]
  return (
    <>
      {toast}
      <div className="mb-3 flex justify-end"><Button onClick={() => setEditing({})}><Icon name="plus" className="h-4 w-4" /> New audience</Button></div>
      <Alert>{error}</Alert>
      <DataTable
        columns={columns}
        rows={data || []}
        loading={loading}
        empty="No audiences yet. For example: patients with no visit in 12 months."
        onRowClick={setEditing}
        actions={(sel) => [
          sel.length === 1 && { label: 'Edit', onClick: () => setEditing(sel[0]) },
          deleteAction(sel, {
            one: 'audience', many: 'audiences', message: 'Campaigns already sent keep their results.',
            remove: (a) => mkt.deleteAudience(a.id),
            after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : 'ok'); reload() },
          }),
        ]}
      />
      <AudienceEditor audience={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); showToast('Audience saved.'); reload() }} />
    </>
  )
}

function Chips({ options, value = [], onChange }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {options.map(([v, label]) => {
        const on = value.includes(v)
        return (
          <button key={v} type="button" onClick={() => onChange(on ? value.filter((x) => x !== v) : [...value, v])}
            className={`rounded-[5px] border px-2.5 py-1 text-[12.5px] font-semibold ${on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-mist-200 bg-white text-mist-700 hover:border-mist-300'}`}>
            {label}
          </button>
        )
      })}
      {options.length === 0 && <span className="text-[12.5px] text-mist-500">None recorded yet</span>}
    </div>
  )
}

function AudienceEditor({ audience, onClose, onSaved }) {
  const open = Boolean(audience)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [f, setF] = useState({})
  const [opts, setOpts] = useState({ sources: [], services: [], states: [] })
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(audience.name || '')
    setDescription(audience.description || '')
    setF(audience.filters || { lifecycle: ['PATIENT'] })
    setError('')
    mkt.audienceOptions().then(setOpts).catch(() => {})
  }, [open, audience])

  const key = useDebounced(JSON.stringify(f), 300)
  useEffect(() => {
    if (!open) return
    let alive = true
    mkt.previewAudience(clean(f)).then((p) => alive && setPreview(p)).catch((e) => alive && setError(e.message))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open])

  if (!open) return null
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const num = (k) => (
    <input className={INPUT} type="number" min={0} value={f[k] ?? ''} onChange={(e) => set(k, e.target.value === '' ? null : Number(e.target.value))} />
  )

  async function save() {
    setBusy(true)
    setError('')
    try {
      await mkt.saveAudience(audience.id, { name, description, filters: clean(f) })
      onSaved()
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open size="lg" title={audience.id ? 'Edit audience' : 'New audience'} onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>Save audience</Button>
        </>
      }>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>Name<input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} placeholder="Patients due for a check-up" /></label>
          <label className={LABEL}>Note (optional)<input className={INPUT} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        </div>
        <div><p className={`${LABEL} m-0`}>Record type</p><Chips options={LIFECYCLES} value={f.lifecycle} onChange={(v) => set('lifecycle', v)} /></div>
        <div><p className={`${LABEL} m-0`}>Lead status</p><Chips options={LEAD_STATUSES} value={f.leadStatus} onChange={(v) => set('leadStatus', v)} /></div>
        <div><p className={`${LABEL} m-0`}>Source</p><Chips options={opts.sources.map((s) => [s, s])} value={f.sources} onChange={(v) => set('sources', v)} /></div>
        <div><p className={`${LABEL} m-0`}>Service of interest</p><Chips options={opts.services.map((s) => [s, s])} value={f.services} onChange={(v) => set('services', v)} /></div>
        <div><p className={`${LABEL} m-0`}>State</p><Chips options={opts.states.map((s) => [s, s])} value={f.states} onChange={(v) => set('states', v)} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>Tag contains<input className={INPUT} value={f.tag || ''} onChange={(e) => set('tag', e.target.value)} /></label>
          <label className={LABEL}>No visit in the last (days){num('noVisitDays')}</label>
          <label className={LABEL}>Had a visit in the last (days){num('visitedWithinDays')}</label>
          <label className={LABEL}>Added in the last (days){num('createdWithinDays')}</label>
        </div>
        <div className="rounded-[5px] border border-mist-200 bg-mist-25 p-3 text-[13px]">
          {preview ? (
            <>
              <b className="text-navy">{preview.count} people match</b>
              <span className="text-mist-600"> · {preview.withMobile} with a mobile number · {preview.withEmail} with email</span>
              {preview.sample.length > 0 && <p className="m-0 mt-1 text-mist-600">For example: {preview.sample.join(', ')}</p>}
              <p className="m-0 mt-1 text-[12px] text-mist-500">Consent and opt-outs are checked later, when a campaign is sent.</p>
            </>
          ) : 'Counting…'}
        </div>
      </div>
    </Modal>
  )
}

function clean(f) {
  const out = {}
  Object.entries(f || {}).forEach(([k, v]) => {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return
    out[k] = v
  })
  return out
}

function Templates() {
  const { data, loading, error, reload } = useAsync(() => mkt.templates(), [])
  const [editing, setEditing] = useState(null)
  const [toast, showToast] = useToast()
  const columns = [
    { key: 'name', label: 'Template', locked: true, render: (t) => <span className="font-semibold">{t.name}</span> },
    { key: 'channel', label: 'Channel', render: (t) => channelLabel(t.channel) },
    { key: 'purpose', label: 'Type', render: (t) => purposeLabel(t.purpose) },
    { key: 'body', label: 'Message', sortable: false, render: (t) => <span className="line-clamp-1 max-w-md text-[13px] text-mist-700">{t.subject ? `${t.subject} — ` : ''}{t.body}</span> },
    { key: 'updatedAt', label: 'Updated', render: (t) => fmtDate(t.updatedAt) },
  ]
  return (
    <>
      {toast}
      <div className="mb-3 flex justify-end"><Button onClick={() => setEditing({})}><Icon name="plus" className="h-4 w-4" /> New template</Button></div>
      <Alert>{error}</Alert>
      <DataTable
        columns={columns}
        rows={data || []}
        loading={loading}
        empty="No templates yet."
        onRowClick={setEditing}
        actions={(sel) => [
          sel.length === 1 && { label: 'Edit', onClick: () => setEditing(sel[0]) },
          deleteAction(sel, {
            one: 'template', many: 'templates', message: 'Campaigns that used it keep their own copy of the text.',
            remove: (t) => mkt.deleteTemplate(t.id),
            after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : 'ok'); reload() },
          }),
        ]}
      />
      <TemplateEditor template={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); showToast('Template saved.'); reload() }} />
    </>
  )
}

function TemplateEditor({ template, onClose, onSaved }) {
  const open = Boolean(template)
  const [form, setForm] = useState({})
  const [check, setCheck] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (open) {
      setForm({ name: template.name || '', channel: template.channel || 'SMS', purpose: template.purpose || 'CARE', subject: template.subject || '', body: template.body || '' })
      setError('')
    }
  }, [open, template])
  const key = useDebounced(JSON.stringify(form), 400)
  useEffect(() => {
    if (!open || !form.body) { setCheck(null); return }
    mkt.checkContent(form).then(setCheck).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open])
  if (!open || !Object.keys(form).length) return null
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  return (
    <Modal open size="md" title={template.id ? 'Edit template' : 'New template'} onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={async () => { try { await mkt.saveTemplate(template.id, form); onSaved() } catch (e) { setError(e.message) } }}>Save template</Button>
        </>
      }>
      <div className="space-y-3">
        <label className={LABEL}>Name<input className={INPUT} value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
        <div className="flex flex-wrap gap-3">
          <Segmented options={CHANNELS} value={form.channel} onChange={(v) => set('channel', v)} />
          <Segmented options={PURPOSES.map((p) => ({ value: p.value, label: p.label }))} value={form.purpose} onChange={(v) => set('purpose', v)} />
        </div>
        {form.channel === 'EMAIL' && <label className={LABEL}>Subject<input className={INPUT} value={form.subject} onChange={(e) => set('subject', e.target.value)} /></label>}
        <label className={LABEL}>Message
          <textarea className={INPUT} rows={6} value={form.body} onChange={(e) => set('body', e.target.value)} />
          <span className="mt-1 block text-[11.5px] font-normal text-mist-500">{MERGE_HELP}</span>
        </label>
        <IssueList issues={check?.issues} />
      </div>
    </Modal>
  )
}
