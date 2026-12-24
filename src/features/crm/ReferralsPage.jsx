import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import PaidCrown from '../../shared/ui/PaidCrown'
import { useAuth } from '../../shared/auth/AuthContext'
import { isPaidPage, permissionsFor } from '../../shared/security/roles'
import { PARTNER_STATUSES, PARTNER_TYPES, PRIORITIES, REFERRAL_STATUSES, crm, labelOf } from './crmApi'
import { dueCol } from '../operations/opsShared'
import { useCrmEditors } from './CrmEditors'
import { useReferralSteps } from './ReferralSteps'
import { FindPractice, JoinToSend, MyPractice, WaitingReferrals } from './UtessaNetwork'
import { doctorOf, isOut, officeOf, openSourceFax } from './referralShared'
import {
  Alert, Button, ConfirmModal, DataTable, EnumPill, FilterSelect, PageHeader, SearchInput, Tabs, Toolbar, bulkResult, deleteAction, Pill,
  fmtDate, fmtDateTime, fmtRelative, useAsync, useCrmRefs, useDebounced, useToast,
} from './ui'

/** Small icon and one-line description for each column in the + list. */
const REF_COLUMN_INFO = {
  receivedOn: ['date', 'Date it was created or received'],
  patientName: ['person', 'Patient, opens the referral'],
  office: ['person', 'The other office and doctor'],
  serviceRequested: ['text', 'Service the patient needs'],
  priority: ['status', 'Urgent, high, medium or low'],
  status: ['status', 'Where the referral is now'],
  nextStep: ['text', 'What to do next, red when late'],
  appointmentAt: ['date', 'Date of the visit'],
  assignedName: ['person', 'Team member working on it'],
}

/** Small icon and one-line description for each column in the + list. */
const PARTNER_COLUMN_INFO = {
  name: ['person', 'Name, specialty and NPI'],
  relationshipStatus: ['status', 'Active, new, cooling or lost'],
  contactName: ['person', 'Main contact and phone'],
  totalReferrals: ['number', 'Referrals sent in total'],
  referralsLast90Days: ['number', 'Referrals in the last 90 days'],
  openReferrals: ['number', 'Referrals still being worked'],
  patientsReferred: ['number', 'Different patients sent'],
  lastTouchAt: ['date', 'When the last referral came in'],
  ownerName: ['person', 'Team member who owns the relationship'],
}

