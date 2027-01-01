import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Button, Card, ConfirmModal, DataTable, Field, FilterSelect, Modal, PageHeader, Pill, SearchInput, Tabs, Toolbar,
  bulkResult, deleteAction, fmtDate, fmtMoney, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { ops } from './opsApi'
import { DueCell, LinkButton, dueState, personName, personOptions, searchHit, trackerRowMatch } from './opsShared'

// Small icon and one-line description for each tracker field type in the + list
const FIELD_ICON = { text: 'text', number: 'number', date: 'date', expiry: 'date', select: 'status', yesno: 'status', money: 'number' }
const FIELD_DESC = {
  text: 'Text field', number: 'Number field', date: 'Date field', expiry: 'Due date, yellow when close, red in the last 30 days',
  select: 'Picked from a list', yesno: 'Yes or no', money: 'Amount in dollars',
}

const FIELD_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'expiry', label: 'Expiration / due date (tracked)' },
  { value: 'select', label: 'Pick from a list' },
  { value: 'yesno', label: 'Yes / No' },
  { value: 'money', label: 'Money' },
  { value: 'file', label: 'File attachment' },
]

export function toField(f) {
  const base = { name: f.id, label: `${f.label}${f.required ? ' *' : ''}`, required: f.required && f.type !== 'file' }
  switch (f.type) {
    case 'number': return { ...base, type: 'number', step: 'any' }
    case 'money': return { ...base, type: 'number', step: '0.01' }
    case 'date':
    case 'expiry': return { ...base, type: 'date' }
    case 'select': return { ...base, type: 'select', options: f.options || [] }
    case 'yesno': return { ...base, type: 'select', options: ['Yes', 'No'] }
    default: return { ...base, type: 'text' }
  }
}

// One word has one colour, the same as on the other pages
const WORD_TONE = {
  Done: 'green', 'Meets expectations': 'green', 'Exceeds expectations': 'green',
  'In progress': 'blue', 'Not started': 'gray',
  Pending: 'amber', 'Waiting on provider': 'amber', 'Waiting on employee': 'amber', 'Needs follow-up': 'amber', 'Needs improvement': 'amber',
  'Action plan': 'red', Unsatisfactory: 'red',
}

/** Coloured cell for due dates and statuses, like the Providers table. */
const isDueField = (f) => f.type === 'expiry' || f.id === 'due'

function cellTone(f, v, vals) {
  if (!v) return null
  if (f.type === 'select') return WORD_TONE[v] || null
  return isDueField(f) ? dueNow(v, vals)?.tone || null : null
}

/** What is close or late. A finished step (status Done) never is. */
function dueNow(v, vals) {
  const due = v && vals?.status !== 'Done' ? dueState(v) : null
  return due && due.tone !== 'green' ? due : null
}

function dueText(v, vals) {
  const due = dueNow(v, vals)
  return due ? `${due.label} · ${fmtDate(v)}` : fmtDate(v)
}

/* The few facts every tracker has, so records of different trackers fit in one table */
const filled = (tab, r, test) => tab?.fields.find((f) => test(f) && r.vals?.[f.id])
const statusField = (tab, r) => filled(tab, r, (f) => f.type === 'select' && WORD_TONE[r.vals[f.id]])
const dueField = (tab, r) => filled(tab, r, (f) => isDueField(f))
const recordText = (tab, r) => {
  const main = filled(tab, r, (f) => f.type === 'text' || (f.type === 'select' && !WORD_TONE[r.vals[f.id]]))
  return main ? String(r.vals[main.id]) : ''
}
const needsAttention = (tab, r) => Boolean(tab?.fields.some((f) => isDueField(f) && dueNow(r.vals?.[f.id], r.vals)))

export function cellValue(f, v) {
  if (v === undefined || v === null || v === '') return null
  if (f.type === 'expiry') return <DueCell date={v} />
  if (f.type === 'date') return fmtDate(v)
  if (f.type === 'money') return f.sensitive ? <span title={fmtMoney(v)}>•••••</span> : fmtMoney(v)
  return String(v)
}

