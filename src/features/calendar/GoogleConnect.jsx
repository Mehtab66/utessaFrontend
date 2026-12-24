import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import Icon from '../../shared/ui/Icon'
import { Alert, Button, Card, ConfirmModal, DetailGrid, Loading, Pill, fmtDate, fmtDateTime } from '../crm/ui'
import { ACCESS_LABEL, calendarApi, connectGoogle, connectMicrosoft, connectZoom } from './calendarApi'
import { GoogleLogo, MicrosoftLogo, ZoomLogo } from '../../shared/ui/BrandLogos'

/** The signed-in person's Google connection status, with reload. */
export function useGoogleStatus() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const reload = useCallback(async () => {
    try {
      setStatus(await calendarApi.googleStatus())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])
  useEffect(() => { reload() }, [reload])
  return { status, error, reload }
}

/** Runs the popup flow and reports the result. */
function useConnect(onDone) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const connect = useCallback(async () => {
    setBusy(true)
    setMessage('')
    const res = await connectGoogle()
    setBusy(false)
    if (res.ok === false) setMessage(res.message || 'Google sign-in did not finish.')
    await onDone?.(res)
  }, [onDone])
  return { busy, message, connect }
}

/** The signed-in person's Microsoft 365 / Outlook connection status, with reload. */
export function useMicrosoftStatus() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const reload = useCallback(async () => {
    try {
      setStatus(await calendarApi.microsoftStatus())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])
  useEffect(() => { reload() }, [reload])
  return { status, error, reload }
}

export function useZoomStatus() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState('')
  const reload = useCallback(async () => {
    try {
      setStatus(await calendarApi.zoomStatus())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])
  useEffect(() => { reload() }, [reload])
  return { status, error, reload }
}

const dismissKey = (userId) => `utessa:google-prompt-dismissed:${userId}`

/**
 * One line asking the person to connect Google Calendar (after signup, on Home and Calendar).
 * "Not connected" can be dismissed; "needs reconnecting" stays until fixed.
 */
