import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { canOpen } from '../../shared/security/roles'
import { REFERRAL_STATUSES, crm } from './crmApi'
import {
  Alert, AppLink, BarList, Button, Card, DataTable, EnumPill, FilterSelect, Kpi, Loading, PageHeader, Pill, Tabs, Toolbar, fmtDate, useAsync,
} from './ui'

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ago = (days) => { const d = new Date(); d.setDate(d.getDate() - days); return d }

/** Today, or the server's date when it is already tomorrow there, so this evening's referrals are counted. */
function today() {
  const here = iso(new Date())
  const server = new Date().toISOString().slice(0, 10)
  return server > here ? server : here
}

const PERIODS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'year', label: 'This year' },
  { value: '365', label: 'Last 12 months' },
  { value: 'last-year', label: 'Last year' },
]
function rangeOf(period) {
  const year = new Date().getFullYear()
  if (period === 'year') return { from: `${year}-01-01`, to: today() }
  if (period === 'last-year') return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` }
  return { from: iso(ago(Number(period) - 1)), to: today() }
}

const IN_GROUPS = [
  { value: 'office', label: 'Office' },
  { value: 'doctor', label: 'Referring doctor' },
  { value: 'service', label: 'Service' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'how', label: 'How it arrived' },
]
const OUT_GROUPS = [
  { value: 'office', label: 'Specialist’s office' },
  { value: 'service', label: 'Service' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'doctor', label: 'Our doctor' },
]

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '—')
const share = (part, whole) => (whole ? part / whole : -1)
const days = (n) => (n == null ? '—' : n)
const before = (l) => `${l.previous} in the same time before`
const monthLabel = (m) => new Date(`${m}-01T12:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

/** Saves the lines as a file for Excel. It never has patient names. */
function download(name, columns, rows) {
  const cell = (v) => {
    const s = v == null ? '' : String(v)
    const safe = /^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s // a name must not run as a formula
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const csv = [columns.map(([label]) => label), ...rows.map((r) => columns.map(([, get]) => get(r)))].map((line) => line.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Who sends patients, where we send them, who was lost, and what outreach brought. */
export default function ReferralReportsPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const withOutreach = canOpen(user?.role, user?.accessServices, 'leads')
  const tabs = [
    { value: 'sources', label: 'Who sends us patients' },
    { value: 'sent', label: 'Where we send patients' },
    { value: 'lost', label: 'Lost patients' },
    withOutreach && { value: 'outreach', label: 'Outreach results' },
  ].filter(Boolean)
  const tab = tabs.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'sources'
  const period = PERIODS.some((p) => p.value === params.get('period')) ? params.get('period') : '90'
  const range = rangeOf(period)
  const { data, loading, error } = useAsync(() => crm.referralReport(range), [range.from, range.to])
  const go = (next) => setParams({ tab, period, ...next }, { replace: true })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Referral reports"
        subtitle={`Referrals from ${fmtDate(range.from)} to ${fmtDate(range.to)}, and what happened to them until today.`}
        actions={<FilterSelect label="Time" value={period} allLabel={null} onChange={(v) => go({ period: v })} options={PERIODS} />}
      />
      <Tabs value={tab} onChange={(v) => go({ tab: v })} tabs={tabs} />
      <Alert>{error}</Alert>
      {tab !== 'outreach' && loading && !data && <Loading />}
      {data && tab === 'sources' && <Incoming data={data} />}
      {data && tab === 'sent' && <Outgoing data={data} />}
      {data && tab === 'lost' && <Lost rows={data.lost} />}
      {tab === 'outreach' && <Outreach range={range} />}
    </div>
  )
}

/** The lines of one side, grouped the way you choose. */
function Lines({ groups, data, columns, file, empty, months }) {
  const [group, setGroup] = useState(groups[0].value)
  const rows = data[group]
  const label = groups.find((g) => g.value === group).label
  const all = [{ key: 'label', label, render: (l) => <span className={l.id ? 'font-semibold' : 'text-mist-600'}>{l.label}</span>, csv: (l) => l.label }, ...columns]
  return (
    <>
      <div>
        <Toolbar right={<Button size="sm" variant="secondary" disabled={!rows.length} onClick={() => download(`${file}-by-${group}.csv`, all.map((c) => [c.file || c.label, c.csv]), rows)}>Download for Excel</Button>}>
          <FilterSelect label="Group by" value={group} allLabel={null} onChange={setGroup} options={groups} />
        </Toolbar>
        <DataTable rows={rows} columns={all} empty={empty} />
      </div>
      <Card title="Last 12 months" subtitle="Referrals each month"><BarList rows={months} /></Card>
    </>
  )
}

const num = (key, label) => ({ key, label, align: 'right', csv: (l) => l[key] })
const rate = (key, label) => ({ key, label, align: 'right', sortValue: (l) => share(l[key], l.count), render: (l) => percent(l[key], l.count), file: `${label} (number)`, csv: (l) => l[key] })
const time = (key, label) => ({ key, label, align: 'right', render: (l) => days(l[key]), csv: (l) => l[key] })

function Incoming({ data }) {
  const all = data.received
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Received" value={all.count} tone="gray" hint={before(all)} />
        <Kpi label="Booked" value={percent(all.booked, all.count)} tone="gray" hint={`${all.booked} of ${all.count}`} />
        <Kpi label="Days until booked" value={days(all.scheduleDays)} tone="gray" hint="Average" />
        <Kpi label="Lost" value={percent(all.lost, all.count)} tone="gray" hint={`${all.lost} closed without a visit`} />
      </div>
      <Lines
        groups={IN_GROUPS}
        data={data.sources}
        file="referrals-received"
        empty="No referrals came in during this time."
        months={data.months.map((m) => ({ label: monthLabel(m.month), value: m.received }))}
        columns={[
          num('count', 'Received'), num('previous', 'Time before'), rate('booked', 'Booked'), rate('seen', 'Seen'), rate('lost', 'Lost'),
          time('replyDays', 'Days to answer'), time('scheduleDays', 'Days until booked'),
        ]}
      />
    </div>
  )
}

function Outgoing({ data }) {
  const all = data.sent
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Sent" value={all.count} tone="gray" hint={before(all)} />
        <Kpi label="Booked" value={percent(all.booked, all.count)} tone="gray" hint={`${all.booked} of ${all.count}`} />
        <Kpi label="Declined" value={percent(all.declined, all.count)} tone="gray" hint={`${all.declined} of ${all.count}`} />
        <Kpi label="Reports back" value={percent(all.reportsBack, all.seen)} tone="gray" hint={`${all.reportsBack} of ${all.seen} patients seen`} />
      </div>
      <Lines
        groups={OUT_GROUPS}
        data={data.destinations}
        file="referrals-sent"
        empty="No referrals were sent during this time."
        months={data.months.map((m) => ({ label: monthLabel(m.month), value: m.sent }))}
        columns={[
          num('count', 'Sent'), num('previous', 'Time before'), rate('booked', 'Booked'), rate('declined', 'Declined'), rate('lost', 'Lost'),
          { key: 'reportsBack', label: 'Reports back', align: 'right', sortValue: (l) => share(l.reportsBack, l.seen), render: (l) => (l.seen ? `${l.reportsBack} of ${l.seen}` : '—'), csv: (l) => l.reportsBack },
          time('replyDays', 'Days to answer'), time('scheduleDays', 'Days until booked'),
        ]}
      />
    </div>
  )
}

