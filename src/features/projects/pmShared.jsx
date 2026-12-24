import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dueClass from '../../shared/ui/dueClass'
import Icon from '../../shared/ui/Icon'
import Select from '../../shared/ui/Select'
import { ops } from '../operations/opsApi'
import {
  Alert, AppLink, Avatar, Button, ConfirmModal, INPUT, Modal, PatientPicker, Pill, SidePanel, fmtDate, fmtRelative, useAsync,
} from '../crm/ui'
import { PRIORITIES, PROJECT_STATUSES, pm } from './projectsApi'

/* ── Small pieces ──────────────────────────────────────────────────── */

export function StatusPill({ name, tone }) {
  if (!name) return <span className="text-mist-500">—</span>
  return <Pill tone={tone || 'gray'} dot>{name}</Pill>
}

export function ProjectStatusPill({ value }) {
  const s = PROJECT_STATUSES.find((x) => x.value === value) || PROJECT_STATUSES[1]
  return <Pill tone={s.tone} dot>{s.label}</Pill>
}

/** STAT shows as a red flag; normal priority as plain text. */
export function PriorityText({ value }) {
  const p = PRIORITIES.find((x) => x.value === value) || PRIORITIES[1]
  if (p.value === 'NORMAL') return <span className="text-mist-600">Normal</span>
  if (p.value === 'STAT') return <StatFlag />
  return <Pill tone={p.tone}>{p.label}</Pill>
}

