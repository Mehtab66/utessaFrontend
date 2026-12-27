import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import CalendarTimeGrid, { hourLabel } from '../../shared/ui/CalendarTimeGrid'
import { APPT_MODES, APPT_STATUSES, APPT_TYPES, labelOf } from './crmApi'
import { AppLink } from './ui'

/*
 * Calendar views for the Appointments page (Google Calendar / Cal.com style):
 * a week or day time grid with appointments placed in their slots (shared CalendarTimeGrid), and a month grid.
 * Status is a thin left edge, details and actions open in a small popover.
 */

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// edge = status color, bg = block fill, text = name color, sub = time/type color (brand palette)
const STATUS_STYLE = {
  SCHEDULED: { edge: '#4A86E0', bg: '#D5E6FF', text: '#003E8B', sub: '#3A6BB8' },
  CONFIRMED: { edge: '#03767E', bg: '#9BE3E9', text: '#013B3F', sub: '#005E65' },
  CHECKED_IN: { edge: '#5C57D0', bg: '#CCD1FD', text: '#2A2F63', sub: '#4A44B3' },
  COMPLETED: { edge: '#02985F', bg: '#C7F5D9', text: '#005332', sub: '#006D42' },
  NO_SHOW: { edge: '#DF2225', bg: '#FFBFB7', text: '#86000A', sub: '#B50B15' },
  CANCELLED: { edge: '#A1A9CB', bg: '#E4E7F4', text: '#555D88', sub: '#757DA7', struck: true },
  RESCHEDULED: { edge: '#EEB400', bg: '#FFE184', text: '#5C4300', sub: '#8C6802' },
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
const fmtClock = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
// value for a datetime-local input, in local time
export function localInput(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/* ── Week / day time grid (shared grid, appointment blocks) ───────────── */
export function TimeGrid({ days, rows, onPick, onSlot }) {
  const items = useMemo(() => rows.map((a) => {
    const start = new Date(a.startsAt)
    return { key: a.id, a, start, end: new Date(start.getTime() + (a.durationMinutes || 30) * 60000) }
  }), [rows])
  return (
    <CalendarTimeGrid
      days={days}
      items={items}
      onSlot={onSlot}
      slotLabel={(at) => `Schedule ${at.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} at ${hourLabel(at.getHours())}`}
      renderItem={({ a, start: startAt, end: endAt }, { style, height }) => {
        const st = styleOf(a.status)
        const name = a.patientName || a.title || 'Appointment'
        return (
          <button
            type="button"
            onClick={(e) => onPick(a, e.currentTarget)}
            title={`${name} · ${fmtClock(startAt)} – ${fmtClock(endAt)} · ${labelOf(APPT_STATUSES, a.status)}`}
            className="absolute z-[1] flex flex-col overflow-hidden rounded-[5px] border-l-[3px] px-2 py-[3px] text-left shadow-[0_1px_2px_rgba(17,20,58,0.08)] transition hover:z-[2] hover:shadow-[0_4px_12px_-2px_rgba(17,20,58,0.18)] focus-visible:outline-2 focus-visible:outline-brand-500"
            style={{ ...style, background: st.bg, borderLeftColor: st.edge }}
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
      }}
    />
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
            <div key={d.toDateString()} className={`flex min-h-0 flex-col gap-0.5 overflow-hidden border-b border-r border-mist-100 p-1 ${inMonth ? '' : 'bg-mist-25'} ${isToday ? 'today-line' : ''}`}>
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
          <AppLink to={`/app/crm/patients/${appt.patientId}`} className="text-[14px] font-semibold text-ink-950 hover:text-brand-700">{appt.patientName}</AppLink>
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
      {appt.billing && appt.billing !== 'GREEN' && <p className={`m-0 mt-1 text-[12.5px] font-semibold ${appt.billing === 'RED' ? 'text-danger-600' : appt.billing === 'YELLOW' ? 'text-sun-700' : 'text-mist-700'}`}>{appt.billingNote}</p>}
      {appt.reminderNote && <p className={`m-0 mt-1 text-[12.5px] ${appt.reminderNote.includes('failed') ? 'font-semibold text-danger-700' : 'text-mist-600'}`}>{appt.reminderNote}</p>}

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
