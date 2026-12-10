import { useState } from 'react'
import {
  Alert, Card, Empty, Loading, PageHeader, useAsync,
} from '../crm/ui'
import { pm } from './projectsApi'
import { fmtMoneyCents, Progress, todayIso } from './pmShared'

function monthRange() {
  const t = new Date()
  const from = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-01`
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0)
  const to = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`
  return { from, to }
}

export default function WorkloadPage() {
  const range = monthRange()
  const [from] = useState(range.from)
  const [to] = useState(range.to)
  const { data, loading, error } = useAsync(() => pm.workload({ from, to }), [from, to])
  const maxOpen = Math.max(1, ...(data?.people || []).map((p) => p.openTasks))

  return (
    <div>
      <PageHeader title="Workload" subtitle={`Open assignments and logged time from ${from} to ${to}.`} />
      <Alert>{error}</Alert>
      {loading && !data ? <Loading /> : !data?.people?.length ? (
        <Empty title="No workload yet">Assign tasks or log time to see people here.</Empty>
      ) : (
        <Card title="Team">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[12px] font-semibold text-mist-600">
                  <th className="border-b border-mist-200 px-2 py-2">Person</th>
                  <th className="border-b border-mist-200 px-2 py-2">Open</th>
                  <th className="border-b border-mist-200 px-2 py-2">Load</th>
                  <th className="border-b border-mist-200 px-2 py-2">Overdue</th>
                  <th className="border-b border-mist-200 px-2 py-2">STAT</th>
                  <th className="border-b border-mist-200 px-2 py-2">Logged</th>
                  <th className="border-b border-mist-200 px-2 py-2">Est. cost</th>
                </tr>
              </thead>
              <tbody>
                {data.people.map((p) => (
                  <tr key={p.userId}>
                    <td className="border-b border-mist-100 px-2 py-2 font-semibold text-ink-950">{p.name}</td>
                    <td className="border-b border-mist-100 px-2 py-2">{p.openTasks}</td>
                    <td className="border-b border-mist-100 px-2 py-2 min-w-[140px]">
                      <Progress done={p.openTasks} total={maxOpen} label="" />
                    </td>
                    <td className={`border-b border-mist-100 px-2 py-2 ${p.overdueTasks ? 'font-semibold text-danger-600' : ''}`}>{p.overdueTasks}</td>
                    <td className={`border-b border-mist-100 px-2 py-2 ${p.statTasks ? 'font-bold text-danger-600' : ''}`}>{p.statTasks}</td>
                    <td className="border-b border-mist-100 px-2 py-2">{Math.round(p.loggedMinutes / 60 * 10) / 10}h</td>
                    <td className="border-b border-mist-100 px-2 py-2">{fmtMoneyCents(p.estimatedCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="m-0 mt-3 text-[12px] text-mist-500">Estimated cost uses the default hourly rate in Customize → Reminders. Today is {todayIso()}.</p>
        </Card>
      )}
    </div>
  )
}
