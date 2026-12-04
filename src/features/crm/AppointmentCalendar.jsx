import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import { APPT_MODES, APPT_STATUSES, APPT_TYPES, labelOf } from './crmApi'

/*
 * Calendar views for the Appointments page (Google Calendar / Cal.com style):
 * a week or day time grid with appointments placed in their slots, and a month grid.
 * Status is a thin left edge, details and actions open in a small popover.
 */

const HOUR_PX = 72
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// edge = status color, bg = block fill, text = name color, sub = time/type color (brand palette)
const STATUS_STYLE = {
  SCHEDULED: { edge: '#4A86E0', bg: '#EEF4FD', text: '#1D4E9A', sub: '#3A6BB8' },
  CONFIRMED: { edge: '#1E8E94', bg: '#D2F4F6', text: '#124A50', sub: '#187279' },
  CHECKED_IN: { edge: '#6D74C9', bg: '#EAECFC', text: '#2A2F63', sub: '#575DAE' },
  COMPLETED: { edge: '#1FA971', bg: '#ECFAF3', text: '#0E6A4C', sub: '#12805C' },
  NO_SHOW: { edge: '#E5484D', bg: '#FDE2DF', text: '#9B1C12', sub: '#C4321F' },
  CANCELLED: { edge: '#C6CADF', bg: '#F4F5FA', text: '#727799', sub: '#9DA2C0', struck: true },
  RESCHEDULED: { edge: '#F4B81B', bg: '#FFF2C6', text: '#865908', sub: '#AD7406' },
}
const styleOf = (s) => STATUS_STYLE[s] || STATUS_STYLE.SCHEDULED

// the one next step offered first for each status
const NEXT_STEP = {
  SCHEDULED: { status: 'CONFIRMED', label: 'Confirm' },
  CONFIRMED: { status: 'CHECKED_IN', label: 'Check in' },
  CHECKED_IN: { status: 'COMPLETED', label: 'Complete' },
}

