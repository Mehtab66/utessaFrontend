import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Alert, Button, DataTable, DetailGrid, Modal, PageHeader, PromptModal, SearchInput, SidePanel, Tabs, Toolbar,
  fmtDateTime, useAsync, useDebounced, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { useAuth } from '../../shared/auth/AuthContext'
import { canOpen } from '../../shared/security/roles'
import { mkt } from './marketingApi'
import { ConsentPill, INPUT, LABEL, channelLabel, consentLabel, consentTone } from './mktShared'

const SOURCES = [
  ['PAPER_FORM', 'Signed paper form'],
  ['WEB_FORM', 'Online form'],
  ['PATIENT', 'Patient’s own written message'],
  ['STAFF', 'Told staff (care messages only)'],
]

export function useMktPerm(perm) {
  const { user } = useAuth()
  return canOpen(user?.role, user?.accessServices, perm)
}

/** Consent per patient and channel, with history, and the do-not-send list. */
export default function ConsentPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'optouts' ? 'optouts' : 'consent'
  return (
    <div>
      <PageHeader
        title="Consent and opt-outs"
        subtitle="Who agreed to which messages, when and how. Marketing needs written consent; care messages need the normal OK. Opt-outs from any channel are honored at once."
      />
      <Tabs tabs={[{ value: 'consent', label: 'Consent' }, { value: 'optouts', label: 'Opt-out list' }]} value={tab} onChange={(v) => setParams(v === 'optouts' ? { tab: v } : {})} />
      {tab === 'consent' ? <ConsentList /> : <OptOuts />}
    </div>
  )
}

function ConsentList() {
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 300)
  const { data, loading, error } = useAsync(() => mkt.consent(dq), [dq])
  const [open, setOpen] = useState(null)
  const cell = (key) => ({ key, tone: (r) => consentTone(r[key]), render: (r) => consentLabel(r[key]) })
  const columns = [
    { key: 'name', label: 'Name', locked: true, render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'lifecycle', label: 'Type', render: (r) => (r.lifecycle === 'LEAD' ? 'Lead' : r.lifecycle === 'PATIENT' ? 'Patient' : 'Inactive') },
    { ...cell('smsCare'), label: 'Texts: care' },
    { ...cell('smsMarketing'), label: 'Texts: marketing' },
    { ...cell('emailCare'), label: 'Email: care' },
    { ...cell('emailMarketing'), label: 'Email: marketing' },
    { key: 'doNotContact', label: 'Do not contact', tone: (r) => (r.doNotContact ? 'red' : null), render: (r) => (r.doNotContact ? 'Yes' : '—') },
  ]
  return (
    <>
      <Alert>{error}</Alert>
      <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search name, phone or email…" /></Toolbar>
      <DataTable columns={columns} rows={(data || []).map((r) => ({ ...r, id: r.patientId }))} loading={loading} empty="No leads or patients found." onRowClick={(r) => setOpen(r.patientId)} />
      <ConsentPanel patientId={open} onClose={() => setOpen(null)} />
    </>
  )
}

