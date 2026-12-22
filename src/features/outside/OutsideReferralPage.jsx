import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { DECLINE_REASONS_OUT, openFile } from '../crm/referralShared'
import { Alert, Button, DetailGrid, Field, Loading, fmtDate, fmtDateTime, formatPhone, fromLocalInput, toLocalInput } from '../crm/ui'
import { outside, savedSession, savedToken } from './outsideApi'
import { FILES, tooLarge } from './outsideFiles'
import { Box, CodeInput, Frame, Submit } from './outsideShared'

const HIDE_AFTER_MS = 30 * 60_000

/** /referral#secret from the email, or /referral with the number printed on a fax. */
export default function OutsideReferralPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [token, setToken] = useState(savedToken.get)
  const [session, setSession] = useState(savedSession.get)
  const [first, setFirst] = useState(null)
  const [notice, setNotice] = useState('')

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
    savedSession.set('')
    savedToken.set('')
    setSession('')
    setToken('')
    setFirst(null)
    setNotice('')
  }

  if (location.hash) return <Frame><Loading /></Frame>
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

function Shared({ session, first, onEnded, onClose }) {
  const [view, setView] = useState(first)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [joined, setJoined] = useState(false)

  const fail = useCallback((err) => {
    if (err.status === 401) onEnded()
    else setError(err.message)
  }, [onEnded])
  useEffect(() => {
    if (!first) outside.view(session).then(setView).catch(fail)
  }, [first, session, fail])

  // Nobody at the screen for 30 minutes: hide the patient
  useEffect(() => {
    let timer
    const restart = () => { clearTimeout(timer); timer = setTimeout(onEnded, HIDE_AFTER_MS) }
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll']
    events.forEach((e) => window.addEventListener(e, restart, { passive: true }))
    restart()
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, restart)) }
  }, [onEnded])

  /** Runs one action and shows the new state. True when it worked. */
  async function act(key, fn, message) {
    if (busy) return false
    setBusy(key)
    setError('')
    setDone('')
    try {
      setView(await fn())
      setDone(message)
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

  if (!view) return <Frame><Alert>{error}</Alert>{!error && <Loading />}</Frame>
  const v = view
  const receiver = v.audience === 'RECEIVER'
  // The patient stays hidden until the office has its own Utessa account
  if (receiver && v.account && !v.account.hasAccount) {
    return (
      <Join
        v={v}
        session={session}
        onEnded={onEnded}
        onClose={onClose}
        onJoined={async () => {
          setView(await outside.view(session))
          setJoined(true)
          setDone('Your Utessa account is ready. You can answer the referral now.')
          window.scrollTo(0, 0)
        }}
      />
    )
  }
  // A web form the practice has not turned into a referral yet: only the status is there
  const waiting = !receiver && v.status === 'NEW' && v.files.length === 0 && v.messages.length === 0
  return (
    <Frame wide practice={{ name: v.practiceName, phone: v.practicePhone }}>
      <div className="space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="m-0 break-words text-[24px] tracking-[-0.02em] text-ink-950" style={{ fontWeight: 500 }}>{v.patientName || 'Referral'}</h1>
            <p className="m-0 mt-1 text-[13.5px] text-mist-700">{[v.serviceRequested, `reference ${v.reference}`, v.sentOn && `sent ${fmtDate(v.sentOn)}`].filter(Boolean).join(' · ')}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
        </header>

        <Alert>{error}</Alert>
        {done && <p role="status" className="mx-0 mb-4 mt-0 rounded-[5px] border border-success-200 bg-success-50 px-3.5 py-3 text-sm font-medium text-success-600">{done}</p>}
        {v.urgent && v.open && <Alert tone="warn">This referral is urgent.</Alert>}

        <Status key={v.status} v={v} receiver={receiver} busy={busy} onAnswer={(body) => act('answer', () => outside.answer(session, body), 'Thank you. The practice can see your answer.')} />

        <Box title="Referral">
          <div className="mb-3">
            <p className="m-0 text-[12.5px] font-medium text-mist-600">Reason</p>
            <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[13.5px] text-navy">{v.reason || 'Not entered'}</p>
          </div>
          <DetailGrid items={[
            v.patientDateOfBirth && ['Date of birth', fmtDate(v.patientDateOfBirth)],
            v.patientPhone && ['Patient phone', formatPhone(v.patientPhone)],
            v.diagnosisCodes && ['Diagnosis (ICD-10)', v.diagnosisCodes],
            receiver && ['Insurance', [v.insurancePayer || 'Not entered', v.memberId && `ID ${v.memberId}`].filter(Boolean).join(', ')],
            v.authorizationNumber && ['Authorization number', v.authorizationNumber],
            v.referringProviderName && ['Referring doctor', [v.referringProviderName, v.referringProviderNpi && `NPI ${v.referringProviderNpi}`].filter(Boolean).join(', ')],
            v.referredToProvider && ['Referred to', v.referredToProvider],
            v.practiceFax && ['Practice fax', formatPhone(v.practiceFax)],
          ].filter(Boolean)} />
        </Box>

        {!waiting && (
          <Files
            v={v}
            receiver={receiver}
            busy={busy}
            onOpen={(f) => show(() => outside.fileUrl(session, f.id), receiver ? null : () => outside.view(session).then(setView).catch(() => {}))}
            onDownload={() => show(() => outside.downloadUrl(session))}
            onAdd={(file) => act('file', () => outside.addFile(session, file), receiver ? 'Thank you. The practice has your report.' : 'The document was added.')}
          />
        )}
        {!waiting && <Messages v={v} busy={busy} onSend={(text) => act('message', () => outside.message(session, text), 'Message sent.')} />}
        {v.account && <Account account={v.account} signedIn={joined} />}
      </div>
    </Frame>
  )
}

const LINK_BUTTON = 'mt-4 inline-flex h-10 items-center rounded-[5px] bg-brand-600 px-4 text-[14px] font-semibold text-white no-underline hover:bg-brand-700'
const SignIn = () => <a href="/login" className={LINK_BUTTON}>Sign in to Utessa</a>

const ACCOUNT_FIELDS = [
  { name: 'practiceName', label: 'Practice name *', span: 2 },
  { name: 'fullName', label: 'Your name *' },
  { name: 'password', label: 'Password *', type: 'password', hint: 'At least 8 characters.' },
]

/** The first step for an office that is new to Utessa: what waits, and the free account that opens it. */
function Join({ v, session, onJoined, onEnded, onClose }) {
  const [form, setForm] = useState({ practiceName: v.officeName || '', fullName: v.personName || '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function create(e) {
    e.preventDefault()
    if (busy) return
    if (!form.practiceName.trim() || !form.fullName.trim()) { setError('Enter your practice name and your name.'); return }
    if ((form.password || '').length < 8) { setError('Use a password of at least 8 characters.'); return }
    if (!form.termsAccepted) { setError('Accept the terms and BAA to create your account.'); return }
    setBusy(true)
    setError('')
    try {
      await outside.createAccount(session, { ...form, practiceName: form.practiceName.trim(), fullName: form.fullName.trim() })
      await onJoined()
    } catch (err) {
      setBusy(false)
      if (err.status === 401) onEnded()
      else setError(err.message)
    }
  }

  return (
    <Frame wide practice={{ name: v.practiceName, phone: v.practicePhone }}>
      <div className="space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="m-0 break-words text-[24px] tracking-[-0.02em] text-ink-950" style={{ fontWeight: 500 }}>{v.practiceName} sent you a referral</h1>
            <p className="m-0 mt-1 text-[13.5px] text-mist-700">{[v.serviceRequested, `reference ${v.reference}`, v.sentOn && `sent ${fmtDate(v.sentOn)}`].filter(Boolean).join(' · ')}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
        </header>
        {v.urgent && v.open && <Alert tone="warn">This referral is urgent.{v.practicePhone ? ` You can also call the practice at ${formatPhone(v.practicePhone)}.` : ''}</Alert>}
        {!v.open && <Alert tone="info">{v.statusText}</Alert>}
        <Box title="Create your free Utessa account to open it">
          <p className="m-0 text-[13.5px] text-navy">Then you can see the patient and the documents, accept or decline, and send the visit date. Receiving and answering referrals is always free. No card needed.</p>
          <form onSubmit={create} className="mt-4 space-y-3" noValidate>
            <Alert>{error}</Alert>
            <p className="mx-0 mb-3 mt-0 text-[13px] text-mist-700">You will sign in with <b className="break-all font-semibold">{v.account.email}</b>.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {ACCOUNT_FIELDS.map((f) => <Field key={f.name} field={f} value={form[f.name]} onChange={(x) => setForm((p) => ({ ...p, [f.name]: x }))} />)}
            </div>
            <Field field={{ name: 'termsAccepted', label: 'I agree to the Terms of Service and Privacy Policy, and I’m authorized to accept the Business Associate Agreement (BAA) on behalf of this practice.', type: 'checkbox' }} value={form.termsAccepted} onChange={(x) => setForm((p) => ({ ...p, termsAccepted: x }))} />
            <Submit busy={busy}>Create account and open the referral</Submit>
          </form>
        </Box>
      </div>
    </Frame>
  )
}

/** Under the referral: the way into the office's own account. */
function Account({ account, signedIn }) {
  return (
    <Box title={signedIn ? 'Get the next referrals without a link' : 'You have a Utessa account'}>
      <p className="m-0 text-[13.5px] text-navy">Join the Utessa network in your account. Referrals to {account.email} from practices in the network then come straight into your list.</p>
      {signedIn
        ? <a href="/app/crm/referrals?network=1" className={LINK_BUTTON}>Open my Utessa account</a>
        : <SignIn />}
    </Box>
  )
}

function Status({ v, receiver, busy, onAnswer }) {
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
    if (choice === 'SCHEDULED' && !f.appointmentAt) { setError('Enter the date and time.'); return }
    if (choice === 'NEEDS_INFO' && !f.info.trim()) { setError('Write what you need.'); return }
    setError('')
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
  const attention = receiver ? v.status === 'NEW' : ['NEEDS_INFO', 'DECLINED'].includes(v.status)
  return (
    <section className={`rounded-[5px] border px-5 py-4 ${attention ? 'border-sun-100 bg-sun-50' : 'border-brand-100 bg-brand-50'}`}>
      {!choice ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-[240px]">
            <h2 className="m-0 break-words text-[15px] font-semibold text-ink-950">{v.statusText}</h2>
            {detail && <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[13.5px] text-mist-800">{detail}</p>}
            {!receiver && v.status === 'NEEDS_INFO' && <p className="m-0 mt-0.5 text-[13.5px] text-mist-800">Add a document or write a message below.</p>}
          </div>
          {options.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {options.map((o, i) => (
                <Button key={o} variant={i === options.length - 1 ? 'primary' : ANSWERS[o].variant || 'secondary'} disabled={Boolean(busy)} onClick={() => { setError(''); setChoice(o) }}>
                  {o === 'SCHEDULED' && v.status === 'SCHEDULED' ? 'Change date' : ANSWERS[o].button}
                </Button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <h2 className="m-0 mb-3 text-[15px] font-semibold text-ink-950">{answer.title}</h2>
          <Alert>{error}</Alert>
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
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={Boolean(busy)} onClick={() => setChoice(null)}>Back</Button>
            <Button type="submit" variant={answer.variant} disabled={Boolean(busy)}>{busy === 'answer' ? 'Saving…' : answer.save}</Button>
          </div>
        </form>
      )}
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
  return (
    <Box title="Documents">
      <input ref={input} type="file" accept={FILES} className="hidden" aria-label="Choose a file" onChange={(e) => add(e.target.files[0])} />
      <Alert>{error}</Alert>
      <ul className="m-0 list-none p-0">
        {v.files.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-mist-100 py-2.5 text-[13.5px] first:pt-0">
            <span className="min-w-0">
              <span className="block break-words font-medium text-navy">{f.name}</span>
              <span className="block text-[12px] text-mist-600">{f.yours ? 'From your office' : `From ${v.practiceName}`}, {fmtDate(f.addedAt)}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => onOpen(f)}>View</Button>
          </li>
        ))}
        {v.files.length === 0 && <li className="text-[13.5px] text-mist-600">No documents.</li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {canAdd && (
          <Button variant={receiver && v.status === 'SEEN' ? 'primary' : 'secondary'} disabled={Boolean(busy)} onClick={() => input.current.click()}>
            {busy === 'file' ? 'Sending…' : receiver ? 'Send your report' : 'Add a document'}
          </Button>
        )}
        {receiver && <Button variant="secondary" onClick={onDownload}>Download everything (PDF)</Button>}
      </div>
      {canAdd && <p className="m-0 mt-2 text-[12.5px] text-mist-600">PDF, TIFF, JPG or PNG, up to 10 MB.</p>}
    </Box>
  )
}

function Messages({ v, busy, onSend }) {
  const [text, setText] = useState('')
  async function send(e) {
    e.preventDefault()
    if (text.trim() && await onSend(text.trim())) setText('')
  }
  return (
    <Box title="Messages">
      {v.messages.length === 0 && <p className="m-0 text-[13.5px] text-mist-600">No messages yet.</p>}
      <ul className="m-0 list-none space-y-3 p-0">
        {v.messages.map((m, i) => (
          <li key={i} className={`rounded-[5px] border px-3.5 py-2.5 ${m.yours ? 'border-brand-100 bg-brand-50' : 'border-mist-200 bg-white'}`}>
            <p className="m-0 text-[12.5px] text-mist-600">{m.author}, {fmtDateTime(m.at)}</p>
            <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[13.5px] text-navy">{m.body}</p>
          </li>
        ))}
      </ul>
      {v.open && (
        <form onSubmit={send} className="mt-4">
          <Field field={{ name: 'text', label: 'Write a message', type: 'textarea' }} value={text} onChange={setText} />
          <div className="mt-2 flex justify-end"><Button type="submit" variant="secondary" disabled={Boolean(busy) || !text.trim()}>{busy === 'message' ? 'Sending…' : 'Send message'}</Button></div>
        </form>
      )}
    </Box>
  )
}
