import { useEffect, useState } from 'react'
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

/** Our practice in the Utessa network: join, the check, and the profile other practices see. */
export function MyPractice({ open, onClose, toast }) {
  return (
    <Modal open={open} onClose={onClose} title="Utessa network" subtitle="Send and receive referrals directly with other practices on Utessa. Receiving and replying are always free.">
      {open && <MyPracticeForm onClose={onClose} toast={toast} />}
    </Modal>
  )
}

function MyPracticeForm({ onClose, toast }) {
  const { team } = useCrmRefs()
  const { data, loading, error, setData } = useAsync(() => crm.networkMe(), [])
  const [v, setV] = useState(null)
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState('')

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
  const showProfile = !needsCheck || registry

  const find = () => act('find', async () => {
    if (!/^\d{10}$/.test(npi)) throw new Error('An NPI has 10 digits.')
    const r = await crm.networkLookup(npi)
    setFound(r)
    setV((p) => ({
      ...p, npi, displayName: p.displayName || r.name, specialty: p.specialty || r.specialty, phone: p.phone || r.phone, fax: p.fax || r.fax,
      street: p.street || r.street, city: p.city || r.city, state: p.state || r.state, zip: p.zip || r.zip,
    }))
  })
  const save = () => act('save', async () => {
    const fields = ['npi', 'acceptTerms', ...PROFILE.map((f) => f.name)]
    const body = nullify(Object.fromEntries(fields.map((f) => [f, v[f]])))
    const saved = await crm.saveNetworkMe({ ...body, npi, acceptTerms: Boolean(v.acceptTerms), acceptingNew: Boolean(v.acceptingNew), listed: Boolean(v.listed) })
    setData(saved)
    setFound(null)
    toast(needsCheck ? 'Sent to Utessa for the check' : 'Profile saved')
    if (!needsCheck) onClose()
  })
  const [tone, label] = STATUS[data.status] || []

  return (
    <div className="space-y-4">
      <Alert>{problem}</Alert>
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
        <form onSubmit={(e) => { e.preventDefault(); if (showProfile) save(); else find() }} className="space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1"><Field field={{ name: 'npi', label: 'NPI of the practice *', placeholder: '10 digits' }} value={v.npi} onChange={set('npi')} /></div>
            {needsCheck && <Button variant={registry ? 'secondary' : 'primary'} disabled={Boolean(busy)} onClick={find} type="button">{busy === 'find' ? 'Searching…' : 'Find in the NPI registry'}</Button>}
          </div>
          {needsCheck && registry && (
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
          {needsCheck && !data.twoStepOn && (
            <Alert tone="warn">First turn on two-step sign-in for yourself in <AppLink to="/app/profile?section=security" className="font-semibold text-brand-700">My profile, Sign-in and security</AppLink>.</Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
            {showProfile && <Button type="submit" disabled={Boolean(busy) || (needsCheck && (!v.acceptTerms || !data.twoStepOn))}>{busy === 'save' ? 'Saving…' : needsCheck ? 'Send for the check' : 'Save'}</Button>}
          </div>
        </form>
      )}
    </div>
  )
}

/** Referrals sent to the owner's email by secure link: they are not in the list until both practices are checked. */
export function WaitingReferrals({ onJoin }) {
  const { data, error } = useAsync(() => crm.networkWaiting(), [])
  if (error) return <Alert>{error}</Alert>
  if (!data?.length) return null
  return (
    <section className="mb-4 rounded-[5px] border border-brand-100 bg-brand-50 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-[280px]">
          <h2 className="m-0 text-[15px] font-semibold text-ink-950">{data.length === 1 ? '1 referral was sent to you by secure link' : `${data.length} referrals were sent to you by secure link`}</h2>
          <p className="m-0 mt-0.5 text-[13.5px] text-mist-800">Open it here with a code we email you. It moves into this list once your practice and the sender are both checked in the Utessa network.</p>
        </div>
        <Button variant="secondary" onClick={onJoin}>Utessa network</Button>
      </div>
      <ul className="m-0 mt-3 list-none border-t border-brand-100 p-0">
        {data.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 py-2.5 text-[13.5px] text-navy last:border-0 last:pb-0">
            <span><b className="font-semibold">{w.practiceName}</b>, sent {fmtDateTime(w.sentAt)}{w.openedAt ? ', opened before' : ', not opened yet'}</span>
            <a href={`/referral#${w.token}`} target="_blank" rel="noreferrer" className="font-semibold text-brand-700">Open referral</a>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Verified practices on Utessa, in alphabetical order. */
export function FindPractice({ open, onClose, toast, onAdded, onRefer }) {
  return (
    <SidePanel open={open} onClose={onClose} width="w-[680px]" title="Find a practice" subtitle="Practices on Utessa that were checked, in alphabetical order.">
      <PracticeList toast={toast} onAdded={onAdded} onRefer={onRefer} />
    </SidePanel>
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
        ['NPI', n.officeNpi],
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