export default function ReferralsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const firstTab = user?.referralsOnly ? 'incoming' : 'outgoing' // free accounts mostly receive
  const tab = ['outgoing', 'incoming', 'partners'].includes(params.get('tab')) ? params.get('tab') : firstTab
  const [toastNode, toast] = useToast()
  const referrals = useAsync(() => crm.referrals(), [])
  const partners = useAsync(() => crm.partners(), [])
  const editors = useCrmEditors({ toast, onSaved: () => Promise.all([referrals.reload(), partners.reload()]) })
  const { refreshRefs } = useCrmRefs()
  // ?network=1: straight from making a free account
  const [panel, setPanel] = useState(params.get('network') ? 'network' : null)
  const [editing, setEditing] = useState(false) // our own details, on top of the list of practices
  const panels = `${panel}${editing}`
  const { data: me, error: meError } = useAsync(() => crm.networkMe(), [panels])
  const verified = me?.status === 'VERIFIED'
  // "Utessa network" shows the practices once ours is verified, and the way in before that
  const shown = panel !== 'network' ? panel : verified ? 'find' : me || meError ? 'mine' : null
  const openCount = (out) => referrals.data?.filter((r) => r.open && isOut(r) === out).length

  const received = referrals.data?.filter((r) => !isOut(r)).length || 0

  // Older links: ?open=<referralId>
  const openId = params.get('open')
  useEffect(() => {
    if (openId) navigate(`/app/crm/referrals/${openId}`, { replace: true })
  }, [openId, navigate])

  // ?tab=partners&partner=<id>: straight to one partner, e.g. from Provider outreach
  const partnerId = params.get('partner')
  useEffect(() => {
    if (!partnerId || !partners.data) return
    const found = partners.data.find((p) => p.id === partnerId)
    if (found) editors.open.partner(found)
    else toast('This partner is no longer in the list.', 'error')
    setParams({ tab: 'partners' }, { replace: true })
  }, [partnerId, partners.data]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <PageHeader
        title="Referrals"
        subtitle="Every patient you send out or receive, until the report is back."
        actions={tab === 'partners'
          ? (
            <>
              <Button variant="secondary" onClick={() => setPanel('network')}>Utessa network</Button>
              {me && !verified && <Button variant="secondary" onClick={() => setPanel('find')}>Find a practice</Button>}
              <Button onClick={() => editors.open.partner()}><Icon name="plus" /> Partner</Button>
            </>
          )
          : (
            <>
              <Button variant="secondary" onClick={() => setPanel('network')}>Utessa network</Button>
              <Button variant="secondary" onClick={() => editors.open.referral(null, { direction: 'INBOUND' })}>Log incoming</Button>
              <Button onClick={() => editors.open.referral(null, { direction: 'OUTBOUND' })}><Icon name="plus" /> New referral</Button>
            </>
          )}
      />
      <Tabs
        value={tab}
        onChange={(v) => setParams(v === firstTab ? {} : { tab: v })}
        tabs={[
          { value: 'outgoing', label: 'Outgoing', count: openCount(true) },
          { value: 'incoming', label: 'Incoming', count: openCount(false) },
          { value: 'partners', label: 'Partners', count: partners.data?.length },
        ]}
      />
      {tab === 'outgoing' && <JoinToSend status={me?.status} onJoin={() => setPanel('mine')} />}
      {tab === 'incoming' && <WaitingReferrals panel={panels} onJoin={() => setPanel('mine')} />}
      {tab === 'incoming' && received >= 5 && isPaidPage(user?.role, user?.accessServices, 'referralreports') && (
        <p className="m-0 mb-3 flex flex-wrap items-center gap-1.5 text-[13.5px] text-mist-800">
          <PaidCrown /> You received {received} referrals.
          <Link to="/app/crm/referral-reports" className="font-semibold text-brand-700">See who sends you the most</Link>
        </p>
      )}
      {tab === 'partners'
        ? <PartnerDirectory state={partners} editors={editors} toast={toast} />
        : <ReferralList key={tab} out={tab === 'outgoing'} state={referrals} toast={toast} late={params.get('attention') === '1'} />}
      <MyPractice open={editing || shown === 'mine'} verified={verified} onClose={() => (editing ? setEditing(false) : setPanel(null))} toast={toast} />
      <FindPractice
        open={shown === 'find'}
        me={me}
        editing={editing}
        onMine={() => { setPanel('find'); setEditing(true) }}
        onClose={() => setPanel(null)}
        toast={toast}
        onAdded={() => Promise.all([partners.reload(), refreshRefs()])}
        onRefer={(id) => { setPanel(null); editors.open.referral(null, { direction: 'OUTBOUND', referralPartnerId: id }) }}
      />
      {editors.node}
      {toastNode}
    </div>
  )
}

