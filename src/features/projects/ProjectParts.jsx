import { useEffect, useMemo, useState } from 'react'
import Select from '../../shared/ui/Select'
import {
  Alert, Button, Card, DataTable, INPUT, Modal, Pill, fmtDate, fmtDateTime, fmtRelative,
} from '../crm/ui'
import { PROJECT_ROLES, pm, roleLabel } from './projectsApi'
import {
  DueText, Label, OptionPill, Person, PriorityText, Progress, ProjectStatusPill, StatFlag, fmtMoneyCents, todayIso,
} from './pmShared'

/* ── Overview ──────────────────────────────────────────────────────── */

function Stat({ label, value, tone, hint }) {
  return (
    <div className="rounded-[5px] border border-mist-200 bg-white px-4 py-3">
      <p className="m-0 text-[12.5px] font-medium text-mist-600">{label}</p>
      <p className={`m-0 mt-1 text-[22px] font-semibold leading-tight ${tone || 'text-ink-950'}`}>{value}</p>
      {hint && <p className="m-0 mt-0.5 text-[12px] text-mist-500">{hint}</p>}
    </div>
  )
}

const BAR = {
  gray: 'bg-mist-400', blue: 'bg-info-600', amber: 'bg-sun-500', green: 'bg-brand-700', teal: 'bg-brand-500', ink: 'bg-iris-600', red: 'bg-danger-500',
}

function Detail({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-mist-100 py-2 text-[13px] last:border-b-0">
      <span className="text-mist-600">{label}</span>
      <span className="text-right text-ink-950">{children}</span>
    </div>
  )
}

