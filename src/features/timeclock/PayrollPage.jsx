import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Avatar, Button, DataTable, PageHeader, Pill, SearchInput, Tabs, Toolbar, useToast } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { roleLabel } from '../../shared/security/roles'
import { tc } from './timeclockApi'
import { SHEET_STATUS, SheetStatus, addDays, flagText, fmtHours, fmtMins, fmtPay, fmtRange, matchSearch } from './tcShared'
import { PAYROLL_FORMATS, PayrollIdModal, PayrollRulesTab, PeriodBanner } from './PayrollAuto'

/** Small icon and one-line description for each column in the + list. */
const PAYROLL_COLUMN_INFO = {
  name: ['person', 'Name and role'],
  regularMinutes: ['number', 'Regular hours, in decimal'],
  overtimeMinutes: ['number', 'Overtime hours, in decimal'],
  ptoMinutes: ['number', 'Paid time off, in decimal'],
  paidMinutes: ['number', 'Regular + overtime + double time + time off'],
  shifts: ['number', 'Number of shifts worked'],
  timesheetStatus: ['status', 'Approved, waiting or not sent'],
  hourlyRate: ['number', 'Hourly pay rate'],
  grossPay: ['number', 'Regular + overtime + time off pay'],
}

const INPUT = 'h-8 rounded-lg border border-mist-200 bg-white px-2.5 text-[13px] outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-400/15'

/** Payroll: the pay period export, and the rules that run payroll on their own. */
export default function PayrollPage() {
  const [tab, setTab] = useState('period')
  const [tz, setTz] = useState('UTC')
  useEffect(() => { tc.settings().then((s) => setTz(s.timezone)).catch(() => {}) }, [])
  return (
    <div>
      <PageHeader
        title="Payroll"
        subtitle="Hours in decimal and gross pay, ready for your payroll provider. Overtime follows your time clock settings."
      />
      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'period', label: 'Pay period' }, { value: 'auto', label: 'Automation' }]} />
      </div>
      {tab === 'period' ? <PayrollExport tz={tz} /> : <PayrollRulesTab tz={tz} />}
    </div>
  )
}

