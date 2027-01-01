import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Alert, Button, Card, ConfirmModal, DataTable, DetailGrid, FormModal, Loading, PageHeader, Pill, bulkResult, deleteAction, fmtDate, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { useAuth } from '../../shared/auth/AuthContext'
import { canManageTeam } from '../../shared/security/roles'
import { ops } from './opsApi'
import {
  CREDENTIAL_TYPES, DOC_CATALOG, DueCell, EXPIRING_DOCS, HistoryList, LinkButton, UploadModal, categoryOf, dueState, fmtSize, openItemTone,
  personName, requiredDocs, useFileViewer,
  FindBox, ProfileHeader, fileMatches, trackerRowMatch,
} from './opsShared'
import { inviteAfterSave, staffFromRow, staffSections, toStaffPayload } from './staffFormConfig'
import { ENROLL_TONE, EnrollmentModal, enrollmentScope } from './InsuranceCredentialingPage'
import { PRIV_TONE, PrivilegeModal } from './HospitalPrivilegesPage'
import { TrackerRowModal, TrackerTable } from './TrackersPage'
import ProfileLayoutEditor from './ProfileLayoutEditor'
import countTone from '../../shared/ui/countTone'
import { CaqhModal, ChecksSection } from './officialChecks'
import ApplicationFile from './ApplicationFile'
import PrepareApplication from './PrepareApplication'
import { flattenItems, folderIconStyle, itemKeys, mergeLayout, resolveTree } from './profileLayout'

const STATUS_LABEL = { ACTIVE: 'Active', ONBOARDING: 'Onboarding', SUSPENDED: 'Suspended', INACTIVE: 'Inactive' }
const ITEM_LABEL = { EXPIRED: 'Expired', ACTION: 'Action needed', MISSING: 'Missing', DUE: 'Due soon' }
const COMP_TONE = { 'Fully compliant': 'green', 'Enrollment in progress': 'blue', 'Renewal coming up': 'amber', 'Action needed': 'red' }

/* Files kept with a section: what the upload is filed as in the document vault. */
const SECTION_DOCS = {
  lic: ['Licenses and certifications', 'License copy'],
  dea: ['Licenses and certifications', 'DEA certificate'],
  board: ['Licenses and certifications', 'Board certificate'],
  creds: ['Licenses and certifications', 'Specialty or registry certificate'],
  caqh: ['Credentialing file', 'CAQH attestation'],
  npi: ['Credentialing file', 'Other document'],
  hp: ['Hospital privileges', 'Hospital privileges letter'],
  payers: ['Payer enrollment', 'Payer approval / welcome letter'],
}

const initialsOf = (n) => String(n || '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'

/** Short credential from the provider type, e.g. "Nurse practitioner (APRN / CRNP)" → "APRN". */
function credentialSuffix(designation) {
  const d = String(designation || '').trim()
  const inBrackets = d.match(/\(([^)]+)\)/)
  if (inBrackets) return inBrackets[1].split('/')[0].trim()
  return /^[A-Z][A-Z.-]{1,9}$/.test(d) ? d : ''
}

const PANEL_KEY = 'utessa.profilePanel.collapsed'
/* Square icon button, same as the collapse button on the main page list */
const railBtn = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-mist-500 transition-colors hover:bg-mist-50 hover:text-ink-950'

const mask = (v) => (v ? `${String(v).slice(0, 2)}•••••${String(v).slice(-2)}` : '')

