import { useState } from 'react'
import {
  Alert, Button, Card, Empty, Loading, PageHeader, Pill, useAsync, useToast,
} from '../crm/ui'
import { pm } from './projectsApi'

export default function ApprovalsPage() {
  const { data, loading, error, reload } = useAsync(() => pm.approvals('PENDING'), [])
  const [toastNode, toast] = useToast()
  const [busy, setBusy] = useState(null)

  async function decide(id, ok) {
    setBusy(id)
    try {
      if (ok) await pm.approve(id)
      else await pm.reject(id)
      toast(ok ? 'Approved' : 'Rejected')
      reload()
    } catch (e) {
      toast(e.message || 'Could not decide')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeader title="Automation approvals" subtitle="Rules that need a lead’s OK before they change a task." />
      <Alert>{error}</Alert>
      {loading && !data ? <Loading /> : !data?.length ? (
        <Empty title="No pending approvals">When a rule requires approval, it shows up here.</Empty>
      ) : (
        <Card title="Pending">
          <ul className="m-0 list-none space-y-3 p-0">
            {data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-mist-100 py-3 text-[13px]">
                <div>
                  <p className="m-0 font-semibold text-ink-950">{a.ruleName || 'Rule'}</p>
                  <p className="m-0 mt-0.5 text-mist-600">
                    {a.taskTitle} · {a.projectName}
                    {a.requestedByName ? ` · asked by ${a.requestedByName}` : ''}
                  </p>
                  <span className="mt-1 inline-block"><Pill tone="amber">Pending</Pill></span>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={busy === a.id} onClick={() => decide(a.id, false)}>Reject</Button>
                  <Button size="sm" disabled={busy === a.id} onClick={() => decide(a.id, true)}>Approve</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {toastNode}
    </div>
  )
}
