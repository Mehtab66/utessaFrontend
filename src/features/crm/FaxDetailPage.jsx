import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { canOpen } from '../../shared/security/roles'
import { useDetailCrumb } from '../../shared/ui/detailCrumb'
import { FAX_DOC_TYPES, REFERRAL_STATUSES, crm, labelOf } from './crmApi'
import { CLOSE_REASONS, RECEIVED_STATUSES, SENT_STATUSES, faxTime, isReceived, isWebForm, otherSide, pageCount, partsOf } from './faxShared'
import { InlineReferralForm } from './ReferralForm'
import { DECLINE_REASONS_OUT } from './referralShared'
import {
  Alert, AppLink, Button, Card, EnumPill, Field, FormModal, Loading, PatientPicker, SearchInput, Tabs, fmtDate, fmtDateTime, formatPhone, fromLocalInput,
  useAsync, useCrmRefs, useDebounced, useToast,
} from './ui'

const day = (iso) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** One fax: the pages on the left, what to do with it on the right. */
export default function FaxDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [toastNode, toast] = useToast()
  const { data, loading, error, reload } = useAsync(() => crm.faxes(), [])
  const [forward, setForward] = useState(false)
  const fax = data?.find((f) => f.id === id)
  const name = fax ? otherSide(fax) : null
  useDetailCrumb(name || (loading ? null : 'Fax'))
  const top = useRef(null)
  // The next fax, and the result of this one, start at the top of the page
  useEffect(() => { top.current?.scrollIntoView({ block: 'end' }) }, [id, fax?.status])

  if (!fax) {
    return (
      <div>
        <Alert>{error || (data && 'Fax not found.')}</Alert>
        {loading && !data && <Loading />}
        {data && <Button variant="secondary" onClick={() => navigate('/app/crm/faxes')}>Back to faxes</Button>}
      </div>
    )
  }

  const received = isReceived(fax)
  const waiting = data.filter((f) => f.status === 'RECEIVED' && f.id !== id)
  // The other parts of a split fax first, then the next one below in the list, then the first
  const next = waiting.findLast((f) => fax?.splitFromId && f.splitFromId === fax.splitFromId)
    || waiting.find((f) => faxTime(f) < faxTime(fax)) || waiting[0]
  const worksReferrals = canOpen(user?.role, user?.accessServices, 'referrals')

  return (
    <div className="space-y-4">
      <header ref={top} className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-[24px] tracking-[-0.02em] text-ink-950" style={{ fontWeight: 500 }}>{!received ? `To ${name}` : fax.partnerName || fax.partyName || fax.faxNumber ? `From ${name}` : name}</h1>
          <p className="m-0 mt-1 text-[13.5px] text-mist-600">
            {[isWebForm(fax) && 'Web form', fax.faxNumber && name !== formatPhone(fax.faxNumber) && formatPhone(fax.faxNumber), fmtDateTime(faxTime(fax)), pageCount(fax.pages), !isWebForm(fax) && fax.createdByName && `${received ? 'added' : 'sent'} by ${fax.createdByName}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EnumPill list={received ? RECEIVED_STATUSES : SENT_STATUSES} value={fax.status} />
          {fax.contentType && <Button variant="secondary" onClick={() => setForward(true)}>Forward</Button>}
          {next && fax.status === 'RECEIVED' && <Button variant="secondary" onClick={() => navigate(`/app/crm/faxes/${next.id}`)}>Next new fax ({waiting.length})</Button>}
        </div>
      </header>
      {fax.errorText && <Alert tone={fax.status === 'FAILED' || received ? 'error' : 'warn'}>{fax.errorText}</Alert>}
      <div className={received ? 'grid items-start gap-4 lg:grid-cols-2' : ''}>
        <Pages key={`pages-${fax.id}`} fax={fax} toast={toast} />
        {received && (fax.status === 'RECEIVED'
          ? <Sort key={`sort-${fax.id}`} fax={fax} worksReferrals={worksReferrals} toast={toast} onDone={reload} />
          : <Result fax={fax} next={next} toast={toast} onDone={reload} />)}
      </div>
      <FormModal
        open={forward}
        size="md"
        title="Forward this fax"
        subtitle="The same pages are sent to another fax number."
        submitLabel="Send"
        initial={{ faxNumber: '', partyName: '', checked: false }}
        sections={[{
          fields: [
            { name: 'faxNumber', label: 'Fax number *', type: 'tel', required: true },
            { name: 'partyName', label: 'Recipient' },
            { name: 'checked', label: 'I checked this number', type: 'checkbox', span: 2 },
          ],
        }]}
        onClose={() => setForward(false)}
        onSubmit={async (v) => {
          if (!v.checked) throw new Error('Please confirm the fax number.')
          await crm.forwardFax(fax.id, { faxNumber: v.faxNumber, partyName: v.partyName || null })
          setForward(false)
          toast('Sending the fax. See the Sent list for the result.')
          reload()
        }}
      />
      {toastNode}
    </div>
  )
}

/* ─── The pages ────────────────────────────────────────────────────────── */
function Pages({ fax, toast }) {
  const [url, setUrl] = useState(null)
  const [error, setError] = useState('')
  const has = Boolean(fax.contentType)

  useEffect(() => {
    if (!has) return undefined
    let made = null
    let alive = true
    crm.faxDocumentBlob(fax.id)
      .then((u) => {
        made = u
        if (alive) setUrl(u)
        else URL.revokeObjectURL(u)
      })
      .catch(() => alive && setError('The pages could not be loaded.'))
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [fax.id, has])

  async function download() {
    try {
      const original = await crm.faxDocumentBlob(fax.id, false)
      const a = document.createElement('a')
      a.href = original
      a.download = fax.fileName || 'fax'
      a.click()
      setTimeout(() => URL.revokeObjectURL(original), 10000)
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const image = ['image/jpeg', 'image/png'].includes(fax.contentType)
  return (
    <Card
      title={isWebForm(fax) ? 'Web form' : 'Fax'}
      subtitle={fax.fileName}
      className="lg:sticky lg:top-4"
      actions={has && <Button size="sm" variant="ghost" onClick={download}>Download</Button>}
      bodyClassName="p-0"
    >
      {!has ? <p className="m-0 p-6 text-sm text-mist-600">Utessa does not have the pages of this fax.</p>
        : error ? <div className="p-4"><Alert>{error}</Alert></div>
          : !url ? <div className="p-6"><Loading label="Loading the pages…" /></div>
            : image ? <img src={url} alt="Fax page" className="block max-h-[78vh] w-full object-contain" />
              : <iframe title="Fax pages" src={`${url}#navpanes=0&view=FitH`} className="block h-[60vh] w-full border-0 bg-white lg:h-[78vh]" />}
    </Card>
  )
}

/* ─── Already sorted ───────────────────────────────────────────────────── */
function Result({ fax, next, toast, onDone }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const aside = fax.status !== 'FILED'
  async function back() {
    setBusy(true)
    try {
      await crm.reopenFax(fax.id)
      toast('The fax is back in New')
      await onDone()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  const by = fax.filedByName ? `${fax.filedByName}, ${fmtDateTime(fax.filedAt)}` : null
  return (
    <Card title={fax.status === 'SPLIT' ? 'This fax was split' : aside ? 'This fax is not needed' : 'This fax is done'}>
      <div className="space-y-2 text-[13.5px] text-navy">
        {fax.status === 'SPLIT' && <p className="m-0">Each part is now its own fax. Undo the split if the pages were divided wrongly.</p>}
        {fax.closedReason && <p className="m-0">Reason: {labelOf(CLOSE_REASONS, fax.closedReason)}</p>}
        {fax.patientId && <p className="m-0">Filed to <AppLink to={`/app/crm/patients/${fax.patientId}`} className="font-semibold text-brand-700">{fax.patientName || 'the patient'}</AppLink>{fax.documentType ? ` as ${fax.documentType.toLowerCase()}` : ''}</p>}
        {fax.referrals.map((r) => (
          <p key={r.id} className="m-0">Referral: <AppLink to={`/app/crm/referrals/${r.id}`} className="font-semibold text-brand-700">{r.patientName || 'Open referral'}</AppLink></p>
        ))}
        {by && <p className="m-0 text-[12.5px] text-mist-600">{by}</p>}
        <div className="flex flex-wrap gap-2 pt-2">
          {next && <Button onClick={() => navigate(`/app/crm/faxes/${next.id}`)}>Next new fax</Button>}
          <Button variant="secondary" onClick={() => navigate('/app/crm/faxes')}>Back to faxes</Button>
          {aside && <Button variant="secondary" disabled={busy} onClick={back}>{fax.status === 'SPLIT' ? 'Undo split' : 'Put back in New'}</Button>}
        </div>
      </div>
    </Card>
  )
}

/* ─── Sorting a new fax ────────────────────────────────────────────────── */
function Sort({ fax, worksReferrals, toast, onDone }) {
  const navigate = useNavigate()
  const matches = useAsync(() => (worksReferrals ? crm.faxMatches(fax.id) : Promise.resolve([])), [fax.id])
  const receiving = useAsync(() => crm.faxReceiving(), [])
  const [picked, setPicked] = useState(null)
  const [splitting, setSplitting] = useState(null)
  const [reading, setReading] = useState(false)
  const [read, setRead] = useState(null)
  const [aiStatus, setAiStatus] = useState(fax.aiStatus)
  const [error, setError] = useState('')
  const has = Boolean(fax.contentType)
  const web = isWebForm(fax)
  const typed = useAsync(() => (web && worksReferrals ? crm.faxForm(fax.id) : Promise.resolve(null)), [fax.id, web, worksReferrals])

  if ((matches.loading && !matches.data) || (typed.loading && !typed.data)) return <Card><Loading /></Card>
  if (splitting) {
    return (
      <Split
        fax={fax}
        initial={splitting}
        onCancel={() => setSplitting(null)}
        onDone={async (parts) => {
          toast(`Split into ${parts.length} faxes`)
          await onDone()
          navigate(`/app/crm/faxes/${parts[0].id}`)
        }}
      />
    )
  }

  const found = matches.data || []
  const tabs = [
    worksReferrals && { value: 'new', label: 'New referral' },
    worksReferrals && has && { value: 'existing', label: 'For a referral', count: found.length || undefined },
    { value: 'chart', label: 'Patient chart' },
    { value: 'aside', label: 'Not needed' },
  ].filter(Boolean)
  // A fax from an office we sent a referral to is most likely its answer
  const tab = picked || (has && found.some((m) => m.direction === 'OUTBOUND') ? 'existing' : tabs[0].value)

  async function ask(saved) {
    setReading(true)
    setError('')
    try {
      const r = await (saved ? crm.faxReading(fax.id) : crm.readFax(fax.id))
      setRead(r)
      setAiStatus(null)
      if (r.referralId || r.kind === 'REPORT' || r.kind === 'REPLY') setPicked('existing')
      else if (r.kind === 'REFERRAL') setPicked('new')
    } catch (err) {
      setError(err.message)
    } finally {
      setReading(false)
    }
  }

  const several = read?.patientStarts.length > 1
  return (
    <Card
      title={web ? 'Referral from your web form' : 'What is this fax?'}
      actions={
        <>
          {has && !web && worksReferrals && receiving.data?.aiReady && <Button size="sm" variant="secondary" disabled={reading} onClick={() => ask(false)}>{reading ? 'Reading, up to a minute…' : read ? 'Read again' : 'Read with AI'}</Button>}
          {has && !web && fax.pages > 1 && <Button size="sm" variant="secondary" onClick={() => setSplitting([1])}>Split</Button>}
        </>
      }
    >
      <Alert>{error}</Alert>
      {worksReferrals && !read && !error && aiStatus === 'WAITING' && <Alert tone="info">AI could not read this fax yet. Utessa tries again by itself. You can also fill in the details yourself.</Alert>}
      {worksReferrals && !read && !error && aiStatus === 'FAILED' && <Alert tone="warn">AI could not read this fax. Please read it and fill in the details yourself.</Alert>}
      {worksReferrals && !read && aiStatus === 'READ' && (
        <Alert tone="info">AI could read this fax now. <button type="button" className="font-semibold text-brand-700" disabled={reading} onClick={() => ask(true)}>Fill in the details</button> and check them against the pages.</Alert>
      )}
      {read && (
        <Alert tone="info">
          {read.summary || 'The AI read this fax.'} {read.unclear.length > 0 && `Hard to read: ${read.unclear.join(', ')}. `}
          {several && <>It looks like {read.patientStarts.length} patients. <button type="button" className="font-semibold text-brand-700" onClick={() => setSplitting(read.patientStarts)}>Split it first</button></>}
        </Alert>
      )}
      <Tabs value={tab} onChange={setPicked} tabs={tabs} />
      {tab === 'new' && (
        <InlineReferralForm
          key={read ? 'ai' : 'blank'}
          fromAi={Boolean(read)}
          defaults={referralFrom(fax, read, typed.data)}
          onSaved={async () => {
            toast('Referral logged')
            await onDone()
          }}
        />
      )}
      {tab === 'existing' && <ForReferral key={read?.reference || 'none'} fax={fax} suggested={found} read={read} toast={toast} onDone={onDone} />}
      {tab === 'chart' && <ToChart fax={fax} read={read} toast={toast} onDone={onDone} />}
      {tab === 'aside' && <Aside fax={fax} canSend={receiving.data?.connected} toast={toast} onDone={onDone} />}
    </Card>
  )
}

/** What the form starts with: the fax itself, then what the sender typed or the AI read. Staff check it against the pages. */
function referralFrom(fax, read, typed) {
  const base = { sourceFaxId: fax.id, referralPartnerId: fax.partnerId || '', receivedOn: day(faxTime(fax)) }
  if (!fax.partnerId) {
    base.officeName = fax.partyName || ''
    base.officeFax = fax.faxNumber ? formatPhone(fax.faxNumber) : ''
  }
  if (fax.patientId) Object.assign(base, { patientId: fax.patientId, __patientIdLabel: fax.patientName })
  if (typed) {
    const { urgent, officeName, officeFax, ...f } = typed.form || {}
    const sent = {
      ...Object.fromEntries(Object.entries(f).filter(([k]) => !['mayShare', 'officePhone'].includes(k))),
      officeEmail: typed.officeEmail,
      ...(fax.partnerId ? {} : { officeName, officeFax }),
      ...(urgent ? { priority: 'URGENT' } : {}),
    }
    return { ...base, ...Object.fromEntries(Object.entries(sent).filter(([, v]) => v)) }
  }
  if (!read) return base
  const ai = {
    patientFirstName: read.patientFirstName, patientLastName: read.patientLastName, patientDateOfBirth: read.patientDateOfBirth,
    patientPhone: read.patientPhone, referringProviderName: read.referringProviderName, referringProviderNpi: read.referringProviderNpi,
    serviceRequested: read.serviceRequested, diagnosisCodes: read.diagnosisCodes, reason: read.reason, insurancePayer: read.insurancePayer,
    memberId: read.memberId, authorizationNumber: read.authorizationNumber,
    ...(fax.partnerId ? {} : { officeName: base.officeName || read.officeName, officeFax: base.officeFax || read.officeFax }),
    ...(read.urgent ? { priority: 'URGENT' } : {}),
  }
  return { ...base, ...Object.fromEntries(Object.entries(ai).filter(([, v]) => v)) }
}

function useSave({ toast, onDone }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(fn, message) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
      toast(message)
      await onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, save }
}

const ANSWERS = ['ACCEPTED', 'SCHEDULED', 'SEEN', 'NEEDS_INFO', 'DECLINED', 'NO_SHOW', 'UNREACHABLE']

/** The answer, the report or more pages for a referral that already exists. */
function ForReferral({ fax, suggested, read, toast, onDone }) {
  const { team } = useCrmRefs()
  const [q, setQ] = useState(read?.referralId ? read.reference : '')
  const needle = useDebounced(q.trim())
  const search = useAsync(() => (needle.length > 1 ? crm.faxMatches(fax.id, needle) : Promise.resolve(null)), [fax.id, needle])
  const list = (needle.length > 1 && search.data) || (needle.length > 1 ? [] : suggested)
  const [chosenId, setChosenId] = useState(read?.referralId || null)
  const [v, setV] = useState({ as: read?.kind === 'REPLY' ? 'ANSWER' : 'REPORT', status: 'ACCEPTED', appointmentAt: '', info: '', reason: DECLINE_REASONS_OUT[0], note: '', reviewerId: '', documentType: 'Medical records' })
  const set = (k) => (x) => setV((p) => ({ ...p, [k]: x }))
  const { busy, error, setError, save } = useSave({ toast, onDone })
  const chosen = list.find((m) => m.referralId === chosenId)
  const out = chosen?.direction === 'OUTBOUND'
  const kinds = [
    out && { value: 'REPORT', label: 'The specialist’s report' },
    out && chosen.status !== 'REPORT_RECEIVED' && { value: 'ANSWER', label: 'Their answer (accepted, scheduled…)' },
    { value: 'DOCUMENT', label: 'More pages for it' },
  ].filter(Boolean)
  const as = kinds.some((k) => k.value === v.as) ? v.as : kinds[0].value

  function submit() {
    if (as === 'ANSWER' && v.status === 'SCHEDULED' && !v.appointmentAt) return setError('Enter the appointment date and time.')
    if (as === 'ANSWER' && v.status === 'NEEDS_INFO' && !v.info.trim()) return setError('Enter what they need.')
    return save(() => crm.attachFax(fax.id, {
      referralId: chosen.referralId,
      as,
      documentType: as === 'DOCUMENT' ? v.documentType : null,
      reviewerId: as === 'REPORT' ? v.reviewerId || null : null,
      answer: as !== 'ANSWER' ? null : {
        status: v.status,
        appointmentAt: v.status === 'SCHEDULED' ? fromLocalInput(v.appointmentAt) : null,
        info: v.status === 'NEEDS_INFO' ? v.info : null,
        reason: v.status === 'DECLINED' ? v.reason : null,
        note: v.note || null,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    }), `Added to ${chosen.patientName}’s referral`)
  }

  return (
    <div className="space-y-3">
      <SearchInput value={q} onChange={setQ} placeholder="Patient name or reference" className="sm:max-w-none" />
      <p className="m-0 text-[12.5px] text-mist-600">
        {needle.length > 1 ? 'Open referrals found.' : suggested.length ? 'Open referrals with this office. Check the name and date of birth on the fax.' : 'No open referral uses this fax number. Search for the patient, or the reference printed on our faxes.'}
      </p>
      {search.loading && needle.length > 1 ? <Loading /> : (
        <ul className="m-0 max-h-72 list-none space-y-2 overflow-y-auto p-0">
          {list.map((m) => (
            <li key={m.referralId}>
              <label className={`flex cursor-pointer items-start gap-3 rounded-[5px] border px-3 py-2.5 ${chosenId === m.referralId ? 'border-brand-600 bg-brand-50' : 'border-mist-200 hover:bg-mist-25'}`}>
                <input type="radio" name="referral" className="mt-1" checked={chosenId === m.referralId} onChange={() => setChosenId(m.referralId)} />
                <span className="min-w-0 flex-1 text-[13px] text-mist-700">
                  <span className="block text-[13.5px] font-semibold text-ink-950">{m.patientName} <span className="font-normal text-mist-700">{m.dateOfBirth ? `born ${fmtDate(m.dateOfBirth)}` : 'no date of birth'}</span></span>
                  {[m.serviceRequested, `${m.direction === 'OUTBOUND' ? 'sent to' : 'from'} ${m.officeName || 'an office'}`, `reference ${m.reference}`].filter(Boolean).join(' · ')}
                </span>
                <EnumPill list={REFERRAL_STATUSES} value={m.status} />
              </label>
            </li>
          ))}
          {needle.length > 1 && list.length === 0 && <li className="text-[13px] text-mist-600">No open referral matches.</li>}
        </ul>
      )}
      {chosen && (
        <div className="grid gap-3 border-t border-mist-100 pt-3 sm:grid-cols-2">
          <Field field={{ name: 'as', label: 'This fax is', type: 'select', noEmpty: true, options: kinds, span: 2 }} value={as} onChange={set('as')} />
          {as === 'REPORT' && <Field field={{ name: 'rv', label: 'Who should review it?', type: 'member', emptyLabel: 'The owner of the referral', span: 2 }} value={v.reviewerId} onChange={set('reviewerId')} team={team} />}
          {as === 'DOCUMENT' && <Field field={{ name: 'dt', label: 'Document type', type: 'select', noEmpty: true, options: FAX_DOC_TYPES, span: 2 }} value={v.documentType} onChange={set('documentType')} />}
          {as === 'ANSWER' && (
            <>
              <Field field={{ name: 'st', label: 'New status', type: 'select', noEmpty: true, options: ANSWERS.map((s) => ({ value: s, label: labelOf(REFERRAL_STATUSES, s) })) }} value={v.status} onChange={set('status')} />
              {v.status === 'SCHEDULED' && <Field field={{ name: 'at', label: 'Appointment date and time *', type: 'datetime' }} value={v.appointmentAt} onChange={set('appointmentAt')} />}
              {v.status === 'DECLINED' && <Field field={{ name: 're', label: 'Reason', type: 'select', noEmpty: true, options: DECLINE_REASONS_OUT }} value={v.reason} onChange={set('reason')} />}
              {v.status === 'NEEDS_INFO' && <Field field={{ name: 'in', label: 'What do they need? *', span: 2 }} value={v.info} onChange={set('info')} />}
              <Field field={{ name: 'no', label: 'Note', type: 'textarea', rows: 2 }} value={v.note} onChange={set('note')} />
            </>
          )}
        </div>
      )}
      <Alert>{error}</Alert>
      <div className="flex justify-end"><Button disabled={!chosen || busy} onClick={submit}>{busy ? 'Saving…' : 'Add to this referral'}</Button></div>
    </div>
  )
}

function ToChart({ fax, read, toast, onDone }) {
  const [patientId, setPatientId] = useState('')
  const [type, setType] = useState({ REPORT: 'Medical records', RECORDS: 'Medical records', AUTHORIZATION: 'Prior authorization' }[read?.kind] || 'Medical records')
  const { busy, error, save } = useSave({ toast, onDone })
  return (
    <div className="space-y-3">
      <p className="m-0 text-[12.5px] text-mist-600">For records, lab results and letters that do not belong to a referral. Check the name and the date of birth.</p>
      <label className="block text-[12.5px] font-semibold text-navy">Patient *<PatientPicker value={patientId} onChange={setPatientId} /></label>
      <Field field={{ name: 'dt', label: 'Document type', type: 'select', options: FAX_DOC_TYPES, noEmpty: true }} value={type} onChange={setType} />
      <Alert>{error}</Alert>
      <div className="flex justify-end">
        <Button disabled={!patientId || busy} onClick={() => save(() => crm.fileFax(fax.id, { patientId, documentType: type }), 'Filed to the chart')}>{busy ? 'Saving…' : 'File to chart'}</Button>
      </div>
    </div>
  )
}

function Aside({ fax, canSend, toast, onDone }) {
  const [reason, setReason] = useState('JUNK')
  const [tell, setTell] = useState(false)
  const { busy, error, save } = useSave({ toast, onDone })
  const wrong = reason === 'WRONG_NUMBER'
  const canTell = Boolean(canSend && fax.faxNumber)
  return (
    <div className="space-y-3">
      <p className="m-0 text-[12.5px] text-mist-600">The fax is kept, and you can put it back later.</p>
      {isWebForm(fax) && <p className="m-0 text-[12.5px] text-mist-600">The sender sees with their link that the form is closed, and is asked to call you.</p>}
      <Field field={{ name: 're', label: 'Reason', type: 'select', options: isWebForm(fax) ? CLOSE_REASONS.filter((c) => c.value !== 'WRONG_NUMBER') : CLOSE_REASONS, noEmpty: true }} value={reason} onChange={setReason} />
      {wrong && (
        <>
          <Field
            field={{
              name: 'te',
              label: 'Tell the sender by fax',
              type: 'checkbox',
              disabled: !canTell,
              hint: !fax.faxNumber ? 'The sender’s number is not known.' : !canSend ? 'Connect RingCentral first.' : `A one-page letter to ${formatPhone(fax.faxNumber)}. It does not name the patient.`,
            }}
            value={tell && canTell}
            onChange={setTell}
          />
          <p className="m-0 text-[12.5px] text-mist-600">If your practice records wrong-number faxes, add it in <AppLink to="/app/incidents" className="font-semibold text-brand-700">Incident reports</AppLink>.</p>
        </>
      )}
      <Alert>{error}</Alert>
      <div className="flex justify-end">
        <Button disabled={busy} onClick={() => save(() => crm.closeFax(fax.id, { reason, tellSender: wrong && tell && canTell }), 'Fax put aside')}>{busy ? 'Saving…' : 'Put aside'}</Button>
      </div>
    </div>
  )
}

/** Choose where each new patient starts, with the pages still in view. */
function Split({ fax, initial, onCancel, onDone }) {
  const [starts, setStarts] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toggle = (n) => setStarts((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n].sort((a, b) => a - b)))
  const parts = partsOf(starts, fax.pages)
  async function save() {
    setBusy(true)
    setError('')
    try {
      await onDone(await crm.splitFax(fax.id, starts))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Card title="Split this fax" subtitle="Click every page where a new patient or document starts.">
      <div className="flex max-h-72 flex-wrap gap-1.5 overflow-y-auto">
        {Array.from({ length: fax.pages }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            disabled={n === 1 || busy}
            aria-pressed={starts.includes(n)}
            aria-label={`Page ${n} starts a new part`}
            onClick={() => toggle(n)}
            className={`min-h-9 min-w-9 rounded-[5px] border px-2 text-[13px] font-semibold ${starts.includes(n) ? 'border-brand-600 bg-brand-600 text-white' : 'border-mist-300 bg-white text-navy hover:border-brand-600'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <ul className="m-0 mt-4 list-none p-0 text-[13.5px] text-navy">
        {parts.map(([from, to], i) => (
          <li key={from} className="border-b border-mist-100 py-1.5 last:border-0">Fax {i + 1}: {from === to ? `page ${from}` : `pages ${from} to ${to}`}</li>
        ))}
      </ul>
      <Alert>{error}</Alert>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button disabled={busy || parts.length < 2} onClick={save}>{busy ? 'Splitting…' : parts.length < 2 ? 'Split' : `Split into ${parts.length} faxes`}</Button>
      </div>
    </Card>
  )
}
