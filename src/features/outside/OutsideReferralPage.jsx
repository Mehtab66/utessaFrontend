import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { crm } from '../crm/crmApi'
import { DECLINE_REASONS_OUT, openFile } from '../crm/referralShared'
import { ReferralColumns, ReferralFacts, ReferralPath } from '../crm/ReferralParts'
import { Alert, Button, Card, DetailGrid, Field, Loading, Modal, Pill, useToast, fmtDate, fmtDateTime, formatPhone, fromLocalInput, toLocalInput } from '../crm/ui'
import { forgetLink, inAppPath, outside, savedSession, savedToken } from './outsideApi'
import { FILES, tooLarge } from './outsideFiles'
import { CodeInput, Frame, Submit } from './outsideShared'

const HIDE_AFTER_MS = 30 * 60_000

/** /referral#secret from the email, or /referral with the number printed on a fax. */
export default function OutsideReferralPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [token, setToken] = useState(savedToken.get)
  const [session, setSession] = useState(savedSession.get)
  const [first, setFirst] = useState(null)
  const [notice, setNotice] = useState('')
  const { user, loading } = useAuth()
  const checking = useSignedInOwner(token, user, loading)

  // Take the secret out of the address bar and the browser history at once
  useEffect(() => {
    const fresh = location.hash.slice(1)
    if (!fresh) return
    if (fresh !== savedToken.get()) {
      savedSession.set('')
      setSession('')
      setFirst(null)
    }
    savedToken.set(fresh)
    setToken(fresh)
    setNotice('')
    navigate(location.pathname, { replace: true })
  }, [location.hash, location.pathname, navigate])

  const ended = useCallback(() => {
    savedSession.set('')
    setSession('')
    setFirst(null)
    setNotice('Your visit ended to keep the information private. Ask for a new code to continue.')
  }, [])
  const forget = () => {
    forgetLink()
    setSession('')
    setToken('')
    setFirst(null)
    setNotice('')
  }

  if (location.hash || (token && !session && checking)) return <Frame><Loading /></Frame>
  if (!token) return <ByReference />
  if (!session) {
    return (
      <Unlock
        key={token}
        token={token}
        notice={notice}
        onForget={forget}
        onOpen={(opened) => {
          savedSession.set(opened.session)
          setFirst(opened.view)
          setSession(opened.session)
        }}
      />
    )
  }
  return <Shared key={session} session={session} first={first} onEnded={ended} onClose={forget} />
}

/** The owner is already signed in to Utessa in this browser: open the referral there, without a code. */
function useSignedInOwner(token, user, loading) {
  const navigate = useNavigate()
  const [checked, setChecked] = useState('')
  const owner = user?.role === 'OWNER' && !user.superAdmin && user.onboardingDone
  useEffect(() => {
    if (!token || loading) return undefined
    let gone = false
    const done = () => { if (!gone) setChecked(token) }
    if (!owner) { done(); return undefined }
    crm.networkWaiting().then((list) => {
      if (gone) return
      const mine = list.find((w) => w.token === token)
      if (!mine) { done(); return }
      forgetLink()
      navigate(inAppPath(mine.id), { replace: true })
    }).catch(done)
    return () => { gone = true }
  }, [token, loading, owner, navigate])
  return checked !== token
}

/* ─── Before the code ──────────────────────────────────────────────────── */

function ByReference() {
  const [v, setV] = useState({ reference: '', email: '' })
  const [state, setState] = useState({ busy: false, error: '', sent: false })
  const set = (k) => (x) => setV((p) => ({ ...p, [k]: x }))

  async function submit(e) {
    e.preventDefault()
    if (!v.reference.trim() || !v.email.trim()) {
      setState({ busy: false, error: 'Enter the reference number and your office’s email.', sent: false })
      return
    }
    setState({ busy: true, error: '', sent: false })
    try {
      await outside.reference(v.reference.trim(), v.email.trim())
      setState({ busy: false, error: '', sent: true })
    } catch (err) {
      setState({ busy: false, error: err.message, sent: false })
    }
  }

  if (state.sent) {
    return (
      <Frame title="Check your email">
        <p className="m-0 text-[14px] text-navy">If the number and the email match a referral, we sent a secure link to that email. It can take a few minutes.</p>
        <p className="m-0 mt-3 text-[13.5px] text-mist-700">No email? The practice may have another address for your office. Please call them, or answer by fax.</p>
        <Button variant="secondary" className="mt-4" onClick={() => setState({ busy: false, error: '', sent: false })}>Try again</Button>
      </Frame>
    )
  }
  return (
    <Frame title="Answer a referral">
      <p className="m-0 mb-4 text-[14px] text-mist-700">Did you get a referral by fax? We email a secure link to the address the practice has for your office.</p>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Alert>{state.error}</Alert>
        <Field field={{ name: 'reference', label: 'Reference number', placeholder: '1A2B3C4D', hint: 'It is printed on the fax.' }} value={v.reference} onChange={set('reference')} />
        <Field field={{ name: 'email', label: 'Your office’s email', type: 'email' }} value={v.email} onChange={set('email')} />
        <Submit busy={state.busy}>Email me the link</Submit>
      </form>
    </Frame>
  )
}