const REF_DEFAULT_COLUMNS = ['receivedOn', 'patientName', 'office', 'serviceRequested', 'priority', 'status', 'nextStep', 'appointmentAt', 'assignedName']
const REF_COLUMN_TABS = [
  { key: 'details', label: 'Referral details', caption: 'Who, what for and who is working on it' },
  { key: 'more', label: 'Clinical & insurance', caption: 'Doctors, diagnosis codes, insurance and authorization' },
]
/** Extra columns owners and admins can add with the + at the end of the column titles. */
const REF_MORE_COLUMNS = [
  { key: 'dueOn', label: 'Due', desc: 'When the next step should be done', type: 'date', nowrap: true, render: (r) => (r.dueOn ? fmtDate(r.dueOn) : null) },
  { key: 'statusChangedAt', label: 'Status since', desc: 'When the status last changed', type: 'date', nowrap: true, render: (r) => (r.statusChangedAt ? fmtRelative(r.statusChangedAt) : null) },
  { key: 'patientPhone', label: 'Patient phone', desc: 'Phone of the patient', type: 'phone', nowrap: true },
  { key: 'closedAt', label: 'Closed', desc: 'When it was closed', type: 'date', nowrap: true, render: (r) => (r.closedAt ? fmtDate(r.closedAt) : null) },
  { key: 'closedReason', label: 'Closed reason', desc: 'Why it was closed' },
  { key: 'referringProviderName', label: 'Referring doctor', desc: 'Doctor who refers the patient', type: 'person', tab: 'more' },
  { key: 'referringProviderNpi', label: 'Referring NPI', desc: 'NPI of the referring doctor', type: 'number', tab: 'more' },
  { key: 'reason', label: 'Reason', desc: 'Reason for the referral', tab: 'more' },
  { key: 'diagnosisCodes', label: 'Diagnosis codes', desc: 'ICD-10 codes', tab: 'more' },
  { key: 'insurancePayer', label: 'Insurance', desc: 'Insurance company', tab: 'more' },
  { key: 'memberId', label: 'Member ID', desc: 'Insurance member ID', type: 'number', tab: 'more' },
  { key: 'authorizationNumber', label: 'Auth number', desc: 'Insurance authorization number', type: 'number', tab: 'more' },
  dueCol('authorizationExpiresOn', 'Auth expires', 'Turns yellow 60 days before, red in the last 30 days', { tab: 'more' }),
]

const PARTNER_DEFAULT_COLUMNS = ['name', 'relationshipStatus', 'contactName', 'totalReferrals', 'referralsLast90Days', 'openReferrals', 'patientsReferred', 'lastTouchAt', 'ownerName', 'actions']
const PARTNER_COLUMN_TABS = [
  { key: 'details', label: 'Partner details', caption: 'Relationship, contact and referral counts' },
  { key: 'more', label: 'Contact & address', caption: 'Phone, fax, email and address' },
]
const PARTNER_MORE_COLUMNS = [
  { key: 'partnerType', label: 'Type', desc: 'Physician, facility and so on', type: 'status', render: (p) => labelOf(PARTNER_TYPES, p.partnerType) },
  { key: 'specialty', label: 'Specialty', desc: 'Partner specialty' },
  { key: 'npi', label: 'NPI', desc: 'Partner NPI', type: 'number' },
  { key: 'createdAt', label: 'Added', desc: 'When the partner was added', type: 'date', nowrap: true, render: (p) => fmtDate(p.createdAt) },
  { key: 'phone', label: 'Phone', desc: 'Main phone', type: 'phone', tab: 'more', nowrap: true },
  { key: 'fax', label: 'Fax', desc: 'Fax number', type: 'phone', tab: 'more', nowrap: true },
  { key: 'email', label: 'Email', desc: 'Email address', type: 'email', tab: 'more' },
  { key: 'street', label: 'Street', desc: 'Street address', tab: 'more' },
  { key: 'city', label: 'City', desc: 'City', tab: 'more' },
  { key: 'state', label: 'State', desc: 'State', tab: 'more' },
  { key: 'zip', label: 'ZIP', desc: 'ZIP code', type: 'number', tab: 'more' },
]

