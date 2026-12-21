import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import { FAX_DOC_TYPES, crm, labelOf } from './crmApi'
import {
  CLOSE_REASONS, FAX_FILES, MAX_UPLOAD, RECEIVED_STATUSES, SENT_STATUSES, faxTime, isReceived, isWebForm, otherSide,
} from './faxShared'
import {
  Alert, AppLink, Button, DataTable, EnumPill, Field, FormModal, INPUT, Modal, PageHeader, PatientPicker, SearchInput, Tabs, Toolbar, bulkResult,
  eachRow, fmtDateTime, fmtRelative, formatPhone, useAsync, useDebounced, useToast,
} from './ui'

const TABS = [
  { value: 'new', label: 'New', has: (f) => f.status === 'RECEIVED' },
  { value: 'done', label: 'Done', has: (f) => f.status === 'FILED' },
  { value: 'not-needed', label: 'Not needed', has: (f) => ['NOT_NEEDED', 'SPLIT'].includes(f.status) },
  { value: 'sent', label: 'Sent', has: (f) => !isReceived(f) },
]
const EMPTY_TEXT = {
  new: 'No new faxes.',
  done: 'Nothing here yet. Sorted faxes appear here.',
  'not-needed': 'Nothing here.',
  sent: 'No faxes sent yet.',
}

/** Every fax in one list: received by RingCentral or scanned, and sent. */
export default function FaxesPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [toastNode, toast] = useToast()
  const faxes = useAsync(() => crm.faxes(), [])
  const receiving = useAsync(() => crm.faxReceiving(), [])
  const [q, setQ] = useState('')
  const [uploading, setUploading] = useState(false)
  const [sending, setSending] = useState(Boolean(params.get('to')))
  const [closing, setClosing] = useState(null)
  const needle = useDebounced(q).toLowerCase()
  const tab = TABS.find((t) => t.value === params.get('tab')) || TABS[0]
  const all = useMemo(() => faxes.data || [], [faxes.data])

  // New faxes arrive and sent ones finish while the page is open
  const onTheWay = all.some((f) => f.status === 'QUEUED' || f.status === 'SENDING')
  const { setData } = faxes
  const { setData: setReceiving } = receiving
  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden) return
      crm.faxes().then(setData).catch(() => {})
      crm.faxReceiving().then(setReceiving).catch(() => {})
    }, onTheWay ? 15000 : 60000)
    return () => clearInterval(t)
  }, [onTheWay, setData, setReceiving])

  const rows = useMemo(() => all
    .filter((f) => tab.has(f))
    .filter((f) => !needle || [otherSide(f), f.partyName, f.faxNumber, f.faxNumber && formatPhone(f.faxNumber), f.patientName, f.subject, f.documentType, f.fileName]
      .some((v) => v?.toLowerCase().includes(needle))), [all, tab, needle])

  const open = (f) => navigate(`/app/crm/faxes/${f.id}`)
  const finish = (verb, r) => {
    toast(bulkResult(verb, r), r.failed ? 'error' : undefined)
    faxes.reload()
  }
  const sent = tab.value === 'sent'

  return (
    <div>
      <PageHeader
        title="Faxes"
        subtitle="Sort every received fax once: make it a referral, add it to one, file it, or put it aside."
        actions={
          <>
            <Button variant="secondary" onClick={() => setUploading(true)}><Icon name="upload" /> Upload scans</Button>
            <Button onClick={() => setSending(true)}><Icon name="plus" /> Send a fax</Button>
          </>
        }
      />
      <Receiving state={receiving.data} />
      <Alert>{faxes.error}</Alert>
      <Tabs
        value={tab.value}
        onChange={(v) => setParams(v === 'new' ? {} : { tab: v })}
        tabs={TABS.map((t) => ({ value: t.value, label: t.label, count: t.value === 'new' ? all.filter(t.has).length : undefined }))}
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Office, number, patient" />
      </Toolbar>
      <DataTable
        key={sent ? 'sent' : 'received'}
        rows={rows}
        loading={faxes.loading && !faxes.data}
        onRowClick={open}
        empty={needle ? 'No faxes match.' : EMPTY_TEXT[tab.value]}
        tableKey={sent ? 'faxes-sent' : 'faxes-received'}
        columnInfo={COLUMN_INFO}
        defaultColumns={sent ? SENT_DEFAULT : RECEIVED_DEFAULT}
        columns={sent ? SENT_COLUMNS : RECEIVED_COLUMNS}
        actions={(sel) => [
          sel.length === 1 && { label: 'Open', tone: 'primary', onClick: () => open(sel[0]) },
          tab.value === 'new' && { label: 'Not needed', onClick: () => setClosing(sel) },
          tab.value === 'not-needed' && {
            label: 'Put back in New',
            onClick: async () => finish('put back', await eachRow(sel, (f) => crm.reopenFax(f.id))),
          },
        ]}
      />
      <UploadModal
        open={uploading}
        onClose={() => setUploading(false)}
        onDone={(n) => {
          if (n) toast(n === 1 ? '1 fax added' : `${n} faxes added`)
          setParams({})
          faxes.reload()
        }}
      />
      <SendFaxModal
        open={sending}
        to={params.get('to') || ''}
        name={params.get('name') || ''}
        onClose={() => { setSending(false); if (params.get('to')) setParams({}) }}
        onSaved={() => {
          setSending(false)
          setParams({ tab: 'sent' })
          toast(receiving.data?.connected ? 'Sending the fax. You will see here when it is delivered.' : 'Saved. It is sent when RingCentral is connected within 24 hours.')
          faxes.reload()
        }}
      />
      <FormModal
        open={Boolean(closing)}
        size="md"
        title={closing?.length > 1 ? `Put ${closing.length} faxes aside?` : 'Put this fax aside?'}
        subtitle="Nothing is deleted. You can put it back later."
        sections={[{ fields: [{ name: 'reason', label: 'Reason', type: 'select', noEmpty: true, options: CLOSE_REASONS, span: 2 }] }]}
        initial={{ reason: 'JUNK' }}
        onClose={() => setClosing(null)}
        onSubmit={async (v) => {
          const r = await eachRow(closing, (f) => crm.closeFax(f.id, { reason: v.reason, tellSender: false }))
          setClosing(null)
          finish('put aside', r)
        }}
      />
      {toastNode}
    </div>
  )
}