const STOPPED = {
  EXPIRED: ['This link has expired', 'Please ask the practice to send a new link.'],
  LOCKED: ['This link is locked', 'A wrong code was entered too many times. Please ask the practice to send a new link.'],
  CANCELLED: ['This link was cancelled', 'Please call the practice if you still need the referral.'],
  MOVED: ['This referral is in your Utessa account', 'Sign in to see it and answer. The link is closed.'],
}

function Unlock({ token, notice, onOpen, onForget }) {
  const [link, setLink] = useState(null)
  const [missing, setMissing] = useState('')
  const [sent, setSent] = useState(0)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => outside.link(token).then(setLink).catch((err) => setMissing(err.message)), [token])
  useEffect(() => { load() }, [load])

  async function act(fn) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (err) {
      setError(err.message)
      if (err.status === 410) load()
    } finally {
      setBusy(false)
    }
  }
  const send = () => act(async () => {
    await outside.sendCode(token)
    setSent((n) => n + 1)
    setCode('')
  })
  const open = (e) => {
    e.preventDefault()
    if (code.length !== 6) { setError('Enter the 6-digit code.'); return }
    if (!name.trim()) { setError('Enter your name.'); return }
    act(async () => onOpen(await outside.open(token, code, name.trim())))
  }

  if (missing) {
    return (
      <Frame title="The link could not be opened">
        <p className="m-0 text-[14px] text-navy">{missing}</p>
        <Button variant="secondary" className="mt-4" onClick={onForget}>Use a reference number</Button>
      </Frame>
    )
  }
  if (!link) return <Frame><Loading /></Frame>
  const practice = { name: link.practiceName, phone: link.practicePhone }
  const stopped = STOPPED[link.state]
  if (stopped) return <Frame practice={practice} title={stopped[0]}><p className="m-0 text-[14px] text-navy">{stopped[1]}</p>{link.state === 'MOVED' && <SignIn />}</Frame>

  return (
    <Frame practice={practice} title={link.audience === 'SENDER' ? 'Your referral' : 'You have a referral'}>
      {notice && !sent && <Alert tone="info">{notice}</Alert>}
      <Alert>{error}</Alert>
      {!sent ? (
        <>
          <p className="m-0 mb-4 text-[14px] text-navy">To keep the patient’s information private, we email a one-time code to <b className="font-semibold">{link.emailHint}</b>.</p>
          <Button size="lg" className="w-full" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Email me the code'}</Button>
        </>
      ) : (
        <form onSubmit={open} className="space-y-3" noValidate>
          <p className="m-0 text-[14px] text-navy">{sent > 1 ? 'We sent a new code' : 'We sent a code'} to <b className="font-semibold">{link.emailHint}</b>. It works for 15 minutes.</p>
          <CodeInput value={code} onChange={setCode} />
          <Field field={{ name: 'name', label: 'Your name', hint: 'The practice sees who opened the referral.' }} value={name} onChange={setName} />
          <Submit busy={busy}>Open the referral</Submit>
          <Button variant="ghost" className="w-full" disabled={busy} onClick={send}>Send a new code</Button>
        </form>
      )}
    </Frame>
  )
}

/* ─── The shared referral ──────────────────────────────────────────────── */

