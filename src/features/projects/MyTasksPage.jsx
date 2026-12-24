import { useMemo, useState } from 'react'
import dueClass from '../../shared/ui/dueClass'
import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import {
  Alert, Button, Card, Empty, Loading, PageHeader, SearchInput, Toolbar, fmtDate, useAsync, useToast,
} from '../crm/ui'
import { pm } from './projectsApi'
import { PriorityText, StatFlag, StatusPill, TaskPanel, todayIso, useMeta } from './pmShared'

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

const GROUPS = [
  { id: 'overdue', label: 'Overdue', tone: 'text-danger-600' },
  { id: 'today', label: 'Today', tone: 'text-sun-600' },
  { id: 'week', label: 'Next 7 days' },
  { id: 'later', label: 'Later' },
  { id: 'none', label: 'No due date' },
]

export default function MyTasksPage() {
  const { user } = useAuth()
  const { meta, metaError, reloadMeta } = useMeta()
  const { data, loading, error, reload } = useAsync(() => pm.tasks({ mine: true, open: true }), [])
  const projects = useAsync(() => pm.projects(), [])
  const [toastNode, toast] = useToast()
  const [q, setQ] = useState('')
  const [panel, setPanel] = useState(null)
  const [busy, setBusy] = useState(null)
  const doneStatus = meta?.statuses?.find((s) => s.done)

  const groups = useMemo(() => {
    const today = todayIso()
    const week = addDays(today, 7)
    const out = Object.fromEntries(GROUPS.map((g) => [g.id, []]))
    ;(data || [])
      .filter((t) => !q || `${t.title} ${t.projectName}`.toLowerCase().includes(q.toLowerCase()))
      .forEach((t) => {
        if (!t.dueDate) out.none.push(t)
        else if (t.dueDate < today) out.overdue.push(t)
        else if (t.dueDate === today) out.today.push(t)
        else if (t.dueDate <= week) out.week.push(t)
        else out.later.push(t)
      })
    return out
  }, [data, q])

  async function finish(t) {
    if (!doneStatus) return
    setBusy(t.id)
    try {
      await pm.moveTask(t.id, doneStatus.id, null)
      toast(`Moved to ${doneStatus.name}`)
      reload()
    } catch (e) {
      toast(e.message || 'Could not update the task.', 'error')
    } finally {
      setBusy(null)
    }
  }

  const total = data?.length || 0
  return (
    <div>
      <PageHeader
        title="My tasks"
        count={data ? `${total} open` : null}
        subtitle="Every task given to you, across all projects, by due date."
        actions={<Button onClick={() => setPanel({ create: { assigneeIds: user?.userId ? [user.userId] : [] } })}>Add task</Button>}
      />
      <Alert>{error || metaError}</Alert>
      {loading && !data ? <Loading /> : total === 0 ? (
        <Empty title="Nothing on your list" action={<Link to="/app/projects" className="text-[13px] font-semibold text-brand-700 hover:underline">Go to projects</Link>}>
          When someone gives you a task in a project, it shows up here.
        </Empty>
      ) : (
        <>
          <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search my tasks" /></Toolbar>
          <div className="space-y-4">
            {GROUPS.filter((g) => groups[g.id].length).map((g) => (
              <Card key={g.id} title={<span className={g.tone || ''}>{g.label} <span className="ml-1 text-[13px] font-medium text-mist-500">{groups[g.id].length}</span></span>} bodyClassName="p-0">
                <ul className="m-0 list-none divide-y divide-mist-100 p-0">
                  {groups[g.id].map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-mist-25">
                      <input
                        type="checkbox"
                        aria-label={`Finish ${t.title}`}
                        title={doneStatus ? `Move to ${doneStatus.name}` : undefined}
                        disabled={busy === t.id || !doneStatus}
                        checked={false}
                        onChange={() => finish(t)}
                      />
                      <button type="button" onClick={() => setPanel({ taskId: t.id })} className="min-w-0 flex-1 text-left">
                        <p className="m-0 flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-ink-950">{t.priority === 'STAT' && <StatFlag small />}{t.title}</p>
                        <p className="m-0 truncate text-[12.5px] text-mist-600">{[t.projectName, t.parentTitle ? `part of ${t.parentTitle}` : null, t.link?.label].filter(Boolean).join(' · ')}</p>
                      </button>
                      <StatusPill name={t.statusName} tone={t.statusTone} />
                      {!['NORMAL', 'STAT'].includes(t.priority) && <PriorityText value={t.priority} />}
                      <span className={`w-28 text-right text-[12.5px] ${dueClass(t.done ? null : t.dueDate, t.overdue, 'text-mist-700')}`}>
                        {t.dueDate ? fmtDate(t.dueDate) : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </>
      )}
      <TaskPanel
        open={!!panel}
        taskId={panel?.taskId}
        create={panel?.create}
        meta={meta}
        projects={projects.data || []}
        onClose={() => setPanel(null)}
        onChanged={() => reload()}
        onCreated={(taskId) => setPanel({ taskId })}
        onMetaChanged={reloadMeta}
        toast={toast}
      />
      {toastNode}
    </div>
  )
}
