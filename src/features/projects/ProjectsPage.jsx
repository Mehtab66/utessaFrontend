import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import Select from '../../shared/ui/Select'
import {
  Alert, Button, DataTable, Empty, FilterSelect, INPUT, Modal, PageHeader, SearchInput, Segmented, Toolbar, fmtDate, useAsync, useToast,
} from '../crm/ui'
import { PROJECT_COLORS, PROJECT_PRIORITIES, PROJECT_STATUSES, colorHex, pm, roleLabel } from './projectsApi'
import {
  BulkChangeModal, Label, OptionPill, Person, PriorityText, Progress, ProjectStatusPill, todayIso, useMeta, useOptions,
} from './pmShared'

/** Coloured dot for a project. */
export function ProjectDot({ color, className = '' }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${className}`} style={{ background: colorHex(color) }} />
}

const FORM_EMPTY = {
  name: '', description: '', ownerUserId: '', status: 'ACTIVE', priority: 'NORMAL', color: 'blue', categoryId: '', departmentId: '',
  locationId: '', budget: '', visibility: 'OPEN', startDate: '', endDate: '', templateId: '',
}

/** Add or edit a project. When adding, a template can fill in the tasks. */
export function ProjectFormModal({ open, project, meta, onClose, onSaved }) {
  const isNew = !project
  const [form, setForm] = useState(FORM_EMPTY)
  const [templates, setTemplates] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const options = useOptions(meta)

  useEffect(() => {
    if (!open) return
    setError('')
    setForm(project ? {
      name: project.name || '', description: project.description || '', ownerUserId: project.ownerUserId || '',
      status: project.status || 'ACTIVE', priority: project.priority || 'NORMAL', color: project.color || 'blue',
      categoryId: project.categoryId || '', departmentId: project.departmentId || '', locationId: project.locationId || '',
      budget: project.budgetCents != null ? String(project.budgetCents / 100) : '', visibility: project.visibility || 'OPEN',
      startDate: project.startDate || '', endDate: project.endDate || '', templateId: '',
    } : { ...FORM_EMPTY, startDate: todayIso() })
    if (isNew) pm.templates().then(setTemplates).catch(() => setTemplates([]))
  }, [open, project, isNew])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const template = templates.find((t) => t.id === form.templateId)

  async function save() {
    if (!form.name?.trim()) { setError('Give the project a name.'); return }
    const budget = form.budget.trim() === '' ? null : Number(form.budget.replace(/[$,\s]/g, ''))
    if (budget != null && (Number.isNaN(budget) || budget < 0)) { setError('The budget must be a number, like 2500.'); return }
    setSaving(true)
    setError('')
    try {
      const body = {
        name: form.name, description: form.description || null, ownerUserId: form.ownerUserId || null, status: form.status,
        priority: form.priority, color: form.color, categoryId: form.categoryId || null, departmentId: form.departmentId || null,
        locationId: form.locationId || null, budgetCents: budget == null ? null : Math.round(budget * 100), visibility: form.visibility,
        startDate: form.startDate || null, endDate: form.endDate || null, templateId: isNew ? form.templateId || null : null,
      }
      const saved = isNew ? await pm.createProject(body) : await pm.updateProject(project.id, body)
      onSaved(saved)
    } catch (e) {
      setError(e.message || 'Could not save the project.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isNew ? 'New project' : 'Edit project'}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : isNew ? 'Create project' : 'Save'}</Button>
        </>
      )}
    >
      <Alert>{error}</Alert>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <Label>Project name</Label>
          <input className={INPUT} value={form.name} maxLength={200} autoFocus placeholder="e.g. Open the Westside clinic" onChange={(e) => set('name', e.target.value)} />
        </label>
        <label className="block sm:col-span-2">
          <Label>Description</Label>
          <textarea className={INPUT} rows={2} value={form.description} placeholder="What is this project for? (optional)" onChange={(e) => set('description', e.target.value)} />
        </label>
        <label className="block">
          <Label>Owner (project lead)</Label>
          <Select className={INPUT} value={form.ownerUserId} onChange={(e) => set('ownerUserId', e.target.value)}>
            <option value="">{isNew ? 'Me' : 'Choose'}</option>
            {(meta?.people || []).map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
          </Select>
        </label>
        <label className="block">
          <Label>Status</Label>
          <Select className={INPUT} value={form.status} onChange={(e) => set('status', e.target.value)}>
            {PROJECT_STATUSES.filter((s) => !isNew || s.value !== 'ARCHIVED').map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </label>
        <label className="block">
          <Label>Start date</Label>
          <input type="date" className={INPUT} value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
        </label>
        <label className="block">
          <Label>Due date</Label>
          <input type="date" className={INPUT} value={form.endDate} min={form.startDate || undefined} onChange={(e) => set('endDate', e.target.value)} />
        </label>
        <label className="block">
          <Label>Priority</Label>
          <Select className={INPUT} value={form.priority} onChange={(e) => set('priority', e.target.value)}>
            {PROJECT_PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
        </label>
        <div>
          <Label>Colour</Label>
          <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Colour">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={form.color === c.value}
                aria-label={c.label}
                title={c.label}
                onClick={() => set('color', c.value)}
                className={`h-7 w-7 rounded-full border-2 ring-1 ring-mist-200 ${form.color === c.value ? 'border-ink-950' : 'border-white'}`}
                style={{ background: c.hex }}
              />
            ))}
          </div>
        </div>
        <label className="block">
          <Label>Category</Label>
          <Select className={INPUT} value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            <option value="">None</option>
            {options.CATEGORY.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
        </label>
        <label className="block">
          <Label>Budget (planned)</Label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-[13px] text-mist-500">$</span>
            <input className={`${INPUT} pl-6`} inputMode="decimal" value={form.budget} placeholder="0" onChange={(e) => set('budget', e.target.value)} />
          </div>
        </label>
        {options.DEPARTMENT.length > 0 && (
          <label className="block">
            <Label>Department</Label>
            <Select className={INPUT} value={form.departmentId} onChange={(e) => set('departmentId', e.target.value)}>
              <option value="">None</option>
              {options.DEPARTMENT.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </label>
        )}
        {options.LOCATION.length > 0 && (
          <label className="block">
            <Label>Location</Label>
            <Select className={INPUT} value={form.locationId} onChange={(e) => set('locationId', e.target.value)}>
              <option value="">None</option>
              {options.LOCATION.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </label>
        )}
        <fieldset className="m-0 border-0 p-0 sm:col-span-2">
          <Label>Who can see it</Label>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            {[
              { value: 'OPEN', title: 'Whole team', help: 'Everyone who can open Projects sees it.' },
              { value: 'PRIVATE', title: 'Private', help: 'Only the people you add to it, and the practice owner.' },
            ].map((v) => (
              <label key={v.value} className={`flex cursor-pointer gap-2 rounded-[5px] border px-3 py-2 ${form.visibility === v.value ? 'border-brand-500 bg-brand-50' : 'border-mist-300'}`}>
                <input type="radio" name="visibility" checked={form.visibility === v.value} onChange={() => set('visibility', v.value)} className="mt-0.5" />
                <span>
                  <b className="block text-[13px] text-ink-950">{v.title}</b>
                  <span className="text-[12px] text-mist-600">{v.help}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {isNew && (
          <label className="block sm:col-span-2">
            <Label>Start from</Label>
            <Select className={INPUT} value={form.templateId} onChange={(e) => set('templateId', e.target.value)}>
              <option value="">A blank project</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.builtIn ? '' : ' (saved by your practice)'}</option>)}
            </Select>
            {template ? (
              <span className="mt-1 block text-[12px] font-normal text-mist-600">
                {template.description ? `${template.description} ` : ''}Adds {template.tasks.length} tasks with dates counted from the start date
                {form.endDate ? '' : '; the due date is set from the last task'}.
              </span>
            ) : (
              <span className="mt-1 block text-[12px] font-normal text-mist-500">Templates add a ready-made task list, like onboarding a new provider.</span>
            )}
          </label>
        )}
      </div>
    </Modal>
  )
}

const SHOW = [
  { value: 'CURRENT', label: 'Current' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'ARCHIVED', label: 'Archived' },
  { value: 'ALL', label: 'All' },
]

export default function ProjectsPage() {
  const navigate = useNavigate()
  const { meta, metaError } = useMeta()
  const options = useOptions(meta)
  const { data, loading, error, reload } = useAsync(() => pm.projects(), [])
  const [toastNode, toast] = useToast()
  const [q, setQ] = useState('')
  const [show, setShow] = useState('CURRENT')
  const [status, setStatus] = useState('ALL')
  const [owner, setOwner] = useState('ALL')
  const [category, setCategory] = useState('ALL')
  const [form, setForm] = useState(null)
  const [bulk, setBulk] = useState(null)
  const canManage = !!meta?.canManage
  const rows = useMemo(() => data || [], [data])

  const filtered = useMemo(() => rows.filter((p) => {
    if (show === 'CURRENT' && ['COMPLETED', 'ARCHIVED'].includes(p.status)) return false
    if (show === 'COMPLETED' && p.status !== 'COMPLETED') return false
    if (show === 'ARCHIVED' && p.status !== 'ARCHIVED') return false
    if (status !== 'ALL' && p.status !== status) return false
    if (owner !== 'ALL' && p.ownerUserId !== owner) return false
    if (category !== 'ALL' && p.categoryId !== category) return false
    if (q && !`${p.name} ${p.description || ''} ${p.ownerName || ''}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  }), [rows, q, show, status, owner, category])

  const owners = useMemo(() => {
    const seen = new Map()
    rows.forEach((p) => p.ownerUserId && seen.set(p.ownerUserId, p.ownerName))
    return [...seen].map(([value, label]) => ({ value, label: label || 'Former member' }))
  }, [rows])

  const columns = [
    {
      key: 'name', label: 'Project', sortValue: (r) => r.name.toLowerCase(),
      render: (r) => (
        <div className="flex min-w-[220px] max-w-[380px] items-start gap-2">
          <ProjectDot color={r.color} className="mt-1.5" />
          <div className="min-w-0">
            <p className="m-0 flex items-center gap-1.5 truncate font-semibold text-ink-950">
              {r.name}
              {r.visibility === 'PRIVATE' && <span title="Private: members only"><Icon name="lock" className="h-3.5 w-3.5 text-mist-500" /></span>}
            </p>
            {r.description && <p className="m-0 truncate text-[12.5px] text-mist-600">{r.description}</p>}
          </div>
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (r) => <ProjectStatusPill value={r.status} />, nowrap: true },
    { key: 'ownerName', label: 'Lead', render: (r) => <Person name={r.ownerName} empty="No owner" />, nowrap: true },
    { key: 'priority', label: 'Priority', nowrap: true, sortValue: (r) => ['LOW', 'NORMAL', 'HIGH', 'URGENT'].indexOf(r.priority), render: (r) => <PriorityText value={r.priority} /> },
    {
      key: 'category', label: 'Category', nowrap: true, sortValue: (r) => options.byId[r.categoryId]?.name || '',
      render: (r) => (options.byId[r.categoryId] ? <OptionPill option={options.byId[r.categoryId]} /> : <span className="text-mist-500">—</span>),
    },
    {
      key: 'progress', label: 'Progress', sortValue: (r) => (r.totalTasks ? r.doneTasks / r.totalTasks : -1),
      render: (r) => <Progress done={r.doneTasks} total={r.totalTasks} label={r.totalTasks ? `${Math.round((r.doneTasks / r.totalTasks) * 100)}%` : 'No tasks'} />,
    },
    {
      key: 'overdueTasks', label: 'Overdue', align: 'right', nowrap: true,
      render: (r) => (r.overdueTasks ? <span className="font-semibold text-danger-600">{r.overdueTasks}</span> : <span className="text-mist-500">0</span>),
    },
    {
      key: 'statTasks', label: 'STAT', align: 'right', nowrap: true,
      render: (r) => (r.statTasks ? <span className="font-bold text-danger-600">{r.statTasks}</span> : <span className="text-mist-500">0</span>),
    },
    { key: 'endDate', label: 'Due', render: (r) => fmtDate(r.endDate), nowrap: true },
    { key: 'myRole', label: 'My role', nowrap: true, render: (r) => roleLabel(r.myRole) },
  ]

  async function runBulk(sel, body, verb) {
    const res = await pm.bulkProjects({ projectIds: sel.map((r) => r.id), ...body })
    const msg = res.changed === 1 ? `1 project ${verb}` : `${res.changed} projects ${verb}`
    toast(res.problems?.length ? `${msg}. ${res.problems[0]}` : msg, res.problems?.length ? 'error' : 'ok')
    reload()
  }

  const actions = (sel) => {
    const out = []
    if (sel.length === 1 && sel[0].canEdit) out.push({ label: 'Edit', onClick: () => setForm({ project: sel[0] }) })
    if (!sel.every((r) => r.canEdit)) return out
    out.push({ label: 'Set status', onClick: () => setBulk({ sel }) })
    if (sel.some((r) => r.status !== 'ARCHIVED')) out.push({ label: 'Archive', onClick: () => runBulk(sel, { action: 'ARCHIVE' }, 'archived') })
    if (sel.some((r) => r.status === 'ARCHIVED')) out.push({ label: 'Restore from archive', onClick: () => runBulk(sel, { action: 'UNARCHIVE' }, 'restored') })
    out.push({
      label: 'Delete', tone: 'danger',
      confirm: {
        title: sel.length === 1 ? 'Delete project?' : `Delete ${sel.length} projects?`,
        message: 'They go to the trash with their tasks for 30 days. A project lead can bring them back from there.',
      },
      onClick: () => runBulk(sel, { action: 'DELETE' }, 'moved to the trash'),
    })
    return out
  }

  const current = rows.filter((p) => !['COMPLETED', 'ARCHIVED'].includes(p.status)).length
  return (
    <div>
      <PageHeader
        title="Projects"
        count={data ? `${current} current` : null}
        subtitle="Plan work as tasks with people, dates and milestones, and follow progress on a board or list."
        actions={(
          <>
            <Link to="/app/projects/trash" className="inline-flex items-center gap-1.5 rounded-[5px] px-3 py-2 text-[13px] font-semibold text-mist-700 no-underline hover:bg-mist-100"><Icon name="trash" className="h-4 w-4" />Trash</Link>
            {canManage && <Button onClick={() => setForm({})}>New project</Button>}
          </>
        )}
      />
      <Alert>{error || metaError}</Alert>
      {!loading && rows.length === 0 ? (
        <Empty
          title="No projects yet"
          action={canManage && <Button onClick={() => setForm({})}>New project</Button>}
        >
          {canManage
            ? 'Start a blank project or pick a ready-made one, like onboarding a new provider or opening a new location.'
            : 'When a manager adds you to a project, it shows up here.'}
        </Empty>
      ) : (
        <>
          <Toolbar right={<Segmented options={SHOW} value={show} onChange={setShow} />}>
            <SearchInput value={q} onChange={setQ} placeholder="Search projects" />
            <FilterSelect label="Status" value={status} onChange={setStatus} allLabel="Any" options={PROJECT_STATUSES} />
            {owners.length > 1 && <FilterSelect label="Lead" value={owner} onChange={setOwner} allLabel="Anyone" options={owners} />}
            {options.CATEGORY.length > 0 && <FilterSelect label="Category" value={category} onChange={setCategory} allLabel="Any" options={options.CATEGORY.map((o) => ({ value: o.id, label: o.name }))} />}
          </Toolbar>
          <DataTable
            columns={columns}
            rows={filtered}
            loading={loading}
            empty="No projects match these filters."
            onRowClick={(r) => navigate(`/app/projects/${r.id}`)}
            actions={rows.some((r) => r.canEdit) ? actions : undefined}
          />
        </>
      )}
      <ProjectFormModal
        open={!!form}
        project={form?.project}
        meta={meta}
        onClose={() => setForm(null)}
        onSaved={(d) => {
          const wasNew = !form?.project
          setForm(null)
          if (wasNew) navigate(`/app/projects/${d.project.id}`)
          else { toast('Project saved'); reload() }
        }}
      />
      <BulkChangeModal
        open={!!bulk}
        title={bulk?.sel.length === 1 ? 'Set project status' : `Set status of ${bulk?.sel.length} projects`}
        field={{ type: 'select', label: 'Status', options: PROJECT_STATUSES }}
        onClose={() => setBulk(null)}
        onConfirm={async (v) => { await runBulk(bulk.sel, { action: 'STATUS', status: v }, 'updated'); setBulk(null) }}
      />
      {toastNode}
    </div>
  )
}