const ANSWERS = {
  ACCEPTED: { button: 'Accept', title: 'Accept this referral?', save: 'Accept' },
  SCHEDULED: { button: 'Send visit date', title: 'Visit date', save: 'Send visit date' },
  NEEDS_INFO: { button: 'Ask for information', title: 'What do you need?', save: 'Send' },
  DECLINED: { button: 'Decline', title: 'Decline this referral?', save: 'Decline', variant: 'danger' },
  SEEN: { button: 'Patient was seen', title: 'Was the patient seen?', save: 'Yes, patient was seen' },
  NO_SHOW: { button: 'Did not come', title: 'The patient did not come?', save: 'Confirm' },
  UNREACHABLE: { button: 'Can’t reach patient', title: 'You could not reach the patient?', save: 'Confirm' },
}
/** What usually comes next; the last one is the main button. */
const NEXT = {
  NEW: ['DECLINED', 'NEEDS_INFO', 'SCHEDULED', 'ACCEPTED'],
  NEEDS_INFO: ['DECLINED', 'SCHEDULED', 'ACCEPTED'],
  ACCEPTED: ['DECLINED', 'NEEDS_INFO', 'UNREACHABLE', 'SCHEDULED'],
  UNREACHABLE: ['DECLINED', 'SCHEDULED'],
  SCHEDULED: ['NO_SHOW', 'SCHEDULED', 'SEEN'],
  NO_SHOW: ['DECLINED', 'SCHEDULED'],
}

/** `inApp`: shown inside the signed-in app, which has its own frame and signs out after no activity. */
export function Shared({ session, first, onEnded, onClose, inApp = false, footer }) {
  const navigate = useNavigate()
  const [view, setView] = useState(first)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [toastNode, toast] = useToast()

  const fail = useCallback((err) => {
    if (err.status === 401) onEnded()
    else setError(err.message)
  }, [onEnded])
  useEffect(() => {
    if (!first) outside.view(session).then(setView).catch(fail)
  }, [first, session, fail])

  // Nobody at the screen for 30 minutes: hide the patient
  useEffect(() => {
    if (inApp) return undefined
    let timer
    const restart = () => { clearTimeout(timer); timer = setTimeout(onEnded, HIDE_AFTER_MS) }
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll']
    events.forEach((e) => window.addEventListener(e, restart, { passive: true }))
    restart()
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, restart)) }
  }, [inApp, onEnded])

  // An office that is new to Utessa: the patient stays hidden until it has an account, made on the normal sign-up page
  const mustJoin = view?.audience === 'RECEIVER' && view.account && !view.account.hasAccount
  useEffect(() => {
    if (mustJoin) navigate('/signup', { replace: true, state: { referral: true } })
  }, [mustJoin, navigate])

  /** Runs one action and shows the new state. True when it worked. */
  async function act(key, fn, message) {
    if (busy) return false
    setBusy(key)
    setError('')
    setDone('')
    try {
      setView(await fn())
      if (inApp) toast(message)
      else setDone(message)
      return true
    } catch (err) {
      fail(err)
      return false
    } finally {
      setBusy('')
    }
  }
  const show = (load, after) => openFile(async () => {
    try {
      const url = await load()
      after?.()
      return url
    } catch (err) {
      if (err.status === 401) onEnded()
      throw err
    }
  }, (message) => setError(message))

  if (!view || mustJoin) return inApp ? <><Alert>{error}</Alert>{!error && <Loading />}</> : <Frame><Alert>{error}</Alert>{!error && <Loading />}</Frame>
  const v = view
  const receiver = v.audience === 'RECEIVER'
  // A web form the practice has not turned into a referral yet: only the status is there
  const waiting = !receiver && v.status === 'NEW' && v.files.length === 0 && v.messages.length === 0
  const page = (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="m-0 min-w-0 break-words text-[24px] tracking-[-0.02em] text-ink-950" style={{ fontWeight: 500 }}>{v.patientName || 'Referral'}</h1>
            {v.urgent && <Pill tone="red">Urgent</Pill>}
            {STATUS[v.status] && <Pill tone={STATUS[v.status][1]}>{STATUS[v.status][0]}</Pill>}
          </div>
          <p className="m-0 mt-1 text-[13.5px] text-mist-600">
            {v.serviceRequested || 'Referral'} · {receiver ? 'from' : 'to'} {v.practiceName}{receiver && v.referringProviderName && v.referringProviderName !== v.practiceName ? `, ${v.referringProviderName}` : ''}
          </p>
        </div>
        {!inApp && <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>}
      </header>

      <Alert>{error}</Alert>
      {done && !inApp && <p role="status" className="m-0 rounded-[5px] border border-success-200 bg-success-50 px-3.5 py-3 text-sm font-medium text-success-600">{done}</p>}

      {v.status !== 'CLOSED' && <ReferralPath {...progress(v.status)} />}
      <Status key={v.status} v={v} receiver={receiver} busy={busy} problem={error} onAnswer={(body) => act('answer', () => outside.answer(session, body), 'Saved. The practice can see your answer.')} />

      <ReferralColumns
        side={(
          <>
            <Card title={receiver ? 'Sent by' : 'Sent to'}>
              <DetailGrid items={[
                ['Practice', v.practiceName],
                v.practicePhone && ['Phone', <a key="p" className="text-brand-700" href={`tel:${v.practicePhone}`}>{formatPhone(v.practicePhone)}</a>],
                v.practiceFax && ['Fax', formatPhone(v.practiceFax)],
                v.referringProviderName && ['Referring doctor', [v.referringProviderName, v.referringProviderNpi && `NPI ${v.referringProviderNpi}`].filter(Boolean).join(', ')],
                v.sentOn && ['Sent', fmtDate(v.sentOn)],
                ['Reference', v.reference],
              ]} />
            </Card>
            {!waiting && <Messages v={v} busy={busy} onSend={(text) => act('message', () => outside.message(session, text), 'Message sent')} />}
            {inApp ? footer : v.account && <Account account={v.account} />}
          </>
        )}
      >
        <ReferralFacts
          reason={v.reason}
          groups={[
            ['Referral', [
              ['Appointment', v.appointmentAt ? `${fmtDateTime(v.appointmentAt)}${v.appointmentProvider ? ` with ${v.appointmentProvider}` : ''}` : 'Not booked yet'],
              ['Diagnosis (ICD-10)', v.diagnosisCodes],
              v.referredToProvider && ['Referred to', v.referredToProvider],
              v.authorizationNumber && ['Authorization number', v.authorizationNumber],
            ]],
            ['Patient', [
              ['Date of birth', v.patientDateOfBirth && fmtDate(v.patientDateOfBirth)],
              receiver && ['Phone', v.patientPhone && formatPhone(v.patientPhone)],
              receiver && ['Insurance', [v.insurancePayer, v.memberId && `ID ${v.memberId}`].filter(Boolean).join(', ')],
            ]],
          ]}
        />
        {!waiting && (
          <Files
            v={v}
            receiver={receiver}
            busy={busy}
            onOpen={(f) => show(() => outside.fileUrl(session, f.id), receiver ? null : () => outside.view(session).then(setView).catch(() => {}))}
            onDownload={() => show(() => outside.downloadUrl(session))}
            onAdd={(file) => act('file', () => outside.addFile(session, file), receiver ? 'Report sent. The practice has it now.' : 'Document added')}
          />
        )}
      </ReferralColumns>
      {toastNode}
    </div>
  )
  return inApp ? page : <Frame wide practice={{ name: v.practiceName, phone: v.practicePhone }}>{page}</Frame>
}

