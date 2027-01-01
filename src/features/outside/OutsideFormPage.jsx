import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Alert, Button, Field, Loading, formatPhone } from '../crm/ui'
import { outside } from './outsideApi'
import { FILES, MAX_MB, tooLarge } from './outsideFiles'
import { Box, CodeInput, Frame, Submit } from './outsideShared'
import { normalizePersonName, personNameError } from '../../shared/validation/personName'

const MAX_FILES = 5
const EMPTY = {
  patientFirstName: '', patientLastName: '', patientDateOfBirth: '', patientPhone: '', insurancePayer: '', memberId: '', authorizationNumber: '',
  serviceRequested: '', reason: '', diagnosisCodes: '', urgent: false, officeName: '', referringProviderName: '', referringProviderNpi: '',
  officePhone: '', officeFax: '', mayShare: false,
}
const REQUIRED = {
  patientFirstName: 'patient’s first name', patientLastName: 'patient’s last name', patientDateOfBirth: 'date of birth', patientPhone: 'patient’s phone',
  serviceRequested: 'service needed', reason: 'reason', officeName: 'your office name', referringProviderName: 'referring doctor', officePhone: 'your office phone',
}
const OFFICE = ['officeName', 'referringProviderName', 'referringProviderNpi', 'officePhone', 'officeFax']

/** The first thing wrong with the form, or empty. */
function problemOf(values, files) {
  const empty = Object.keys(REQUIRED).filter((k) => !values[k].trim())
  const npi = values.referringProviderNpi.replace(/\D/g, '')
  if (empty.length) return `Please complete: ${empty.map((k) => REQUIRED[k]).join(', ')}.`
  const firstMessage = personNameError(values.patientFirstName, { required: true, label: 'First name' })
  const lastMessage = personNameError(values.patientLastName, { required: true, label: 'Last name' })
  if (firstMessage) return firstMessage
  if (lastMessage) return lastMessage
  if (npi && npi.length !== 10) return 'An NPI has 10 digits.'
  if (files.length > MAX_FILES) return `You can add up to ${MAX_FILES} files.`
  if (tooLarge(files)) return tooLarge(files)
  if (files.reduce((n, f) => n + f.size, 0) > MAX_MB * 1024 * 1024) return `The files together are larger than ${MAX_MB} MB.`
  return values.mayShare ? '' : 'Please confirm that you may share this information.'
}

