import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import Icon from '../../shared/ui/Icon'
import { BackupCodes, TwoStepScan } from '../team/TwoStepParts'
import { myAccount } from '../team/teamApi'
import { JOIN_TO_SEND } from './referralShared'
import { inAppPath } from '../outside/outsideApi'
import { crm } from './crmApi'
import {
  Alert, AppLink, Button, Card, DetailGrid, Field, Loading, Modal, Pill, SearchInput, SidePanel, fmtDate, fmtDateTime, formatPhone, nullify,
  useAsync, useCrmRefs, useDebounced,
} from './ui'

/* Referrals between practices that both use Utessa: our own place in the network, and finding others. */

const STATUS = { PENDING: ['amber', 'Waiting for the check'], VERIFIED: ['green', 'Verified'], REJECTED: ['red', 'Not approved'] }

/** What a practice agrees to before it can exchange referrals. The version is kept by the server. */
const TERMS = [
  'We use referred patients’ information only for their care, and for payment and daily work around it.',
  'We send only what the other office needs.',
  'Each practice keeps its own copy in its own records and protects it.',
  'If something goes to the wrong office, we tell that office and Utessa right away.',
  'Our business associate agreement (BAA) with Utessa covers referrals sent and received here.',
]

const PROFILE = [
  { name: 'displayName', label: 'Practice name *', span: 2 },
  { name: 'specialty', label: 'Specialty' },
  { name: 'phone', label: 'Phone for referrals', type: 'tel' },
  { name: 'fax', label: 'Fax', type: 'tel' },
  { name: 'street', label: 'Street' },
  { name: 'city', label: 'City' },
  { name: 'state', label: 'State', placeholder: 'TX' },
  { name: 'zip', label: 'ZIP' },
  { name: 'services', label: 'Services', type: 'textarea', rows: 2, placeholder: 'What you see patients for' },
  { name: 'insurances', label: 'Insurance you take', type: 'textarea', rows: 2 },
  { name: 'notifyEmail', label: 'Email for notices *', type: 'email', span: 2, hint: 'It gets a short notice about new referrals, without patient details.' },
  { name: 'ownerUserId', label: 'Who handles new referrals?', type: 'member', emptyLabel: 'The practice owner', span: 2 },
  { name: 'acceptingNew', label: 'We accept new referrals', type: 'checkbox', span: 2 },
  { name: 'listed', label: 'Show us in the directory', type: 'checkbox', span: 2, hint: 'Practices on Utessa can find you. Offices that already have your NPI can send to you either way.' },
]

const JOIN_STEPS = [['find', 'Your practice'], ['details', 'Check details'], ['signin', 'Protect sign-in']]

