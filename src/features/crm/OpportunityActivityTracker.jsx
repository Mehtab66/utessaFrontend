import { useMemo, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { crm } from './crmApi'
import { ActivityColumns } from './OpportunityCharts'
import { Card, Loading, Segmented, Timeline, useAsync } from './ui'

const RANGES = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
  { value: 'custom', label: 'Custom' },
]

// YYYY-MM-DD in local time, for the date inputs
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return isoDay(d) }
const DATE_INPUT = 'h-8 rounded-[5px] border border-mist-200 bg-white px-2 text-[12.5px] text-ink-950'
const fmtDay = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// activity kinds shown as counters (tones match the activity icons in the shared Timeline)
const KINDS = [
  { key: 'calls', label: 'Calls', icon: 'phone', tone: 'bg-brand-50 text-brand-700', types: ['CALL_INBOUND', 'CALL_OUTBOUND'] },
  { key: 'messages', label: 'Texts & email', icon: 'message', tone: 'bg-info-100 text-info-700', types: ['SMS', 'EMAIL'] },
  { key: 'notes', label: 'Notes', icon: 'note', tone: 'bg-mist-100 text-mist-800', types: ['NOTE'] },
  { key: 'meetings', label: 'Meetings', icon: 'calendar', tone: 'bg-iris-100 text-iris-700', types: ['MEETING'] },
  { key: 'stages', label: 'Stage changes', icon: 'swap', tone: 'bg-mist-100 text-mist-800', types: ['STATUS_CHANGE'] },
  { key: 'updates', label: 'Updates', icon: 'info', tone: 'bg-mist-100 text-mist-500', types: ['SYSTEM'] },
]

/** Activity tracker: how much work is happening on opportunities, and the latest of it. */
export default function OpportunityActivityTracker({ rows }) {
  const [preset, setPreset] = useState('30')
  const [fromDay, setFromDay] = useState(() => daysAgo(29))
  const [toDay, setToDay] = useState(() => isoDay(new Date()))
  const custom = preset === 'custom'
  const range = useMemo(() => {
    if (custom) {
      const from = new Date(`${fromDay}T00:00:00`)
      const to = new Date(`${toDay}T00:00:00`)
      to.setDate(to.getDate() + 1) // include the whole "to" day
      return { from, to }
    }
    const to = new Date()
    const from = new Date()
    from.setHours(0, 0, 0, 0)
    from.setDate(from.getDate() - (Number(preset) - 1))
    return { from, to }
  }, [custom, preset, fromDay, toDay])
  const spanDays = Math.max(1, Math.round((range.to - range.from) / 86400000))
  const validRange = range.from < range.to
  const { data, loading, error } = useAsync(
    () => (validRange ? crm.opportunityActivity({ from: range.from.toISOString(), to: range.to.toISOString() }) : Promise.resolve([])),
    [range.from.getTime(), range.to.getTime()],
  )
  const pick = (v) => {
    if (v === 'custom' && !custom) {
      // start the custom range from what was showing
      setFromDay(isoDay(range.from))
      setToDay(isoDay(new Date()))
    }
    setPreset(v)
  }

  // only activity on opportunities that match the report's current filter
  const ids = useMemo(() => new Set(rows.map((o) => o.id)), [rows])
  const items = useMemo(() => (data || []).filter((a) => ids.has(a.opportunityId)), [data, ids])

  const counts = KINDS.map((k) => ({ ...k, value: items.filter((a) => k.types.includes(a.type)).length }))

  // per day up to two months, per week beyond that
  const buckets = useMemo(() => {
    const step = spanDays > 62 ? 7 : 1
    const out = []
    for (let d = new Date(range.from); d < range.to; d.setDate(d.getDate() + step)) {
      const start = new Date(d)
      const end = new Date(d)
      end.setDate(end.getDate() + step)
      const value = items.filter((a) => { const t = new Date(a.occurredAt); return t >= start && t < end }).length
      const short = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      out.push({
        label: spanDays <= 7 ? start.toLocaleDateString('en-US', { weekday: 'short' }) : short,
        long: step === 7 ? `Week of ${short}` : start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
        value,
      })
    }
    return out
  }, [items, range, spanDays])

  const period = custom
    ? `from ${fmtDay(range.from)} to ${fmtDay(new Date(range.to.getTime() - 86400000))}`
    : `in the last ${preset} days`

  return (
    <Card
      title="Activity tracker"
      subtitle={`${items.length} ${items.length === 1 ? 'activity' : 'activities'} on opportunities ${period}`}
      actions={(
        <>
          {custom && (
            <>
              <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-mist-700">From
                <input type="date" value={fromDay} max={toDay} onChange={(e) => e.target.value && setFromDay(e.target.value)} className={DATE_INPUT} />
              </label>
              <label className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-mist-700">To
                <input type="date" value={toDay} min={fromDay} max={isoDay(new Date())} onChange={(e) => e.target.value && setToDay(e.target.value)} className={DATE_INPUT} />
              </label>
            </>
          )}
          <Segmented value={preset} onChange={pick} options={RANGES} />
        </>
      )}
    >
      {error ? (
        <p className="m-0 py-6 text-center text-[13px] text-danger-600">{error}</p>
      ) : loading && !data ? (
        <Loading />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {counts.map((k) => (
                <div key={k.key} className="flex items-center gap-2.5 rounded-[5px] border border-mist-100 px-3 py-2.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${k.tone}`}>
                    <Icon name={k.icon} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[18px] font-semibold leading-tight text-ink-950">{k.value}</span>
                    <span className="block truncate text-[11.5px] text-mist-500">{k.label}</span>
                  </span>
                </div>
              ))}
            </div>
            <ActivityColumns buckets={buckets} />
          </div>
          <div className="min-w-0 lg:border-l lg:border-mist-100 lg:pl-6">
            <p className="m-0 mb-3 text-[13px] font-semibold text-ink-950">Latest</p>
            <div className="max-h-[300px] overflow-y-auto pr-1">
              <Timeline items={items.slice(0, 8)} showPatient empty="No activity on opportunities in this period." />
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
