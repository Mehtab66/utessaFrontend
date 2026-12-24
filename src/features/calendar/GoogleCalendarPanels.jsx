import { useCallback, useEffect, useState } from 'react'
import { AppLink, Button, Loading, Modal, SidePanel, fmtRelative } from '../crm/ui'
import { KIND_LABEL, RESPONSE_LABEL, calendarApi, connectGoogle, connectMicrosoft, connectZoom, eventCallName, safeUrl } from './calendarApi'
import { ProviderLogo } from '../../shared/ui/BrandLogos'
import { AiNotesSection } from './AiNotes'
import { MeetingNoteModals } from './MeetingNoteModals'

export const GOOGLE_FALLBACK_COLOR = '#16A765'

/** What differs between the calendar providers in the calendar list. */
const PROVIDER = {
  GOOGLE: {
    name: 'Google', title: 'Google Calendar', connect: () => connectGoogle(),
    calendars: () => calendarApi.googleCalendars(), show: (id, shown) => calendarApi.googleShowCalendar(id, shown),
    sync: () => calendarApi.googleSync(), history: true,
  },
  MICROSOFT: {
    name: 'Outlook', title: 'Outlook Calendar', connect: () => connectMicrosoft(),
    calendars: () => calendarApi.microsoftCalendars(), show: (id, shown) => calendarApi.microsoftShowCalendar(id, shown),
    sync: () => calendarApi.microsoftSync(), history: false,
  },
}

/**
 * "Connect your calendar" on the Calendar page: one logo tile for each service the person can still connect
 * (Google, Outlook, Zoom), and a line for a connected Zoom account (Zoom has no calendar list of its own).
 * Hidden when there is nothing to show.
 */
export function ConnectCalendarsCard({ google, microsoft, zoom, reloadGoogle, reloadMicrosoft, reloadZoom, onChanged, onToast }) {
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const open = (s) => Boolean(s?.configured && s?.allowed && !s?.connected && s?.status !== 'NEEDS_RECONNECT')
  const tiles = [
    open(google) && { provider: 'GOOGLE', label: 'Google', title: 'Google Calendar' },
    // Outlook is always offered; until it's set up on the server the tile does nothing.
    microsoft && !microsoft.connected && microsoft.status !== 'NEEDS_RECONNECT' && microsoft.allowed !== false
      && { provider: 'MICROSOFT', label: 'Outlook', title: 'Outlook Calendar', inactive: !microsoft.configured },
    open(zoom) && { provider: 'ZOOM', label: 'Zoom', title: 'Zoom' },
  ].filter(Boolean)
  const zoomConnected = Boolean(zoom?.connected)
  const zoomReconnect = zoom?.configured && zoom?.allowed && zoom?.status === 'NEEDS_RECONNECT'
  if (!tiles.length && !zoomConnected && !zoomReconnect) return null
  const anyCalendar = Boolean(google?.connected || microsoft?.connected)

  async function connect(tile) {
    if (tile.inactive) return
    setBusy(tile.provider)
    setMessage('')
    const res = tile.provider === 'MICROSOFT' ? await connectMicrosoft() : tile.provider === 'ZOOM' ? await connectZoom() : await connectGoogle()
    setBusy('')
    if (res.ok === false) { setMessage(res.message || `${tile.label} sign-in did not finish.`); return }
    if (!res.ok) return
    onToast?.(`${tile.title} is connected`)
    if (tile.provider === 'ZOOM') { await reloadZoom?.(); return }
    const reload = tile.provider === 'MICROSOFT' ? reloadMicrosoft : reloadGoogle
    await reload?.()
    try { await (tile.provider === 'MICROSOFT' ? calendarApi.microsoftSync() : calendarApi.googleSync()) } catch { /* shown in the calendar box */ }
    await reload?.()
    onChanged?.()
  }

  return (
    <section className="rounded-[5px] border border-mist-200 bg-white p-3">
      {tiles.length > 0 && (
        <>
          <h3 className="m-0 text-[13px] font-semibold text-navy">{anyCalendar ? 'Connect another account' : 'Connect your calendar'}</h3>
          {!anyCalendar && <p className="m-0 mt-1 text-[12.5px] leading-[1.45] text-mist-600">See your meetings here. Only you see them.</p>}
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {tiles.map((t) => (
              <button
                key={t.provider}
                type="button"
                onClick={() => connect(t)}
                disabled={Boolean(busy)}
                title={`Connect ${t.title}`}
                className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-[5px] border border-mist-200 bg-white text-[12px] font-semibold text-navy transition-colors hover:border-mist-300 hover:bg-mist-25 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <ProviderLogo provider={t.provider} size={22} />
                {busy === t.provider ? 'Waiting…' : t.label}
              </button>
            ))}
          </div>
        </>
      )}
      {message && <p className="m-0 mt-2 text-[12px] font-medium text-danger-600">{message}</p>}
      {(zoomConnected || zoomReconnect) && (
        <div className={`flex items-center gap-2 text-[12px] ${tiles.length ? 'mt-3 border-t border-mist-100 pt-2.5' : ''}`}>
          <ProviderLogo provider="ZOOM" size={15} />
          <span className="min-w-0 flex-1 truncate text-mist-600" title={zoom.accountEmail}>{zoom.accountEmail || 'Zoom'}</span>
          {zoomConnected
            ? <span className="font-semibold text-success-600">Connected</span>
            : <AppLink to="/app/profile?section=apps" className="font-semibold text-sun-700 hover:underline">Reconnect</AppLink>}
        </div>
      )}
    </section>
  )
}

