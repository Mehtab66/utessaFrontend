import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

/*
 * Shared week / day time grid (used by the Appointments page and the Workspace Calendar).
 * It places timed items in hour rows, puts overlapping items side by side, draws the "now" line and
 * offers an empty-slot click. What a block looks like is up to the caller (renderItem).
 */

const HOUR_PX = 72
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MIN_MINUTES = 15

const sameDay = (a, b) => a.toDateString() === b.toDateString()
const hoursOf = (d) => d.getHours() + d.getMinutes() / 60
export const hourLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`

/** Hours of an item on its start day; an item that runs past midnight is cut at midnight. */
function span(item) {
  const start = hoursOf(item.start)
  const end = sameDay(item.start, item.end) ? hoursOf(item.end) : 24
  return [start, Math.min(24, Math.max(end, start + MIN_MINUTES / 60))]
}

/** Side-by-side lanes for overlapping items within one day. */
function layoutDay(items) {
  const sorted = [...items].sort((a, b) => a.start - b.start)
  const out = []
  let cluster = []
  let clusterEnd = -1
  const flush = () => {
    const lanes = []
    cluster.forEach((ev) => {
      let lane = lanes.findIndex((end) => end <= ev.top)
      if (lane === -1) { lane = lanes.length; lanes.push(0) }
      lanes[lane] = ev.bottom
      ev.lane = lane
    })
    cluster.forEach((ev) => { ev.lanes = lanes.length; out.push(ev) })
    cluster = []
  }
  sorted.forEach((item) => {
    const [top, bottom] = span(item)
    if (cluster.length && top >= clusterEnd) flush()
    cluster.push({ item, top, bottom })
    clusterEnd = Math.max(clusterEnd, bottom)
  })
  if (cluster.length) flush()
  return out
}

/**
 * days: Date[] (one column each). items: [{ key, start: Date, end: Date, ... }] (timed items only).
 * renderItem(item, { style, height }) must return one element and apply `style` (its position).
 * allDay (optional): (day: Date) => node shown in an "all day" row under the day headers.
 * onSlot(date) is called for a click on an empty hour; slotLabel(date) names that button.
 */
export default function CalendarTimeGrid({ days, items, renderItem, onSlot, slotLabel, allDay, nowColor = 'bg-brand-600' }) {
  const scrollRef = useRef(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(t)
  }, [])

  // working hours 7am–8pm, stretched to fit any item outside them
  const [h0, h1] = useMemo(() => {
    let lo = 7
    let hi = 20
    items.forEach((it) => {
      const [s, e] = span(it)
      lo = Math.min(lo, Math.floor(s))
      hi = Math.max(hi, Math.ceil(e))
    })
    return [Math.max(0, lo), Math.min(24, hi)]
  }, [items])
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i)

  const perDay = useMemo(
    () => days.map((d) => layoutDay(items.filter((it) => sameDay(it.start, d)))),
    [days, items],
  )

  // open scrolled to 8am, or to now when today is visible
  const firstDay = days[0]?.getTime()
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const showsToday = days.some((d) => sameDay(d, new Date()))
    const target = showsToday ? hoursOf(new Date()) - 1.5 : 8
    el.scrollTop = Math.max(0, (target - h0) * HOUR_PX)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDay, h0])

  const cols = { gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }
  const allDayCells = allDay ? days.map((d) => allDay(d)) : null
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid overflow-y-hidden border-b border-mist-100 [scrollbar-gutter:stable]" style={cols}>
        <div />
        {days.map((d) => {
          const today = sameDay(d, now)
          return (
            <div key={d.toDateString()} className={`py-2 text-center ${today && days.length > 1 ? 'today-line' : ''}`}>
              <div className="text-[11.5px] text-mist-500">{DAY_NAMES[(d.getDay() + 6) % 7]}</div>
              <div className={`mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-[16px] font-semibold ${today ? 'bg-brand-600 text-white' : 'text-ink-950'}`}>
                {d.getDate()}
              </div>
            </div>
          )
        })}
      </div>

      {allDayCells && allDayCells.some(Boolean) && (
        <div className="grid max-h-[120px] overflow-y-auto border-b border-mist-100 [scrollbar-gutter:stable]" style={cols}>
          <div className="pr-2 pt-1.5 text-right text-[10.5px] text-mist-400">all day</div>
          {days.map((d, i) => (
            <div key={d.toDateString()} className="flex min-w-0 flex-col gap-0.5 border-l border-mist-100 p-0.5">{allDayCells[i]}</div>
          ))}
        </div>
      )}

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className="relative grid" style={cols}>
          <div>
            {hours.map((h) => (
              <div key={h} className="relative pr-2 text-right text-[11px] text-mist-400" style={{ height: HOUR_PX }}>
                {h !== h0 && <span className="relative -top-2">{hourLabel(h)}</span>}
              </div>
            ))}
          </div>
          {days.map((d, di) => (
            <div key={d.toDateString()} className="relative border-l border-mist-100">
              {hours.map((h) => {
                const at = new Date(d)
                at.setHours(h, 0, 0, 0)
                return onSlot ? (
                  <button
                    key={h}
                    type="button"
                    aria-label={slotLabel ? slotLabel(at) : `${d.toDateString()} ${hourLabel(h)}`}
                    onClick={() => onSlot(at)}
                    className="block w-full border-b border-mist-50 transition-colors hover:bg-brand-50/50"
                    style={{ height: HOUR_PX }}
                  />
                ) : (
                  <div key={h} className="border-b border-mist-50" style={{ height: HOUR_PX }} />
                )
              })}
              {perDay[di].map(({ item, top, bottom, lane, lanes }) => {
                const height = Math.max((bottom - top) * HOUR_PX - 3, 24)
                const width = 100 / lanes
                const style = { top: (top - h0) * HOUR_PX + 1, height, left: `calc(${lane * width}% + 3px)`, width: `calc(${width}% - 6px)` }
                return <Fragment key={item.key}>{renderItem(item, { style, height })}</Fragment>
              })}
              {sameDay(d, now) && hoursOf(now) >= h0 && hoursOf(now) <= h1 && (
                <div className={`pointer-events-none absolute left-0 right-0 z-10 h-[2px] ${nowColor}`} style={{ top: (hoursOf(now) - h0) * HOUR_PX }}>
                  <span className={`absolute -left-1 -top-[3px] h-2 w-2 rounded-full ${nowColor}`} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
