import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Button, ConfirmModal, DataTable, FilterSelect, FormModal, PageHeader, Pill, SearchInput, Segmented, Toolbar,
  AppLink, bulkResult, deleteAction, fmtDate, useCanOpen, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { ops } from './opsApi'
import {
  DOC_CATALOG, DueCell, EXPIRING_DOCS, LinkButton, UploadModal, daysUntil, fileMatches, fmtSize, personName, personOptions, requiredDocs, useFileViewer,
} from './opsShared'
import { expiryDateError } from '../../shared/validation/contact'

/** Small icon and one-line description for each column in the + list. */
const DOC_COLUMN_INFO = {
  person: ['person', 'Provider or staff member'],
  docType: ['text', 'Document, opens a preview'],
  category: ['status', 'Kind of document'],
  expiresOn: ['date', 'Turns yellow 90 days before it expires, red in the last 30 days'],
  name: ['text', 'File name and size'],
  createdAt: ['date', 'Date added and who added it'],
}

/** Credentialing, HR and compliance documents for every provider and staff member. */
const DOC_DEFAULT_COLUMNS = ['person', 'docType', 'category', 'expiresOn', 'name', 'createdAt', 'actions']
const DOC_COLUMN_TABS = [{ key: 'details', label: 'Document details', caption: 'Person, document, expiry and file' }]