/**
 * Left-hand "Google" box on the Calendar page: connect / reconnect, the person's calendars with show/hide,
 * sync status and Sync now. Changes are reported with onChanged() so the page reloads its events.
 */
export function GoogleCalendarList({ status, reloadStatus, onChanged, onToast, provider = 'GOOGLE' }) {
  const P = PROVIDER[provider]
  const [calendars, setCalendars] = useState(null)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  // A new key each time, so the panel starts empty and loads fresh.
  const [historyKey, setHistoryKey] = useState(0)
  const connected = Boolean(status?.connected)

  const loadCalendars = useCallback(async () => {
    try { setCalendars(await P.calendars()) } catch { setCalendars([]) }
  }, [P])
  useEffect(() => { if (connected) loadCalendars() }, [connected, loadCalendars])

  if (!status || !status.configured || !status.allowed) return null

  async function connect() {
    setBusy('connect')
    setMessage('')
    const res = await P.connect()
    setBusy('')
    if (res.ok === false) setMessage(res.message || `${P.name} sign-in did not finish.`)
    if (res.ok) {
      onToast?.(`${P.title} is connected`)
      await reloadStatus()
      try { await P.sync() } catch { /* shown by the status line */ }
      await reloadStatus()
      onChanged()
    }
  }

  async function toggle(cal) {
    setBusy(cal.id)
    setMessage('')
    try {
      const updated = await P.show(cal.id, !cal.shown)
      setCalendars((list) => list.map((c) => (c.id === cal.id ? updated : c)))
      if (updated.shown) await P.sync()
      await reloadStatus()
      await loadCalendars()
      onChanged()
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy('')
    }
  }

  async function syncNow() {
    setBusy('sync')
    setMessage('')
    try {
      const res = await P.sync()
      if (res.failed) setMessage(res.errors?.[0] || 'Some calendars could not be synced.')
      else onToast?.(`${P.title} is up to date`)
      await reloadStatus()
      await loadCalendars()
      onChanged()
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy('')
    }
  }

  if (!connected) {
    const reconnect = status.status === 'NEEDS_RECONNECT'
    // Not connected yet: the "Connect your calendar" card offers it.
    if (!reconnect) return null
    return (
      <section className={`rounded-[5px] border p-3 ${reconnect ? 'border-sun-100 bg-sun-50' : 'border-mist-200 bg-white'}`}>
        <h3 className="m-0 text-[13px] font-semibold text-navy">{reconnect ? `Reconnect ${P.title}` : P.title}</h3>
        <p className="m-0 mb-2.5 mt-1 text-[12.5px] leading-[1.45] text-mist-600">
          {reconnect
            ? `${provider === 'MICROSOFT' ? 'Microsoft' : 'Google'} ended Utessa’s access. Reconnect to see your ${P.name} meetings here again.`
            : provider === 'MICROSOFT'
              ? 'Connect your Microsoft 365 account to see your Outlook meetings here and book Teams calls. Only you will see them.'
              : 'Connect your Google account to see your Google meetings here. Only you will see them.'}
        </p>
        {message && <p className="m-0 mb-2 text-[12px] font-medium text-danger-600">{message}</p>}
        <Button size="sm" onClick={connect} disabled={busy === 'connect'}>{busy === 'connect' ? `Waiting for ${provider === 'MICROSOFT' ? 'Microsoft' : 'Google'}…` : reconnect ? 'Reconnect' : provider === 'MICROSOFT' ? 'Connect Outlook' : 'Connect Google'}</Button>
      </section>
    )
  }

  const problem = (calendars || []).find((c) => c.shown && c.syncStatus === 'ERROR')
  const readable = (calendars || []).filter((c) => c.shown && c.accessRole !== 'freeBusyReader')
  const live = readable.length > 0 && readable.every((c) => c.liveUpdates)
  return (
    <section className="rounded-[5px] border border-mist-200 bg-white">
      <h3 className="m-0 flex items-center gap-1.5 px-3 pb-1.5 pt-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-mist-500">
        <ProviderLogo provider={provider} size={13} />{P.name}
      </h3>
      {calendars === null ? (
        <div className="px-3 pb-3"><Loading /></div>
      ) : (
        <ul className="m-0 list-none p-0 pb-1">
          {calendars.map((c) => {
            const busyOnly = c.accessRole === 'freeBusyReader'
            return (
              <li key={c.id}>
                <label className={`flex items-center gap-2 px-3 py-1 text-[13px] ${busyOnly ? 'cursor-default' : 'cursor-pointer hover:bg-mist-25'}`} title={busyOnly ? 'You can only see busy times on this calendar, so its events can’t be shown.' : undefined}>
                  <input type="checkbox" className="h-[15px] w-[15px]" checked={c.shown && !busyOnly} disabled={busyOnly || busy === c.id} onChange={() => toggle(c)} />
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: c.shown && !busyOnly ? (c.color || GOOGLE_FALLBACK_COLOR) : '#757DA7' }} />
                  <span className={`min-w-0 flex-1 truncate ${c.shown && !busyOnly ? 'text-navy' : 'text-mist-500'}`}>{c.name}</span>
                  {busyOnly ? <span className="text-[11px] text-mist-500">busy only</span> : c.accessRole === 'reader' ? <span className="text-[11px] text-mist-500">view only</span> : null}
                </label>
              </li>
            )
          })}
          {calendars.length === 0 && <li className="px-3 py-1 text-[12.5px] text-mist-500">No calendars found.</li>}
        </ul>
      )}
      {(problem || message) && (
        <p className="m-0 mx-3 mb-2 rounded-[5px] bg-sun-50 px-2.5 py-2 text-[12px] leading-[1.4] text-sun-700">
          {message || `${problem.name}: ${problem.lastSyncError || 'Sync failed. Utessa will try again soon.'}`}
        </p>
      )}
      <div className="border-t border-mist-100 px-3 py-2 text-[12px] leading-[1.5] text-mist-600">
        <div className="flex items-center gap-1.5">
          <span className={`h-[7px] w-[7px] rounded-full ${problem ? 'bg-danger-600' : status.lastSyncedAt ? 'bg-success-600' : 'bg-mist-300'}`} />
          <span>{busy === 'sync' ? 'Syncing…' : status.lastSyncedAt ? `Synced ${fmtRelative(status.lastSyncedAt)}` : 'Not synced yet'}</span>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={syncNow} disabled={busy === 'sync'} className="font-semibold text-brand-700 hover:underline disabled:opacity-50">Sync now</button>
        </div>
        <div className="text-[11.5px] text-mist-500" title={live ? 'Google tells Utessa about changes as they happen.' : readable.find((c) => c.liveUpdatesError)?.liveUpdatesError || `Utessa checks ${P.name} for changes every 10 minutes.`}>
          {live ? 'Live updates on' : 'Checked every 10 minutes'}
          {P.history && (
            <>
              <span aria-hidden="true"> · </span>
              <button type="button" onClick={() => { setHistoryKey((k) => k + 1); setHistoryOpen(true) }} className="font-semibold text-brand-700 hover:underline">Sync history</button>
            </>
          )}
        </div>
        <div className="truncate font-semibold text-navy" title={status.accountEmail}>{status.accountEmail}</div>
        <AppLink to="/app/profile?section=apps" className="text-brand-700 hover:underline">Manage in My profile</AppLink>
      </div>
      {P.history && <SyncHistoryPanel key={historyKey} open={historyOpen} onClose={() => setHistoryOpen(false)} />}
    </section>
  )
}

