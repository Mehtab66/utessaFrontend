import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dueClass from '../../shared/ui/dueClass'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import { useAuth } from '../../shared/auth/AuthContext'
import { useDetailCrumb } from '../../shared/ui/detailCrumb'
import {
  ActionMenu, Alert, Avatar, Button, ConfirmModal, DataTable, FilterSelect, Loading, PageHeader, PromptModal, SearchInput,
  Tabs, Toolbar, fmtDate, useAsync, useToast,
} from '../crm/ui'
import { PRIORITIES, PRIORITY_ORDER, atLeast, pm, roleLabel } from './projectsApi'
import {
  AvatarStack, BulkChangeModal, DueText, bodyOf, formOf, OptionPill, PriorityText, ProjectStatusPill, StatFlag, TaskPanel, useMeta, useOptions,
} from './pmShared'
import { ProjectDot, ProjectFormModal } from './ProjectsPage'
import { ProjectMeetings } from '../calendar/ProjectMeetings'
import { AuditTable, MilestonesTab, OverviewTab, PeopleTab, ProjectStatusesTab, RecurringTab, TimelineTab } from './ProjectParts'

const DOT = {
  gray: 'bg-mist-400', blue: 'bg-info-600', amber: 'bg-sun-500', green: 'bg-brand-700', teal: 'bg-brand-500', ink: 'bg-iris-600', red: 'bg-danger-500',
}

function readTab() {
  try {
    const v = localStorage.getItem('utessa:pm:view')
    return ['overview', 'board', 'list'].includes(v) ? v : 'board'
  } catch { return 'board' }
}
function writeTab(v) {
  try { if (['overview', 'board', 'list'].includes(v)) localStorage.setItem('utessa:pm:view', v) } catch { /* optional */ }
}

/* ── Board card ────────────────────────────────────────────────────── */
const SUB_TONE = {
  gray: 'border-mist-300 bg-mist-50 text-mist-700', blue: 'border-info-200 bg-info-50 text-info-700', amber: 'border-sun-200 bg-sun-50 text-sun-700',
  green: 'border-brand-200 bg-brand-50 text-brand-700', teal: 'border-brand-200 bg-brand-50 text-brand-700', ink: 'border-iris-200 bg-iris-50 text-iris-700',
  red: 'border-danger-200 bg-danger-50 text-danger-700',
}