/** Same words and colours as the referral list inside Utessa. */
const STATUS = {
  NEW: ['New', 'blue'], ACCEPTED: ['Accepted', 'ink'], SCHEDULED: ['Scheduled', 'teal'], SEEN: ['Seen', 'teal'], REPORT: ['Report sent', 'green'],
  NEEDS_INFO: ['Needs information', 'amber'], DECLINED: ['Declined', 'red'], NO_SHOW: ['No-show', 'red'], UNREACHABLE: ['Could not reach patient', 'red'],
  CLOSED: ['Closed', 'gray'],
}
const PATH = ['NEW', 'ACCEPTED', 'SCHEDULED', 'SEEN', 'REPORT']
/** Where a status that is not a normal step happened. */
const OFF_PATH = { NEEDS_INFO: 0, DECLINED: 0, UNREACHABLE: 1, NO_SHOW: 2 }
function progress(status) {
  const off = OFF_PATH[status]
  const at = off ?? PATH.indexOf(status)
  return { at, bad: off !== undefined, steps: PATH.map((s, i) => ({ key: s, label: STATUS[i === at ? status : s][0] })) }
}

const LINK_BUTTON = 'mt-4 inline-flex h-10 items-center rounded-[5px] bg-brand-600 px-4 text-[14px] font-semibold text-white no-underline hover:bg-brand-700'
const SignIn = ({ next, children = 'Sign in to Utessa' }) => <Link to="/login" state={next ? { next } : undefined} className={LINK_BUTTON}>{children}</Link>

