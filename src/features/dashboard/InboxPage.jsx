import { useEffect, useRef, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import countTone from '../../shared/ui/countTone'
import {
  Alert, AppLink, Button, ConfirmModal, Loading, Modal, PageHeader, Pill, SearchInput,
  fmtDateTime, fmtRelative, useAsync, useDebounced, useToast,
} from '../crm/ui'
import { LINK_TYPES, MAIL_CHANGED, PROVIDER_NAMES, connectMail, connectTeamMail, mailApi } from './mailApi'

/**
 * Inbox: the signed-in person's own Gmail or Outlook mail, plus shared team mailboxes (such as info@) they are a
 * member of. Each email is linked to the patient, provider, vendor, staff member or contact it is with. Phase 2
 * adds new email, reply, reply all, forward and attachments; phase 3 adds team mailboxes, where emails are
 * assigned to a teammate and marked done. Nobody else can read your own mail here.
 */
/** Views under each mailbox in the left menu. */
const MY_VIEWS = [
  { folder: 'INBOX', filter: 'ALL', label: 'Inbox', top: true },
  { folder: 'INBOX', filter: 'UNREAD', label: 'Unread' },
  { folder: 'INBOX', filter: 'LINKED', label: 'Linked' },
  { folder: 'INBOX', filter: 'UNLINKED', label: 'Not linked' },
  { folder: 'SENT', filter: 'ALL', label: 'Sent', top: true },
]
const TEAM_VIEWS = [
  { folder: 'INBOX', filter: 'OPEN', label: 'Open', top: true },
  { folder: 'INBOX', filter: 'MINE', label: 'Assigned to me' },
  { folder: 'INBOX', filter: 'NONE', label: 'Not assigned' },
  { folder: 'INBOX', filter: 'DONE', label: 'Done' },
  { folder: 'INBOX', filter: 'ALL', label: 'All mail' },
  { folder: 'SENT', filter: 'ALL', label: 'Sent', top: true },
]

export default function InboxPage() {
  const [toastNode, toast] = useToast()
  const status = useAsync(() => mailApi.status(), [])
  const [syncing, setSyncing] = useState(false)
  // Which mailbox (null = my email), folder and view is open in the left menu.
  const [view, setView] = useState({ box: null, folder: 'INBOX', filter: 'ALL' })
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 300)
  const [page, setPage] = useState(0)
  const [selId, setSelId] = useState(null)
  const [listKey, setListKey] = useState(0)
  const [compose, setCompose] = useState(null)
  const [managing, setManaging] = useState(false)

  const s = status.data
  const mailboxes = s?.mailboxes || []
  const teamBoxes = s?.teamMailboxes || []
  const hasMail = mailboxes.length > 0
  const hasTeam = teamBoxes.length > 0
  const team = teamBoxes.find((b) => b.id === view.box) || null
  const allBoxes = [...mailboxes, ...teamBoxes]
  const sendable = allBoxes.filter((b) => b.canSend)
  const { folder, filter } = view

  // The top bar badge follows what happens here.
  useEffect(() => {
    if (s) window.dispatchEvent(new Event(MAIL_CHANGED))
  }, [s])

  // Someone with only team mailboxes starts on the first one; a removed mailbox falls back to "My email".
  useEffect(() => {
    if (!s) return
    if (view.box && !team) setView({ box: null, folder: 'INBOX', filter: 'ALL' })
    else if (!view.box && !hasMail && hasTeam) setView({ box: teamBoxes[0].id, folder: 'INBOX', filter: 'OPEN' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s])

  const showList = team ? true : hasMail
  const list = useAsync(
    () => (showList
      ? mailApi.list(team
        ? {
          mailbox: team.id,
          folder,
          q: dq,
          page,
          status: folder !== 'INBOX' ? '' : filter === 'DONE' ? 'DONE' : filter === 'ALL' ? '' : 'OPEN',
          assigned: folder !== 'INBOX' ? '' : filter === 'MINE' ? 'me' : filter === 'NONE' ? 'none' : '',
        }
        : { folder, q: dq, unread: filter === 'UNREAD', linked: filter === 'LINKED' ? true : filter === 'UNLINKED' ? false : null, page })
      : Promise.resolve(null)),
    [showList, team?.id, folder, filter, dq, page, listKey],
  )
  useEffect(() => { setPage(0) }, [view.box, folder, filter, dq])
  useEffect(() => { setSelId(null) }, [view.box, folder, filter])

  async function syncNow({ quiet = false } = {}) {
    setSyncing(true)
    try {
      const r = await mailApi.sync()
      if (r.errors?.length) toast(r.errors[0], 'error')
      else if (!quiet) toast(r.added ? `${r.added} new email${r.added === 1 ? '' : 's'}` : 'Your inbox is up to date')
      await status.reload()
      setListKey((k) => k + 1)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSyncing(false)
    }
  }

  async function connect(provider) {
    const r = await connectMail(provider)
    if (r.ok === null) return
    if (!r.ok) {
      toast(r.message || 'Email was not connected.', 'error')
      return
    }
    toast(r.message || 'Email connected')
    await status.reload()
    syncNow({ quiet: true })
  }

  const items = list.data?.items || []
  const total = list.data?.total || 0
  const size = list.data?.size || 50
  const selected = items.find((m) => m.id === selId) ? selId : null
  const views = team ? TEAM_VIEWS : MY_VIEWS
  const viewLabel = views.find((v) => v.folder === folder && v.filter === filter)?.label || 'Inbox'

  return (
    <div>
      <PageHeader
        title="Inbox"
        subtitle="Your email and team mailboxes, linked to patients, providers, vendors and staff."
        actions={(
          <>
            {s?.canManageTeam && (
              <Button variant="secondary" onClick={() => setManaging(true)}><Icon name="users" /> Team mailboxes</Button>
            )}
            {(hasMail || hasTeam) && (
              <Button variant="secondary" onClick={() => syncNow()} disabled={syncing} title="Check for new mail" aria-label="Check for new mail">
                <Icon name="refresh" className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              </Button>
            )}
            {sendable.length > 0 && (
              <Button onClick={() => setCompose({ mode: 'NEW' })}><Icon name="plus" /> New email</Button>
            )}
          </>
        )}
      />
      {toastNode}
      {status.error && <Alert>{status.error}</Alert>}
      {status.loading && !s ? <Loading /> : s && (
        <div className="grid min-h-[560px] overflow-hidden rounded-[5px] border border-mist-200 bg-white shadow-[var(--shadow-card)] lg:h-[calc(100vh-196px)] lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_380px_minmax(0,1fr)]">
          <MailRail
            s={s}
            view={view}
            onView={setView}
            onConnect={connect}
          />
          {!showList ? (
            <div className="overflow-y-auto xl:col-span-2">
              <ConnectCard providers={s.providers} onConnect={connect} />
            </div>
          ) : (
            <>
              <section className="flex min-h-0 min-w-0 flex-col border-mist-200 xl:border-r">
                <div className="border-b border-mist-200 px-4 py-3">
                  <div className="mb-2.5 flex items-baseline justify-between gap-2">
                    <h2 className="m-0 truncate text-[15px] font-semibold text-ink-950">
                      {team ? `${team.name || team.email} · ${viewLabel}` : viewLabel}
                    </h2>
                    <span className="shrink-0 text-[12.5px] text-mist-600">{list.data ? `${total} email${total === 1 ? '' : 's'}` : ''}</span>
                  </div>
                  <SearchInput value={q} onChange={setQ} placeholder="Search subject, sender or record" className="sm:max-w-none" />
                  {team && (team.needsReconnect || team.syncStatus === 'ERROR') && (
                    <p className="m-0 mt-2 text-[12.5px] text-danger-700">{team.error || 'This mailbox needs to be connected again.'} An owner or admin can fix this in Team mailboxes.</p>
                  )}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  {list.loading && !list.data ? <div className="px-4"><Loading /></div> : list.error ? (
                    <div className="p-4"><Alert>{list.error}</Alert></div>
                  ) : items.length === 0 ? (
                    <p className="m-0 px-4 py-10 text-center text-sm text-mist-600">
                      {dq ? 'No emails match.'
                        : team ? (!team.lastSyncedAt ? 'Reading the team mailbox… this can take a minute.'
                          : filter === 'OPEN' && folder === 'INBOX' ? 'Nothing open. The team is all caught up.' : 'No emails here.')
                          : mailboxes.every((b) => !b.lastSyncedAt) ? 'Reading your mailbox… this can take a minute.'
                            : filter !== 'ALL' ? 'No emails here.' : 'No emails in the last 30 days.'}
                    </p>
                  ) : (
                    <MessageList items={items} folder={folder} selected={selected} onPick={setSelId} />
                  )}
                </div>
                {total > size && (
                  <div className="flex items-center justify-between border-t border-mist-200 px-4 py-2 text-[12.5px] text-mist-600">
                    <span>{page * size + 1}–{Math.min(total, (page + 1) * size)} of {total}</span>
                    <span className="flex gap-1.5">
                      <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><Icon name="chevronLeft" /></Button>
                      <Button size="sm" variant="secondary" disabled={(page + 1) * size >= total} onClick={() => setPage((p) => p + 1)}><Icon name="chevronRight" /></Button>
                    </span>
                  </div>
                )}
              </section>
              <section className="flex min-h-0 min-w-0 flex-col border-t border-mist-200 lg:col-start-2 xl:col-start-auto xl:border-t-0">
                {selected ? (
                  <Reader
                    key={selected}
                    id={selected}
                    toast={toast}
                    members={team?.members || []}
                    canSend={(email) => allBoxes.some((b) => b.email === email && b.canSend)}
                    onCompose={(mode, original) => setCompose({ mode, original })}
                    onChanged={() => { list.reload(); status.reload() }}
                  />
                ) : (
                  <div className="flex flex-1 items-center justify-center p-10 text-center">
                    <div>
                      <p className="m-0 text-[15px] font-semibold text-navy">No email open</p>
                      <p className="m-0 mt-1 text-[13px] text-mist-600">Choose an email from the list to read it here.</p>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
      {compose && (
        <ComposeModal
          draft={compose}
          mailboxes={sendable}
          defaultFrom={team?.canSend ? team.id : null}
          onClose={() => setCompose(null)}
          onSent={(r) => {
            setCompose(null)
            toast(`Email sent from ${r?.mailbox || 'your mailbox'}`)
            status.reload()
            setListKey((k) => k + 1)
          }}
        />
      )}
      {managing && (
        <TeamMailboxesModal
          toast={toast}
          onClose={() => setManaging(false)}
          onChanged={async () => { await status.reload(); setListKey((k) => k + 1) }}
        />
      )}
    </div>
  )
}

/** Left menu: my email and each team mailbox with their views, then account status at the bottom. */
function MailRail({ s, view, onView, onConnect }) {
  const mailboxes = s.mailboxes || []
  const teamBoxes = s.teamMailboxes || []
  const more = (s.providers || []).filter((p) => p.available && !p.mailConnected)
  const isOn = (box, v) => view.box === box && view.folder === v.folder && view.filter === v.filter

  const item = (box, v, count, hot) => (
    <button
      key={`${box}-${v.folder}-${v.filter}`}
      type="button"
      onClick={() => onView({ box, folder: v.folder, filter: v.filter })}
      className={`flex w-full items-center justify-between gap-2 rounded-[5px] py-[7px] pr-2.5 text-left transition ${v.top ? 'pl-2.5 text-[13.5px]' : 'pl-[22px] text-[13px]'} ${
        isOn(box, v) ? 'bg-brand-50 font-semibold text-brand-700' : 'text-mist-700 hover:bg-mist-100 hover:text-ink-950'}`}
    >
      <span className="truncate">{v.label}</span>
      {count > 0 && (
        <span className={`shrink-0 text-[12px] font-semibold ${hot ? `rounded-md px-1.5 py-px ${countTone(false)}` : 'text-mist-600'}`}>{count}</span>
      )}
    </button>
  )
  const heading = (text) => (
    <p className="m-0 truncate px-2.5 pb-1.5 pt-3.5 text-[11px] font-bold uppercase tracking-[0.07em] text-mist-500">{text}</p>
  )

  return (
    <nav className="flex min-h-0 flex-col border-b border-mist-200 bg-mist-25 px-2.5 pb-2.5 pt-1 lg:row-span-2 lg:border-b-0 lg:border-r xl:row-span-1">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {heading('My email')}
        {mailboxes.length === 0
          ? item(null, MY_VIEWS[0], 0)
          : MY_VIEWS.map((v) => item(null, v, v.filter === 'ALL' && v.folder === 'INBOX' ? s.unread : 0, true))}
        {teamBoxes.map((b) => (
          <div key={b.id}>
            {heading(`Team · ${b.name || b.email}`)}
            {TEAM_VIEWS.map((v) => item(b.id, v,
              v.filter === 'OPEN' ? b.unread : v.filter === 'MINE' ? b.assignedToMe : 0, v.filter === 'OPEN'))}
          </div>
        ))}
      </div>
      <div className="mt-2 space-y-1.5 border-t border-mist-200 px-2.5 pt-2.5 text-[12px] leading-snug text-mist-600">
        {[...mailboxes, ...teamBoxes].map((b) => {
          const bad = b.syncStatus === 'ERROR' || b.needsReconnect
          return (
            <div key={b.id}>
              <span className="flex items-center gap-1.5">
                <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${bad ? 'bg-danger-600' : b.syncStatus === 'OK' ? 'bg-brand-600' : 'bg-mist-400'}`} />
                <span className="truncate" title={b.email}>{b.email}</span>
              </span>
              <span className="block pl-[13px] text-mist-500">
                {bad ? <span className="text-danger-700">Needs attention</span>
                  : b.lastSyncedAt ? `${PROVIDER_NAMES[b.provider]} · checked ${fmtRelative(b.lastSyncedAt)}` : 'First read in progress'}
              </span>
              {!b.team && bad && (
                <button type="button" className="pl-[13px] text-[12px] font-semibold text-brand-700" onClick={() => onConnect(b.provider)}>Connect again</button>
              )}
              {!b.team && !bad && !b.canSend && (
                <button type="button" className="pl-[13px] text-[12px] font-semibold text-brand-700" onClick={() => onConnect(b.provider)}>Allow sending</button>
              )}
            </div>
          )
        })}
        {mailboxes.length > 0 && more.map((p) => (
          <button key={p.provider} type="button" className="block text-[12px] font-semibold text-brand-700" onClick={() => onConnect(p.provider)}>
            + Add {PROVIDER_NAMES[p.provider]}
          </button>
        ))}
      </div>
    </nav>
  )
}

/** Round initials for a sender, in a steady colour per person. */
const AVATAR_COLORS = ['#01929B', '#4A44B3', '#8C6802', '#0055B9', '#555D88', '#005E65', '#38308F', '#86000A']
function Avatar({ name, size = 34 }) {
  const text = (name || '?').replace(/<.*>/, '').trim()
  const parts = text.split(/[\s@._-]+/).filter(Boolean)
  const initials = ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[1][0] : '')).toUpperCase()
  let h = 0
  for (const c of text.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.37, background: AVATAR_COLORS[h % AVATAR_COLORS.length] }}
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}

/** Today, Yesterday, This week, then by month. */
function dayGroup(iso) {
  const d = new Date(iso)
  const today = new Date(new Date().toDateString())
  const days = Math.floor((today - new Date(d.toDateString())) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return 'This week'
  return d.toLocaleDateString([], { month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}

function listTime(iso) {
  const d = new Date(iso)
  const g = dayGroup(iso)
  if (g === 'Today') return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (g === 'Yesterday' || g === 'This week') return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function MessageList({ items, folder, selected, onPick }) {
  const out = []
  let last = null
  for (const m of items) {
    const g = dayGroup(m.sentAt)
    if (g !== last) {
      out.push(
        <li key={`g-${g}-${m.id}`} className="sticky top-0 z-[1] border-b border-mist-100 bg-mist-25 px-4 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.05em] text-mist-500">{g}</li>,
      )
      last = g
    }
    out.push(<MessageRow key={m.id} m={m} folder={folder} active={m.id === selected} onClick={() => onPick(m.id)} />)
  }
  return <ul className="m-0 list-none p-0">{out}</ul>
}

function ConnectCard({ providers, onConnect }) {
  const available = providers.filter((p) => p.available)
  return (
    <div className="px-5">
      <div className="mx-auto max-w-xl py-8 text-center">
        <h2 className="m-0 text-[18px] font-semibold text-navy">Connect your email</h2>
        <p className="mx-auto mt-2 text-[13.5px] leading-relaxed text-mist-700">
          Utessa reads your Gmail or Outlook mail from the last 30 days and keeps checking for new mail.
          Each email is linked to the patient, provider, vendor or staff member it is with, and emails with patients
          show on their timeline. You can reply, forward and write new email from here too. Utessa only sends when
          you press Send, and it never changes or deletes anything in your mailbox.
        </p>
        {available.length === 0 ? (
          <div className="mt-5 text-left">
            <Alert tone="info">Email connections are not set up for your practice yet. An owner or admin can turn on Google or Microsoft 365 in calendar settings.</Alert>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {available.map((p) => (
              <Button key={p.provider} onClick={() => onConnect(p.provider)}>
                <Icon name="mail" /> Connect {PROVIDER_NAMES[p.provider]}
              </Button>
            ))}
          </div>
        )}
        {available.some((p) => p.accountConnected) && (
          <p className="m-0 mt-3 text-[12.5px] text-mist-600">
            You already connected this account for your calendar. Google or Microsoft will ask once more, to allow reading mail.
          </p>
        )}
        <p className="m-0 mt-4 text-[12px] text-mist-500">
          Patient emails contain health information. Your practice needs a signed BAA with Google Workspace or Microsoft 365 before using this with patient mail.
        </p>
      </div>
    </div>
  )
}


function MessageRow({ m, folder, active, onClick }) {
  const sent = folder === 'SENT'
  const who = sent
    ? `To: ${(m.to || []).map(nameOf).join(', ') || '(no recipient)'}`
    : m.fromName || m.fromEmail || '(unknown sender)'
  const link = m.link?.type ? LINK_TYPES[m.link.type] : null
  const unread = !m.read && !sent
  const showTeam = m.team && !sent
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={`grid w-full grid-cols-[34px_minmax(0,1fr)] gap-2.5 border-b border-l-[3px] border-b-mist-100 py-3 pl-3 pr-4 text-left transition ${
          active ? 'border-l-brand-600 bg-brand-50' : 'border-l-transparent hover:bg-mist-25'}`}
      >
        <Avatar name={sent ? (m.to?.[0] || '') : (m.fromName || m.fromEmail)} />
        <span className="min-w-0">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-[13.5px] ${unread ? 'font-bold text-ink-950' : 'font-medium text-navy'}`}>{who}</span>
            <span className={`shrink-0 text-[12px] ${unread ? 'font-semibold text-info-700' : 'text-mist-500'}`}>{listTime(m.sentAt)}</span>
          </span>
          <span className={`mt-px block truncate text-[13px] ${unread ? 'font-bold text-ink-950' : 'text-mist-700'}`}>{m.subject || '(no subject)'}</span>
          <span className="mt-px block truncate text-[12.5px] text-mist-500">{m.snippet}</span>
          {(link || m.hasAttachments || showTeam) && (
            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {link && <Pill tone={link.tone} className="!px-2 !py-0.5 !text-[11.5px]">{link.label}: {m.link.name}</Pill>}
              {showTeam && (
                m.team.done ? <Pill tone="green" className="!px-2 !py-0.5 !text-[11.5px]">Done</Pill>
                  : m.team.assignedName ? <Pill tone="ink" className="!px-2 !py-0.5 !text-[11.5px]">{m.team.assignedName}</Pill>
                    : <Pill tone="amber" className="!px-2 !py-0.5 !text-[11.5px]">Not assigned</Pill>
              )}
              {m.hasAttachments && <Icon name="paperclip" className="h-3.5 w-3.5 text-mist-500" title="Has attachments" />}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

/**
 * The email as its sender formatted it (like Gmail), in a locked frame: no scripts, no forms, links open in a new
 * tab. Pictures inside the email (logos, signatures) load through Utessa. Pictures from the internet stay hidden
 * until the person asks, so senders can't tell when an email was opened. Earlier messages quoted in a reply are
 * folded away, like Gmail's "…".
 */
function EmailBody({ id, html, remoteImages }) {
  const frame = useRef(null)
  const [doc, setDoc] = useState(null)
  const [height, setHeight] = useState(120)
  const [showImages, setShowImages] = useState(false)
  const [showQuoted, setShowQuoted] = useState(false)
  const [hasQuote, setHasQuote] = useState(false)

  // Swap cid: pictures for ones loaded through Utessa, then build the frame's page.
  useEffect(() => {
    let alive = true
    const urls = []
    ;(async () => {
      const parsed = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
      setHasQuote(Boolean(parsed.querySelector('.gmail_quote, #divRplyFwdMsg, #appendonsend, blockquote[type="cite"]')))
      const imgs = [...parsed.querySelectorAll('img[src^="cid:" i]')]
      await Promise.all(imgs.map(async (img) => {
        const url = await mailApi.inlineImage(id, img.getAttribute('src').slice(4)).catch(() => null)
        if (url) {
          urls.push(url)
          img.setAttribute('src', url)
        } else {
          img.removeAttribute('src')
        }
      }))
      if (alive) setDoc(parsed.body.innerHTML)
    })()
    return () => {
      alive = false
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [id, html])

  const outside = showImages ? ' https: http:' : ''
  const srcDoc = doc == null ? '' : `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:${outside}; font-src data:${outside}; base-uri 'none'; form-action 'none'">
<base target="_blank">
<style>
html,body{margin:0;padding:0}
body{font-family:Figtree,"Segoe UI",Arial,sans-serif;font-size:14.5px;line-height:1.6;color:#1B1F4B;overflow-wrap:anywhere}
img{max-width:100%;height:auto}
table{max-width:100%}
pre{white-space:pre-wrap}
a{color:#005E65}
${showQuoted ? '' : '.gmail_quote,blockquote[type="cite"],#divRplyFwdMsg,#divRplyFwdMsg~*,#appendonsend~*{display:none!important}'}
</style></head><body>${doc}</body></html>`

  // Grow the frame to fit the email, also when pictures finish loading.
  useEffect(() => {
    const el = frame.current
    if (!el || !srcDoc) return undefined
    let observer
    const fit = () => {
      const d = el.contentDocument
      if (d?.documentElement) setHeight(Math.max(60, d.documentElement.scrollHeight + 4))
    }
    const onLoad = () => {
      fit()
      const body = el.contentDocument?.body
      if (body && typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(fit)
        observer.observe(body)
      }
    }
    el.addEventListener('load', onLoad)
    if (el.contentDocument?.readyState === 'complete' && el.contentDocument.body?.childNodes.length) onLoad()
    return () => {
      el.removeEventListener('load', onLoad)
      observer?.disconnect()
    }
  }, [srcDoc])

  return (
    <div className="mt-5">
      {remoteImages && !showImages && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[5px] border border-mist-200 bg-mist-25 px-3 py-2 text-[12.5px] text-mist-700">
          Pictures from the internet are hidden, so the sender can't see when you open the email.
          <button type="button" className="font-semibold text-brand-700" onClick={() => setShowImages(true)}>Show pictures</button>
        </div>
      )}
      {doc == null ? <Loading /> : (
        <iframe
          ref={frame}
          title="Email"
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          srcDoc={srcDoc}
          className="block w-full border-0"
          style={{ height }}
        />
      )}
      {hasQuote && (
        <button
          type="button"
          onClick={() => setShowQuoted((v) => !v)}
          className="mt-2 rounded-[5px] border border-mist-300 bg-mist-50 px-2 text-[13px] font-bold leading-5 text-mist-600 hover:bg-mist-100"
          title={showQuoted ? 'Hide earlier messages' : 'Show earlier messages'}
          aria-label={showQuoted ? 'Hide earlier messages' : 'Show earlier messages'}
        >
          •••
        </button>
      )}
    </div>
  )
}

/** Left edge colour of the "linked to" line, per record type. */
const LINK_EDGE = { PATIENT: '#02985F', PARTNER: '#0E6EE6', PROVIDER: '#4A44B3', STAFF: '#757DA7', VENDOR: '#07ADB8', CONTACT: '#757DA7' }

function Reader({ id, toast, onChanged, onCompose, canSend, members }) {
  const msg = useAsync(() => mailApi.open(id), [id])
  const [linking, setLinking] = useState(false)
  const m = msg.data

  // Opening marks it read: refresh the list once.
  useEffect(() => {
    if (m) onChanged()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.id])

  async function run(action, done) {
    try {
      await action()
      if (done) toast(done)
      await msg.reload()
      onChanged()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  if (msg.loading && !m) return <div className="p-5"><Loading /></div>
  if (msg.error) return <div className="p-5"><Alert>{msg.error}</Alert></div>
  if (!m) return null
  const link = m.link?.type ? LINK_TYPES[m.link.type] : null
  const sendable = canSend(m.mailbox)
  const teamInbox = m.team && m.folder === 'INBOX'
  const sent = m.folder === 'SENT'

  return (
    <>
      {/* One toolbar for everything you can do with this email */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-mist-200 px-5 py-2.5">
        {sendable && (
          <>
            <Button size="sm" variant="secondary" onClick={() => onCompose('REPLY', m)}><Icon name="cornerDownLeft" /> Reply</Button>
            {(m.to?.length || 0) + (m.cc?.length || 0) > 1 && (
              <Button size="sm" variant="secondary" onClick={() => onCompose('REPLY_ALL', m)}><Icon name="cornerDownLeft" /> Reply all</Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => onCompose('FORWARD', m)}><Icon name="arrowRight" /> Forward</Button>
          </>
        )}
        {teamInbox && (
          <>
            {sendable && <span className="mx-1 h-6 w-px bg-mist-200" />}
            <select
              value={m.team.assignedId || ''}
              onChange={(e) => {
                const uid = e.target.value || null
                run(() => mailApi.assign(id, uid), uid ? `Assigned to ${members.find((x) => x.id === uid)?.name || 'teammate'}` : 'Nobody is assigned now')
              }}
              aria-label="Assigned to"
              className="min-h-8 rounded-[5px] border border-mist-300 bg-white px-2 text-[12.5px] font-medium text-navy outline-none focus:border-brand-600"
            >
              <option value="">{m.team.assignedId ? 'Nobody' : 'Assign to…'}</option>
              {members.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            {m.team.done
              ? <Button size="sm" variant="secondary" onClick={() => run(() => mailApi.done(id, false), 'Open again')}>Open again</Button>
              : <Button size="sm" onClick={() => run(() => mailApi.done(id, true), 'Marked done')}><Icon name="check" /> Mark done</Button>}
          </>
        )}
        {!sent && (
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => run(() => mailApi.markRead(id, false), 'Marked as unread')}>Mark unread</Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8 pt-5">
        <h2 className="m-0 text-[20px] font-medium leading-snug tracking-[-0.01em] text-ink-950" style={{ fontFamily: 'var(--font-heading)' }}>
          {m.subject || '(no subject)'}
        </h2>

        <div className="mt-4 grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3">
          <Avatar name={m.fromName || m.fromEmail} size={40} />
          <div className="min-w-0 text-[13px]">
            <p className="m-0 truncate">
              <span className="text-[14px] font-semibold text-ink-950">{m.fromName || m.fromEmail}</span>
              {m.fromName && <span className="text-mist-600"> &lt;{m.fromEmail}&gt;</span>}
            </p>
            <p className="m-0 truncate text-mist-600">
              To {m.to?.join(', ') || '—'}{m.cc?.length > 0 && ` · Cc ${m.cc.join(', ')}`}
              {m.team && ` · ${m.team.mailboxName || 'Team mailbox'}`}
            </p>
          </div>
          <p className="m-0 text-right text-[12.5px] leading-snug text-mist-600">
            {fmtDateTime(m.sentAt)}<br />{PROVIDER_NAMES[m.provider]}
          </p>
        </div>

        {m.team?.done && (
          <p className="m-0 mt-3 text-[12.5px] text-mist-600">
            Done{m.team.doneByName ? ` by ${m.team.doneByName}` : ''}{m.team.doneAt ? ` · ${fmtRelative(m.team.doneAt)}` : ''}
          </p>
        )}

        <div
          className="mt-4 flex flex-wrap items-center gap-2 rounded-[5px] border border-l-[3px] border-mist-200 bg-white px-3 py-2 text-[13px]"
          style={{ borderLeftColor: link ? LINK_EDGE[m.link.type] : 'var(--color-mist-300)' }}
        >
          {link ? (
            <>
              <Pill tone={link.tone} className="!px-2 !py-0.5 !text-[11.5px]">{link.label}</Pill>
              {m.link.canOpen
                ? <AppLink to={link.to(m.link.id)} className="font-semibold text-brand-700">{m.link.name}</AppLink>
                : <span className="font-semibold text-navy">{m.link.name}</span>}
              <span className="text-mist-500">
                {m.link.manual ? 'linked by hand' : 'matched by email address'}{m.link.type === 'PATIENT' ? ' · on the patient’s timeline' : ''}
              </span>
              <span className="ml-auto flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setLinking(true)}>Change</Button>
                <Button size="sm" variant="ghost" onClick={() => run(() => mailApi.link(id, null), 'Link removed')}>Remove link</Button>
              </span>
            </>
          ) : (
            <>
              <span className="text-mist-600">{m.link?.manual ? 'Not linked (link removed by hand).' : 'Not linked to any record.'}</span>
              <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setLinking(true)}><Icon name="link" /> Link to a record</Button>
            </>
          )}
        </div>

        {m.hasAttachments && <Attachments id={id} link={m.link} toast={toast} />}

        {m.bodyHtml
          ? <EmailBody key={m.id} id={m.id} html={m.bodyHtml} remoteImages={m.remoteImages} />
          : <div className="mt-5 max-w-[72ch] whitespace-pre-wrap break-words text-[14.5px] leading-[1.65] text-navy">{m.body || '(no text)'}</div>}
      </div>

      <LinkModal
        open={linking}
        onClose={() => setLinking(false)}
        onPick={(r) => { setLinking(false); run(() => mailApi.link(id, r.type, r.id), 'Email linked') }}
      />
    </>
  )
}

function LinkModal({
  open, onClose, onPick, types,
  title = 'Link to a record',
  subtitle = 'Search patients, leads, referral partners, providers, staff, vendors and directory contacts.',
}) {
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 250)
  const found = useAsync(() => (open && dq.trim().length >= 2 ? mailApi.records(dq.trim(), types) : Promise.resolve([])), [open, dq])
  useEffect(() => { if (!open) setQ('') }, [open])
  const rows = found.data || []
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} size="md">
      <SearchInput value={q} onChange={setQ} placeholder="Name or email" className="sm:max-w-none" />
      <div className="mt-3 min-h-[120px]">
        {dq.trim().length < 2 ? (
          <p className="m-0 py-6 text-center text-[13px] text-mist-600">Type at least 2 letters.</p>
        ) : found.loading ? <Loading /> : rows.length === 0 ? (
          <p className="m-0 py-6 text-center text-[13px] text-mist-600">No records match.</p>
        ) : (
          <ul className="m-0 list-none divide-y divide-mist-100 rounded-[5px] border border-mist-200 p-0">
            {rows.map((r) => (
              <li key={`${r.type}-${r.id}`}>
                <button type="button" onClick={() => onPick(r)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-mist-25">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-navy">{r.name}</span>
                    <span className="block truncate text-[12.5px] text-mist-600">{r.email || 'No email on file'}</span>
                  </span>
                  <Pill tone={LINK_TYPES[r.type]?.tone}>{LINK_TYPES[r.type]?.label}</Pill>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}

function nameOf(line) {
  const i = line.indexOf(' <')
  return i > 0 ? line.slice(0, i) : line
}

function Attachments({ id, link, toast }) {
  const files = useAsync(() => mailApi.attachments(id), [id])
  const [busy, setBusy] = useState('')
  const [picking, setPicking] = useState(null)
  const linkedStaff = link?.type === 'STAFF' || link?.type === 'PROVIDER'

  async function download(a) {
    setBusy(a.key)
    try {
      await mailApi.download(id, a.key, a.name)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy('')
    }
  }

  async function toVault(a, staff) {
    if (!staff && !linkedStaff) {
      setPicking(a)
      return
    }
    setPicking(null)
    setBusy(a.key)
    try {
      await mailApi.saveToVault(id, a.key, staff?.id)
      toast(`${a.name} saved to ${staff?.name || link?.name}'s documents in the Vault`)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="mt-4">
      {files.loading ? <Loading /> : files.error ? (
        <p className="m-0 text-[12.5px] text-danger-700">{files.error}</p>
      ) : (files.data || []).length === 0 ? (
        <p className="m-0 text-[12.5px] text-mist-600">No files to download (images inside the message only).</p>
      ) : (
        <ul className="m-0 flex list-none flex-wrap gap-2.5 p-0">
          {files.data.map((a) => (
            <li key={a.key} className="grid min-w-[250px] max-w-[340px] grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-0.5 rounded-[5px] border border-mist-200 px-3 py-2.5">
              <span className="row-span-2 rounded-[5px] border border-mist-200 bg-mist-25 px-1.5 py-2 text-center text-[10.5px] font-bold uppercase text-mist-700">
                {(a.name.includes('.') ? a.name.split('.').pop() : 'file').slice(0, 4)}
              </span>
              <span className="truncate text-[13px] font-semibold text-ink-950" title={a.name}>{a.name}</span>
              <span className="flex items-center gap-2.5 text-[12px] text-mist-600">
                {fmtSize(a.size)}
                <button type="button" disabled={busy === a.key} onClick={() => download(a)} className="font-semibold text-brand-700 disabled:opacity-50">Download</button>
                <button type="button" disabled={busy === a.key} onClick={() => toVault(a)} className="font-semibold text-brand-700 disabled:opacity-50">Save to Vault</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <LinkModal
        open={Boolean(picking)}
        onClose={() => setPicking(null)}
        onPick={(r) => toVault(picking, r)}
        types={['STAFF', 'PROVIDER']}
        title="Save to the Document Vault"
        subtitle="The Vault keeps files on a staff member's or provider's record. Choose whose record this file belongs to."
      />
    </div>
  )
}

function fmtSize(bytes) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const emailOf = (line) => {
  const lt = line.lastIndexOf('<')
  const gt = line.lastIndexOf('>')
  return (lt >= 0 && gt > lt ? line.slice(lt + 1, gt) : line).trim().toLowerCase()
}

const splitList = (text) => text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)

/** The starting point for a reply, reply all or forward. */
function startDraft(mode, m) {
  if (mode === 'NEW' || !m) return { to: '', cc: '', subject: '', body: '' }
  const own = (m.mailbox || '').toLowerCase()
  const from = m.fromName ? `${m.fromName} <${m.fromEmail}>` : m.fromEmail
  const sent = m.folder === 'SENT'
  const quoted = `\n\nOn ${fmtDateTime(m.sentAt)}, ${from} wrote:\n${(m.body || '').split('\n').map((l) => `> ${l}`).join('\n')}`
  const base = (m.subject || '').replace(/^((re|fwd?|fw):\s*)+/i, '')
  if (mode === 'FORWARD') {
    const header = [
      '---------- Forwarded message ---------',
      `From: ${from}`,
      `Date: ${fmtDateTime(m.sentAt)}`,
      `Subject: ${m.subject || ''}`,
      m.to?.length ? `To: ${m.to.join(', ')}` : null,
      m.cc?.length ? `Cc: ${m.cc.join(', ')}` : null,
    ].filter(Boolean).join('\n')
    return { to: '', cc: '', subject: `Fwd: ${base}`, body: `\n\n${header}\n\n${m.body || ''}` }
  }
  const replyTo = sent ? (m.to || []) : [from]
  let to = replyTo
  let cc = []
  if (mode === 'REPLY_ALL') {
    const seen = new Set([own])
    const keep = (line) => {
      const e = emailOf(line)
      if (!e || seen.has(e)) return false
      seen.add(e)
      return true
    }
    to = [...replyTo, ...(sent ? [] : m.to || [])].filter(keep)
    cc = (m.cc || []).filter(keep)
  }
  return { to: to.join(', '), cc: cc.join(', '), subject: `Re: ${base}`, body: quoted }
}

const TITLES = { NEW: 'New email', REPLY: 'Reply', REPLY_ALL: 'Reply all', FORWARD: 'Forward' }

function ComposeModal({ draft, mailboxes, defaultFrom, onClose, onSent }) {
  const { mode, original } = draft
  const [v, setV] = useState(() => startDraft(mode, original))
  const [showCc, setShowCc] = useState(() => Boolean(startDraft(mode, original).cc))
  const [from, setFrom] = useState(() => (original ? null : defaultFrom || mailboxes[0]?.id))
  const fromBox = mailboxes.find((b) => b.id === from)
  const [files, setFiles] = useState([])
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef(null)
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }))

  const dTo = useDebounced(v.to, 500)
  const dCc = useDebounced(v.cc, 500)
  const patients = useAsync(
    () => (dTo.trim() || dCc.trim() ? mailApi.checkRecipients(splitList(dTo), splitList(dCc)) : Promise.resolve([])),
    [dTo, dCc],
  )
  const blocked = (patients.data || []).filter((p) => p.doNotContact)
  const noConsent = (patients.data || []).filter((p) => !p.doNotContact && !p.consentEmail)
  const total = files.reduce((n, f) => n + f.size, 0)

  async function send() {
    setError('')
    if (!splitList(v.to).length) {
      setError('Add at least one recipient.')
      return
    }
    setBusy(true)
    try {
      const r = await mailApi.send({
        mode,
        mailboxId: original ? null : from,
        replyToId: original?.id || null,
        to: splitList(v.to),
        cc: splitList(v.cc),
        subject: v.subject,
        body: v.body,
        patientAgreed: agreed,
      }, files)
      onSent(r)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const label = 'block text-[12.5px] font-semibold text-mist-700'
  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      title={TITLES[mode]}
      subtitle={original ? (original.subject || '(no subject)')
        : fromBox?.team ? `Sent from the team mailbox ${fromBox.email}. The team sees it in that mailbox's Sent folder.`
          : 'Sent from your own mailbox. It shows in your Sent folder.'}
      size="lg"
      footer={(
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] text-mist-600">
            {files.length > 0 && `${files.length} file${files.length === 1 ? '' : 's'} · ${fmtSize(total)}`}
          </span>
          <span className="flex gap-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button onClick={send} disabled={busy || blocked.length > 0 || (noConsent.length > 0 && !agreed)}>
              {busy ? 'Sending…' : 'Send'}
            </Button>
          </span>
        </div>
      )}
    >
      <div className="space-y-3">
        {error && <Alert>{error}</Alert>}
        {!original && mailboxes.length > 1 && (
          <label className={label}>
            From
            <select value={from || ''} onChange={(e) => setFrom(e.target.value)} className={INPUT_CLS}>
              {mailboxes.map((b) => (
                <option key={b.id} value={b.id}>{b.team ? `${b.name || 'Team'} · ${b.email}` : b.email} ({PROVIDER_NAMES[b.provider]})</option>
              ))}
            </select>
          </label>
        )}
        <label className={label}>
          <span className="flex items-center justify-between">
            To
            {!showCc && <button type="button" className="text-[12px] font-semibold text-brand-700" onClick={() => setShowCc(true)}>Add Cc</button>}
          </span>
          <input value={v.to} onChange={set('to')} className={INPUT_CLS} placeholder="name@example.com, another@example.com" autoFocus={mode === 'NEW' || mode === 'FORWARD'} />
        </label>
        {showCc && (
          <label className={label}>
            Cc
            <input value={v.cc} onChange={set('cc')} className={INPUT_CLS} />
          </label>
        )}
        {blocked.length > 0 && (
          <Alert>{blocked.map((p) => p.name).join(', ')} {blocked.length === 1 ? 'is' : 'are'} marked do not contact. Remove {blocked.map((p) => p.email).join(', ')} to send.</Alert>
        )}
        {noConsent.length > 0 && (
          <div className="rounded-[5px] border border-sun-100 bg-sun-50 px-3.5 py-3 text-[13px] text-sun-700">
            <p className="m-0 font-semibold">{noConsent.map((p) => p.name).join(', ')} {noConsent.length === 1 ? 'has' : 'have'} no email consent on file.</p>
            <label className="mt-2 flex items-center gap-2 font-medium">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              The patient agreed to get email (this is noted on their timeline)
            </label>
          </div>
        )}
        <label className={label}>
          Subject
          <input value={v.subject} onChange={set('subject')} className={INPUT_CLS} />
        </label>
        <label className={label}>
          Message
          <textarea value={v.body} onChange={set('body')} rows={12} className={`${INPUT_CLS} font-normal leading-relaxed`} autoFocus={mode === 'REPLY' || mode === 'REPLY_ALL'} />
        </label>
        <div>
          <input ref={fileInput} type="file" multiple className="hidden" onChange={(e) => { setFiles((f) => [...f, ...Array.from(e.target.files || [])]); e.target.value = '' }} />
          <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}><Icon name="paperclip" /> Attach files</Button>
          {mode === 'FORWARD' && original?.hasAttachments && (
            <span className="ml-2 text-[12px] text-mist-600">The original attachments are included.</span>
          )}
          {files.length > 0 && (
            <ul className="m-0 mt-2 list-none space-y-1 p-0">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-[13px] text-navy">
                  <Icon name="paperclip" /> <span className="truncate">{f.name}</span>
                  <span className="text-[12px] text-mist-500">{fmtSize(f.size)}</span>
                  <button type="button" className="text-[12px] font-semibold text-danger-600" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}>Remove</button>
                </li>
              ))}
            </ul>
          )}
          <p className="m-0 mt-1.5 text-[12px] text-mist-500">Up to 10 MB in total for Gmail, 3 MB for Outlook.</p>
        </div>
      </div>
    </Modal>
  )
}

const INPUT_CLS = 'mt-1 w-full rounded-[5px] border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

/**
 * Owners and admins: connect a shared address (info@, referrals@…), name it, and choose who can use it.
 * Only members can read a team mailbox, owners and admins included.
 */
function TeamMailboxesModal({ toast, onClose, onChanged }) {
  const data = useAsync(() => mailApi.team(), [])
  const [removing, setRemoving] = useState(null)
  const d = data.data

  async function connect(provider) {
    const r = await connectTeamMail(provider)
    if (r.ok === null) return
    if (!r.ok) {
      toast(r.message || 'The team mailbox was not connected.', 'error')
      return
    }
    toast(r.message || 'Team mailbox connected')
    await data.reload()
    onChanged()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Team mailboxes"
      subtitle="Shared addresses such as info@ or referrals@. Everyone you add can read, answer, assign and close their emails."
      size="lg"
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}
    >
      {data.loading && !d ? <Loading /> : data.error ? <Alert>{data.error}</Alert> : d && (
        <div className="space-y-4">
          {d.mailboxes.length === 0 && (
            <p className="m-0 text-[13.5px] text-mist-700">No team mailboxes yet.</p>
          )}
          {d.mailboxes.map((b) => (
            <TeamMailboxEditor
              key={b.id}
              box={b}
              people={d.people}
              toast={toast}
              onSaved={async () => { await data.reload(); onChanged() }}
              onRemove={() => setRemoving(b)}
              onReconnect={() => connect(b.provider)}
            />
          ))}
          <div className="rounded-[5px] border border-dashed border-mist-300 px-4 py-3.5">
            <p className="m-0 text-[13.5px] font-semibold text-navy">Add a team mailbox</p>
            <p className="m-0 mt-1 text-[12.5px] leading-relaxed text-mist-700">
              On the next screen, sign in with the shared address (for example info@yourpractice.com), not your own.
              Utessa asks for email only, not the calendar. You are added as its first member.
            </p>
            {!d.googleAvailable && !d.microsoftAvailable ? (
              <div className="mt-3"><Alert tone="info">Turn on Google or Microsoft 365 in calendar settings first.</Alert></div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {d.googleAvailable && <Button size="sm" onClick={() => connect('GOOGLE')}><Icon name="plus" /> Connect a Gmail address</Button>}
                {d.microsoftAvailable && <Button size="sm" onClick={() => connect('MICROSOFT')}><Icon name="plus" /> Connect an Outlook address</Button>}
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmModal
        open={Boolean(removing)}
        title="Remove this team mailbox?"
        message={removing ? `Utessa stops reading ${removing.email} and removes its copied emails from Utessa. Nothing is deleted in the mailbox itself, and entries already on patient timelines stay.` : ''}
        confirmLabel="Remove"
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          try {
            await mailApi.removeTeam(removing.id)
            toast('Team mailbox removed')
            setRemoving(null)
            await data.reload()
            onChanged()
          } catch (err) {
            toast(err.message, 'error')
          }
        }}
      />
    </Modal>
  )
}

function TeamMailboxEditor({ box, people, toast, onSaved, onRemove, onReconnect }) {
  const [name, setName] = useState(box.name || '')
  const [members, setMembers] = useState(() => new Set(box.members.map((m) => m.id)))
  const [busy, setBusy] = useState(false)
  const changed = name.trim() !== (box.name || '')
    || members.size !== box.members.length || box.members.some((m) => !members.has(m.id))

  function toggle(id) {
    setMembers((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  async function save() {
    setBusy(true)
    try {
      await mailApi.updateTeam(box.id, { name: name.trim(), memberIds: [...members] })
      toast('Team mailbox saved')
      await onSaved()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-[5px] border border-mist-200 px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className={`h-2 w-2 rounded-full ${!box.connected || box.syncStatus === 'ERROR' ? 'bg-danger-600' : 'bg-brand-600'}`} />
        <span className="font-semibold text-navy">{PROVIDER_NAMES[box.provider]}</span>
        <span className="text-mist-700">{box.email}</span>
        {box.lastSyncedAt && box.connected && <span className="text-mist-500">· checked {fmtRelative(box.lastSyncedAt)}</span>}
        <span className="ml-auto flex gap-1.5">
          {!box.connected && <Button size="sm" variant="secondary" onClick={onReconnect}>Connect again</Button>}
          <Button size="sm" variant="ghost" onClick={onRemove}><Icon name="trash" /> Remove</Button>
        </span>
      </div>
      {(!box.connected || box.error) && <p className="m-0 mt-1.5 text-[12.5px] text-danger-700">{box.error || 'The sign-in ended. Connect it again with the shared address.'}</p>}
      <label className="mt-3 block text-[12.5px] font-semibold text-mist-700">
        Name shown in the Inbox
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={INPUT_CLS} placeholder="Front desk" />
      </label>
      <p className="m-0 mt-3 text-[12.5px] font-semibold text-mist-700">Who can use it ({members.size})</p>
      <div className="mt-1.5 grid max-h-48 gap-1 overflow-y-auto rounded-[5px] border border-mist-200 p-2 sm:grid-cols-2">
        {people.map((x) => (
          <label key={x.id} className="flex items-center gap-2 rounded-[5px] px-2 py-1 text-[13px] text-navy hover:bg-mist-25">
            <input type="checkbox" checked={members.has(x.id)} onChange={() => toggle(x.id)} />
            <span className="truncate">{x.name}</span>
            <span className="truncate text-[12px] text-mist-500">{x.email}</span>
          </label>
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <Button size="sm" onClick={save} disabled={busy || !changed || !name.trim()}>{busy ? 'Saving…' : 'Save'}</Button>
      </div>
    </div>
  )
}
