import { useEffect, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import Select from '../../shared/ui/Select'
import {
  Alert, Button, Card, ConfirmModal, INPUT, Loading, PageHeader, Pill, Segmented, Tabs, useAsync, useToast,
} from '../crm/ui'
import { OPTION_KINDS, STATUS_TONES, pm } from './projectsApi'
import { AuditTable } from './ProjectParts'

const TIME_ZONES = [
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles',
  'America/Anchorage', 'Pacific/Honolulu', 'America/Puerto_Rico', 'UTC',
]

/* ── Statuses ──────────────────────────────────────────────────────── */
function StatusesTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.statuses(), [])
  const [rows, setRows] = useState([])
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [confirm, setConfirm] = useState(null)

  useEffect(() => { if (data) setRows(data.map((s) => ({ ...s }))) }, [data])

  const set = (i, k, v) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const moveRow = (i, d) => setRows((r) => {
    const n = [...r]
    const [x] = n.splice(i, 1)
    n.splice(i + d, 0, x)
    return n
  })
  const removed = (data || []).filter((s) => !rows.some((r) => r.id === s.id))
  const moving = removed.reduce((n, s) => n + (s.taskCount || 0), 0)

  async function save() {
    setSaving(true)
    setErr('')
    try {
      const saved = await pm.saveStatuses(rows.map((r) => ({ id: r.id || null, name: r.name, tone: r.tone, done: !!r.done })))
      setRows(saved.map((s) => ({ ...s })))
      toast('Statuses saved')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save the statuses.')
    } finally {
      setSaving(false)
      setConfirm(null)
    }
  }

  if (loading && !data) return <Loading />
  return (
    <Card
      title="Task statuses"
      subtitle="The columns on every project board, in order. Tasks in a status marked “Means done” count as finished."
      actions={<Button variant="secondary" size="sm" disabled={rows.length >= 10} onClick={() => setRows((r) => [...r, { id: null, name: '', tone: 'gray', done: false }])}><Icon name="plus" className="h-3.5 w-3.5" />Add status</Button>}
    >
      <Alert>{error || err}</Alert>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-[13px]">
          <thead>
            <tr className="text-left text-[12px] font-semibold text-mist-600">
              <th className="border-b border-mist-200 px-2 py-2">Name</th>
              <th className="border-b border-mist-200 px-2 py-2">Colour</th>
              <th className="border-b border-mist-200 px-2 py-2">Means done</th>
              <th className="border-b border-mist-200 px-2 py-2">Tasks</th>
              <th className="border-b border-mist-200 px-2 py-2 text-right">Order</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id || `new-${i}`}>
                <td className="border-b border-mist-100 px-2 py-2">
                  <input className={`${INPUT} mt-0`} value={r.name} maxLength={40} placeholder="Status name" aria-label="Status name" onChange={(e) => set(i, 'name', e.target.value)} />
                </td>
                <td className="border-b border-mist-100 px-2 py-2">
                  <div className="flex items-center gap-2">
                    <Select className={`${INPUT} mt-0 w-32`} value={r.tone} aria-label="Colour" onChange={(e) => set(i, 'tone', e.target.value)}>
                      {STATUS_TONES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </Select>
                    <Pill tone={r.tone} dot>{r.name || 'Preview'}</Pill>
                  </div>
                </td>
                <td className="border-b border-mist-100 px-2 py-2">
                  <input type="checkbox" checked={!!r.done} aria-label="Means done" onChange={(e) => set(i, 'done', e.target.checked)} />
                </td>
                <td className="border-b border-mist-100 px-2 py-2 text-mist-700">{r.id ? r.taskCount : '—'}</td>
                <td className="border-b border-mist-100 px-2 py-2">
                  <div className="flex justify-end gap-1">
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => moveRow(i, -1)} className="rounded-[5px] p-1.5 text-mist-600 hover:bg-mist-100 disabled:opacity-30"><Icon name="chevronUp" className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => moveRow(i, 1)} className="rounded-[5px] p-1.5 text-mist-600 hover:bg-mist-100 disabled:opacity-30"><Icon name="chevronDown" className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Remove status" disabled={rows.length <= 2} onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className="rounded-[5px] p-1.5 text-mist-600 hover:bg-danger-50 hover:text-danger-600 disabled:opacity-30"><Icon name="trash" className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {moving > 0 && <span className="mr-auto text-[12.5px] text-sun-700">{moving} task{moving === 1 ? '' : 's'} in removed statuses will move to the first open (or done) status.</span>}
        <Button variant="secondary" onClick={() => setRows((data || []).map((s) => ({ ...s })))}>Undo changes</Button>
        <Button disabled={saving} onClick={() => (moving > 0 ? setConfirm(true) : save())}>{saving ? 'Saving…' : 'Save statuses'}</Button>
      </div>
      <ConfirmModal
        open={!!confirm}
        title="Remove statuses?"
        message={`${removed.map((s) => s.name).join(', ')} will be removed. Their ${moving} task${moving === 1 ? '' : 's'} move to the first open status (or the first done status for finished work).`}
        confirmLabel="Remove and save"
        onConfirm={save}
        onClose={() => setConfirm(null)}
      />
    </Card>
  )
}