/** /refer/:slug: another office sends this practice a patient. The sender's email is confirmed first. */
export default function OutsideFormPage() {
  const { slug } = useParams()
  const [form, setForm] = useState(null)
  const [missing, setMissing] = useState('')
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [ticket, setTicket] = useState('')
  const [values, setValues] = useState(EMPTY)
  const [files, setFiles] = useState([])
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { outside.form(slug).then(setForm).catch((err) => setMissing(err.message)) }, [slug])

  async function act(fn) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (err) {
      if (err.status === 401 && step === 'form') {
        // The confirmation ran out while they typed: nothing they entered is lost
        setStep('email')
        setCode('')
        setError('Please confirm your email again. Everything you typed is still here.')
      } else {
        setError(err.message)
      }
    } finally {
      setBusy(false)
    }
  }
  function sendCode(e) {
    e?.preventDefault()
    if (!email.trim()) { setError('Enter your work email.'); return }
    act(async () => {
      await outside.formCode(slug, email.trim())
      setCode('')
      setStep('code')
    })
  }
  function check(e) {
    e.preventDefault()
    if (code.length !== 6) { setError('Enter the 6-digit code.'); return }
    act(async () => {
      setTicket((await outside.formCheck(slug, email.trim(), code)).ticket)
      setStep('form')
    })
  }
  function submit(e) {
    e.preventDefault()
    const problem = problemOf(values, files)
    if (problem) { setError(problem); return }
    act(async () => {
      setResult(await outside.sendForm(slug, ticket, {
        ...values,
        patientFirstName: normalizePersonName(values.patientFirstName),
        patientLastName: normalizePersonName(values.patientLastName),
        referringProviderNpi: values.referringProviderNpi.replace(/\D/g, ''),
      }, files))
      // The next patient often comes from the same office
      setValues((v) => ({ ...EMPTY, ...Object.fromEntries(OFFICE.map((k) => [k, v[k]])) }))
      setFiles([])
      setStep('sent')
      window.scrollTo(0, 0)
    })
  }

  if (missing) return <Frame title="Form not found"><p className="m-0 text-[14px] text-navy">{missing}</p></Frame>
  if (!form) return <Frame><Loading /></Frame>
  const practice = { name: form.practiceName, phone: form.practicePhone }

  if (step === 'sent') {
    return (
      <Frame practice={practice} title="Referral sent">
        <p className="m-0 text-[14px] text-navy">{result.practiceName} has your referral. Reference: <b className="font-semibold">{result.reference}</b>.</p>
        <p className="m-0 mt-3 text-[14px] text-navy">We emailed a secure link to <b className="break-words font-semibold">{email}</b>. Use it to follow the status and to send more documents.</p>
        <Button variant="secondary" className="mt-4" onClick={() => setStep('form')}>Send another referral</Button>
      </Frame>
    )
  }
  if (step !== 'form') {
    return (
      <Frame practice={practice} title={`Refer a patient to ${form.practiceName}`}>
        {form.intro && <p className="m-0 mb-4 whitespace-pre-line break-words text-[14px] text-navy">{form.intro}</p>}
        <Alert>{error}</Alert>
        {step === 'email' ? (
          <form onSubmit={sendCode} className="space-y-3" noValidate>
            <Field field={{ name: 'email', label: 'Your work email', type: 'email', hint: 'We send a code to confirm it. Updates about the referral go to this email only.' }} value={email} onChange={setEmail} />
            <Submit busy={busy}>Email me a code</Submit>
            {form.practiceFax && <p className="m-0 text-[13px] text-mist-600">You can also fax your referral to {formatPhone(form.practiceFax)}.</p>}
          </form>
        ) : (
          <form onSubmit={check} className="space-y-3" noValidate>
            <p className="m-0 text-[14px] text-navy">We sent a code to <b className="break-words font-semibold">{email}</b>. It works for 15 minutes.</p>
            <CodeInput value={code} onChange={setCode} />
            <Submit busy={busy}>Continue</Submit>
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => { setError(''); setStep('email') }}>Change email</Button>
              <Button variant="ghost" disabled={busy} onClick={() => sendCode()}>Send a new code</Button>
            </div>
          </form>
        )}
      </Frame>
    )
  }

  const field = (name, label, extra = {}) => (
    <Field field={{ name, label: `${label}${REQUIRED[name] ? ' *' : ''}`, ...extra }} value={values[name]} onChange={(x) => setValues((p) => ({ ...p, [name]: x }))} />
  )
  return (
    <Frame wide practice={practice}>
      <h1 className="page-title m-0 mb-4">Refer a patient</h1>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Box title="Patient">
          <div className="grid gap-3 sm:grid-cols-2">
            {field('patientFirstName', 'First name', { personName: true, autoComplete: 'given-name' })}
            {field('patientLastName', 'Last name', { personName: true, autoComplete: 'family-name' })}
            {field('patientDateOfBirth', 'Date of birth', { type: 'date' })}
            {field('patientPhone', 'Phone', { type: 'tel' })}
            {field('insurancePayer', 'Insurance')}
            {field('memberId', 'Member ID')}
            {field('authorizationNumber', 'Authorization number')}
          </div>
        </Box>
        <Box title="Referral">
          <div className="grid gap-3 sm:grid-cols-2">
            {field('serviceRequested', 'Service needed')}
            {field('diagnosisCodes', 'Diagnosis (ICD-10)')}
            {field('reason', 'Reason', { type: 'textarea' })}
            {field('urgent', 'This is urgent', { type: 'checkbox', span: 2, hint: 'Please also call the practice.' })}
            <label className="block text-[12.5px] font-semibold text-navy sm:col-span-2">
              Documents
              <input type="file" multiple accept={FILES} className="mt-1 block w-full text-[13px] font-normal text-mist-700" onChange={(e) => setFiles([...e.target.files])} />
              <span className="mt-1 block text-[11.5px] font-normal text-mist-600">PDF, TIFF, JPG or PNG. Up to {MAX_FILES} files, {MAX_MB} MB together.</span>
            </label>
            {files.length > 0 && <p className="m-0 break-words text-[12.5px] text-mist-700 sm:col-span-2">Added: {files.map((f) => f.name).join(', ')}</p>}
          </div>
        </Box>
        <Box title="Your office">
          <div className="grid gap-3 sm:grid-cols-2">
            {field('officeName', 'Office name')}
            {field('officePhone', 'Phone', { type: 'tel' })}
            {field('referringProviderName', 'Referring doctor')}
            {field('referringProviderNpi', 'Doctor’s NPI')}
            {field('officeFax', 'Fax', { type: 'tel' })}
          </div>
        </Box>
        <Box>
          {field('mayShare', 'I may share this patient’s information with this practice for their care', { type: 'checkbox' })}
          <div className="mt-4"><Alert>{error}</Alert></div>
          <Submit busy={busy}>Send referral</Submit>
        </Box>
      </form>
    </Frame>
  )
}