/** Where a practice is while it joins, like the steps of the New patient window. */
function JoinSteps({ step, signIn }) {
  const steps = signIn ? JOIN_STEPS : JOIN_STEPS.slice(0, 2)
  const at = steps.findIndex(([key]) => key === step)
  return (
    <ol className="m-0 mb-5 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
      {steps.map(([key, label], i) => (
        <li key={key} aria-current={i === at ? 'step' : undefined} className={`flex items-center gap-2 text-[13px] font-bold ${i === at ? 'text-navy' : i < at ? 'text-brand-700' : 'text-mist-500'}`}>
          <span className={`flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 text-[12px] ${i === at ? 'border-brand-600 bg-brand-600 text-white' : i < at ? 'border-brand-600 text-brand-700' : 'border-mist-300'}`}>
            {i < at ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} /> : i + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
  )
}

/** Our practice in the Utessa network: join, the check, and the profile other practices see. */
export function MyPractice({ open, verified, onClose, toast }) {
  // Backup codes are shown only once, so the window stays open until the person says they saved them
  const keepOpen = useRef(null)
  const close = useCallback(() => { if (keepOpen.current) keepOpen.current(); else onClose() }, [onClose])
  return (
    <Modal
      open={open}
      onClose={close}
      title={verified ? 'My practice' : 'Utessa network'}
      subtitle={verified ? 'What other practices in the Utessa network see about you.' : 'Send and receive referrals directly with other practices on Utessa. Receiving and replying are always free.'}
    >
      {open && <MyPracticeForm onClose={onClose} keepOpen={keepOpen} toast={toast} />}
    </Modal>
  )
}

function MyPracticeForm({ onClose, keepOpen, toast }) {
  const { user } = useAuth()
  const { team } = useCrmRefs()
  const { data, loading, error, setData } = useAsync(() => crm.networkMe(), [])
  const [v, setV] = useState(null)
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')
  const [step, setStep] = useState('find') // find, details, signin; a practice that joined before starts on its profile
  const [setup, setSetup] = useState(null) // two-step sign-in: { secret, otpauthUrl }
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState(null) // backup codes, until the person says they saved them
  const [turnedOn, setTurnedOn] = useState(false) // two-step sign-in was turned on in this window

  useEffect(() => {
    keepOpen.current = codes ? () => setProblem('Save your backup codes first, then continue below.') : null
    return () => { keepOpen.current = null }
  }, [codes, keepOpen])

  useEffect(() => {
    if (data) setV({ ...data, ownerUserId: data.ownerUserId || '', acceptTerms: false })
  }, [data])

  async function act(key, fn) {
    if (busy) return
    setBusy(key)
    setProblem('')
    try {
      await fn()
    } catch (err) {
      setProblem(err.message)
    } finally {
      setBusy('')
    }
  }
  if (!v) return <>{error ? <Alert>{error}</Alert> : loading && <Loading />}</>

  const set = (name) => (x) => setV((p) => ({ ...p, [name]: x }))
  const npi = String(v.npi || '').trim()
  // A first join, a new NPI or a refused check goes to Utessa staff again
  const needsCheck = data.status === 'NONE' || data.status === 'REJECTED' || npi !== data.npi
  const registry = found?.npi === npi ? found : null
  const joining = data.status === 'NONE'
  const showProfile = joining ? step === 'details' && registry : !needsCheck || registry
  const protectedSignIn = data.twoStepOn || turnedOn

  const find = () => act('find', async () => {
    if (!/^\d{10}$/.test(npi)) throw new Error('An NPI has 10 digits.')
    const r = await crm.networkLookup(npi)
    // Fills what is empty, or what an earlier NPI filled; typed text stays
    const fill = (p, name, key = name) => (!p[name] || p[name] === found?.[key] ? r[key] || '' : p[name])
    setV((p) => ({
      ...p, npi, displayName: fill(p, 'displayName', 'name'),
      ...Object.fromEntries(['specialty', 'phone', 'fax', 'street', 'city', 'state', 'zip'].map((name) => [name, fill(p, name)])),
    }))
    setFound(r)
    if (joining) setStep('details')
  })
  const save = () => act('save', async () => {
    const fields = ['npi', 'acceptTerms', ...PROFILE.map((f) => f.name)]
    const body = nullify(Object.fromEntries(fields.map((f) => [f, v[f]])))
    const saved = await crm.saveNetworkMe({ ...body, npi, acceptTerms: Boolean(v.acceptTerms), acceptingNew: Boolean(v.acceptingNew), listed: Boolean(v.listed) })
    setData(saved)
    setFound(null)
    setStep('find')
    setSetup(null)
    setCodes(null)
    toast(needsCheck ? 'Sent to Utessa for the check' : 'Profile saved')
    if (!needsCheck) onClose()
  })
  // Two-step sign-in is set up here too, so nobody has to leave a half-filled form
  const toSignIn = () => act('setup', async () => {
    if (!String(v.displayName || '').trim()) throw new Error('Enter the practice name.')
    if (!/^\S+@\S+\.\S+$/.test(String(v.notifyEmail || '').trim())) throw new Error('Enter an email for notices.')
    setCode('')
    setSetup(await myAccount.twoStepSetup())
    setStep('signin')
  })
  const turnOn = () => act('code', async () => {
    if (code.length !== 6) throw new Error('Enter the 6-digit code from your app.')
    setCodes((await myAccount.twoStepEnable(code)).codes)
    setTurnedOn(true)
  })
  const [tone, label] = STATUS[data.status] || []

  if (step === 'signin' && codes) {
    return (
      <div className="space-y-4">
        {joining && <JoinSteps step={step} signIn={!data.twoStepOn} />}
        <div>
          <h3 className="m-0 text-[15px] font-semibold text-ink-950">Two-step sign-in is on. Save your backup codes</h3>
          <p className="m-0 mt-0.5 text-[13.5px] text-mist-700">Use one if your phone isn't with you. Each code works once. You won't see them again.</p>
        </div>
        <BackupCodes codes={codes} email={user?.email} onCopied={() => toast('Copied')} />
        <Alert>{problem}</Alert>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={Boolean(busy)} onClick={() => { setProblem(''); setCodes(null); setStep('details') }}>I saved them. Back to details</Button>
          <Button disabled={Boolean(busy)} onClick={save}>{busy === 'save' ? 'Sending…' : 'I saved them. Send for the check'}</Button>
        </div>
      </div>
    )
  }
  if (step === 'signin' && setup) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); turnOn() }} noValidate className="space-y-4">
        {joining && <JoinSteps step={step} signIn={!data.twoStepOn} />}
        <div>
          <h3 className="m-0 text-[15px] font-semibold text-ink-950">Protect your sign-in with your phone</h3>
          <p className="m-0 mt-0.5 text-[13.5px] text-mist-700">
            Referrals contain patient information. So after your password, Utessa will also ask for a code from your phone. You need a free authenticator app, such as Google Authenticator or Microsoft Authenticator. Install it from your phone's app store if you don't have one.
          </p>
        </div>
        <TwoStepScan setup={setup} code={code} onCode={(x) => { setCode(x); setProblem('') }} />
        <Alert>{problem}</Alert>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={Boolean(busy)} onClick={() => { setProblem(''); setStep('details') }}>Back</Button>
          <Button type="submit" disabled={Boolean(busy)}>{busy === 'code' ? 'Checking…' : 'Turn on'}</Button>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-4">
      {!joining && <Alert>{problem}</Alert>}
      {data.status === 'PENDING' && (
        <section className="rounded-[5px] border border-brand-100 bg-brand-50 px-5 py-4">
          <h3 className="m-0 text-[15px] font-semibold text-ink-950">Utessa will call {formatPhone(data.registryPhone)}</h3>
          <p className="m-0 mt-0.5 text-[13.5px] text-mist-800">
            This is the phone number of {data.legalName} in the public NPI registry. {data.code ? 'Give the caller this code:' : 'An owner or admin has the code for the caller.'}
          </p>
          {data.code && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="font-mono text-[24px] font-semibold tracking-[0.2em] text-ink-950">{data.code}</span>
              <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => act('code', async () => { setData(await crm.networkNewCode()); toast('New code made') })}>Make a new code</Button>
            </div>
          )}
          {data.code && <p className="m-0 mt-2 text-[12.5px] text-mist-700">Share it only on this call. Utessa never asks for a password.</p>}
        </section>
      )}
      {data.status === 'REJECTED' && <Alert tone="warn">Utessa could not approve the practice: {data.rejectReason} You can correct it and send it again.</Alert>}

      {data.status !== 'NONE' && (
        <div className="border-b border-mist-200 pb-4"><DetailGrid items={[
          ['Status', <Pill key="s" tone={tone}>{label}</Pill>],
          ['Registered name', data.legalName],
          ['NPI', data.npi],
          ['Sharing terms', `Accepted by ${data.termsAcceptedByName}, ${fmtDateTime(data.termsAcceptedAt)}`],
          data.sendsLeft != null && ['New referrals this month', `${data.sendsLeft} of ${data.sendsPerMonth} left to send. Receiving has no limit.`],
        ].filter(Boolean)} /></div>
      )}

      {!data.canEdit ? (
        <p className="m-0 text-[13.5px] text-mist-700">{data.status === 'NONE' ? 'Your practice has not joined yet. An owner or admin can do it here.' : 'An owner or admin can change the profile.'}</p>
      ) : (
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (!showProfile) find(); else if (needsCheck && !protectedSignIn) toSignIn(); else save() }} className="space-y-4">
          {joining && <JoinSteps step={step} signIn={!data.twoStepOn} />}
          {joining && step === 'find' && (
            <div>
              <h3 className="m-0 text-[15px] font-semibold text-ink-950">Find your practice</h3>
              <p className="m-0 mt-0.5 text-[13.5px] text-mist-700">Enter your practice's NPI and we fill in the details from the public NPI registry. After you finish, Utessa calls your practice once to check that it is you.</p>
            </div>
          )}
          {(!joining || step === 'find') && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[200px] flex-1"><Field field={{ name: 'npi', label: 'NPI of the practice *', placeholder: '10 digits' }} value={v.npi} onChange={set('npi')} /></div>
              {needsCheck && !joining && <Button variant={registry ? 'secondary' : 'primary'} disabled={Boolean(busy)} onClick={find} type="button">{busy === 'find' ? 'Searching…' : 'Find in the NPI registry'}</Button>}
            </div>
          )}
          {needsCheck && registry && (!joining || showProfile) && (
            <div className="rounded-[5px] border border-mist-200 bg-mist-25 px-4 py-3 text-[13.5px] text-navy">
              <p className="m-0 font-semibold">{registry.name}</p>
              <p className="m-0">{registry.address}</p>
              <p className="m-0 mt-1">To check that this is you, Utessa calls <b className="font-semibold">{formatPhone(registry.phone)}</b>. Is this number old? Correct it at nppes.cms.hhs.gov first.</p>
            </div>
          )}
          {showProfile && (
            <>
              <div>
                <h3 className="m-0 mb-2 text-[12px] font-semibold text-brand-700">What other practices see</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {PROFILE.map((f) => <Field key={f.name} field={f} value={v[f.name]} onChange={set(f.name)} team={team} />)}
                </div>
              </div>
              {needsCheck && (
                <div className="space-y-2">
                  <h3 className="m-0 text-[12px] font-semibold text-brand-700">Sharing terms</h3>
                  <ul className="m-0 list-disc space-y-1 pl-5 text-[13px] text-navy">{TERMS.map((t) => <li key={t}>{t}</li>)}</ul>
                  <Field field={{ name: 'acceptTerms', label: 'I accept these terms for my practice', type: 'checkbox' }} value={v.acceptTerms} onChange={set('acceptTerms')} />
                  <p className="m-0 text-[13px] text-mist-700">Everyone in your practice will need two-step sign-in, because patient information is shared.</p>
                </div>
              )}
            </>
          )}
          {joining && <Alert>{problem}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            {joining && showProfile
              ? <Button variant="secondary" disabled={Boolean(busy)} onClick={() => { setProblem(''); setStep('find') }}>Back</Button>
              : <Button variant="secondary" onClick={onClose}>Close</Button>}
            {joining && !showProfile && <Button type="submit" disabled={Boolean(busy)}>{busy === 'find' ? 'Searching…' : 'Find my practice'}</Button>}
            {showProfile && (
              <Button type="submit" disabled={Boolean(busy) || (needsCheck && !v.acceptTerms)}>
                {busy === 'save' ? 'Saving…' : busy === 'setup' ? 'Opening…' : !needsCheck ? 'Save' : protectedSignIn ? 'Send for the check' : 'Next: protect your sign-in'}
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}

/** Referrals sent to the owner's email by secure link: they are not in the list until our practice is checked. */
export function WaitingReferrals({ panel, onJoin }) {
  // Asked again when the network window closes: joining changes what this says
  const { data: all, error } = useAsync(() => Promise.all([crm.networkWaiting(), crm.networkMe()]), [panel])
  if (error) return <Alert>{error}</Alert>
  const [data, me] = all || []
  if (!data?.length) return null
  const joined = me.status === 'VERIFIED'
  const one = data.length === 1
  const it = one ? 'it' : 'them'
  const explain = joined
    ? `Open ${it} here.`
    : me.status === 'PENDING'
      ? `Open ${it} here. After Utessa checks your practice by phone, referrals come straight into this list.`
      : `Open ${it} here. Join the Utessa network to get referrals straight into this list.`
  return (
    <section className="mb-4 rounded-[5px] border border-brand-100 bg-brand-50 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-[280px]">
          <h2 className="m-0 text-[15px] font-semibold text-ink-950">{data.length === 1 ? '1 referral was sent to you by secure link' : `${data.length} referrals were sent to you by secure link`}</h2>
          <p className="m-0 mt-0.5 text-[13.5px] text-mist-800">{explain}</p>
        </div>
        {!joined && <Button variant="secondary" onClick={onJoin}>{me.status === 'PENDING' ? 'See the check' : 'Join the Utessa network'}</Button>}
      </div>
      <ul className="m-0 mt-3 list-none border-t border-brand-100 p-0">
        {data.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 py-2.5 text-[13.5px] text-navy last:border-0 last:pb-0">
            <span><b className="font-semibold">{w.practiceName}</b>, sent {fmtDateTime(w.sentAt)}{w.openedAt ? ', opened before' : ', not opened yet'}</span>
            <AppLink to={inAppPath(w.id)} className="font-semibold text-brand-700">Open referral</AppLink>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** For a sender that did not join: joining lets it send straight to other practices. status: our own place in the network. */
export function JoinToSend({ status, onJoin }) {
  if (!status || status === 'VERIFIED') return null
  const pending = status === 'PENDING'
  return (
    <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-brand-100 bg-brand-50 px-5 py-4">
      <div className="min-w-0 flex-1 basis-[280px]">
        <h2 className="m-0 text-[15px] font-semibold text-ink-950">{pending ? 'Utessa still has to check your practice by phone' : 'Send referrals directly'}</h2>
        <p className="m-0 mt-0.5 text-[13.5px] text-mist-800">{pending ? 'After that you can choose a practice in the Utessa network and send the referral straight to it.' : JOIN_TO_SEND}</p>
      </div>
      <Button variant="secondary" onClick={onJoin}>{pending ? 'See the check' : 'Join the Utessa network'}</Button>
    </section>
  )
}

/**
 * The network itself: verified practices, in alphabetical order. me: our own place in it. editing: our own details are
 * open on top, so Escape closes those first.
 */
export function FindPractice({ open, me, editing, onClose, onMine, toast, onAdded, onRefer }) {
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      escapeEnabled={!editing}
      width="w-[680px]"
      title={me?.status === 'VERIFIED' ? 'Utessa network' : 'Find a practice'}
      subtitle="Practices on Utessa that were checked, in alphabetical order."
    >
      {me && <MyPlace me={me} onMine={onMine} />}
      <PracticeList toast={toast} onAdded={onAdded} onRefer={onRefer} />
    </SidePanel>
  )
}

/** One line about our own practice, with the way to its details. */
function MyPlace({ me, onMine }) {
  const [text, action] = {
    VERIFIED: ['Your practice is verified', me.canEdit ? 'Edit my practice' : 'My practice'],
    PENDING: ['Your practice is waiting for the check', 'See the check'],
    REJECTED: ['Your practice was not approved', 'See why'],
  }[me.status] || ['Join to send referrals straight into their Utessa account', 'Join the Utessa network']
  const left = me.status === 'VERIFIED' && me.sendsLeft != null ? ` · ${me.sendsLeft} of ${me.sendsPerMonth} new referrals left this month` : ''
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-[5px] border border-brand-100 bg-brand-50 px-4 py-2">
      <p className="m-0 text-[13.5px] text-navy"><b className="font-semibold text-ink-950">{text}</b>{left}</p>
      <Button size="sm" variant="ghost" onClick={onMine}>{action}</Button>
    </div>
  )
}

function PracticeList({ toast, onAdded, onRefer }) {
  const [q, setQ] = useState('')
  const [state, setState] = useState('')
  const [busy, setBusy] = useState(null)
  const text = useDebounced(q)
  const place = useDebounced(state)
  const { data, loading, error, reload } = useAsync(() => crm.networkPractices({ q: text.trim() || undefined, state: place.trim() || undefined }), [text, place])

  async function add(p, refer) {
    if (busy) return
    setBusy(p.id)
    try {
      const { id } = await crm.addNetworkPartner(p.id)
      await onAdded()
      if (refer) onRefer(id)
      else {
        toast('Added to your partners')
        reload()
      }
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Name, specialty, service, insurance, city" className="min-w-[260px] flex-1" />
        <input
          aria-label="State"
          value={state}
          onChange={(e) => setState(e.target.value.slice(0, 2))}
          placeholder="State"
          className="h-8 w-[76px] rounded-[5px] border border-mist-300 bg-white px-2.5 text-[13px] uppercase text-navy outline-none placeholder:normal-case focus:border-brand-600"
        />
      </div>
      <Alert>{error}</Alert>
      {loading && !data && <Loading />}
      {data?.length === 0 && <p className="m-0 text-[13.5px] text-mist-600">{text || place ? 'No practice matches.' : 'No other practice has joined yet.'} You can still send referrals to any office by secure link or fax.</p>}
      <ul className="m-0 list-none p-0">
        {(data || []).map((p) => (
          <li key={p.id} className="border-b border-mist-100 py-3.5 first:pt-0 last:border-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-[260px] text-[13.5px] text-navy">
                <p className="m-0 text-[14.5px] font-semibold text-ink-950">{p.name}</p>
                <p className="m-0 text-[12.5px] text-mist-600">{p.legalName !== p.name ? `${p.legalName}, ` : ''}NPI {p.npi}</p>
                <p className="m-0 mt-1">{[p.specialty, [p.city, p.state].filter(Boolean).join(', '), p.phone && formatPhone(p.phone)].filter(Boolean).join(' · ')}</p>
                {p.services && <p className="m-0 mt-1 break-words text-mist-700">{p.services}</p>}
                {p.insurances && <p className="m-0 mt-1 break-words text-mist-700">Insurance: {p.insurances}</p>}
                {p.replyTime && <p className="m-0 mt-1 text-[12.5px] text-mist-600">{p.replyTime}</p>}
                {!p.acceptingNew && <Pill tone="amber" className="mt-1.5">Not accepting new referrals</Pill>}
              </div>
              <div className="flex gap-2">
                {p.partnerId ? <Pill tone="teal">In your partners</Pill> : <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => add(p, false)}>Add to partners</Button>}
                <Button size="sm" disabled={Boolean(busy)} onClick={() => add(p, true)}>New referral</Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The other practice of a shared referral, and whether it was opened. */
export function SharedCard({ d, out }) {
  const n = d.network
  return (
    <Card title="Shared in Utessa" actions={out && <Pill tone={n.openedAt ? 'teal' : 'blue'}>{n.openedAt ? 'Opened' : 'Not opened yet'}</Pill>}>
      <DetailGrid items={[
        [out ? 'Sent to' : 'Sent by', n.officeName],
        n.officeLegalName !== n.officeName && ['Registered name', n.officeLegalName],
        n.officeNpi && ['NPI', n.officeNpi],
        !out && !n.officeChecked && ['Phone check by Utessa', 'Not done, this practice has not joined the network'],
        [out ? 'Sent' : 'Received', fmtDateTime(n.sentAt)],
        out && ['First opened', n.openedAt ? `${fmtDateTime(n.openedAt)} by ${n.openedBy}` : 'Not yet'],
      ].filter(Boolean)} />
      <p className="m-0 mt-3 text-[12.5px] text-mist-600">{out
        ? 'They see the details, documents, changes and messages. Internal notes stay with you.'
        : 'They see the status, the visit date, messages and the report. Internal notes and steps stay with you.'}</p>
    </Card>
  )
}

/** A new patient came with the referral, but somebody very similar was here already. */
export function SamePatient({ d, toast, setData }) {
  const [busy, setBusy] = useState(false)
  const r = d.referral
  async function answer(patientId) {
    setBusy(true)
    try {
      setData(await crm.referralSamePatient(r.id, patientId))
      toast(patientId ? 'The referral is now on the older record' : 'Kept as a new patient')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="rounded-[5px] border border-sun-100 bg-sun-50 px-5 py-4">
      <h2 className="m-0 text-[15px] font-semibold text-ink-950">Do you know this patient already?</h2>
      <p className="m-0 mt-0.5 text-[13.5px] text-mist-800">An older record looks like the same person. This referral says {r.patientName}, {r.patientDateOfBirth ? `born ${fmtDate(r.patientDateOfBirth)}` : 'no birth date'}, {r.patientPhone ? formatPhone(r.patientPhone) : 'no phone'}. Compare before you choose.</p>
      <ul className="m-0 mt-2 list-none space-y-2 p-0">
        {d.network.duplicates.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-[13.5px] text-navy">
            <span><AppLink to={`/app/crm/patients/${p.id}`} className="font-semibold text-brand-700">{p.name}</AppLink>, {p.dateOfBirth ? `born ${fmtDate(p.dateOfBirth)}` : 'no birth date'}, {p.phone ? formatPhone(p.phone) : 'no phone'}</span>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => answer(p.id)}>Same person</Button>
          </li>
        ))}
      </ul>
      <Button size="sm" variant="ghost" className="mt-2" disabled={busy} onClick={() => answer(null)}>Different person, keep the new record</Button>
    </section>
  )
}