/* ── Templates ─────────────────────────────────────────────────────── */
function TemplatesTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.templates(), [])
  const [open, setOpen] = useState(null)
  const [remove, setRemove] = useState(null)
  if (loading && !data) return <Loading />
  const list = data || []
  return (
    <Card title="Project templates" subtitle="Pick one under “Start from” when you add a project. To add your own, open a project and choose “Save as template”.">
      <Alert>{error}</Alert>
      <ul className="m-0 list-none divide-y divide-mist-100 p-0">
        {list.map((t) => (
          <li key={t.id} className="py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <Icon name={open === t.id ? 'chevronDown' : 'chevronRight'} className="h-3.5 w-3.5 shrink-0 text-mist-500" />
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-semibold text-ink-950">{t.name}</span>
                  {t.description && <span className="block truncate text-[12.5px] text-mist-600">{t.description}</span>}
                </span>
              </button>
              <span className="text-[12.5px] text-mist-600">{t.tasks.length} tasks</span>
              <Pill tone={t.builtIn ? 'gray' : 'teal'}>{t.builtIn ? 'Built in' : 'Your practice'}</Pill>
              {!t.builtIn && <Button size="sm" variant="danger" onClick={() => setRemove(t)}>Delete</Button>}
            </div>
            {open === t.id && (
              <ol className="mb-0 ml-6 mt-2 space-y-1 pl-4 text-[13px] text-ink-950">
                {t.tasks.map((x, i) => (
                  <li key={i}>
                    {x.title}
                    <span className="ml-2 text-[12px] text-mist-500">
                      {x.dueDay != null ? `due day ${x.dueDay}` : 'no due date'}
                      {x.checklist?.length ? ` · ${x.checklist.length} checklist items` : ''}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ul>
      <ConfirmModal
        open={!!remove}
        title="Delete this template?"
        message="Projects already made from it stay as they are."
        onClose={() => setRemove(null)}
        onConfirm={async () => {
          try {
            await pm.deleteTemplate(remove.id)
            toast('Template deleted')
            reload()
          } catch (e) {
            toast(e.message || 'Could not delete the template.', 'error')
          }
          setRemove(null)
        }}
      />
    </Card>
  )
}

/* ── Reminders ─────────────────────────────────────────────────────── */
function RemindersTab({ toast }) {
  const { data, loading, error } = useAsync(() => pm.settings(), [])
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (data) {
      setForm({
        ...data,
        defaultHourlyCents: data.defaultHourlyCents != null ? (data.defaultHourlyCents / 100).toFixed(2) : '',
      })
    }
  }, [data])
  if (loading || !form) return <Loading />
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const zones = TIME_ZONES.includes(form.timezone) ? TIME_ZONES : [form.timezone, ...TIME_ZONES]

  async function save() {
    setSaving(true)
    setErr('')
    try {
      const s = await pm.saveSettings({
        timezone: form.timezone,
        reminders: form.reminders,
        dueSoonDays: Number(form.dueSoonDays),
        emailAlerts: form.emailAlerts,
        textAlerts: form.textAlerts,
        autoFromCrm: form.autoFromCrm,
        autoFromOps: form.autoFromOps,
        autoProjectId: form.autoProjectId || null,
        defaultHourlyCents: form.defaultHourlyCents === '' || form.defaultHourlyCents == null
          ? null
          : Math.round(Number(form.defaultHourlyCents) * 100),
        dailySummaryEmail: !!form.dailySummaryEmail,
        dailySummaryHour: form.dailySummaryHour === '' || form.dailySummaryHour == null ? 7 : Number(form.dailySummaryHour),
        aiTaskSummaries: !!form.aiTaskSummaries,
        aiDeadlineWarnings: !!form.aiDeadlineWarnings,
      })
      setForm({
        ...s,
        defaultHourlyCents: s.defaultHourlyCents != null ? (s.defaultHourlyCents / 100).toFixed(2) : '',
      })
      toast('Reminders saved')
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Reminders" subtitle="Alerts go to the person a task is given to, under the bell and by email.">
      <Alert>{error || err}</Alert>
      <div className="max-w-xl space-y-4">
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={form.reminders} onChange={(e) => set('reminders', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">Send due-soon and overdue reminders</b>
            <span className="block text-[12.5px] text-mist-600">One reminder before the due date and one when a task becomes overdue.</span>
          </span>
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Remind people
          <Select className={INPUT} value={String(form.dueSoonDays)} disabled={!form.reminders} onChange={(e) => set('dueSoonDays', e.target.value)}>
            <option value="0">On the due date</option>
            <option value="1">1 day before</option>
            <option value="2">2 days before</option>
            <option value="3">3 days before</option>
            <option value="7">1 week before</option>
          </Select>
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={form.emailAlerts} onChange={(e) => set('emailAlerts', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">Also send alerts by email</b>
            <span className="block text-[12.5px] text-mist-600">New tasks, comments and reminders. In-app alerts are always on. Patient names are never included.</span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={!!form.textAlerts} onChange={(e) => set('textAlerts', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">Also send alerts by text</b>
            <span className="block text-[12.5px] text-mist-600">Uses each person&apos;s phone on their profile. Clinical and patient-linked tasks stay PHI-safe.</span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={!!form.autoFromCrm} onChange={(e) => set('autoFromCrm', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">Create Projects tasks from CRM follow-ups</b>
            <span className="block text-[12.5px] text-mist-600">Automatic CRM tasks also open a Projects task in the project below.</span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={!!form.autoFromOps} onChange={(e) => set('autoFromOps', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">Create Projects tasks from Operations credentials</b>
            <span className="block text-[12.5px] text-mist-600">When a provider credential is due or expired on the compliance page.</span>
          </span>
        </label>
        <AutoProjectField form={form} set={set} />
        <label className="block text-[12.5px] font-semibold text-navy">
          Practice time zone
          <Select className={INPUT} value={form.timezone} onChange={(e) => set('timezone', e.target.value)}>
            {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
          </Select>
          <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Decides when a task counts as due today or overdue.</span>
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Default hourly rate (USD)
          <input className={INPUT} type="number" min={0} step="0.01" value={form.defaultHourlyCents} placeholder="e.g. 75.00" onChange={(e) => set('defaultHourlyCents', e.target.value)} />
          <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Used for workload cost estimates from logged time.</span>
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={!!form.dailySummaryEmail} onChange={(e) => set('dailySummaryEmail', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">Daily summary email</b>
            <span className="block text-[12.5px] text-mist-600">One morning email to project leads with overdue, due-today and STAT counts.</span>
          </span>
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Summary hour (local)
          <input className={INPUT} type="number" min={0} max={23} disabled={!form.dailySummaryEmail} value={form.dailySummaryHour ?? 7} onChange={(e) => set('dailySummaryHour', e.target.value)} />
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={!!form.aiTaskSummaries} onChange={(e) => set('aiTaskSummaries', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">AI task summaries</b>
            <span className="block text-[12.5px] text-mist-600">Short summaries on the task panel via Utessa AI (PHI-safe).</span>
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-[13px]">
          <input type="checkbox" className="mt-0.5" checked={!!form.aiDeadlineWarnings} onChange={(e) => set('aiDeadlineWarnings', e.target.checked)} />
          <span>
            <b className="font-semibold text-ink-950">AI deadline-risk warnings</b>
            <span className="block text-[12.5px] text-mist-600">Flags high-risk due dates and alerts project leads.</span>
          </span>
        </label>
        <div className="flex justify-end">
          <Button disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save reminders'}</Button>
        </div>
      </div>
    </Card>
  )
}

function AutoProjectField({ form, set }) {
  const { data: projects } = useAsync(() => pm.projects(), [])
  return (
    <label className="block text-[12.5px] font-semibold text-navy">
      Project for automatic tasks
      <Select className={INPUT} value={form.autoProjectId || ''} onChange={(e) => set('autoProjectId', e.target.value || null)}>
        <option value="">Pick a project…</option>
        {(projects || []).filter((p) => p.status !== 'ARCHIVED').map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </Select>
    </label>
  )
}

/* ── Practice lists ────────────────────────────────────────────────── */
const LIST_HELP = {
  CATEGORY: 'The kind of work a task or project is, like Clinical or Billing.',
  DEPARTMENT: 'Which team a task belongs to, like Front desk or Lab. Leave empty if you do not need it.',
  LOCATION: 'Which site or room a task is for, like Main clinic or Exam room 2. Leave empty if you have one site.',
  LABEL: 'Free tags anyone can add to a task, like "Waiting on vendor". People can also make new labels from a task.',
}

function ListsTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.options(), [])
  const [kind, setKind] = useState('CATEGORY')
  const [rows, setRows] = useState([])
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const info = OPTION_KINDS.find((k) => k.value === kind)

  useEffect(() => {
    if (data) setRows(data.filter((o) => o.kind === kind).map((o) => ({ ...o })))
    setErr('')
  }, [data, kind])

  const set = (i, k, v) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const moveRow = (i, d) => setRows((r) => {
    const n = [...r]
    const [x] = n.splice(i, 1)
    n.splice(i + d, 0, x)
    return n
  })

  async function save() {
    if (rows.some((r) => !r.name.trim())) { setErr('Every item needs a name, or remove the empty ones.'); return }
    setSaving(true)
    setErr('')
    try {
      await pm.saveOptions(kind, rows.map((r) => ({ id: r.id || null, name: r.name, tone: r.tone })))
      toast(`${info.label} saved`)
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) return <Loading />
  return (
    <Card
      title={info.label}
      subtitle={LIST_HELP[kind]}
      actions={<Button variant="secondary" size="sm" disabled={rows.length >= 100} onClick={() => setRows((r) => [...r, { id: null, name: '', tone: 'gray' }])}><Icon name="plus" className="h-3.5 w-3.5" />Add {info.one}</Button>}
    >
      <div className="mb-3"><Segmented options={OPTION_KINDS.map((k) => ({ value: k.value, label: k.label }))} value={kind} onChange={setKind} /></div>
      <Alert>{error || err}</Alert>
      {rows.length === 0 ? <p className="m-0 text-[13px] text-mist-600">No {info.label.toLowerCase()} yet.</p> : (
        <ul className="m-0 list-none space-y-2 p-0">
          {rows.map((r, i) => (
            <li key={r.id || `new-${i}`} className="grid grid-cols-[minmax(0,1fr)_150px_minmax(0,140px)_auto] items-center gap-2">
              <input className={`${INPUT} mt-0`} value={r.name} maxLength={80} placeholder={`${info.one[0].toUpperCase()}${info.one.slice(1)} name`} aria-label="Name" onChange={(e) => set(i, 'name', e.target.value)} />
              <Select className={`${INPUT} mt-0`} value={r.tone} aria-label="Colour" onChange={(e) => set(i, 'tone', e.target.value)}>
                {STATUS_TONES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
              <span className="truncate"><Pill tone={r.tone}>{r.name || 'Preview'}</Pill></span>
              <span className="flex gap-1">
                <Button size="sm" variant="secondary" disabled={i === 0} aria-label="Move up" onClick={() => moveRow(i, -1)}><Icon name="chevronUp" className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="secondary" disabled={i === rows.length - 1} aria-label="Move down" onClick={() => moveRow(i, 1)}><Icon name="chevronDown" className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="secondary" aria-label="Remove" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Icon name="x" className="h-3.5 w-3.5" /></Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 mt-3 text-[12px] text-mist-500">Removing an item clears it from the tasks and projects that used it.</p>
      <div className="mt-3 flex justify-end">
        <Button disabled={saving} onClick={save}>{saving ? 'Saving…' : `Save ${info.label.toLowerCase()}`}</Button>
      </div>
    </Card>
  )
}

function AuditTab() {
  const { data, loading, error } = useAsync(() => pm.audit(), [])
  return (
    <Card title="Audit trail" subtitle="Every change to projects and tasks, and every time someone opens a task linked to a patient. It can't be changed or deleted.">
      <Alert>{error}</Alert>
      <AuditTable rows={data} loading={loading} showProject />
    </Card>
  )
}

function QueuesTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.queues(), [])
  const meta = useAsync(() => pm.meta(), [])
  const [name, setName] = useState('')
  const [roleKey, setRoleKey] = useState('FRONT')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const roles = [...new Set((meta.data?.people || []).map((p) => p.role).filter(Boolean))]

  async function add() {
    setSaving(true)
    setErr('')
    try {
      await pm.createQueue({ name, roleKey: roleKey || null, active: true, memberIds: [] })
      setName('')
      toast('Queue created')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not create the queue.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Role queues" subtitle="Unassigned work waiting for anyone in a practice role. People claim from My tasks or the task panel.">
      <Alert>{error || err}</Alert>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="block text-[12.5px] font-semibold text-navy">
          Name
          <input className={INPUT} value={name} maxLength={80} placeholder="Front desk queue" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Role
          <Select className={INPUT} value={roleKey} onChange={(e) => setRoleKey(e.target.value)}>
            <option value="">Extra members only</option>
            {['FRONT', 'CLINICAL', 'PROVIDER', 'BILLING', 'MANAGER', ...roles].filter((v, i, a) => a.indexOf(v) === i).map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
        </label>
        <Button disabled={saving || !name.trim()} onClick={add}>{saving ? 'Saving…' : 'Add queue'}</Button>
      </div>
      {loading && !data ? <Loading /> : (
        <ul className="m-0 list-none space-y-2 p-0">
          {(data || []).map((q) => (
            <li key={q.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
              <span>
                <b className="text-ink-950">{q.name}</b>
                {q.roleKey && <span className="ml-2 text-mist-500">{q.roleKey}</span>}
                <span className="ml-2 text-mist-500">{q.openTasks} open</span>
                {!q.active && <Pill tone="gray">Off</Pill>}
              </span>
              <Button size="sm" variant="secondary" onClick={async () => { await pm.deleteQueue(q.id); toast('Queue removed'); reload() }}>Remove</Button>
            </li>
          ))}
          {!data?.length && <p className="m-0 text-[13px] text-mist-600">No queues yet.</p>}
        </ul>
      )}
    </Card>
  )
}

function SlaTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.slaPolicies(), [])
  const [form, setForm] = useState({ name: '', matchPriority: 'STAT', matchClinical: true, completeHours: 4, warnHoursBefore: 1 })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function add() {
    setSaving(true)
    setErr('')
    try {
      await pm.createSla({
        name: form.name,
        matchPriority: form.matchPriority || null,
        matchClinical: form.matchClinical,
        completeHours: Number(form.completeHours),
        warnHoursBefore: Number(form.warnHoursBefore),
        active: true,
      })
      setForm({ name: '', matchPriority: 'STAT', matchClinical: true, completeHours: 4, warnHoursBefore: 1 })
      toast('SLA policy saved')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="SLA policies" subtitle="How long a matching task may stay open before a warning, breach and escalation.">
      <Alert>{error || err}</Alert>
      <div className="mb-4 grid max-w-2xl gap-2 sm:grid-cols-2">
        <label className="block text-[12.5px] font-semibold text-navy sm:col-span-2">
          Name
          <input className={INPUT} value={form.name} placeholder="STAT clinical" onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Priority
          <Select className={INPUT} value={form.matchPriority} onChange={(e) => setForm((f) => ({ ...f, matchPriority: e.target.value }))}>
            <option value="">Any</option>
            {['LOW', 'NORMAL', 'HIGH', 'URGENT', 'STAT'].map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </label>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={!!form.matchClinical} onChange={(e) => setForm((f) => ({ ...f, matchClinical: e.target.checked }))} />
          Clinical only
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Complete within (hours)
          <input type="number" min={1} max={720} className={INPUT} value={form.completeHours} onChange={(e) => setForm((f) => ({ ...f, completeHours: e.target.value }))} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Warn hours before
          <input type="number" min={0} className={INPUT} value={form.warnHoursBefore} onChange={(e) => setForm((f) => ({ ...f, warnHoursBefore: e.target.value }))} />
        </label>
        <div className="sm:col-span-2">
          <Button disabled={saving || !form.name.trim()} onClick={add}>{saving ? 'Saving…' : 'Add policy'}</Button>
        </div>
      </div>
      {loading && !data ? <Loading /> : (
        <ul className="m-0 list-none space-y-2 p-0">
          {(data || []).map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
              <span>
                <b className="text-ink-950">{s.name}</b>
                <span className="ml-2 text-mist-500">{s.completeHours}h · {s.matchPriority || 'any'}{s.matchClinical ? ' · clinical' : ''}</span>
              </span>
              <Button size="sm" variant="secondary" onClick={async () => { await pm.deleteSla(s.id); toast('Removed'); reload() }}>Remove</Button>
            </li>
          ))}
          {!data?.length && <p className="m-0 text-[13px] text-mist-600">No SLA policies yet.</p>}
        </ul>
      )}
    </Card>
  )
}

function ChecklistTemplatesTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.checklistTemplates(), [])
  const [name, setName] = useState('')
  const [items, setItems] = useState('Open lobby\nRestock front desk\nCheck crash cart')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function add() {
    setSaving(true)
    setErr('')
    try {
      await pm.saveChecklistTemplate(null, {
        name,
        active: true,
        items: items.split('\n').map((t) => t.trim()).filter(Boolean).map((text) => ({ text, requiresSignOff: true })),
      })
      setName('')
      toast('Daily checklist saved')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Daily checklist templates" subtitle="Each morning the practice gets a fresh run. Items that require sign-off record who finished them.">
      <Alert>{error || err}</Alert>
      <div className="mb-4 max-w-xl space-y-2">
        <label className="block text-[12.5px] font-semibold text-navy">
          Name
          <input className={INPUT} value={name} placeholder="Opening checklist" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Items (one per line)
          <textarea className={INPUT} rows={4} value={items} onChange={(e) => setItems(e.target.value)} />
        </label>
        <Button disabled={saving || !name.trim()} onClick={add}>{saving ? 'Saving…' : 'Add checklist'}</Button>
      </div>
      {loading && !data ? <Loading /> : (
        <ul className="m-0 list-none space-y-2 p-0">
          {(data || []).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
              <span><b className="text-ink-950">{t.name}</b> <span className="text-mist-500">{t.items?.length || 0} items</span></span>
              <Button size="sm" variant="secondary" onClick={async () => { await pm.deleteChecklistTemplate(t.id); toast('Removed'); reload() }}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function CustomFieldsTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.customFields(), [])
  const [name, setName] = useState('')
  const [kind, setKind] = useState('TEXT')
  const [appliesTo, setAppliesTo] = useState('TASK')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function add() {
    setSaving(true)
    setErr('')
    try {
      const key = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'field'
      await pm.saveCustomField(null, { name: name.trim(), fieldKey: key, kind, appliesTo, required: false, active: true })
      setName('')
      toast('Custom field added')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Custom fields" subtitle="Extra fields on tasks (and optionally projects). People fill them in on the task panel.">
      <Alert>{error || err}</Alert>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="block text-[12.5px] font-semibold text-navy">
          Name
          <input className={INPUT} value={name} maxLength={80} placeholder="Room number" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Type
          <Select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="TEXT">Text</option>
            <option value="NUMBER">Number</option>
            <option value="DATE">Date</option>
            <option value="CHECKBOX">Yes / No</option>
            <option value="SELECT">Select</option>
          </Select>
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Applies to
          <Select className={INPUT} value={appliesTo} onChange={(e) => setAppliesTo(e.target.value)}>
            <option value="TASK">Tasks</option>
            <option value="PROJECT">Projects</option>
          </Select>
        </label>
        <Button disabled={saving || !name.trim()} onClick={add}>{saving ? 'Saving…' : 'Add field'}</Button>
      </div>
      {loading && !data ? <Loading /> : (
        <ul className="m-0 list-none space-y-2 p-0">
          {(data || []).map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
              <span>
                <b className="text-ink-950">{f.name}</b>
                <span className="ml-2 text-mist-500">{f.kind.toLowerCase()} · {f.appliesTo.toLowerCase()}{f.active ? '' : ' · off'}</span>
              </span>
              <Button size="sm" variant="secondary" onClick={async () => { await pm.deleteCustomField(f.id); toast('Removed'); reload() }}>Remove</Button>
            </li>
          ))}
          {!data?.length && <p className="m-0 text-[13px] text-mist-600">No custom fields yet.</p>}
        </ul>
      )}
    </Card>
  )
}

function SavedFiltersTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.filters(), [])
  const [name, setName] = useState('')
  const [query, setQuery] = useState('{"priority":"STAT"}')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function add() {
    setSaving(true)
    setErr('')
    try {
      await pm.saveFilter(null, { name: name.trim(), scope: 'TASKS', queryJson: query, shared: true })
      setName('')
      toast('Filter saved')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Saved filters" subtitle="Named filter snapshots you can reuse from reports and shared views.">
      <Alert>{error || err}</Alert>
      <div className="mb-4 max-w-xl space-y-2">
        <label className="block text-[12.5px] font-semibold text-navy">
          Name
          <input className={INPUT} value={name} maxLength={80} placeholder="Open STAT" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Query JSON
          <textarea className={INPUT} rows={3} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Button disabled={saving || !name.trim()} onClick={add}>{saving ? 'Saving…' : 'Save filter'}</Button>
      </div>
      {loading && !data ? <Loading /> : (
        <ul className="m-0 list-none space-y-2 p-0">
          {(data || []).map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
              <span><b className="text-ink-950">{f.name}</b> <span className="text-mist-500">{f.scope}{f.shared ? ' · shared' : ''}</span></span>
              <Button size="sm" variant="secondary" onClick={async () => { await pm.deleteFilter(f.id); toast('Removed'); reload() }}>Remove</Button>
            </li>
          ))}
          {!data?.length && <p className="m-0 text-[13px] text-mist-600">No saved filters yet.</p>}
        </ul>
      )}
    </Card>
  )
}

function AutomationRulesTab({ toast }) {
  const { data, loading, error, reload } = useAsync(() => pm.automationRules(), [])
  const [name, setName] = useState('')
  const [triggerType, setTriggerType] = useState('TASK_STAT')
  const [actionType, setActionType] = useState('NOTIFY_LEADS')
  const [requireApproval, setRequireApproval] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  async function add() {
    setSaving(true)
    setErr('')
    try {
      const actionJson = actionType === 'SET_PRIORITY' ? '{"priority":"HIGH"}'
        : actionType === 'CREATE_FOLLOWUP' ? '{"title":"Follow-up","dueInDays":3}'
          : '{}'
      await pm.saveAutomationRule(null, {
        name: name.trim(),
        active: true,
        triggerType,
        triggerJson: '{}',
        actionType,
        actionJson,
        requireApproval,
      })
      setName('')
      toast('Rule saved')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Automation rules" subtitle={'When this happens, do that. Optional approval pauses the action for a lead.'}>
      <Alert>{error || err}</Alert>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="block text-[12.5px] font-semibold text-navy">
          Name
          <input className={INPUT} value={name} maxLength={120} placeholder="STAT → notify leads" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          When
          <Select className={INPUT} value={triggerType} onChange={(e) => setTriggerType(e.target.value)}>
            <option value="TASK_CREATED">Task created</option>
            <option value="TASK_DONE">Task finished</option>
            <option value="TASK_STAT">Marked STAT</option>
            <option value="TASK_OVERDUE">Becomes overdue</option>
            <option value="PRIORITY_IS">Priority matches filter</option>
          </Select>
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Do
          <Select className={INPUT} value={actionType} onChange={(e) => setActionType(e.target.value)}>
            <option value="NOTIFY_LEADS">Notify leads</option>
            <option value="SET_PRIORITY">Set priority High</option>
            <option value="CREATE_FOLLOWUP">Create follow-up task</option>
            <option value="MARK_CLINICAL">Mark clinical</option>
            <option value="ASSIGN_QUEUE">Assign queue (set queueId in JSON later)</option>
          </Select>
        </label>
        <label className="flex items-center gap-2 text-[13px] pb-2">
          <input type="checkbox" checked={requireApproval} onChange={(e) => setRequireApproval(e.target.checked)} />
          Needs approval
        </label>
        <Button disabled={saving || !name.trim()} onClick={add}>{saving ? 'Saving…' : 'Add rule'}</Button>
      </div>
      {loading && !data ? <Loading /> : (
        <ul className="m-0 list-none space-y-2 p-0">
          {(data || []).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
              <span>
                <b className="text-ink-950">{r.name}</b>
                <span className="ml-2 text-mist-500">{r.triggerType} → {r.actionType}{r.requireApproval ? ' · approval' : ''}{r.active ? '' : ' · off'}</span>
              </span>
              <Button size="sm" variant="secondary" onClick={async () => { await pm.deleteAutomationRule(r.id); toast('Removed'); reload() }}>Remove</Button>
            </li>
          ))}
          {!data?.length && <p className="m-0 text-[13px] text-mist-600">No automation rules yet.</p>}
        </ul>
      )}
    </Card>
  )
}

function ImportTab({ toast }) {
  const { data: projects } = useAsync(() => pm.projects(), [])
  const { data: jobs, reload } = useAsync(() => pm.imports(), [])
  const [projectId, setProjectId] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !projectId) return
    setBusy(true)
    setErr('')
    try {
      await pm.importTasks(projectId, file)
      toast('Import finished')
      reload()
    } catch (ex) {
      setErr(ex.message || 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="CSV import" subtitle="Columns: title, notes, priority, dueDate (yyyy-MM-dd), clinical (true/false). First row may be a header.">
      <Alert>{err}</Alert>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <label className="block text-[12.5px] font-semibold text-navy">
          Project
          <Select className={INPUT} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Pick a project</option>
            {(projects || []).filter((p) => p.status !== 'ARCHIVED').map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          CSV file
          <input type="file" accept=".csv,text/csv" disabled={busy || !projectId} className="mt-1 block text-[13px]" onChange={onFile} />
        </label>
      </div>
      <ul className="m-0 list-none space-y-2 p-0">
        {(jobs || []).map((j) => (
          <li key={j.id} className="border-b border-mist-100 py-2 text-[13px]">
            <b className="text-ink-950">{j.filename}</b>
            <span className="ml-2 text-mist-500">{j.projectName} · {j.status} · {j.successCount} ok / {j.errorCount} errors</span>
          </li>
        ))}
        {!jobs?.length && <p className="m-0 text-[13px] text-mist-600">No imports yet.</p>}
      </ul>
    </Card>
  )
}

export default function ProjectsSettingsPage() {
  const [tab, setTab] = useState('statuses')
  const [toastNode, toast] = useToast()
  return (
    <div>
      <PageHeader title="Customize projects" subtitle="Statuses, queues, SLA, checklists, reminders and the audit trail for every project in your practice." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'statuses', label: 'Statuses' },
          { value: 'lists', label: 'Categories and labels' },
          { value: 'fields', label: 'Custom fields' },
          { value: 'filters', label: 'Saved filters' },
          { value: 'automation', label: 'Automation' },
          { value: 'import', label: 'CSV import' },
          { value: 'queues', label: 'Queues' },
          { value: 'sla', label: 'SLA' },
          { value: 'checklists', label: 'Daily checklists' },
          { value: 'templates', label: 'Templates' },
          { value: 'reminders', label: 'Reminders' },
          { value: 'audit', label: 'Audit trail' },
        ]}
      />
      {tab === 'statuses' && <StatusesTab toast={toast} />}
      {tab === 'lists' && <ListsTab toast={toast} />}
      {tab === 'fields' && <CustomFieldsTab toast={toast} />}
      {tab === 'filters' && <SavedFiltersTab toast={toast} />}
      {tab === 'automation' && <AutomationRulesTab toast={toast} />}
      {tab === 'import' && <ImportTab toast={toast} />}
      {tab === 'queues' && <QueuesTab toast={toast} />}
      {tab === 'sla' && <SlaTab toast={toast} />}
      {tab === 'checklists' && <ChecklistTemplatesTab toast={toast} />}
      {tab === 'audit' && <AuditTab />}
      {tab === 'templates' && <TemplatesTab toast={toast} />}
      {tab === 'reminders' && <RemindersTab toast={toast} />}
      {toastNode}
    </div>
  )
}
