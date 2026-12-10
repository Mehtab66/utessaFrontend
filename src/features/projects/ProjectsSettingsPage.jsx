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
  useEffect(() => { if (data) setForm(data) }, [data])
  if (loading || !form) return <Loading />
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const zones = TIME_ZONES.includes(form.timezone) ? TIME_ZONES : [form.timezone, ...TIME_ZONES]

  async function save() {
    setSaving(true)
    setErr('')
    try {
      const s = await pm.saveSettings({ timezone: form.timezone, reminders: form.reminders, dueSoonDays: Number(form.dueSoonDays), emailAlerts: form.emailAlerts })
      setForm(s)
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
            <span className="block text-[12.5px] text-mist-600">New tasks, comments and reminders. In-app alerts are always on.</span>
          </span>
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">
          Practice time zone
          <Select className={INPUT} value={form.timezone} onChange={(e) => set('timezone', e.target.value)}>
            {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
          </Select>
          <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Decides when a task counts as due today or overdue.</span>
        </label>
        <div className="flex justify-end">
          <Button disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save reminders'}</Button>
        </div>
      </div>
    </Card>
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

export default function ProjectsSettingsPage() {
  const [tab, setTab] = useState('statuses')
  const [toastNode, toast] = useToast()
  return (
    <div>
      <PageHeader title="Customize projects" subtitle="Statuses, lists, templates, reminders and the audit trail for every project in your practice." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'statuses', label: 'Statuses' }, { value: 'lists', label: 'Categories and labels' }, { value: 'templates', label: 'Templates' },
          { value: 'reminders', label: 'Reminders' }, { value: 'audit', label: 'Audit trail' },
        ]}
      />
      {tab === 'statuses' && <StatusesTab toast={toast} />}
      {tab === 'lists' && <ListsTab toast={toast} />}
      {tab === 'audit' && <AuditTab />}
      {tab === 'templates' && <TemplatesTab toast={toast} />}
      {tab === 'reminders' && <RemindersTab toast={toast} />}
      {toastNode}
    </div>
  )
}
