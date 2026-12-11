import { useEffect, useMemo, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { permissionsFor } from '../../shared/security/roles'
import {
  OPEN_REFERRAL_STATUSES, PARTNER_STATUSES, PARTNER_TYPES, PRIORITIES, REFERRAL_STATUSES, crm, labelOf,
} from './crmApi'
import { dueCol } from '../operations/opsShared'
import { useCrmEditors } from './CrmEditors'
import { RecordMeetings } from '../calendar/RecordMeetings'
import {
  Alert, Button, ConfirmModal, DataTable, EnumPill, FilterSelect, PageHeader, Pill, PromptModal, SearchInput, SidePanel,
  Tabs, Toolbar, bulkResult, deleteAction, fmtDate, fmtRelative, useAsync, useCrmRefs, useDebounced, useToast,
} from './ui'
import Select from '../../shared/ui/Select'

/** Small icon and one-line description for each column in the + list. */
const REF_COLUMN_INFO = {
  receivedOn: ['date', 'Date the referral came in'],
  patientName: ['person', 'Patient, links to the record'],
  referralPartnerName: ['person', 'Partner or doctor who sent it'],
  serviceRequested: ['text', 'Service the patient needs'],
  priority: ['status', 'High, normal or low'],
  status: ['status', 'Where the referral is now'],
  insurancePayer: ['text', 'Payer and authorization number'],
  dueOn: ['date', 'Process by this date, red when late'],
  assignedName: ['person', 'Coordinator working it'],
  sourceFaxId: ['status', 'The fax it came from, if any'],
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
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'partners' ? 'partners' : 'queue'
  const [toastNode, toast] = useToast()
  const referrals = useAsync(() => crm.referrals(), [])
  const partners = useAsync(() => crm.partners(), [])
  const editors = useCrmEditors({ toast, onSaved: () => Promise.all([referrals.reload(), partners.reload()]) })

  const open = (referrals.data || []).filter((r) => OPEN_REFERRAL_STATUSES.includes(r.status))

  // ?open=<referralId> (e.g. from the fax inbox) opens that referral once the list has loaded
  const openId = params.get('open')
  useEffect(() => {
    if (!openId || !referrals.data) return
    const r = referrals.data.find((x) => x.id === openId)
    if (r) editors.open.referral(r)
    setParams((prev) => { const next = new URLSearchParams(prev); next.delete('open'); return next }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, referrals.data])

  return (
    <div>
      <PageHeader
        title="Referrals"
        subtitle="Inbound referral queue with insurance & authorization tracking, plus your referring-partner directory."
        actions={
          <>
            <Button variant="secondary" onClick={() => editors.open.partner()}><Icon name="plus" /> Partner</Button>
            <Button onClick={() => editors.open.referral()}><Icon name="plus" /> Log referral</Button>
          </>
        }
      />
      <Tabs
        value={tab}
        onChange={(v) => setParams(v === 'partners' ? { tab: 'partners' } : {})}
        tabs={[
          { value: 'queue', label: 'Referral queue', count: open.length },
          { value: 'partners', label: 'Referral partners', count: partners.data?.length },
        ]}
      />
      {tab === 'queue'
        ? <ReferralQueue state={referrals} editors={editors} toast={toast} />
        : <PartnerDirectory state={partners} editors={editors} toast={toast} />}
      {editors.node}
      {toastNode}
    </div>
  )
}

const REF_DEFAULT_COLUMNS = ['receivedOn', 'patientName', 'referralPartnerName', 'serviceRequested', 'priority', 'status', 'insurancePayer', 'dueOn', 'assignedName', 'sourceFaxId']
const REF_COLUMN_TABS = [
  { key: 'details', label: 'Referral details', caption: 'Who sent it, what for and who is working it' },
  { key: 'more', label: 'Clinical & authorization', caption: 'Providers, diagnosis codes and authorization' },
]
/** Extra columns owners and admins can add with the + at the end of the column titles. */
const REF_MORE_COLUMNS = [
  { key: 'direction', label: 'Direction', desc: 'Coming in or going out', type: 'status', render: (r) => ({ INBOUND: 'Inbound', OUTBOUND: 'Outbound' }[r.direction] || r.direction) },
  { key: 'patientPhone', label: 'Patient phone', desc: 'Phone of the patient', type: 'phone', nowrap: true },
  { key: 'createdAt', label: 'Logged', desc: 'When it was entered', type: 'date', nowrap: true, render: (r) => fmtRelative(r.createdAt) },
  { key: 'closedAt', label: 'Closed', desc: 'When it was closed', type: 'date', nowrap: true, render: (r) => (r.closedAt ? fmtDate(r.closedAt) : null) },
  { key: 'closedReason', label: 'Closed reason', desc: 'Why it was closed' },
  { key: 'referringProviderName', label: 'Referring provider', desc: 'Doctor who sent the patient', type: 'person', tab: 'more' },
  { key: 'referringProviderNpi', label: 'Referring NPI', desc: 'NPI of the referring provider', type: 'number', tab: 'more' },
  { key: 'referredToProvider', label: 'Referred to', desc: 'Provider who will see the patient', type: 'person', tab: 'more' },
  { key: 'reason', label: 'Reason', desc: 'Reason for the referral', tab: 'more' },
  { key: 'diagnosisCodes', label: 'Diagnosis codes', desc: 'ICD-10 codes', tab: 'more' },
  { key: 'authorizationNumber', label: 'Auth number', desc: 'Insurance authorization number', type: 'number', tab: 'more' },
  dueCol('authorizationExpiresOn', 'Auth expires', 'Turns amber 60 days before, red when expired', { tab: 'more' }),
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

function ReferralQueue({ state, editors, toast }) {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('OPEN')
  const [priority, setPriority] = useState('ALL')
  const [partner, setPartner] = useState('ALL')
  const [closing, setClosing] = useState(null)
  const [meetingsFor, setMeetingsFor] = useState(null)
  const { partners } = useCrmRefs()
  const needle = useDebounced(q).toLowerCase()

  const rows = useMemo(() => (state.data || [])
    .filter((r) => (status === 'ALL' ? true : status === 'OPEN' ? OPEN_REFERRAL_STATUSES.includes(r.status) : r.status === status))
    .filter((r) => priority === 'ALL' || r.priority === priority)
    .filter((r) => partner === 'ALL' || r.referralPartnerId === partner)
    .filter((r) => !needle || [r.patientName, r.referralPartnerName, r.referringProviderName, r.serviceRequested, r.diagnosisCodes]
      .some((v) => v?.toLowerCase().includes(needle))), [state.data, status, priority, partner, needle])

  async function changeStatus(r, next, closedReason) {
    if ((next === 'DECLINED' || next === 'CANCELLED') && closedReason === undefined) {
      setClosing({ r, next })
      return
    }
    try {
      await crm.referralStatus(r.id, { status: next, closedReason: closedReason || null })
      toast(`Referral → ${labelOf(REFERRAL_STATUSES, next)}`)
      state.reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <>
      <Alert>{state.error}</Alert>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Patient, partner, service, ICD-10…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} allLabel="All" options={[{ value: 'OPEN', label: 'Open queue' }, ...REFERRAL_STATUSES]} />
        <FilterSelect label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} />
        <FilterSelect label="Partner" value={partner} onChange={setPartner} allLabel="Any" options={partners.map((p) => ({ value: p.id, label: p.name }))} />
      </Toolbar>
      <DataTable
        rows={rows}
        loading={state.loading}
        onRowClick={(r) => editors.open.referral(r)}
        actions={(sel) => [
          sel.length === 1 && { label: 'Open', tone: 'primary', onClick: () => editors.open.referral(sel[0]) },
          sel.length === 1 && { label: 'Meetings', onClick: () => setMeetingsFor(sel[0]) },
        ]}
        empty="No referrals match. Log one when a fax, e-referral or call comes in."
        tableKey="referrals"
        columnInfo={REF_COLUMN_INFO}
        defaultColumns={REF_DEFAULT_COLUMNS}
        columnTabs={REF_COLUMN_TABS}
        columns={[
          { key: 'receivedOn', label: 'Received', locked: true, nowrap: true, render: (r) => fmtDate(r.receivedOn) },
          {
            key: 'patientName',
            label: 'Patient',
            render: (r) => (
              <Link onClick={(e) => e.stopPropagation()} to={`/app/crm/patients/${r.patientId}`} className="font-semibold text-brand-700">
                {r.patientName}
              </Link>
            ),
          },
          { key: 'referralPartnerName', label: 'Referred by', render: (r) => r.referralPartnerName || r.referringProviderName || '—' },
          { key: 'serviceRequested', label: 'Service', render: (r) => r.serviceRequested || '—' },
          { key: 'priority', label: 'Priority', toneList: PRIORITIES, render: (r) => <EnumPill list={PRIORITIES} value={r.priority} /> },
          {
            key: 'status',
            label: 'Status',
            sortValue: (r) => REFERRAL_STATUSES.findIndex((s) => s.value === r.status),
            render: (r) => (
              <Select
                value={r.status}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => changeStatus(r, e.target.value)}
                className="rounded-lg border border-mist-200 bg-white px-2 py-1 text-[12px] font-semibold text-navy"
                aria-label="Change referral status"
              >
                {REFERRAL_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            ),
          },
          { key: 'insurancePayer', label: 'Payer / auth', render: (r) => [r.insurancePayer, r.authorizationNumber && `#${r.authorizationNumber}`].filter(Boolean).join(' · ') || '—' },
          {
            key: 'dueOn',
            label: 'Process by',
            nowrap: true,
            render: (r) => (r.overdue ? <Pill tone="red">{fmtDate(r.dueOn)}</Pill> : fmtDate(r.dueOn)),
          },
          { key: 'assignedName', label: 'Coordinator' },
          {
            key: 'sourceFaxId',
            label: 'Fax',
            sortable: false,
            render: (r) => (r.sourceFaxId ? (
              <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); openFax(r.sourceFaxId, toast) }}>
                <Icon name="note" /> View fax
              </Button>
            ) : '—'),
          },
          ...REF_MORE_COLUMNS,
        ]}
      />
      <SidePanel
        open={Boolean(meetingsFor)}
        onClose={() => setMeetingsFor(null)}
        width="w-[640px]"
        title="Meetings"
        subtitle={meetingsFor ? `Referral · ${meetingsFor.patientName}${meetingsFor.serviceRequested ? ` · ${meetingsFor.serviceRequested}` : ''}` : null}
      >
        {meetingsFor && (
          <RecordMeetings
            key={meetingsFor.id}
            kind="referral"
            id={meetingsFor.id}
            link={{
              patientId: meetingsFor.patientId, patientName: meetingsFor.patientName, referralId: meetingsFor.id,
              referralLabel: `Referral${meetingsFor.serviceRequested ? ` · ${meetingsFor.serviceRequested}` : ''}${meetingsFor.referralPartnerName ? ` from ${meetingsFor.referralPartnerName}` : ''}`,
            }}
            toast={toast}
          />
        )}
      </SidePanel>
      <PromptModal
        open={Boolean(closing)}
        title={closing?.next === 'DECLINED' ? 'Decline referral' : 'Cancel referral'}
        label="Reason"
        required
        options={['Insurance not accepted', 'Authorization denied', 'Outside scope of practice', 'Patient declined', 'Unable to reach patient', 'Duplicate referral', 'Other']}
        onClose={() => setClosing(null)}
        onConfirm={async (reason) => {
          await changeStatus(closing.r, closing.next, reason)
          setClosing(null)
        }}
      />
    </>
  )
}

/** Opens a referral's original fax in a new tab (fetched with the session cookie). */
async function openFax(faxId, toast) {
  const win = window.open('', '_blank') // open first, so the browser doesn't treat it as a pop-up
  try {
    const url = await crm.faxDocumentBlob(faxId)
    if (win) win.location.href = url
    else window.location.assign(url)
  } catch (err) {
    win?.close()
    toast(err.message || 'The fax could not be opened.', 'error')
  }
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
          { key: 'name', label: 'Partner', locked: true, render: (p) => <div><b>{p.name}</b><p className="m-0 text-[12px] text-mist-500">{p.specialty || labelOf(PARTNER_TYPES, p.partnerType)}{p.npi ? ` · NPI ${p.npi}` : ''}</p></div> },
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