export function StatFlag({ small = false }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-[5px] bg-danger-600 font-bold uppercase tracking-wide text-white ${small ? 'px-1.5 py-px text-[10.5px]' : 'px-2 py-0.5 text-[11.5px]'}`}>
      <Icon name="alert" className={small ? 'h-3 w-3' : 'h-3.5 w-3.5'} />STAT
    </span>
  )
}

/** Due date: red when the task is late, yellow when it is due today. */
export function DueText({ task, empty = '—' }) {
  if (!task.dueDate) return <span className="text-mist-500">{empty}</span>
  return <span className={dueClass(task.done ? null : task.dueDate, task.overdue, 'text-ink-950')}>{fmtDate(task.dueDate)}</span>
}

/** "3 of 8" with a thin bar. */
export function Progress({ done, total, label }) {
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="flex min-w-[140px] items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist-100">
        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
      </span>
      <span className="whitespace-nowrap text-[12px] text-mist-600">{label ?? `${done} of ${total}`}</span>
    </div>
  )
}

export function Person({ name, empty = 'Unassigned' }) {
  if (!name) return <span className="text-mist-500">{empty}</span>
  return (
    <span className="inline-flex items-center gap-2">
      <Avatar name={name} size="sm" />
      <span className="truncate">{name}</span>
    </span>
  )
}

/** Up to three avatars, then "+2". */
export function AvatarStack({ people = [], empty = 'Unassigned', withNames = false }) {
  if (!people.length) {
    return withNames ? <span className="text-mist-500">{empty}</span> : (
      <span title={empty} className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-mist-300 text-mist-400"><Icon name="user" className="h-3.5 w-3.5" /></span>
    )
  }
  const names = people.map((p) => p.name).join(', ')
  return (
    <span className="inline-flex items-center gap-2" title={names}>
      <span className="flex -space-x-2">
        {people.slice(0, 3).map((p) => <span key={p.id} className="rounded-full ring-2 ring-white"><Avatar name={p.name} size="sm" /></span>)}
        {people.length > 3 && <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-mist-100 text-[11px] font-semibold text-mist-700 ring-2 ring-white">+{people.length - 3}</span>}
      </span>
      {withNames && <span className="max-w-[180px] truncate">{people.length === 1 ? people[0].name : `${people[0].name} +${people.length - 1}`}</span>}
    </span>
  )
}

/** A category, department, location or label as a small coloured pill. */
export function OptionPill({ option }) {
  if (!option) return null
  return <Pill tone={option.tone || 'gray'}>{option.name}</Pill>
}

export function fmtBytes(n) {
  if (n == null) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export function fmtMoneyCents(c) {
  if (c == null) return '—'
  return (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: c % 100 ? 2 : 0 })
}

/** Today as yyyy-mm-dd in the browser's time zone. */
export function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Who can be given work, the statuses, the practice lists, and what this person may do. Loaded once per page. */
export function useMeta() {
  const [meta, setMeta] = useState(null)
  const [error, setError] = useState('')
  const reload = useCallback(() => pm.meta().then(setMeta).catch((e) => setError(e.message || 'Could not load Projects.')), [])
  useEffect(() => { reload() }, [reload])
  return { meta, metaError: error, reloadMeta: reload }
}

/** Practice list items by id, and each list in order. */
export function useOptions(meta) {
  return useMemo(() => {
    const byId = {}
    const lists = { CATEGORY: [], DEPARTMENT: [], LOCATION: [], LABEL: [] }
    ;(meta?.options || []).forEach((o) => { byId[o.id] = o; (lists[o.kind] ||= []).push(o) })
    return { byId, ...lists }
  }, [meta])
}

export function linkPath(link) {
  if (!link) return null
  return link.type === 'PATIENT' ? `/app/crm/patients/${link.id}` : `/app/providers/${link.id}`
}

export function Label({ children, className = '' }) {
  return <span className={`mb-1 block text-[12.5px] font-semibold text-navy ${className}`}>{children}</span>
}

/* ── Pickers ───────────────────────────────────────────────────────── */

/** Several people: chips with a remove button, and a list to add one more. */
export function PeoplePicker({ value = [], people = [], onChange, disabled, addLabel = 'Add a person' }) {
  const byId = Object.fromEntries(people.map((p) => [p.userId, p]))
  const left = people.filter((p) => !value.includes(p.userId))
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 rounded-[5px] border border-mist-300 bg-white px-2 py-1.5">
      {value.map((id) => (
        <span key={id} className="inline-flex items-center gap-1.5 rounded-[5px] bg-mist-100 py-0.5 pl-1 pr-1.5 text-[12.5px] text-ink-950">
          <Avatar name={byId[id]?.name || 'Former member'} size="sm" />
          {byId[id]?.name || 'Former member'}
          {!disabled && (
            <button type="button" aria-label={`Remove ${byId[id]?.name || 'person'}`} onClick={() => onChange(value.filter((x) => x !== id))} className="rounded-[5px] p-0.5 text-mist-500 hover:bg-mist-200 hover:text-danger-600">
              <Icon name="x" className="h-3 w-3" />
            </button>
          )}
        </span>
      ))}
      {!disabled && left.length > 0 && (
        <select
          aria-label={addLabel}
          value=""
          onChange={(e) => e.target.value && onChange([...value, e.target.value])}
          className="min-w-[130px] flex-1 border-0 bg-transparent py-1 text-[13px] text-mist-600 outline-none"
        >
          <option value="">{value.length ? '+ Add' : addLabel}</option>
          {left.map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
        </select>
      )}
      {disabled && value.length === 0 && <span className="py-1 text-[13px] text-mist-500">Nobody</span>}
    </div>
  )
}

/** Labels: chips, a list to add one, and a way to make a new label. */
export function LabelPicker({ value = [], labels = [], onChange, onCreate, disabled }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const byId = Object.fromEntries(labels.map((l) => [l.id, l]))
  const left = labels.filter((l) => !value.includes(l.id))
  async function create(e) {
    e.preventDefault()
    if (!name.trim()) return
    const made = await onCreate(name.trim())
    if (made) { onChange([...value, made.id]); setName(''); setAdding(false) }
  }
  return (
    <div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 rounded-[5px] border border-mist-300 bg-white px-2 py-1.5">
        {value.map((id) => (
          <span key={id} className="inline-flex items-center gap-1">
            <Pill tone={byId[id]?.tone || 'gray'}>
              {byId[id]?.name || 'Removed label'}
              {!disabled && (
                <button type="button" aria-label="Remove label" onClick={() => onChange(value.filter((x) => x !== id))} className="-mr-1 ml-1 rounded-[5px] p-0.5 opacity-70 hover:opacity-100">
                  <Icon name="x" className="h-3 w-3" />
                </button>
              )}
            </Pill>
          </span>
        ))}
        {!disabled && (
          <select
            aria-label="Add a label"
            value=""
            onChange={(e) => {
              if (e.target.value === '__new') setAdding(true)
              else if (e.target.value) onChange([...value, e.target.value])
            }}
            className="min-w-[110px] flex-1 border-0 bg-transparent py-1 text-[13px] text-mist-600 outline-none"
          >
            <option value="">{value.length ? '+ Add' : 'Add a label'}</option>
            {left.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            {onCreate && <option value="__new">New label…</option>}
          </select>
        )}
        {disabled && value.length === 0 && <span className="py-1 text-[13px] text-mist-500">None</span>}
      </div>
      {adding && (
        <form onSubmit={create} className="mt-2 flex gap-2">
          <input className={`${INPUT} mt-0`} autoFocus value={name} maxLength={80} placeholder="Label name" onChange={(e) => setName(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={!name.trim()}>Add</Button>
          <Button variant="secondary" onClick={() => { setAdding(false); setName('') }}>Cancel</Button>
        </form>
      )}
    </div>
  )
}

function OptionSelect({ value, list, onChange, disabled, none = 'None' }) {
  return (
    <Select className={INPUT} value={value || ''} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </Select>
  )
}

/* ── Bulk change modal ─────────────────────────────────────────────── */

/**
 * One field for a bulk change: field = { type: 'select' | 'date', label, options: [{value,label}], allowEmpty, emptyLabel, help }.
 * onConfirm(value) may throw; the message is shown.
 */
export function BulkChangeModal({ open, title, field, confirmLabel = 'Apply', onConfirm, onClose }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (open) { setValue(''); setError('') } }, [open])
  if (!field) return null
  async function apply() {
    if (!value && !field.allowEmpty) { setError(field.type === 'date' ? 'Pick a date.' : 'Pick one.'); return }
    setBusy(true)
    setError('')
    try {
      await onConfirm(value || null)
    } catch (e) {
      setError(e.message || 'Could not apply the change.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={apply} disabled={busy}>{busy ? 'Saving…' : confirmLabel}</Button>
        </>
      )}
    >
      <Alert>{error}</Alert>
      <label className="block">
        <Label>{field.label}</Label>
        {field.type === 'date' ? (
          <input type="date" className={INPUT} value={value} onChange={(e) => setValue(e.target.value)} />
        ) : (
          <Select className={INPUT} value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="">{field.allowEmpty ? field.emptyLabel || 'None' : 'Select…'}</option>
            {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        )}
      </label>
      {field.help && <p className="m-0 mt-2 text-[12.5px] text-mist-600">{field.help}</p>}
    </Modal>
  )
}

/* ── Task panel (add or open a task) ───────────────────────────────── */

const EMPTY = {
  title: '', notes: '', statusId: '', assigneeIds: [], watcherIds: [], reporterUserId: '', startDate: '', dueDate: '', priority: 'NORMAL',
  categoryId: '', departmentId: '', locationId: '', labelIds: [], milestoneId: '', linkType: '', linkId: '', linkLabel: '',
  clinical: false, queueId: '',
}

export function formOf(task) {
  if (!task) return EMPTY
  return {
    title: task.title || '',
    notes: task.notes || '',
    statusId: task.statusId || '',
    assigneeIds: (task.assignees || []).map((a) => a.id),
    watcherIds: task.watcherIds || [],
    reporterUserId: task.reporterUserId || '',
    startDate: task.startDate || '',
    dueDate: task.dueDate || '',
    priority: task.priority || 'NORMAL',
    categoryId: task.categoryId || '',
    departmentId: task.departmentId || '',
    locationId: task.locationId || '',
    labelIds: task.labelIds || [],
    milestoneId: task.milestoneId || '',
    linkType: task.link?.type || '',
    linkId: task.link?.id || '',
    linkLabel: task.link?.label || '',
    clinical: !!task.clinical,
    queueId: task.queueId || '',
  }
}

export function bodyOf(f, parentId) {
  return {
    title: f.title,
    notes: f.notes || null,
    statusId: f.statusId || null,
    assigneeIds: f.assigneeIds,
    watcherIds: f.watcherIds,
    reporterUserId: f.reporterUserId || null,
    startDate: f.startDate || null,
    dueDate: f.dueDate || null,
    priority: f.priority || 'NORMAL',
    categoryId: f.categoryId || null,
    departmentId: f.departmentId || null,
    locationId: f.locationId || null,
    labelIds: f.labelIds,
    milestoneId: f.milestoneId || null,
    parentId: parentId || null,
    linkType: f.linkType || null,
    linkId: f.linkType ? f.linkId || null : null,
    clinical: !!f.clinical,
    queueId: f.queueId || null,
  }
}

function Section({ title, aside, children }) {
  return (
    <section className="border-t border-mist-200 pt-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="m-0 text-[14px] font-semibold text-ink-950">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

function QueueField({ form, set, canEdit }) {
  const { data: queues } = useAsync(() => pm.queues(), [])
  const active = (queues || []).filter((q) => q.active)
  if (!active.length && !form.queueId) return null
  return (
    <label className="block sm:col-span-2">
      <Label>Role queue</Label>
      <Select className={INPUT} value={form.queueId} disabled={!canEdit} onChange={(e) => set('queueId', e.target.value)}>
        <option value="">None — assign a person instead</option>
        {active.map((q) => <option key={q.id} value={q.id}>{q.name}{q.roleKey ? ` (${q.roleKey})` : ''}</option>)}
      </Select>
    </label>
  )
}

function TimeSection({ taskId, canEdit, toast }) {
  const { data, reload } = useAsync(() => pm.taskTime(taskId), [taskId])
  const [minutes, setMinutes] = useState('30')
  const [note, setNote] = useState('')
  const [workDate, setWorkDate] = useState(todayIso())
  const [saving, setSaving] = useState(false)
  const total = (data || []).reduce((n, e) => n + e.minutes, 0)

  async function add(e) {
    e.preventDefault()
    const m = Number(minutes)
    if (!m || m < 1) return
    setSaving(true)
    try {
      await pm.addTime({ taskId, workDate, minutes: m, note: note || null, billable: true })
      setNote('')
      toast?.('Time logged')
      reload()
    } catch (err) {
      toast?.(err.message || 'Could not log time')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section title="Time" aside={<span className="text-[12px] text-mist-600">{Math.round(total / 60 * 10) / 10}h logged</span>}>
      <p className="m-0 mb-2 text-[12.5px] text-mist-600">Minutes spent working on this task. Used for workload and budget estimates — not the same as the time clock.</p>
      {!data?.length && <p className="m-0 mb-2 text-[13px] text-mist-600">No time logged yet.</p>}
      <ul className="m-0 mb-2 list-none space-y-1 p-0">
        {(data || []).map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-2 text-[13px]">
            <span><b className="text-ink-950">{e.userName}</b> · {e.minutes}m · {e.workDate}{e.note ? ` · ${e.note}` : ''}</span>
            {e.canEdit && (
              <button type="button" className="text-[12px] text-mist-500 hover:text-danger-600" onClick={async () => { await pm.deleteTime(e.id); reload() }}>Delete</button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_100px_1fr_auto]">
          <input type="date" className={`${INPUT} mt-0`} value={workDate} onChange={(e) => setWorkDate(e.target.value)} />
          <input className={`${INPUT} mt-0`} type="number" min={1} max={24 * 60} value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-label="Minutes" />
          <input className={`${INPUT} mt-0`} value={note} maxLength={500} placeholder="Note (optional)" onChange={(e) => setNote(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={saving}>{saving ? '…' : 'Log'}</Button>
        </form>
      )}
    </Section>
  )
}

function AiSection({ taskId, toast }) {
  const [summary, setSummary] = useState(null)
  const [risk, setRisk] = useState(null)
  const [busy, setBusy] = useState('')

  async function run(kind) {
    setBusy(kind)
    try {
      if (kind === 'summary') setSummary(await pm.aiSummary(taskId))
      else setRisk(await pm.aiDeadlineRisk(taskId))
    } catch (e) {
      toast?.(e.message || 'AI unavailable')
    } finally {
      setBusy('')
    }
  }

  return (
    <Section title="AI insights" aside={(
      <div className="flex gap-1.5">
        <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => run('summary')}>{busy === 'summary' ? '…' : 'Summarize'}</Button>
        <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => run('risk')}>{busy === 'risk' ? '…' : 'Deadline risk'}</Button>
      </div>
    )}>
      {!summary && !risk && <p className="m-0 text-[13px] text-mist-600">Turn these on under Customize → Reminders. Uses Utessa AI when configured.</p>}
      {summary && (
        <p className="m-0 mb-2 rounded-[5px] bg-mist-50 px-3 py-2 text-[13px] text-ink-950">
          {summary.summaryText}
          <span className="ml-2 text-[11.5px] text-mist-500">{summary.fromAi ? 'AI' : 'Heuristic'}</span>
        </p>
      )}
      {risk && (
        <p className={`m-0 rounded-[5px] px-3 py-2 text-[13px] ${risk.riskLevel === 'HIGH' ? 'bg-danger-50 text-danger-700' : 'bg-mist-50 text-ink-950'}`}>
          <b>{risk.riskLevel}</b> · {risk.summaryText}
        </p>
      )}
    </Section>
  )
}

function CustomFieldsSection({ entityType, entityId, canEdit }) {
  const fields = useAsync(() => pm.customFields(), [])
  const values = useAsync(() => pm.customValues(entityType, entityId), [entityType, entityId])
  const applicable = (fields.data || []).filter((f) => f.active && f.appliesTo === entityType)
  const [draft, setDraft] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const map = {}
    ;(values.data || []).forEach((v) => {
      map[v.fieldId] = v.text ?? v.number ?? v.date ?? (v.bool == null ? '' : String(v.bool))
    })
    setDraft(map)
  }, [values.data])

  if (!applicable.length) return null

  async function save() {
    setSaving(true)
    try {
      const body = applicable.map((f) => {
        const raw = draft[f.id]
        if (f.kind === 'NUMBER') return { fieldId: f.id, number: raw === '' || raw == null ? null : Number(raw) }
        if (f.kind === 'DATE') return { fieldId: f.id, date: raw || null }
        if (f.kind === 'CHECKBOX') return { fieldId: f.id, bool: raw === 'true' || raw === true }
        return { fieldId: f.id, text: raw || null }
      })
      await pm.saveCustomValues(entityType, entityId, body)
      values.reload()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section title="Custom fields">
      <div className="space-y-2">
        {applicable.map((f) => (
          <label key={f.id} className="block">
            <Label>{f.name}{f.required ? ' *' : ''}</Label>
            {f.kind === 'CHECKBOX' ? (
              <Select className={INPUT} disabled={!canEdit} value={draft[f.id] == null ? '' : String(draft[f.id])} onChange={(e) => setDraft((d) => ({ ...d, [f.id]: e.target.value }))}>
                <option value="">—</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </Select>
            ) : (
              <input
                className={INPUT}
                type={f.kind === 'NUMBER' ? 'number' : f.kind === 'DATE' ? 'date' : 'text'}
                disabled={!canEdit}
                value={draft[f.id] ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, [f.id]: e.target.value }))}
              />
            )}
          </label>
        ))}
        {canEdit && <Button size="sm" variant="secondary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save fields'}</Button>}
      </div>
    </Section>
  )
}

/**
 * Opens a task (taskId) or adds one (create = { projectId?, statusId?, assigneeIds?, dueDate?, parentId? }).
 * members = people on this project (preferred for assignees). Without it, falls back to org people (My tasks).
 * onCreated(taskId) — after a new task is saved, so the parent can switch from create → edit mode.
 * onChanged(task | null, deletedId) runs after every save or delete.
 */
const SUB_TONE = {
  gray: 'border-mist-300 bg-mist-50 text-mist-700', blue: 'border-info-200 bg-info-50 text-info-700', amber: 'border-sun-200 bg-sun-50 text-sun-700',
  green: 'border-brand-200 bg-brand-50 text-brand-700', teal: 'border-brand-200 bg-brand-50 text-brand-700', ink: 'border-iris-200 bg-iris-50 text-iris-700',
  red: 'border-danger-200 bg-danger-50 text-danger-700',
}

/** Wide window for an open task: main content on the left, status and details on the right. */
function TaskWindow({ open, onClose, escapeEnabled = true, crumbs, side, footer, children }) {
  useEffect(() => {
    if (!open || !escapeEnabled) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, escapeEnabled, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink-950/45 px-3 py-4 sm:py-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" className="flex h-[calc(100vh-32px)] w-full max-w-[1240px] flex-col overflow-hidden rounded-[5px] border border-mist-200 bg-white shadow-[0_24px_48px_-16px_rgba(17,20,58,0.28)] sm:h-[calc(100vh-48px)]">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-mist-200 px-5 py-3">
          {crumbs}
          <button type="button" onClick={onClose} className="rounded-[5px] p-1.5 text-mist-700 hover:bg-mist-50 hover:text-ink-950" aria-label="Close">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          <div className="min-w-0 flex-1 px-6 py-5 lg:overflow-y-auto">{children}</div>
          {side && <aside className="shrink-0 border-t border-mist-200 bg-mist-25 px-5 py-5 lg:w-[380px] lg:overflow-y-auto lg:border-l lg:border-t-0">{side}</aside>}
        </div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-mist-200 bg-white px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

/** Subtasks as a table: progress, then each subtask with priority, people, due date and a status picker. */
function SubtaskTable({ subtasks, done, statuses, canEdit, onOpen, onMove, newSub, setNewSub, onAdd }) {
  const pct = subtasks.length ? Math.round((done / subtasks.length) * 100) : 0
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="m-0 text-[14px] font-semibold text-ink-950">Subtasks</h3>
        {subtasks.length > 0 && <span className="text-[12.5px] text-mist-600">{done} of {subtasks.length} done</span>}
      </div>
      {subtasks.length > 0 && (
        <>
          <p className="m-0 mb-1 text-[12.5px] text-mist-700">{pct}% done</p>
          <div className="mb-3 h-1.5 overflow-hidden rounded-sm bg-mist-200" aria-hidden="true">
            <div className="h-full rounded-sm bg-brand-500" style={{ width: `${pct}%` }} />
          </div>
          <div className="overflow-x-auto rounded-[5px] border border-mist-200">
            <table className="w-full min-w-[620px] border-collapse text-[13px]">
              <thead>
                <tr className="bg-mist-50 text-left text-[12px] font-semibold text-mist-700">
                  <th className="border-b border-r border-mist-200 px-3 py-2">Subtask</th>
                  <th className="border-b border-r border-mist-200 px-3 py-2">Priority</th>
                  <th className="border-b border-r border-mist-200 px-3 py-2">Assigned to</th>
                  <th className="border-b border-r border-mist-200 px-3 py-2">Due</th>
                  <th className="border-b border-mist-200 px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {subtasks.map((t) => {
                  const st = statuses.find((x) => x.id === t.statusId)
                  const tone = SUB_TONE[st?.tone] || SUB_TONE.gray
                  return (
                    <tr key={t.id} className="hover:bg-mist-25">
                      <td className="border-b border-r border-mist-200 px-3 py-2">
                        <button type="button" onClick={() => onOpen(t.id)} className={`text-left ${t.done ? 'text-mist-500 line-through' : 'font-semibold text-brand-700 hover:underline'}`}>{t.title}</button>
                      </td>
                      <td className="whitespace-nowrap border-b border-r border-mist-200 px-3 py-2"><PriorityText value={t.priority} /></td>
                      <td className="whitespace-nowrap border-b border-r border-mist-200 px-3 py-2"><AvatarStack people={t.assignees} withNames /></td>
                      <td className="whitespace-nowrap border-b border-r border-mist-200 px-3 py-2"><DueText task={t} /></td>
                      <td className="whitespace-nowrap border-b border-mist-200 px-3 py-2">
                        {canEdit ? (
                          <select
                            aria-label={`Status of ${t.title}`}
                            value={t.statusId}
                            onChange={(e) => onMove(t, e.target.value)}
                            className={`rounded-[5px] border px-1.5 py-0.5 text-[12px] font-semibold outline-none ${tone}`}
                          >
                            {statuses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                          </select>
                        ) : <span className={`rounded-[5px] border px-1.5 py-0.5 text-[12px] font-semibold ${tone}`}>{st?.name || t.statusName}</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {subtasks.length === 0 && <p className="m-0 text-[13px] text-mist-600">Split this task into smaller tasks that people can own on their own.</p>}
      {canEdit && (
        <form onSubmit={onAdd} className="mt-2 flex gap-2">
          <input className={`${INPUT} mt-0`} value={newSub} maxLength={300} placeholder="Add a subtask" onChange={(e) => setNewSub(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={!newSub.trim()}>Add</Button>
        </form>
      )}
    </section>
  )
}

/** Comments and history under one heading, like an activity feed. */
function ActivityTabs({ comments, history, count }) {
  const [tab, setTab] = useState('comments')
  const btn = (key, label) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={`rounded-[5px] px-2.5 py-1 text-[13px] font-semibold ${tab === key ? 'bg-brand-50 text-brand-700' : 'text-mist-600 hover:bg-mist-50 hover:text-ink-950'}`}
    >
      {label}
    </button>
  )
  return (
    <section className="border-t border-mist-200 pt-4">
      <div className="mb-2 flex items-center gap-1">
        <h3 className="m-0 mr-2 text-[14px] font-semibold text-ink-950">Activity</h3>
        {btn('comments', count ? `Comments (${count})` : 'Comments')}
        {btn('history', 'History')}
      </div>
      <div className="[&>section]:border-t-0 [&>section]:pt-0 [&>section>div:first-child]:hidden">{tab === 'comments' ? comments : history}</div>
    </section>
  )
}

export function TaskPanel({ open, taskId, create, meta, members, projects = [], milestones, onClose, onChanged, onCreated, onMetaChanged, toast }) {
  const [currentId, setCurrentId] = useState(taskId || null)
  const [detail, setDetail] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [projectId, setProjectId] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [newCheck, setNewCheck] = useState('')
  const [newSub, setNewSub] = useState('')
  const [comment, setComment] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [providers, setProviders] = useState(null)
  const [extraLabels, setExtraLabels] = useState([])
  const [linkForm, setLinkForm] = useState(null)
  const [vaultFiles, setVaultFiles] = useState(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)
  const openKey = open ? `${taskId || 'new'}:${create?.parentId || ''}:${create?.projectId || ''}` : 'closed'
  const [appliedKey, setAppliedKey] = useState(null)
  const isNew = !currentId
  const options = useOptions(meta)

  const loadDetail = useCallback(async (id, quiet = false) => {
    if (!quiet) setLoading(true)
    try {
      const d = await pm.task(id)
      setDetail(d)
      setForm(formOf(d.task))
    } catch (e) {
      setError(e.message || 'Could not open this task.')
    } finally {
      setLoading(false)
    }
  }, [])

  // Reset whenever the panel opens for a different task/create — avoids stale create form after an edit.
  useEffect(() => {
    if (!open) return
    setError('')
    setNewCheck('')
    setNewSub('')
    setComment('')
    setLinkForm(null)
    setConfirmDelete(false)
    setExtraLabels([])
    setProviders(null)
    setVaultFiles(null)
    setAppliedKey(openKey)
    if (!taskId) {
      setCurrentId(null)
      setDetail(null)
      setForm({
        ...EMPTY,
        statusId: create?.statusId || '',
        assigneeIds: create?.assigneeIds || [],
        dueDate: create?.dueDate || '',
      })
      setProjectId(create?.projectId || '')
      return
    }
    setCurrentId(taskId)
    loadDetail(taskId)
  }, [open, openKey, taskId, create?.statusId, create?.projectId, create?.parentId, create?.dueDate, loadDetail])

  useEffect(() => {
    if (open && meta?.linkProviders && form.linkType === 'PROVIDER' && providers == null) {
      ops.providers().then((rows) => setProviders(Array.isArray(rows) ? rows : [])).catch(() => setProviders([]))
    }
  }, [open, meta?.linkProviders, form.linkType, providers])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const statuses = meta?.statuses || []
  const people = useMemo(() => {
    if (members?.length) {
      return members.map((m) => ({ userId: m.userId, name: m.name }))
    }
    return meta?.people || []
  }, [members, meta?.people])
  const labels = [...options.LABEL, ...extraLabels.filter((l) => !options.byId[l.id])]
  const linkTypes = [
    meta?.linkPatients && { value: 'PATIENT', label: 'Patient' },
    meta?.linkProviders && { value: 'PROVIDER', label: 'Provider' },
  ].filter(Boolean)
  const task = detail?.task
  const canEdit = isNew || !!task?.canEdit
  const parentId = isNew ? create?.parentId : task?.parentId
  const firstOpen = statuses.find((s) => !s.done)

  /* In an open task, status and assignees save the moment they change (like Jira). Only that one field
     is sent on top of the saved task, so other edits still waiting for "Save changes" are kept. */
  const [instantBusy, setInstantBusy] = useState(false)
  async function saveNow(key, value) {
    if (isNew || !detail?.task) { set(key, value); return }
    const before = form[key]
    set(key, value)
    setInstantBusy(true)
    setError('')
    try {
      const d = await pm.updateTask(currentId, { ...bodyOf(formOf(detail.task)), [key]: value })
      setDetail(d)
      setForm((f) => ({ ...f, [key]: formOf(d.task)[key] }))
      onChanged?.(d.task)
      toast?.(key === 'statusId' ? `Moved to ${d.task.statusName || 'the new status'}` : 'Assignees saved')
    } catch (e) {
      set(key, before)
      setError(e.message || 'Could not save the change.')
    } finally {
      setInstantBusy(false)
    }
  }

  async function save() {
    if (!form.title.trim()) { setError('Give the task a name.'); return }
    if (isNew && !projectId) { setError('Pick a project for this task.'); return }
    setSaving(true)
    setError('')
    try {
      const d = isNew ? await pm.createTask(projectId, bodyOf(form, create?.parentId)) : await pm.updateTask(currentId, bodyOf(form))
      onChanged?.(d.task)
      toast?.(isNew ? 'Task added' : 'Task saved')
      if (isNew) {
        // Stay open on the new task so checklist / subtasks / time can be added right away.
        setCurrentId(d.task.id)
        setDetail(d)
        setForm(formOf(d.task))
        onCreated?.(d.task.id)
      } else {
        setDetail(d)
        setForm(formOf(d.task))
      }
    } catch (e) {
      setError(e.message || 'Could not save the task.')
    } finally {
      setSaving(false)
    }
  }

  async function run(fn) {
    setError('')
    try {
      const d = await fn()
      if (d?.task) {
        setDetail(d)
        onChanged?.(d.task)
      }
      return d || true
    } catch (e) {
      setError(e.message || 'Something went wrong.')
      return null
    }
  }

  async function addCheck(e) {
    e.preventDefault()
    if (!newCheck.trim()) return
    if (await run(() => pm.addCheck(currentId, newCheck.trim()))) setNewCheck('')
  }

  async function addComment(e) {
    e.preventDefault()
    if (!comment.trim()) return
    if (await run(() => pm.addComment(currentId, comment.trim()))) setComment('')
  }

  async function addSubtask(e) {
    e.preventDefault()
    if (!newSub.trim()) return
    setError('')
    try {
      const d = await pm.createTask(task.projectId, { title: newSub.trim(), parentId: currentId })
      setNewSub('')
      onChanged?.(d.task)
      await loadDetail(currentId, true)
    } catch (err) {
      setError(err.message || 'Could not add the subtask.')
    }
  }

  async function moveSub(sub, statusId) {
    if (sub.statusId === statusId) return
    setError('')
    try {
      const d = await pm.moveTask(sub.id, statusId, null)
      onChanged?.(d?.task || { ...sub, statusId })
      loadDetail(currentId, true)
    } catch (err) {
      setError(err.message || 'Could not update the subtask.')
    }
  }

  async function upload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 10 * 1024 * 1024) { setError('Files can be up to 10 MB. For bigger files, add a link instead.'); return }
    setUploading(true)
    await run(() => pm.upload(currentId, file))
    setUploading(false)
  }

  async function addLink(e) {
    e.preventDefault()
    const body = linkForm.vault ? { vaultFileId: linkForm.vaultFileId } : { url: linkForm.url, name: linkForm.name || null }
    if (linkForm.vault ? !linkForm.vaultFileId : !linkForm.url?.trim()) return
    if (await run(() => pm.addLink(currentId, body))) setLinkForm(null)
  }

  function openVault() {
    setLinkForm({ vault: true, vaultFileId: '' })
    if (vaultFiles == null) ops.files('VAULT').then((rows) => setVaultFiles(Array.isArray(rows) ? rows : [])).catch(() => setVaultFiles([]))
  }

  async function createLabel(name) {
    try {
      const made = await pm.addOption('LABEL', name, 'blue')
      setExtraLabels((l) => [...l, made])
      onMetaChanged?.()
      return made
    } catch (e) {
      setError(e.message || 'Could not add the label.')
      return null
    }
  }

  async function remove() {
    try {
      await pm.deleteTask(currentId)
    } catch (e) {
      setConfirmDelete(false)
      setError(e.message || 'Could not delete the task.')
      return
    }
    setConfirmDelete(false)
    toast?.('Task moved to the trash')
    onChanged?.(null, currentId)
    if (task?.parentId) { setCurrentId(task.parentId); loadDetail(task.parentId) }
    else onClose()
  }

  const footer = (
    <>
      {!isNew && detail?.canDelete && (
        <Button variant="danger" className="mr-auto" onClick={() => setConfirmDelete(true)}>Delete</Button>
      )}
      <Button variant="secondary" onClick={onClose}>{isNew ? 'Cancel' : 'Close'}</Button>
      {canEdit && <Button onClick={save} disabled={saving || loading}>{saving ? 'Saving…' : isNew ? (create?.parentId ? 'Add subtask' : 'Add task') : 'Save changes'}</Button>}
    </>
  )

  const subtitle = !isNew && task ? (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <span>{task.projectName} · added by {task.createdByName || 'someone'} {fmtRelative(task.createdAt)}</span>
      <button
        type="button"
        onClick={() => run(() => pm.watch(currentId, !detail.watching))}
        className="font-semibold text-brand-700 hover:underline"
      >
        {detail?.watching ? 'Following · Stop' : 'Follow'}
      </button>
    </span>
  ) : null

  const projectMilestones = milestones || []
  const showMilestone = projectMilestones.length > 0 || task?.milestoneName

  /* Pieces of the task form, laid out as a side panel (new task) or a wide window (open task). */
  const bannersBlock = () => (
    <>
            {!isNew && task?.parentId && (
              <button
                type="button"
                onClick={() => { setCurrentId(task.parentId); loadDetail(task.parentId) }}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-700 hover:underline"
              >
                <Icon name="arrowLeft" className="h-3.5 w-3.5" />Back to main task: {task.parentTitle || 'main task'}
              </button>
            )}
            {form.priority === 'STAT' && (
              <div className="flex items-center gap-2 rounded-[5px] border border-danger-200 bg-danger-50 px-3 py-2 text-[13px] text-danger-700">
                <StatFlag small />
                {task?.priority === 'STAT'
                  ? 'This task needs attention now. The project leads and the people on it were alerted.'
                  : 'When you save, the project leads and the people on this task get an alert with a sound.'}
              </div>
            )}
            {!isNew && task?.slaDueAt && (
              <div className={`rounded-[5px] border px-3 py-2 text-[13px] ${task.slaBreached ? 'border-danger-200 bg-danger-50 text-danger-700' : 'border-sun-200 bg-sun-50 text-sun-700'}`}>
                {task.slaBreached ? 'SLA breached' : 'SLA due'} · {new Date(task.slaDueAt).toLocaleString()}
                {task.escalated ? ' · Escalated' : ''}
              </div>
            )}
            {!isNew && task?.queueId && (
              <div className="flex items-center justify-between gap-2 rounded-[5px] border border-mist-200 bg-mist-50 px-3 py-2 text-[13px] text-mist-700">
                <span>In queue: <strong className="text-ink-950">{task.queueName || 'Queue'}</strong></span>
                <Button size="sm" onClick={() => run(async () => { const d = await pm.claimTask(currentId); setDetail(d); setForm(formOf(d.task)); onChanged?.(d.task); toast?.('Claimed') })}>Claim</Button>
              </div>
            )}
            {!canEdit && !isNew && (
              <p className="m-0 rounded-[5px] bg-mist-50 px-3 py-2 text-[12.5px] text-mist-700">
                {task?.canEdit === false ? 'You can read and comment on this task, but not change it.' : ''}
              </p>
            )}
    </>
  )
  const projectField = () => (
    <>
            {isNew && !create?.projectId && (
              <label className="block">
                <Label>Project</Label>
                <Select className={INPUT} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">Pick a project</option>
                  {projects.filter((p) => p.status !== 'ARCHIVED' && p.status !== 'COMPLETED' && p.myRole !== 'VIEWER')
                    .map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </label>
            )}
    </>
  )
  const titleField = (wide = false) => (
    <>
            <label className="block">
              {wide ? <span className="sr-only">{parentId ? 'Subtask name' : 'Task name'}</span> : <Label>{parentId ? 'Subtask name' : 'Task name'}</Label>}
              <input className={wide ? 'w-full rounded-[5px] border border-transparent bg-transparent px-2 py-1 -mx-2 text-[22px] font-semibold text-ink-950 outline-none hover:border-mist-200 focus:border-brand-500 focus:bg-white disabled:text-ink-950' : INPUT} value={form.title} disabled={!canEdit} autoFocus={isNew} maxLength={300} placeholder="What needs to be done?" onChange={(e) => set('title', e.target.value)} />
            </label>
    </>
  )
  const statusField = () => (
    <>
            <label className="block">
                <Label>Status</Label>
                <Select className={INPUT} value={form.statusId} disabled={!canEdit || instantBusy} onChange={(e) => saveNow('statusId', e.target.value)}>
                  {isNew && <option value="">{firstOpen?.name || 'First status'}</option>}
                  {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </label>
    </>
  )
  const detailsGrid = (wide) => (
    <>
            <div className={wide ? 'flex flex-col gap-3' : 'grid gap-3 sm:grid-cols-2'}>
              {!wide && statusField()}
              <label className="block">
                <Label>Priority</Label>
                <Select className={INPUT} value={form.priority} disabled={!canEdit} onChange={(e) => set('priority', e.target.value)}>
                  {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.value === 'STAT' ? 'STAT (needs attention now)' : p.label}</option>)}
                </Select>
              </label>
              <label className="flex items-center gap-2 sm:col-span-2">
                <input type="checkbox" checked={!!form.clinical} disabled={!canEdit} onChange={(e) => set('clinical', e.target.checked)} />
                <span className="text-[13px] text-ink-950">Clinical <span className="text-mist-500">(alerts never include patient details)</span></span>
                {form.clinical && <Pill tone="teal">Clinical</Pill>}
              </label>
              <div className="sm:col-span-2">
                <Label>Assigned to</Label>
                <PeoplePicker value={form.assigneeIds} people={people} disabled={!canEdit || instantBusy} onChange={(v) => saveNow('assigneeIds', v)} />
                <p className="m-0 mt-1 text-[12px] text-mist-500">
                  {members?.length
                    ? 'Only people on this project. Add someone on the People tab first.'
                    : 'People from your practice who can take this task.'}
                </p>
              </div>
              <QueueField form={form} set={set} canEdit={canEdit} />
              <label className="block">
                <Label>Start date</Label>
                <input type="date" className={INPUT} value={form.startDate} disabled={!canEdit} onChange={(e) => set('startDate', e.target.value)} />
              </label>
              <label className="block">
                <Label>Due date</Label>
                <input type="date" className={INPUT} value={form.dueDate} disabled={!canEdit} min={form.startDate || undefined} onChange={(e) => set('dueDate', e.target.value)} />
              </label>
              {showMilestone ? (
                <label className="block">
                  <Label>Milestone</Label>
                  {milestones ? (
                    <Select className={INPUT} value={form.milestoneId} disabled={!canEdit} onChange={(e) => set('milestoneId', e.target.value)}>
                      <option value="">None</option>
                      {projectMilestones.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </Select>
                  ) : <input className={INPUT} disabled value={task?.milestoneName || ''} />}
                </label>
              ) : null}
              {options.CATEGORY.length > 0 && (
                <label className="block">
                  <Label>Category</Label>
                  <OptionSelect value={form.categoryId} list={options.CATEGORY} disabled={!canEdit} onChange={(v) => set('categoryId', v)} />
                </label>
              )}
              {options.DEPARTMENT.length > 0 && (
                <label className="block">
                  <Label>Department</Label>
                  <OptionSelect value={form.departmentId} list={options.DEPARTMENT} disabled={!canEdit} onChange={(v) => set('departmentId', v)} />
                </label>
              )}
              {options.LOCATION.length > 0 && (
                <label className="block">
                  <Label>Location</Label>
                  <OptionSelect value={form.locationId} list={options.LOCATION} disabled={!canEdit} onChange={(v) => set('locationId', v)} />
                </label>
              )}
              <div className="sm:col-span-2">
                <Label>Labels</Label>
                <LabelPicker value={form.labelIds} labels={labels} disabled={!canEdit} onChange={(v) => set('labelIds', v)} onCreate={createLabel} />
                <p className="m-0 mt-1 text-[12px] text-mist-500">Tags to find related work later (for example “Waiting on vendor” or “Needs review”). Not the same as a checklist.</p>
              </div>
              {linkTypes.length > 0 && (
                <label className="block">
                  <Label>Related to</Label>
                  <Select className={INPUT} value={form.linkType} disabled={!canEdit} onChange={(e) => setForm((f) => ({ ...f, linkType: e.target.value, linkId: '', linkLabel: '' }))}>
                    <option value="">Nothing</option>
                    {linkTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </Select>
                </label>
              )}
            </div>
            {form.linkType === 'PATIENT' && meta?.linkPatients && (
              <div>
                <Label>Patient</Label>
                {canEdit ? <PatientPicker value={form.linkId || null} label={form.linkLabel} onChange={(id) => set('linkId', id)} /> : <p className="m-0 text-[13.5px]">{form.linkLabel}</p>}
                {task?.link?.type === 'PATIENT' && form.linkId === task.link.id && (
                  <AppLink to={linkPath(task.link)} className="mt-1 inline-block text-[12.5px] font-semibold text-brand-700 hover:underline">Open patient record</AppLink>
                )}
                <p className="m-0 mt-1 text-[12px] text-mist-500">Every time someone opens a task linked to a patient, it is recorded in the audit trail.</p>
              </div>
            )}
            {form.linkType === 'PROVIDER' && meta?.linkProviders && (
              <label className="block">
                <Label>Provider</Label>
                <Select className={INPUT} value={form.linkId} disabled={!canEdit} onChange={(e) => set('linkId', e.target.value)}>
                  <option value="">{providers == null ? 'Loading…' : 'Pick a provider'}</option>
                  {(providers || []).map((p) => <option key={p.id} value={p.id}>{[p.firstName, p.lastName].filter(Boolean).join(' ')}</option>)}
                </Select>
                {task?.link?.type === 'PROVIDER' && form.linkId === task.link.id && (
                  <AppLink to={linkPath(task.link)} className="mt-1 inline-block text-[12.5px] font-semibold text-brand-700 hover:underline">Open provider profile</AppLink>
                )}
              </label>
            )}
    </>
  )
  const notesField = () => (
    <>
            <label className="block">
              <Label>Notes</Label>
              <textarea className={INPUT} rows={3} value={form.notes} disabled={!canEdit} placeholder="Details, links or instructions" onChange={(e) => set('notes', e.target.value)} />
            </label>
    </>
  )
  const peopleFields = (wide) => (
    <>
            <div className={wide ? 'flex flex-col gap-3' : 'grid gap-3 sm:grid-cols-2'}>
              <label className="block">
                <Label>Reporter</Label>
                <Select className={INPUT} value={form.reporterUserId} disabled={!canEdit} onChange={(e) => set('reporterUserId', e.target.value)}>
                  <option value="">{isNew ? 'Me' : 'Choose'}</option>
                  {people.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                </Select>
              </label>
              <div>
                <Label>Watchers</Label>
                <PeoplePicker value={form.watcherIds} people={people} disabled={!canEdit} addLabel="Add a watcher" onChange={(v) => set('watcherIds', v)} />
              </div>
            </div>
    </>
  )
  const moreSections = () => (
    <>
            <Section title="Checklist" aside={detail.checks.length > 0 && <span className="text-[12px] text-mist-600">{detail.checks.filter((c) => c.done).length} of {detail.checks.length} done</span>}>
                  <p className="m-0 mb-2 text-[12.5px] text-mist-600">Steps inside this task that you tick off (for example “Call lab” then “Fax results”). Not separate tasks.</p>
                  <ul className="m-0 list-none space-y-1 p-0">
                    {detail.checks.map((c) => (
                      <li key={c.id} className="group flex items-center gap-2 rounded-[5px] px-1 py-1 hover:bg-mist-25">
                        <input type="checkbox" checked={c.done} disabled={!canEdit} aria-label={`Done: ${c.text}`} onChange={(e) => run(() => pm.updateCheck(c.id, { done: e.target.checked }))} />
                        <span className={`flex-1 text-[13.5px] ${c.done ? 'text-mist-500 line-through' : 'text-ink-950'}`}>{c.text}</span>
                        {canEdit && (
                          <button type="button" aria-label="Remove item" onClick={() => run(() => pm.deleteCheck(c.id))} className="rounded-[5px] p-1 text-mist-400 opacity-0 hover:bg-mist-100 hover:text-danger-600 group-hover:opacity-100 focus:opacity-100">
                            <Icon name="x" className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {canEdit && (
                    <form onSubmit={addCheck} className="mt-2 flex gap-2">
                      <input className={`${INPUT} mt-0`} value={newCheck} maxLength={300} placeholder="Add an item" onChange={(e) => setNewCheck(e.target.value)} />
                      <Button type="submit" variant="secondary" disabled={!newCheck.trim()}>Add</Button>
                    </form>
                  )}
                </Section>

                <Section
                  title="Attachments"
                  aside={canEdit && (
                    <div className="flex flex-wrap gap-1.5">
                      <input ref={fileRef} type="file" className="hidden" onChange={upload} />
                      <Button size="sm" variant="secondary" disabled={uploading} onClick={() => fileRef.current?.click()}>
                        <Icon name="upload" className="h-3.5 w-3.5" />{uploading ? 'Uploading…' : 'Upload'}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setLinkForm({ url: '', name: '' })}><Icon name="link" className="h-3.5 w-3.5" />Link</Button>
                      {meta?.linkVault && <Button size="sm" variant="secondary" onClick={openVault}><Icon name="folder" className="h-3.5 w-3.5" />From vault</Button>}
                    </div>
                  )}
                >
                  {detail.attachments.length === 0 && !linkForm && <p className="m-0 text-[13px] text-mist-600">No files or links yet. Files can be up to 10 MB.</p>}
                  <ul className="m-0 list-none space-y-1 p-0">
                    {detail.attachments.map((a) => {
                      const href = a.kind === 'FILE' ? pm.attachmentUrl(a.id) : a.kind === 'VAULT' ? ops.fileUrl(a.vaultFileId) : a.url
                      return (
                        <li key={a.id} className="group flex items-center gap-2 rounded-[5px] px-1 py-1.5 hover:bg-mist-25">
                          <Icon name={a.kind === 'LINK' ? 'link' : a.kind === 'VAULT' ? 'folder' : 'paperclip'} className="h-3.5 w-3.5 shrink-0 text-mist-500" />
                          <a href={href} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-brand-700 hover:underline">{a.name}</a>
                          <span className="whitespace-nowrap text-[12px] text-mist-500">
                            {a.kind === 'VAULT' ? 'Document vault · ' : ''}{a.sizeBytes != null ? `${fmtBytes(a.sizeBytes)} · ` : ''}{a.uploadedByName || ''}
                          </span>
                          {a.canDelete && (
                            <button type="button" aria-label={`Remove ${a.name}`} onClick={() => run(() => pm.deleteAttachment(a.id))} className="rounded-[5px] p-1 text-mist-400 opacity-0 hover:bg-mist-100 hover:text-danger-600 group-hover:opacity-100 focus:opacity-100">
                              <Icon name="x" className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {linkForm && (
                    <form onSubmit={addLink} className="mt-2 space-y-2 rounded-[5px] border border-mist-200 p-2.5">
                      {linkForm.vault ? (
                        <Select className={`${INPUT} mt-0`} value={linkForm.vaultFileId} onChange={(e) => setLinkForm((f) => ({ ...f, vaultFileId: e.target.value }))}>
                          <option value="">{vaultFiles == null ? 'Loading…' : vaultFiles.length ? 'Pick a vault file' : 'The vault has no files'}</option>
                          {(vaultFiles || []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                        </Select>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input className={`${INPUT} mt-0`} autoFocus value={linkForm.url} maxLength={2000} placeholder="Web address" onChange={(e) => setLinkForm((f) => ({ ...f, url: e.target.value }))} />
                          <input className={`${INPUT} mt-0`} value={linkForm.name} maxLength={255} placeholder="Name (optional)" onChange={(e) => setLinkForm((f) => ({ ...f, name: e.target.value }))} />
                        </div>
                      )}
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setLinkForm(null)}>Cancel</Button>
                        <Button size="sm" type="submit" disabled={linkForm.vault ? !linkForm.vaultFileId : !linkForm.url?.trim()}>Add</Button>
                      </div>
                    </form>
                  )}
                </Section>

                <TimeSection taskId={currentId} canEdit={canEdit} toast={toast} />
                <CustomFieldsSection entityType="TASK" entityId={currentId} canEdit={canEdit} />
                <AiSection taskId={currentId} toast={toast} />
    </>
  )
  const commentsSection = () => (
    <>
            <Section title="Comments">
                  {detail.comments.length === 0 && <p className="m-0 mb-2 text-[13px] text-mist-600">No comments yet.</p>}
                  <ul className="m-0 list-none space-y-3 p-0">
                    {detail.comments.map((c) => (
                      <li key={c.id} className="flex gap-2.5">
                        <Avatar name={c.authorName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="m-0 text-[12.5px]">
                            <b className="text-ink-950">{c.authorName || 'Former member'}</b>
                            <span className="ml-2 text-mist-500">{fmtRelative(c.createdAt)}</span>
                            {c.canDelete && (
                              <button type="button" onClick={() => run(() => pm.deleteComment(c.id))} className="ml-2 text-[12px] text-mist-500 hover:text-danger-600">Delete</button>
                            )}
                          </p>
                          <p className="m-0 mt-0.5 whitespace-pre-wrap text-[13.5px] text-ink-950">{c.body}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <form onSubmit={addComment} className="mt-3">
                    <textarea className={INPUT} rows={2} value={comment} maxLength={5000} placeholder="Write a comment" onChange={(e) => setComment(e.target.value)} />
                    <div className="mt-2 flex justify-end">
                      <Button type="submit" variant="secondary" disabled={!comment.trim()}>Comment</Button>
                    </div>
                  </form>
                </Section>
    </>
  )
  const historySection = () => (
    <>
            <Section title="History">
                  <ul className="m-0 list-none space-y-1.5 p-0">
                    {detail.activity.map((a) => (
                      <li key={a.id} className="text-[12.5px] text-mist-700">
                        <b className="font-semibold text-ink-950">{a.userName || 'Utessa'}</b> {a.text}
                        <span className="ml-1.5 text-mist-500">{fmtRelative(a.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
    </>
  )

  const notReady = (loading || !meta || appliedKey !== openKey || (!isNew && !detail))
  const errorBox = error && <p role="alert" className="mb-3 rounded-[5px] border border-danger-200 bg-danger-50 px-3 py-2 text-[13px] font-medium text-danger-600">{error}</p>
  const subs = detail?.subtasks || []
  const subsDone = subs.filter((x) => x.done).length

  return (
    <>
      {isNew ? (
        <SidePanel
          open={open}
          onClose={onClose}
          title={create?.parentId ? 'Add subtask' : 'Add task'}
          footer={footer}
          escapeEnabled={!confirmDelete}
        >
          {errorBox}
          {notReady ? <p className="text-[13px] text-mist-600">Loading…</p> : (
            <div className="space-y-4">
              {bannersBlock()}
              {projectField()}
              {titleField()}
              {detailsGrid(false)}
              {notesField()}
              {peopleFields(false)}
            </div>
          )}
        </SidePanel>
      ) : (
        <TaskWindow
          open={open}
          onClose={onClose}
          escapeEnabled={!confirmDelete}
          footer={footer}
          crumbs={(
            <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-mist-600">
              <span className="truncate">{task?.projectName || 'Task'}</span>
              {task?.parentId && (
                <>
                  <span aria-hidden="true">/</span>
                  <button type="button" onClick={() => { setCurrentId(task.parentId); loadDetail(task.parentId) }} className="truncate font-semibold text-brand-700 hover:underline">
                    {task.parentTitle || 'Main task'}
                  </button>
                </>
              )}
            </span>
          )}
          side={notReady ? null : (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">{statusField()}</div>
              </div>
              <div className="rounded-[5px] border border-mist-200 bg-white p-4">
                <h3 className="m-0 mb-3 text-[14px] font-semibold text-ink-950">Details</h3>
                <div className="space-y-3">
                  {detailsGrid(true)}
                  {peopleFields(true)}
                </div>
              </div>
              {subtitle && <div className="px-1 text-[12px] text-mist-600">{subtitle}</div>}
            </div>
          )}
        >
          {errorBox}
          {notReady ? <p className="text-[13px] text-mist-600">Loading…</p> : (
            <div className="space-y-5">
              {bannersBlock()}
              {titleField(true)}
              {notesField()}
              {!task.parentId && (
                <SubtaskTable
                  subtasks={subs}
                  done={subsDone}
                  statuses={statuses}
                  canEdit={canEdit}
                  onOpen={(id) => { setCurrentId(id); loadDetail(id) }}
                  onMove={moveSub}
                  newSub={newSub}
                  setNewSub={setNewSub}
                  onAdd={addSubtask}
                />
              )}
              {moreSections()}
              <ActivityTabs comments={commentsSection()} history={historySection()} count={detail.comments.length} />
            </div>
          )}
        </TaskWindow>
      )}
      <ConfirmModal
        open={confirmDelete}
        title={task?.parentId ? 'Delete this subtask?' : 'Delete this task?'}
        message={`It goes to the trash for 30 days${detail?.subtasks?.length ? ', with its subtasks' : ''}. A lead or editor can bring it back from there.`}
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  )
}
