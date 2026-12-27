import { useEffect, useState } from 'react'
import { Alert, Button, Field, Loading, Modal, Pill, fmtDate, useAsync } from '../crm/ui'
import { ops } from './opsApi'
import { LinkButton, today } from './opsShared'

/* One payer application from start to follow-up. Utessa prepares, a person checks and sends. Nothing leaves from here. */

const REASONS = [
  { value: 'NEW', label: 'New to Medicare' },
  { value: 'JOIN_GROUP', label: 'Already in Medicare, joins this group' },
  { value: 'REVALIDATE', label: 'Revalidation' },
  { value: 'REACTIVATE', label: 'Reactivation' },
  { value: 'OTHER_MAC', label: 'Enrolling with another Medicare contractor' },
  { value: 'ORDER_CERTIFY', label: 'Now only orders and certifies, wants to bill' },
]
const PRACTICES = [
  { value: 'GROUP_ONLY', label: 'Only through the group' },
  { value: 'BOTH', label: 'Through the group and an own practice' },
  { value: 'OWN_ONLY', label: 'Only through an own practice' },
]
const MAIL = [
  { value: 'OFFICE', label: 'The main practice location' },
  { value: 'GROUP', label: 'The group’s address' },
  { value: 'HOME', label: 'The provider’s home' },
]
const PAPER_TONE = { OK: 'green', EXPIRED: 'red', MISSING: 'amber' }
const PAPER_LABEL = { OK: 'On file', EXPIRED: 'Expired', MISSING: 'Missing' }

const Part = ({ title, children }) => (
  <section className="border-t border-mist-200 pt-4 first:border-0 first:pt-0">
    <h3 className="m-0 mb-2 text-[12px] font-semibold text-brand-700">{title}</h3>
    {children}
  </section>
)

async function copyText(text, showToast, done = 'Copied') {
  try {
    await navigator.clipboard.writeText(text)
    showToast(done)
  } catch {
    showToast('Could not copy. Select the text and copy it yourself.', 'error')
  }
}