/** For an office that has an account but came with the link: the same referral is there too. */
function Account({ account }) {
  return (
    <Card title="Open it in your Utessa account">
      <p className="m-0 text-[13.5px] text-navy">Sign in with {account.email} to answer this referral inside Utessa. You don’t need a code there.</p>
      <SignIn next={inAppPath(account.linkId)}>Sign in and open the referral</SignIn>
    </Card>
  )
}

function Status({ v, receiver, busy, problem, onAnswer }) {
  const [tried, setTried] = useState(false)
  const [choice, setChoice] = useState(null)
  const [f, setF] = useState({
    appointmentAt: toLocalInput(v.appointmentAt), providerName: v.appointmentProvider || v.referredToProvider || '', info: '', reason: DECLINE_REASONS_OUT[0], note: '',
  })
  const [error, setError] = useState('')
  const set = (k) => (x) => setF((p) => ({ ...p, [k]: x }))
  const options = v.canAnswer ? NEXT[v.status] || [] : []
  const answer = choice && ANSWERS[choice]

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    if (choice === 'SCHEDULED' && !f.appointmentAt) { setError('Enter the date and time.'); return }
    if (choice === 'NEEDS_INFO' && !f.info.trim()) { setError('Write what you need.'); return }
    setError('')
    setTried(true)
    const ok = await onAnswer({
      status: choice,
      appointmentAt: choice === 'SCHEDULED' ? fromLocalInput(f.appointmentAt) : null,
      providerName: choice === 'SCHEDULED' ? f.providerName || null : null,
      info: choice === 'NEEDS_INFO' ? f.info : null,
      reason: choice === 'DECLINED' ? f.reason : null,
      note: f.note || null,
    })
    if (ok) setChoice(null)
  }

  const detail = {
    SCHEDULED: v.appointmentAt && `${fmtDateTime(v.appointmentAt)}${v.appointmentProvider ? ` with ${v.appointmentProvider}` : ''}`,
    NEEDS_INFO: v.needsInfo,
    DECLINED: v.declineReason && `Reason: ${v.declineReason}`,
  }[v.status]
  const hint = detail || (receiver
    ? {
      NEW: 'Check the reason and the documents first.',
      ACCEPTED: 'Call the patient, then send the visit date to the practice.',
      UNREACHABLE: 'Send the visit date when you reach the patient.',
      NO_SHOW: 'Call the patient to book a new date.',
      SEEN: 'Add it under Documents. The practice gets it at once.',
    }[v.status]
    : v.status === 'NEEDS_INFO' && 'Add a document or write a message.')
  const attention = receiver ? ['NEEDS_INFO', 'NO_SHOW', 'UNREACHABLE'].includes(v.status) : ['NEEDS_INFO', 'DECLINED'].includes(v.status)
  return (
    <section className={`flex flex-wrap items-center justify-between gap-3 rounded-[5px] border px-5 py-4 ${attention ? 'border-sun-100 bg-sun-50' : 'border-brand-100 bg-brand-50'}`}>
      <div className="min-w-0 flex-1 basis-[280px]">
        <h2 className="m-0 break-words text-[15px] font-semibold text-ink-950">{v.statusText}</h2>
        {hint && <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[13.5px] text-mist-800">{hint}</p>}
        {!receiver && v.status === 'NEEDS_INFO' && detail && <p className="m-0 mt-0.5 text-[13.5px] text-mist-800">Add a document or write a message.</p>}
      </div>
      {options.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {options.map((o, i) => (
            <Button key={o} variant={i === options.length - 1 ? 'primary' : ANSWERS[o].variant || 'secondary'} disabled={Boolean(busy)} onClick={() => { setError(''); setTried(false); setChoice(o) }}>
              {o === 'SCHEDULED' && v.status === 'SCHEDULED' ? 'Change date' : ANSWERS[o].button}
            </Button>
          ))}
        </div>
      )}
      <Modal
        open={Boolean(answer)}
        size="md"
        title={answer?.title}
        subtitle={v.patientName}
        onClose={() => setChoice(null)}
        footer={(
          <>
            <Button variant="secondary" disabled={Boolean(busy)} onClick={() => setChoice(null)}>Cancel</Button>
            <Button variant={answer?.variant} disabled={Boolean(busy)} onClick={submit}>{busy === 'answer' ? 'Saving…' : answer?.save}</Button>
          </>
        )}
      >
        <form onSubmit={submit} noValidate>
          <Alert>{error || (tried && problem)}</Alert>
          <div className="grid gap-3 sm:grid-cols-2">
            {choice === 'SCHEDULED' && (
              <>
                <Field field={{ name: 'at', label: 'Date and time *', type: 'datetime' }} value={f.appointmentAt} onChange={set('appointmentAt')} />
                <Field field={{ name: 'doctor', label: 'Doctor' }} value={f.providerName} onChange={set('providerName')} />
              </>
            )}
            {choice === 'NEEDS_INFO' && <Field field={{ name: 'info', label: 'Information you need *', type: 'textarea', placeholder: 'Last lab results' }} value={f.info} onChange={set('info')} />}
            {choice === 'DECLINED' && <Field field={{ name: 'reason', label: 'Reason', type: 'select', noEmpty: true, options: DECLINE_REASONS_OUT, span: 2 }} value={f.reason} onChange={set('reason')} />}
            {choice !== 'NEEDS_INFO' && <Field field={{ name: 'note', label: 'Note to the practice (optional)', type: 'textarea', rows: 2 }} value={f.note} onChange={set('note')} />}
          </div>
        </form>
      </Modal>
    </section>
  )
}

