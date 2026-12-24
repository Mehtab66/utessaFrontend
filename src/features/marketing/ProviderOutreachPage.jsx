import { useEffect, useState } from 'react'
import dueClass from '../../shared/ui/dueClass'
import { useNavigate } from 'react-router-dom'
import {
  Alert, AppLink, Button, DataTable, DetailGrid, FilterSelect, FormModal, PageHeader, SearchInput, Segmented, SidePanel, Toolbar,
  bulkResult, deleteAction, fmtDate, fmtDateTime, useAsync, useCanOpen, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { mkt } from './marketingApi'
import { INPUT, LABEL } from './mktShared'

export const STAGES = [
  { value: 'NEW', label: 'New', tone: 'blue' },
  { value: 'CONTACTED', label: 'Contacted', tone: 'teal' },
  { value: 'MEETING', label: 'Meeting set', tone: 'teal' },
  { value: 'REFERRING', label: 'Referring', tone: 'green' },
  { value: 'NOT_INTERESTED', label: 'Not interested', tone: 'red' },
]
const stage = (v) => STAGES.find((s) => s.value === v) || STAGES[0]
const partnerUrl = (id) => `/app/crm/referrals?tab=partners&partner=${id}`
const KINDS = [['CALL', 'Call'], ['EMAIL', 'Email'], ['VISIT', 'Visit'], ['FAX', 'Fax'], ['NOTE', 'Note']]

const FIELDS = (members) => [
  {
    title: 'Provider',
    fields: [
      { name: 'name', label: 'Name *', required: true },
      { name: 'credential', label: 'Credential', placeholder: 'MD, DO, NP…' },
      { name: 'specialty', label: 'Specialty' },
      { name: 'organizationName', label: 'Practice / organization' },
      { name: 'npi', label: 'NPI number', placeholder: '10 digits' },
      { name: 'stage', label: 'Stage', type: 'select', noEmpty: true, options: STAGES.map((s) => ({ value: s.value, label: s.label })) },
    ],
  },
  {
    title: 'Contact',
    fields: [
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'fax', label: 'Fax', type: 'tel' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'street', label: 'Street' },
      { name: 'city', label: 'City' },
      { name: 'state', label: 'State' },
      { name: 'zip', label: 'ZIP' },
    ],
  },
  {
    title: 'Next step',
    fields: [
      { name: 'ownerUserId', label: 'Owner', type: 'select', options: members.map((m) => ({ value: m.userId, label: m.name })) },
      { name: 'nextStepDate', label: 'Due', type: 'date' },
      { name: 'nextStep', label: 'Next step', span: 2, placeholder: 'Drop off referral pads' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
]

/** Referring providers the practice is building relationships with. */
export default function ProviderOutreachPage() {
  const navigate = useNavigate()
  const canSearch = useCanOpen()('/app/cms-search')
  const { data, loading, error, reload } = useAsync(() => mkt.providerLeads(), [])
  const [members, setMembers] = useState([])
  const [q, setQ] = useState('')
  const [st, setSt] = useState('OPEN')
  const [editing, setEditing] = useState(null)
  const [open, setOpen] = useState(null)
  const [toast, showToast] = useToast()
  useEffect(() => { mkt.members().then(setMembers).catch(() => {}) }, [])

  const today = new Date().toLocaleDateString('en-CA') // yyyy-mm-dd in the browser's zone
  const rows = (data || []).filter((l) => (st === 'ALL' || (st === 'OPEN' ? ['NEW', 'CONTACTED', 'MEETING'].includes(l.stage) : l.stage === st))
    && (!q || `${l.name} ${l.organizationName || ''} ${l.specialty || ''} ${l.city || ''}`.toLowerCase().includes(q.toLowerCase())))

  const columns = [
    { key: 'name', label: 'Provider', locked: true, render: (l) => <span><b>{l.name}</b>{l.credential && <span className="text-mist-500">, {l.credential}</span>}<span className="block text-[12px] text-mist-500">{l.organizationName || ''}</span></span> },
    { key: 'specialty', label: 'Specialty' },
    { key: 'city', label: 'Location', render: (l) => [l.city, l.state].filter(Boolean).join(', ') || '—' },
    { key: 'stage', label: 'Stage', tone: (l) => stage(l.stage).tone, render: (l) => stage(l.stage).label },
    { key: 'ownerName', label: 'Owner' },
    { key: 'nextStep', label: 'Next step', render: (l) => (l.nextStep ? <span>{l.nextStep}{l.nextStepDate && <span className={`block text-[12px] ${dueClass(l.nextStepDate, l.nextStepDate < today, 'text-mist-500')}`}>{fmtDate(l.nextStepDate)}</span>}</span> : '—') },
    { key: 'lastTouchAt', label: 'Last contact', render: (l) => fmtDate(l.lastTouchAt) || '—' },
  ]

  const counts = Object.fromEntries(STAGES.map((s) => [s.value, (data || []).filter((l) => l.stage === s.value).length]))
  return (
    <div>
      {toast}
      <PageHeader
        title="Provider outreach"
        subtitle="Doctors and clinics who could refer patients to you. Log each call or visit, and turn them into referral partners when referrals start."
        count={data ? `${data.length}` : null}
        actions={<>
          <Button variant="secondary" onClick={() => setEditing({ stage: 'NEW' })}><Icon name="plus" className="h-4 w-4" /> Add by hand</Button>
          {canSearch && <Button onClick={() => navigate('/app/cms-search')}><Icon name="search" className="h-4 w-4" /> Find providers</Button>}
        </>}
      />
      <Alert>{error}</Alert>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search name, practice, specialty, city…" />
        <FilterSelect
          label="Stage"
          value={st}
          onChange={setSt}
          allLabel="All stages"
          options={[{ value: 'OPEN', label: 'Open (not yet referring)' }, ...STAGES.map((s) => ({ value: s.value, label: s.label, count: counts[s.value] }))]}
        />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        empty={data?.length ? 'No providers match.' : 'No providers yet. Use “Find providers” to list, for example, every cardiologist in your city.'}
        onRowClick={(l) => setOpen(l.id)}
        actions={(sel) => [
          sel.length === 1 && { label: 'Edit', onClick: () => setEditing(sel[0]) },
          sel.length === 1 && !sel[0].referralPartnerId && {
            label: 'Make referral partner', tone: 'primary',
            onClick: async () => {
              try {
                const lead = await mkt.convertProvider(sel[0].id)
                // Stays longer than other messages, so there is time to click the link
                showToast(<>Added to referral partners. <AppLink to={partnerUrl(lead.referralPartnerId)} fallback="hide" className="ml-1 text-white underline">Open partner</AppLink></>, 'ok', 10000)
                reload()
              } catch (e) { showToast(e.message, 'error') }
            },
          },
          deleteAction(sel, {
            one: 'provider', many: 'providers', message: 'Their contact log is removed too.',
            remove: (l) => mkt.deleteProviderLead(l.id),
            after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : 'ok'); reload() },
          }),
        ]}
      />
      <FormModal
        open={Boolean(editing)}
        title={editing?.id ? 'Edit provider' : 'Add provider'}
        sections={FIELDS(members)}
        initial={editing || {}}
        onClose={() => setEditing(null)}
        onSubmit={async (v) => {
          await mkt.saveProviderLead(editing.id, { ...v, ownerUserId: v.ownerUserId || null, nextStepDate: v.nextStepDate || null })
          setEditing(null)
          showToast('Saved.')
          reload()
        }}
      />
      <ProviderPanel id={open} onClose={() => setOpen(null)} onChanged={reload} onEdit={(l) => setEditing(l)} />
    </div>
  )
}

function ProviderPanel({ id, onClose, onChanged, onEdit }) {
  const [data, setData] = useState(null)
  const [kind, setKind] = useState('CALL')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { if (id) { setData(null); setError(''); mkt.providerLead(id).then(setData).catch((e) => setError(e.message)) } }, [id])
  const l = data?.lead
  return (
    <SidePanel open={Boolean(id)} title={l?.name || 'Provider'} subtitle={l ? [l.credential, l.specialty, l.organizationName].filter(Boolean).join(' · ') : ''} onClose={onClose}
      footer={l && <Button variant="secondary" onClick={() => onEdit(l)}>Edit details</Button>}>
      <Alert>{error}</Alert>
      {l && (
        <div className="space-y-5">
          <DetailGrid items={[
            ['Stage', stage(l.stage).label],
            ['Owner', l.ownerName],
            ['Phone', l.phone],
            ['Fax', l.fax],
            ['Email', l.email],
            ['Address', [l.street, l.city, l.state, l.zip].filter(Boolean).join(', ')],
            ['NPI', l.npi],
            ['Next step', l.nextStep ? `${l.nextStep}${l.nextStepDate ? ` (due ${fmtDate(l.nextStepDate)})` : ''}` : ''],
            l.referralPartnerId && ['Referral partner', <AppLink key="rp" to={partnerUrl(l.referralPartnerId)} className="text-brand-700 underline">Open partner</AppLink>],
          ]} />
          {l.notes && <p className="m-0 whitespace-pre-wrap rounded-[5px] bg-mist-25 p-3 text-[13px]">{l.notes}</p>}
          <div className="rounded-[5px] border border-mist-200 p-3">
            <p className={`${LABEL} m-0 mb-2`}>Log contact</p>
            <Segmented options={KINDS.map(([v, lab]) => ({ value: v, label: lab }))} value={kind} onChange={setKind} />
            <textarea className={INPUT} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened?" />
            <div className="mt-2 flex justify-end">
              <Button size="sm" onClick={async () => {
                try { setData(await mkt.touch(id, kind, note)); setNote(''); onChanged() } catch (e) { setError(e.message) }
              }}>Save</Button>
            </div>
          </div>
          <div>
            <h3 className="m-0 mb-2 text-[13px] font-semibold text-ink-950">Contact log</h3>
            {data.touches.length === 0 && <p className="m-0 text-[13px] text-mist-500">No contact logged yet.</p>}
            <ol className="m-0 list-none space-y-2 p-0">
              {data.touches.map((t) => (
                <li key={t.id} className="rounded-[5px] border border-mist-200 px-3 py-2 text-[13px]">
                  <div className="flex justify-between"><b>{KINDS.find((k) => k[0] === t.kind)?.[1]}</b><span className="text-[12px] text-mist-500">{fmtDateTime(t.createdAt)} · {t.actorName}</span></div>
                  {t.note && <p className="m-0 mt-0.5 text-mist-700">{t.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </SidePanel>
  )
}