function FormPart({ enrollment, form, showToast, onMade }) {
  const [c, setC] = useState(null)
  const [p, setP] = useState(null)
  const [info, setInfo] = useState(form)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // The first call suggests the choices; each change asks again what is missing
  const asked = c ? JSON.stringify(c) : ''
  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => {
      ops.previewForm(enrollment.id, form.code, c ? clean(c) : null).then((r) => {
        if (!alive) return
        setP(r)
        setError('')
        if (!c) setC(r.choices)
      }).catch((e) => { if (alive) setError(e.message) })
    }, c ? 350 : 0)
    return () => { alive = false; clearTimeout(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollment.id, asked])

  const set = (k) => (v) => setC((x) => ({ ...x, [k]: v }))
  const field = (name, label, more) => <Field field={{ name, label, ...more }} value={c[name]} values={c} onChange={set(name)} />

  async function make() {
    setBusy(true)
    setError('')
    try {
      const file = await ops.fillForm(enrollment.id, form.code, clean(c))
      showToast('The form is ready. Check it before the provider signs')
      onMade(file)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!c || !p) return error ? <Alert>{error}</Alert> : <Loading />
  const texas = form.code === 'LHL234'
  const other = String(c.specialty || '').startsWith('Other ')
  return (
    <div className="space-y-3">
      {info.checkDue ? (
        <div className="rounded-[5px] border border-sun-200 bg-sun-50 px-3 py-2.5 text-[13px] text-ink-950">
          <b className="font-semibold">Is this still the newest edition?</b> Utessa fills edition {info.edition}. Payers send old editions back. {!texas && info.note}
          <span className="mt-1.5 flex flex-wrap items-center gap-2">
            <a href={info.source} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">Open the payer’s form</a>
            <LinkButton onClick={() => ops.formChecked(form.code).then(setInfo).catch((e) => setError(e.message))}>I looked, it is still {info.edition}</LinkButton>
          </span>
        </div>
      ) : <p className="m-0 text-[12.5px] text-mist-600">Edition {info.edition}, checked by {info.checkedBy} on {fmtDate(info.checkedAt)}.</p>}
      {texas && <p className="m-0 text-[13px] text-mist-700">{info.note}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {texas ? (
          <>
            {field('practice', 'Type of service at the location *', { type: 'select', options: p.specialties })}
            {field('mailTo', 'The payer writes to the provider at', { type: 'select', options: MAIL })}
            {field('startsOn', 'Starts at the location on', { type: 'date', hint: 'Leave empty if the provider already works there.' })}
          </>
        ) : (<>
        {field('reason', 'Reason *', { type: 'select', options: REASONS })}
        {field('practice', 'How the provider will bill *', { type: 'select', options: PRACTICES })}
        {c.reason !== 'JOIN_GROUP' && field('specialty', 'Medicare specialty *', { type: 'select', options: p.specialties, hint: 'Check it: Medicare uses its own list.' })}
        {c.reason !== 'JOIN_GROUP' && other && field('specialtyText', 'Name of the specialty *')}
        {c.reason !== 'JOIN_GROUP' && field('mailTo', 'Medicare writes to the provider at', { type: 'select', options: MAIL })}
        {c.practice !== 'OWN_ONLY' && !['REVALIDATE', 'REACTIVATE'].includes(c.reason) && field('startsOn', 'Starts to bill under the group on', { type: 'date' })}
        {c.practice !== 'OWN_ONLY' && field('official', 'Who signs for the group', { placeholder: 'First and last name', hint: 'The authorized or delegated official.' })}
        </>)}
      </div>
      {p.missing.length > 0 ? (
        <div className="text-[13px]">
          <b className="font-semibold text-sun-700">{p.missing.length} answer{p.missing.length === 1 ? '' : 's'} missing</b>
          <ul className="m-0 mt-1 grid gap-x-6 pl-5 text-ink-950 sm:grid-cols-2">{p.missing.map((m) => <li key={m}>{m}</li>)}</ul>
          <p className="m-0 mt-1 text-mist-600">Add them in the provider’s application file, or type them in the PDF.</p>
        </div>
      ) : <p className="m-0 text-[13px] font-semibold text-brand-700">Every answer that Utessa can fill is there.</p>}
      <details className="text-[13px]">
        <summary className="cursor-pointer font-semibold text-navy">What Utessa leaves empty ({p.byHand.length})</summary>
        <ul className="m-0 mt-1 pl-5 text-mist-700">{p.byHand.map((m) => <li key={m}>{m}</li>)}</ul>
      </details>
      <Alert>{error}</Alert>
      <Button onClick={make} disabled={busy}>{busy ? 'Preparing…' : p.missing.length ? 'Make the PDF anyway' : 'Make the PDF'}</Button>
    </div>
  )
}

const clean = (c) => ({ ...c, startsOn: c.startsOn || null, official: c.official || null, specialtyText: c.specialtyText || null })

export default function PrepareApplication({ enrollment, payer, name, onClose, onChanged, showToast }) {
  const { data, error, reload } = useAsync(async () => {
    const [forms, papers] = await Promise.all([ops.enrollmentForms(enrollment.id), ops.enrollmentPapers(enrollment.id)])
    return { form: forms[0], papers }
  }, [enrollment.id])
  const [on, setOn] = useState(today())
  const [letter, setLetter] = useState(null)
  const [next, setNext] = useState('')
  const [status, setStatus] = useState(enrollment.status)
  const [submittedOn, setSubmittedOn] = useState(enrollment.submittedOn)
  const [busy, setBusy] = useState(false)

  async function run(work, text) {
    setBusy(true)
    try {
      await work()
      if (text) showToast(text)
      onChanged()
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const waiting = ['Application submitted', 'In process', 'Additional info requested'].includes(status)
  const canSend = ['Not started', 'Additional info requested', 'Denied', 'Terminated'].includes(status)
  return (
    <Modal open size="lg" title={`Prepare application: ${name}`} subtitle={payer?.name} onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <Alert>{error}</Alert>
      {!data ? (!error && <Loading />) : (
        <div className="space-y-5">
          {data.form
            ? <Part title={`1. ${data.form.name}`}><FormPart enrollment={enrollment} form={data.form} showToast={showToast} onMade={(f) => { reload(); onChanged(); window.open(ops.fileUrl(f.id, true), '_blank', 'noopener') }} /></Part>
            : <Part title="1. Form"><p className="m-0 text-[13px] text-mist-700">Utessa has no form for this payer and state. It fills the Medicare form, and the Texas form for health plans in Texas. For a payer’s website, use the copy sheet in the provider’s application file.</p></Part>}
          <Part title="2. Papers">
            <ul className="m-0 mb-3 list-none divide-y divide-mist-200 p-0 text-[13px]">
              {data.papers.map((x) => (
                <li key={x.type} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">{x.fileId ? <a href={ops.fileUrl(x.fileId, true)} className="font-semibold text-brand-700 hover:underline">{x.type}</a> : x.type}{x.fileName && <span className="block truncate text-[12px] text-mist-600">{x.fileName}</span>}</span>
                  <Pill tone={PAPER_TONE[x.state]}>{PAPER_LABEL[x.state]}</Pill>
                </li>
              ))}
            </ul>
            {data.papers.some((x) => x.fileId) && <a href={ops.packetUrl(enrollment.id)} className="inline-flex rounded-[5px] border border-mist-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-navy hover:bg-mist-50">Download all in one ZIP</a>}
            <p className="m-0 mt-2 text-[12.5px] text-mist-600">Upload missing papers on the provider’s page, under Documents. The signed form has the Social Security number on it: do not upload it to Utessa.</p>
          </Part>
          <Part title="3. Sent">
            {canSend ? (
              <div className="flex flex-wrap items-end gap-3">
                <Field field={{ label: 'Sent on', type: 'date', max: today() }} value={on} onChange={setOn} />
                <Button variant="secondary" disabled={busy || !on} onClick={() => run(async () => { await ops.markSent(enrollment.id, on); setStatus('Application submitted'); setSubmittedOn(on) }, 'Saved as sent')}>It was sent</Button>
              </div>
            ) : <p className="m-0 text-[13px]">Status: <b className="font-semibold">{status}</b>{submittedOn && `, sent on ${fmtDate(submittedOn)}`}</p>}
          </Part>
          {waiting && submittedOn && (
            <Part title="4. Follow up">
              {!letter ? <Button variant="secondary" disabled={busy} onClick={() => run(async () => setLetter(await ops.followUpText(enrollment.id)))}>Write a message to the payer</Button> : (
                <div className="space-y-3">
                  <Field field={{ label: 'Subject' }} value={letter.subject} onChange={(v) => setLetter({ ...letter, subject: v })} />
                  <Field field={{ label: 'Message', type: 'textarea', rows: 11 }} value={letter.text} onChange={(v) => setLetter({ ...letter, text: v })} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => copyText(letter.subject, showToast, 'Subject copied')}>Copy subject</Button>
                    <Button size="sm" variant="secondary" onClick={() => copyText(letter.text, showToast, 'Message copied')}>Copy message</Button>
                  </div>
                  <p className="m-0 text-[12.5px] text-mist-600">Utessa does not send it. Paste it in your email, fax or the payer’s website.</p>
                  <div className="flex flex-wrap items-end gap-3">
                    <Field field={{ label: 'Follow up again on', type: 'date', min: today() }} value={next} onChange={setNext} />
                    <Button variant="secondary" disabled={busy} onClick={() => run(async () => { await ops.followedUp(enrollment.id, next || null); setLetter(null) }, 'Follow-up saved')}>I sent it</Button>
                  </div>
                </div>
              )}
            </Part>
          )}
        </div>
      )}
    </Modal>
  )
}

/** All answers in order, each with a copy button, for payer websites. */
export function CopySheet({ staffId, name, onClose, showToast }) {
  const { data, error } = useAsync(() => ops.copySheet(staffId), [staffId])
  return (
    <Modal open size="lg" title={`Copy sheet: ${name}`} subtitle="For payer websites. Click Copy next to an answer. Private disclosure answers and the Social Security number are not here." onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <Alert>{error}</Alert>
      {!data ? (!error && <Loading />) : (
        <div className="space-y-5">
          {data.map((part, i) => (
            <Part key={i} title={part.title}>
              <ul className="m-0 list-none divide-y divide-mist-200 p-0 text-[13px]">
                {part.answers.map((a) => (
                  <li key={a.label} className="flex items-center gap-3 py-1.5">
                    <span className="w-44 shrink-0 text-mist-600">{a.label}</span>
                    <span className="min-w-0 flex-1 break-words text-ink-950">{a.value}</span>
                    <LinkButton aria-label={`Copy ${a.label}`} onClick={() => copyText(a.value, showToast, `${a.label} copied`)}>Copy</LinkButton>
                  </li>
                ))}
              </ul>
            </Part>
          ))}
        </div>
      )}
    </Modal>
  )
}