export default function DocumentVaultPage() {
  const [view, setView] = useState('all')
  const [people, setPeople] = useState([])
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [fCat, setFCat] = useState('ALL')
  const [fPerson, setFPerson] = useState('ALL')
  const [fStatus, setFStatus] = useState('ALL')
  const [upload, setUpload] = useState(null)
  const [edit, setEdit] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [toast, showToast] = useToast()
  const viewer = useFileViewer()
  const canOpen = useCanOpen()
  // The vault reads both people lists (the server allows it for vault users); links to the
  // people pages only work when the role can open those pages.
  const canProviders = canOpen('/app/providers') || canOpen('/app/document-vault')
  const canStaff = canOpen('/app/staff') || canOpen('/app/document-vault')

  async function load() {
    setLoading(true)
    try {
      const [p, s, f] = await Promise.all([
        (canProviders ? ops.providers() : Promise.resolve([])).catch((e) => { if (e.status === 403) return []; throw e }),
        (canStaff ? ops.staff() : Promise.resolve([])).catch((e) => { if (e.status === 403) return []; throw e }),
        ops.files('VAULT'),
      ])
      const map = new Map()
      ;[...p, ...s].forEach((m) => map.set(m.id, m))
      setPeople([...map.values()].filter((m) => m.status !== 'INACTIVE').sort((a, b) => personName(a).localeCompare(personName(b))))
      setFiles(f)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const byId = useMemo(() => Object.fromEntries(people.map((m) => [m.id, m])), [people])
  const rows = files.filter((f) => byId[f.staffId]).map((f) => ({ ...f, person: personName(byId[f.staffId]) }))
  const expired = rows.filter((f) => f.expiresOn && daysUntil(f.expiresOn) < 0)
  const soon = rows.filter((f) => f.expiresOn && daysUntil(f.expiresOn) >= 0 && daysUntil(f.expiresOn) <= 90)

  const missing = useMemo(() => people.map((m) => {
    const have = new Set(files.filter((f) => f.staffId === m.id).map((f) => f.docType))
    const req = requiredDocs(m)
    return { id: m.id, person: m, name: personName(m), missing: req.filter((t) => !have.has(t)), required: req.length }
  }).filter((r) => r.missing.length), [people, files])

  const shownDocs = (view === 'expiring' ? [...expired, ...soon] : rows).filter((f) =>
    fileMatches(f, q, [f.person, byId[f.staffId]?.designation, byId[f.staffId]?.jobTitle])
    && (fCat === 'ALL' || f.category === fCat)
    && (fPerson === 'ALL' || f.staffId === fPerson)
    && (fStatus === 'ALL'
      || (fStatus === 'expired' && f.expiresOn && daysUntil(f.expiresOn) < 0)
      || (fStatus === 'soon' && f.expiresOn && daysUntil(f.expiresOn) >= 0 && daysUntil(f.expiresOn) <= 90)
      || (fStatus === 'current' && (!f.expiresOn || daysUntil(f.expiresOn) > 90))))

  // Missing view: search the person (name, role) and the names of the documents they are missing
  const shownMissing = missing.filter((r) => {
    const needle = q.trim().toLowerCase()
    return (!needle || [r.name, r.person.designation, r.person.jobTitle, ...r.missing].some((x) => String(x || '').toLowerCase().includes(needle)))
      && (fPerson === 'ALL' || r.id === fPerson)
  })

  const docColumns = [
    { key: 'person', label: 'Person', locked: true, render: (f) => <AppLink to={`${byId[f.staffId]?.provider ? '/app/providers' : '/app/staff'}/${f.staffId}`} className="font-semibold text-ink-950 hover:text-brand-700">{f.person}</AppLink> },
    { key: 'docType', label: 'Document', render: (f) => <button type="button" className="text-left font-semibold text-brand-700 hover:underline" onClick={() => viewer.open(f)}>{f.docType || f.name}</button> },
    { key: 'category', label: 'Category' },
    { key: 'expiresOn', label: 'Expires', render: (f) => <DueCell date={f.expiresOn} />, sortValue: (f) => f.expiresOn || '9999' },
    { key: 'name', label: 'File', render: (f) => <span className="block max-w-[16rem] truncate text-mist-600" title={f.name}>{f.name} · {fmtSize(f.sizeBytes)}</span> },
    { key: 'createdAt', label: 'Added', render: (f) => `${fmtDate(f.createdAt)}${f.uploadedBy ? ` · ${f.uploadedBy}` : ''}` },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'role', label: 'Role', desc: 'Person’s role in the practice', render: (f) => byId[f.staffId]?.designation || byId[f.staffId]?.jobTitle },
    { key: 'kind', label: 'Provider or staff', desc: 'Whether the person is a provider', type: 'status', render: (f) => (byId[f.staffId] ? (byId[f.staffId].provider ? 'Provider' : 'Staff') : null) },
    { key: 'uploadedBy', label: 'Uploaded by', desc: 'Who added the file', type: 'person' },
    { key: 'sizeBytes', label: 'Size', desc: 'File size', type: 'number', nowrap: true, render: (f) => fmtSize(f.sizeBytes) },
    { key: 'contentType', label: 'File type', desc: 'PDF, image, Word…', type: 'status', render: (f) => (f.contentType || '').split('/').pop()?.toUpperCase() },
    { key: 'notes', label: 'Notes', desc: 'Notes on the document' },
    { key: 'updatedAt', label: 'Updated', desc: 'Last change', type: 'date', nowrap: true, render: (f) => fmtDate(f.updatedAt) },
  ]
  const docActions = (sel) => [
    sel.length === 1 && { label: 'Download', href: ops.fileUrl(sel[0].id, true), download: true },
    sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => setEdit(sel[0]) },
    deleteAction(sel, {
      one: sel[0].name || 'document', many: 'documents', message: 'This cannot be undone.', remove: (f) => ops.deleteFile(f.id),
      after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : undefined); load() },
    }),
  ]

  const missColumns = [
    { key: 'name', label: 'Person', render: (r) => <AppLink to={`${r.person.provider ? '/app/providers' : '/app/staff'}/${r.id}`} className="font-semibold text-ink-950 hover:text-brand-700">{r.name}</AppLink> },
    { key: 'role', label: 'Role', render: (r) => r.person.designation || r.person.jobTitle },
    { key: 'count', label: 'On file', sortValue: (r) => r.required - r.missing.length, render: (r) => `${r.required - r.missing.length} of ${r.required}` },
    {
      key: 'missing', label: 'Missing', sortable: false,
      render: (r) => (
        <span className="flex flex-wrap gap-1">
          {r.missing.map((d) => (
            <button key={d} type="button" onClick={() => setUpload({ staffId: r.id, category: DOC_CATALOG.find(([, t]) => t.includes(d))?.[0] || 'Other', docType: d })} title="Upload this document">
              <Pill tone="amber">{d}</Pill>
            </button>
          ))}
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Document vault"
        subtitle="Credentialing, HR and compliance documents for every provider and staff member, with expiration tracking and a list of what is still missing."
        actions={<Button onClick={() => setUpload({ category: 'Credentialing file', docType: '' })}><Icon name="upload" className="h-4 w-4" /> Upload document</Button>}
      />
      <Alert>{error}</Alert>
      <Alert tone="error">{viewer.error}</Alert>
      <Toolbar right={<Segmented value={view} onChange={setView} options={[{ value: 'all', label: 'All documents' }, { value: 'missing', label: 'Missing required' }, { value: 'expiring', label: 'Expired or expiring' }]} />}>
        <SearchInput value={q} onChange={setQ} placeholder={view === 'missing' ? 'Search person or missing document…' : 'Search person, document, notes, date…'} />
        {view === 'missing' && <FilterSelect label="Person" value={fPerson} onChange={setFPerson} allLabel="Everyone" options={personOptions(people)} />}
        {view !== 'missing' && (
          <>
            <FilterSelect label="Category" value={fCat} onChange={setFCat} allLabel="Any category" allCount={rows.length} options={DOC_CATALOG.map(([c]) => ({ value: c, label: c, count: rows.filter((f) => f.category === c).length }))} />
            <FilterSelect label="Person" value={fPerson} onChange={setFPerson} allLabel="Everyone" options={personOptions(people)} />
            {view === 'all' && <FilterSelect label="Status" value={fStatus} onChange={setFStatus} allLabel="Any" allCount={rows.length} options={[{ value: 'expired', label: 'Expired', count: expired.length }, { value: 'soon', label: 'Expiring in 90 days', count: soon.length }, { value: 'current', label: 'Current', count: rows.length - expired.length - soon.length }]} />}
          </>
        )}
      </Toolbar>
      {view === 'missing'
        ? <DataTable columns={missColumns} rows={shownMissing} loading={loading} empty={missing.length ? 'No one matches this search.' : 'Everyone has their required documents on file.'} />
        : <DataTable columns={docColumns} actions={docActions} tableKey="docvault" columnInfo={DOC_COLUMN_INFO} defaultColumns={DOC_DEFAULT_COLUMNS} columnTabs={DOC_COLUMN_TABS} rows={shownDocs} loading={loading} empty={rows.length ? 'No documents match this search or these filters.' : 'No documents yet. Upload IDs, licenses, certificates and signed forms here.'} />}

      <UploadModal
        open={Boolean(upload)}
        title="Upload a document"
        subtitle="Saved to the person’s file. Documents with an expiration date are tracked."
        initial={upload || {}}
        fields={[
          { name: 'staffId', label: 'Person *', required: true, type: 'select', options: personOptions(people), span: 2 },
          { name: 'category', label: 'Category *', required: true, type: 'select', noEmpty: true, options: DOC_CATALOG.map(([c]) => c) },
          { name: 'docType', label: 'Document type *', required: true, type: 'select', options: (v) => DOC_CATALOG.find(([c]) => c === v.category)?.[1] || [] },
          { name: 'expiresOn', label: 'Expires', type: 'date', show: (v) => EXPIRING_DOCS.has(v.docType), validate: (v) => expiryDateError(v, { label: 'Expiry date' }) },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        onClose={() => setUpload(null)}
        onSubmit={async (file, v) => {
          await ops.uploadFile('VAULT', file, { staffId: v.staffId, category: v.category, docType: v.docType, expiresOn: v.expiresOn, notes: v.notes })
          showToast('Uploaded')
          load()
        }}
      />
      <FormModal
        open={Boolean(edit)}
        size="md"
        title="Edit document details"
        initial={edit ? { category: edit.category || 'Other', docType: edit.docType || '', expiresOn: edit.expiresOn || '', notes: edit.notes || '', staffId: edit.staffId } : {}}
        sections={[{
          fields: [
            { name: 'staffId', label: 'Person', type: 'select', noEmpty: true, options: personOptions(people), span: 2 },
            { name: 'category', label: 'Category', type: 'select', noEmpty: true, options: DOC_CATALOG.map(([c]) => c) },
            { name: 'docType', label: 'Document type', type: 'select', options: (v) => DOC_CATALOG.find(([c]) => c === v.category)?.[1] || [] },
            { name: 'expiresOn', label: 'Expires', type: 'date', validate: (v) => expiryDateError(v, { label: 'Expiry date' }) },
            { name: 'notes', label: 'Notes', type: 'textarea' },
          ],
        }]}
        onClose={() => setEdit(null)}
        onSubmit={async (v) => {
          await ops.updateFile(edit.id, { ...v, expiresOn: v.expiresOn || null, clearExpiry: !v.expiresOn })
          setEdit(null)
          showToast('Saved')
          load()
        }}
      />
      <ConfirmModal
        open={Boolean(confirm)}
        title="Delete document?"
        message={`Delete ${confirm?.docType || confirm?.name} for ${confirm?.person}? This cannot be undone.`}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try { await ops.deleteFile(confirm.id); showToast('Deleted'); load() } catch (e) { showToast(e.message, 'error') }
          setConfirm(null)
        }}
      />
      {viewer.node}
      {toast}
    </div>
  )
}
