import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { permissionsFor } from '../../shared/security/roles'
import { Button, DataTable } from '../crm/ui'
import { crm } from '../crm/crmApi'
import { GoogleEventPanel, whenLabel } from './GoogleCalendarPanels'
import { MeetingNoteModals } from './MeetingNoteModals'
import { MeetingPanel } from './MeetingPanel'
import { calendarApi, connectGoogle, safeUrl } from './calendarApi'

/*
 * Meetings linked to one CRM record (patient, opportunity, referral or appointment), from anyone's calendar in the
 * practice. "Schedule meeting" books a Google meeting linked to the record; "Add notes" and "Add follow-up" put a
 * note on the timeline or a task on the record (both stay in Utessa).
 */

const STATUS = { PENDING: 'Waiting to reach Google', FAILED: 'Not saved to Google' }

/**
 * kind: patient | opportunity | referral | appointment; id: the record's id.
 * link: what a new meeting is linked to, with names for the form (see MeetingPanel).
 */
export function RecordMeetings({ kind, id, link, toast, onChanged }) {
  const { user } = useAuth()
  const [state, setState] = useState({ key: null, rows: [], error: '' })
  const [version, setVersion] = useState(0)
  const [google, setGoogle] = useState(null)
  const [booking, setBooking] = useState(false)
  const [bookLink, setBookLink] = useState(link)
  const [editing, setEditing] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [note, setNote] = useState({ which: null, meeting: null })
  const reload = useCallback(() => setVersion((x) => x + 1), [])
  const key = `${kind}:${id}:${version}`

  useEffect(() => {
    let live = true
    calendarApi.linkedMeetings(kind, id)
      .then((rows) => { if (live) setState({ key, rows: rows || [], error: '' }) })
      .catch((err) => { if (live) setState({ key, rows: [], error: err.message || 'Could not load meetings.' }) })
    return () => { live = false }
  }, [kind, id, key])

  useEffect(() => {
    let live = true
    calendarApi.googleStatus().then((s) => { if (live) setGoogle(s) }).catch(() => { if (live) setGoogle(null) })
    return () => { live = false }
  }, [])

  const loading = state.key !== key
  const connected = google?.connected && google?.status === 'CONNECTED'
  const canTasks = permissionsFor(user?.role).has('crmtasks')

  const changed = () => { reload(); onChanged?.() }

  /** The patient's email and consent are needed for the invite rule; pages that don't have them load them here. */
  async function startBooking() {
    let full = link
    if (link?.patientId && link.patientEmail === undefined) {
      try {
        const p = await crm.patient(link.patientId)
        full = { ...link, patientName: link.patientName || p.fullName, patientEmail: p.email, consentEmail: p.consentEmail, doNotContact: p.doNotContact }
      } catch {
        full = { ...link, patientEmail: null }
      }
    }
    setBookLink(full)
    setBooking(true)
  }
  const columns = [
    { key: 'title', label: 'Meeting', render: (r) => <span className="font-semibold text-navy">{r.title || '(No title)'}</span> },
    { key: 'startsAt', label: 'When', render: (r) => whenLabel(r), sortValue: (r) => r.startsAt || r.startDate },
    { key: 'organizer', label: 'Organizer', render: (r) => (r.mine ? 'You' : r.organizerName || r.organizerEmail || '—') },
    { key: 'status', label: 'Status', render: (r) => (r.writeStatus && STATUS[r.writeStatus]) || (new Date(r.endsAt) < new Date() ? 'Done' : 'Upcoming') },
  ]

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-[12.5px] text-mist-600">Google meetings linked to this record, from everyone's calendar.</p>
        {google?.configured && google?.allowed && (connected
          ? <Button size="sm" onClick={startBooking}>Schedule meeting</Button>
          : google && <Button size="sm" variant="secondary" onClick={() => connectGoogle().then(() => calendarApi.googleStatus().then(setGoogle)).catch((err) => toast?.(err.message, 'error'))}>Connect Google Calendar to schedule</Button>)}
      </div>
      {state.error && <p className="m-0 mb-2 text-[13px] text-danger-600">{state.error}</p>}
      <DataTable
        columns={columns}
        rows={state.rows}
        loading={loading}
        empty="No meetings linked yet."
        onRowClick={(r) => (r.mine ? setOpenId(r.id) : null)}
        actions={(sel) => {
          const m = sel.length === 1 ? sel[0] : null
          const meet = safeUrl(m?.meetUrl)
          return [
            m && meet && { label: 'Join Google Meet', tone: 'primary', href: meet },
            m && m.mine && { label: 'Open', onClick: () => setOpenId(m.id) },
            m && { label: 'Add notes', onClick: () => setNote({ which: 'notes', meeting: m }) },
            m && canTasks && { label: 'Add follow-up', onClick: () => setNote({ which: 'followUp', meeting: m }) },
          ]
        }}
      />
      <MeetingNoteModals
        which={note.which}
        meeting={note.meeting}
        onClose={() => setNote({ which: null, meeting: null })}
        onDone={(msg) => { setNote({ which: null, meeting: null }); toast?.(msg); onChanged?.() }}
      />
      <MeetingPanel
        open={booking || Boolean(editing)}
        detail={editing}
        link={bookLink}
        onClose={() => { setBooking(false); setEditing(null) }}
        onSaved={() => { setBooking(false); setEditing(null); toast?.('Meeting saved'); changed() }}
        onChanged={changed}
      />
      <GoogleEventPanel
        eventId={openId}
        onClose={() => setOpenId(null)}
        onEdit={(d) => { setOpenId(null); setEditing(d) }}
        onChanged={changed}
        onToast={(m) => toast?.(m)}
      />
    </div>
  )
}