/** Add or edit one tracker row, with optional file attachments saved to the document vault. */
export function TrackerRowModal({ open, tab, tabs, onTab, row, people, fixedStaffId, onClose, onSaved }) {
  const [v, setV] = useState({})
  const [files, setFiles] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!open) return
    setError('')
    setFiles({})
    setV(row?.id ? { staffId: row.staffId, ...row.vals } : { staffId: fixedStaffId || '' })
  }, [open, row, fixedStaffId])
  if (!tab) return null
  const fileFields = tab.fields.filter((f) => f.type === 'file')

  async function save() {
    if (!v.staffId) return setError('Pick a person.')
    const missing = tab.fields.filter((f) => f.required && f.type !== 'file' && !String(v[f.id] ?? '').trim())
    if (missing.length) return setError(`Please complete: ${missing.map((f) => f.label).join(', ')}`)
    if (tab.code === 'cme') {
      if (!(Number(v.credits) > 0)) return setError('Credits must be more than 0.')
      if (v.done && v.done > new Date().toISOString().slice(0, 10)) return setError('Completed date cannot be in the future.')
    }
    if (v.grad && v.grad > new Date().toISOString().slice(0, 10)) return setError('Graduation date cannot be in the future.')
    if (tab.code === 'seval') {
      if (v.on && v.on > new Date().toISOString().slice(0, 10)) return setError('Review date cannot be in the future.')
      if (v.on && v.next && v.next <= v.on) return setError('Next review must be after the review date.')
    }
    setSaving(true)
    setError('')
    try {
      const { staffId, ...vals } = v
      const body = { tabId: tab.id, staffId, vals }
      const saved = row?.id ? await ops.updateRow(row.id, body) : await ops.createRow(body)
      for (const f of fileFields) {
        const file = files[f.id]
        if (file) {
          await ops.uploadFile('VAULT', file, {
            staffId, category: 'Credentialing file', docType: `${tab.name} · ${f.label}`,
            linkRef: `row:${saved.id}:${f.id}`, expiresOn: tab.fields.filter((x) => x.type === 'expiry').map((x) => vals[x.id]).find(Boolean) || '',
          })
        }
      }
      onSaved?.()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      size="lg"
      title={row?.id ? `Edit · ${tab.name}` : tabs ? 'New record' : `Add · ${tab.name}`}
      subtitle={tab.description}
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-warn" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {tabs && !row?.id && (
          <Field field={{ name: 'tracker', label: 'Tracker *', type: 'select', noEmpty: true, options: tabs.map((t) => ({ value: t.id, label: t.name })) }} value={tab.id} values={v} onChange={(id) => { setError(''); setFiles({}); setV((p) => ({ staffId: p.staffId })); onTab(id) }} />
        )}
        {!fixedStaffId && (
          <Field field={{ name: 'staffId', label: tab.scope === 'STAFF' ? 'Staff member *' : 'Provider *', type: 'select', options: personOptions(people) }} value={v.staffId} values={v} onChange={(val) => setV((p) => ({ ...p, staffId: val }))} />
        )}
        {tab.fields.filter((f) => f.type !== 'file').map((f) => (
          <Field key={f.id} field={toField(f)} value={v[f.id]} values={v} onChange={(val) => setV((p) => ({ ...p, [f.id]: val }))} />
        ))}
        {fileFields.map((f) => (
          <label key={f.id} className="block text-[12.5px] font-semibold text-navy sm:col-span-2">
            {f.label}
            <input type="file" onChange={(e) => setFiles((p) => ({ ...p, [f.id]: e.target.files?.[0] }))} className="mt-1 block w-full rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-mist-100 file:px-3 file:py-1 file:text-[12.5px] file:font-semibold" />
            <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Saved to the document vault under this person.</span>
          </label>
        ))}
      </div>
    </Modal>
  )
}

