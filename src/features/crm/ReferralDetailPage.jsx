import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { PRIORITIES, REFERRAL_STATUSES, crm, labelOf } from './crmApi'
import { useCrmEditors } from './CrmEditors'
import { Messages, SecureLink } from './ReferralLinkCards'
import { AuthorizationCard, InsuranceCard } from './InsuranceCard'
import { useReferralSteps } from './ReferralSteps'
import { SamePatient, SharedCard } from './UtessaNetwork'
import { DOC_FILES, doctorOf, isOut, officeOf, openFile, openSourceFax, pathOf } from './referralShared'
import { useAuth } from '../../shared/auth/AuthContext'
import { RecordMeetings } from '../calendar/RecordMeetings'
import { useDetailCrumb } from '../../shared/ui/detailCrumb'
import {
  Alert, AppLink, Button, Card, ConfirmModal, DetailGrid, EnumPill, Loading, Pill, SidePanel, Tabs, Timeline, fmtDate, fmtDateTime,
  formatPhone, useAsync, useCrmRefs, useToast,
} from './ui'

const FAX_STATE = { QUEUED: 'waiting to send', SENDING: 'sending', DELIVERED: 'delivered', FAILED: 'failed' }

export default function ReferralDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [toastNode, toast] = useToast()
  const { partners } = useCrmRefs()
  const { user } = useAuth()
  const { data, loading, error, setData } = useAsync(() => crm.referralDetail(id), [id])
  const { data: privateSteps } = useAsync(() => crm.referralPrivateSteps(), [])
  const [problem, setProblem] = useState(location.state?.problem || '')
  const [meetings, setMeetings] = useState(false)
  const d = data?.referral?.id === id ? data : null
  const r = d?.referral
  const refresh = () => crm.referralDetail(id, true).then(setData).catch((err) => toast(err.message, 'error'))
  const steps = useReferralSteps({
    toast,
    onDone: async (step, result) => {
      if (step === 'resend' && result) navigate(`/app/crm/referrals/${result.id}`)
      else await refresh()
    },
  })
  const editors = useCrmEditors({ toast, onSaved: refresh })
  useDetailCrumb(r?.patientName || (loading ? null : 'Referral'))

  // A fax on its way, or an office that can answer with its link: look for news while the page is open
  const faxing = d?.faxes.some((f) => f.status === 'QUEUED' || f.status === 'SENDING')
  const shared = r?.open && (d?.network?.shared || ['SENT', 'OPENED'].includes(d?.link?.state))
  const every = faxing ? 10000 : shared ? 30000 : 0
  useEffect(() => {
    if (!every) return undefined
    const t = setInterval(() => { if (!document.hidden) crm.referralDetail(id, true).then(setData).catch(() => {}) }, every)
    return () => clearInterval(t)
  }, [every, id, setData])

  const missing = d ? d.requiredDocuments.filter((t) => !d.documents.some((x) => x.documentType === t)) : []
  const ctx = {
    canFax: d?.canFax, link: d?.link, linkProblem: d?.linkProblem, linkWarning: d?.linkWarning, missing, partners,
    network: d?.network, sendProblem: d?.sendProblem,
    hasReport: d?.documents.some((x) => x.kind === 'REPORT'),
  }

  // "Save and send" in the new-referral panel lands here with the send form open
  const wantsSend = location.state?.send
  useEffect(() => {
    if (!wantsSend || !r) return
    if (r.status === 'DRAFT') steps.open('send', r, ctx)
    navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsSend, r?.id])

  if (!d) {
    return (
      <div>
        <Alert>{error}</Alert>
        {loading && <Loading />}
        {error && <Button variant="secondary" onClick={() => navigate('/app/crm/referrals')}>Back to referrals</Button>}
      </div>
    )
  }

  const out = isOut(r)
  const doctor = doctorOf(r)
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-[24px] tracking-[-0.02em] text-ink-950" style={{ fontWeight: 500 }}>
            <AppLink to={`/app/crm/patients/${r.patientId}`} className="text-ink-950 hover:text-brand-700">{r.patientName}</AppLink>
          </h1>
          <p className="m-0 mt-1 text-[13.5px] text-mist-600">
            {r.serviceRequested || 'Referral'} · {out ? 'to' : 'from'} {officeOf(r)}{doctor && doctor !== officeOf(r) ? `, ${doctor}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EnumPill list={PRIORITIES} value={r.priority} dot={false} />
          <EnumPill list={REFERRAL_STATUSES} value={r.status} dot={false} />
          <Button size="sm" variant="secondary" onClick={() => setMeetings(true)}>Meetings</Button>
          {r.open && <Button size="sm" variant="secondary" onClick={() => editors.open.referral(r)}>Edit</Button>}
          {r.open && <Button size="sm" variant="danger" onClick={() => steps.open('cancel', r)}>Cancel referral</Button>}
        </div>
      </header>

      {problem && (
        <div className="flex items-start gap-3">
          <div className="flex-1"><Alert tone="warn">{problem}</Alert></div>
          <Button size="sm" variant="ghost" onClick={() => setProblem('')}>Dismiss</Button>
        </div>
      )}

      <div><Path r={r} /></div>
      {d.network?.duplicates.length > 0 && <SamePatient d={d} toast={toast} setData={setData} />}
      <NextStep r={r} d={d} missing={missing} ctx={ctx} steps={steps} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card title="Referral details">
            <div className="mb-3">
              <p className="m-0 text-[12.5px] font-medium text-mist-600">Reason</p>
              <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[13.5px] text-navy">{r.reason || 'Not entered'}</p>
            </div>
            <DetailGrid items={[
              ['Diagnosis (ICD-10)', r.diagnosisCodes || 'Not entered'],
              ['Appointment', r.appointmentAt ? `${fmtDateTime(r.appointmentAt)}${r.appointmentProvider ? ` with ${r.appointmentProvider}` : ''}` : 'Not booked yet'],
              ['Date of birth', r.patientDateOfBirth ? fmtDate(r.patientDateOfBirth) : 'Not entered'],
              ['Patient phone', r.patientPhone ? formatPhone(r.patientPhone) : 'Not entered'],
              user?.referralsOnly && ['Insurance', [r.insurancePayer || 'Not entered', r.memberId && `ID ${r.memberId}`].filter(Boolean).join(', ')],
              [out ? 'Specialist’s office' : 'Referring office', officeOf(r)],
              ['Office fax', r.officeFax ? formatPhone(r.officeFax) : 'Not entered'],
              ['Office email', r.officeEmail || 'Not entered'],
              ['Office phone', r.officePhone ? formatPhone(r.officePhone) : 'Not entered'],
              [out ? 'Our doctor' : 'Referring doctor', r.referringProviderName || 'Not entered'],
              r.notes && ['Internal notes', r.notes],
            ]} />
          </Card>
          <Documents d={d} missing={missing} toast={toast} setData={setData} />
          {!user?.referralsOnly && <InsuranceCard key={`${r.id}${r.insurancePayer}${r.memberId}`} patientId={r.patientId} referral={r} toast={toast} onChanged={refresh} />}
          <AuthorizationCard r={r} onEdit={() => steps.open('authorization', r)} />
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="Who is working on it" actions={r.open && (
            <>
              {!out && privateSteps?.length > 0 && <Button size="sm" variant="ghost" onClick={() => steps.open('private', [r], { privateSteps })}>Private step</Button>}
              <Button size="sm" variant="ghost" onClick={() => steps.open('owner', [r])}>Change owner</Button>
            </>
          )}>
            <DetailGrid items={[
              ['Owner', r.assignedName || 'Nobody'],
              r.open && !r.privateStep && ['Next step', <span key="n" className={r.attention ? 'font-semibold text-danger-600' : ''}>{r.nextStep}</span>],
              r.open && r.privateStep && ['Private step', r.privateStep],
              r.open && r.dueOn && ['Due', <span key="d" className={r.overdue ? 'font-semibold text-danger-600' : ''}>{fmtDate(r.dueOn)}{r.overdue ? ', late' : ''}</span>],
              r.closedReason && ['Closed because', r.closedReason],
            ]} />
          </Card>
          {d.network?.shared && <SharedCard d={d} out={out} />}
          {d.link && !d.network?.shared && <SecureLink d={d} toast={toast} onChanged={refresh} />}
          {(d.link || d.network?.shared || d.messages.length > 0) && <Messages key={r.id} d={d} setData={setData} />}
          <History d={d} />
        </div>
      </div>

      <SidePanel open={meetings} onClose={() => setMeetings(false)} width="w-[640px]" title="Meetings" subtitle={`Referral · ${r.patientName}`}>
        <RecordMeetings
          kind="referral"
          id={r.id}
          link={{ patientId: r.patientId, patientName: r.patientName, referralId: r.id, referralLabel: `Referral${r.serviceRequested ? ` · ${r.serviceRequested}` : ''} ${out ? 'to' : 'from'} ${officeOf(r)}` }}
          toast={toast}
        />
      </SidePanel>
      {steps.node}
      {editors.node}
      {toastNode}
    </div>
  )
}

/** Where the referral is: done steps, the current one, and what is left. */
function Path({ r }) {
  const { steps, at, bad } = pathOf(r)
  return (
    <ol className="m-0 flex list-none gap-1 overflow-x-auto p-0" aria-label="Progress">
      {steps.map((s, i) => (
        <li
          key={s.key}
          aria-current={i === at ? 'step' : undefined}
          className={`min-w-[104px] flex-1 whitespace-nowrap border-t-[3px] px-1 pt-2 text-[12.5px] ${
            i === at
              ? bad ? 'border-danger-600 font-semibold text-danger-700' : 'border-brand-600 font-semibold text-brand-800'
              : i < at ? 'border-brand-600 text-mist-700' : 'border-mist-200 text-mist-500'
          }`}
        >
          {s.label}
        </li>
      ))}
    </ol>
  )
}

/** One box: what to do now, with its buttons. */
function NextStep({ r, d, missing, ctx, steps }) {
  const b = (label, step, variant = 'primary') => ({ label, variant, onClick: () => steps.open(step, r, ctx) })
  const go = (label, step, message, variant = 'primary') => ({ label, variant, onClick: () => steps.run(step, r, message) })
  const update = b('Update status', 'answer')
  const other = b('Sent another way', 'sent-another-way', 'secondary')
  const reportFax = d.faxes.find((f) => f.purpose === 'REPORT')
  const lastFax = d.faxes.find((f) => f.purpose === 'REFERRAL')
  const reportBusy = reportFax && ['QUEUED', 'SENDING'].includes(reportFax.status)
  const linked = r.sentHow === 'LINK'
  const net = d.network?.shared ? d.network : null

  function outgoing() {
    switch (r.status) {
      case 'DRAFT': return ['Send this referral', missing.length ? `Missing: ${missing.join(', ')}.` : 'All documents are attached.', other, b('Send referral', 'send')]
      case 'SENT': return linked
        ? ['Waiting for the office to open it', `The secure link went to ${r.officeEmail || 'the office'}. You will see here when they open it.`, b('Send again', 'send', 'secondary'), update]
        : r.sentHow ? ['Find out if they accepted', 'It was sent outside Utessa, so there is no delivery report.', b('Send again', 'send', 'secondary'), update]
        : ['Sending the fax', lastFax?.errorText || 'You will see here when it is delivered or fails.', b('Update status', 'answer', 'secondary')]
      case 'FAX_FAILED': return ['The fax did not go through', `${lastFax?.errorText || ''} Check the fax number with the office, then send again.`.trim(), other, b('Send again', 'send')]
      case 'DELIVERED': return net
        ? ['Waiting for their answer', net.openedAt ? `${net.openedBy} at ${net.officeName} opened the referral on ${fmtDateTime(net.openedAt)}.` : `It is in ${net.officeName}’s Utessa account. You will see here when they open it.`, b('Update status', 'answer', 'secondary')]
        : d.link?.lastOpenedAt && d.link.needsAccount
        ? ['Waiting for the office to join Utessa', `${d.link.lastOpenedBy || 'The office'} opened the link on ${fmtDateTime(d.link.lastOpenedAt)}, but has no Utessa account yet. They see the patient and can answer after they create one. It is free.`, b('Send again', 'send', 'secondary'), update]
        : d.link?.lastOpenedAt
        ? ['Waiting for their answer', `${d.link.lastOpenedBy || 'The office'} opened the referral on ${fmtDateTime(d.link.lastOpenedAt)}.`, b('Send again', 'send', 'secondary'), update]
        : ['Find out if they accepted', 'The fax arrived, but nobody has confirmed they read it.', b('Send again', 'send', 'secondary'), update]
      case 'NEEDS_INFO': return net
        ? ['The office needs more information', `They need: ${r.needsInfo || 'not entered'}. Add it under Documents, then answer.`, b('Answer', 'send')]
        : ['The office needs more information', `They need: ${r.needsInfo || 'not entered'}. Add it under Documents, then send again.`, other, b('Send again', 'send')]
      case 'ACCEPTED': return net
        ? ['Waiting for the visit date', `You will see it here when ${net.officeName} books it.`, b('Update status', 'answer', 'secondary')]
        : ['Get the appointment date', 'Ask the office or the patient for the date.', update]
      case 'SCHEDULED': return [`Visit: ${fmtDateTime(r.appointmentAt)}`, net ? `${net.officeName} marks the result after the visit.` : 'After the visit, confirm the patient was seen.', net ? b('Update status', 'answer', 'secondary') : update]
      case 'NO_SHOW': return ['The patient missed the visit', 'Contact the patient, then ask the office for a new date.', update]
      case 'UNREACHABLE': return ['The office could not reach the patient', 'Check the phone number with the patient and tell the office.', update]
      case 'SEEN': return ['Get the specialist’s report', r.reportRequestedAt ? `Asked for on ${fmtDate(r.reportRequestedAt)}.` : 'The referral stays open until the report is here.', (net || d.canFax || !d.linkProblem) && b('Ask for report', 'ask-report', 'secondary'), b('Attach report', 'report')]
      case 'REPORT_RECEIVED': return ['Review the report', `${r.reportReviewerName || 'The doctor'} should read it under Documents.`, go('Reviewed, close referral', 'review', 'Referral closed')]
      case 'DECLINED': return ['Choose another specialist', `Reason: ${r.declineReason || 'not entered'}. Everything is copied for you.`, b('Send to another specialist', 'resend')]
      default: return null
    }
  }
  function incoming() {
    switch (r.status) {
      case 'RECEIVED':
      case 'IN_REVIEW': return ['Accept this referral?', 'Check the reason and the documents first.', b('Decline', 'decline', 'danger'), b('Ask for information', 'ask-info', 'secondary'), b('Accept', 'accept')]
      case 'NEEDS_INFO': return ['Waiting for the other office', `Asked for: ${r.needsInfo}`, b('Decline', 'decline', 'danger'), b('Information received, accept', 'accept')]
      case 'INSURANCE_VERIFICATION': return r.insuranceStatus === 'ACTIVE'
        ? ['Coverage is active, record the authorization', 'Find out if the visit needs the insurer’s permission.', b('Decline', 'decline', 'danger'), b('Record authorization', 'insurance')]
        : [r.attention && r.insuranceStatus ? 'Coverage problem' : 'Check the insurance', `${r.insurancePayer || 'No insurance entered'}${r.memberId ? `, member ID ${r.memberId}` : ''}.`, b('Decline', 'decline', 'danger'), b('Record insurance check', 'insurance')]
      case 'AUTHORIZATION_PENDING': return r.authorizationStatus === 'DENIED'
        ? ['The insurer denied the authorization', 'Appeal with the insurer, or call the patient about other ways to pay.', b('Decline', 'decline', 'danger'), b('Update authorization', 'authorization')]
        : ['Waiting for authorization', `${r.authorizationRequestedOn ? `Requested on ${fmtDate(r.authorizationRequestedOn)}. ` : ''}Many insurers answer within 7 days, or 3 days when it is urgent.`, b('Decline', 'decline', 'danger'), b('Update authorization', 'authorization')]
      case 'CONTACTING_PATIENT': return [`Call ${r.patientName}`, `${r.patientPhone ? formatPhone(r.patientPhone) : 'No phone number'}. ${r.callAttempts ? `${r.callAttempts} ${r.callAttempts === 1 ? 'call' : 'calls'} made so far.` : 'No calls made yet.'}`, b('Decline', 'decline', 'danger'), go('No answer', 'no-answer', 'Call recorded', 'secondary'), b('Schedule visit', 'schedule')]
      case 'SCHEDULED': return [`Visit: ${fmtDateTime(r.appointmentAt)}`, 'Mark the result after the visit.', d.canMoveVisit && b('Change date', 'schedule', 'secondary'), go('No-show', 'no-show', 'Marked as no-show', 'secondary'), go('Patient was seen', 'seen', 'Marked as seen')]
      case 'NO_SHOW': return ['The patient missed the visit', 'Call to book a new date.', b('Schedule visit', 'schedule')]
      case 'SEEN': return reportBusy
        ? ['Sending the report', 'The referral closes when the fax is delivered.']
        : r.reportSharedAt ? ['Waiting for the office to open the report', `Shared by secure link on ${fmtDate(r.reportSharedAt)}. The referral closes when they open it.`, b('Send another way', 'send-report', 'secondary')]
        : ['Send the report back', reportFax?.status === 'FAILED' ? `The last fax failed. ${reportFax.errorText || ''}` : `This closes the referral for ${r.referringProviderName || officeOf(r)}.`, b('Send report', 'send-report')]
      default: return null
    }
  }

  const step = r.open ? (isOut(r) ? outgoing() : incoming()) : null
  const [title, text, ...actions] = step || [r.status === 'COMPLETED' ? 'This referral is closed' : labelOf(REFERRAL_STATUSES, r.status), r.closedReason || 'Nothing left to do.']
  const inside = ['INSURANCE_VERIFICATION', 'AUTHORIZATION_PENDING', 'CONTACTING_PATIENT'].includes(r.status)
  return (
    <section className={`flex flex-wrap items-center justify-between gap-3 rounded-[5px] border px-5 py-4 ${r.attention ? 'border-sun-100 bg-sun-50' : 'border-brand-100 bg-brand-50'}`}>
      <div className="min-w-0 flex-1 basis-[280px]">
        <h2 className="m-0 text-[15px] font-semibold text-ink-950">{title}</h2>
        <p className="m-0 mt-0.5 break-words text-[13.5px] text-mist-800">{text}{r.authorizationProblem && r.status !== 'AUTHORIZATION_PENDING' ? ` ${r.authorizationProblem}.` : ''}{inside ? ' Only your team sees this step.' : ''}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions.filter(Boolean).map((a) => <Button key={a.label} variant={a.variant} disabled={steps.busy} onClick={a.onClick}>{a.label}</Button>)}
      </div>
    </section>
  )
}

function Documents({ d, missing, toast, setData }) {
  const r = d.referral
  const input = useRef(null)
  const [type, setType] = useState('Other document')
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(null)
  const canAdd = r.open
  // Both practices have it now: what was sent stays, and so does what came from the other office
  const shared = d.network?.shared
  const canRemove = (x) => canAdd && x.kind === 'DOCUMENT' && !(shared && (isOut(r) || x.fromOffice))

  const pick = (t) => { setType(t); input.current.click() }
  async function add(file) {
    if (!file) return
    setBusy(true)
    try {
      setData(await crm.addReferralDocument(r.id, type, file))
      toast('Document added')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
      input.current.value = ''
    }
  }

  const line = 'flex flex-wrap items-center justify-between gap-2 border-b border-mist-100 py-2.5 text-[13.5px] last:border-0'
  return (
    <Card
      title="Documents"
      actions={
        <>
          {isOut(r) && <Button size="sm" variant="ghost" onClick={() => openFile(() => crm.referralPreviewBlob(r.id), toast)}>See the fax pages</Button>}
          {canAdd && <Button size="sm" variant="secondary" disabled={busy} onClick={() => pick('Other document')}>{busy ? 'Adding…' : 'Add file'}</Button>}
        </>
      }
      bodyClassName="p-0 px-5 py-1"
    >
      <input ref={input} type="file" accept={DOC_FILES} className="hidden" aria-label="Choose a document" onChange={(e) => add(e.target.files[0])} />
      <ul className="m-0 list-none p-0">
        {r.sourceFaxId && (
          <li className={line}>
            <span className="font-medium text-navy">Original fax</span>
            <Button size="sm" variant="ghost" onClick={() => openSourceFax(r.sourceFaxId, toast)}>View</Button>
          </li>
        )}
        {d.documents.map((x) => (
          <li key={x.id} className={line}>
            <span className="min-w-0">
              <span className="font-medium text-navy">{x.documentType}</span>
              <span className="block truncate text-[12px] text-mist-600">{x.fileName} · {x.uploadedByName || 'Utessa'}, {fmtDate(x.createdAt)}{x.sharedAt ? ` · shared by secure link ${fmtDate(x.sharedAt)}` : ''}</span>
            </span>
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => openFile(() => crm.referralDocumentBlob(r.id, x.id), toast)}>View</Button>
              {canRemove(x) && <Button size="sm" variant="ghost" onClick={() => setRemoving(x)}>Remove</Button>}
            </span>
          </li>
        ))}
        {canAdd && missing.map((t) => (
          <li key={t} className={line}>
            <span className="font-medium text-navy">{t}</span>
            <span className="flex items-center gap-2">
              <Pill tone="amber">Missing</Pill>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => pick(t)}>Add file</Button>
            </span>
          </li>
        ))}
        {!r.sourceFaxId && d.documents.length === 0 && !(canAdd && missing.length) && <li className={`${line} text-mist-600`}>No documents.</li>}
      </ul>
      <ConfirmModal
        open={Boolean(removing)}
        title={`Remove ${removing?.documentType}?`}
        message="The file is deleted from this referral. Faxes already sent are not changed."
        confirmLabel="Remove"
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          setData(await crm.removeReferralDocument(r.id, removing.id))
          setRemoving(null)
          toast('Document removed')
        }}
      />
    </Card>
  )
}

/** Everything that happened, the faxes, and for admins who opened the referral. */
function History({ d }) {
  const [tab, setTab] = useState('history')
  return (
    <Card title="History">
      <div className="-mt-2">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'history', label: 'Steps' },
            { value: 'faxes', label: 'Faxes', count: d.faxes.length },
            ...(d.canSeeAccessLog ? [{ value: 'access', label: 'Access log' }] : []),
          ]}
        />
      </div>
      {tab === 'history' && <Timeline items={d.history} />}
      {tab === 'faxes' && (d.faxes.length === 0 ? <p className="m-0 text-sm text-mist-600">No faxes sent from this referral.</p> : (
        <ul className="m-0 list-none p-0">
          {d.faxes.map((f) => (
            <li key={f.id} className="border-b border-mist-100 py-2.5 text-[13.5px] first:pt-0 last:border-0">
              <p className="m-0 text-navy"><b className="font-semibold">{{ REFERRAL: 'Referral', REPORT: 'Visit report', STATUS: 'Status letter', INFO_REQUEST: 'Request for information', REPORT_REQUEST: 'Request for the report' }[f.purpose] || 'Fax'}</b> {FAX_STATE[f.status] || f.status}</p>
              <p className="m-0 text-[12.5px] text-mist-600">To {formatPhone(f.faxNumber)}{f.pages ? `, ${f.pages} ${f.pages === 1 ? 'page' : 'pages'}` : ''}, {fmtDateTime(f.finishedAt || f.createdAt)}</p>
              {f.errorText && <p className="m-0 text-[12.5px] text-danger-700">{f.errorText}</p>}
            </li>
          ))}
        </ul>
      ))}
      {tab === 'access' && <AccessLog id={d.referral.id} />}
    </Card>
  )
}

function AccessLog({ id }) {
  const { data, loading, error } = useAsync(() => crm.referralAccessLog(id), [id])
  if (loading) return <Loading />
  return (
    <>
      <Alert>{error}</Alert>
      <ul className="m-0 max-h-[420px] list-none overflow-y-auto p-0">
        {(data || []).map((e) => (
          <li key={e.id} className="border-b border-mist-100 py-2 text-[13px] first:pt-0 last:border-0">
            <p className="m-0 text-navy">{e.detail}</p>
            <p className="m-0 text-[12px] text-mist-600">{e.userName || 'Unknown user'}, {fmtDateTime(e.createdAt)}</p>
          </li>
        ))}
      </ul>
    </>
  )
}