/** Full profile for one provider (mode="provider") or staff member (mode="staff"), laid out as a folder tree of sections. */
export default function PersonProfilePage({ mode = 'provider' }) {
  const { id } = useParams()
  const isProvider = mode === 'provider'
  const canInvite = canManageTeam(useAuth().user?.role)
  const base = isProvider ? '/app/providers' : '/app/staff'
  const [person, setPerson] = useState(null)
  const [section, setSection] = useState('overview')
  const [folderOpen, setFolderOpen] = useState({})
  const [layoutOpen, setLayoutOpen] = useState(false)
  const [showAllOpen, setShowAllOpen] = useState(false)
  const [find, setFind] = useState('')
  // Folder panel collapsed to a narrow rail; remembered on this device, like the main page list
  const [panelCollapsed, setPanelCollapsed] = useState(() => { try { return localStorage.getItem(PANEL_KEY) === '1' } catch { return false } })
  const setPanel = (collapsed, focusSearch = false) => {
    setPanelCollapsed(collapsed)
    try { localStorage.setItem(PANEL_KEY, collapsed ? '1' : '0') } catch { /* private window: just don't remember */ }
    if (focusSearch) setTimeout(() => document.querySelector('nav[aria-label="Profile sections"] input[type="search"]')?.focus(), 0)
  }
  const [reveal, setReveal] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState({ compliance: null, enrollments: [], payers: [], privileges: [], facilities: [], trackers: [], rows: [], files: [], options: null, layout: null, changes: [], checks: null })
  const [loading, setLoading] = useState(true)
  const [editOpen, setEditOpen] = useState(false)
  const [cred, setCred] = useState(null)
  const [enroll, setEnroll] = useState(null)
  const [preparing, setPreparing] = useState(null)
  const [priv, setPriv] = useState(null)
  const [rowEdit, setRowEdit] = useState(null)
  const [upload, setUpload] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [caqhOpen, setCaqhOpen] = useState(false)
  const [toast, showToast] = useToast()
  const viewer = useFileViewer()

  async function load() {
    setLoading(true)
    try {
      const list = isProvider ? await ops.providers() : await ops.staff()
      const m = list.find((x) => x.id === id)
      if (!m) throw new Error(`${isProvider ? 'Provider' : 'Staff member'} not found.`)
      setPerson(m)
      const scope = isProvider ? 'PROVIDER' : 'STAFF'
      const [trackers, rows, files, layout, changes, checks, extra] = await Promise.all([
        ops.trackers(scope).catch(() => []),
        ops.trackerRows({ staffId: id }).catch(() => []),
        ops.files('VAULT', { staffId: id }).catch(() => []),
        ops.profileLayout(scope).catch(() => null),
        ops.credentialHistory(id, isProvider).catch(() => []),
        ops.personChecks(id).catch(() => null),
        isProvider
          ? Promise.all([ops.compliance(), ops.enrollments.list({ staffId: id }), ops.payers.list(), ops.privileges.list(), ops.facilities.list(), ops.credOptions()])
          : Promise.resolve(null),
      ])
      const next = { trackers, rows, files, layout, changes, checks, compliance: null, enrollments: [], payers: [], privileges: [], facilities: [], options: null }
      if (extra) {
        const [comp, en, py, pr, fa, opt] = extra
        Object.assign(next, { compliance: comp.find((c) => c.staffId === id) || null, enrollments: en, payers: py, privileges: pr.filter((p) => p.staffId === id), facilities: fa, options: opt })
      }
      setData(next)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function saveRecord(values) {
    const body = toStaffPayload(values, { forceProvider: isProvider })
    const saved = isProvider ? await ops.updateProvider(id, body) : await ops.updateStaff(id, body)
    setPerson(saved)
    return saved
  }

  async function saveCredentials(list) {
    // Keep every stored field exactly as it is (staffFromRow would fill empty ones with form defaults)
    const values = staffFromRow(person)
    Object.keys(values).forEach((k) => { if (k in person) values[k] = person[k] ?? '' })
    values.credentials = list
    await saveRecord(values)
  }

  const payerById = useMemo(() => Object.fromEntries(data.payers.map((p) => [p.id, p])), [data.payers])
  const facById = useMemo(() => Object.fromEntries(data.facilities.map((f) => [f.id, f])), [data.facilities])

  if (loading && !person) return <Loading />
  if (!person) return <div><PageHeader title="Profile" /><Alert>{error}</Alert><Link to={base} className="text-sm font-semibold text-brand-700">Back to the list</Link></div>

  const name = personName(person)
  const comp = data.compliance
  const req = requiredDocs(person)
  const haveTypes = new Set(data.files.map((f) => f.docType))
  const missingDocs = req.filter((t) => !haveTypes.has(t))
  const visibleTrackers = data.trackers.filter((t) => !t.hidden)
  const otherCreds = (person.credentials || []).map((c, i) => ({ ...c, id: c.id || `c${i}`, index: i }))
  const trackerByName = Object.fromEntries(visibleTrackers.map((t) => [t.name, t]))

  /* Which section an open compliance item belongs to (used for counts and the "Open" links). */
  function sectionOfItem(i) {
    if (i.kind === 'License') return 'lic'
    if (i.kind === 'DEA') return 'dea'
    if (i.kind === 'NPI') return 'npi'
    if (i.kind === 'CAQH') return 'caqh'
    if (i.kind === 'Checks') return 'checks'
    if (i.kind === 'Application') return 'file'
    if (i.kind === 'Board') return 'board'
    if (i.kind === 'Credential') return 'creds'
    if (i.kind === 'Privileges') return 'hp'
    if (i.kind === 'Document') return 'docs'
    if (i.kind === 'Payer') {
      // Longest name first, so "Medicaid MCO: …" is not filed under "Medicaid"
      const p = [...data.payers].sort((a, b) => b.shortName.length - a.shortName.length)
        .find((x) => i.label.startsWith(`${x.shortName} `) || i.label.startsWith(`${x.shortName}:`))
      return p && data.enrollments.some((e) => e.payerId === p.id) ? `p:${p.id}` : 'payers'
    }
    if (i.kind === 'Malpractice') { const t = visibleTrackers.find((x) => x.code === 'mal'); return t ? `t:${t.id}` : 'overview' }
    if (i.kind === 'CME') { const t = visibleTrackers.find((x) => x.code === 'cme'); return t ? `t:${t.id}` : 'overview' }
    if (i.kind === 'Onboarding') { const t = visibleTrackers.find((x) => x.code === 'onb'); return t ? `t:${t.id}` : 'overview' }
    const t = trackerByName[i.kind]
    return t ? `t:${t.id}` : 'overview'
  }
  const counts = {}
  const late = {} // sections with something red inside: their number box is red, the others are yellow
  ;(comp?.openItems || []).forEach((i) => {
    const k = sectionOfItem(i)
    counts[k] = (counts[k] || 0) + 1
    if (openItemTone(i) === 'red') late[k] = true
  })
  if (!isProvider) {
    data.rows.forEach((r) => {
      const t = data.trackers.find((x) => x.id === r.tabId)
      t?.fields.filter((f) => f.type === 'expiry' || f.id === 'due').forEach((f) => { const st = r.vals?.status === 'Done' ? null : dueState(r.vals?.[f.id]); if (st && st.n <= 90) { counts[`t:${t.id}`] = (counts[`t:${t.id}`] || 0) + 1; if (st.tone === 'red') late[`t:${t.id}`] = true } })
    })
    if (missingDocs.length) counts.docs = missingDocs.length
    const found = (data.checks?.findings || []).filter((f) => ['OPEN', 'CONFIRMED'].includes(f.status))
    if (found.length) { counts.checks = found.length; late.checks = true }
  }
  const lateIn = (node) => itemKeys(node).some((k) => late[k])

  /* ── Folder tree: the practice's own layout (or the default one) ─────── */
  const layout = mergeLayout(data.layout?.layout, { isProvider, trackers: visibleTrackers })
  const tree = resolveTree(layout, { isProvider, person, trackers: visibleTrackers, payers: data.payers, enrollments: data.enrollments })
  const allItems = flattenItems(tree)
  const current = allItems.find((i) => i.key === section)
  const isFolderOpen = (f) => itemKeys(f).includes(section) || (f.id in folderOpen ? folderOpen[f.id] : f.open)

  /* ── Dates and activity ──────────────────────────────────────────── */
  const upcoming = []
  const pushDate = (date, label, key) => { const st = dueState(date); if (st && st.n >= -365) upcoming.push({ date, label, st, key }) }
  pushDate(person.licenseExpiresOn, 'State license', 'lic')
  pushDate(person.deaExpiresOn, 'DEA registration', 'dea')
  pushDate(data.checks?.caqh?.dueOn, 'CAQH attestation', 'caqh')
  pushDate(person.boardExpiresOn, person.boardName || 'Board certification', 'board')
  otherCreds.forEach((c) => pushDate(c.expiresOn, c.label || c.type, 'creds'))
  data.enrollments.forEach((e) => e.recredDue && pushDate(e.recredDue, `${payerById[e.payerId]?.shortName || 'Payer'} re-credentialing`, `p:${e.payerId}`))
  data.privileges.forEach((p) => p.reappointDue && pushDate(p.reappointDue, `${facById[p.facilityId]?.name || 'Facility'} reappointment`, 'hp'))
  data.rows.forEach((r) => {
    const t = data.trackers.find((x) => x.id === r.tabId)
    t?.fields.filter((f) => f.type === 'expiry').forEach((f) => r.vals?.[f.id] && pushDate(r.vals[f.id], `${t.name} · ${f.label}`, `t:${t.id}`))
  })
  data.files.forEach((f) => f.expiresOn && pushDate(f.expiresOn, f.docType || f.name, 'docs'))
  upcoming.sort((a, b) => a.date.localeCompare(b.date))
  const future = upcoming.filter((u) => u.st.n >= 0)

  const activity = [
    ...data.enrollments.flatMap((e) => (e.history || []).map((h) => ({ ...h, what: payerById[e.payerId]?.shortName || 'Payer', key: `p:${e.payerId}` }))),
    ...data.privileges.flatMap((p) => (p.history || []).map((h) => ({ ...h, what: facById[p.facilityId]?.name || 'Facility', key: 'hp' }))),
    ...data.changes.map((c) => ({ date: c.createdAt, what: c.field, status: c.oldValue === c.newValue ? 'changed' : c.oldValue == null ? (['added', 'changed', 'updated'].includes(c.newValue) ? c.newValue : `added ${c.newValue}`) : c.newValue == null ? (c.oldValue === 'removed' ? 'removed' : `removed ${c.oldValue}`) : `${c.oldValue} → ${c.newValue}`, by: c.changedBy, key: 'notes' })),
    ...data.files.map((f) => ({ date: f.createdAt, what: 'Document', status: `${f.docType || f.name} added`, by: f.uploadedBy, key: 'docs' })),
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)))

  /* Header detail line: office · specialty or title · status (if not active) · joining date */
  const joined = person.startDate ? new Date(`${String(person.startDate).slice(0, 10)}T00:00:00`) : null
  const headerMeta = [
    person.location,
    isProvider ? (person.specialty || person.jobTitle) : (person.designation || person.jobTitle),
    person.status && person.status !== 'ACTIVE' ? STATUS_LABEL[person.status] : null,
    joined && !Number.isNaN(joined.getTime()) ? `Joined ${joined.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}` : null,
  ].filter(Boolean)
  const overdueCount = (comp?.openItems || []).filter((i) => i.state === 'EXPIRED' || (i.days != null && i.days < 0)).length

  const go = (key) => { setSection(key); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  /* ── Search: folders, sections and the documents on file ──────────── */
  const needle = find.trim().toLowerCase()
  const hit = (s) => String(s || '').toLowerCase().includes(needle)
  const itemByKey = Object.fromEntries(allItems.map((i) => [i.key, i]))
  /** The section a document lives in: the one it was uploaded to, else the one for its type, else Documents. */
  const sectionOfFile = (f) => {
    const rowTab = f.linkRef?.startsWith('row:') ? data.rows.find((r) => r.id === f.linkRef.split(':')[1])?.tabId : null
    const linked = f.linkRef?.startsWith('sec:') ? f.linkRef.slice(4) : rowTab ? `t:${rowTab}` : null
    const byType = Object.keys(SECTION_DOCS).find((k) => SECTION_DOCS[k][1] === f.docType)
    return [linked, byType, 'docs'].find((k) => k && itemByKey[k]) || null
  }
  const results = []
  if (needle) {
    const walkFolders = (nodes, path, ids) => nodes.forEach((n) => {
      if (n.kind !== 'folder') return
      if (hit(n.name)) {
        results.push({
          type: 'folder', id: `f:${n.id}`, label: n.name, where: path.join(' › '),
          icon: <Icon name="folder" className="mt-0.5 h-4 w-4 shrink-0" style={folderIconStyle(n.color, n.icon)} />,
          pick: () => { setFolderOpen((c) => ({ ...c, ...Object.fromEntries([...ids, n.id].map((x) => [x, true])) })) },
        })
      }
      walkFolders(n.children, [...path, n.name], [...ids, n.id])
    })
    walkFolders(tree, [], [])
    allItems.filter((i) => hit(i.label) || hit(i.description)).forEach((i) => results.push({
      type: 'section', id: `s:${i.key}`, label: i.label, where: i.folder, pick: () => go(i.key),
    }))
    // Tracker rows: every column the practice defined (dates as written and as shown; hidden money is skipped)
    data.rows.forEach((r) => {
      const t = visibleTrackers.find((x) => x.id === r.tabId)
      const item = t && itemByKey[`t:${t.id}`]
      if (!item) return
      const match = trackerRowMatch(t.fields, r.vals, needle)
      if (!match) return
      const title = t.fields.filter((f) => ['text', 'select', undefined].includes(f.type)).map((f) => r.vals?.[f.id]).find(Boolean) || t.name
      const value = match.type === 'date' || match.type === 'expiry' ? fmtDate(r.vals[match.id]) : String(r.vals[match.id])
      results.push({
        type: 'record', id: `r:${r.id}`, label: String(title), sub: String(title) === value ? '' : `${match.label}: ${value}`,
        where: [item.folder, item.label].filter(Boolean).join(' › '), pick: () => go(item.key),
      })
    })
    data.files.filter((f) => fileMatches(f, needle)).forEach((f) => {
      const k = sectionOfFile(f)
      results.push({
        type: 'file', id: `d:${f.id}`, label: f.docType || f.name, sub: f.docType && f.name !== f.docType ? f.name : '',
        where: k ? [itemByKey[k].folder, itemByKey[k].label].filter(Boolean).join(' › ') : 'Documents',
        pick: () => { if (k) go(k); viewer.open(f) },
      })
    })
  }

  /* ── Section building blocks ─────────────────────────────────────── */
  function SectionFiles({ k, custom }) {
    const [cat, type] = SECTION_DOCS[k] || ['Other', 'Other document']
    const files = data.files.filter((f) => f.linkRef === `sec:${k}` || (SECTION_DOCS[k] && f.docType === type))
    // A Documents section the practice added: the file is named freely (defaults to the section name) and can expire.
    const preset = custom ? { category: 'Other', docType: custom, linkRef: `sec:${k}`, custom: true } : { category: cat, docType: type, linkRef: `sec:${k}` }
    return (
      <Card title={custom ? 'Files' : 'Files in this section'} subtitle={`${files.length} file${files.length === 1 ? '' : 's'}`} actions={<Button size="sm" variant={custom ? 'primary' : 'secondary'} onClick={() => setUpload(preset)}><Icon name="upload" className="h-3.5 w-3.5" /> Upload file</Button>} bodyClassName="p-0">
        <DataTable
          columns={[
            { key: 'name', label: 'File', render: (f) => <button type="button" className="text-left font-semibold text-ink-950 hover:text-brand-700" onClick={() => viewer.open(f)}>{f.name}</button> },
            { key: 'docType', label: 'Document' },
            { key: 'expiresOn', label: 'Expires', render: (f) => <DueCell date={f.expiresOn} /> },
            { key: 'size', label: 'Size', render: (f) => fmtSize(f.sizeBytes) },
            { key: 'createdAt', label: 'Added', render: (f) => fmtDate(f.createdAt) },
          ]}
          actions={fileActions}
          rows={files}
          empty="No files in this section yet."
        />
      </Card>
    )
  }

  // Files tables on this page: tick files on the left to download or delete them
  const fileActions = (sel) => [
    sel.length === 1 && { label: 'Download', href: ops.fileUrl(sel[0].id, true), download: true },
    deleteAction(sel, {
      one: sel[0].name || 'file', many: 'files', message: 'This cannot be undone.', remove: (f) => ops.deleteFile(f.id),
      after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : undefined); load() },
    }),
  ]

  function RecordTable({ rows, numberLabel = 'Number', note }) {
    return (
      <Card bodyClassName="p-0">
        <DataTable
          columns={[
            { key: 'label', label: 'Record', render: (r) => <b className="font-semibold">{r.label}</b> },
            { key: 'number', label: numberLabel, render: (r) => r.number || <span className="text-mist-500">Not on file</span> },
            { key: 'status', label: 'Status', sortable: false, render: (r) => (r.noExp ? (r.number ? <Pill tone="green">On file</Pill> : <Pill tone="amber">Missing</Pill>) : r.number || r.expiresOn ? (dueState(r.expiresOn) ? <Pill tone={dueState(r.expiresOn).tone}>{dueState(r.expiresOn).label}</Pill> : <Pill tone="gray">No expiration set</Pill>) : <Pill tone="amber">Missing</Pill>) },
            { key: 'issuedOn', label: 'Issued', render: (r) => fmtDate(r.issuedOn) },
            { key: 'expiresOn', label: 'Expires', render: (r) => (r.noExp ? 'No expiration' : fmtDate(r.expiresOn)) },
          ]}
          actions={(sel) => [
            sel.length === 1 && { label: 'Renew / update', tone: 'primary', onClick: () => (sel[0].index != null ? setCred(sel[0]) : setEditOpen(true)) },
            sel.every((r) => r.index != null) && {
              label: 'Delete',
              tone: 'danger',
              confirm: { title: sel.length === 1 ? `Remove ${sel[0].label || sel[0].type}?` : `Remove ${sel.length} records?`, message: 'They are removed from this profile.' },
              onClick: async () => {
                const drop = sel.map((r) => r.index)
                try { await saveCredentials((person.credentials || []).filter((_, i) => !drop.includes(i))); showToast('Removed'); load() } catch (e) { showToast(e.message, 'error') }
              },
            },
          ]}
          rows={rows.map((r, i) => ({ ...r, id: `rec-${r.index ?? 'x'}-${i}` }))}
          empty="Nothing on file yet."
        />
        {note && <p className="m-0 border-t border-mist-200 px-4 py-2.5 text-[12.5px] text-mist-600">{note}</p>}
      </Card>
    )
  }

  function renderSection() {
    if (section === 'overview') {
      /* Calm overview: only what needs action now and what is coming up next.
         Everything else lives in the folders (activity is under Records › Notes & activity). */
      const checkItems = (data.checks?.findings || []).filter((f) => ['OPEN', 'CONFIRMED'].includes(f.status)).map((f) => ({ label: f.title, kind: 'Check', state: 'ACTION', __key: 'checks' }))
      const overdueSteps = !isProvider ? data.rows.flatMap((r) => {
        const t = data.trackers.find((x) => x.id === r.tabId)
        return (t?.fields || []).filter((f) => (f.id === 'due' || f.type === 'expiry') && r.vals?.status !== 'Done' && dueState(r.vals?.[f.id])?.n < 0)
          .map((f) => ({ label: `${t.name}: ${r.vals?.task || r.vals?.kind || f.label}`, kind: 'Onboarding', state: 'EXPIRED', days: dueState(r.vals[f.id]).n, __key: `t:${t.id}` }))
      }) : []
      const attention = comp ? comp.openItems : [...missingDocs.map((d) => ({ label: d, kind: 'Document', state: 'MISSING', __key: 'docs' })), ...checkItems, ...overdueSteps]
      const shownAttention = showAllOpen ? attention : attention.slice(0, 3)
      const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`)
      const rowCls = 'flex w-full items-center gap-3 border-t border-mist-100 px-5 py-3 text-left text-[13.5px]'
      return (
        <div className="space-y-4">
          <Card title="Needs attention" bodyClassName="p-0">
            {attention.length ? (
              <>
                {shownAttention.map((i, k) => (
                  <div key={k} className={`${rowCls} ${k === 0 ? 'border-t-0' : ''}`}>
                    <span className="w-[96px] shrink-0"><Pill tone={openItemTone(i)}>{i.days != null && i.state !== 'MISSING' ? (i.days < 0 ? `${Math.abs(i.days)}d overdue` : `${i.days} days`) : ITEM_LABEL[i.state]}</Pill></span>
                    <span className="min-w-0 flex-1 truncate text-ink-950">{i.label}</span>
                    <LinkButton onClick={() => go(i.__key || sectionOfItem(i))}>Open</LinkButton>
                  </div>
                ))}
                {attention.length > 3 && (
                  <button type="button" onClick={() => setShowAllOpen((s) => !s)} className={`${rowCls} font-semibold text-brand-700 hover:bg-mist-25`}>
                    {showAllOpen ? 'Show fewer' : `Show all ${attention.length}`}
                  </button>
                )}
              </>
            ) : <p className="m-0 px-5 py-4 text-sm text-mist-600">Nothing needs attention. Everything tracked is current.</p>}
          </Card>
          <Card title="Coming up" bodyClassName="p-0">
            {future.length ? future.slice(0, 2).map((u, k) => (
              <button key={k} type="button" onClick={() => go(u.key)} className={`${rowCls} justify-between hover:bg-mist-25 ${k === 0 ? 'border-t-0' : ''}`}>
                <span className="min-w-0 truncate text-ink-950">{u.label}</span>
                <span className="shrink-0 text-mist-600">{fmtDate(u.date)} · {inDays(u.st.n)}</span>
              </button>
            )) : <p className="m-0 px-5 py-4 text-sm text-mist-600">No upcoming dates on file.</p>}
          </Card>
        </div>
      )
    }
    if (section === 'lic') {
      return (
        <div className="space-y-4">
          <RecordTable rows={[{ label: [person.licenseType || 'State license', person.licenseState].filter(Boolean).join(' · '), number: person.licenseNumber, expiresOn: person.licenseExpiresOn }, ...otherCreds.filter((c) => c.group === 'State license')]} numberLabel="License number" note="Use Renew / update for each renewal. Upload each license copy below." />
          <SectionFiles k="lic" />
        </div>
      )
    }
    if (section === 'dea') {
      return (
        <div className="space-y-4">
          <RecordTable rows={[{ label: 'DEA registration', number: reveal ? person.deaNumber : mask(person.deaNumber), expiresOn: person.deaExpiresOn }, ...otherCreds.filter((c) => c.group === 'Controlled substances')]} numberLabel="DEA number" note={person.deaNumber ? <>{reveal ? 'The DEA number is shown.' : 'The DEA number is masked.'} <LinkButton onClick={() => setReveal((r) => !r)}>{reveal ? 'Hide' : 'Reveal'}</LinkButton></> : null} />
          <SectionFiles k="dea" />
        </div>
      )
    }
    if (section === 'board') {
      return (
        <div className="space-y-4">
          <RecordTable rows={[{ label: person.boardName || 'Board certification', number: person.boardStatus, expiresOn: person.boardExpiresOn }, ...otherCreds.filter((c) => c.group === 'Board and national certification')]} numberLabel="Status / number" />
          <SectionFiles k="board" />
        </div>
      )
    }
    if (section === 'creds') {
      return (
        <div className="space-y-4">
          <div className="flex justify-end"><Button size="sm" onClick={() => setCred({})}><Icon name="plus" className="h-3.5 w-3.5" /> Add credential</Button></div>
          <RecordTable rows={[...(!isProvider && person.licenseNumber ? [{ label: person.licenseType || 'License', number: person.licenseNumber, expiresOn: person.licenseExpiresOn }] : []), ...otherCreds]} />
          <SectionFiles k="creds" />
        </div>
      )
    }
    if (section === 'npi') {
      return (
        <div className="space-y-4">
          <RecordTable rows={[{ label: 'Individual NPI', number: person.npi, noExp: true }, { label: 'Taxonomy code', number: person.taxonomyCode, noExp: true }]} />
          <SectionFiles k="npi" />
        </div>
      )
    }
    if (section === 'caqh') {
      return (
        <div className="space-y-4">
          <RecordTable rows={[{ label: 'CAQH ProView', number: person.caqhId, noExp: true }, ...otherCreds.filter((c) => c.type === 'CAQH ProView')]} numberLabel="CAQH ID" />
          {person.caqhId && data.checks && (
            <Card title="Attestation" actions={<Button size="sm" onClick={() => setCaqhOpen(true)}>Add attestation date</Button>}>
              <DetailGrid items={[
                ['Last attested', data.checks.caqh.attestedOn ? fmtDate(data.checks.caqh.attestedOn) : 'No date yet'],
                ['Next due', data.checks.caqh.dueOn ? <DueCell date={data.checks.caqh.dueOn} window={30} /> : '—'],
                ['Repeats every', `${data.checks.caqh.cycleDays} days${data.checks.caqh.cycleDays === 180 ? ' (Illinois)' : ''}`],
              ]}
              />
              <p className="m-0 mt-3 text-[12.5px] text-mist-600">Reminders go out 30, 14, 7 and 1 days before. The provider can add the date in My profile too.</p>
            </Card>
          )}
          <SectionFiles k="caqh" />
        </div>
      )
    }
    if (section === 'payers') {
      return (
        <div className="space-y-4">
          <div className="flex justify-end"><Button size="sm" onClick={() => setEnroll({})}><Icon name="plus" className="h-3.5 w-3.5" /> Start enrollment</Button></div>
          <Card bodyClassName="p-0">
            <DataTable
              columns={[
                { key: 'payer', label: 'Payer', render: (e) => <button type="button" className="text-left font-semibold text-ink-950 hover:text-brand-700" onClick={() => go(`p:${e.payerId}`)}>{payerById[e.payerId]?.name}</button> },
                { key: 'status', label: 'Status', render: (e) => <Pill tone={ENROLL_TONE[e.status]} dot>{e.status}</Pill> },
                { key: 'scope', label: 'State · group · plan', render: (e) => enrollmentScope(e) || '—' },
                { key: 'submittedOn', label: 'Submitted', render: (e) => fmtDate(e.submittedOn) },
                { key: 'effectiveOn', label: 'Effective', render: (e) => fmtDate(e.effectiveOn) },
                { key: 'recredDue', label: 'Re-credentialing', render: (e) => <DueCell date={e.recredDue} /> },
              ]}
              actions={(sel) => [sel.length === 1 && { label: 'Update', tone: 'primary', onClick: () => setEnroll(sel[0]) }, sel.length === 1 && { label: 'Prepare application', onClick: () => setPreparing(sel[0]) }]}
              rows={data.enrollments}
              empty="No payer enrollments yet. Start one, or pick “All payers” to open a record with every payer."
            />
          </Card>
          <SectionFiles k="payers" />
        </div>
      )
    }
    if (section.startsWith('p:')) {
      const mine = data.enrollments.filter((x) => x.payerId === section.slice(2))
      const p = payerById[section.slice(2)]
      if (!mine.length) return null
      return (
        <div className="space-y-4">
          {mine.map((e) => (
            <div key={e.id} className="space-y-4">
              <Card title={p?.name} subtitle={(mine.length > 1 ? enrollmentScope(e) : '') || [p?.payerType, p?.method].filter(Boolean).join(' · ')} actions={<><Pill tone={ENROLL_TONE[e.status]} dot>{e.status}</Pill><Button size="sm" variant="secondary" onClick={() => setPreparing(e)}>Prepare application</Button><Button size="sm" onClick={() => setEnroll(e)}>Update status</Button></>}>
                <DetailGrid items={[
                  ['Enrollment type', e.enrollmentType], ['State', e.state], ['Products', e.products], ['Submitted', fmtDate(e.submittedOn)], ['Reference #', e.reference],
                  ['Follow-up', fmtDate(e.followUpOn)], ['Assigned to', e.ownerName], ['Effective', fmtDate(e.effectiveOn)], ['Provider ID / PIN', e.providerPin],
                  ['Re-credentialing due', e.recredDue ? <DueCell date={e.recredDue} /> : '—'], ['Group', e.groupInfo], ['Notes', e.notes],
                ]} />
              </Card>
              <Card title="History"><HistoryList items={e.history} /></Card>
            </div>
          ))}
          <SectionFiles k={section} />
        </div>
      )
    }
    if (section === 'hp') {
      return (
        <div className="space-y-4">
          <div className="flex justify-end"><Button size="sm" onClick={() => setPriv({})}><Icon name="plus" className="h-3.5 w-3.5" /> Request privileges</Button></div>
          <Card bodyClassName="p-0">
            <DataTable
              columns={[
                { key: 'facility', label: 'Facility', render: (p) => <b className="font-semibold">{facById[p.facilityId]?.name}</b> },
                { key: 'category', label: 'Category' },
                { key: 'status', label: 'Status', render: (p) => <Pill tone={PRIV_TONE[p.status]} dot>{p.status}</Pill> },
                { key: 'approvedOn', label: 'Approved', render: (p) => fmtDate(p.approvedOn) },
                { key: 'reappointDue', label: 'Reappointment', render: (p) => <DueCell date={p.reappointDue} /> },
                { key: 'fppeStatus', label: 'FPPE' },
              ]}
              actions={(sel) => [sel.length === 1 && { label: 'Update', tone: 'primary', onClick: () => setPriv(sel[0]) }]}
              rows={data.privileges}
              empty="No hospital privileges yet."
            />
          </Card>
          <SectionFiles k="hp" />
        </div>
      )
    }
    if (section.startsWith('t:')) {
      const t = data.trackers.find((x) => `t:${x.id}` === section)
      if (!t) return null
      const mine = data.rows.filter((r) => r.tabId === t.id)
      const goal = t.goal?.need ? t.goal : null
      const credits = goal ? mine.reduce((s, r) => s + Number(r.vals?.[goal.field || 'credits'] || 0), 0) : 0
      return (
        <div className="space-y-4">
          {goal && (
            <Card>
              <div className="mb-1.5 flex justify-between text-[13px]"><span className="text-mist-700">{goal.label || 'Credits this cycle'}</span><b className="font-mono font-semibold">{credits} of {goal.need}</b></div>
              <span className="block h-2 overflow-hidden rounded-sm bg-mist-100"><i className={`block h-full rounded-sm ${credits >= goal.need ? 'bg-brand-600' : 'bg-sun-400'}`} style={{ width: `${Math.min(100, (credits / goal.need) * 100)}%` }} /></span>
            </Card>
          )}
          <div className="flex justify-end"><Button size="sm" onClick={() => setRowEdit({ tab: t, row: {} })}><Icon name="plus" className="h-3.5 w-3.5" /> Add</Button></div>
          <Card bodyClassName="p-0">
            <TrackerTable tab={t} rows={mine} people={[person]} files={data.files} showPerson={false} onEdit={(r) => setRowEdit({ tab: t, row: r })} onDeleted={(r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : undefined); load() }} />
          </Card>
          <SectionFiles k={section} />
        </div>
      )
    }
    if (section.startsWith('d:')) {
      return <SectionFiles k={section} custom={current?.label || 'Document'} />
    }
    if (section === 'file') {
      // A new upload or a saved profile loads the file again
      return <ApplicationFile staffId={id} name={name} version={`${data.files.length}:${person.updatedAt}`} showToast={showToast} onChanged={load} onUpload={(docType) => setUpload({ category: categoryOf(docType), docType })} />
    }
    if (section === 'checks') {
      return (
        <div className="space-y-4">
          <ChecksSection person={person} name={name} detail={data.checks} showToast={showToast} onFilesChanged={load}
            onDetail={(checks) => {
              setData((d) => ({ ...d, checks }))
              if (isProvider) ops.compliance().then((all) => setData((d) => ({ ...d, compliance: all.find((c) => c.staffId === id) || null }))).catch(() => {})
            }}
          />
          <SectionFiles k="checks" />
        </div>
      )
    }
    if (section === 'docs') {
      return (
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <Card title="Documents on file" subtitle={`${data.files.length} document${data.files.length === 1 ? '' : 's'}`} actions={<Button size="sm" onClick={() => setUpload({ category: 'Credentialing file', docType: '' })}><Icon name="upload" className="h-3.5 w-3.5" /> Upload</Button>} bodyClassName="p-0">
            <DataTable
              columns={[
                { key: 'docType', label: 'Document', render: (f) => <button type="button" className="text-left font-semibold text-ink-950 hover:text-brand-700" onClick={() => viewer.open(f)}>{f.docType || f.name}</button> },
                { key: 'category', label: 'Category' },
                { key: 'expiresOn', label: 'Expires', render: (f) => <DueCell date={f.expiresOn} /> },
                { key: 'createdAt', label: 'Added', render: (f) => fmtDate(f.createdAt) },
              ]}
              actions={fileActions}
              rows={data.files}
              empty="No documents yet."
            />
          </Card>
          <Card title="Required documents" subtitle={`${req.length - missingDocs.length} of ${req.length} on file`}>
            <ul className="m-0 list-none space-y-2 p-0">
              {req.map((d) => (
                <li key={d} className="flex items-center justify-between gap-2 text-[13px]">
                  <span>{d}</span>
                  {haveTypes.has(d) ? <Pill tone="green">On file</Pill> : <LinkButton onClick={() => setUpload({ category: categoryOf(d), docType: d })}>Upload</LinkButton>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )
    }
    if (section === 'notes') {
      return (
        <div className="space-y-4">
          <Card title="Notes" actions={<Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}>Edit notes</Button>}>
            {person.notes ? <p className="m-0 whitespace-pre-wrap text-[13.5px] text-ink-950">{person.notes}</p> : <p className="m-0 text-sm text-mist-600">No notes yet. Add them from Edit details.</p>}
          </Card>
          <Card title="Activity">
            {activity.length ? <HistoryList items={[...activity].reverse().map((a) => ({ date: a.date, status: `${a.what}: ${a.status}`, note: a.note, by: a.by }))} /> : <p className="m-0 text-sm text-mist-600">No activity yet.</p>}
          </Card>
        </div>
      )
    }
    return null
  }

  /* Folder tree: folders nest; a folder's badge counts the open items anywhere inside it. */
  function renderTree(nodes, depth) {
    return nodes.map((n) => {
      if (n.kind === 'item') {
        return (
          <button key={n.key} type="button" onClick={() => go(n.key)} style={{ paddingLeft: 24 + depth * 16 }} className={`flex w-full items-center gap-2 rounded-lg py-1.5 pr-2 text-left text-[13px] ${section === n.key ? 'bg-brand-50 font-semibold text-brand-800' : 'text-mist-700 hover:bg-mist-25 hover:text-ink-950'}`}>
            <Icon name="note" className="h-3.5 w-3.5 shrink-0 text-mist-400" />
            <span className="min-w-0 flex-1 truncate">{n.label}</span>
            {counts[n.key] > 0 && <span className={`rounded-md px-1.5 text-[11px] font-semibold ${countTone(late[n.key])}`}>{counts[n.key]}</span>}
          </button>
        )
      }
      const open = isFolderOpen(n)
      const badge = itemKeys(n).reduce((s, k) => s + (counts[k] || 0), 0)
      return (
        <div key={n.id}>
          <button type="button" aria-expanded={open} onClick={() => setFolderOpen((c) => ({ ...c, [n.id]: !open }))} style={{ paddingLeft: 8 + depth * 16 }} className="flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-[13px] font-semibold text-ink-950 hover:bg-mist-25">
            <Icon name={open ? 'chevronDown' : 'chevronRight'} className="h-3 w-3 text-mist-400" />
            <Icon name={n.icon && n.icon !== 'folder' ? n.icon : open ? 'folderOpen' : 'folder'} className="h-4 w-4 shrink-0" style={folderIconStyle(n.color, n.icon)} />
            <span className="min-w-0 flex-1 truncate">{n.name}</span>
            {badge > 0 && !open && <span className={`rounded-md px-1.5 text-[11px] font-semibold ${countTone(lateIn(n))}`}>{badge}</span>}
          </button>
          {open && renderTree(n.children, depth + 1)}
        </div>
      )
    })
  }

  return (
    <div>
      <p className="mb-2 text-[13px]"><Link to={base} className="font-semibold text-brand-700 hover:underline">{isProvider ? 'Providers' : 'Staff'}</Link> <span className="text-mist-400">›</span> <span className="text-mist-600">{name}</span></p>

      {/* Header: shared with the vendor profile (light teal fading to white, faint grid) */}
      <ProfileHeader
        initials={initialsOf(name)}
        badge={comp?.status === 'Fully compliant' && (
          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-brand-600 text-white" title="Fully compliant">
            <Icon name="shield" className="h-3.5 w-3.5" />
          </span>
        )}
        title={`${name}${isProvider && credentialSuffix(person.designation) ? `, ${credentialSuffix(person.designation)}` : ''}`}
        pills={comp ? <Pill tone={COMP_TONE[comp.status]} dot>{comp.status}</Pill> : (() => {
          const checkProblem = (data.checks?.findings || []).some((f) => ['OPEN', 'CONFIRMED'].includes(f.status))
          if (checkProblem) return <Pill tone="red" dot>Check found a problem</Pill>
          return <Pill tone={missingDocs.length ? 'amber' : 'green'} dot>{missingDocs.length ? 'Documents missing' : 'File complete'}</Pill>
        })()}
        meta={headerMeta.length > 0 ? headerMeta.join(' · ') : null}
        metaIcon={person.location ? 'mapPin' : null}
        aside={(
          <>
            {comp && (
              <div className="w-[210px] shrink-0 rounded-[5px] border border-mist-200 bg-white px-3 py-2.5">
                <div className="flex justify-between text-[13px] font-medium text-ink-950"><span>Credentialing readiness</span><span>{comp.readiness}%</span></div>
                <span className="mb-1.5 mt-1.5 block h-[5px] overflow-hidden rounded-sm bg-mist-100"><i className="block h-full rounded-sm bg-brand-600" style={{ width: `${comp.readiness}%` }} /></span>
                <p className={`m-0 text-[12px] ${overdueCount ? 'text-danger-600' : comp.openItems.length ? 'text-sun-700' : 'text-brand-700'}`}>
                  {comp.openItems.length
                    ? `${comp.openItems.length} open item${comp.openItems.length === 1 ? '' : 's'}${overdueCount ? ` · ${overdueCount} overdue` : ''}`
                    : 'Everything current'}
                </p>
              </div>
            )}
            <Button className="shrink-0" onClick={() => setEditOpen(true)}><Icon name="edit" className="h-4 w-4" /> Edit details</Button>
          </>
        )}
      />
      <Alert>{error}</Alert>
      <Alert tone="error">{viewer.error}</Alert>

      <div className={`grid items-start gap-4 ${panelCollapsed ? 'lg:grid-cols-[52px_minmax(0,1fr)]' : 'lg:grid-cols-[270px_minmax(0,1fr)]'}`}>
        {/* Folder tree (collapsed: a narrow rail with Overview, search and the top-level folders) */}
        <nav aria-label="Profile sections" className="rounded-[5px] border border-mist-200 bg-white p-2 lg:sticky lg:top-0 lg:max-h-[calc(100vh-112px)] lg:overflow-y-auto">
          {panelCollapsed ? (
            <div className="hidden flex-col items-center gap-1 lg:flex">
              <button type="button" onClick={() => setPanel(false)} aria-label="Expand folders" title="Expand folders" className={railBtn}>
                <Icon name="chevronsRight" className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => go('overview')} aria-label="Overview" title="Overview" className={`${railBtn} ${section === 'overview' ? 'bg-brand-50 text-brand-700' : ''}`}>
                <Icon name="home" className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => setPanel(false, true)} aria-label="Search folders and documents" title="Search folders and documents" className={railBtn}>
                <Icon name="search" className="h-4 w-4" />
              </button>
              <span className="my-1 h-px w-6 bg-mist-200" />
              {tree.filter((n) => n.kind === 'folder').map((n) => {
                const badge = itemKeys(n).reduce((s, k) => s + (counts[k] || 0), 0)
                const here = itemKeys(n).includes(section)
                return (
                  <button
                    key={n.id}
                    type="button"
                    title={`${n.name}${badge ? ` · ${badge} open item${badge === 1 ? '' : 's'}` : ''}`}
                    aria-label={n.name}
                    onClick={() => { setFolderOpen((c) => ({ ...c, [n.id]: true })); setPanel(false) }}
                    className={`relative ${railBtn} ${here ? 'bg-brand-50' : ''}`}
                  >
                    <Icon name={n.icon && n.icon !== 'folder' ? n.icon : 'folder'} className="h-4 w-4" style={folderIconStyle(n.color, n.icon)} />
                    {badge > 0 && <span className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${lateIn(n) ? 'bg-danger-600' : 'bg-sun-500'}`} />}
                  </button>
                )
              })}
            </div>
          ) : null}
          <div className={panelCollapsed ? 'lg:hidden' : ''}>
          <FindBox
            value={find}
            onChange={setFind}
            results={results}
            groups={[['folder', 'Folders'], ['section', 'Sections', 'note'], ['record', 'Records', 'list'], ['file', 'Documents', 'paperclip']]}
            placeholder="Search folders and files…"
          >
            <>
              <button type="button" onClick={() => go('overview')} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13.5px] ${section === 'overview' ? 'bg-brand-50 font-semibold text-brand-800' : 'font-medium text-ink-950 hover:bg-mist-25'}`}>
                <Icon name="home" className="h-4 w-4" /> Overview
              </button>
              <div className="flex items-center justify-between gap-2 pb-1 pl-3 pr-1 pt-3">
                <p className="m-0 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-mist-500">Folders</p>
                <span className="flex items-center gap-0.5">
                  <button type="button" onClick={() => setLayoutOpen(true)} title="Customize folders" className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-brand-700 hover:bg-brand-50">
                    <Icon name="sliders" className="h-3.5 w-3.5" /> Customize
                  </button>
                  <button type="button" onClick={() => setPanel(true)} aria-label="Collapse folders" title="Collapse folders" className="hidden h-6 w-6 items-center justify-center rounded-md text-mist-500 transition-colors hover:bg-mist-50 hover:text-ink-950 lg:flex">
                    <Icon name="chevronsLeft" className="h-4 w-4" />
                  </button>
                </span>
              </div>
              {renderTree(tree, 0)}
            </>
          </FindBox>
          </div>
        </nav>

        {/* Section content */}
        <div className="min-w-0">
          {section !== 'overview' && current && (
            <div className="mb-3">
              <p className="m-0 text-[12.5px] text-mist-600"><button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => go('overview')}>Overview</button> <span className="text-mist-400">›</span> {current.folder}</p>
              <h2 className="m-0 mt-0.5 text-[18px] font-semibold text-ink-950">{current.label}</h2>
              {(current.description || section.startsWith('t:')) && <p className="m-0 mt-0.5 text-[13px] text-mist-600">{current.description || data.trackers.find((x) => `t:${x.id}` === section)?.description}</p>}
            </div>
          )}
          {renderSection()}
        </div>
      </div>

      <FormModal
        open={editOpen}
        size="xl"
        title={`Edit ${name}`}
        initial={staffFromRow(person)}
        sections={staffSections({ providerMode: isProvider, canInvite }).map((s) => ({ ...s, fields: s.fields.map((f) => ({ ...f, span: f.full ? 2 : f.span })) }))}
        onClose={() => setEditOpen(false)}
        onSubmit={async (v) => { const invite = await inviteAfterSave(v, await saveRecord(v)); setEditOpen(false); showToast(invite?.text || 'Profile saved', invite?.error ? 'error' : undefined, invite ? 9000 : undefined); load() }}
      />
      <FormModal
        open={Boolean(cred)}
        size="md"
        title={cred?.index != null ? 'Renew / update credential' : 'Add a credential'}
        initial={cred?.index != null ? cred : { group: 'State license', type: '' }}
        sections={[{
          fields: [
            { name: 'group', label: 'Category', type: 'select', noEmpty: true, options: CREDENTIAL_TYPES.map(([g]) => g) },
            { name: 'type', label: 'Credential *', required: true, type: 'select', options: (v) => (CREDENTIAL_TYPES.find(([g]) => g === v.group)?.[1] || []) },
            { name: 'label', label: 'Name shown (optional)', placeholder: 'e.g. Texas RN license' },
            { name: 'number', label: 'License / certificate number' },
            { name: 'state', label: 'State' },
            { name: 'issuer', label: 'Issuing body' },
            { name: 'issuedOn', label: 'Issued', type: 'date' },
            { name: 'expiresOn', label: 'Expires', type: 'date', validate: (v, values) => (v && values?.issuedOn && v <= values.issuedOn ? 'Expiry must be after the issue date.' : v && cred?.expiresOn && v < cred.expiresOn ? 'The new expiry date is earlier than the current expiry date.' : '') },
            { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 4000 },
          ],
        }]}
        onClose={() => setCred(null)}
        onSubmit={async (v) => {
          const list = [...(person.credentials || [])]
          const item = { id: v.id || `cr${Date.now()}`, group: v.group, type: v.type, label: v.label || v.type, number: v.number || '', state: v.state || '', issuer: v.issuer || '', issuedOn: v.issuedOn || '', expiresOn: v.expiresOn || '', notes: v.notes || '' }
          if (cred?.index != null) list[cred.index] = item
          else list.push(item)
          await saveCredentials(list)
          setCred(null)
          showToast('Credential saved')
          load()
        }}
      />
      {isProvider && (
        <>
          {preparing && <PrepareApplication enrollment={preparing} payer={payerById[preparing.payerId]} name={personName(person)} showToast={showToast} onChanged={load} onClose={() => setPreparing(null)} />}
          <EnrollmentModal
            open={Boolean(enroll)}
            record={enroll?.id ? enroll : null}
            fixedStaffId={id}
            providers={[person]}
            payers={data.payers}
            statuses={data.options?.enrollmentStatuses || []}
            onClose={() => setEnroll(null)}
            onSaved={() => { showToast('Enrollment saved'); load() }}
          />
          <PrivilegeModal
            open={Boolean(priv)}
            record={priv?.id ? priv : null}
            fixedStaffId={id}
            providers={[person]}
            facilities={data.facilities}
            statuses={data.options?.privilegeStatuses || []}
            onClose={() => setPriv(null)}
            onSaved={() => { showToast('Privileges saved'); load() }}
          />
        </>
      )}
      <TrackerRowModal
        open={Boolean(rowEdit)}
        tab={rowEdit?.tab}
        row={rowEdit?.row?.id ? rowEdit.row : null}
        people={[person]}
        fixedStaffId={id}
        onClose={() => setRowEdit(null)}
        onSaved={() => { showToast('Saved'); load() }}
      />
      <UploadModal
        open={Boolean(upload)}
        title={`Upload a document for ${name}`}
        initial={upload || {}}
        fields={upload?.custom ? [
          { name: 'docType', label: 'Document name *', required: true },
          { name: 'expiresOn', label: 'Expires (optional)', type: 'date' },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ] : [
          { name: 'category', label: 'Category *', required: true, type: 'select', noEmpty: true, options: DOC_CATALOG.map(([c]) => c) },
          { name: 'docType', label: 'Document type *', required: true, type: 'select', options: (v) => DOC_CATALOG.find(([c]) => c === v.category)?.[1] || [] },
          { name: 'expiresOn', label: 'Expires', type: 'date', show: (v) => EXPIRING_DOCS.has(v.docType) },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        onClose={() => setUpload(null)}
        onSubmit={async (file, v) => {
          await ops.uploadFile('VAULT', file, { staffId: id, category: v.category, docType: v.docType, expiresOn: v.expiresOn, notes: v.notes, linkRef: upload?.linkRef })
          showToast('Uploaded')
          load()
        }}
      />
      <ProfileLayoutEditor
        open={layoutOpen}
        scope={isProvider ? 'PROVIDER' : 'STAFF'}
        isProvider={isProvider}
        layout={layout}
        trackers={visibleTrackers}
        onClose={() => setLayoutOpen(false)}
        onSaved={(res) => { setData((d) => ({ ...d, layout: res })); setFolderOpen({}); showToast('Folder layout saved for the whole practice') }}
        onTrackersChanged={() => ops.trackers(isProvider ? 'PROVIDER' : 'STAFF').then((trackers) => setData((d) => ({ ...d, trackers }))).catch(() => {})}
      />
      <CaqhModal
        open={caqhOpen}
        attestedOn={data.checks?.caqh?.attestedOn}
        cycleDays={data.checks?.caqh?.cycleDays}
        onClose={() => setCaqhOpen(false)}
        onSubmit={async (v) => { await ops.attestCaqh(id, { attestedOn: v.attestedOn, illinois: Boolean(v.illinois) }); setCaqhOpen(false); showToast('Date saved'); load() }}
      />
      <ConfirmModal
        open={Boolean(confirm)}
        title="Delete?"
        message={confirm?.file ? `Delete ${confirm.file.name}? This cannot be undone.` : confirm?.cred ? `Remove ${confirm.cred.label || confirm.cred.type}?` : 'Delete this row?'}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            if (confirm.file) await ops.deleteFile(confirm.file.id)
            else if (confirm.row) await ops.deleteRow(confirm.row.id)
            else if (confirm.cred) await saveCredentials((person.credentials || []).filter((_, i) => i !== confirm.cred.index))
            showToast('Deleted')
            load()
          } catch (e) {
            showToast(e.message, 'error')
          }
          setConfirm(null)
        }}
      />
      {viewer.node}
      {toast}
    </div>
  )
}
