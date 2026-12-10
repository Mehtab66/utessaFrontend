import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import { Alert, Button, ConfirmModal, DataTable, PageHeader, Pill, fmtDate, fmtRelative, useAsync, useToast } from '../crm/ui'
import { pm } from './projectsApi'
import { useMeta } from './pmShared'

/** Deleted projects and tasks, kept for 30 days. Leads bring them back; only the practice owner deletes for good. */
export default function TrashPage() {
  const { meta } = useMeta()
  const { data, loading, error, reload } = useAsync(() => pm.trash(), [])
  const [toastNode, toast] = useToast()
  const [confirmEmpty, setConfirmEmpty] = useState(false)
  const canPurge = !!meta?.canPurge
  const rows = data || []

  const columns = [
    {
      key: 'name', label: 'Name', sortValue: (r) => (r.name || '').toLowerCase(),
      render: (r) => (
        <div className="min-w-[220px] max-w-[380px]">
          <p className="m-0 truncate font-semibold text-ink-950">{r.name}</p>
          {r.projectName && <p className="m-0 truncate text-[12px] text-mist-600">in {r.projectName}</p>}
        </div>
      ),
    },
    { key: 'type', label: 'Type', nowrap: true, render: (r) => <Pill tone={r.type === 'PROJECT' ? 'blue' : 'gray'}>{r.type === 'PROJECT' ? 'Project' : 'Task'}</Pill> },
    { key: 'deletedByName', label: 'Deleted by', nowrap: true, render: (r) => r.deletedByName || '—' },
    { key: 'deletedAt', label: 'Deleted', nowrap: true, sortValue: (r) => r.deletedAt, render: (r) => fmtRelative(r.deletedAt) },
    { key: 'purgeOn', label: 'Removed for good on', nowrap: true, render: (r) => fmtDate(r.purgeOn) },
  ]

  async function each(sel, fn, verb) {
    let ok = 0
    let failed = ''
    for (const r of sel) {
      try { await fn(r); ok++ } catch (e) { failed = e.message || 'Something went wrong.' }
    }
    toast(failed ? `${ok} ${verb}. ${failed}` : `${ok === 1 ? '1 item' : `${ok} items`} ${verb}`, failed ? 'error' : 'ok')
    reload()
  }

  const actions = (sel) => {
    const out = []
    const restorable = sel.filter((r) => r.canRestore)
    if (restorable.length) {
      out.push({
        label: 'Restore', tone: 'primary',
        onClick: () => each(restorable, (r) => (r.type === 'PROJECT' ? pm.restoreProject(r.id) : pm.restoreTask(r.id)), 'restored'),
      })
    }
    if (canPurge) {
      out.push({
        label: 'Delete for good', tone: 'danger',
        confirm: { title: sel.length === 1 ? 'Delete for good?' : `Delete ${sel.length} items for good?`, message: 'This can\'t be undone. The audit trail keeps a record that it was deleted.' },
        onClick: () => each(sel, (r) => pm.purge(r.type, r.id), 'deleted for good'),
      })
    }
    return out
  }

  return (
    <div>
      <Link to="/app/projects" className="mb-2 inline-flex items-center gap-1 text-[13px] text-mist-600 hover:text-brand-700">
        <Icon name="arrowLeft" className="h-3.5 w-3.5" />All projects
      </Link>
      <PageHeader
        title="Trash"
        count={data ? `${rows.length} item${rows.length === 1 ? '' : 's'}` : null}
        subtitle="Deleted projects and tasks stay here for 30 days, then they are removed for good."
        actions={canPurge && rows.length > 0 && <Button variant="danger" onClick={() => setConfirmEmpty(true)}>Empty trash</Button>}
      />
      <Alert>{error}</Alert>
      <DataTable columns={columns} rows={rows} loading={loading} empty="The trash is empty." actions={actions} />
      <ConfirmModal
        open={confirmEmpty}
        title="Empty the trash?"
        message={`All ${rows.length} items are deleted for good. This can't be undone. The audit trail keeps a record.`}
        confirmLabel="Empty trash"
        onClose={() => setConfirmEmpty(false)}
        onConfirm={async () => {
          try {
            const r = await pm.emptyTrash()
            toast(`${r?.removed ?? 0} items deleted for good`)
          } catch (e) {
            toast(e.message || 'Could not empty the trash.', 'error')
          }
          setConfirmEmpty(false)
          reload()
        }}
      />
      {toastNode}
    </div>
  )
}