function ReferralList({ out, state, toast, late }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('OPEN')
  const [priority, setPriority] = useState('ALL')
  const [attention, setAttention] = useState(late)
  const needle = useDebounced(q).toLowerCase()
  const [own, setOwn] = useState('ALL')
  const { data: privateSteps } = useAsync(() => (out ? Promise.resolve([]) : crm.referralPrivateSteps()), [out])
  const steps = useReferralSteps({ toast, onDone: () => state.reload() })
  const open = (r) => navigate(`/app/crm/referrals/${r.id}`)

  const all = useMemo(() => (state.data || []).filter((r) => isOut(r) === out), [state.data, out])
  const rows = useMemo(() => all
    .filter((r) => (status === 'ALL' ? true : status === 'OPEN' ? r.open : r.status === status))
    .filter((r) => priority === 'ALL' || r.priority === priority)
    .filter((r) => own === 'ALL' || r.privateStepId === own)
    .filter((r) => !attention || r.attention)
    .filter((r) => !needle || [r.patientName, officeOf(r), doctorOf(r), r.serviceRequested, r.diagnosisCodes]
      .some((v) => v?.toLowerCase().includes(needle))), [all, status, priority, own, attention, needle])
  const statuses = REFERRAL_STATUSES
    .map((s) => ({ ...s, count: all.filter((r) => r.status === s.value).length }))
    .filter((s) => s.count > 0 || s.value === status)

  return (
    <>
      <Alert>{state.error}</Alert>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Patient, office, service" />
        <FilterSelect label="Status" value={status} onChange={setStatus} allLabel="All" allCount={all.length} options={[{ value: 'OPEN', label: 'Open', count: all.filter((r) => r.open).length }, ...statuses]} />
        <FilterSelect label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} />
        {privateSteps?.length > 0 && <FilterSelect label="Private step" value={own} onChange={setOwn} options={privateSteps.map((s) => ({ value: s.id, label: s.name, count: all.filter((r) => r.privateStepId === s.id).length }))} />}
        <label className="inline-flex h-8 items-center gap-2 text-[13px] font-medium text-navy">
          <input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} />
          Needs attention ({all.filter((r) => r.attention).length})
        </label>
      </Toolbar>
      <DataTable
        rows={rows}
        loading={state.loading && !state.data}
        onRowClick={open}
        actions={(sel) => [
          sel.length === 1 && { label: 'Open', tone: 'primary', onClick: () => open(sel[0]) },
          sel.length === 1 && out && sel[0].open && !['DRAFT', 'FAX_FAILED', 'REPORT_RECEIVED'].includes(sel[0].status)
            && { label: 'Update status', onClick: () => steps.open('answer', sel[0]) },
          { label: 'Change owner', onClick: () => steps.open('owner', sel) },
          privateSteps?.length > 0 && sel.every((r) => r.open) && { label: 'Private step', onClick: () => steps.open('private', sel, { privateSteps }) },
          sel.length === 1 && sel[0].sourceFaxId && { label: 'View fax', onClick: () => openSourceFax(sel[0].sourceFaxId, toast) },
        ]}
        empty={all.length ? 'No referrals match.' : out ? 'No outgoing referrals yet. Create one to send a patient to a specialist.' : 'No incoming referrals yet. Log one, or create it from a received fax.'}
        tableKey={out ? 'referrals-outgoing' : 'referrals-incoming'}
        columnInfo={REF_COLUMN_INFO}
        defaultColumns={REF_DEFAULT_COLUMNS}
        columnTabs={REF_COLUMN_TABS}
        columns={[
          { key: 'receivedOn', label: out ? 'Created' : 'Received', nowrap: true, render: (r) => fmtDate(r.receivedOn) },
          {
            key: 'patientName',
            label: 'Patient',
            locked: true,
            render: (r) => (
              <Link onClick={(e) => e.stopPropagation()} to={`/app/crm/referrals/${r.id}`} className="font-semibold text-brand-700">
                {r.patientName}
              </Link>
            ),
          },
          {
            key: 'office',
            label: out ? 'Sent to' : 'Referred by',
            sortValue: officeOf,
            render: (r) => <div>{officeOf(r)}{doctorOf(r) && doctorOf(r) !== officeOf(r) && <p className="m-0 text-[12px] text-mist-600">{doctorOf(r)}</p>}</div>,
          },
          { key: 'serviceRequested', label: 'Service', render: (r) => r.serviceRequested || '—' },
          { key: 'priority', label: 'Priority', toneList: PRIORITIES, render: (r) => <EnumPill list={PRIORITIES} value={r.priority} /> },
          { key: 'status', label: 'Status', toneList: REFERRAL_STATUSES, sortValue: (r) => REFERRAL_STATUSES.findIndex((s) => s.value === r.status), render: (r) => <EnumPill list={REFERRAL_STATUSES} value={r.status} /> },
          { key: 'nextStep', label: 'Next step', render: (r) => <span className={r.attention ? 'font-semibold text-danger-600' : ''}>{r.nextStep}</span> },
          { key: 'appointmentAt', label: 'Appointment', nowrap: true, render: (r) => (r.appointmentAt ? fmtDateTime(r.appointmentAt) : '—') },
          { key: 'assignedName', label: 'Owner' },
          ...REF_MORE_COLUMNS,
        ]}
      />
      {steps.node}
    </>
  )
}