/** One person's consent: what they may get now, how to record a change, and the full history. */
export function ConsentPanel({ patientId, onClose }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  useEffect(() => {
    if (!patientId) return
    setData(null)
    setError('')
    mkt.patientConsent(patientId).then(setData).catch((e) => setError(e.message))
  }, [patientId])
  const c = data?.current
  const why = (v) => v || 'Allowed'
  return (
    <SidePanel open={Boolean(patientId)} title={c?.name || 'Consent'} subtitle={c ? `${c.phone || 'No phone'} · ${c.email || 'No email'}` : ''} onClose={onClose}
      footer={c && <Button onClick={() => setRecording(true)}><Icon name="plus" className="h-4 w-4" /> Record a change</Button>}>
      <Alert>{error}</Alert>
      {c && (
        <div className="space-y-5">
          <DetailGrid items={[
            ['Care texts', <span key="a"><ConsentPill value={c.smsCare} /> <span className="ml-1 text-[12px] text-mist-600">{why(data.smsCareBlock)}</span></span>],
            ['Marketing texts', <span key="b"><ConsentPill value={c.smsMarketing} /> <span className="ml-1 text-[12px] text-mist-600">{why(data.smsMarketingBlock)}</span></span>],
            ['Care email', <span key="c"><ConsentPill value={c.emailCare} /> <span className="ml-1 text-[12px] text-mist-600">{why(data.emailCareBlock)}</span></span>],
            ['Marketing email', <span key="d"><ConsentPill value={c.emailMarketing} /> <span className="ml-1 text-[12px] text-mist-600">{why(data.emailMarketingBlock)}</span></span>],
          ]} />
          <div>
            <h3 className="m-0 mb-2 mt-5 text-[13px] font-semibold text-ink-950">History</h3>
            {data.history.length === 0 && <p className="m-0 text-[13px] text-mist-500">No changes recorded in Marketing yet. Care consent comes from the patient record.</p>}
            <ol className="m-0 list-none space-y-2 p-0">
              {data.history.map((h) => (
                <li key={h.id} className="rounded-[5px] border border-mist-200 px-3 py-2 text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b className="text-navy">{channelLabel(h.channel)} · {h.purpose === 'MARKETING' ? 'marketing' : 'care'} · {h.status === 'GRANTED' ? 'agreed' : 'withdrawn'}</b>
                    <span className="text-[12px] text-mist-500">{fmtDateTime(h.createdAt)}</span>
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-mist-700">
                    {(SOURCES.find((s) => s[0] === h.source)?.[1]) || h.source.replace('_', ' ').toLowerCase()} · by {h.recordedByName || 'System'}
                    {h.evidence && <> · {h.evidence}</>}
                  </div>
                  {h.wording && <p className="m-0 mt-1 text-[12px] italic text-mist-600">“{h.wording}”</p>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
      <RecordConsent open={recording} patientId={patientId} onClose={() => setRecording(false)} onSaved={(d) => { setData(d); setRecording(false) }} />
    </SidePanel>
  )
}

function RecordConsent({ open, patientId, onClose, onSaved }) {
  const [form, setForm] = useState({})
  const [settings, setSettings] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    setForm({ channel: 'SMS', purpose: 'MARKETING', status: 'GRANTED', source: 'PAPER_FORM', wording: '', evidence: '' })
    setError('')
    mkt.settings().then((s) => { setSettings(s); setForm((f) => ({ ...f, wording: f.wording || s.consentTextSms.replaceAll('{{practiceName}}', s.practiceName) })) }).catch(() => {})
  }, [open])
  if (!open || !Object.keys(form).length) return null
  const set = (k, v) => setForm((f) => {
    const next = { ...f, [k]: v }
    if ((k === 'channel' || k === 'purpose') && settings && next.purpose === 'MARKETING') {
      next.wording = (next.channel === 'EMAIL' ? settings.consentTextEmail : settings.consentTextSms).replaceAll('{{practiceName}}', settings.practiceName)
    }
    return next
  })
  const marketingYes = form.purpose === 'MARKETING' && form.status === 'GRANTED'
  return (
    <Modal open size="md" title="Record a consent change" subtitle="This adds to the history; nothing is ever overwritten." onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={async () => { try { onSaved(await mkt.recordConsent(patientId, form)) } catch (e) { setError(e.message) } }}>Save</Button>
        </>
      }>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={LABEL}>Channel
          <select className={INPUT} value={form.channel} onChange={(e) => set('channel', e.target.value)}>
            <option value="SMS">Text messages</option><option value="EMAIL">Email</option><option value="CALL">Phone calls</option>
          </select>
        </label>
        <label className={LABEL}>Kind
          <select className={INPUT} value={form.purpose} onChange={(e) => set('purpose', e.target.value)}>
            <option value="CARE">Care messages</option>{form.channel !== 'CALL' && <option value="MARKETING">Marketing</option>}
          </select>
        </label>
        <label className={LABEL}>Change
          <select className={INPUT} value={form.status} onChange={(e) => set('status', e.target.value)}>
            <option value="GRANTED">Agreed</option><option value="REVOKED">Withdrew</option>
          </select>
        </label>
        <label className={LABEL}>How
          <select className={INPUT} value={form.source} onChange={(e) => set('source', e.target.value)}>
            {SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        {marketingYes && (
          <label className={`${LABEL} sm:col-span-2`}>Exact words the patient agreed to
            <textarea className={INPUT} rows={4} value={form.wording} onChange={(e) => set('wording', e.target.value)} />
          </label>
        )}
        <label className={`${LABEL} sm:col-span-2`}>Where the proof is kept {marketingYes ? '' : '(optional)'}
          <input className={INPUT} value={form.evidence} onChange={(e) => set('evidence', e.target.value)} placeholder="For example: signed intake form, scanned to documents on 3/2" />
        </label>
        {marketingYes && <p className="m-0 text-[12px] text-mist-600 sm:col-span-2">Marketing needs the patient’s written agreement (TCPA and HIPAA). A verbal OK to staff is not enough.</p>}
      </div>
    </Modal>
  )
}

function OptOuts() {
  const { data, loading, error, reload } = useAsync(() => mkt.optOuts(), [])
  const isAdmin = useMktPerm('mktadmin')
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [toast, showToast] = useToast()
  const columns = [
    { key: 'contact', label: 'Phone or email', locked: true, render: (r) => <span className="font-mono text-[13px]">{r.channel === 'SMS' ? r.contact.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3') : r.contact}</span> },
    { key: 'channel', label: 'Channel', render: (r) => channelLabel(r.channel) },
    { key: 'scope', label: 'Stops', tone: (r) => (r.scope === 'ALL' ? 'red' : 'amber'), render: (r) => (r.scope === 'ALL' ? 'All messages' : 'Marketing only') },
    { key: 'reason', label: 'Reason' },
    { key: 'source', label: 'From', render: (r) => ({ SMS_KEYWORD: 'Text reply', EMAIL_LINK: 'Unsubscribe link', STAFF: 'Staff' }[r.source] || r.source) },
    { key: 'createdAt', label: 'When', render: (r) => fmtDateTime(r.createdAt) },
  ]
  return (
    <>
      {toast}
      <div className="mb-3 flex justify-end"><Button variant="secondary" onClick={() => setAdding(true)}><Icon name="plus" className="h-4 w-4" /> Add to opt-out list</Button></div>
      <Alert tone="info">Replies of STOP, QUIT, END, CANCEL, UNSUBSCRIBE, REVOKE or OPT OUT stop all texts right away. START turns care texts back on.</Alert>
      <Alert>{error}</Alert>
      <DataTable
        columns={columns}
        rows={data || []}
        loading={loading}
        empty="Nobody has opted out."
        actions={isAdmin ? (sel) => [sel.length === 1 && { label: 'Remove from list', tone: 'danger', onClick: () => setRemoving(sel[0]) }] : undefined}
      />
      <AddOptOut open={adding} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); showToast('Added to the opt-out list.'); reload() }} />
      <PromptModal
        open={Boolean(removing)}
        title="Remove from the opt-out list?"
        label="Why? Only remove when the person asked in writing."
        required
        confirmLabel="Remove"
        onClose={() => setRemoving(null)}
        onConfirm={async (reason) => {
          try { await mkt.removeOptOut(removing.id, reason); showToast('Removed. This is in the audit trail.'); reload() } catch (e) { showToast(e.message, 'error') }
          setRemoving(null)
        }}
      />
    </>
  )
}

function AddOptOut({ open, onClose, onSaved }) {
  const [form, setForm] = useState({ channel: 'SMS', contact: '', reason: '' })
  const [error, setError] = useState('')
  useEffect(() => { if (open) { setForm({ channel: 'SMS', contact: '', reason: '' }); setError('') } }, [open])
  if (!open) return null
  return (
    <Modal open size="sm" title="Add to opt-out list" onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={async () => { try { await mkt.addOptOut(form); onSaved() } catch (e) { setError(e.message) } }}>Add</Button>
        </>
      }>
      <div className="space-y-3">
        <label className={LABEL}>Channel
          <select className={INPUT} value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
            <option value="SMS">Text messages</option><option value="EMAIL">Email</option>
          </select>
        </label>
        <label className={LABEL}>{form.channel === 'SMS' ? 'Phone number' : 'Email address'}
          <input className={INPUT} value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
        </label>
        <label className={LABEL}>Reason<input className={INPUT} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Asked not to be contacted" /></label>
      </div>
    </Modal>
  )
}
