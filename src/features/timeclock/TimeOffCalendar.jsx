import { useEffect, useMemo, useState } from 'react'
import { Alert, Button } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { tc } from './timeclockApi'
import { addDays, ptoLabel, todayIn } from './tcShared'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Monday on or before a YYYY-MM-DD date. */
function mondayOf(date) {
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday
  return addDays(date, -((dow + 6) % 7))
}

const monthTitle = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/**
 * Month view of time off: holidays, blackout dates, and who is off each day. Managers see everyone's
 * requests (pending ones dashed); staff see their own plus how many people are off, so they can pick free days.
 */
export default function TimeOffCalendar({ tz }) {
  const today = todayIn(tz)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const days = useMemo(() => {
    const start = mondayOf(`${month}-01`)
    return Array.from({ length: 42 }, (_, i) => addDays(start, i))
  }, [month])

  useEffect(() => {
    let live = true
    setData(null)
    tc.timeOffCalendar(days[0], days[41])
      .then((d) => { if (live) { setData(d); setError('') } })
      .catch((e) => { if (live) setError(e.message || 'Could not load the calendar.') })
    return () => { live = false }
  }, [days])

  const byDay = useMemo(() => {
    const map = {}
    if (!data) return map
    const add = (d, k, v) => { (map[d] ||= { holidays: [], blackouts: [], items: [] })[k].push(v) }
    data.holidays.forEach((h) => add(h.date, 'holidays', h))
    data.blackouts.forEach((b) => { for (let d = b.startDate; d <= b.endDate; d = addDays(d, 1)) add(d, 'blackouts', b) })
    data.items.forEach((it) => { for (let d = it.startDate; d <= it.endDate; d = addDays(d, 1)) add(d, 'items', it) })
    return map
  }, [data])

  const max = data?.maxOffPerDay
  return (
    <div className="mb-4">
      <Alert>{error}</Alert>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><Icon name="chevronLeft" className="h-4 w-4" /></Button>
        <h2 className="m-0 min-w-[150px] text-center text-[15px] font-semibold text-ink-950">{monthTitle(month)}</h2>
        <Button size="sm" variant="secondary" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><Icon name="chevronRight" className="h-4 w-4" /></Button>
        {month !== today.slice(0, 7) && <Button size="sm" variant="ghost" onClick={() => setMonth(today.slice(0, 7))}>This month</Button>}
        <span className="ml-auto flex flex-wrap items-center gap-3 text-[12px] text-mist-600">
          <Legend className="bg-brand-50 text-brand-800">Holiday</Legend>
          <Legend className="bg-[repeating-linear-gradient(135deg,#f1f3f7_0,#f1f3f7_6px,#e4e7ee_6px,#e4e7ee_12px)] text-ink-900">Blackout</Legend>
          <Legend className="border border-dashed border-mist-400 bg-white text-ink-900">Waiting for approval</Legend>
          {max != null && <span>Most off per day: <b className="text-ink-950">{max}</b></span>}
        </span>
      </div>
      <div className="overflow-hidden rounded-[5px] border border-mist-200 bg-white">
        <div className="grid grid-cols-7 border-b border-mist-200 bg-mist-25">
          {WEEKDAYS.map((w) => <div key={w} className="px-2 py-1.5 text-[12px] font-semibold text-mist-600">{w}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const info = byDay[d] || { holidays: [], blackouts: [], items: [] }
            const inMonth = d.startsWith(month)
            const count = data?.offCount?.[d] || 0
            const full = max != null && count >= max
            const blackout = info.blackouts.length > 0
            return (
              <div
                key={d}
                title={blackout ? `Blackout: ${info.blackouts.map((b) => b.name).join(', ')}` : undefined}
                className={`min-h-[104px] border-b border-r border-mist-100 p-1.5 ${inMonth ? '' : 'opacity-45'} ${d === today ? 'today-line' : ''} ${
                  blackout ? 'bg-[repeating-linear-gradient(135deg,#f7f8fa_0,#f7f8fa_6px,#eef0f4_6px,#eef0f4_12px)]' : ''
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[12.5px] font-semibold ${d === today ? 'bg-brand-700 text-white' : 'text-ink-900'}`}>
                    {Number(d.slice(8))}
                  </span>
                  {count > 0 && (
                    <span className={`rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold ${full ? 'bg-sun-50 text-sun-700' : 'bg-mist-100 text-mist-700'}`}>
                      {full ? 'Full' : `${count} off`}
                    </span>
                  )}
                </div>
                {info.holidays.map((h) => (
                  <div key={h.id} className="mb-0.5 truncate rounded-[5px] bg-brand-50 px-1.5 py-0.5 text-[11.5px] font-semibold text-brand-800">{h.name}</div>
                ))}
                {info.items.slice(0, 3).map((it) => (
                  <div
                    key={it.id}
                    title={`${it.name}: ${ptoLabel(it.type)}${it.status === 'PENDING' ? ' (waiting for approval)' : ''}`}
                    className={`mb-0.5 truncate rounded-[5px] px-1.5 py-0.5 text-[11.5px] ${
                      it.status === 'PENDING' ? 'border border-dashed border-mist-400 text-ink-900' : 'bg-info-100 text-info-700'
                    }`}
                  >
                    {data?.team ? it.name : ptoLabel(it.type)}
                  </div>
                ))}
                {info.items.length > 3 && <div className="text-[11px] text-mist-600">+{info.items.length - 3} more</div>}
              </div>
            )
          })}
        </div>
      </div>
      {data && !data.team && <p className="m-0 mt-2 text-[12.5px] text-mist-600">You see your own requests and how many people are off each day. &quot;Full&quot; days are likely to need a manager&apos;s approval.</p>}
    </div>
  )
}

function Legend({ className, children }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-5 rounded-[3px] ${className}`} />
      {children}
    </span>
  )
}