/** The project at a glance: progress, tasks by status, overdue and STAT work, milestones, details and activity. */
export function OverviewTab({ data, options, onOpenTask, onTab }) {
  const { project, statuses, tasks, milestones, activity } = data
  const top = tasks.filter((t) => !t.parentId)
  const open = top.filter((t) => !t.done)
  const overdue = tasks.filter((t) => t.overdue).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const stat = tasks.filter((t) => !t.done && t.priority === 'STAT')
  const pct = project.totalTasks ? Math.round((project.doneTasks / project.totalTasks) * 100) : 0
  const today = todayIso()
  const week = new Date()
  week.setDate(week.getDate() + 7)
  const dueSoon = open.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= week.toISOString().slice(0, 10)).length
  const byStatus = statuses.map((s) => ({ ...s, n: top.filter((t) => t.statusId === s.id).length }))
  const maxN = Math.max(1, ...byStatus.map((s) => s.n))
  const upcoming = milestones.filter((m) => !m.done).slice(0, 5)
  const taskTitle = (id) => tasks.find((t) => t.id === id)?.title

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Progress" value={`${pct}%`} hint={`${project.doneTasks} of ${project.totalTasks} tasks done`} />
        <Stat label="Open tasks" value={open.length} hint={dueSoon ? `${dueSoon} due in the next 7 days` : 'None due in the next 7 days'} />
        <Stat label="Overdue" value={overdue.length} tone={overdue.length ? 'text-danger-600' : undefined} hint="Past their due date" />
        <Stat label="STAT" value={stat.length} tone={stat.length ? 'text-danger-600' : undefined} hint="Need attention now" />
      </div>

      {stat.length > 0 && (
        <div className="rounded-[5px] border border-danger-200 bg-danger-50 px-4 py-3">
          <p className="m-0 mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-danger-700"><StatFlag small />Open STAT tasks</p>
          <ul className="m-0 list-none space-y-1 p-0">
            {stat.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onOpenTask(t.id)} className="text-left text-[13.5px] font-semibold text-danger-700 hover:underline">{t.title}</button>
                <span className="ml-2 text-[12.5px] text-danger-600">{t.assignees.map((a) => a.name).join(', ') || 'Unassigned'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Tasks by status" className="lg:col-span-2">
          {top.length === 0 ? <p className="m-0 text-[13px] text-mist-600">No tasks yet.</p> : (
            <ul className="m-0 list-none space-y-2 p-0">
              {byStatus.map((s) => (
                <li key={s.id} className="grid grid-cols-[120px_1fr_36px] items-center gap-3 text-[13px]">
                  <span className="truncate text-ink-950">{s.name}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-mist-100">
                    <span className={`block h-full rounded-full ${BAR[s.tone] || BAR.gray}`} style={{ width: `${(s.n / maxN) * 100}%` }} />
                  </span>
                  <span className="text-right font-semibold text-ink-950">{s.n}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Details">
          <Detail label="Status"><ProjectStatusPill value={project.status} /></Detail>
          <Detail label="Lead"><Person name={project.ownerName} empty="No owner" /></Detail>
          <Detail label="Dates">{project.startDate || project.endDate ? `${fmtDate(project.startDate)} – ${fmtDate(project.endDate)}` : 'Not set'}</Detail>
          <Detail label="Priority"><PriorityText value={project.priority} /></Detail>
          {project.categoryId && <Detail label="Category"><OptionPill option={options.byId[project.categoryId]} /></Detail>}
          {project.departmentId && <Detail label="Department">{options.byId[project.departmentId]?.name || '—'}</Detail>}
          {project.locationId && <Detail label="Location">{options.byId[project.locationId]?.name || '—'}</Detail>}
          <Detail label="Budget (planned)">{fmtMoneyCents(project.budgetCents)}</Detail>
          <Detail label="Who can see it">{project.visibility === 'PRIVATE' ? 'Private: members only' : 'Whole team'}</Detail>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Upcoming milestones" actions={<Button size="sm" variant="secondary" onClick={() => onTab('milestones')}>All milestones</Button>}>
          {upcoming.length === 0 ? <p className="m-0 text-[13px] text-mist-600">{milestones.length ? 'Every milestone is done.' : 'No milestones yet.'}</p> : (
            <ul className="m-0 list-none space-y-3 p-0">
              {upcoming.map((m) => (
                <li key={m.id}>
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <b className="truncate font-semibold text-ink-950">{m.name}</b>
                    <span className={m.missed ? 'font-semibold text-danger-600' : 'text-mist-600'}>{m.missed ? `Missed · ${fmtDate(m.dueDate)}` : fmtDate(m.dueDate)}</span>
                  </div>
                  <Progress done={m.doneTasks} total={m.totalTasks} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Overdue tasks">
          {overdue.length === 0 ? <p className="m-0 text-[13px] text-mist-600">Nothing is overdue.</p> : (
            <ul className="m-0 list-none space-y-1.5 p-0">
              {overdue.slice(0, 8).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <button type="button" onClick={() => onOpenTask(t.parentId || t.id)} className="truncate text-left font-semibold text-ink-950 hover:text-brand-700">{t.title}</button>
                  <DueText task={t} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {activity?.length > 0 && (
        <Card title="Recent activity">
          <ul className="m-0 list-none space-y-2 p-0">
            {activity.slice(0, 10).map((a) => (
              <li key={a.id} className="text-[13px] text-mist-700">
                <b className="font-semibold text-ink-950">{a.userName || 'Utessa'}</b> {a.text}
                {a.taskId && taskTitle(a.taskId) && (
                  <> on <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => onOpenTask(a.taskId)}>{taskTitle(a.taskId)}</button></>
                )}
                <span className="ml-1.5 text-mist-500">{fmtRelative(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

/* ── Milestones ────────────────────────────────────────────────────── */

function MilestoneModal({ open, milestone, onClose, onSave }) {
  const [form, setForm] = useState({ name: '', dueDate: '', description: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) {
      setError('')
      setForm({ name: milestone?.name || '', dueDate: milestone?.dueDate || '', description: milestone?.description || '' })
    }
  }, [open, milestone])
  async function save() {
    if (!form.name.trim()) { setError('Give the milestone a name.'); return }
    setBusy(true)
    setError('')
    try {
      await onSave({ name: form.name, dueDate: form.dueDate || null, description: form.description || null })
    } catch (e) {
      setError(e.message || 'Could not save the milestone.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={milestone ? 'Edit milestone' : 'Add milestone'}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <Alert>{error}</Alert>
      <div className="space-y-3">
        <label className="block">
          <Label>Name</Label>
          <input className={INPUT} autoFocus value={form.name} maxLength={200} placeholder="e.g. Lease signed" onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </label>
        <label className="block">
          <Label>Due date</Label>
          <input type="date" className={INPUT} value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} />
        </label>
        <label className="block">
          <Label>Description</Label>
          <textarea className={INPUT} rows={2} value={form.description} placeholder="Optional" onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        </label>
      </div>
    </Modal>
  )
}

/** Key dates in the project. Tasks are put in a milestone from the task panel. */
export function MilestonesTab({ projectId, milestones, canEdit, onChanged, toast }) {
  const [modal, setModal] = useState(null)

  async function act(fn, msg) {
    try {
      const list = await fn()
      onChanged(list)
      if (msg) toast(msg)
    } catch (e) {
      toast(e.message || 'Could not update the milestone.', 'error')
    }
  }

  const columns = [
    {
      key: 'name', label: 'Milestone', sortValue: (r) => r.name.toLowerCase(),
      render: (r) => (
        <div className="min-w-[200px] max-w-[360px]">
          <p className={`m-0 truncate font-semibold ${r.done ? 'text-mist-500 line-through' : 'text-ink-950'}`}>{r.name}</p>
          {r.description && <p className="m-0 truncate text-[12px] text-mist-600">{r.description}</p>}
        </div>
      ),
    },
    {
      key: 'state', label: 'Status', nowrap: true,
      sortValue: (r) => (r.done ? 2 : r.missed ? 0 : 1),
      tone: (r) => (r.done ? 'green' : r.missed ? 'red' : 'blue'),
      render: (r) => (r.done ? 'Done' : r.missed ? 'Missed' : 'Upcoming'),
    },
    { key: 'dueDate', label: 'Due', nowrap: true, render: (r) => <span className={r.missed ? 'font-semibold text-danger-600' : ''}>{fmtDate(r.dueDate)}</span> },
    { key: 'progress', label: 'Tasks done', sortValue: (r) => (r.totalTasks ? r.doneTasks / r.totalTasks : -1), render: (r) => <Progress done={r.doneTasks} total={r.totalTasks} /> },
  ]

  const actions = (sel) => {
    if (!canEdit) return []
    const out = []
    if (sel.length === 1) {
      const m = sel[0]
      out.push({ label: 'Edit', onClick: () => setModal({ milestone: m }) })
      out.push(m.done
        ? { label: 'Reopen', onClick: () => act(() => pm.updateMilestone(m.id, { done: false }), 'Milestone reopened') }
        : { label: 'Mark done', tone: 'primary', onClick: () => act(() => pm.updateMilestone(m.id, { done: true }), 'Milestone done') })
      out.push({
        label: 'Delete', tone: 'danger',
        confirm: { title: 'Delete milestone?', message: 'Its tasks stay in the project; they just leave the milestone.' },
        onClick: () => act(() => pm.deleteMilestone(m.id), 'Milestone deleted'),
      })
    }
    return out
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="m-0 text-[13px] text-mist-600">Milestones are key dates. A milestone not marked done by its date shows as missed.</p>
        {canEdit && <Button onClick={() => setModal({})}>Add milestone</Button>}
      </div>
      <DataTable
        columns={columns}
        rows={milestones}
        empty="No milestones yet."
        onRowClick={canEdit ? (r) => setModal({ milestone: r }) : undefined}
        actions={canEdit ? actions : undefined}
      />
      <MilestoneModal
        open={!!modal}
        milestone={modal?.milestone}
        onClose={() => setModal(null)}
        onSave={async (body) => {
          const list = modal.milestone ? await pm.updateMilestone(modal.milestone.id, body) : await pm.addMilestone(projectId, body)
          onChanged(list)
          setModal(null)
          toast('Milestone saved')
        }}
      />
    </div>
  )
}

/* ── People ────────────────────────────────────────────────────────── */

function AddMemberModal({ open, people, onClose, onAdd }) {
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState('MEMBER')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setUserId(''); setRole('MEMBER'); setError('') } }, [open])
  async function add() {
    if (!userId) { setError('Pick a person.'); return }
    setBusy(true)
    setError('')
    try {
      await onAdd(userId, role)
    } catch (e) {
      setError(e.message || 'Could not add this person.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Add a person to this project"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={add} disabled={busy}>{busy ? 'Adding…' : 'Add'}</Button>
        </>
      )}
    >
      <Alert>{error}</Alert>
      <div className="space-y-3">
        <label className="block">
          <Label>Person</Label>
          <Select className={INPUT} value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">{people.length ? 'Pick a person' : 'Everyone is already on this project'}</option>
            {people.map((p) => <option key={p.userId} value={p.userId}>{p.name} · {p.roleName}</option>)}
          </Select>
        </label>
        <fieldset className="m-0 border-0 p-0">
          <Label>Role in this project</Label>
          <div className="mt-1 space-y-1.5">
            {PROJECT_ROLES.map((r) => (
              <label key={r.value} className={`flex cursor-pointer gap-2 rounded-[5px] border px-3 py-2 ${role === r.value ? 'border-brand-500 bg-brand-50' : 'border-mist-300'}`}>
                <input type="radio" name="pm-role" checked={role === r.value} onChange={() => setRole(r.value)} className="mt-0.5" />
                <span>
                  <b className="block text-[13px] text-ink-950">{r.label}</b>
                  <span className="text-[12px] text-mist-600">{r.help}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </Modal>
  )
}

/** Who is on the project and their role in it. */
export function PeopleTab({ project, members, people, canManage, onChanged, toast }) {
  const [adding, setAdding] = useState(false)
  const inProject = new Set(members.map((m) => m.userId))
  const left = people.filter((p) => !inProject.has(p.userId))

  async function act(fn, msg) {
    try {
      onChanged(await fn())
      if (msg) toast(msg)
    } catch (e) {
      toast(e.message || 'Could not update the project people.', 'error')
    }
  }

  const columns = [
    { key: 'name', label: 'Name', sortValue: (r) => (r.name || '').toLowerCase(), render: (r) => <Person name={r.name} /> },
    { key: 'roleName', label: 'Practice role', nowrap: true },
    {
      key: 'role', label: 'Project role', nowrap: true, sortValue: (r) => -['VIEWER', 'MEMBER', 'EDITOR', 'LEAD'].indexOf(r.role),
      render: (r) => {
        if (r.owner) return <span className="inline-flex items-center gap-2">Project lead <Pill tone="blue">Owner</Pill></span>
        if (!canManage) return roleLabel(r.role)
        return (
          <span onClick={(e) => e.stopPropagation()} role="presentation">
            <Select
              aria-label={`Project role for ${r.name}`}
              className="rounded-[5px] border border-mist-300 bg-white px-2 py-1 text-[13px]"
              value={r.role}
              onChange={(e) => act(() => pm.updateMember(project.id, r.userId, e.target.value), 'Role changed')}
            >
              {PROJECT_ROLES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </Select>
          </span>
        )
      },
    },
  ]

  const actions = (sel) => {
    if (!canManage) return []
    const removable = sel.filter((m) => !m.owner)
    if (!removable.length) return []
    return [{
      label: removable.length === 1 ? 'Remove from project' : `Remove ${removable.length} people`, tone: 'danger',
      confirm: {
        title: 'Remove from this project?',
        message: project.visibility === 'PRIVATE'
          ? 'They will no longer see this private project. Tasks given to them stay as they are.'
          : 'The project is open to the whole team, so they can still see it as a member.',
        confirmLabel: 'Remove',
      },
      onClick: async () => {
        let list = members
        for (const m of removable) {
          try { list = await pm.removeMember(project.id, m.userId) } catch (e) { toast(e.message || 'Could not remove.', 'error') }
        }
        onChanged(list)
        toast('Removed')
      },
    }]
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="m-0 text-[13px] text-mist-600">
          {project.visibility === 'PRIVATE'
            ? 'This project is private: only these people (and the practice owner) can see it.'
            : 'This project is open to the whole team. People who are not listed work on it as members; managers act as leads.'}
        </p>
        {canManage && <Button onClick={() => setAdding(true)}>Add person</Button>}
      </div>
      <DataTable columns={columns} rows={members.map((m) => ({ ...m, id: m.userId }))} empty="Nobody has been added yet." actions={canManage ? actions : undefined} />
      <AddMemberModal
        open={adding}
        people={left}
        onClose={() => setAdding(false)}
        onAdd={async (userId, role) => {
          onChanged(await pm.addMember(project.id, userId, role))
          setAdding(false)
          toast('Person added')
        }}
      />
    </div>
  )
}

/* ── Audit trail ───────────────────────────────────────────────────── */

const ACTIONS = {
  PROJECT_CREATED: 'Created the project', PROJECT_EDITED: 'Changed the project', PROJECT_ARCHIVED: 'Archived the project',
  PROJECT_UNARCHIVED: 'Brought the project back', PROJECT_TRASHED: 'Deleted the project', PROJECT_RESTORED: 'Restored the project',
  PROJECT_PURGED: 'Deleted the project for good', MEMBER_ADDED: 'Added a person', MEMBER_CHANGED: 'Changed a role',
  MEMBER_REMOVED: 'Removed a person', TASK_CREATED: 'Created a task', TASK_EDITED: 'Edited a task', TASK_STATUS: 'Changed status',
  TASK_REASSIGNED: 'Reassigned', TASK_MOVED: 'Moved to another project', TASK_TRASHED: 'Deleted a task', TASK_RESTORED: 'Restored a task',
  TASK_PURGED: 'Deleted a task for good', TASK_VIEWED: 'Viewed a patient task', ATTACHMENT_ADDED: 'Attached a file',
  ATTACHMENT_REMOVED: 'Removed a file', ATTACHMENT_OPENED: 'Opened a patient file', COMMENT_DELETED: 'Deleted a comment',
}
export const auditActionLabel = (a) => ACTIONS[a] || a

/** Who did what and when. Rows can't be changed or deleted. */
export function AuditTable({ rows, loading, showProject = false }) {
  const [kind, setKind] = useState('ALL')
  const shown = useMemo(() => (rows || []).filter((r) => (kind === 'ALL' ? true : kind === 'PATIENT' ? r.patientLinked : r.action.startsWith(kind))), [rows, kind])
  const columns = [
    { key: 'createdAt', label: 'When', nowrap: true, sortValue: (r) => r.createdAt, render: (r) => fmtDateTime(r.createdAt) },
    { key: 'userName', label: 'Who', nowrap: true, render: (r) => r.userName || 'Utessa' },
    { key: 'action', label: 'What', nowrap: true, render: (r) => auditActionLabel(r.action) },
    ...(showProject ? [{ key: 'projectName', label: 'Project', nowrap: true, render: (r) => <span className="block max-w-[200px] truncate" title={r.projectName || ''}>{r.projectName || '—'}</span> }] : []),
    {
      key: 'taskTitle', label: 'Task', nowrap: true,
      render: (r) => (r.taskTitle ? (
        <span className="flex max-w-[260px] items-center gap-1.5"><span className="truncate" title={r.taskTitle}>{r.taskTitle}</span>{r.patientLinked && <Pill tone="amber">Patient</Pill>}</span>
      ) : '—'),
    },
    { key: 'details', label: 'Details', render: (r) => <span className="block min-w-[220px] max-w-[420px] whitespace-normal text-[12.5px] text-mist-700">{r.details || ''}</span> },
  ]
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-mist-600">Show</span>
        <Select className="rounded-[5px] border border-mist-300 bg-white px-2 py-1 text-[13px]" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Show">
          <option value="ALL">Everything</option>
          <option value="TASK">Task changes</option>
          <option value="PROJECT">Project changes</option>
          <option value="MEMBER">People changes</option>
          <option value="PATIENT">Patient-linked tasks only</option>
        </Select>
        <span className="text-[12px] text-mist-500">Newest 300 entries. The audit trail can't be changed or deleted.</span>
      </div>
      <DataTable columns={columns} rows={shown} loading={loading} empty="Nothing recorded yet." pageSize={50} selectable={false} />
    </div>
  )
}