export function GoogleConnectPrompt({ className = 'mb-5' }) {
  const { user } = useAuth()
  const { status, reload } = useGoogleStatus()
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(dismissKey(user?.userId)) === '1' } catch { return false }
  })
  const [done, setDone] = useState('')
  const { busy, message, connect } = useConnect(useCallback(async (res) => {
    if (res.ok) setDone(res.message || 'Google Calendar is connected.')
    await reload()
  }, [reload]))

  if (done) {
    return <div className={className}><Alert tone="info">{done}</Alert></div>
  }
  if (!status || !status.configured || !status.allowed || status.connected) return null
  const reconnect = status.status === 'NEEDS_RECONNECT'
  if (!reconnect && dismissed) return null

  function dismiss() {
    try { localStorage.setItem(dismissKey(user?.userId), '1') } catch { /* private mode */ }
    setDismissed(true)
  }

  return (
    <div className={className}>
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-[5px] border px-4 py-3 ${reconnect ? 'border-sun-100 bg-sun-50' : 'border-mist-200 bg-white'}`}>
        <div className="min-w-0">
          <p className="m-0 text-[13.5px] font-semibold text-navy">
            {reconnect ? 'Your Google Calendar needs to be connected again' : 'Connect your Google Calendar'}
          </p>
          <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
            {reconnect
              ? 'Google ended Utessa’s access. Reconnect to keep your calendar and meetings in step.'
              : <>See your meetings in Utessa and add Google Meet links. Google will suggest <b className="font-semibold">{status.loginEmail}</b>; you only need to click Allow.</>}
          </p>
          {message && <p className="m-0 mt-1 text-[12.5px] font-medium text-danger-600">{message}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={connect} disabled={busy}><GoogleLogo size={16} />{busy ? 'Waiting for Google…' : reconnect ? 'Reconnect' : 'Connect Google Calendar'}</Button>
          {!reconnect && (
            <button type="button" onClick={dismiss} className="flex h-8 w-8 items-center justify-center rounded-[5px] text-mist-500 hover:bg-mist-50 hover:text-navy" aria-label="Hide this message">
              <Icon name="x" className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** "Google Calendar" card on My profile: connect, account details, calendars, disconnect. */
export function GoogleAccountCard({ className = '' }) {
  const { status, error: statusError, reload } = useGoogleStatus()
  const [calendars, setCalendars] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [confirm, setConfirm] = useState(false)

  const loadCalendars = useCallback(async () => {
    try {
      setCalendars(await calendarApi.googleCalendars())
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    if (status?.connected) loadCalendars()
    else setCalendars(null)
  }, [status?.connected, loadCalendars])

  const { busy, message, connect } = useConnect(useCallback(async (res) => {
    if (res.ok) setNotice(res.message || 'Google Calendar is connected.')
    await reload()
  }, [reload]))

  async function refresh() {
    setRefreshing(true)
    setError('')
    try {
      setCalendars(await calendarApi.googleRefreshCalendars())
    } catch (err) {
      setError(err.message)
      reload()
    }
    setRefreshing(false)
  }

  async function toggle(cal) {
    setError('')
    setCalendars((list) => list.map((c) => (c.id === cal.id ? { ...c, shown: !cal.shown } : c)))
    try {
      await calendarApi.googleShowCalendar(cal.id, !cal.shown)
    } catch (err) {
      setError(err.message)
      loadCalendars()
    }
  }

  const [allowing, setAllowing] = useState(false)
  async function allowTranscripts() {
    setAllowing(true)
    setError('')
    const res = await connectGoogle({ meet: true })
    setAllowing(false)
    if (res.ok === false) setError(res.message || 'Google did not allow it.')
    if (res.ok) setNotice('Utessa can now read your Meet transcripts for AI notes.')
    await reload()
  }

  async function disconnect() {
    try {
      await calendarApi.googleDisconnect()
      setConfirm(false)
      setNotice('Google Calendar is disconnected. Utessa no longer has access to your Google account.')
      await reload()
    } catch (err) {
      setConfirm(false)
      setError(err.message)
    }
  }

  const s = status
  const pill = !s ? null
    : s.connected ? <Pill tone="green" dot>Connected</Pill>
      : s.status === 'NEEDS_RECONNECT' ? <Pill tone="amber" dot>Needs reconnecting</Pill>
        : <Pill tone="gray" dot>Not connected</Pill>

  return (
    <Card
      className={className}
      title={<span className="flex flex-wrap items-center gap-2"><GoogleLogo size={18} />Google Calendar {pill}</span>}
      subtitle="Connect your own Google account to see your calendar in Utessa and add Google Meet links to meetings. Only you can see your calendar; your team sees busy times only."
      actions={s?.connected ? <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>Disconnect</Button> : null}
    >
      {!s && !statusError ? <Loading /> : (
        <div className="space-y-4">
          <Alert>{statusError || error || message}</Alert>
          {notice && <Alert tone="info">{notice}</Alert>}

          {s && !s.configured && (
            <Alert tone="warn">
              Google Calendar isn’t set up on the server yet.
              {s.redirectUri
                ? <> Add GOOGLE_ENABLED=true, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the backend .env and restart it. The redirect URI to register in Google Cloud is <code className="break-all">{s.redirectUri}</code>.</>
                : ' Ask your practice owner or admin.'}
            </Alert>
          )}
          {s?.configured && !s.allowed && (
            <Alert tone="warn">Your practice has turned off Google Calendar connections. Ask your practice owner or admin.</Alert>
          )}

          {s?.configured && s.allowed && !s.connected && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
              <p className="m-0 text-[13px] text-mist-700">
                {s.status === 'NEEDS_RECONNECT'
                  ? <>Google ended Utessa’s access{s.accountEmail ? <> to <b className="font-semibold">{s.accountEmail}</b></> : null}. {s.lastError}</>
                  : <>Google will suggest <b className="font-semibold">{s.loginEmail}</b>. You can pick a different Google account on Google’s screen.</>}
              </p>
              <Button variant="secondary" onClick={connect} disabled={busy}><GoogleLogo size={16} />{busy ? 'Waiting for Google…' : s.status === 'NEEDS_RECONNECT' ? 'Reconnect' : 'Connect Google Calendar'}</Button>
            </div>
          )}

          {s?.connected && (
            <>
              <DetailGrid
                items={[
                  ['Google account', s.accountName ? `${s.accountName} · ${s.accountEmail}` : s.accountEmail],
                  ['Account type', s.workspaceAccount ? `Google Workspace (${s.hostedDomain})` : 'Personal Google account'],
                  ['Time zone', s.timeZone],
                  ['Connected', fmtDate(s.connectedAt)],
                ]}
              />
              {s.accountEmail && s.loginEmail && s.accountEmail.toLowerCase() !== s.loginEmail.toLowerCase() && (
                <p className="m-0 text-[12.5px] text-mist-600">This Google account is different from your Utessa login ({s.loginEmail}).</p>
              )}
              {s.aiNotesEnabled && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
                  <div className="min-w-0">
                    <p className="m-0 text-[13px] font-semibold text-navy">AI meeting notes</p>
                    <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
                      {!s.workspaceAccount
                        ? 'Needs a Google Workspace account with Meet transcripts.'
                        : s.meetTranscripts
                          ? 'Allowed. Utessa can read the Meet transcripts of meetings you ask AI notes for, after they end.'
                          : 'Let Utessa read the Meet transcripts of meetings you ask AI notes for. Nothing is read until you tick AI notes on a meeting.'}
                    </p>
                  </div>
                  {s.workspaceAccount && !s.meetTranscripts && (
                    <Button size="sm" variant="secondary" disabled={allowing} onClick={allowTranscripts}>{allowing ? 'Waiting for Google…' : 'Allow transcripts'}</Button>
                  )}
                </div>
              )}

              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="m-0 text-[13px] font-semibold text-navy">Calendars to show in Utessa</p>
                  <Button size="sm" variant="secondary" onClick={refresh} disabled={refreshing}>{refreshing ? 'Reading…' : 'Refresh list'}</Button>
                </div>
                {!calendars ? <Loading /> : calendars.length === 0 ? (
                  <p className="m-0 rounded-[5px] border border-dashed border-mist-200 px-3 py-4 text-center text-[12.5px] text-mist-600">No calendars found. Click Refresh list.</p>
                ) : (
                  <ul className="m-0 list-none divide-y divide-mist-100 rounded-[5px] border border-mist-200 p-0">
                    {calendars.map((c) => (
                      <li key={c.id}>
                        <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-mist-25">
                          <input type="checkbox" checked={c.shown} onChange={() => toggle(c)} className="h-4 w-4 accent-brand-600" />
                          <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color || '#757DA7' }} />
                          <span className="min-w-0 flex-1 truncate text-[13px] text-navy">{c.name}</span>
                          {c.primary && <Pill tone="gray">Primary</Pill>}
                          <span className="shrink-0 text-[12px] text-mist-500">{ACCESS_LABEL[c.accessRole] || c.accessRole}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirm}
        title="Disconnect Google Calendar?"
        message="Utessa will stop seeing your Google calendars, and your access is ended at Google too. Nothing in your Google Calendar is deleted. You can connect again at any time."
        confirmLabel="Disconnect"
        onConfirm={disconnect}
        onClose={() => setConfirm(false)}
      />
    </Card>
  )
}

/** "Outlook Calendar" card on My profile (Microsoft 365): connect, account, calendars, disconnect. */
export function MicrosoftAccountCard({ className = '' }) {
  const { status: s, error: statusError, reload } = useMicrosoftStatus()
  const [calendars, setCalendars] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState(false)

  const loadCalendars = useCallback(async () => {
    try { setCalendars(await calendarApi.microsoftCalendars()) } catch (err) { setError(err.message) }
  }, [])
  useEffect(() => {
    if (s?.connected) loadCalendars()
    else setCalendars(null)
  }, [s?.connected, loadCalendars])

  // Hidden until the server has Microsoft credentials and the practice allows it (keeps My profile short).
  if (!s || !s.configured || !s.allowed) return null

  async function connect() {
    setBusy('connect')
    setError('')
    const res = await connectMicrosoft()
    setBusy('')
    if (res.ok === false) setError(res.message || 'Microsoft sign-in did not finish.')
    if (res.ok) {
      setNotice(res.message || 'Outlook Calendar is connected.')
      try { await calendarApi.microsoftSync() } catch { /* shown on the Calendar page */ }
    }
    await reload()
  }
  async function refresh() {
    setBusy('refresh')
    setError('')
    try { setCalendars(await calendarApi.microsoftRefreshCalendars()) } catch (err) { setError(err.message); reload() }
    setBusy('')
  }
  async function toggle(cal) {
    setError('')
    setCalendars((list) => list.map((c) => (c.id === cal.id ? { ...c, shown: !cal.shown } : c)))
    try { await calendarApi.microsoftShowCalendar(cal.id, !cal.shown) } catch (err) { setError(err.message); loadCalendars() }
  }
  async function disconnect() {
    try {
      await calendarApi.microsoftDisconnect()
      setConfirm(false)
      setNotice('Outlook Calendar is disconnected. Utessa deleted its access to your Microsoft account.')
      await reload()
    } catch (err) {
      setConfirm(false)
      setError(err.message)
    }
  }

  const pill = s.connected ? <Pill tone="green" dot>Connected</Pill>
    : s.status === 'NEEDS_RECONNECT' ? <Pill tone="amber" dot>Needs reconnecting</Pill>
      : <Pill tone="gray" dot>Not connected</Pill>
  return (
    <Card
      className={className}
      title={<span className="flex flex-wrap items-center gap-2"><MicrosoftLogo size={16} />Outlook Calendar {pill}</span>}
      subtitle="Connect your Microsoft 365 work account to see your Outlook calendar in Utessa and add Microsoft Teams links to meetings. Only you can see your calendar."
      actions={s.connected ? <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>Disconnect</Button> : null}
    >
      <div className="space-y-4">
        <Alert>{statusError || error}</Alert>
        {notice && <Alert tone="info">{notice}</Alert>}
        {!s.connected && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
            <p className="m-0 text-[13px] text-mist-700">
              {s.status === 'NEEDS_RECONNECT'
                ? <>Microsoft ended Utessa’s access{s.accountEmail ? <> to <b className="font-semibold">{s.accountEmail}</b></> : null}. {s.lastError}</>
                : 'Microsoft will ask you to sign in and allow Utessa to read and manage your calendar.'}
            </p>
            <Button variant="secondary" onClick={connect} disabled={busy === 'connect'}><MicrosoftLogo size={15} />{busy === 'connect' ? 'Waiting for Microsoft…' : s.status === 'NEEDS_RECONNECT' ? 'Reconnect' : 'Connect Outlook'}</Button>
          </div>
        )}
        {s.connected && (
          <>
            <DetailGrid items={[['Microsoft account', s.accountName ? `${s.accountName} · ${s.accountEmail}` : s.accountEmail], ['Connected', fmtDate(s.connectedAt)]]} />
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="m-0 text-[13px] font-semibold text-navy">Calendars to show in Utessa</p>
                <Button size="sm" variant="secondary" onClick={refresh} disabled={busy === 'refresh'}>{busy === 'refresh' ? 'Reading…' : 'Refresh list'}</Button>
              </div>
              {!calendars ? <Loading /> : calendars.length === 0 ? (
                <p className="m-0 rounded-[5px] border border-dashed border-mist-200 px-3 py-4 text-center text-[12.5px] text-mist-600">No calendars found. Click Refresh list.</p>
              ) : (
                <ul className="m-0 list-none divide-y divide-mist-100 rounded-[5px] border border-mist-200 p-0">
                  {calendars.map((c) => (
                    <li key={c.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-mist-25">
                        <input type="checkbox" checked={c.shown} onChange={() => toggle(c)} className="h-4 w-4 accent-brand-600" />
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color || '#757DA7' }} />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-navy">{c.name}</span>
                        {c.primary && <Pill tone="gray">Primary</Pill>}
                        <span className="shrink-0 text-[12px] text-mist-500">{ACCESS_LABEL[c.accessRole] || c.accessRole}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
      <ConfirmModal
        open={confirm}
        title="Disconnect Outlook Calendar?"
        message="Utessa will stop seeing your Outlook calendars and deletes its access. Nothing in Outlook is deleted. You can connect again at any time."
        confirmLabel="Disconnect"
        onConfirm={disconnect}
        onClose={() => setConfirm(false)}
      />
    </Card>
  )
}

/** My profile: the person's own Zoom account, used for Zoom links on meetings. Hidden until set up and allowed. */
export function ZoomAccountCard({ className = '' }) {
  const { status: s, error: statusError, reload } = useZoomStatus()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  if (!s || !s.configured || !s.allowed) return null

  async function connect() {
    setBusy(true)
    setError('')
    const res = await connectZoom()
    setBusy(false)
    if (res.ok === false) setError(res.message || 'Zoom sign-in did not finish.')
    if (res.ok) setNotice(res.message || 'Zoom is connected.')
    await reload()
  }
  async function disconnect() {
    try {
      await calendarApi.zoomDisconnect()
      setConfirm(false)
      setNotice('Zoom is disconnected. Utessa deleted its access to your Zoom account.')
      await reload()
    } catch (err) {
      setConfirm(false)
      setError(err.message)
    }
  }

  const pill = s.connected ? <Pill tone="green" dot>Connected</Pill>
    : s.status === 'NEEDS_RECONNECT' ? <Pill tone="amber" dot>Needs reconnecting</Pill>
      : <Pill tone="gray" dot>Not connected</Pill>
  return (
    <Card
      className={className}
      title={<span className="flex flex-wrap items-center gap-2"><ZoomLogo size={18} />Zoom {pill}</span>}
      subtitle="Connect your Zoom account to add Zoom links to meetings you schedule in Utessa. Zoom is not offered for patient meetings."
      actions={s.connected ? <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>Disconnect</Button> : null}
    >
      <div className="space-y-4">
        <Alert>{statusError || error}</Alert>
        {notice && <Alert tone="info">{notice}</Alert>}
        {!s.connected && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
            <p className="m-0 text-[13px] text-mist-700">
              {s.status === 'NEEDS_RECONNECT'
                ? <>Zoom ended Utessa’s access{s.accountEmail ? <> to <b className="font-semibold">{s.accountEmail}</b></> : null}. {s.lastError}</>
                : 'Zoom will ask you to sign in and allow Utessa to make, change and delete your Zoom meetings.'}
            </p>
            <Button variant="secondary" onClick={connect} disabled={busy}><ZoomLogo size={16} />{busy ? 'Waiting for Zoom…' : s.status === 'NEEDS_RECONNECT' ? 'Reconnect' : 'Connect Zoom'}</Button>
          </div>
        )}
        {s.connected && (
          <>
            <DetailGrid items={[['Zoom account', s.accountName ? `${s.accountName} · ${s.accountEmail}` : s.accountEmail], ['Connected', fmtDate(s.connectedAt)]]} />
            <p className="m-0 text-[12.5px] text-mist-600">When you schedule a meeting, choose Zoom under Video call. Utessa adds the Zoom link to the invite and moves or deletes the Zoom meeting when you change or cancel the meeting.</p>
          </>
        )}
      </div>
      <ConfirmModal
        open={confirm}
        title="Disconnect Zoom?"
        message="Utessa deletes its access to your Zoom account. Zoom links already sent in invites keep working, but Utessa can no longer move or delete those Zoom meetings."
        confirmLabel="Disconnect"
        onConfirm={disconnect}
        onClose={() => setConfirm(false)}
      />
    </Card>
  )
}

const ACTION_LABEL = {
  GOOGLE_CONNECTED: 'Connected Google',
  GOOGLE_DISCONNECTED: 'Disconnected Google',
  GOOGLE_NEEDS_RECONNECT: 'Google access ended',
  GOOGLE_REMOVED_WITH_MEMBER: 'Removed with the person',
  SETTINGS_CHANGED: 'Settings changed',
  MICROSOFT_CONNECTED: 'Connected Outlook',
  MICROSOFT_DISCONNECTED: 'Disconnected Outlook',
  MICROSOFT_NEEDS_RECONNECT: 'Outlook access ended',
  ZOOM_CONNECTED: 'Connected Zoom',
  ZOOM_DISCONNECTED: 'Disconnected Zoom',
  ZOOM_NEEDS_RECONNECT: 'Zoom access ended',
  ZOOM_REMOVED_IN_ZOOM: 'Removed the Utessa app in Zoom',
  TRANSCRIPT_CONSENT: 'Patient agreed to transcription',
  TRANSCRIPT_READ: 'Transcript read',
  AI_NOTES_MADE: 'AI notes drafted',
  AI_NOTES_APPROVED: 'AI notes approved',
  AI_NOTES_DISCARDED: 'AI notes discarded',
}

/** Owner/admin card on Practice settings: allow Google, who is connected, history. */
export function GoogleCalendarSettingsCard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)
  const [confirmBaa, setConfirmBaa] = useState(false)
  const [confirmAiBaa, setConfirmAiBaa] = useState(false)
  const [confirmMsOff, setConfirmMsOff] = useState(false)
  const [confirmZoomOff, setConfirmZoomOff] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await calendarApi.settings())
    } catch (err) {
      setError(err.message)
    }
  }, [])
  useEffect(() => { load() }, [load])

  async function save(googleEnabled) {
    setSaving(true)
    setError('')
    try {
      setData(await calendarApi.saveSettings({ googleEnabled }))
      setConfirmOff(false)
    } catch (err) {
      setError(err.message)
      setConfirmOff(false)
    }
    setSaving(false)
  }

  /** Patient-meeting rules: only the changed field is sent. */
  async function saveRule(change) {
    setSaving(true)
    setError('')
    try {
      setData(await calendarApi.saveSettings({ googleEnabled: data.googleEnabled, ...change }))
      setConfirmBaa(false)
      setConfirmAiBaa(false)
      setConfirmMsOff(false)
      setConfirmZoomOff(false)
    } catch (err) {
      setError(err.message)
    }
    setSaving(false)
  }

  const connectedCount = data?.people?.length || 0
  const msCount = (data?.people || []).filter((x) => x.provider === 'MICROSOFT').length
  const zoomCount = (data?.people || []).filter((x) => x.provider === 'ZOOM').length

  return (
    <Card title="Calendars and meetings" subtitle="Each person connects their own Google or Outlook account from My profile. Nobody, including owners and admins, can see another person’s calendar.">
      {!data && !error ? <Loading /> : (
        <div className="space-y-4">
          <Alert>{error}</Alert>
          {data && !data.configured && (
            <Alert tone="warn">
              Google isn’t set up on the server yet. Add GOOGLE_ENABLED=true, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the backend .env and restart it.
              Register this redirect URI on the Google OAuth client: <code className="break-all">{data.redirectUri}</code>
            </Alert>
          )}
          {data && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
                <div>
                  <p className="m-0 text-[13.5px] font-semibold text-navy">Allow Google Calendar connections</p>
                  <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
                    {data.googleEnabled ? 'People in this practice can connect their Google account.' : 'Nobody in this practice can connect a Google account.'}
                  </p>
                </div>
                <Button
                  variant={data.googleEnabled ? 'secondary' : 'primary'}
                  disabled={saving}
                  onClick={() => (data.googleEnabled ? (connectedCount ? setConfirmOff(true) : save(false)) : save(true))}
                >
                  {saving ? 'Saving…' : data.googleEnabled ? 'Turn off' : 'Turn on'}
                </Button>
              </div>

              <div className="rounded-[5px] border border-mist-200 px-4 py-3">
                <p className="m-0 text-[13.5px] font-semibold text-navy">Meetings with patients</p>
                <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
                  Rules for Google meetings linked to a patient, lead, opportunity, referral or appointment. Using Google Meet does not by
                  itself make the practice HIPAA compliant: the practice needs a signed Google BAA and a Google Workspace plan that it covers.
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-mist-100 pt-3">
                  <div className="min-w-0">
                    <p className="m-0 text-[13px] font-semibold text-navy">Google BAA (Business Associate Agreement)</p>
                    <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
                      {data.baaConfirmedAt
                        ? `Confirmed by ${data.baaConfirmedByName || 'an admin'} on ${new Date(data.baaConfirmedAt).toLocaleDateString()}.`
                        : 'Not confirmed. Meetings can’t be linked to patients until an owner or admin confirms it.'}
                    </p>
                  </div>
                  {data.baaConfirmedAt
                    ? <Button variant="secondary" size="sm" disabled={saving} onClick={() => saveRule({ baaConfirmed: false })}>Remove confirmation</Button>
                    : <Button size="sm" disabled={saving} onClick={() => setConfirmBaa(true)}>Confirm BAA is signed</Button>}
                </div>
                <label className="mt-3 flex items-start gap-2.5 border-t border-mist-100 pt-3 text-[13px] text-navy">
                  <input type="checkbox" className="mt-0.5" disabled={saving} checked={data.patientWorkspaceOnly} onChange={(e) => saveRule({ patientWorkspaceOnly: e.target.checked })} />
                  <span>
                    <span className="block font-semibold">Only from Google Workspace accounts</span>
                    <span className="block text-[12.5px] text-mist-600">Personal Google accounts (gmail.com) are not covered by Google’s BAA, so they can’t hold patient meetings.</span>
                  </span>
                </label>
                <label className="mt-3 flex items-start gap-2.5 text-[13px] text-navy">
                  <input type="checkbox" className="mt-0.5" disabled={saving} checked={data.patientNeutralTitles} onChange={(e) => saveRule({ patientNeutralTitles: e.target.checked })} />
                  <span>
                    <span className="block font-semibold">Neutral titles in Google</span>
                    <span className="block text-[12.5px] text-mist-600">Google Calendar shows “Telehealth visit · Utessa” and no details. The real title and details stay in Utessa.</span>
                  </span>
                </label>
              </div>

              <AiNotesSettings data={data} saving={saving} onSave={saveRule} onConfirmBaa={() => setConfirmAiBaa(true)} />

              {(data.microsoftConfigured || data.microsoftEnabled === false) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
                  <div>
                    <p className="m-0 text-[13.5px] font-semibold text-navy">Allow Outlook Calendar connections (Microsoft 365)</p>
                    <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
                      {data.microsoftEnabled ? 'People can connect their Microsoft 365 work account and book Teams meetings. Patient meetings and AI notes stay on Google.' : 'Nobody in this practice can connect a Microsoft account.'}
                    </p>
                  </div>
                  <Button
                    variant={data.microsoftEnabled ? 'secondary' : 'primary'}
                    disabled={saving}
                    onClick={() => (data.microsoftEnabled ? (msCount ? setConfirmMsOff(true) : saveRule({ microsoftEnabled: false })) : saveRule({ microsoftEnabled: true }))}
                  >
                    {saving ? 'Saving…' : data.microsoftEnabled ? 'Turn off' : 'Turn on'}
                  </Button>
                </div>
              )}
              {!data.microsoftConfigured && data.microsoftRedirectUri && (
                <p className="m-0 text-[12px] text-mist-500">
                  Outlook Calendar isn’t set up on the server. To add it, register an app in Microsoft Entra with the redirect URI <code className="break-all">{data.microsoftRedirectUri}</code>,
                  then set MICROSOFT_ENABLED, MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET in the backend .env.
                </p>
              )}

              {(data.zoomConfigured || data.zoomEnabled === false) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
                  <div>
                    <p className="m-0 text-[13.5px] font-semibold text-navy">Allow Zoom links</p>
                    <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
                      {data.zoomEnabled ? 'People can connect their own Zoom account and add Zoom links to team meetings. Patient meetings stay on Google Meet.' : 'Nobody in this practice can connect Zoom.'}
                    </p>
                  </div>
                  <Button
                    variant={data.zoomEnabled ? 'secondary' : 'primary'}
                    disabled={saving}
                    onClick={() => (data.zoomEnabled ? (zoomCount ? setConfirmZoomOff(true) : saveRule({ zoomEnabled: false })) : saveRule({ zoomEnabled: true }))}
                  >
                    {saving ? 'Saving…' : data.zoomEnabled ? 'Turn off' : 'Turn on'}
                  </Button>
                </div>
              )}
              {!data.zoomConfigured && data.zoomRedirectUri && (
                <p className="m-0 text-[12px] text-mist-500">
                  Zoom isn’t set up on the server. To add it, make a General (user-managed) app on the Zoom App Marketplace with the redirect URL <code className="break-all">{data.zoomRedirectUri}</code>,
                  then set ZOOM_ENABLED, ZOOM_CLIENT_ID and ZOOM_CLIENT_SECRET in the backend .env. For the deauthorization notice, set the app&apos;s endpoint to <code className="break-all">{data.zoomRedirectUri.replace('/oauth/callback', '/webhook')}</code> and ZOOM_WEBHOOK_SECRET_TOKEN.
                </p>
              )}

              <div>
                <p className="m-0 mb-2 text-[13px] font-semibold text-navy">Connected people ({connectedCount})</p>
                {connectedCount === 0 ? (
                  <p className="m-0 rounded-[5px] border border-dashed border-mist-200 px-3 py-4 text-center text-[12.5px] text-mist-600">Nobody has connected a Google account yet.</p>
                ) : (
                  <ul className="m-0 list-none divide-y divide-mist-100 rounded-[5px] border border-mist-200 p-0">
                    {data.people.map((x) => (
                      <li key={`${x.userId}-${x.provider}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-[13px]">
                        <span className="min-w-[140px] font-semibold text-navy">{x.name || 'Former member'}</span>
                        <span className="min-w-0 flex-1 truncate text-mist-700">{x.accountEmail}</span>
                        <span className="text-[12px] text-mist-500">{x.provider === 'ZOOM' ? 'Zoom' : x.provider === 'MICROSOFT' ? 'Microsoft 365' : x.workspaceAccount ? 'Google Workspace' : 'Personal Google account'}</span>
                        {x.status === 'CONNECTED' ? <Pill tone="green">Connected</Pill> : <Pill tone="amber">Needs reconnecting</Pill>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {data.history?.length > 0 && (
                <div>
                  <p className="m-0 mb-2 text-[13px] font-semibold text-navy">History</p>
                  <ul className="m-0 max-h-64 list-none divide-y divide-mist-100 overflow-y-auto rounded-[5px] border border-mist-200 p-0">
                    {data.history.map((h) => (
                      <li key={h.id} className="px-3 py-2 text-[12.5px]">
                        <span className="font-semibold text-navy">{ACTION_LABEL[h.action] || h.action}</span>
                        <span className="text-mist-700">
                          {h.subjectName && h.subjectName !== h.actorName ? ` · ${h.subjectName}` : ''}
                          {h.detail ? ` · ${h.detail}` : ''}
                        </span>
                        <span className="block text-[11.5px] text-mist-500">{h.actorName || 'Google / system'} · {fmtDateTime(h.at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <ConfirmModal
        open={confirmOff}
        title="Turn off Google Calendar?"
        message={`This disconnects ${connectedCount === 1 ? '1 person' : `${connectedCount} people`} and ends Utessa’s access to their Google accounts. Nothing in their Google Calendars is deleted.`}
        confirmLabel="Turn off and disconnect"
        onConfirm={() => save(false)}
        onClose={() => setConfirmOff(false)}
      />
      <ConfirmModal
        open={confirmBaa}
        title="Confirm the Google BAA is signed?"
        message="Confirm only if the practice has accepted Google’s Business Associate Agreement in the Google Workspace admin console, and uses a Workspace plan it covers. Your name and the date are saved and shown here. This lets staff link Google meetings to patients."
        confirmLabel="Yes, it is signed"
        danger={false}
        onConfirm={() => saveRule({ baaConfirmed: true })}
        onClose={() => setConfirmBaa(false)}
      />
      <ConfirmModal
        open={confirmAiBaa}
        title="Confirm the AI provider BAA is signed?"
        message="Confirm only if the practice has a signed Business Associate Agreement with the AI provider that writes the meeting notes (Anthropic). Your name and the date are saved and shown here."
        confirmLabel="Yes, it is signed"
        danger={false}
        onConfirm={() => saveRule({ aiBaaConfirmed: true })}
        onClose={() => setConfirmAiBaa(false)}
      />
      <ConfirmModal
        open={confirmMsOff}
        title="Turn off Outlook Calendar?"
        message={`This disconnects ${msCount === 1 ? '1 person' : `${msCount} people`} and deletes Utessa’s access to their Microsoft accounts. Nothing in Outlook is deleted.`}
        confirmLabel="Turn off and disconnect"
        onConfirm={() => saveRule({ microsoftEnabled: false })}
        onClose={() => setConfirmMsOff(false)}
      />
      <ConfirmModal
        open={confirmZoomOff}
        title="Turn off Zoom?"
        message={`This disconnects ${zoomCount === 1 ? '1 person' : `${zoomCount} people`} and deletes Utessa’s access to their Zoom accounts. Zoom links already sent keep working.`}
        confirmLabel="Turn off and disconnect"
        onConfirm={() => saveRule({ zoomEnabled: false })}
        onClose={() => setConfirmZoomOff(false)}
      />
    </Card>
  )
}

/** Practice settings for AI meeting notes (phase 7): two BAAs, the switch, patient meetings, transcript keeping. */
function AiNotesSettings({ data, saving, onSave, onConfirmBaa }) {
  const ready = Boolean(data.baaConfirmedAt && data.aiBaaConfirmedAt && data.aiConfigured)
  return (
    <div className="rounded-[5px] border border-mist-200 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-[13.5px] font-semibold text-navy">AI meeting notes</p>
          <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
            After a Google Meet call, Utessa reads Google’s transcript and drafts a summary, decisions and tasks for the organizer to approve. No bot joins
            the call. Needs a Google Workspace plan with Meet transcripts, and signed BAAs with Google and the AI provider.
          </p>
        </div>
        <Button
          variant={data.aiNotesEnabled ? 'secondary' : 'primary'}
          disabled={saving || (!data.aiNotesEnabled && !ready)}
          onClick={() => onSave({ aiNotesEnabled: !data.aiNotesEnabled })}
        >
          {saving ? 'Saving…' : data.aiNotesEnabled ? 'Turn off' : 'Turn on'}
        </Button>
      </div>
      <ul className="m-0 mt-3 list-none space-y-1.5 border-t border-mist-100 p-0 pt-3 text-[12.5px]">
        <Check ok={data.aiConfigured} label="AI key set on the server" hint="Set ANTHROPIC_API_KEY in the backend .env." />
        <Check ok={Boolean(data.baaConfirmedAt)} label="Google BAA confirmed" hint="Confirm it under Meetings with patients above." />
        <li className="flex flex-wrap items-center gap-2">
          <Pill tone={data.aiBaaConfirmedAt ? 'green' : 'amber'} dot>{data.aiBaaConfirmedAt ? 'Done' : 'Needed'}</Pill>
          <span className="text-navy">AI provider BAA</span>
          <span className="text-mist-500">
            {data.aiBaaConfirmedAt ? `Confirmed by ${data.aiBaaConfirmedByName || 'an admin'} on ${new Date(data.aiBaaConfirmedAt).toLocaleDateString()}.` : 'Not confirmed.'}
          </span>
          {data.aiBaaConfirmedAt
            ? <button type="button" disabled={saving} onClick={() => onSave({ aiBaaConfirmed: false })} className="font-semibold text-brand-700 hover:underline">Remove confirmation</button>
            : <button type="button" disabled={saving} onClick={onConfirmBaa} className="font-semibold text-brand-700 hover:underline">Confirm BAA is signed</button>}
        </li>
      </ul>
      {data.aiNotesEnabled && (
        <div className="mt-3 grid gap-3 border-t border-mist-100 pt-3">
          <label className="flex items-start gap-2.5 text-[13px] text-navy">
            <input type="checkbox" className="mt-0.5" disabled={saving} checked={data.aiPatientMeetings} onChange={(e) => onSave({ aiPatientMeetings: e.target.checked })} />
            <span>
              <span className="block font-semibold">Allow AI notes for patient meetings</span>
              <span className="block text-[12.5px] text-mist-600">Staff must tick that the patient agreed to the meeting being transcribed. It is noted on the patient’s timeline.</span>
            </span>
          </label>
          <label className="flex flex-wrap items-center gap-2 text-[13px] text-navy">
            <span className="font-semibold">Keep transcripts in Utessa for</span>
            <select
              className="rounded-[5px] border border-mist-300 bg-white px-2 py-1 text-[13px]"
              disabled={saving}
              value={data.transcriptKeepDays}
              onChange={(e) => onSave({ transcriptKeepDays: Number(e.target.value) })}
            >
              <option value={0}>Don’t keep them</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
            <span className="text-[12.5px] text-mist-600">The approved notes are always kept. Google keeps its own copy in the organizer’s Drive.</span>
          </label>
        </div>
      )}
    </div>
  )
}

function Check({ ok, label, hint }) {
  return (
    <li className="flex flex-wrap items-center gap-2">
      <Pill tone={ok ? 'green' : 'amber'} dot>{ok ? 'Done' : 'Needed'}</Pill>
      <span className="text-navy">{label}</span>
      {!ok && <span className="text-mist-500">{hint}</span>}
    </li>
  )
}
