import { useCallback, useEffect, useState } from 'react'
import { AppLink, Button, Loading, Pill } from '../crm/ui'
import { useTeam } from '../workspace/kit'
import { AI_NOTES_LABEL, calendarApi, eventCallName, safeUrl } from './calendarApi'
import { GoogleEventPanel } from './GoogleCalendarPanels'
import { MeetingPanel } from './MeetingPanel'

const DAY = 86400000
const fmtDay = (d) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
const fmtTime = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/**
 * "Meetings" tab of a project (phase 6): the project's meetings you can see, and Schedule meeting
 * (a Project meeting with the project's members invited). Approved AI notes add their tasks to this project.
 */
export function ProjectMeetings({ project, members, toast }) {
  const team = useTeam()
  const [connected, setConnected] = useState(null)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [meeting, setMeeting] = useState(null)
  const [eventId, setEventId] = useState(null)

  useEffect(() => {
    let live = true
    Promise.all([calendarApi.googleStatus().catch(() => null), calendarApi.microsoftStatus().catch(() => null)])
      .then(([g, m]) => { if (live) setConnected(Boolean(g?.connected || m?.connected)) })
    return () => { live = false }
  }, [])

  const load = useCallback(async () => {
    try {
      const now = Date.now()
      const list = await calendarApi.teamMeetings({
        projectId: project.id, from: new Date(now - 90 * DAY).toISOString(), to: new Date(now + 180 * DAY).toISOString(),
      })
      setRows(list)
      setError('')
    } catch (err) {
      setRows([])
      setError(err.message || 'Could not load the meetings.')
    }
  }, [project.id])
  useEffect(() => { load() }, [load])

  function schedule() {
    const emails = Object.fromEntries(team.map((m) => [m.userId, m]))
    const guests = (members || []).map((m) => emails[m.userId]).filter((m) => m && !m.you && m.email).map((m) => ({ email: m.email, name: m.fullName }))
    setMeeting({ preset: { kind: 'PROJECT', projectId: project.id, title: `${project.name} meeting`, guests } })
  }

  const now = Date.now()
  const upcoming = (rows || []).filter((m) => new Date(m.endsAt).getTime() > now)
  const past = (rows || []).filter((m) => new Date(m.endsAt).getTime() <= now).reverse()

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 bg-white px-4 py-3">
        <p className="m-0 text-[13px] text-mist-600">
          {connected === false
            ? <>Connect Google or Outlook Calendar in <AppLink to="/app/profile?section=apps" className="font-semibold text-brand-700 hover:underline">My profile</AppLink> to schedule project meetings.</>
            : 'Project meetings invite members who can see this project. Tasks from approved AI notes are added to this project.'}
        </p>
        {connected && <Button onClick={schedule}>Schedule meeting</Button>}
      </div>
      {error && <p className="m-0 text-[13px] text-danger-600">{error}</p>}
      {!rows && <Loading />}
      {rows && (
        <>
          <MeetingList title="Upcoming" rows={upcoming} empty="No upcoming project meetings." onOpen={setEventId} join />
          {past.length > 0 && <MeetingList title="Past" rows={past} onOpen={setEventId} />}
        </>
      )}
      <MeetingPanel
        open={Boolean(meeting)}
        detail={meeting?.detail || null}
        preset={meeting?.preset || null}
        onClose={() => setMeeting(null)}
        onChanged={load}
        onSaved={() => { setMeeting(null); toast?.('Meeting saved'); load() }}
      />
      <GoogleEventPanel
        eventId={eventId}
        onClose={() => setEventId(null)}
        onEdit={(detail) => { setEventId(null); setMeeting({ detail }) }}
        onChanged={load}
        onToast={toast}
      />
    </div>
  )
}

function MeetingList({ title, rows, empty, onOpen, join = false }) {
  return (
    <section className="rounded-[5px] border border-mist-200 bg-white">
      <h3 className="m-0 border-b border-mist-100 px-4 py-2.5 text-[13px] font-semibold text-navy">{title} <span className="font-normal text-mist-500">{rows.length}</span></h3>
      {rows.length === 0 ? <p className="m-0 px-4 py-6 text-center text-[13px] text-mist-500">{empty}</p> : (
        <ul className="m-0 list-none divide-y divide-mist-100 p-0">
          {rows.map((m) => {
            const start = m.allDay && m.startDate ? new Date(`${m.startDate}T00:00`) : new Date(m.startsAt)
            const link = safeUrl(m.meetUrl)
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                <span className="w-[150px] shrink-0 text-[12.5px] text-mist-600">{fmtDay(start)}{m.allDay ? ' · all day' : ` · ${fmtTime(start)}`}</span>
                <button type="button" onClick={() => onOpen(m.id)} className="min-w-0 flex-1 truncate text-left font-semibold text-navy hover:text-brand-700">{m.title || '(No title)'}</button>
                <span className="hidden shrink-0 text-[12px] text-mist-500 sm:inline">{m.mine ? 'You organize' : m.organizerName}</span>
                {m.aiNotesStatus && <Pill tone={m.aiNotesStatus === 'APPROVED' ? 'green' : m.aiNotesStatus === 'DRAFT' ? 'amber' : 'gray'}>{AI_NOTES_LABEL[m.aiNotesStatus]}</Pill>}
                {join && link && (
                  <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 shrink-0 items-center rounded-[5px] border border-mist-300 bg-white px-3 text-[12.5px] font-semibold text-navy hover:bg-mist-50">Join {eventCallName(m)}</a>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
