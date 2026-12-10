import { useState } from 'react'
import {
  Alert, Card, Empty, Loading, PageHeader, Pill, useAsync, useToast,
} from '../crm/ui'
import { pm } from './projectsApi'
import { Progress } from './pmShared'

export default function DailyChecklistsPage() {
  const { data, loading, error, reload } = useAsync(() => pm.todaysChecklists(), [])
  const [toastNode, toast] = useToast()
  const [busy, setBusy] = useState(null)

  async function toggle(item, done) {
    setBusy(item.id)
    try {
      await pm.updateChecklistItem(item.id, item.requiresSignOff ? { signOff: done, done } : { done })
      toast(done ? (item.requiresSignOff ? 'Signed off' : 'Done') : 'Cleared')
      reload()
    } catch (e) {
      toast(e.message || 'Could not update.', 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeader title="Daily checklists" subtitle="Today’s opening and closing lists for the practice. Sign-off records who finished each required item." />
      <Alert>{error}</Alert>
      {loading && !data ? <Loading /> : !data?.length ? (
        <Empty title="No checklists today">An admin can add templates under Customize → Daily checklists.</Empty>
      ) : (
        <div className="space-y-4">
          {data.map((run) => (
            <Card
              key={run.id}
              title={run.templateName}
              subtitle={run.runDate}
              actions={<Pill tone={run.status === 'DONE' ? 'green' : 'amber'}>{run.status === 'DONE' ? 'Done' : 'Open'}</Pill>}
            >
              <div className="mb-3">
                <Progress done={run.doneCount} total={run.totalCount} />
              </div>
              <ul className="m-0 list-none space-y-2 p-0">
                {run.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
                    <label className={`flex items-center gap-2 ${item.done ? 'text-mist-500 line-through' : 'text-ink-950'}`}>
                      <input
                        type="checkbox"
                        checked={item.done}
                        disabled={busy === item.id || run.status === 'DONE'}
                        onChange={(e) => toggle(item, e.target.checked)}
                      />
                      {item.text}
                      {item.requiresSignOff && <span className="text-[11.5px] font-semibold text-mist-500">Sign-off</span>}
                    </label>
                    {item.signedOffByName && (
                      <span className="text-[12px] text-mist-500">{item.signedOffByName}</span>
                    )}
                  </li>
                ))}
              </ul>
              {run.status !== 'DONE' && (
                <p className="m-0 mt-3 text-[12px] text-mist-500">Required items need a sign-off from the person who completes them.</p>
              )}
            </Card>
          ))}
        </div>
      )}
      {toastNode}
    </div>
  )
}