export function startOfDay(d) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
export function addDays(d, n) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
const sameDay = (a, b) => a.toDateString() === b.toDateString()
const hoursOf = (d) => d.getHours() + d.getMinutes() / 60
const fmtClock = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const hourLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`
// value for a datetime-local input, in local time
export function localInput(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/** Side-by-side lanes for overlapping appointments within one day. */
function layoutDay(items) {
  const sorted = [...items].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
  const out = []
  let cluster = []
  let clusterEnd = -1
  const flush = () => {
    const lanes = []
    cluster.forEach((ev) => {
      let lane = lanes.findIndex((end) => end <= ev.start)
      if (lane === -1) { lane = lanes.length; lanes.push(0) }
      lanes[lane] = ev.end
      ev.lane = lane
    })
    cluster.forEach((ev) => { ev.lanes = lanes.length; out.push(ev) })
    cluster = []
  }
  sorted.forEach((a) => {
    const s = new Date(a.startsAt)
    const start = hoursOf(s)
    const end = start + Math.max(a.durationMinutes || 30, 15) / 60
    if (cluster.length && start >= clusterEnd) flush()
    cluster.push({ a, start, end })
    clusterEnd = Math.max(clusterEnd, end)
  })
  if (cluster.length) flush()
  return out
}

/* ── Week / day time grid ───────────────────────────────────────────── */
export function TimeGrid({ days, rows, onPick, onSlot }) {
  const scrollRef = useRef(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(t)
  }, [])

  // working hours 7am–8pm, stretched to fit any appointment outside them
  const [h0, h1] = useMemo(() => {
    let lo = 7
    let hi = 20
    rows.forEach((a) => {
      const s = new Date(a.startsAt)
      lo = Math.min(lo, Math.floor(hoursOf(s)))
      hi = Math.max(hi, Math.ceil(hoursOf(s) + (a.durationMinutes || 30) / 60))
    })
    return [Math.max(0, lo), Math.min(24, hi)]
  }, [rows])
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i)

  const perDay = useMemo(
    () => days.map((d) => layoutDay(rows.filter((a) => sameDay(new Date(a.startsAt), d)))),
    [days, rows],
  )

  // open scrolled to 8am, or to now when today is visible
  const dayKey = days[0]?.getTime()
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const showsToday = days.some((d) => sameDay(d, new Date()))
    const target = showsToday ? hoursOf(new Date()) - 1.5 : 8
    el.scrollTop = Math.max(0, (target - h0) * HOUR_PX)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey, h0])

  const cols = { gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))` }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid overflow-y-hidden border-b border-mist-100 [scrollbar-gutter:stable]" style={cols}>
        <div />
        {days.map((d) => {
          const today = sameDay(d, now)
          return (
            <div key={d.toDateString()} className="py-2 text-center">
              <div className="text-[11.5px] text-mist-500">{DAY_NAMES[(d.getDay() + 6) % 7]}</div>
              <div className={`mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-[16px] font-semibold ${today ? 'bg-brand-600 text-white' : 'text-ink-950'}`}>
                {d.getDate()}
              </div>
            </div>
          )
        })}
      </div>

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
              {hours.map((h) => (
                <button
                  key={h}
                  type="button"
                  aria-label={`Schedule ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} at ${hourLabel(h)}`}
                  onClick={() => { const s = new Date(d); s.setHours(h, 0, 0, 0); onSlot(s) }}
                  className="block w-full border-b border-mist-50 transition-colors hover:bg-brand-50/50"
                  style={{ height: HOUR_PX }}
                />
              ))}
              {perDay[di].map(({ a, start, end, lane, lanes }) => {
                const st = styleOf(a.status)
                const top = (start - h0) * HOUR_PX
                const height = Math.max((end - start) * HOUR_PX - 3, 24)
                const width = 100 / lanes
                const startAt = new Date(a.startsAt)
                const endAt = new Date(startAt.getTime() + (a.durationMinutes || 30) * 60000)
                const name = a.patientName || a.title || 'Appointment'
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={(e) => onPick(a, e.currentTarget)}
                    title={`${name} · ${fmtClock(startAt)} – ${fmtClock(endAt)} · ${labelOf(APPT_STATUSES, a.status)}`}
                    className="absolute z-[1] flex flex-col overflow-hidden rounded-[5px] border-l-[3px] px-2 py-[3px] text-left shadow-[0_1px_2px_rgba(17,20,58,0.08)] transition hover:z-[2] hover:shadow-[0_4px_12px_-2px_rgba(17,20,58,0.18)] focus-visible:outline-2 focus-visible:outline-brand-500"
                    style={{ top: top + 1, height, left: `calc(${lane * width}% + 3px)`, width: `calc(${width}% - 6px)`, background: st.bg, borderLeftColor: st.edge }}
                  >
                    {height < 32 ? (
                      <div className="truncate text-[12px] leading-[16px]" style={{ color: st.text }}>
                        <span className={`font-semibold ${st.struck ? 'line-through' : ''}`}>{name}</span>
                        <span className="ml-1.5 text-[11px]" style={{ color: st.sub }}>{fmtClock(startAt)}</span>
                      </div>
                    ) : (
                      <>
                        <div className={`truncate text-[12.5px] font-semibold leading-[15px] ${st.struck ? 'line-through' : ''}`} style={{ color: st.text }}>{name}</div>
                        <div className="truncate text-[11px] leading-[14px]" style={{ color: st.sub }}>{fmtClock(startAt)} – {fmtClock(endAt)}</div>
                        {height >= 56 && (
                          <div className="mt-0.5 truncate text-[11px] leading-[14px]" style={{ color: st.sub }}>
                            {labelOf(APPT_TYPES, a.appointmentType)}{a.providerName ? ` · ${a.providerName}` : ''}
                          </div>
                        )}
                      </>
                    )}
                  </button>
                )
              })}
              {sameDay(d, now) && hoursOf(now) >= h0 && hoursOf(now) <= h1 && (
                <div className="pointer-events-none absolute left-0 right-0 z-10 h-[2px] bg-brand-600" style={{ top: (hoursOf(now) - h0) * HOUR_PX }}>
                  <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-brand-600" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Month grid ─────────────────────────────────────────────────────── */
export function MonthGrid({ month, rows, onPick, onDay }) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const gridStart = addDays(first, -((first.getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
  const today = new Date()
  const byDay = useMemo(() => {
    const m = new Map()
    ;[...rows].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt)).forEach((a) => {
      const k = startOfDay(new Date(a.startsAt)).toDateString()
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(a)
    })
    return m
  }, [rows])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-7 border-b border-mist-100">
        {DAY_NAMES.map((d) => <div key={d} className="py-2 text-center text-[11.5px] text-mist-500">{d}</div>)}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
        {cells.map((d) => {
          const items = byDay.get(d.toDateString()) || []
          const inMonth = d.getMonth() === month.getMonth()
          const isToday = sameDay(d, today)
          return (
            <div key={d.toDateString()} className={`flex min-h-0 flex-col gap-0.5 overflow-hidden border-b border-r border-mist-100 p-1 ${inMonth ? '' : 'bg-mist-25'}`}>
              <button
                type="button"
                onClick={() => onDay(d)}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold hover:bg-mist-100 ${isToday ? 'bg-brand-600 text-white hover:bg-brand-700' : inMonth ? 'text-ink-950' : 'text-mist-400'}`}
                aria-label={`Open ${d.toDateString()}`}
              >
                {d.getDate()}
              </button>
              {items.slice(0, 3).map((a) => {
                const st = styleOf(a.status)
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={(e) => onPick(a, e.currentTarget)}
                    className={`flex items-center gap-1.5 truncate rounded-[5px] px-1 text-left text-[11.5px] leading-5 hover:bg-mist-50`}
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: st.edge }} />
                    <span className="text-mist-500">{fmtClock(new Date(a.startsAt)).replace(':00', '')}</span>
                    <span className={`truncate text-ink-950 ${st.struck ? 'line-through' : ''}`}>{a.patientName || a.title}</span>
                  </button>
                )
              })}
              {items.length > 3 && (
                <button type="button" onClick={() => onDay(d)} className="px-1 text-left text-[11.5px] font-semibold text-mist-500 hover:text-brand-700">
                  +{items.length - 3} more
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ── Detail popover ─────────────────────────────────────────────────── */
export function AppointmentPopover({ appt, anchor, onClose, onStatus, onEdit, onRebook }) {
  const ref = useRef(null)
  const [pos, setPos] = useState(null)

  useLayoutEffect(() => {
    if (!anchor || !ref.current) return
    const r = anchor.getBoundingClientRect()
    const w = ref.current.offsetWidth
    const h = ref.current.offsetHeight
    let left = r.right + 8
    if (left + w > window.innerWidth - 8) left = Math.max(8, r.left - w - 8)
    const top = Math.min(Math.max(8, r.top), window.innerHeight - h - 8)
    setPos({ left, top })
  }, [anchor, appt])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target) && !anchor?.contains(e.target)) onClose() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('resize', onClose)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', onClose)
    }
  }, [anchor, onClose])

  if (!appt) return null
  const st = styleOf(appt.status)
  const start = new Date(appt.startsAt)
  const next = NEXT_STEP[appt.status]
  const open = ['SCHEDULED', 'CONFIRMED'].includes(appt.status)
  const details = [labelOf(APPT_TYPES, appt.appointmentType), labelOf(APPT_MODES, appt.mode), appt.providerName, appt.location].filter(Boolean)

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Appointment with ${appt.patientName}`}
      className="menu-panel fixed z-50 w-[260px] p-4"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      <div className="flex items-start justify-between gap-2">
        {appt.patientId ? (
          <Link to={`/app/crm/patients/${appt.patientId}`} className="text-[14px] font-semibold text-ink-950 hover:text-brand-700">{appt.patientName}</Link>
        ) : (
          <span className="text-[14px] font-semibold text-ink-950">{appt.patientName || appt.title}</span>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="text-mist-400 hover:text-ink-950"><Icon name="x" className="h-4 w-4" /></button>
      </div>
      <p className="m-0 mt-1 text-[12.5px] text-mist-600">
        {start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · {fmtClock(start)} · {appt.durationMinutes} min
      </p>
      <p className="m-0 text-[12.5px] text-mist-600">{details.join(' · ')}</p>
      <div className="mt-2 flex items-center gap-1.5 text-[12.5px] text-mist-700">
        <span className="h-2 w-2 rounded-full" style={{ background: st.edge }} />
        {labelOf(APPT_STATUSES, appt.status)}
        {appt.cancelReason && <span className="text-mist-500">· {appt.cancelReason}</span>}
      </div>

      <div className="mt-3 flex gap-1.5">
        {next && (
          <button type="button" onClick={() => onStatus(appt, next.status)} className="h-8 flex-1 rounded-[5px] bg-brand-600 text-[12.5px] font-semibold text-white hover:bg-brand-700">
            {next.label}
          </button>
        )}
        {appt.status === 'NO_SHOW' && (
          <button type="button" onClick={() => onRebook(appt)} className="h-8 flex-1 rounded-[5px] bg-brand-600 text-[12.5px] font-semibold text-white hover:bg-brand-700">
            Rebook
          </button>
        )}
        <button type="button" onClick={() => onEdit(appt)} className="h-8 flex-1 rounded-[5px] border border-mist-200 text-[12.5px] font-semibold text-ink-950 hover:border-mist-300">
          Open
        </button>
      </div>
      {open && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-mist-100 pt-2 text-[12px]">
          {appt.status === 'SCHEDULED' && <button type="button" onClick={() => onStatus(appt, 'CHECKED_IN')} className="text-mist-600 hover:text-ink-950">Check in</button>}
          {open && <button type="button" onClick={() => onStatus(appt, 'COMPLETED')} className="text-mist-600 hover:text-ink-950">Complete</button>}
          {open && <button type="button" onClick={() => onStatus(appt, 'NO_SHOW')} className="text-mist-600 hover:text-danger-600">No-show</button>}
          {open && <button type="button" onClick={() => onStatus(appt, 'CANCELLED')} className="text-mist-600 hover:text-danger-600">Cancel</button>}
        </div>
      )}
    </div>
  )
}