function Lost({ rows: all }) {
  const [show, setShow] = useState('ALL')
  const [side, setSide] = useState('ALL')
  const rows = useMemo(() => all
    .filter((r) => show === 'ALL' || r.open === (show === 'OPEN'))
    .filter((r) => side === 'ALL' || r.direction === side), [all, show, side])
  const reasons = Object.entries(rows.reduce((n, r) => ({ ...n, [r.reason]: (n[r.reason] || 0) + 1 }), {}))
    .map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
  return (
    <div className="space-y-4">
      <div>
        <Toolbar>
          <FilterSelect label="Show" value={show} onChange={setShow} options={[{ value: 'OPEN', label: 'Can still be saved' }, { value: 'LOST', label: 'Lost' }]} />
          <FilterSelect label="Referrals" value={side} onChange={setSide} options={[{ value: 'INBOUND', label: 'Incoming' }, { value: 'OUTBOUND', label: 'Outgoing' }]} />
        </Toolbar>
        <DataTable
          rows={rows}
          empty={all.length ? 'No patients match.' : 'No lost patients in this time.'}
          columns={[
            { key: 'patientName', label: 'Patient', render: (r) => <AppLink to={`/app/crm/referrals/${r.id}`} className="font-semibold text-brand-700">{r.patientName}</AppLink> },
            { key: 'open', label: 'Result', nowrap: true, render: (r) => <Pill tone={r.open ? 'amber' : 'gray'}>{r.open ? 'Can still be saved' : 'Lost'}</Pill> },
            { key: 'reason', label: 'Reason' },
            { key: 'office', label: 'Office', render: (r) => `${r.direction === 'OUTBOUND' ? 'To' : 'From'} ${r.office}` },
            { key: 'service', label: 'Service' },
            { key: 'status', label: 'Status', toneList: REFERRAL_STATUSES, render: (r) => <EnumPill list={REFERRAL_STATUSES} value={r.status} /> },
            { key: 'since', label: 'Since', nowrap: true, render: (r) => (r.since ? fmtDate(r.since) : '—') },
            { key: 'nextStep', label: 'Next step', render: (r) => (r.open ? r.nextStep : '—') },
          ]}
        />
      </div>
      <Card title="Reasons"><BarList rows={reasons} /></Card>
    </div>
  )
}