/** The subtasks of a board card: a bar showing progress, opening to small cards with their own status. */
function CardSubtasks({ subtasks, statuses, expanded, onToggle, onOpenSub, onMoveSub, canWork }) {
  const done = subtasks.filter((t) => t.done).length
  const pct = Math.round((done / subtasks.length) * 100)
  const stop = (e) => e.stopPropagation()
  return (
    <div className="mt-2 border-t border-mist-100 pt-2" onClick={stop} onKeyDown={stop} role="presentation">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2 rounded-[5px] px-0.5 py-0.5 text-left text-[12px] text-mist-700 hover:bg-mist-50"
      >
        <Icon name="list" className="h-3.5 w-3.5 shrink-0" />
        <span className="font-medium">Subtasks</span>
        <span className="rounded-[5px] bg-mist-100 px-1.5 py-px text-[11px] font-semibold text-mist-700">{done}/{subtasks.length}</span>
        <Icon name="chevronDown" className={`ml-auto h-3.5 w-3.5 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      <div className="mt-1.5 h-1 overflow-hidden rounded-sm bg-mist-100" aria-hidden="true">
        <div className="h-full rounded-sm bg-brand-500" style={{ width: `${pct}%` }} />
      </div>
      {expanded && (
        <ul className="m-0 mt-2 flex max-h-[340px] list-none flex-col gap-1.5 overflow-y-auto p-0 pr-0.5">
          {subtasks.map((t) => {
            const st = statuses.find((x) => x.id === t.statusId)
            return (
              <li key={t.id}>
                <div
                  role="button"
                  tabIndex={0}
                  draggable={false}
                  onDragStart={(e) => { e.preventDefault(); e.stopPropagation() }}
                  onClick={() => onOpenSub(t.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') onOpenSub(t.id) }}
                  className="cursor-pointer rounded-[5px] border border-mist-200 bg-white px-2 py-1.5 hover:border-mist-300"
                >
                  <p className={`m-0 text-[12.5px] font-medium leading-snug ${t.done ? 'text-mist-500 line-through' : 'text-ink-950'}`}>{t.title}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    {canWork ? (
                      <select
                        aria-label={`Status of ${t.title}`}
                        value={t.statusId}
                        onClick={stop}
                        onChange={(e) => onMoveSub(t, e.target.value)}
                        className={`max-w-[130px] truncate rounded-[5px] border px-1.5 py-0.5 text-[11.5px] font-semibold outline-none ${SUB_TONE[st?.tone] || SUB_TONE.gray}`}
                      >
                        {statuses.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    ) : (
                      <span className={`rounded-[5px] border px-1.5 py-0.5 text-[11.5px] font-semibold ${SUB_TONE[st?.tone] || SUB_TONE.gray}`}>{st?.name || t.statusName}</span>
                    )}
                    {t.priority === 'STAT' && !t.done && <StatFlag small />}
                    {t.dueDate && (
                      <span className={`text-[11.5px] ${dueClass(t.done ? null : t.dueDate, t.overdue, 'text-mist-600')}`}>{fmtDate(t.dueDate).replace(/, \d{4}$/, '')}</span>
                    )}
                    <span className="ml-auto"><AvatarStack people={t.assignees} /></span>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function TaskCard({ task, options, draggable, onOpen, onDragStart, onDragEnd, onDragOver, dragging, subtasks, statuses, subsOpen, onToggleSubs, onOpenSub, onMoveSub, canWork, menuItems, onRename }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(task.title)
  const [saving, setSaving] = useState(false)
  async function finishRename(save) {
    const next = draft.trim()
    if (!save || !next || next === task.title) { setEditing(false); setDraft(task.title); return }
    setSaving(true)
    const ok = await onRename(task, next)
    setSaving(false)
    if (ok) setEditing(false)
  }
  const labels = (task.labelIds || []).map((id) => options.byId[id]).filter(Boolean)
  const stat = task.priority === 'STAT' && !task.done
  return (
    <div
      role="button"
      tabIndex={0}
      draggable={draggable && !editing}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onClick={() => { if (!editing) onOpen() }}
      onKeyDown={(e) => { if (!editing && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } }}
      className={`group relative ${draggable ? 'cursor-grab' : 'cursor-pointer'} rounded-[5px] border bg-white p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${stat ? 'border-danger-300 border-l-4 border-l-danger-600' : 'border-mist-200 hover:border-mist-300'} ${dragging ? 'opacity-40' : ''}`}
    >
      {(stat || task.clinical || task.slaBreached || labels.length > 0) && (
        <div className="mb-1.5 flex flex-wrap items-center gap-1 pr-14">
          {stat && <StatFlag small />}
          {task.clinical && <span className="rounded-[5px] bg-brand-50 px-1.5 py-px text-[10.5px] font-semibold text-brand-700">Clinical</span>}
          {task.slaBreached && <span className="rounded-[5px] bg-danger-50 px-1.5 py-px text-[10.5px] font-semibold text-danger-700">SLA</span>}
          {labels.slice(0, 3).map((l) => <OptionPill key={l.id} option={l} />)}
        </div>
      )}
      {editing ? (
        <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} role="presentation">
          <textarea
            autoFocus
            rows={2}
            value={draft}
            maxLength={300}
            disabled={saving}
            aria-label="Task name"
            onFocus={(e) => e.target.select()}
            onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); finishRename(true) }
              if (e.key === 'Escape') { e.preventDefault(); finishRename(false) }
            }}
            onBlur={() => finishRename(true)}
            className="w-full resize-none rounded-[5px] border border-brand-500 bg-white px-1.5 py-1 text-[13px] font-semibold leading-snug text-ink-950 outline-none"
          />
          <p className="m-0 mt-0.5 text-[11px] text-mist-500">Enter to save · Esc to cancel</p>
        </div>
      ) : (
        <p className={`m-0 pr-14 text-[13px] font-semibold leading-snug ${task.done ? 'text-mist-500 line-through' : 'text-ink-950'}`}>{task.title}</p>
      )}
      {!editing && (canWork && task.canEdit !== false || menuItems?.length > 0) && (
        <div
          className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-[5px] bg-white/95 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [&:has([aria-expanded=true])]:opacity-100"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          role="presentation"
        >
          {canWork && task.canEdit !== false && (
            <button
              type="button"
              aria-label={`Rename ${task.title}`}
              title="Rename"
              onClick={() => { setDraft(task.title); setEditing(true) }}
              className="flex h-7 w-7 items-center justify-center rounded-[5px] text-mist-500 hover:bg-mist-100 hover:text-ink-950"
            >
              <Icon name="edit" className="h-3.5 w-3.5" />
            </button>
          )}
          {menuItems?.length > 0 && <ActionMenu items={menuItems} label={`More actions for ${task.title}`} />}
        </div>
      )}
      {task.link && (
        <p className="m-0 mt-1 flex items-center gap-1 truncate text-[12px] text-mist-600">
          <Icon name="link" className="h-3 w-3 shrink-0" />{task.link.label}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-mist-600">
        {task.dueDate && (
          <span className={`inline-flex items-center gap-1 ${dueClass(task.done ? null : task.dueDate, task.overdue)}`}>
            <Icon name="calendar" className="h-3 w-3" />{fmtDate(task.dueDate).replace(/, \d{4}$/, '')}
          </span>
        )}
        {task.subtasksTotal > 0 && !subtasks?.length && (
          <span className="inline-flex items-center gap-1" title="Subtasks done"><Icon name="list" className="h-3 w-3" />{task.subtasksDone}/{task.subtasksTotal}</span>
        )}
        {task.checksTotal > 0 && (
          <span className="inline-flex items-center gap-1" title="Checklist"><Icon name="checkSquare" className="h-3 w-3" />{task.checksDone}/{task.checksTotal}</span>
        )}
        {task.comments > 0 && (
          <span className="inline-flex items-center gap-1" title="Comments"><Icon name="message" className="h-3 w-3" />{task.comments}</span>
        )}
        {task.attachments > 0 && (
          <span className="inline-flex items-center gap-1" title="Attachments"><Icon name="paperclip" className="h-3 w-3" />{task.attachments}</span>
        )}
        {['HIGH', 'URGENT'].includes(task.priority) && (
          <span className={`rounded-[5px] px-1.5 py-px text-[11px] font-semibold ${task.priority === 'URGENT' ? 'bg-danger-100 text-danger-700' : 'bg-sun-50 text-sun-700'}`}>
            {task.priority === 'URGENT' ? 'Urgent' : 'High'}
          </span>
        )}
        <span className="ml-auto"><AvatarStack people={task.assignees} /></span>
      </div>
      {subtasks?.length > 0 && (
        <CardSubtasks
          subtasks={subtasks}
          statuses={statuses}
          expanded={subsOpen}
          onToggle={onToggleSubs}
          onOpenSub={onOpenSub}
          onMoveSub={onMoveSub}
          canWork={canWork}
        />
      )}
    </div>
  )
}

/* ── Quick add at the bottom of a column ───────────────────────────── */
/** Type a name, and (optionally) pick a due date and a person with the small icons, then Enter. */
function QuickAdd({ onAdd, people = [] }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [who, setWho] = useState(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const dateRef = useRef(null)
  const boxRef = useRef(null)
  const textRef = useRef(null)

  // Clicking outside an empty box closes it
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (boxRef.current?.contains(e.target)) return
      setPicking(false)
      if (!title.trim()) { setOpen(false); setDue(''); setWho(null) }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, title])

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-1.5 rounded-[5px] px-2 py-1.5 text-left text-[12.5px] text-mist-600 hover:bg-mist-200 hover:text-ink-950">
        <Icon name="plus" className="h-3.5 w-3.5" />Add task
      </button>
    )
  }
  function reset(close) {
    setTitle(''); setDue(''); setWho(null); setPicking(false)
    if (close) setOpen(false)
  }
  async function submit(e) {
    e?.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    const ok = await onAdd(title.trim(), { dueDate: due || null, assigneeIds: who ? [who.userId] : [] })
    setBusy(false)
    if (ok) { reset(false); textRef.current?.focus() }
  }
  function openDate() {
    const el = dateRef.current
    if (!el) return
    try { el.showPicker() } catch { el.focus(); el.click() }
  }
  const dueLabel = due ? fmtDate(due).replace(/, \d{4}$/, '') : null
  const iconBtn = 'inline-flex h-7 items-center gap-1 rounded-[5px] px-1.5 text-[12px] text-mist-600 hover:bg-mist-100 hover:text-ink-950'
  return (
    <form ref={boxRef} onSubmit={submit} className="relative rounded-[5px] border-2 border-brand-500 bg-white p-2">
      <textarea
        ref={textRef}
        autoFocus
        rows={2}
        value={title}
        maxLength={300}
        disabled={busy}
        aria-label="Task name"
        onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); submit() }
          if (e.key === 'Escape') { e.preventDefault(); reset(true) }
        }}
        placeholder="What needs to be done?"
        className="w-full resize-none border-0 bg-transparent p-0 text-[13px] text-ink-950 outline-none placeholder:text-mist-500"
        style={{ outline: 'none' }}
      />
      <div className="mt-1 flex items-center gap-1">
        <span className="relative">
          <button type="button" onClick={openDate} title="Due date" aria-label={dueLabel ? `Due ${dueLabel}. Change due date` : 'Set due date'} className={`${iconBtn} ${due ? 'bg-brand-50 font-semibold text-brand-700' : ''}`}>
            <Icon name="calendar" className="h-4 w-4" />{dueLabel}
          </button>
          <input
            ref={dateRef}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 opacity-0"
          />
        </span>
        {due && <button type="button" aria-label="Remove due date" onClick={() => setDue('')} className="rounded-[5px] p-0.5 text-mist-400 hover:text-danger-600"><Icon name="x" className="h-3 w-3" /></button>}
        <span className="relative">
          <button type="button" onClick={() => setPicking((v) => !v)} title="Assign" aria-haspopup="listbox" aria-expanded={picking} aria-label={who ? `Assigned to ${who.name}. Change` : 'Assign to someone'} className={`${iconBtn} ${who ? 'bg-brand-50 font-semibold text-brand-700' : ''}`}>
            {who ? <Avatar name={who.name} size="sm" /> : <Icon name="user" className="h-4 w-4" />}
            {who && <span className="max-w-[90px] truncate">{who.name.split(' ')[0]}</span>}
          </button>
          {picking && (
            <ul role="listbox" aria-label="Assign to" className="menu-surface absolute left-0 top-full z-30 mt-1 max-h-60 w-52 list-none overflow-y-auto p-1">
              <li>
                <button type="button" onClick={() => { setWho(null); setPicking(false) }} className="menu-item w-full text-left text-[13px] text-mist-600">Unassigned</button>
              </li>
              {people.length === 0 && <li className="px-2 py-1.5 text-[12.5px] text-mist-500">Nobody on this project yet</li>}
              {people.map((p) => (
                <li key={p.userId}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={who?.userId === p.userId}
                    onClick={() => { setWho(p); setPicking(false); textRef.current?.focus() }}
                    className="menu-item flex w-full items-center gap-2 text-left text-[13px] text-ink-950"
                  >
                    <Avatar name={p.name} size="sm" /><span className="truncate">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </span>
        <button
          type="submit"
          disabled={busy || !title.trim()}
          title="Add (Enter)"
          aria-label="Add task"
          className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-[5px] bg-brand-600 text-white hover:bg-brand-700 disabled:bg-mist-100 disabled:text-mist-400"
        >
          <Icon name="cornerDownLeft" className="h-3.5 w-3.5" />
        </button>
      </div>
    </form>
  )
}

function ProjectAudit({ projectId }) {
  const { data, loading, error } = useAsync(() => pm.audit({ projectId }), [projectId])
  return (
    <div>
      <Alert>{error}</Alert>
      <AuditTable rows={data} loading={loading} />
    </div>
  )
}

export default function ProjectPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const { meta, metaError, reloadMeta } = useMeta()
  const options = useOptions(meta)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toastNode, toast] = useToast()
  const [tab, setTab] = useState(readTab)
  const [q, setQ] = useState('')
  const [who, setWho] = useState('ALL')
  const [priority, setPriority] = useState('ALL')
  const [category, setCategory] = useState('ALL')
  const [label, setLabel] = useState('ALL')
  const [milestone, setMilestone] = useState('ALL')
  const [cardDelete, setCardDelete] = useState(null)
  const [hideDone, setHideDone] = useState(false)
  const [panel, setPanel] = useState(null) // { taskId } | { create }
  const [editing, setEditing] = useState(false)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [bulk, setBulk] = useState(null)
  const [drag, setDrag] = useState(null)
  const [over, setOver] = useState(null)
  const dragRef = useRef(null)
  const projectsList = useAsync(() => pm.projects(), [])

  const load = useCallback(async () => {
    try {
      const d = await pm.project(id)
      setData(d)
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load this project.')
    } finally {
      setLoading(false)
    }
  }, [id])
  useEffect(() => { setLoading(true); load() }, [load])

  // A link like /app/projects/…?task=… (from an alert) opens that task.
  const taskParam = params.get('task')
  useEffect(() => {
    if (taskParam) setPanel({ taskId: taskParam })
  }, [taskParam])
  const closePanel = () => {
    setPanel(null)
    if (taskParam) { params.delete('task'); setParams(params, { replace: true }) }
  }
  const changeTab = (v) => { setTab(v); writeTab(v) }

  const project = data?.project
  useDetailCrumb(project?.name || (loading ? null : 'Project'))
  const statuses = data?.statuses || []
  const tasks = useMemo(() => data?.tasks || [], [data])
  const top = useMemo(() => tasks.filter((t) => !t.parentId), [tasks])
  const subsByParent = useMemo(() => {
    const m = {}
    tasks.forEach((t) => { if (t.parentId) (m[t.parentId] ||= []).push(t) })
    Object.values(m).forEach((list) => list.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)))
    return m
  }, [tasks])
  // Which cards have their subtasks open (remembered on this device)
  const [openSubs, setOpenSubs] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('utessa:pm:openSubs') || '[]')) } catch { return new Set() }
  })
  function toggleSubs(taskId) {
    setOpenSubs((cur) => {
      const next = new Set(cur)
      if (next.has(taskId)) next.delete(taskId); else next.add(taskId)
      try { localStorage.setItem('utessa:pm:openSubs', JSON.stringify([...next].slice(-200))) } catch { /* optional */ }
      return next
    })
  }
  const canManage = !!meta?.canManage
  const role = project?.myRole
  const archived = project?.status === 'ARCHIVED'
  const canWork = atLeast(role, 'MEMBER') && !archived
  const isLead = atLeast(role, 'LEAD')

  const visible = useMemo(() => top.filter((t) => {
    const ids = t.assignees.map((a) => a.id)
    if (who === 'ME' && !ids.includes(user?.userId)) return false
    if (who === 'NONE' && ids.length) return false
    if (!['ALL', 'ME', 'NONE'].includes(who) && !ids.includes(who)) return false
    if (priority !== 'ALL' && t.priority !== priority) return false
    if (category !== 'ALL' && t.categoryId !== category) return false
    if (label !== 'ALL' && !(t.labelIds || []).includes(label)) return false
    if (milestone === 'NONE' && t.milestoneId) return false
    if (!['ALL', 'NONE'].includes(milestone) && t.milestoneId !== milestone) return false
    if (hideDone && tab === 'list' && t.done) return false
    if (q && !`${t.title} ${t.notes || ''} ${t.assignees.map((a) => a.name).join(' ')} ${t.link?.label || ''}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  }), [top, who, priority, category, label, milestone, hideDone, tab, q, user?.userId])

  const byStatus = useMemo(() => {
    const m = Object.fromEntries(statuses.map((s) => [s.id, []]))
    visible.forEach((t) => { (m[t.statusId] ||= []).push(t) })
    Object.values(m).forEach((list) => list.sort((a, b) => a.position - b.position))
    return m
  }, [visible, statuses])

  /* Saved / deleted in the panel: update the board, then reload for counts. */
  function onTaskChanged(task, deletedId) {
    setData((d) => {
      if (!d) return d
      if (!task) return { ...d, tasks: d.tasks.filter((t) => t.id !== deletedId) }
      const exists = d.tasks.some((t) => t.id === task.id)
      return { ...d, tasks: exists ? d.tasks.map((t) => (t.id === task.id ? task : t)) : [...d.tasks, task] }
    })
    load()
  }

  /* Card pencil: rename in place (the task's other fields are sent unchanged) */
  async function renameTask(task, title) {
    try {
      const d = await pm.updateTask(task.id, { ...bodyOf(formOf(task), task.parentId), title })
      onTaskChanged(d?.task || { ...task, title })
      toast('Task renamed')
      return true
    } catch (e) {
      toast(e.message || 'Could not rename the task.', 'error')
      return false
    }
  }

  async function copyTaskLink(task) {
    const url = `${window.location.origin}/app/projects/${id}?task=${task.id}`
    try {
      await navigator.clipboard.writeText(url)
      toast('Link copied')
      return
    } catch { /* older or locked-down browsers: try the backup way below */ }
    const box = document.createElement('textarea')
    box.value = url
    box.setAttribute('readonly', '')
    box.style.position = 'fixed'
    box.style.opacity = '0'
    document.body.appendChild(box)
    box.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    box.remove()
    if (ok) toast('Link copied')
    else toast('Could not copy. The link is: ' + url, 'error')
  }

  async function duplicateTask(task) {
    try {
      const d = await pm.createTask(id, { ...bodyOf(formOf(task), null), title: `Copy of ${task.title}`.slice(0, 300) })
      onTaskChanged(d.task)
      toast('Task copied')
    } catch (e) {
      toast(e.message || 'Could not copy the task.', 'error')
    }
  }

  /* Status picked on a subtask card in the board */
  async function moveSub(sub, statusId) {
    if (sub.statusId === statusId) return
    const status = statuses.find((x) => x.id === statusId)
    setData((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === sub.id ? { ...t, statusId, statusName: status?.name, statusTone: status?.tone, done: !!status?.done, overdue: status?.done ? false : t.overdue } : t)),
    }))
    try {
      await pm.moveTask(sub.id, statusId, null)
    } catch (e) {
      toast(e.message || 'Could not change the subtask status.', 'error')
    }
    load()
  }

  async function quickAdd(statusId, title, extra = {}) {
    try {
      const d = await pm.createTask(id, { title, statusId, ...extra })
      onTaskChanged(d.task)
      return true
    } catch (e) {
      toast(e.message || 'Could not add the task.', 'error')
      return false
    }
  }

  /* Drag and drop on the board. The drop place is turned into a place among ALL top-level tasks of that
     status, so filters never put a task in the wrong spot. */
  async function drop(statusId) {
    const taskId = dragRef.current
    const target = over
    setDrag(null)
    setOver(null)
    dragRef.current = null
    if (!taskId || !target || target.statusId !== statusId) return
    const moving = top.find((t) => t.id === taskId)
    if (!moving) return
    // The card being moved stays in its column (faded) while dragging, so skip it here
    const column = byStatus[statusId] || []
    let before = column[target.index]
    if (before?.id === taskId) before = column[target.index + 1]
    const all = top.filter((t) => t.statusId === statusId && t.id !== taskId).sort((a, b) => a.position - b.position)
    const index = before ? all.findIndex((t) => t.id === before.id) : all.length
    if (moving.statusId === statusId) {
      const current = top.filter((t) => t.statusId === statusId).sort((a, b) => a.position - b.position).findIndex((t) => t.id === taskId)
      if (current === index) return
    }
    const status = statuses.find((s) => s.id === statusId)
    const reordered = [...all]
    reordered.splice(index, 0, { ...moving, statusId })
    const positions = Object.fromEntries(reordered.map((t, i) => [t.id, i]))
    setData((d) => ({
      ...d,
      tasks: d.tasks.map((t) => {
        if (t.id === taskId) return { ...t, statusId, statusName: status?.name, statusTone: status?.tone, done: !!status?.done, overdue: status?.done ? false : t.overdue, position: positions[t.id] }
        return positions[t.id] != null ? { ...t, position: positions[t.id] } : t
      }),
    }))
    try {
      await pm.moveTask(taskId, statusId, index)
      load()
    } catch (e) {
      toast(e.message || 'Could not move the task.', 'error')
      load()
    }
  }

  const people = meta?.people || []
  const assigneeOptions = [
    { value: 'ME', label: 'Me' },
    { value: 'NONE', label: 'Unassigned' },
    ...people.filter((p) => p.userId !== user?.userId).map((p) => ({ value: p.userId, label: p.name })),
  ]
  const milestones = data?.milestones || []

  const listColumns = [
    {
      key: 'title', label: 'Task', sortValue: (r) => r.title.toLowerCase(),
      render: (r) => (
        <div className="min-w-[220px] max-w-[380px]">
          <p className={`m-0 flex items-center gap-1.5 truncate font-semibold ${r.done ? 'text-mist-500 line-through' : 'text-ink-950'}`}>
            {r.priority === 'STAT' && !r.done && <StatFlag small />}{r.title}
          </p>
          {(r.link || r.subtasksTotal > 0) && (
            <p className="m-0 truncate text-[12px] text-mist-600">
              {[r.link?.label, r.subtasksTotal ? `${r.subtasksDone} of ${r.subtasksTotal} subtasks` : null].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'statusName', label: 'Status', nowrap: true,
      sortValue: (r) => statuses.findIndex((s) => s.id === r.statusId),
      tone: (r) => r.statusTone || 'gray',
      render: (r) => r.statusName,
    },
    { key: 'assignees', label: 'Assigned to', nowrap: true, sortValue: (r) => r.assignees[0]?.name || '~', render: (r) => <AvatarStack people={r.assignees} withNames /> },
    { key: 'dueDate', label: 'Due', nowrap: true, render: (r) => <DueText task={r} /> },
    { key: 'priority', label: 'Priority', nowrap: true, sortValue: (r) => PRIORITY_ORDER.indexOf(r.priority), render: (r) => <PriorityText value={r.priority} /> },
    {
      key: 'category', label: 'Category', nowrap: true, sortValue: (r) => options.byId[r.categoryId]?.name || '~',
      render: (r) => (options.byId[r.categoryId] ? <OptionPill option={options.byId[r.categoryId]} /> : <span className="text-mist-500">—</span>),
    },
    { key: 'milestoneName', label: 'Milestone', nowrap: true, render: (r) => r.milestoneName || <span className="text-mist-500">—</span> },
    {
      key: 'labels', label: 'Labels', sortValue: (r) => (r.labelIds || []).length,
      render: (r) => <span className="flex flex-wrap gap-1">{(r.labelIds || []).map((x) => options.byId[x]).filter(Boolean).map((l) => <OptionPill key={l.id} option={l} />)}</span>,
    },
  ]

  async function runBulk(sel, body, verb) {
    const res = await pm.bulkTasks({ taskIds: sel.map((t) => t.id), ...body })
    const msg = res.changed === 1 ? `1 task ${verb}` : `${res.changed} tasks ${verb}`
    toast(res.problems?.length ? `${msg}. ${res.problems[0]}` : msg, res.problems?.length ? 'error' : 'ok')
    load()
  }

  const BULK = {
    STATUS: { title: 'Change status', verb: 'updated', field: { type: 'select', label: 'Status', options: statuses.map((s) => ({ value: s.id, label: s.name })) }, body: (v) => ({ statusId: v }) },
    ADD_ASSIGNEE: { title: 'Add a person', verb: 'updated', field: { type: 'select', label: 'Person', options: (data?.members || []).map((p) => ({ value: p.userId, label: p.name })), help: 'Only people already on this project.' }, body: (v) => ({ userId: v }) },
    SET_ASSIGNEE: { title: 'Reassign', verb: 'reassigned', field: { type: 'select', label: 'Give to', allowEmpty: true, emptyLabel: 'Nobody (unassign)', options: (data?.members || []).map((p) => ({ value: p.userId, label: p.name })), help: 'Replaces everyone now on the task. Only project people.' }, body: (v) => ({ userId: v }) },
    PRIORITY: { title: 'Set priority', verb: 'updated', field: { type: 'select', label: 'Priority', options: PRIORITIES, help: 'STAT alerts the project leads and the people on the task.' }, body: (v) => ({ priority: v }) },
    DUE_DATE: { title: 'Set due date', verb: 'updated', field: { type: 'date', label: 'Due date', allowEmpty: true, help: 'Leave empty to remove the due date.' }, body: (v) => ({ dueDate: v }) },
    START_DATE: { title: 'Set start date', verb: 'updated', field: { type: 'date', label: 'Start date', allowEmpty: true, help: 'Leave empty to remove the start date.' }, body: (v) => ({ startDate: v }) },
    ADD_LABEL: { title: 'Add a label', verb: 'labelled', field: { type: 'select', label: 'Label', options: options.LABEL.map((l) => ({ value: l.id, label: l.name })) }, body: (v) => ({ labelId: v }) },
    REMOVE_LABEL: { title: 'Remove a label', verb: 'updated', field: { type: 'select', label: 'Label', options: options.LABEL.map((l) => ({ value: l.id, label: l.name })) }, body: (v) => ({ labelId: v }) },
    MOVE: {
      title: 'Move to another project', verb: 'moved',
      field: { type: 'select', label: 'Project', options: (projectsList.data || []).filter((p) => p.id !== id && p.status !== 'ARCHIVED' && atLeast(p.myRole, 'MEMBER')).map((p) => ({ value: p.id, label: p.name })), help: 'Subtasks move with their task. Milestones are cleared.' },
      body: (v) => ({ projectId: v }),
    },
  }

  const listActions = (sel) => {
    const out = []
    if (sel.length === 1) out.push({ label: 'Open', onClick: () => setPanel({ taskId: sel[0].id }) })
    if (!canWork) return out
    const doneStatus = statuses.find((s) => s.done)
    const open = sel.filter((t) => !t.done)
    if (doneStatus && open.length) {
      out.push({ label: `Move to ${doneStatus.name}`, tone: 'primary', onClick: () => runBulk(open, { action: 'STATUS', statusId: doneStatus.id }, 'updated') })
    }
    const more = ['STATUS', 'ADD_ASSIGNEE', 'SET_ASSIGNEE', 'PRIORITY', 'DUE_DATE', 'START_DATE', 'ADD_LABEL', 'REMOVE_LABEL', 'MOVE']
      .filter((a) => !(a.endsWith('LABEL') && !options.LABEL.length))
    more.forEach((a) => out.push({ label: BULK[a].title, onClick: () => setBulk({ action: a, sel }) }))
    out.push({
      label: 'Delete', tone: 'danger',
      confirm: { title: sel.length === 1 ? 'Delete task?' : `Delete ${sel.length} tasks?`, message: 'They go to the trash for 30 days, with their subtasks. Tasks you can\'t delete are skipped.' },
      onClick: () => runBulk(sel, { action: 'DELETE' }, 'moved to the trash'),
    })
    return out
  }

  /* The "…" menu on a board card */
  const cardMenu = (t) => {
    const editable = canWork && t.canEdit !== false
    const doneStatus = statuses.find((x) => x.done)
    const one = (action) => ({ label: BULK[action].title, onClick: () => setBulk({ action, sel: [t] }), hidden: !editable })
    return [
      { label: 'Open', onClick: () => setPanel({ taskId: t.id }) },
      { label: 'Copy link', onClick: () => copyTaskLink(t) },
      { label: 'Make a copy', onClick: () => duplicateTask(t), hidden: !canWork },
      { label: `Move to ${doneStatus?.name || 'Done'}`, onClick: () => runBulk([t], { action: 'STATUS', statusId: doneStatus.id }, 'updated'), hidden: !editable || !doneStatus || t.done },
      { label: 'Assign to me', onClick: () => runBulk([t], { action: 'ADD_ASSIGNEE', userId: user?.userId }, 'updated'), hidden: !editable || t.assignees.some((a) => a.id === user?.userId) || !(data?.members || []).some((m) => m.userId === user?.userId) },
      one('SET_ASSIGNEE'),
      one('PRIORITY'),
      one('DUE_DATE'),
      { ...one('MOVE'), hidden: !editable || !(projectsList.data || []).some((p) => p.id !== id && p.status !== 'ARCHIVED' && atLeast(p.myRole, 'MEMBER')) },
      { label: 'Delete', danger: true, onClick: () => setCardDelete(t), hidden: !editable },
    ]
  }

  if (loading && !data) return <Loading label="Opening project…" />
  if (!project) {
    return (
      <div>
        <Alert>{error || 'This project was not found.'}</Alert>
      </div>
    )
  }

  async function setArchived(on) {
    try {
      setData(on ? await pm.archiveProject(id) : await pm.unarchiveProject(id))
      toast(on ? 'Project archived' : 'Project brought back')
    } catch (e) {
      toast(e.message || 'Could not change the project.', 'error')
    }
  }

  const menu = [
    { label: 'Edit project', onClick: () => setEditing(true), hidden: !isLead },
    { label: archived ? 'Bring back from archive' : 'Archive project', onClick: () => setArchived(!archived), hidden: !isLead },
    { label: 'Save as template', onClick: () => setSavingTemplate(true), hidden: !canManage },
    { label: 'Delete project', onClick: () => setConfirmDelete(true), danger: true, hidden: !isLead },
  ]

  const tabs = [
    { value: 'overview', label: 'Overview' },
    { value: 'board', label: 'Board' },
    { value: 'list', label: 'List', count: top.length },
    { value: 'timeline', label: 'Timeline' },
    { value: 'milestones', label: 'Milestones', count: milestones.length },
    { value: 'recurring', label: 'Recurring' },
    { value: 'people', label: 'People', count: data.members.length },
    { value: 'meetings', label: 'Meetings' },
    ...(isLead ? [{ value: 'statuses', label: 'Statuses' }, { value: 'audit', label: 'Audit trail' }] : []),
  ]
  const shownTab = tabs.some((t) => t.value === tab) ? tab : 'board'
  const filterBar = (
    <Toolbar right={shownTab === 'list' && (
      <label className="flex items-center gap-2 text-[12.5px] text-mist-700">
        <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />Hide finished
      </label>
    )}>
      <SearchInput value={q} onChange={setQ} placeholder="Search tasks" />
      <FilterSelect label="Assigned to" value={who} onChange={setWho} allLabel="Anyone" options={assigneeOptions} />
      <FilterSelect label="Priority" value={priority} onChange={setPriority} allLabel="Any" options={PRIORITIES} />
      {options.CATEGORY.length > 0 && <FilterSelect label="Category" value={category} onChange={setCategory} allLabel="Any" options={options.CATEGORY.map((o) => ({ value: o.id, label: o.name }))} />}
      {options.LABEL.length > 0 && <FilterSelect label="Label" value={label} onChange={setLabel} allLabel="Any" options={options.LABEL.map((o) => ({ value: o.id, label: o.name }))} />}
      {milestones.length > 0 && <FilterSelect label="Milestone" value={milestone} onChange={setMilestone} allLabel="Any" options={[{ value: 'NONE', label: 'No milestone' }, ...milestones.map((m) => ({ value: m.id, label: m.name }))]} />}
    </Toolbar>
  )

  return (
    <div>
      <PageHeader
        title={(
          <span className="inline-flex items-center gap-2">
            <ProjectDot color={project.color} className="h-3 w-3" />{project.name}
            {project.visibility === 'PRIVATE' && <span title="Private: members only"><Icon name="lock" className="h-4 w-4 text-mist-500" /></span>}
          </span>
        )}
        subtitle={project.description}
        actions={(
          <>
            {canWork && <Button onClick={() => setPanel({ create: { projectId: id } })}>Add task</Button>}
            <ActionMenu items={menu} label="Project actions" />
          </>
        )}
      />
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-mist-700">
        <ProjectStatusPill value={project.status} />
        <span>{project.startDate || project.endDate ? `${fmtDate(project.startDate)} – ${fmtDate(project.endDate)}` : 'No dates set'}</span>
        <span>{project.totalTasks ? `${Math.round((project.doneTasks / project.totalTasks) * 100)}% done` : 'No tasks yet'}</span>
        {project.overdueTasks > 0 && <span className="font-semibold text-danger-600">{project.overdueTasks} overdue</span>}
        {project.statTasks > 0 && <span className="font-bold text-danger-600">{project.statTasks} STAT</span>}
        <span>Your role: {roleLabel(role)}</span>
      </div>
      {archived && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-mist-200 bg-mist-50 px-4 py-2.5 text-[13px] text-mist-700">
          <span>This project is archived. It is read-only and its tasks are left out of My tasks and the calendar.</span>
          {isLead && <Button size="sm" variant="secondary" onClick={() => setArchived(false)}>Bring it back</Button>}
        </div>
      )}
      <Alert>{error || metaError}</Alert>
      <Tabs tabs={tabs} value={shownTab} onChange={changeTab} />

      {shownTab === 'overview' && <OverviewTab data={data} options={options} onOpenTask={(taskId) => setPanel({ taskId })} onTab={changeTab} />}

      {shownTab === 'board' && (
        <>
          {filterBar}
          <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col items-start gap-3 overflow-x-auto pb-2">
            {statuses.map((s) => {
              const list = byStatus[s.id] || []
              const isOver = over?.statusId === s.id && drag
              return (
                <section
                  key={s.id}
                  aria-label={s.name}
                  onDragOver={(e) => {
                    if (!canWork) return
                    e.preventDefault()
                    if (e.target === e.currentTarget) setOver({ statusId: s.id, index: list.length })
                  }}
                  onDrop={(e) => { e.preventDefault(); drop(s.id) }}
                  className={`min-h-[220px] rounded-[5px] bg-mist-200 p-2 ${isOver ? 'outline-2 outline-dashed -outline-offset-2 outline-brand-500' : ''}`}
                >
                  <header className="flex items-center gap-2 px-1 pb-2 pt-0.5 text-[13px]" onDragOver={(e) => { if (canWork) { e.preventDefault(); setOver({ statusId: s.id, index: 0 }) } }}>
                    <span className={`h-2 w-2 rounded-full ${DOT[s.tone] || DOT.gray}`} />
                    <b className="font-semibold text-ink-950">{s.name}</b>
                    <span className="text-[12px] text-mist-500">{list.length}</span>
                  </header>
                  <div className="flex flex-col gap-2">
                    {list.map((t, i) => (
                      <div key={t.id}>
                        {isOver && over.index === i && <div className="mb-2 h-0.5 rounded-full bg-brand-500" />}
                        <TaskCard
                          task={t}
                          options={options}
                          draggable={canWork}
                          dragging={drag === t.id}
                          onOpen={() => setPanel({ taskId: t.id })}
                          subtasks={subsByParent[t.id]}
                          statuses={statuses}
                          subsOpen={openSubs.has(t.id)}
                          onToggleSubs={() => toggleSubs(t.id)}
                          onOpenSub={(subId) => setPanel({ taskId: subId })}
                          onMoveSub={moveSub}
                          canWork={canWork}
                          menuItems={cardMenu(t)}
                          onRename={renameTask}
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', t.id)
                            e.dataTransfer.effectAllowed = 'move'
                            dragRef.current = t.id
                            // Let the browser take its drag picture before the card fades
                            setTimeout(() => setDrag(t.id), 0)
                          }}
                          onDragEnd={() => { setDrag(null); setOver(null); dragRef.current = null }}
                          onDragOver={(e) => {
                            if (!canWork) return
                            e.preventDefault()
                            e.stopPropagation()
                            const r = e.currentTarget.getBoundingClientRect()
                            setOver({ statusId: s.id, index: i + (e.clientY > r.top + r.height / 2 ? 1 : 0) })
                          }}
                        />
                      </div>
                    ))}
                    {isOver && over.index >= list.length && <div className="h-0.5 rounded-full bg-brand-500" />}
                    {canWork && <QuickAdd people={data?.members || []} onAdd={(title, extra) => quickAdd(s.id, title, extra)} />}
                  </div>
                </section>
              )
            })}
          </div>
        </>
      )}

      {shownTab === 'list' && (
        <>
          {filterBar}
          <DataTable
            columns={listColumns}
            rows={visible}
            empty={top.length ? 'No tasks match these filters.' : 'No tasks yet. Use "Add task" to add the first one.'}
            onRowClick={(r) => setPanel({ taskId: r.id })}
            actions={listActions}
            pageSize={50}
          />
        </>
      )}

      {shownTab === 'timeline' && (
        <TimelineTab
          projectId={id}
          canEdit={atLeast(role, 'EDITOR') && !archived}
          onOpenTask={(taskId) => setPanel({ taskId })}
          toast={toast}
        />
      )}

      {shownTab === 'milestones' && (
        <MilestonesTab
          projectId={id}
          milestones={milestones}
          canEdit={atLeast(role, 'EDITOR') && !archived}
          onChanged={(list) => { setData((d) => ({ ...d, milestones: list })); load() }}
          toast={toast}
        />
      )}

      {shownTab === 'recurring' && (
        <RecurringTab
          projectId={id}
          canEdit={atLeast(role, 'EDITOR') && !archived}
          members={data?.members || []}
          toast={toast}
        />
      )}

      {shownTab === 'people' && (
        <PeopleTab
          project={project}
          members={data.members}
          people={people}
          canManage={isLead}
          onChanged={(list) => setData((d) => ({ ...d, members: list }))}
          toast={toast}
        />
      )}

      {shownTab === 'meetings' && <ProjectMeetings project={project} members={data.members} toast={toast} />}

      {shownTab === 'statuses' && isLead && <ProjectStatusesTab projectId={id} toast={toast} />}

      {shownTab === 'audit' && <ProjectAudit projectId={id} />}

      <TaskPanel
        open={!!panel}
        taskId={panel?.taskId}
        create={panel?.create}
        meta={meta}
        members={data?.members || []}
        milestones={milestones}
        onClose={closePanel}
        onChanged={onTaskChanged}
        onCreated={(taskId) => setPanel({ taskId })}
        onMetaChanged={reloadMeta}
        toast={toast}
      />
      <ProjectFormModal
        open={editing}
        project={project}
        meta={meta}
        onClose={() => setEditing(false)}
        onSaved={(d) => { setEditing(false); setData(d); toast('Project saved') }}
      />
      <BulkChangeModal
        open={!!bulk}
        title={bulk ? `${BULK[bulk.action].title}${bulk.sel.length > 1 ? ` (${bulk.sel.length} tasks)` : ''}` : ''}
        field={bulk ? BULK[bulk.action].field : null}
        onClose={() => setBulk(null)}
        onConfirm={async (v) => {
          const b = BULK[bulk.action]
          await runBulk(bulk.sel, { action: bulk.action, ...b.body(v) }, b.verb)
          setBulk(null)
        }}
      />
      <PromptModal
        open={savingTemplate}
        title="Save as template"
        label="Template name"
        required
        confirmLabel="Save template"
        onClose={() => setSavingTemplate(false)}
        onConfirm={async (name) => {
          try {
            await pm.saveTemplate(id, { name: name || project.name })
            setSavingTemplate(false)
            toast('Template saved. Pick it under "Start from" when you add a project.')
          } catch (e) {
            toast(e.message || 'Could not save the template.', 'error')
          }
        }}
      />
      <ConfirmModal
        open={!!cardDelete}
        title="Delete this task?"
        message={`“${cardDelete?.title || ''}” goes to the trash for 30 days${cardDelete?.subtasksTotal ? ', with its subtasks' : ''}. A lead or editor can bring it back from there.`}
        confirmLabel="Delete"
        onClose={() => setCardDelete(null)}
        onConfirm={async () => {
          const t = cardDelete
          setCardDelete(null)
          try {
            await pm.deleteTask(t.id)
            onTaskChanged(null, t.id)
            toast('Task moved to the trash')
          } catch (e) {
            toast(e.message || 'Could not delete the task.', 'error')
          }
        }}
      />
      <ConfirmModal
        open={confirmDelete}
        title="Delete this project?"
        message={`It goes to the trash with its ${project.totalTasks} tasks for 30 days. A project lead can bring it back from there.`}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          try {
            await pm.deleteProject(id)
            navigate('/app/projects', { replace: true })
          } catch (e) {
            setConfirmDelete(false)
            toast(e.message || 'Could not delete the project.', 'error')
          }
        }}
      />
      {toastNode}
    </div>
  )
}
