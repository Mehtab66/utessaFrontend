import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../../shared/ui/Icon'
import { crm } from './crmApi'
import { useCrmEditors } from './CrmEditors'
import { Donut, SegmentGauge } from './OpportunityCharts'
import { Alert, Button, Card, Loading, PageHeader, fmtMoney, fmtTime, useAsync, useToast, AppLink } from './ui'

// nine lead statuses folded into five groups (validated palette order)
const LEAD_GROUPS = [
  { label: 'New', color: '#575DAE', keys: ['NEW'] },
  { label: 'Working', color: '#22A8AF', keys: ['ATTEMPTING_CONTACT', 'CONTACTED', 'QUALIFIED'] },
  { label: 'Booked', color: '#D69508', keys: ['APPOINTMENT_SCHEDULED', 'SHOWED'] },
  { label: 'Converted', color: '#12805C', keys: ['CONVERTED'] },
  { label: 'Lost', color: '#C4321F', keys: ['LOST', 'NOT_QUALIFIED'] },
]

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const money = (v) => `$${compact.format(Number(v || 0))}`
const count = (v) => compact.format(Number(v || 0))
const isMoney = (metric) => metric === 'REVENUE_WON'
const fmtT = (t, v) => (isMoney(t.metric) ? money(v) : count(v))
const periodDays = (t) => (new Date(t.periodEnd) - new Date(t.periodStart)) / 86400000

export default function CrmDashboardPage() {
  const navigate = useNavigate()
  const [toastNode, toast] = useToast()
  const { data, loading, error, reload } = useAsync(() => crm.dashboard(), [])
  const targets = useAsync(() => crm.targets().catch(() => []), [])
  const editors = useCrmEditors({ toast, onSaved: () => reload() })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard"
        actions={
          <>
            <Button variant="secondary" onClick={() => editors.open.referral(null, { direction: 'OUTBOUND' })}><Icon name="plus" /> New referral</Button>
            <Button onClick={() => editors.open.patient()}><Icon name="plus" /> New lead</Button>
          </>
        }
      />
      <Alert>{error}</Alert>
      {loading && !data && <Loading />}
      {data?.kpis && <Dashboard data={data} k={data.kpis} targets={targets.data || []} onOpen={navigate} />}
      {editors.node}
      {toastNode}
    </div>
  )
}

function Dashboard({ data, k, targets, onOpen }) {
  const today = new Date().toISOString().slice(0, 10)
  const running = targets.filter((t) => !t.userId && t.periodStart <= today && t.periodEnd >= today)
  // long target (year/quarter) for the gauge, a month-long one for the bar; revenue first
  const byRevenue = (a, b) => Number(isMoney(b.metric)) - Number(isMoney(a.metric))
  const longTarget = running.filter((t) => periodDays(t) > 35).sort(byRevenue)[0]
  const monthTarget = running.filter((t) => periodDays(t) <= 35).sort(byRevenue)[0]

  const funnel = data.leadFunnel || []
  const leadSlices = LEAD_GROUPS.map((g) => ({ label: g.label, color: g.color, value: funnel.filter((r) => g.keys.includes(r.key)).reduce((t, r) => t + r.count, 0) }))

  return (
    <>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Lead status">
          <Donut slices={leadSlices} centerLabel="leads" />
        </Card>
        <Card title="New leads by month">
          <MonthBars rows={data.trend || []} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.75fr)]">
        <Card title={longTarget?.periodLabel ? `${longTarget.periodLabel} target` : 'Annual target'}>
          {longTarget ? (
            <SegmentGauge
              value={Math.min(100, longTarget.percent)}
              caption=""
              stats={[
                { label: 'Actual', value: fmtT(longTarget, longTarget.achieved) },
                { label: 'Target', value: fmtT(longTarget, longTarget.targetValue) },
              ]}
            />
          ) : <NoTarget />}
        </Card>

        <Card title="Monthly target">
          {monthTarget ? <TargetBar t={monthTarget} /> : <NoTarget />}
        </Card>

        <div className="grid gap-4">
          <BigNumber title="Won this month" value={fmtMoney(k.wonValueThisMonth)} />
          <BigNumber title="Open pipeline" value={fmtMoney(k.openPipelineValue)} />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Today">
          <div className="grid grid-cols-2 gap-y-5">
            <Small label="Appointments" value={k.appointmentsToday} onClick={() => onOpen('/app/crm/appointments')} />
            <Small label="Follow-ups" value={k.tasksDueToday} alert={k.tasksOverdue > 0} onClick={() => onOpen('/app/crm/tasks')} />
            <Small label="Calls" value={k.callsToday} onClick={() => onOpen('/app/crm/call-desk')} />
            <Small label="No-show rate" value={`${k.noShowRate}%`} alert={k.noShowRate > 15} onClick={() => onOpen('/app/crm/recalls')} />
          </div>
        </Card>

        <Card title="Upcoming visits">
          <ShortList
            empty="No upcoming visits."
            rows={(data.upcomingAppointments || []).slice(0, 4).map((a) => ({
              id: a.id, to: `/app/crm/patients/${a.patientId}`, name: a.patientName,
              right: `${new Date(a.startsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${fmtTime(a.startsAt)}`,
            }))}
          />
        </Card>

        <Card title="Follow-ups due">
          <ShortList
            empty="You’re caught up."
            rows={(data.dueTasks || []).slice(0, 4).map((t) => ({
              id: t.id, to: '/app/crm/tasks', name: t.patientName || t.title,
              right: t.overdue ? 'Overdue' : fmtTime(t.dueAt), alert: t.overdue,
            }))}
          />
        </Card>
      </div>
    </>
  )
}

