import { useState } from 'react'
import { Link } from 'react-router-dom'
import { safeUrl } from './calendarApi'

/*
 * Home "Today's meetings": the signed-in person's own Google meetings today, with Join for Google Meet.
 * Shows nothing when Google Calendar is not connected (the connect prompt covers that).
 */

const fmtClock = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function TodayMeetingsList({ rows }) {
  const [now] = useState(() => Date.now())
  if (!rows.length) return <p className="m-0 text-[13.5px] text-mist-500">No meetings on your Google Calendar today.</p>
  return (
    <ul className="m-0 list-none divide-y divide-mist-100 p-0">
      {rows.map((e) => {
        const meet = safeUrl(e.meetUrl)
        const over = new Date(e.endsAt).getTime() < now
        const live = !over && new Date(e.startsAt).getTime() - 10 * 60000 <= now
        return (
          <li key={e.id} className={`flex items-center gap-3 py-2.5 ${over ? 'opacity-60' : ''}`}>
            <span className="w-[92px] shrink-0 text-[13px] font-semibold text-ink-950">{fmtClock(e.startsAt)}</span>
            <Link to={`/app/calendar?event=${e.id}`} className="min-w-0 flex-1 truncate text-[13.5px] text-ink-950 no-underline hover:underline">
              {e.title || (e.privateEvent ? 'Busy' : '(No title)')}
              {e.linked && <span className="ml-2 text-[11.5px] font-semibold text-brand-700">Patient</span>}
            </Link>
            {meet && !over && (
              <a href={meet} target="_blank" rel="noopener noreferrer"
                className={`inline-flex h-8 shrink-0 items-center rounded-[5px] px-3 text-[12.5px] font-semibold ${live ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-mist-300 bg-white text-navy hover:bg-mist-50'}`}>
                Join
              </a>
            )}
          </li>
        )
      })}
    </ul>
  )
}
