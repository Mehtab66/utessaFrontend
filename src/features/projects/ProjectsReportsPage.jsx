import {
  Alert, Button, Card, Empty, Loading, PageHeader, useAsync,
} from '../crm/ui'
import { pm } from './projectsApi'
import { fmtMoneyCents, Progress } from './pmShared'

export default function ProjectsReportsPage() {
  const dash = useAsync(() => pm.dashboard(), [])
  const report = useAsync(() => pm.reportByProject(), [])
  const d = dash.data

  function download(type, format) {
    window.open(pm.exportUrl(type, format), '_blank', 'noopener')
  }

  return (
    <div>
      <PageHeader
        title="Projects reports"
        subtitle="Dashboard totals, per-project roll-up, and CSV / Excel / PDF export."
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => download('tasks', 'csv')}>Tasks CSV</Button>
            <Button variant="secondary" size="sm" onClick={() => download('report', 'xlsx')}>Report Excel</Button>
            <Button variant="secondary" size="sm" onClick={() => download('report', 'pdf')}>Report PDF</Button>
          </div>
        )}
      />
      <Alert>{dash.error || report.error}</Alert>
      {dash.loading && !d ? <Loading /> : d && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Active projects', d.projectsActive],
            ['Open tasks', d.openTasks],
            ['Overdue', d.overdueTasks],
            ['STAT', d.statTasks],
            ['Due this week', d.dueThisWeek],
            ['Logged this week', `${Math.round(d.loggedMinutesThisWeek / 60 * 10) / 10}h`],
            ['Budget total', fmtMoneyCents(d.budgetCentsTotal)],
            ['Logged cost', fmtMoneyCents(d.loggedCostCents)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-[5px] border border-mist-200 bg-white px-4 py-3">
              <p className="m-0 text-[12.5px] text-mist-600">{label}</p>
              <p className="m-0 mt-1 text-[22px] font-semibold text-ink-950">{value}</p>
            </div>
          ))}
        </div>
      )}

      {d?.atRisk?.length > 0 && (
        <Card className="mb-4" title="At risk">
          <ul className="m-0 list-none space-y-2 p-0">
            {d.atRisk.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 border-b border-mist-100 py-2 text-[13px]">
                <a href={`/app/projects/${p.id}`} className="font-semibold text-brand-700 hover:underline">{p.name}</a>
                <span className="text-mist-600">{p.overdueTasks} overdue · {p.statTasks} STAT</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="By project this month">
        {report.loading && !report.data ? <Loading /> : !report.data?.length ? (
          <Empty title="No projects" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[12px] font-semibold text-mist-600">
                  <th className="border-b border-mist-200 px-2 py-2">Project</th>
                  <th className="border-b border-mist-200 px-2 py-2">Open</th>
                  <th className="border-b border-mist-200 px-2 py-2">Done</th>
                  <th className="border-b border-mist-200 px-2 py-2">Progress</th>
                  <th className="border-b border-mist-200 px-2 py-2">Overdue</th>
                  <th className="border-b border-mist-200 px-2 py-2">Logged</th>
                  <th className="border-b border-mist-200 px-2 py-2">Budget</th>
                </tr>
              </thead>
              <tbody>
                {report.data.map((r) => (
                  <tr key={r.group}>
                    <td className="border-b border-mist-100 px-2 py-2 font-semibold text-ink-950">{r.group}</td>
                    <td className="border-b border-mist-100 px-2 py-2">{r.openTasks}</td>
                    <td className="border-b border-mist-100 px-2 py-2">{r.doneTasks}</td>
                    <td className="border-b border-mist-100 px-2 py-2 min-w-[140px]">
                      <Progress done={r.doneTasks} total={r.openTasks + r.doneTasks} />
                    </td>
                    <td className={`border-b border-mist-100 px-2 py-2 ${r.overdueTasks ? 'font-semibold text-danger-600' : ''}`}>{r.overdueTasks}</td>
                    <td className="border-b border-mist-100 px-2 py-2">{Math.round(r.loggedMinutes / 60 * 10) / 10}h</td>
                    <td className="border-b border-mist-100 px-2 py-2">{fmtMoneyCents(r.budgetCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