/** One quiet line when all is well; a clear message when faxes can't arrive. */
function Receiving({ state }) {
  if (!state) return null
  if (!state.connected) {
    return (
      <Alert tone="info">
        Connect RingCentral and new faxes arrive here on their own. Until then, upload them. <AppLink fallback="hide" to="/app/crm/integrations" className="font-semibold text-brand-700">Connect</AppLink>
      </Alert>
    )
  }
  if (state.error) return <Alert tone="warn">{state.error}</Alert>
  return (
    <p className="m-0 mb-3 text-[12.5px] text-mist-600">
      New faxes arrive from RingCentral on their own. {state.lastCheckedAt ? `Last checked ${fmtRelative(state.lastCheckedAt).toLowerCase()}.` : 'The first check starts in a minute.'}
    </p>
  )
}

/* ─── Tables ───────────────────────────────────────────────────────────── */
const RECEIVED_DEFAULT = ['party', 'when', 'pages', 'patientName', 'documentType', 'links', 'status']
const SENT_DEFAULT = ['party', 'when', 'pages', 'patientName', 'subject', 'status', 'createdByName']
const COLUMN_INFO = {
  party: ['person', 'The other office and its fax number'],
  when: ['date', 'When it arrived or was sent'],
  pages: ['number', 'Number of pages'],
  patientName: ['person', 'Patient it is filed to'],
  documentType: ['text', 'Kind of document'],
  links: ['text', 'Referral made from it or it was added to'],
  status: ['status', 'New, done or put aside'],
  subject: ['text', 'Subject typed when sending'],
  closedReason: ['text', 'Why it is not needed'],
  filedByName: ['person', 'Who sorted it'],
  filedAt: ['date', 'When it was sorted'],
  createdByName: ['person', 'Who sent or uploaded it'],
  fileName: ['text', 'Name of the file'],
}

