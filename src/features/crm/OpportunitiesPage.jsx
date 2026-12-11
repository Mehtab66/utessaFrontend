import { useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { OPEN_OPP_STAGES, OPP_STAGES, PRIORITIES, crm, labelOf } from './crmApi'
import { useCrmEditors } from './CrmEditors'
import { Composer } from './PatientDetailPage'
import OpportunityActivityTracker from './OpportunityActivityTracker'
import { RecordMeetings } from '../calendar/RecordMeetings'
import { AreaChart, Donut, STAGE_GROUPS, SegmentGauge, StackedBars, StatTile } from './OpportunityCharts'
import {
  Alert, BarList, Button, Card, ConfirmModal, DataTable, DetailGrid, EnumPill, FilterSelect, Loading, PageHeader,
  PromptModal, SearchInput, Segmented, StagePath, Timeline, Toolbar, fmtDate, fmtDateTime, fmtMoney, useAsync,
  useCrmRefs, useDebounced, useToast, AppLink,
} from './ui'

/** Small icon and one-line description for each column in the + list. */
const OPP_COLUMN_INFO = {
  name: ['text', 'Name, links to the opportunity'],
  patientName: ['person', 'Patient or lead it is for'],
  serviceLine: ['text', 'Service being offered'],
  stage: ['status', 'Step in the pipeline'],
  priority: ['status', 'High, normal or low'],
  estimatedValue: ['number', 'Expected revenue'],
  probability: ['number', 'Chance it is won'],
  expectedCloseDate: ['date', 'Expected decision date'],
  ownerName: ['person', 'Team member who owns it'],
}

export default function OpportunitiesPage() {
  const navigate = useNavigate()
  const [toastNode, toast] = useToast()
  const { team } = useCrmRefs()
  const [view, setView] = useState('board')
  const [q, setQ] = useState('')
  const [stage, setStage] = useState('ALL')
  const [owner, setOwner] = useState('ALL')
  const [lostFor, setLostFor] = useState(null)
  const debouncedQ = useDebounced(q)
  const { data, loading, error, reload } = useAsync(
    () => crm.opportunities({ stage, ownerUserId: owner, q: debouncedQ }),
    [stage, owner, debouncedQ],
  )
  const rows = data || []
  const editors = useCrmEditors({ toast, onSaved: () => reload() })

  async function move(o, next, lostReason) {
    if (next === 'LOST' && !lostReason) {
      setLostFor(o)
      return
    }
    try {
      await crm.opportunityStage(o.id, { stage: next, lostReason: lostReason || null })
      toast(`${o.name} → ${labelOf(OPP_STAGES, next)}`)
      reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <div>
      <PageHeader
        title="Opportunities"
        subtitle="Service-line and treatment pipeline — from first inquiry to consult, treatment plan and acceptance."
        actions={<Button onClick={() => editors.open.opportunity()}><Icon name="plus" /> New opportunity</Button>}
      />
      <Alert>{error}</Alert>

      <Toolbar right={<Segmented value={view} onChange={setView} options={[{ value: 'board', label: 'Board' }, { value: 'table', label: 'Table' }, { value: 'report', label: 'Report' }]} />}>
        <SearchInput value={q} onChange={setQ} placeholder="Opportunity, service line, patient…" />
        <FilterSelect label="Stage" value={stage} onChange={setStage} options={OPP_STAGES} />
        <FilterSelect label="Owner" value={owner} onChange={setOwner} allLabel="Anyone" options={team.map((m) => ({ value: m.userId, label: m.fullName }))} />
      </Toolbar>

      {view === 'report' ? (
        loading && !data ? <Loading /> : <OpportunityReport rows={rows} />
      ) : view === 'table' ? (
        <DataTable
          rows={rows}
          loading={loading}
          onRowClick={(o) => navigate(`/app/crm/opportunities/${o.id}`)}
          empty="No opportunities yet. Create one from a lead or the call desk."
          tableKey="opportunities"
          columnInfo={OPP_COLUMN_INFO}
          defaultColumns={OPP_DEFAULT_COLUMNS}
          columnTabs={OPP_COLUMN_TABS}
          columns={[
            { key: 'name', label: 'Opportunity', locked: true, render: (o) => <b>{o.name}</b> },
            { key: 'patientName', label: 'Patient / lead', render: (o) => <AppLink onClick={(e) => e.stopPropagation()} className="text-brand-700" to={`/app/crm/patients/${o.patientId}`}>{o.patientName}</AppLink> },
            { key: 'serviceLine', label: 'Service line' },
            { key: 'stage', label: 'Stage', render: (o) => <EnumPill list={OPP_STAGES} value={o.stage} />, sortValue: (o) => OPP_STAGES.findIndex((s) => s.value === o.stage) },
            { key: 'priority', label: 'Priority', toneList: PRIORITIES, render: (o) => <EnumPill list={PRIORITIES} value={o.priority} /> },
            { key: 'estimatedValue', label: 'Value', align: 'right', render: (o) => fmtMoney(o.estimatedValue), sortValue: (o) => Number(o.estimatedValue) || 0 },
            { key: 'probability', label: 'Prob.', align: 'right', render: (o) => (o.probability != null ? `${o.probability}%` : '—') },
            { key: 'expectedCloseDate', label: 'Decision', nowrap: true, render: (o) => fmtDate(o.expectedCloseDate) },
            { key: 'ownerName', label: 'Owner' },
            ...OPP_MORE_COLUMNS,
          ]}
        />
      ) : loading ? <Loading /> : (
        <div className="grid grid-flow-col auto-cols-[minmax(230px,1fr)] gap-3 overflow-x-auto pb-2">
          {OPP_STAGES.map((s) => (
            <StageColumn key={s.value} stage={s} items={rows.filter((o) => o.stage === s.value)} onOpen={(o) => navigate(`/app/crm/opportunities/${o.id}`)} onDrop={move} />
          ))}
        </div>
      )}

      <PromptModal
        open={Boolean(lostFor)}
        title="Why was this opportunity lost?"
        label="Reason"
        required
        options={['Chose another provider', 'Cost / coverage', 'Not medically appropriate', 'Patient declined treatment', 'No response', 'Other']}
        onClose={() => setLostFor(null)}
        onConfirm={async (reason) => {
          await move(lostFor, 'LOST', reason)
          setLostFor(null)
        }}
      />
      {editors.node}
      {toastNode}
    </div>
  )
}

const valueOf = (o) => Number(o.estimatedValue) || 0

const OPP_DEFAULT_COLUMNS = ['name', 'patientName', 'serviceLine', 'stage', 'priority', 'estimatedValue', 'probability', 'expectedCloseDate', 'ownerName']
const OPP_COLUMN_TABS = [
  { key: 'details', label: 'Opportunity details', caption: 'Stage, value, owner and dates' },
  { key: 'more', label: 'Patient & outcome', caption: 'Patient contact, provider and why it closed' },
]
/** Extra columns owners and admins can add with the + at the end of the column titles. */
const OPP_MORE_COLUMNS = [
  { key: 'providerName', label: 'Provider', desc: 'Provider for this opportunity', type: 'person' },
  { key: 'weighted', label: 'Weighted value', desc: 'Value × probability', type: 'number', align: 'right', render: (o) => (o.estimatedValue != null && o.probability != null ? fmtMoney(valueOf(o) * o.probability / 100) : null), sortValue: (o) => valueOf(o) * (o.probability || 0) },
  { key: 'createdAt', label: 'Created', desc: 'Date it was created', type: 'date', nowrap: true, render: (o) => fmtDate(o.createdAt) },
  { key: 'updatedAt', label: 'Updated', desc: 'Last change', type: 'date', nowrap: true, render: (o) => fmtDate(o.updatedAt) },
  { key: 'patientPhone', label: 'Patient phone', desc: 'Phone of the patient or lead', type: 'phone', tab: 'more', nowrap: true },
  { key: 'patientLifecycle', label: 'Lead or patient', desc: 'Whether they are a lead or a patient', type: 'status', tab: 'more', render: (o) => (o.patientLifecycle === 'PATIENT' ? 'Patient' : o.patientLifecycle === 'LEAD' ? 'Lead' : o.patientLifecycle) },
  { key: 'closedAt', label: 'Closed', desc: 'Date it was won or lost', type: 'date', tab: 'more', nowrap: true, render: (o) => fmtDate(o.closedAt) },
  { key: 'lostReason', label: 'Lost reason', desc: 'Why it was lost', tab: 'more' },
]

/** Report view: pipeline analytics in the shared Card, with charts from OpportunityCharts. */
function OpportunityReport({ rows }) {
  const open = rows.filter((o) => OPEN_OPP_STAGES.includes(o.stage))
  const won = rows.filter((o) => o.stage === 'WON')
  const lost = rows.filter((o) => o.stage === 'LOST')
  const weightedOf = (o) => valueOf(o) * ((o.probability ?? 0) / 100)
  const openValue = open.reduce((s, o) => s + valueOf(o), 0)
  const weighted = open.reduce((s, o) => s + weightedOf(o), 0)
  const wonValue = won.reduce((s, o) => s + valueOf(o), 0)
  const winRate = won.length + lost.length ? Math.round((won.length * 100) / (won.length + lost.length)) : 0

  const sumBy = (list, keyOf) => {
    const m = new Map()
    list.forEach((o) => { const k = keyOf(o); if (k) m.set(k, (m.get(k) || 0) + valueOf(o)) })
    return [...m.entries()].sort((x, y) => y[1] - x[1]).map(([label, value]) => ({ label, value }))
  }
  const byOwner = sumBy(open, (o) => o.ownerName || 'Unassigned')
  const byService = sumBy(open, (o) => o.serviceLine || 'No service line')

  // months that have a decision date (latest 8), used by the trends and month charts
  const monthKeys = [...new Set(rows.map((o) => o.expectedCloseDate?.slice(0, 7)).filter(Boolean))].sort().slice(-8)
  const monthLabel = (k) => new Date(`${k}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
  const inMonth = (list, k, fn) => list.filter((o) => o.expectedCloseDate?.startsWith(k)).reduce((t, o) => t + fn(o), 0)
  const trend = (list, fn) => monthKeys.map((k) => inMonth(list, k, fn))
  const forecast = monthKeys.map((k) => ({ label: monthLabel(k), value: Math.round(inMonth(open, k, weightedOf)) }))
  const perMonth = monthKeys.map((k) => ({
    label: monthLabel(k),
    values: Object.fromEntries(STAGE_GROUPS.map((g) => [g.key, rows.filter((o) => o.expectedCloseDate?.startsWith(k) && g.stages.includes(o.stage)).length])),
  }))
  const stageMix = STAGE_GROUPS.map((g) => ({ label: g.label, color: g.color, value: rows.filter((o) => g.stages.includes(o.stage)).length }))
  const opps = (n, kind) => `${n} ${kind} ${n === 1 ? 'opportunity' : 'opportunities'}`

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Total won" value={fmtMoney(wonValue)} note={opps(won.length, 'won')} trend={trend(won, valueOf)} color="#12805C" />
        <StatTile label="Open pipeline" value={fmtMoney(openValue)} note={opps(open.length, 'open')} trend={trend(open, valueOf)} color="#1E8E94" />
        <StatTile label="Likely to close" value={fmtMoney(weighted)} note="Value × probability" trend={trend(open, weightedOf)} color="#575DAE" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Win rate" subtitle="Share of decided opportunities that were won">
          <SegmentGauge
            value={winRate}
            caption="win rate"
            stats={[
              { label: 'Won', value: won.length, color: '#12805C' },
              { label: 'Lost', value: lost.length, color: '#C4321F' },
              { label: 'Still open', value: open.length },
            ]}
          />
        </Card>
        <Card title="Stage distribution" subtitle="Opportunities by stage">
          <Donut slices={stageMix} centerLabel="opportunities" />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Forecast per month" subtitle="Likely value of open opportunities by decision month">
          <AreaChart points={forecast} format={fmtMoney} />
        </Card>
        <Card title="Opportunities per month" subtitle="By decision month and stage">
          <StackedBars columns={perMonth} series={STAGE_GROUPS} />
        </Card>
      </div>

      <OpportunityActivityTracker rows={rows} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Open pipeline by owner">
          <BarList rows={byOwner} format={fmtMoney} />
        </Card>
        <Card title="Open pipeline by service line">
          <BarList rows={byService} color="#3BC4CA" format={fmtMoney} />
        </Card>
      </div>
    </div>
  )
}

function StageColumn({ stage, items, onOpen, onDrop }) {
  const total = items.reduce((s, o) => s + (Number(o.estimatedValue) || 0), 0)
  return (
    <div
      className="flex min-h-[380px] flex-col rounded-[5px] border border-mist-200 bg-mist-25"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const raw = e.dataTransfer.getData('application/json')
        if (!raw) return
        const o = JSON.parse(raw)
        if (o.stage !== stage.value) onDrop(o, stage.value)
      }}
    >
      <div className="border-b border-mist-200 px-3 py-2.5">
        <div className="flex items-center justify-between">
          <EnumPill list={OPP_STAGES} value={stage.value} />
          <span className="font-mono text-[12px] font-semibold text-mist-500">{items.length}</span>
        </div>
        <p className="m-0 mt-1 font-mono text-[12px] text-mist-700">{fmtMoney(total)}</p>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-2">
        {items.map((o) => (
          <button
            key={o.id}
            type="button"
            draggable
            onDragStart={(e) => e.dataTransfer.setData('application/json', JSON.stringify(o))}
            onClick={() => onOpen(o)}
            className="rounded-[5px] border border-mist-200 bg-white p-2.5 text-left transition hover:border-brand-200"
          >
            <p className="m-0 text-[13px] font-semibold text-navy">{o.name}</p>
            <p className="m-0 mt-0.5 text-[12px] text-mist-500">{o.patientName}</p>
            <div className="mt-1.5 flex items-center justify-between text-[12px]">
              <span className="font-mono font-semibold text-navy">{fmtMoney(o.estimatedValue)}</span>
              <span className="text-mist-500">{o.ownerName || 'Unassigned'}</span>
            </div>
          </button>
        ))}
        {items.length === 0 && <p className="m-0 px-1 py-4 text-center text-[12px] text-mist-500">Drag cards here</p>}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Opportunity detail
   ═══════════════════════════════════════════════════════════════════════ */
export function OpportunityDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [toastNode, toast] = useToast()
  const [lostOpen, setLostOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const opp = useAsync(() => crm.opportunity(id), [id])
  const timeline = useAsync(() => crm.opportunityTimeline(id), [id])
  const appts = useAsync(
    () => (opp.data?.patientId ? crm.appointments({ patientId: opp.data.patientId }) : Promise.resolve([])),
    [opp.data?.patientId],
  )
  const editors = useCrmEditors({ toast, onSaved: () => Promise.all([opp.reload(), timeline.reload(), appts.reload()]) })
  const o = opp.data

  if (opp.loading && !o) return <Loading />
  if (opp.error && !o) return <Alert>{opp.error}</Alert>
  if (!o) return null

  async function setStage(stage, lostReason) {
    if (stage === 'LOST' && !lostReason) {
      setLostOpen(true)
      return
    }
    try {
      await crm.opportunityStage(o.id, { stage, lostReason: lostReason || null })
      toast(`Stage → ${labelOf(OPP_STAGES, stage)}`)
      await Promise.all([opp.reload(), timeline.reload()])
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const linkedAppts = (appts.data || []).filter((a) => a.opportunityId === o.id)

  return (
    <div className="space-y-4">
      <Link to="/app/crm/opportunities" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-700"><Icon name="arrowLeft" className="h-3.5 w-3.5" /> Opportunities</Link>
      <section className="rounded-[5px] border border-mist-200 bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="m-0 text-[12px] font-semibold text-mist-500">Opportunity</p>
            <h1 className="m-0 text-[24px] font-bold tracking-[-0.02em] text-navy">{o.name}</h1>
            <p className="m-0 mt-1 text-[13px] text-mist-700">
              <AppLink to={`/app/crm/patients/${o.patientId}`} className="font-semibold text-brand-700">{o.patientName}</AppLink>
              {o.serviceLine ? ` · ${o.serviceLine}` : ''}{o.providerName ? ` · ${o.providerName}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => editors.open.appointment(null, { patientId: o.patientId, __patientIdLabel: o.patientName, opportunityId: o.id, appointmentType: 'CONSULTATION' })}>Schedule consult</Button>
            <Button variant="secondary" onClick={() => editors.open.task(null, { patientId: o.patientId, __patientIdLabel: o.patientName, opportunityId: o.id, title: `Follow up on ${o.name}` })}>Add task</Button>
            <Button variant="secondary" onClick={() => editors.open.opportunity(o)}>Edit</Button>
            {o.stage !== 'WON' && <Button onClick={() => setStage('WON')}>Mark won</Button>}
            {o.stage !== 'LOST' && <Button variant="danger" onClick={() => setLostOpen(true)}>Mark lost</Button>}
          </div>
        </div>
        <div className="mt-4">
          <StagePath stages={OPP_STAGES} value={o.stage} onSelect={(s) => setStage(s)} />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
        <Card title="Activity" subtitle="Log calls, texts, emails, notes and meetings about this opportunity">
          <Composer
            patient={{ id: o.patientId }}
            opportunityId={o.id}
            onSaved={async () => {
              toast('Activity logged')
              await timeline.reload()
            }}
          />
          <div className="mt-4">
            <Timeline items={timeline.data} loading={timeline.loading} empty="No activity on this opportunity yet." />
          </div>
        </Card>
        <Card title="Meetings">
          <RecordMeetings
            kind="opportunity"
            id={o.id}
            link={{ patientId: o.patientId, patientName: o.patientName, opportunityId: o.id, opportunityName: o.name }}
            toast={toast}
            onChanged={() => timeline.reload()}
          />
        </Card>
        </div>
        <div className="space-y-4">
          <Card title="Details">
            <DetailGrid items={[
              ['Stage', <EnumPill key="s" list={OPP_STAGES} value={o.stage} />],
              ['Priority', <EnumPill key="p" list={PRIORITIES} value={o.priority} />],
              ['Estimated value', fmtMoney(o.estimatedValue)],
              ['Probability', o.probability != null ? `${o.probability}%` : null],
              ['Expected decision', fmtDate(o.expectedCloseDate)],
              ['Owner', o.ownerName],
              ['Closed', o.closedAt ? fmtDateTime(o.closedAt) : null],
              o.stage === 'LOST' ? ['Lost reason', o.lostReason] : null,
              ['Created', fmtDateTime(o.createdAt)],
            ]} />
            {o.notes && <p className="m-0 mt-3 whitespace-pre-line text-[13px] text-mist-700">{o.notes}</p>}
          </Card>
          <Card title="Linked appointments">
            {linkedAppts.length === 0 ? <p className="m-0 text-sm text-mist-500">None yet — schedule a consult to advance the stage automatically.</p> : (
              <ul className="m-0 list-none space-y-1.5 p-0 text-[13px]">
                {linkedAppts.map((a) => <li key={a.id}><b>{fmtDateTime(a.startsAt)}</b> · {a.title} · {a.status.toLowerCase().replace('_', ' ')}</li>)}
              </ul>
            )}
          </Card>
          <Button variant="danger" className="w-full" onClick={() => setConfirmDelete(true)}>Delete opportunity</Button>
        </div>
      </div>

      <PromptModal
        open={lostOpen}
        title="Why was this opportunity lost?"
        label="Reason"
        required
        options={['Chose another provider', 'Cost / coverage', 'Not medically appropriate', 'Patient declined treatment', 'No response', 'Other']}
        onClose={() => setLostOpen(false)}
        onConfirm={async (reason) => {
          await setStage('LOST', reason)
          setLostOpen(false)
        }}
      />
      <ConfirmModal
        open={confirmDelete}
        title="Delete this opportunity?"
        message="The opportunity is removed permanently. Activity already logged on the patient stays."
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await crm.deleteOpportunity(o.id)
          navigate('/app/crm/opportunities')
        }}
      />
      {editors.node}
      {toastNode}
    </div>
  )
}