function PartnerDirectory({ state, editors, toast }) {
  const { user } = useAuth()
  const isAdmin = permissionsFor(user?.role).has('crmadmin')
  const [q, setQ] = useState('')
  const [type, setType] = useState('ALL')
  const [status, setStatus] = useState('ALL')
  const [toDelete, setToDelete] = useState(null)
  const needle = useDebounced(q).toLowerCase()
  const rows = (state.data || [])
    .filter((p) => type === 'ALL' || p.partnerType === type)
    .filter((p) => status === 'ALL' || p.relationshipStatus === status)
    .filter((p) => !needle || [p.name, p.specialty, p.contactName, p.npi, p.city].some((v) => v?.toLowerCase().includes(needle)))

  return (
    <>
      <Alert>{state.error}</Alert>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Name, specialty, NPI, city…" />
        <FilterSelect label="Type" value={type} onChange={setType} options={PARTNER_TYPES} />
        <FilterSelect label="Relationship" value={status} onChange={setStatus} options={PARTNER_STATUSES} />
      </Toolbar>
      <DataTable
        rows={rows}
        loading={state.loading}
        onRowClick={(p) => editors.open.partner(p)}
        empty="No referral partners yet. Add the physicians and facilities that send you patients."
        tableKey="referral-partners"
        columnInfo={PARTNER_COLUMN_INFO}
        defaultColumns={PARTNER_DEFAULT_COLUMNS}
        columnTabs={PARTNER_COLUMN_TABS}
        columns={[
          { key: 'name', label: 'Partner', locked: true, render: (p) => <div><b>{p.name}</b><p className="m-0 text-[12px] text-mist-500">{p.specialty || labelOf(PARTNER_TYPES, p.partnerType)}{p.npi ? ` · NPI ${p.npi}` : ''}</p>{p.onUtessa && <Pill tone="teal" className="mt-1">On Utessa</Pill>}</div> },
          { key: 'relationshipStatus', label: 'Relationship', render: (p) => <EnumPill list={PARTNER_STATUSES} value={p.relationshipStatus} /> },
          { key: 'contactName', label: 'Contact', render: (p) => <div>{p.contactName || '—'}<p className="m-0 text-[12px] text-mist-500">{p.phone || p.email || ''}</p></div> },
          { key: 'totalReferrals', label: 'Referrals', align: 'right', render: (p) => <span className="font-mono">{p.totalReferrals}</span> },
          { key: 'referralsLast90Days', label: 'Last 90d', align: 'right', render: (p) => <span className="font-mono">{p.referralsLast90Days}</span> },
          { key: 'openReferrals', label: 'Open', align: 'right', render: (p) => <span className="font-mono">{p.openReferrals}</span> },
          { key: 'patientsReferred', label: 'Patients', align: 'right', render: (p) => <span className="font-mono">{p.patientsReferred}</span> },
          { key: 'lastTouchAt', label: 'Last referral', nowrap: true, render: (p) => (p.lastTouchAt ? fmtRelative(p.lastTouchAt) : '—') },
          { key: 'ownerName', label: 'Owner' },
          ...PARTNER_MORE_COLUMNS,
        ]}
        actions={(sel) => [
          sel.length === 1 && { label: 'Open', tone: 'primary', onClick: () => editors.open.partner(sel[0]) },
          isAdmin && deleteAction(sel, {
            one: sel[0].name, many: 'partners', message: 'Referrals and patients keep their history but lose the link to this partner.',
            remove: (p) => crm.deletePartner(p.id),
            after: (r) => { toast(bulkResult('deleted', r), r.failed ? 'error' : undefined); state.reload() },
          }),
        ]}
      />
      <ConfirmModal
        open={Boolean(toDelete)}
        title={`Delete ${toDelete?.name}?`}
        message="Referrals and patients keep their history but lose the link to this partner."
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          await crm.deletePartner(toDelete.id)
          setToDelete(null)
          toast('Partner deleted')
          state.reload()
        }}
      />
    </>
  )
}
