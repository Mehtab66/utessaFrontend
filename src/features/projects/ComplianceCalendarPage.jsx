import { useMemo, useState } from 'react'
import {
  Alert, Button, Card, Empty, INPUT, Loading, Modal, PageHeader, Pill, useAsync, useToast,
} from '../crm/ui'
import Select from '../../shared/ui/Select'
import { pm } from './projectsApi'
import { todayIso } from './pmShared'

export default function ComplianceCalendarPage() {
  const { data, loading, error, reload } = useAsync(() => pm.compliance(), [])
  const projects = useAsync(() => pm.projects(), [])
  const [toastNode, toast] = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: '', cadence: 'YEARLY', nextDue: todayIso(), clinical: false, projectId: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const upcoming = useMemo(() => (data || []).filter((c) => c.active).sort((a, b) => a.nextDue.localeCompare(b.nextDue)), [data])

  async function save() {
    setSaving(true)
    setErr('')
    try {
      await pm.saveCompliance(null, {
        title: form.title,
        cadence: form.cadence,
        nextDue: form.nextDue,
        clinical: !!form.clinical,
        projectId: form.projectId || null,
        active: true,
      })
      setOpen(false)
      setForm({ title: '', cadence: 'YEARLY', nextDue: todayIso(), clinical: false, projectId: '' })
      toast('Compliance item added')
      reload()
    } catch (e) {
      setErr(e.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Compliance calendar"
        subtitle="Practice obligations on a cadence. When due, a Projects task is created in the linked project (or your auto-tasks project)."
        actions={<Button onClick={() => setOpen(true)}>Add item</Button>}
      />
      <Alert>{error}</Alert>
      {loading && !data ? <Loading /> : !upcoming.length ? (
        <Empty title="No compliance items yet" action={<Button onClick={() => setOpen(true)}>Add the first item</Button>}>
          Yearly audits, fire drills, policy reviews and other recurring obligations live here.
        </Empty>
      ) : (
        <Card title="Upcoming">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[12px] font-semibold text-mist-600">
                  <th className="border-b border-mist-200 px-2 py-2">Due</th>
                  <th className="border-b border-mist-200 px-2 py-2">Item</th>
                  <th className="border-b border-mist-200 px-2 py-2">Cadence</th>
                  <th className="border-b border-mist-200 px-2 py-2">Owner</th>
                  <th className="border-b border-mist-200 px-2 py-2">Project</th>
                  <th className="border-b border-mist-200 px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {upcoming.map((c) => (
                  <tr key={c.id}>
                    <td className="border-b border-mist-100 px-2 py-2 font-semibold text-ink-950">{c.nextDue}</td>
                    <td className="border-b border-mist-100 px-2 py-2">
                      {c.title}
                      {c.clinical && <span className="ml-2"><Pill tone="teal">Clinical</Pill></span>}
                    </td>
                    <td className="border-b border-mist-100 px-2 py-2 text-mist-600">{c.cadence}</td>
                    <td className="border-b border-mist-100 px-2 py-2">{c.ownerName || '—'}</td>
                    <td className="border-b border-mist-100 px-2 py-2">{c.projectName || '—'}</td>
                    <td className="border-b border-mist-100 px-2 py-2 text-right">
                      <Button size="sm" variant="secondary" onClick={async () => { await pm.deleteCompliance(c.id); toast('Removed'); reload() }}>Remove</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add compliance item" footer={(
        <>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button disabled={saving || !form.title.trim()} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
        </>
      )}
      >
        <Alert>{err}</Alert>
        <label className="mb-3 block text-[12.5px] font-semibold text-navy">
          Title
          <input className={INPUT} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        </label>
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-[12.5px] font-semibold text-navy">
            Cadence
            <Select className={INPUT} value={form.cadence} onChange={(e) => setForm((f) => ({ ...f, cadence: e.target.value }))}>
              <option value="ONCE">Once</option>
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="YEARLY">Yearly</option>
            </Select>
          </label>
          <label className="block text-[12.5px] font-semibold text-navy">
            Next due
            <input type="date" className={INPUT} value={form.nextDue} onChange={(e) => setForm((f) => ({ ...f, nextDue: e.target.value }))} />
          </label>
        </div>
        <label className="mb-3 block text-[12.5px] font-semibold text-navy">
          Project
          <Select className={INPUT} value={form.projectId} onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}>
            <option value="">Use auto-tasks project</option>
            {(projects.data || []).filter((p) => p.status !== 'ARCHIVED').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </label>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={!!form.clinical} onChange={(e) => setForm((f) => ({ ...f, clinical: e.target.checked }))} />
          Clinical
        </label>
      </Modal>
      {toastNode}
    </div>
  )
}