function NoTarget() {
  return (
    <div className="py-12 text-center">
      <p className="m-0 text-[13px] text-mist-500">No target set</p>
      <AppLink fallback="hide" to="/app/crm/targets-quotas" className="mt-1 inline-block text-[13px] font-semibold text-brand-700">Set target</AppLink>
    </div>
  )
}

/** Monthly target: one bar on a 0 → target scale, then Actual / Target. */
function TargetBar({ t }) {
  const ticks = [0, 0.25, 0.5, 0.75, 1]
  return (
    <div className="flex h-full flex-col justify-center py-4">
      <div className="h-10 overflow-hidden rounded-[5px] bg-mist-100">
        <i className="block h-full rounded-[5px] bg-brand-600" style={{ width: `${Math.min(100, t.percent)}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-mist-500">
        {ticks.map((x) => <span key={x}>{fmtT(t, Number(t.targetValue) * x)}</span>)}
      </div>
      <div className="mt-8 grid grid-cols-2 text-center">
        <div>
          <div className="text-[11px] uppercase tracking-[0.05em] text-mist-500">Actual</div>
          <div className="text-[22px] font-semibold text-ink-950">{fmtT(t, t.achieved)}</div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-[0.05em] text-mist-500">Target</div>
          <div className="text-[22px] font-semibold text-ink-950">{fmtT(t, t.targetValue)}</div>
        </div>
      </div>
    </div>
  )
}

function BigNumber({ title, value }) {
  return (
    <Card title={title} bodyClassName="flex items-center justify-center py-8">
      <span className="text-[32px] font-semibold tracking-[-0.03em] text-ink-950">{value}</span>
    </Card>
  )
}

function Small({ label, value, alert, onClick }) {
  return (
    <button type="button" onClick={onClick} className="text-left">
      <span className={`block text-[26px] font-semibold leading-tight tracking-[-0.02em] ${alert ? 'text-danger-600' : 'text-ink-950'}`}>{value}</span>
      <span className="block text-[12.5px] text-mist-500">{label}</span>
    </button>
  )
}

function ShortList({ rows, empty }) {
  if (!rows.length) return <p className="m-0 py-6 text-center text-[13px] text-mist-500">{empty}</p>
  return (
    <ul className="m-0 list-none divide-y divide-mist-100 p-0">
      {rows.map((r) => (
        <li key={r.id}>
          <Link to={r.to} className="flex items-center justify-between gap-3 py-2.5 text-[13px] hover:text-brand-700">
            <span className="truncate font-semibold text-ink-950">{r.name}</span>
            <span className={`shrink-0 ${r.alert ? 'font-semibold text-danger-600' : 'text-mist-500'}`}>{r.right}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** New leads per month: one bar each, number on top. */
function MonthBars({ rows }) {
  const [hover, setHover] = useState(null)
  if (!rows.length) return <p className="m-0 py-12 text-center text-[13px] text-mist-500">No history yet.</p>
  const max = Math.max(1, ...rows.map((r) => r.leads || 0))
  return (
    <div className="flex h-[230px] items-end gap-4 border-b border-mist-100 pb-0" onMouseLeave={() => setHover(null)}>
      {rows.map((r, i) => (
        <div key={r.month} className="flex h-full flex-1 flex-col items-center justify-end" onMouseEnter={() => setHover(i)}>
          <span className="mb-1 text-[12px] font-semibold text-ink-950">{count(r.leads)}</span>
          <span
            className="w-full max-w-[56px] rounded-t-[5px] transition-colors"
            style={{ height: `${Math.max(r.leads ? 3 : 0, ((r.leads || 0) / max) * 80)}%`, background: hover === i || (hover == null && i === rows.length - 1) ? '#1E8E94' : '#A6E9ED' }}
          />
          <span className="mt-2 pb-1 text-[11.5px] text-mist-500">{r.month}</span>
        </div>
      ))}
    </div>
  )
}