/** Rows of one tracker as a table (used on the trackers page and on profiles). */
export function TrackerTable({ tab, rows, people, files = [], showPerson = true, loading, onEdit, onDeleted, empty }) {
  const byId = Object.fromEntries(people.map((m) => [m.id, m]))
  const cols = [
    ...(showPerson ? [{ key: '__person', label: tab.scope === 'STAFF' ? 'Staff member' : 'Provider', locked: true, type: 'person', desc: 'Who this row is for', sortValue: (r) => personName(byId[r.staffId]), render: (r) => <b className="font-semibold">{personName(byId[r.staffId]) || '—'}</b> }] : []),
    // Every field of the tracker can be a column; the + list picks which ones show
    ...tab.fields.filter((f) => f.type !== 'file').map((f) => ({
      key: f.id,
      label: f.label,
      type: FIELD_ICON[f.type] || 'text',
      desc: FIELD_DESC[f.type] || 'Tracker field',
      sortValue: (r) => r.vals?.[f.id] ?? '',
      nowrap: f.type === 'expiry' || f.type === 'date',
      render: (r) => (isDueField(f) && r.vals?.[f.id] ? dueText(r.vals[f.id], r.vals) : cellValue(f, r.vals?.[f.id])),
      tone: (r) => cellTone(f, r.vals?.[f.id], r.vals),
    })),
    ...(tab.fields.some((f) => f.type === 'file') ? [{
      key: '__files', label: 'Files', type: 'link', desc: 'Files attached to the row', sortable: false,
      render: (r) => {
        const mine = files.filter((x) => String(x.linkRef || '').startsWith(`row:${r.id}:`))
        return mine.length ? (
          <span className="flex flex-col gap-0.5">
            {mine.map((x) => <a key={x.id} href={ops.fileUrl(x.id)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-700 hover:underline"><Icon name="note" className="h-3.5 w-3.5" />{x.name}</a>)}
          </span>
        ) : null
      },
    }] : []),
  ]
  // Tick rows on the left to edit or delete them
  const rowActions = (sel) => [
    sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => onEdit(sel[0]) },
    deleteAction(sel, {
      one: 'row', many: 'rows', message: 'Files already saved to the document vault stay there.', remove: (r) => ops.deleteRow(r.id), after: onDeleted,
    }),
  ]
  // Until an owner or admin picks columns, the table shows the fields marked to show in the table
  const defaultColumns = cols.filter((c) => !tab.fields.some((f) => f.id === c.key && f.inTable === false)).map((c) => c.key)
  return (
    <DataTable
      columns={cols}
      onRowClick={onEdit}
      actions={rowActions}
      tableKey={`tracker-${tab.id}`}
      defaultColumns={defaultColumns}
      columnTabs={[{ key: 'details', label: tab.name, caption: 'Fields of this tracker' }]}
      rows={rows}
      loading={loading}
      empty={empty || `Nothing recorded in ${tab.name} yet.`}
    />
  )
}

/** Create or edit a tracker and its fields. */
export function TrackerEditor({ open, tab, scope, onClose, onSaved }) {
  const [v, setV] = useState({ name: '', groupName: '', description: '', fields: [] })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const savingLock = useRef(false)
  useEffect(() => {
    if (!open) return
    setError('')
    setV(tab?.id
      ? { name: tab.name, groupName: tab.groupName || '', description: tab.description || '', fields: tab.fields.map((f) => ({ ...f, optionsText: (f.options || []).join(', ') })), goal: tab.goal, hidden: tab.hidden }
      : { name: '', groupName: scope === 'STAFF' ? 'Custom' : 'Custom', description: '', fields: [{ id: 'f1', label: '', type: 'text', required: true, optionsText: '' }] })
  }, [open, tab, scope])

  const setField = (i, patch) => setV((p) => ({ ...p, fields: p.fields.map((f, k) => (k === i ? { ...f, ...patch } : f)) }))

  async function save() {
    if (!v.name.trim()) return setError('Give the tracker a name.')
    const fields = v.fields.filter((f) => f.label.trim()).map((f, i) => {
      const { optionsText, ...rest } = f
      return {
        ...rest,
        id: rest.id || `f${i + 1}`,
        label: rest.label.trim(),
        options: ['select'].includes(rest.type) ? String(optionsText || '').split(',').map((s) => s.trim()).filter(Boolean) : [],
        inTable: rest.type !== 'file' && rest.inTable !== false,
      }
    })
    if (!fields.length) return setError('Add at least one field.')
    const ids = new Set()
    for (const f of fields) {
      if (ids.has(f.id)) return setError('Two fields share the same id.')
      ids.add(f.id)
    }
    if (savingLock.current) return
    savingLock.current = true
    setSaving(true)
    setError('')
    try {
      const body = { scope, name: v.name.trim(), groupName: v.groupName, description: v.description, fields, goal: v.goal || null, hidden: Boolean(v.hidden) }
      const saved = tab?.id ? await ops.updateTracker(tab.id, body) : await ops.createTracker(body)
      onSaved(saved)
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      savingLock.current = false
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      size="xl"
      title={tab?.id ? `Edit tracker · ${tab.name}` : 'New tracker'}
      subtitle="A tracker is a table you fill in per person. Fields marked “Expiration / due date” feed the compliance alerts."
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-warn" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save tracker'}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field field={{ name: 'name', label: 'Tracker name *' }} value={v.name} onChange={(x) => setV((p) => ({ ...p, name: x }))} />
        <Field field={{ name: 'groupName', label: 'Group', placeholder: 'e.g. Compliance, Education, Employment' }} value={v.groupName} onChange={(x) => setV((p) => ({ ...p, groupName: x }))} />
        <Field field={{ name: 'description', label: 'Description', type: 'textarea', rows: 2 }} value={v.description} onChange={(x) => setV((p) => ({ ...p, description: x }))} />
        {v.goal && (
          <Field field={{ name: 'need', label: `Goal: ${v.goal.label || 'credits needed per cycle'}`, type: 'number', hint: `Counted over the last ${v.goal.years || 2} years.` }} value={v.goal.need} onChange={(x) => setV((p) => ({ ...p, goal: { ...p.goal, need: x === '' ? 0 : Number(x) } }))} />
        )}
      </div>
      <h3 className="m-0 mb-2 mt-5 text-[12px] font-semibold text-brand-700">Fields</h3>
      <div className="space-y-2">
        {v.fields.map((f, i) => (
          <div key={i} className="grid items-end gap-2 rounded-lg border border-mist-200 p-2.5 sm:grid-cols-[1.4fr_1fr_1.4fr_auto_auto]">
            <Field field={{ name: `l${i}`, label: 'Label' }} value={f.label} onChange={(x) => setField(i, { label: x, id: f.id || x.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20) })} />
            <Field field={{ name: `t${i}`, label: 'Type', type: 'select', noEmpty: true, options: FIELD_TYPES }} value={f.type} onChange={(x) => setField(i, { type: x })} />
            {f.type === 'select'
              ? <Field field={{ name: `o${i}`, label: 'Choices (comma separated)' }} value={f.optionsText} onChange={(x) => setField(i, { optionsText: x })} />
              : <span />}
            <label className="flex items-center gap-1.5 pb-2 text-[12.5px] font-semibold text-navy"><input type="checkbox" checked={Boolean(f.required)} onChange={(e) => setField(i, { required: e.target.checked })} />Required</label>
            <LinkButton tone="danger" onClick={() => setV((p) => ({ ...p, fields: p.fields.filter((_, k) => k !== i) }))}>Remove</LinkButton>
          </div>
        ))}
      </div>
      <Button variant="secondary" size="sm" className="mt-2" onClick={() => setV((p) => ({ ...p, fields: [...p.fields, { id: `f${p.fields.length + 1}_${Date.now() % 1000}`, label: '', type: 'text', required: false, optionsText: '' }] }))}>
        <Icon name="plus" className="h-3.5 w-3.5" /> Add field
      </Button>
    </Modal>
  )
}

/**
 * Configurable trackers page. scope PROVIDER: CME, education, malpractice, peer review, contracts,
 * provider onboarding. scope STAFF: onboarding checklist and performance evaluations.
 */
/** Records of several trackers in one table. Pick one tracker to see all of its own columns. */
function AllRecordsTable({ rows, tabOf, people, isStaff, loading, onEdit, onDeleted, empty }) {
  const byId = Object.fromEntries(people.map((m) => [m.id, m]))
  const due = (r) => { const f = dueField(tabOf(r), r); return f ? r.vals[f.id] : '' }
  const status = (r) => { const f = statusField(tabOf(r), r); return f ? r.vals[f.id] : '' }
  return (
    <DataTable
      rows={rows}
      loading={loading}
      empty={empty}
      onRowClick={onEdit}
      actions={(sel) => [
        sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => onEdit(sel[0]) },
        deleteAction(sel, {
          one: 'record', many: 'records', message: 'Files already saved to the document vault stay there.', remove: (r) => ops.deleteRow(r.id), after: onDeleted,
        }),
      ]}
      columns={[
        { key: 'person', label: isStaff ? 'Staff member' : 'Provider', sortValue: (r) => personName(byId[r.staffId]), render: (r) => <b className="font-semibold">{personName(byId[r.staffId])}</b> },
        { key: 'tracker', label: 'Tracker', sortValue: (r) => tabOf(r)?.name, render: (r) => tabOf(r)?.name },
        { key: 'record', label: 'Record', sortValue: (r) => recordText(tabOf(r), r), render: (r) => recordText(tabOf(r), r) },
        { key: 'due', label: 'Due', nowrap: true, sortValue: due, render: (r) => due(r) && dueText(due(r), r.vals), tone: (r) => dueNow(due(r), r.vals)?.tone },
        { key: 'status', label: 'Status', nowrap: true, sortValue: status, render: status, tone: (r) => WORD_TONE[status(r)] },
        { key: 'updatedAt', label: 'Updated', nowrap: true, render: (r) => (r.updatedAt ? fmtDate(r.updatedAt) : null) },
      ]}
    />
  )
}

export default function TrackersPage({ scope = 'PROVIDER' }) {
  const isStaff = scope === 'STAFF'
  const [tabs, setTabs] = useState([])
  const [people, setPeople] = useState([])
  const [rows, setRows] = useState([])
  const [files, setFiles] = useState([])
  const [group, setGroup] = useState(null)
  const [picked, setPicked] = useState('ALL') // one tracker of the open group
  const [person, setPerson] = useState('ALL')
  const [attention, setAttention] = useState(false)
  const [formTab, setFormTab] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [manage, setManage] = useState(false)
  const [editor, setEditor] = useState(null)
  const [rowsReady, setRowsReady] = useState(false)
  const [toast, showToast] = useToast()

  async function loadTabs() {
    const t = await ops.trackers(scope)
    setTabs(t)
    return t
  }

  async function load() {
    setLoading(true)
    try {
      const [, p, f] = await Promise.all([
        loadTabs(),
        isStaff ? ops.staff() : ops.providers(),
        ops.files('VAULT').catch(() => []),
      ])
      setPeople(p.filter((m) => m.status !== 'INACTIVE'))
      setFiles(f)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [scope]) // eslint-disable-line react-hooks/exhaustive-deps

  const tabKey = tabs.map((t) => t.id).join()
  async function loadRows() {
    try {
      setRows(isStaff ? (await Promise.all(tabs.map((t) => ops.trackerRows({ tabId: t.id })))).flat() : await ops.trackerRows({}))
    } catch (e) {
      setError(e.message)
    } finally {
      setRowsReady(true)
    }
  }
  useEffect(() => { if (tabKey) loadRows() }, [tabKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const groupOf = (t) => t.groupName || 'Custom'
  const visibleTabs = tabs.filter((t) => !t.hidden)
  const tabOf = (r) => visibleTabs.find((t) => t.id === r.tabId)
  const groups = [...new Set(visibleTabs.map(groupOf))]
  const openGroup = groups.includes(group) ? group : groups[0]
  const groupTabs = visibleTabs.filter((t) => groupOf(t) === openGroup)
  // One tracker is open when it was picked, or when the group has only one
  const tab = groupTabs.length === 1 ? groupTabs[0] : groupTabs.find((t) => t.id === picked) || null
  const byId = useMemo(() => Object.fromEntries(people.map((m) => [m.id, m])), [people])
  /* Search: the person (name, role), any column of the row (hidden money and file columns excluded) and the names of files attached to it */
  const rowHit = (r) => {
    const m = byId[r.staffId]
    const attached = files.filter((f) => f.linkRef?.startsWith(`row:${r.id}:`)).flatMap((f) => [f.name, f.docType])
    return searchHit(q, [personName(m), m?.specialty, m?.designation, m?.jobTitle, tabOf(r)?.name, ...attached]) || Boolean(trackerRowMatch(tabOf(r)?.fields, r.vals, q))
  }
  const known = rows.filter((r) => byId[r.staffId] && tabOf(r))
  const inGroup = known.filter((r) => groupOf(tabOf(r)) === openGroup)
  const inTab = tab ? inGroup.filter((r) => r.tabId === tab.id) : inGroup
  const shown = inTab
    .filter((r) => person === 'ALL' || r.staffId === person)
    .filter((r) => !attention || needsAttention(tabOf(r), r))
    .filter((r) => !q.trim() || rowHit(r))
  const openRow = (r) => { setFormTab(r.tabId); setEditing(r) }
  const afterDelete = (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : undefined); loadRows() }
  const wait = loading || (Boolean(tabKey) && !rowsReady)
  const empty = inTab.length ? 'No records match.' : `No records in ${tab?.name || openGroup} yet.`

  // CME-style goal: credits per person in the current window
  const goal = tab?.goal?.need ? tab.goal : null
  const goalRows = useMemo(() => {
    if (!goal) return []
    const from = new Date()
    from.setFullYear(from.getFullYear() - (goal.years || 2))
    const field = goal.field || 'credits'
    return people.map((m) => {
      const credits = rows.filter((r) => r.staffId === m.id && r.tabId === tab.id && (!r.vals?.done || new Date(r.vals.done) >= from)).reduce((s, r) => s + Number(r.vals?.[field] || 0), 0)
      return { id: m.id, name: personName(m), credits, need: Number(goal.need) }
    }).sort((a, b) => a.credits / a.need - b.credits / b.need)
  }, [goal, people, rows, tab])

  return (
    <div>
      <PageHeader
        title={isStaff ? 'Onboarding & reviews' : 'Provider trackers'}
        subtitle={isStaff
          ? 'New-hire checklists and performance reviews for every staff member.'
          : 'Education, malpractice, peer review, contracts and onboarding for every provider.'}
        actions={
          <>
            <Button variant="secondary" onClick={() => setManage(true)}>Manage trackers</Button>
            {groupTabs.length > 0 && <Button onClick={() => { setFormTab((tab || groupTabs[0]).id); setEditing({}) }}><Icon name="plus" /> New record</Button>}
          </>
        }
      />
      <Alert>{error}</Alert>
      {groupTabs.length > 0 && (
        <>
          <Tabs
            value={openGroup}
            onChange={(g) => { setGroup(g); setPicked('ALL') }}
            tabs={groups.map((g) => ({ value: g, label: g, count: wait ? undefined : known.filter((r) => groupOf(tabOf(r)) === g).length }))}
          />
          <Toolbar>
            <SearchInput value={q} onChange={setQ} placeholder={isStaff ? 'Staff member, record, file' : 'Provider, record, file'} />
            {groupTabs.length > 1 && <FilterSelect label="Tracker" value={picked} onChange={setPicked} allLabel="All" allCount={inGroup.length} options={groupTabs.map((t) => ({ value: t.id, label: t.name, count: inGroup.filter((r) => r.tabId === t.id).length }))} />}
            <FilterSelect label={isStaff ? 'Staff member' : 'Provider'} value={person} onChange={setPerson} allLabel="Everyone" options={personOptions(people)} />
            <label className="inline-flex h-8 items-center gap-2 text-[13px] font-medium text-navy">
              <input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} />
              Needs attention ({inTab.filter((r) => needsAttention(tabOf(r), r)).length})
            </label>
          </Toolbar>
          {tab
            ? <TrackerTable key={tab.id} tab={tab} rows={shown} people={people} files={files} loading={wait} onEdit={openRow} onDeleted={afterDelete} empty={empty} />
            : <AllRecordsTable key={openGroup} rows={shown} tabOf={tabOf} people={people} isStaff={isStaff} loading={wait} onEdit={openRow} onDeleted={afterDelete} empty={empty} />}
          {goal && (
            <Card
              className="mt-4"
              title={`Goal: ${goal.need} ${goal.field || 'credits'} every ${goal.years || 2} years`}
              subtitle={goal.label || undefined}
            >
              <div className="grid gap-x-10 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                {goalRows.slice(0, 12).map((g) => (
                  <div key={g.id} className="grid grid-cols-[minmax(0,1fr)_90px_auto] items-center gap-2 text-[13px]">
                    <span className="truncate font-medium text-navy">{g.name}</span>
                    <span className="h-2 overflow-hidden rounded-sm bg-mist-100"><i className={`block h-full rounded-sm ${g.credits >= g.need ? 'bg-brand-600' : 'bg-sun-400'}`} style={{ width: `${Math.min(100, (g.credits / g.need) * 100)}%` }} /></span>
                    <b className="font-mono text-[12.5px] font-semibold">{g.credits}/{g.need}</b>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
      {!loading && !groupTabs.length && <div className="flex flex-wrap items-center gap-3 text-sm text-mist-600">No trackers are shown. <Button variant="secondary" onClick={() => setManage(true)}>Manage trackers</Button></div>}

      <TrackerRowModal
        open={Boolean(editing)}
        tab={tabs.find((t) => t.id === formTab)}
        tabs={visibleTabs}
        onTab={setFormTab}
        row={editing}
        people={people}
        onClose={() => setEditing(null)}
        onSaved={async () => { showToast('Saved'); await loadRows(); setFiles(await ops.files('VAULT').catch(() => [])) }}
      />
      <ConfirmModal
        open={Boolean(deleting)}
        title="Delete this row?"
        message="The row is removed. Files already saved to the document vault stay there."
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          try {
            await ops.deleteRow(deleting.id)
            showToast('Deleted')
            loadRows()
          } catch (e) {
            showToast(e.message, 'error')
          }
          setDeleting(null)
        }}
      />
      <Modal
        open={manage}
        size="lg"
        title="Manage trackers"
        subtitle="Show, hide, edit or add trackers. Standard trackers can be hidden but not deleted."
        onClose={() => setManage(false)}
        footer={<><Button variant="secondary" onClick={() => setEditor({})}><Icon name="plus" className="h-4 w-4" /> New tracker</Button><Button onClick={() => setManage(false)}>Done</Button></>}
      >
        <ul className="m-0 list-none divide-y divide-mist-100 p-0">
          {tabs.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="min-w-0">
                <b className="text-[13.5px] font-semibold text-ink-950">{t.name}</b>
                <span className="ml-2 text-[12px] text-mist-500">{t.groupName || 'Custom'} · {t.fields.length} {t.fields.length === 1 ? 'field' : 'fields'}</span>
                {t.hidden && <Pill tone="gray" className="ml-2">Hidden</Pill>}
              </span>
              <span className="flex gap-1">
                <LinkButton onClick={async () => {
                  try {
                    await ops.updateTracker(t.id, { scope, name: t.name, groupName: t.groupName, description: t.description, fields: t.fields, goal: t.goal, hidden: !t.hidden, sortOrder: t.sortOrder })
                    await loadTabs()
                  } catch (e) { showToast(e.message, 'error') }
                }}>{t.hidden ? 'Show' : 'Hide'}</LinkButton>
                <LinkButton onClick={() => setEditor(t)}>Edit</LinkButton>
                {!t.standard && (
                  <LinkButton tone="danger" onClick={async () => {
                    if (!window.confirm(`Delete ${t.name} and all its rows?`)) return
                    try { await ops.deleteTracker(t.id); await loadTabs() } catch (e) { showToast(e.message, 'error') }
                  }}>Delete</LinkButton>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Modal>
      <TrackerEditor open={Boolean(editor)} tab={editor} scope={scope} onClose={() => setEditor(null)} onSaved={() => { showToast('Tracker saved'); loadTabs() }} />
      {toast}
    </div>
  )
}