const party = (label) => ({
  key: 'party',
  label,
  locked: true,
  sortValue: otherSide,
  render: (f) => (
    <div>
      <Link onClick={(e) => e.stopPropagation()} to={`/app/crm/faxes/${f.id}`} className="font-semibold text-brand-700">{otherSide(f)}</Link>
      {f.faxNumber && otherSide(f) !== formatPhone(f.faxNumber) && <p className="m-0 text-[12px] text-mist-600">{formatPhone(f.faxNumber)}</p>}
      {isWebForm(f) && <p className="m-0 text-[12px] text-mist-600">Web form</p>}
      {f.errorText && <p className="m-0 text-[12px] text-danger-700">{f.errorText}</p>}
    </div>
  ),
})
const SHARED_COLUMNS = [
  { key: 'pages', label: 'Pages', align: 'right', render: (f) => f.pages || '—' },
  { key: 'patientName', label: 'Patient', render: (f) => f.patientName || '—' },
  { key: 'documentType', label: 'Type', render: (f) => f.documentType || '—' },
  {
    key: 'links',
    label: 'Referral',
    sortable: false,
    render: (f) => (f.referrals.length === 0 ? '—' : f.referrals.map((r) => (
      <AppLink key={r.id} to={`/app/crm/referrals/${r.id}`} onClick={(e) => e.stopPropagation()} className="block font-semibold text-brand-700">{r.patientName || 'Open referral'}</AppLink>
    ))),
  },
  { key: 'createdByName', label: 'Added by', render: (f) => f.createdByName || '—' },
  { key: 'fileName', label: 'File', render: (f) => f.fileName || '—' },
]
const when = (label) => ({ key: 'when', label, nowrap: true, sortValue: faxTime, render: (f) => fmtDateTime(faxTime(f)) })
const RECEIVED_COLUMNS = [
  party('From'),
  when('Received'),
  ...SHARED_COLUMNS,
  { key: 'status', label: 'Status', toneList: RECEIVED_STATUSES, render: (f) => <EnumPill list={RECEIVED_STATUSES} value={f.status} /> },
  { key: 'closedReason', label: 'Reason', render: (f) => (f.closedReason ? labelOf(CLOSE_REASONS, f.closedReason) : '—') },
  { key: 'filedByName', label: 'Sorted by', render: (f) => f.filedByName || '—' },
  { key: 'filedAt', label: 'Sorted on', nowrap: true, render: (f) => (f.filedAt ? fmtDateTime(f.filedAt) : '—') },
]
const SENT_COLUMNS = [
  party('To'),
  when('Sent'),
  ...SHARED_COLUMNS.map((c) => (c.key === 'createdByName' ? { ...c, label: 'Sent by' } : c)),
  { key: 'subject', label: 'Subject', render: (f) => f.subject || '—' },
  { key: 'status', label: 'Status', toneList: SENT_STATUSES, render: (f) => <EnumPill list={SENT_STATUSES} value={f.status} /> },
]