const SYNC_ACTION = { FULL: 'Full sync', INCREMENTAL: 'Changes', RESYNC: 'Full sync (restarted)', CREATE: 'Meeting created', UPDATE: 'Meeting changed', DELETE: 'Meeting cancelled', UPDATE_SERIES: 'Series changed' }
const SYNC_RESULT = { RETRY: 'Will try again', CONFLICT: 'Changed in Google first', FAILED: 'Failed' }

/** The last 50 sync runs of your own Google connection: counts and errors only, never meeting titles. */
function SyncHistoryPanel({ open, onClose }) {
  const [state, setState] = useState({ rows: null, error: '' })
  useEffect(() => {
    if (!open) return undefined
    let live = true
    calendarApi.googleSyncHistory()
      .then((rows) => { if (live) setState({ rows: rows || [], error: '' }) })
      .catch((err) => { if (live) setState({ rows: [], error: err.message || 'Could not load the sync history.' }) })
    return () => { live = false }
  }, [open])
  return (
    <SidePanel open={open} onClose={onClose} title="Sync history" subtitle="Your last 50 syncs with Google. Meeting titles are never stored here.">
      {state.error && <p className="m-0 mb-3 text-[12.5px] font-medium text-danger-600">{state.error}</p>}
      {!state.rows && !state.error && <Loading />}
      {state.rows && state.rows.length === 0 && !state.error && <p className="m-0 text-[13px] text-mist-600">No syncs yet.</p>}
      {state.rows && state.rows.length > 0 && (
        <ul className="m-0 list-none divide-y divide-mist-100 p-0">
          {state.rows.map((r) => {
            const out = r.direction === 'OUT'
            const counts = out ? '' : [r.changed ? `${r.changed} changed` : null, r.removed ? `${r.removed} removed` : null].filter(Boolean).join(', ') || 'no changes'
            return (
              <li key={r.id} className="py-2.5 text-[13px]">
                <div className="flex items-center gap-2">
                  <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${r.result === 'OK' ? 'bg-success-600' : r.result === 'FAILED' ? 'bg-danger-600' : 'bg-sun-500'}`} />
                  <span className="font-semibold text-navy">{out ? 'To Google' : 'From Google'}</span>
                  <span className="text-mist-600">· {SYNC_ACTION[r.action] || r.action}</span>
                  <span className="ml-auto shrink-0 text-[11.5px] text-mist-500" title={new Date(r.at).toLocaleString()}>{fmtRelative(r.at)}</span>
                </div>
                <div className="mt-0.5 pl-[15px] text-[12px] text-mist-600">
                  {[r.calendarName, r.result === 'OK' ? counts : SYNC_RESULT[r.result] || r.result].filter(Boolean).join(' · ')}
                </div>
                {r.error && <div className={`mt-0.5 pl-[15px] text-[12px] ${r.result === 'FAILED' ? 'text-danger-600' : 'text-mist-600'}`}>{r.error}</div>}
              </li>
            )
          })}
        </ul>
      )}
    </SidePanel>
  )
}

const fmtClock = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const fmtDay = (d) => d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })

/** "Wednesday, Dec 16 · 9:00 – 10:00 AM" (or dates for all-day events). */
export function whenLabel(e) {
  if (e.allDay && e.startDate) {
    const s = new Date(`${e.startDate}T00:00`)
    const last = new Date(`${e.endDate || e.startDate}T00:00`)
    last.setDate(last.getDate() - 1)
    return last > s ? `${fmtDay(s)} – ${fmtDay(last)} · all day` : `${fmtDay(s)} · all day`
  }
  const s = new Date(e.startsAt)
  const en = new Date(e.endsAt)
  return s.toDateString() === en.toDateString()
    ? `${fmtDay(s)} · ${fmtClock(s)} – ${fmtClock(en)}`
    : `${fmtDay(s)} ${fmtClock(s)} – ${fmtDay(en)} ${fmtClock(en)}`
}

/**
 * Side panel for one Google event: details, Join / Copy Meet link, and — when Google lets the person change it —
 * Edit, Cancel meeting and Retry. onEdit(detail) opens the meeting form; onChanged() reloads the calendar.
 */
export function GoogleEventPanel({ eventId, openNotes = false, onClose, onEdit, onChanged, onToast }) {
  const [state, setState] = useState({ id: null, data: null, error: '' })
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState('')
  const [actionError, setActionError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [note, setNote] = useState(null)
  useEffect(() => {
    if (!eventId) return undefined
    let live = true
    calendarApi.event(eventId)
      .then((data) => { if (live) setState({ id: eventId, data, error: '' }) })
      .catch((err) => { if (live) setState({ id: eventId, data: null, error: err.message || 'Could not load this event.' }) })
    return () => { live = false }
  }, [eventId, version])
  const [seenId, setSeenId] = useState(eventId)
  if (seenId !== eventId) {
    setSeenId(eventId)
    setActionError('')
    setCancelling(false)
    setNote(null)
  }

  async function retry() {
    setBusy('retry')
    setActionError('')
    try {
      await calendarApi.retryMeeting(eventId)
      onToast?.('Sent to Google')
      setVersion((x) => x + 1)
      onChanged?.()
    } catch (err) {
      setActionError(err.message)
      if (err.status === 409) { setVersion((x) => x + 1); onChanged?.() }
    } finally {
      setBusy('')
    }
  }

  async function copyLink(url) {
    try {
      await navigator.clipboard.writeText(url)
      onToast?.(`${outlook ? 'Teams' : 'Meet'} link copied`)
    } catch {
      setActionError('Could not copy. Select the link and copy it yourself: ' + url)
    }
  }

  const loaded = state.id === eventId ? state : { data: null, error: '' }
  const e = loaded.data?.event
  const meet = safeUrl(e?.meetUrl)
  const google = safeUrl(e?.htmlLink)
  const outlook = e?.provider === 'MICROSOFT'
  const where = outlook ? 'Outlook' : 'Google'
  const title = e ? (e.title || (e.privateEvent ? 'Busy' : '(No title)')) : 'Event'

  return (
    <SidePanel open={Boolean(eventId)} onClose={onClose} width="w-[420px]" title={title} subtitle={e ? whenLabel(e) : null}>
      {loaded.error && <p className="m-0 text-[13px] text-danger-600">{loaded.error}</p>}
      {!e && !loaded.error && <Loading />}
      {e && (
        <div className="text-[13px] text-mist-700">
          <div className="mb-3 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-mist-50 px-2 py-0.5 text-[11.5px] font-semibold text-mist-700">
              <span className="h-2 w-2 rounded-full" style={{ background: e.color || GOOGLE_FALLBACK_COLOR }} />{where} · {e.calendarName}
            </span>
            {e.kind && <span className="rounded-[5px] bg-brand-50 px-2 py-0.5 text-[11.5px] font-semibold text-brand-700">{KIND_LABEL[e.kind] || e.kind}</span>}
            {e.myResponse && <span className="rounded-[5px] bg-mist-50 px-2 py-0.5 text-[11.5px] font-semibold text-mist-700">{RESPONSE_LABEL[e.myResponse] || e.myResponse}</span>}
            {e.recurring && <span className="rounded-[5px] bg-mist-50 px-2 py-0.5 text-[11.5px] font-semibold text-mist-700">Repeats</span>}
            {e.privateEvent && <span className="rounded-[5px] bg-mist-50 px-2 py-0.5 text-[11.5px] font-semibold text-mist-700">Private</span>}
          </div>
          {e.writeStatus === 'PENDING' && (
            <p className="m-0 mb-3 rounded-[5px] bg-mist-50 px-3 py-2 text-[12.5px] text-mist-700">Saved in Utessa. Waiting to reach Google — Utessa keeps trying.{e.writeError ? ` (${e.writeError})` : ''}</p>
          )}
          {e.writeStatus === 'FAILED' && (
            <div className="mb-3 rounded-[5px] bg-sun-50 px-3 py-2 text-[12.5px] text-sun-700">
              {e.writeError || 'This change did not reach Google.'}
              <div className="mt-1.5"><Button size="sm" onClick={retry} disabled={busy === 'retry'}>{busy === 'retry' ? 'Trying…' : 'Retry'}</Button></div>
            </div>
          )}
          {e.writeStatus === 'NONE' && e.writeError && <p className="m-0 mb-3 rounded-[5px] bg-sun-50 px-3 py-2 text-[12.5px] text-sun-700">{e.writeError}</p>}
          {!outlook && e.meetStatus === 'PENDING' && e.writeStatus === 'NONE' && !meet && <p className="m-0 mb-3 text-[12.5px] text-mist-600">Google is still making the Meet link. It will appear here in a moment.</p>}
          {e.meetStatus === 'FAILED' && e.writeStatus === 'NONE' && (
            <div className="mb-3 rounded-[5px] bg-sun-50 px-3 py-2 text-[12.5px] text-sun-700">
              Google could not add a Meet link. Meet may be turned off for this Google account.
              {e.canEdit && <div className="mt-1.5"><Button size="sm" onClick={retry} disabled={busy === 'retry'}>{busy === 'retry' ? 'Trying…' : 'Try again'}</Button></div>}
            </div>
          )}
          {actionError && <p className="m-0 mb-3 text-[12.5px] font-medium text-danger-600">{actionError}</p>}
          {(meet || google || e.canEdit) && (
            <div className="mb-4 flex flex-wrap gap-2">
              {meet && <a href={meet} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-[5px] bg-brand-600 px-3.5 text-[13px] font-semibold text-white hover:bg-brand-700">{{ Zoom: 'Join Zoom meeting', Teams: 'Join Teams meeting', Meet: 'Join Google Meet' }[eventCallName(e)]}</a>}
              {meet && <button type="button" onClick={() => copyLink(meet)} className="inline-flex h-9 items-center rounded-[5px] border border-mist-300 bg-white px-3.5 text-[13px] font-semibold text-navy hover:bg-mist-50">Copy link</button>}
              {e.canEdit && e.writeStatus !== 'PENDING' && <button type="button" onClick={() => onEdit?.(loaded.data)} className="inline-flex h-9 items-center rounded-[5px] border border-mist-300 bg-white px-3.5 text-[13px] font-semibold text-navy hover:bg-mist-50">Edit</button>}
              {google && <a href={google} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-[5px] border border-mist-300 bg-white px-3.5 text-[13px] font-semibold text-navy hover:bg-mist-50">Open in {where}</a>}
              {e.canEdit && <button type="button" onClick={() => setCancelling(true)} className="inline-flex h-9 items-center rounded-[5px] px-2 text-[13px] font-semibold text-danger-600 hover:bg-danger-50">Cancel meeting</button>}
            </div>
          )}
          {meet && <p className="m-0 -mt-2 mb-3 select-all break-all text-[12px] text-mist-500">{meet}</p>}
          {e.location && <Section title="Location"><p className="m-0 whitespace-pre-line">{e.location}</p></Section>}
          {loaded.data.description && <Section title="Details"><p className="m-0 whitespace-pre-line break-words leading-[1.5]">{loaded.data.description}</p></Section>}
          {e.aiNotes && <AiNotesSection event={e} autoOpen={openNotes} onToast={onToast} />}
          {loaded.data.crm && (
            <Section title="Linked records">
              <div className="space-y-0.5">
                {loaded.data.crm.patientId && <div>Patient: <AppLink to={`/app/crm/patients/${loaded.data.crm.patientId}`} className="font-semibold text-brand-700 hover:underline">{loaded.data.crm.patientName || 'Open'}</AppLink></div>}
                {loaded.data.crm.opportunityId && <div>Opportunity: <AppLink to={`/app/crm/opportunities/${loaded.data.crm.opportunityId}`} className="font-semibold text-brand-700 hover:underline">{loaded.data.crm.opportunityName || 'Open'}</AppLink></div>}
                {loaded.data.crm.referralId && <div>{loaded.data.crm.referralLabel || 'Referral'}</div>}
                {loaded.data.crm.appointmentId && <div>Appointment: {loaded.data.crm.appointmentLabel || 'Telehealth visit'}</div>}
              </div>
              {loaded.data.crm.neutralTitle && <p className="m-0 mt-1.5 text-[11.5px] text-mist-500">Google Calendar shows a neutral title and no details. The title and details here stay in Utessa.</p>}
              {loaded.data.crm.patientInvite === 'AGREED' && <p className="m-0 mt-1 text-[11.5px] text-mist-500">The patient was invited by email with their verbal agreement (no consent on file).</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setNote('notes')}>Add notes</Button>
                <Button size="sm" variant="secondary" onClick={() => setNote('followUp')}>Add follow-up</Button>
              </div>
            </Section>
          )}
          {(e.organizerEmail || e.organizerName) && (
            <Section title="Organizer"><p className="m-0">{e.organizerSelf ? 'You' : e.organizerName || e.organizerEmail}{e.organizerEmail && (e.organizerSelf || e.organizerName) ? ` (${e.organizerEmail})` : ''}</p></Section>
          )}
          {loaded.data.attendees.length > 0 && (
            <Section title={`Guests · ${loaded.data.attendees.length}`}>
              <ul className="m-0 list-none space-y-1 p-0">
                {loaded.data.attendees.map((a, i) => (
                  <li key={`${a.email}-${i}`} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-navy">{a.name || a.email}{a.self ? ' (you)' : ''}</span>
                    <span className="shrink-0 text-[11.5px] text-mist-500">{[a.organizer ? 'Organizer' : null, a.optional ? 'Optional' : null, RESPONSE_LABEL[a.response]].filter(Boolean).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {!e.canEdit && (
            <p className="m-0 mt-3 rounded-[5px] bg-mist-50 px-3 py-2 text-[12px] leading-[1.45] text-mist-600">
              Only the organizer can change this meeting. Open it in {where} to reply or suggest a new time.
            </p>
          )}
        </div>
      )}
      {e && loaded.data.crm && (
        <MeetingNoteModals
          which={note}
          meeting={{ id: e.id, title: e.title }}
          onClose={() => setNote(null)}
          onDone={(msg) => { setNote(null); onToast?.(msg) }}
        />
      )}
      {e && (
        <CancelMeetingModal
          open={cancelling}
          event={e}
          hasGuests={loaded.data.attendees.some((a) => !a.self)}
          onClose={() => setCancelling(false)}
          onDone={() => { setCancelling(false); onToast?.('Meeting cancelled'); onChanged?.(); onClose() }}
        />
      )}
    </SidePanel>
  )
}

/** Cancel a meeting: this event or the whole series, and whether Google emails the guests. */
function CancelMeetingModal({ open, event, hasGuests, onClose, onDone }) {
  const [scope, setScope] = useState('ONE')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await calendarApi.deleteMeeting(event.id, { scope, notify: hasGuests && notify })
      onDone()
    } catch (err) {
      setError(err.message || 'Could not cancel the meeting.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      size="sm"
      title="Cancel meeting?"
      subtitle={`It is removed from ${event.provider === 'MICROSOFT' ? 'Outlook' : 'Google Calendar'}.`}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[12.5px] font-medium text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose} disabled={busy}>Keep it</Button>
          <Button variant="danger" onClick={confirm} disabled={busy}>{busy ? 'Cancelling…' : 'Cancel meeting'}</Button>
        </>
      }
    >
      <div className="grid gap-2 text-[13px] text-mist-700">
        {event.recurring && event.writeStatus !== 'PENDING' && (
          <>
            <label className="flex items-center gap-2"><input type="radio" checked={scope === 'ONE'} onChange={() => setScope('ONE')} />Only this event</label>
            <label className="flex items-center gap-2"><input type="radio" checked={scope === 'ALL'} onChange={() => setScope('ALL')} />This and every other event in the series</label>
          </>
        )}
        {hasGuests && (
          <label className="mt-1 flex items-center gap-2"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />Email the guests that it is cancelled</label>
        )}
        {!event.recurring && !hasGuests && <p className="m-0">“{event.title || 'This meeting'}” will be removed.</p>}
      </div>
    </Modal>
  )
}

export function Section({ title, children }) {
  return (
    <div className="border-t border-mist-100 py-3">
      <h4 className="m-0 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-mist-500">{title}</h4>
      {children}
    </div>
  )
}
