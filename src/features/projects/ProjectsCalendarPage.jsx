import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert, Button, Card, Empty, Loading, PageHeader, Pill, useAsync,
} from '../crm/ui'
import { pm } from './projectsApi'
import { PriorityText, StatFlag, todayIso } from './pmShared'

function monthBounds(cursor) {
  const y = cursor.getFullYear()
  const m = cursor.getMonth()
  const from = new Date(y, m, 1)
  const to = new Date(y, m + 1, 0)
  const pad = (n) => String(n).padStart(2, '0')
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const start = new Date(from)
  start.setDate(1 - start.getDay())
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
  return { from: iso(from), to: iso(to), cells, iso, monthLabel: from.toLocaleString(undefined, { month: 'long', year: 'numeric' }) }
}

export default function ProjectsCalendarPage() {
  const navigate = useNavigate()
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d })
  const bounds = useMemo(() => monthBounds(cursor), [cursor])
  const { data, loading, error } = useAsync(() => pm.calendar(bounds.from, bounds.to), [bounds.from, bounds.to])
  const byDay = useMemo(() => {
    const map = {}
    ;(data || []).forEach((e) => {
      ;(map[e.dueDate] ||= []).push(e)
    })
    return map
  }, [data])
  const today = todayIso()

  return (
    <div>
      <PageHeader
        title="Projects calendar"
        subtitle="Tasks by due date across every project you can see."
        actions={(
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))}>Prev</Button>
            <Button variant="secondary" size="sm" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d) }}>Today</Button>
            <Button variant="secondary" size="sm" onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))}>Next</Button>
          </div>
        )}
      />
      <Alert>{error}</Alert>
      <p className="mb-3 text-[15px] font-semibold text-ink-950">{bounds.monthLabel}</p>
      {loading && !data ? <Loading /> : (
        <div className="overflow-x-auto rounded-[5px] border border-mist-200 bg-white">
          <div className="grid grid-cols-7 border-b border-mist-200 bg-mist-25 text-[12px] font-semibold text-mist-600">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {bounds.cells.map((d) => {
              const key = bounds.iso(d)
              const inMonth = d.getMonth() === cursor.getMonth()
              const items = byDay[key] || []
              return (
                <div key={key} className={`min-h-[110px] border-b border-r border-mist-100 p-1.5 ${inMonth ? 'bg-white' : 'bg-mist-25'} ${key === today ? 'today-line' : ''}`}>
                  <div className={`mb-1 text-[12px] font-semibold ${key === today ? 'text-brand-700' : inMonth ? 'text-ink-950' : 'text-mist-400'}`}>{d.getDate()}</div>
                  <ul className="m-0 list-none space-y-1 p-0">
                    {items.slice(0, 3).map((e) => (
                      <li key={e.taskId}>
                        <button
                          type="button"
                          onClick={() => navigate(`/app/projects/${e.projectId}?task=${e.taskId}`)}
                          className={`block w-full truncate rounded-[5px] px-1.5 py-0.5 text-left text-[11.5px] font-semibold ${e.overdue ? 'bg-danger-50 text-danger-700' : 'bg-mist-50 text-ink-950 hover:bg-mist-100'}`}
                          title={`${e.title} · ${e.projectName}`}
                        >
                          {e.priority === 'STAT' ? 'STAT · ' : ''}{e.title}
                        </button>
                      </li>
                    ))}
                    {items.length > 3 && <li className="px-1 text-[11px] text-mist-500">+{items.length - 3} more</li>}
                  </ul>
                </div>
              )
            })}
          </div>
        </div>
      )}
      {!loading && data && data.length === 0 && (
        <Empty title="No due dates this month">Tasks with a due date show up here.</Empty>
      )}
      {data?.some((e) => e.priority === 'STAT') && (
        <Card className="mt-4" title="STAT this month">
          <ul className="m-0 list-none space-y-2 p-0">
            {data.filter((e) => e.priority === 'STAT').map((e) => (
              <li key={e.taskId} className="flex items-center gap-2 text-[13px]">
                <StatFlag small />
                <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => navigate(`/app/projects/${e.projectId}?task=${e.taskId}`)}>{e.title}</button>
                <span className="text-mist-500">{e.dueDate}</span>
                {e.clinical && <Pill tone="teal">Clinical</Pill>}
                <PriorityText value={e.priority} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