function Files({ v, receiver, busy, onOpen, onDownload, onAdd }) {
  const input = useRef(null)
  const [error, setError] = useState('')
  const canAdd = v.open && v.status !== 'DECLINED'
  function add(file) {
    if (!file) return
    const problem = tooLarge([file])
    setError(problem)
    if (!problem) onAdd(file)
    input.current.value = ''
  }
  const line = 'flex flex-wrap items-center justify-between gap-2 border-b border-mist-100 py-2.5 text-[13.5px] last:border-0'
  return (
    <Card
      title="Documents"
      actions={(
        <>
          {receiver && <Button size="sm" variant="ghost" onClick={onDownload}>Download all (PDF)</Button>}
          {canAdd && (
            <Button size="sm" variant={receiver && v.status === 'SEEN' ? 'primary' : 'secondary'} disabled={Boolean(busy)} onClick={() => input.current.click()}>
              {busy === 'file' ? 'Sending…' : receiver ? 'Send your report' : 'Add file'}
            </Button>
          )}
        </>
      )}
      bodyClassName="p-0 px-5 py-1"
    >
      <input ref={input} type="file" accept={FILES} className="hidden" aria-label="Choose a file" onChange={(e) => add(e.target.files[0])} />
      {error && <div className="pt-3"><Alert>{error}</Alert></div>}
      <ul className="m-0 list-none p-0">
        {v.files.map((f) => (
          <li key={f.id} className={line}>
            <span className="min-w-0">
              <span className="block break-words font-medium text-navy">{f.name}</span>
              <span className="block text-[12px] text-mist-600">{f.yours ? 'From your office' : `From ${v.practiceName}`}, {fmtDate(f.addedAt)}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => onOpen(f)}>View</Button>
          </li>
        ))}
        {v.files.length === 0 && <li className={`${line} text-mist-600`}>No documents.</li>}
      </ul>
      {canAdd && <p className="m-0 border-t border-mist-100 py-2.5 text-[12.5px] text-mist-600">You can add a PDF, TIFF, JPG or PNG, up to 10 MB.</p>}
    </Card>
  )
}

function Messages({ v, busy, onSend }) {
  const [text, setText] = useState('')
  async function send(e) {
    e.preventDefault()
    if (text.trim() && await onSend(text.trim())) setText('')
  }
  return (
    <Card title="Messages">
      {v.messages.length === 0 && <p className="m-0 text-[13.5px] text-mist-600">No messages yet.</p>}
      <ul className="m-0 max-h-[420px] list-none space-y-2.5 overflow-y-auto p-0">
        {v.messages.map((m, i) => (
          <li key={i} className={`rounded-[5px] border px-3 py-2.5 ${m.yours ? 'border-brand-100 bg-brand-50' : 'border-mist-200 bg-white'}`}>
            <p className="m-0 text-[12.5px] text-mist-600">{m.author}, {fmtDateTime(m.at)}</p>
            <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[13.5px] text-navy">{m.body}</p>
          </li>
        ))}
      </ul>
      {v.open && (
        <form onSubmit={send} className="mt-3">
          <Field field={{ name: 'text', label: `Write to ${v.practiceName}`, type: 'textarea', rows: 2 }} value={text} onChange={setText} />
          <div className="mt-2 flex justify-end"><Button type="submit" size="sm" disabled={Boolean(busy) || !text.trim()}>{busy === 'message' ? 'Sending…' : 'Send message'}</Button></div>
        </form>
      )}
    </Card>
  )
}