/** Hours per person for a pay period (or any range up to 62 days), with a file for the payroll provider. */
function PayrollExport({ tz }) {
  const navigate = useNavigate()
  const [format, setFormat] = useState('')
  const [idFor, setIdFor] = useState(null)
  const [range, setRange] = useState({ from: '', to: '' })
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [q, setQ] = useState('')
  const [toast, showToast] = useToast()

  const load = useCallback(async (from, to) => {
    setLoading(true)
    try {
      const d = await tc.payroll(from || undefined, to || undefined)
      setData(d)
      setFormat((f) => f || d.format || 'GENERIC')
      setRange({ from: d.from, to: d.to })
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load payroll.')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { load() }, [load])

  // Step a whole pay period back or forward (when the range is a pay period).
  async function shiftPeriod(dir) {
    if (!data) return
    const anchor = dir < 0 ? addDays(data.from, -1) : addDays(data.to, 1)
    try {
      const d = await tc.payroll(anchor, undefined)
      // The server snaps a lone "from" to the pay period that contains it.
      setData(d)
      setRange({ from: d.from, to: d.to })
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }

  async function downloadCsv() {
    setDownloading(true)
    try {
      const res = await fetch(tc.payrollCsvUrl(data.from, data.to, format), { credentials: 'include', headers: { 'X-Requested-With': 'Utessa' } })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.message || 'Could not download the CSV.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `payroll-${format === 'GENERIC' ? '' : `${format.toLowerCase()}-`}${data.from}-to-${data.to}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast('Payroll file downloaded')
      if (data.closed && !data.closed.exportedAt) load(data.from, data.to)
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setDownloading(false)
    }
  }

  const unapproved = data?.payPeriod ? data.rows.filter((r) => r.timesheetStatus !== 'APPROVED').length : 0
  const missingRates = data ? data.rows.filter((r) => r.missingRate).length : 0
  const open = data ? data.rows.filter((r) => r.hasOpenEntry).length : 0

  // Search: name, role and timesheet status. While searching, the totals row adds up only the people shown.
  const shown = (data?.rows || []).filter((r) => matchSearch(q, [r.name, (r.roleName || roleLabel(r.role)), SHEET_STATUS[r.timesheetStatus]?.label, r.hasOpenEntry ? 'still clocked in' : null]))
  const searching = Boolean(q.trim())
  const sum = (k) => shown.reduce((s, r) => s + (r[k] || 0), 0)
  const t = !data ? null : searching
    ? { regularMinutes: sum('regularMinutes'), overtimeMinutes: sum('overtimeMinutes'), doubleTimeMinutes: sum('doubleTimeMinutes'), ptoMinutes: sum('ptoMinutes'), paidMinutes: sum('paidMinutes'), breakMinutes: sum('breakMinutes'), paidBreakMinutes: sum('paidBreakMinutes') }
    : data.totals
  const grossShown = !data ? 0 : searching ? shown.reduce((s, r) => s + Number(r.grossPay || 0), 0) : Number(data.grossPay || 0)

  const columns = [
    {
      key: 'name',
      label: 'Employee',
      locked: true,
      render: (r) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={r.name} size="sm" />
          <span>
            <span className="block font-semibold">{r.name}</span>
            <span className="block text-[12px] text-mist-500">{(r.roleName || roleLabel(r.role))}</span>
          </span>
        </span>
      ),
    },
    { key: 'regularMinutes', label: 'Regular', align: 'right', render: (r) => <span className="font-mono">{fmtHours(r.regularMinutes)}</span> },
    {
      key: 'overtimeMinutes', label: 'Overtime', align: 'right',
      render: (r) => (
        <span className="flex flex-col items-end">
          <span className={`font-mono ${r.overtimeMinutes ? 'font-semibold text-sun-700' : ''}`}>{fmtHours(r.overtimeMinutes)}</span>
          {r.doubleTimeMinutes > 0 && <span className="text-[11.5px] font-semibold text-sun-700">+ {fmtHours(r.doubleTimeMinutes)} double</span>}
        </span>
      ),
    },
    { key: 'ptoMinutes', label: 'Time off', align: 'right', render: (r) => <span className="font-mono">{fmtHours(r.ptoMinutes)}</span> },
    { key: 'paidMinutes', label: 'Total paid', align: 'right', render: (r) => <span className="font-mono font-semibold">{fmtHours(r.paidMinutes)}</span> },
    { key: 'shifts', label: 'Shifts', align: 'right' },
    {
      key: 'hourlyRate',
      label: 'Rate',
      align: 'right',
      sortValue: (r) => Number(r.hourlyRate || 0),
      render: (r) => (r.hourlyRate == null ? <span className="text-mist-400">—</span> : <span className="font-mono">{fmtPay(r.hourlyRate)}{r.otExempt ? <span className="ml-1 text-[11.5px] text-mist-500">exempt</span> : ''}</span>),
    },
    {
      key: 'grossPay',
      label: 'Gross pay',
      align: 'right',
      sortValue: (r) => Number(r.grossPay || 0),
      render: (r) => (r.missingRate ? <Pill tone="red">No pay rate</Pill> : <span className="font-mono font-semibold">{fmtPay(r.grossPay)}</span>),
    },
    ...(data?.payPeriod ? [{
      key: 'timesheetStatus',
      label: 'Timesheet',
      render: (r) => (
        <span className="flex flex-wrap gap-1.5">
          <SheetStatus status={r.timesheetStatus} />
          {r.hasOpenEntry && <Pill tone="amber">Still clocked in</Pill>}
        </span>
      ),
    }] : []),
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'role', label: 'Role', desc: 'Role in the practice', type: 'status', sortValue: (r) => r.roleName || roleLabel(r.role), render: (r) => r.roleName || roleLabel(r.role) },
    { key: 'email', label: 'Email', desc: 'Work email, for matching in payroll', type: 'email' },
    { key: 'regularPay', label: 'Regular pay', desc: 'Regular hours x rate', type: 'number', align: 'right', sortValue: (r) => Number(r.regularPay || 0), render: (r) => <span className="font-mono">{fmtPay(r.regularPay)}</span> },
    { key: 'overtimePay', label: 'Overtime pay', desc: `Overtime hours x rate x ${data?.otMultiplier ?? 1.5}`, type: 'number', align: 'right', sortValue: (r) => Number(r.overtimePay || 0), render: (r) => <span className="font-mono">{fmtPay(r.overtimePay)}</span> },
    { key: 'doubleTimeMinutes', label: 'Double time', desc: 'Hours past the daily double-time limit', type: 'number', align: 'right', render: (r) => <span className="font-mono">{fmtHours(r.doubleTimeMinutes)}</span> },
    { key: 'doubleTimePay', label: 'Double time pay', desc: `Double time hours x rate x ${data?.dtMultiplier ?? 2}`, type: 'number', align: 'right', sortValue: (r) => Number(r.doubleTimePay || 0), render: (r) => <span className="font-mono">{fmtPay(r.doubleTimePay)}</span> },
    { key: 'payrollId', label: 'Employee ID', desc: 'The ID your payroll provider uses', type: 'text', render: (r) => r.payrollId || <span className="text-mist-400">—</span> },
    { key: 'ptoPay', label: 'Time off pay', desc: 'Paid time off hours x rate', type: 'number', align: 'right', sortValue: (r) => Number(r.ptoPay || 0), render: (r) => <span className="font-mono">{fmtPay(r.ptoPay)}</span> },
    { key: 'holidayWorkedMinutes', label: 'Holiday hours worked', desc: 'Hours worked on company holidays', type: 'number', align: 'right', render: (r) => <span className="font-mono">{fmtHours(r.holidayWorkedMinutes)}</span> },
    { key: 'holidayPay', label: 'Holiday premium', desc: 'Extra pay for working on a company holiday (from the time off policy)', type: 'number', align: 'right', sortValue: (r) => Number(r.holidayPay || 0), render: (r) => <span className="font-mono">{fmtPay(r.holidayPay)}</span> },
    { key: 'breakMinutes', label: 'Unpaid breaks', desc: 'Meal breaks and long rest breaks (not paid)', type: 'number', align: 'right', render: (r) => <span className="font-mono">{fmtHours(r.breakMinutes)}</span> },
    { key: 'paidBreakMinutes', label: 'Paid breaks', desc: 'Rest breaks (inside worked hours)', type: 'number', align: 'right', render: (r) => <span className="font-mono">{fmtHours(r.paidBreakMinutes)}</span> },
    { key: 'flags', label: 'Needs a look', desc: 'Late, no-shows, automatic clock-outs, missed meal breaks', type: 'status', sortValue: (r) => flagText(r.flags), render: (r) => flagText(r.flags) || '—' },
    { key: 'clockedIn', label: 'Still clocked in', desc: 'Has a shift with no clock-out', type: 'status', render: (r) => (r.hasOpenEntry ? 'Yes' : 'No'), tone: (r) => (r.hasOpenEntry ? 'amber' : null) },
  ]

  return (
    <div>
      {toast}
      <Alert>{error}</Alert>

      <Toolbar>
        {data?.payPeriod && (
          <Button variant="secondary" size="sm" onClick={() => shiftPeriod(-1)} aria-label="Previous pay period"><Icon name="chevronLeft" className="h-4 w-4" /></Button>
        )}
        <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-mist-700">
          From <input type="date" className={INPUT} value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
        </label>
        <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-mist-700">
          To <input type="date" className={INPUT} value={range.to} min={range.from} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
        </label>
        <Button size="sm" variant="secondary" onClick={() => load(range.from, range.to)}>Show</Button>
        {data?.payPeriod && (
          <Button variant="secondary" size="sm" onClick={() => shiftPeriod(1)} aria-label="Next pay period"><Icon name="chevronRight" className="h-4 w-4" /></Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => load()}>Current pay period</Button>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => navigate('/app/timeclock/pay-rates')}>Pay rates</Button>
          <select aria-label="Payroll provider" className={INPUT} value={format} onChange={(e) => setFormat(e.target.value)}>
            {PAYROLL_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
          <Button size="sm" onClick={downloadCsv} disabled={!data || downloading || !data.rows.length}><Icon name="download" className="h-4 w-4" /> {downloading ? 'Preparing…' : q.trim() ? 'Download file (everyone)' : 'Download file'}</Button>
        </span>
      </Toolbar>

      {data && (
        <p className="m-0 mb-3 text-[13px] text-mist-600">
          {data.payPeriod ? 'Pay period' : 'Custom range'} {fmtRange(data.from, data.to)} · {data.rows.length} {data.rows.length === 1 ? 'person' : 'people'} with time
        </p>
      )}
      {data?.payPeriod && (
        <PeriodBanner closed={data.closed} periodStart={data.from} periodEnd={data.to} tz={tz} canClose
          onChanged={(msg) => { showToast(msg); load(data.from, data.to) }} />
      )}
      {unapproved > 0 && !data.closed && (
        <Alert tone="warn">{unapproved} timesheet{unapproved === 1 ? ' isn’t' : 's aren’t'} approved yet. Approve them before you run payroll so nobody&apos;s hours change afterwards.</Alert>
      )}
      {missingRates > 0 && (
        <Alert tone="warn">
          {missingRates} {missingRates === 1 ? 'person has' : 'people have'} no pay rate for some of these days, so their gross pay is missing.{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('/app/timeclock/pay-rates')}>Set pay rates</button>
        </Alert>
      )}
      {open > 0 && <Alert tone="warn">{open} {open === 1 ? 'person is' : 'people are'} still clocked in. Their open shift counts up to now.</Alert>}

      <div className="mb-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, role, timesheet status…" />
      </div>
      <DataTable
        columns={columns}
        tableKey="tc-payroll"
        columnInfo={PAYROLL_COLUMN_INFO}
        defaultColumns={['name', 'regularMinutes', 'overtimeMinutes', 'ptoMinutes', 'paidMinutes', 'shifts', 'hourlyRate', 'grossPay', 'timesheetStatus']}
        columnTabs={[{ key: 'details', label: 'Payroll', caption: 'Hours in decimal for each person' }]}
        rows={shown.map((r) => ({ ...r, id: r.userId }))}
        actions={(rows) => (rows.length === 1 ? [{ label: 'Set employee ID', onClick: () => setIdFor(rows[0]) }] : [])}
        loading={loading && !data}
        empty={searching && data?.rows.length ? 'Nobody matches this search.' : 'Nobody recorded time in this range.'}
        totals={t && shown.length > 0 && {
          name: searching
            ? `Total · ${shown.length} of ${data.rows.length} people`
            : `Total · ${data.rows.length} ${data.rows.length === 1 ? 'person' : 'people'}`,
          regularMinutes: <span className="font-mono">{fmtHours(t.regularMinutes)}</span>,
          overtimeMinutes: <span className={`font-mono ${t.overtimeMinutes ? 'text-sun-700' : ''}`}>{fmtHours(t.overtimeMinutes)}{t.doubleTimeMinutes ? ` + ${fmtHours(t.doubleTimeMinutes)}` : ''}</span>,
          doubleTimeMinutes: <span className="font-mono">{fmtHours(shown.reduce((s, r) => s + (r.doubleTimeMinutes || 0), 0))}</span>,
          ptoMinutes: <span className="font-mono">{fmtHours(t.ptoMinutes)}</span>,
          breakMinutes: <span className="font-mono">{fmtHours(t.breakMinutes)}</span>,
          paidBreakMinutes: <span className="font-mono">{fmtHours(t.paidBreakMinutes)}</span>,
          grossPay: <span className="font-mono text-brand-700">{fmtPay(grossShown)}</span>,
          paidMinutes: <span className="font-mono text-brand-700" title={fmtMins(t.paidMinutes)}>{fmtHours(t.paidMinutes)}</span>,
          shifts: shown.reduce((s, r) => s + (r.shifts || 0), 0),
        }}
      />
      <PayrollIdModal row={idFor} onClose={() => setIdFor(null)} onSaved={() => { setIdFor(null); showToast('Employee ID saved'); load(data.from, data.to) }} />
    </div>
  )
}