function Outreach({ range }) {
  const { data, loading, error } = useAsync(() => crm.referralOutreach(range), [range.from, range.to])
  const rows = data || []
  const after = (o) => (o.after == null ? '—' : `${o.after}${o.daysAfter < 90 ? ` in ${o.daysAfter} ${o.daysAfter === 1 ? 'day' : 'days'}` : ''}`)
  const columns = [
    { key: 'name', label: 'Provider', render: (o) => <div><b>{o.name}</b>{o.organizationName && <p className="m-0 text-[12px] text-mist-600">{o.organizationName}</p>}</div>, csv: (o) => o.name },
    { key: 'ownerName', label: 'Owner', csv: (o) => o.ownerName },
    num('visits', 'Visits'),
    num('otherContacts', 'Calls and others'),
    { key: 'firstContact', label: 'First contact', nowrap: true, render: (o) => fmtDate(o.firstContact), csv: (o) => o.firstContact },
    { key: 'lastContact', label: 'Last contact', nowrap: true, render: (o) => fmtDate(o.lastContact), csv: (o) => o.lastContact },
    { ...num('before', '90 days before') },
    { key: 'after', label: '90 days after', align: 'right', nowrap: true, render: after, csv: (o) => o.after },
    { ...num('booked', 'Booked after') },
  ]
  return (
    <div>
      <Alert>{error}</Alert>
      <Toolbar right={<Button size="sm" variant="secondary" disabled={!rows.length} onClick={() => download('outreach-results.csv', [...columns.map((c) => [c.label, c.csv]), ['Days counted after', (o) => o.daysAfter]], rows)}>Download for Excel</Button>}>
        <p className="m-0 max-w-[720px] text-[13px] text-mist-700">Referrals from each provider before and after your first contact in this time. More referrals after a visit does not prove that the visit was the reason.</p>
      </Toolbar>
      <DataTable rows={rows} loading={loading && !data} columns={columns} empty="No visits or calls in this time. Log them on the Provider outreach page in Marketing." />
      {rows.some((o) => o.after == null) && (
        <p className="m-0 mt-3 text-[13px] text-mist-700">A dash means Utessa can’t match the provider to referrals. Add the NPI, or make the provider a referral partner, on the Provider outreach page.</p>
      )}
    </div>
  )
}