/* ─── Upload scans ─────────────────────────────────────────────────────── */
function UploadModal({ open, onClose, onDone }) {
  const [files, setFiles] = useState([])
  const [number, setNumber] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const left = files.filter((f) => f.state !== 'done')

  function leave() {
    if (busy) return
    const added = files.length - left.length
    setFiles([])
    setNumber('')
    setError('')
    onClose()
    if (added) onDone(added)
  }

  function pick(list) {
    setError('')
    const picked = [...list]
    if (picked.length > MAX_UPLOAD) setError(`Up to ${MAX_UPLOAD} files at once. The first ${MAX_UPLOAD} are chosen.`)
    setFiles(picked.slice(0, MAX_UPLOAD).map((file, i) => ({ key: `${i}-${file.name}`, file, state: 'ready' })))
  }

  async function start() {
    setBusy(true)
    setError('')
    let failed = 0
    let added = files.length - left.length
    for (const f of left) {
      const mark = (patch) => setFiles((prev) => prev.map((x) => (x.key === f.key ? { ...x, ...patch } : x)))
      mark({ state: 'busy', note: '' })
      try {
        await crm.uploadFax(f.file, number)
        added += 1
        mark({ state: 'done' })
      } catch (err) {
        failed += 1
        mark({ state: 'failed', note: err.message })
      }
    }
    setBusy(false)
    if (!failed) {
      setFiles([])
      setNumber('')
      onClose()
      onDone(added)
    }
  }

  const text = { ready: '', busy: 'Adding…', done: 'Added', failed: 'Not added' }
  return (
    <Modal
      open={open}
      size="md"
      title="Upload scans"
      subtitle="For faxes from a paper machine or another fax service. Scan or photograph them first."
      onClose={leave}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={leave}>{files.some((f) => f.state === 'done') ? 'Close' : 'Cancel'}</Button>
          <Button disabled={busy || left.length === 0} onClick={start}>{busy ? 'Adding…' : files.some((f) => f.state === 'failed') ? 'Try again' : left.length > 1 ? `Add ${left.length} faxes` : 'Add fax'}</Button>
        </>
      }
    >
      <Alert tone="warn">{error}</Alert>
      <label className="block text-[12.5px] font-semibold text-navy">
        Files
        <input type="file" multiple accept={FAX_FILES} disabled={busy} className={INPUT} onChange={(e) => pick(e.target.files)} />
        <span className="mt-1 block text-[11.5px] font-normal text-mist-600">Up to {MAX_UPLOAD} files, 10 MB each. PDF, TIFF, JPG or PNG. One file can hold several patients; you split it later.</span>
      </label>
      {files.length > 0 && (
        <ul className="m-0 mt-3 max-h-56 list-none overflow-y-auto rounded-[5px] border border-mist-200 p-0">
          {files.map((f) => (
            <li key={f.key} className="border-b border-mist-100 px-3 py-2 text-[13px] last:border-0">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-navy">{f.file.name}</span>
                <span className={`shrink-0 font-semibold ${f.state === 'failed' ? 'text-danger-700' : f.state === 'done' ? 'text-success-700' : 'text-mist-600'}`}>{text[f.state]}</span>
              </div>
              {f.note && <p className="m-0 text-[12px] text-danger-700">{f.note}</p>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        <Field field={{ name: 'n', label: 'Sender’s fax number', type: 'tel', placeholder: '(555) 555-0100', hint: 'Optional. It helps Utessa find the office and its referrals. Use it only when all files came from the same office.' }} value={number} onChange={setNumber} />
      </div>
    </Modal>
  )
}

/* ─── Send ─────────────────────────────────────────────────────────────── */
const BLANK = { faxNumber: '', partyName: '', patientId: '', subject: '', documentType: 'Medical records', coverPage: true, coverNote: '' }

function SendFaxModal({ open, to, name, onClose, onSaved }) {
  const [f, setF] = useState({ ...BLANK, faxNumber: to, partyName: name })
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }))

  async function submit() {
    if (!file) {
      setError('Attach the document.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.append('direction', 'OUT')
      Object.entries(f).forEach(([k, v]) => { if (v !== '' && (k !== 'coverNote' || f.coverPage)) form.append(k, String(v)) })
      form.append('file', file)
      await crm.createFax(form)
      setFile(null)
      setF(BLANK)
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      size="md"
      title="Send a fax"
      subtitle="To send a referral, open it and choose “Send referral”."
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? 'Uploading…' : 'Send fax'}</Button>
        </>
      }
    >
      <Alert>{error}</Alert>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field field={{ name: 'fn', label: 'Fax number *', type: 'tel', placeholder: '(555) 555-0100' }} value={f.faxNumber} onChange={set('faxNumber')} />
        <Field field={{ name: 'pn', label: 'Recipient' }} value={f.partyName} onChange={set('partyName')} />
        <label className="block text-[12.5px] font-semibold text-navy sm:col-span-2">About patient (optional)<PatientPicker value={f.patientId} onChange={set('patientId')} /></label>
        <Field field={{ name: 's', label: 'Subject' }} value={f.subject} onChange={set('subject')} />
        <Field field={{ name: 'dt', label: 'Document type', type: 'select', options: FAX_DOC_TYPES, noEmpty: true }} value={f.documentType} onChange={set('documentType')} />
        <Field field={{ name: 'file', label: 'Document *', type: 'file', accept: FAX_FILES, span: 2, hint: 'PDF, TIFF, JPG or PNG, up to 10 MB.' }} onChange={setFile} />
        <Field field={{ name: 'cp', label: 'Add a cover page with the confidentiality notice', type: 'checkbox', span: 2 }} value={f.coverPage} onChange={set('coverPage')} />
        {f.coverPage && <Field field={{ name: 'cn', label: 'Cover page note', type: 'textarea', hint: 'Do not name the patient here. The cover page may be seen by others.' }} value={f.coverNote} onChange={set('coverNote')} />}
      </div>
    </Modal>
  )
}
