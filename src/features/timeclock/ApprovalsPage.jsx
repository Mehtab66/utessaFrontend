import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Avatar, Button, DataTable, FilterSelect, PageHeader, Pill, SearchInput, Toolbar, useToast } from '../crm/ui'
import { roleLabel } from '../../shared/security/roles'
import { useAuth } from '../../shared/auth/AuthContext'
import { tc } from './timeclockApi'
import { PeriodNav, SHEET_STATUS, SheetStatus, fmtDateTime, fmtMins, flagText, matchSearch, todayIn } from './tcShared'
import { FixesCard, PeriodBanner } from './PayrollAuto'

/** Every team member's timesheet for one pay period: review, approve (one by one or all submitted). */
export default function ApprovalsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const periodStart = params.get('period') || undefined
  const [data, setData] = useState(null)
  const [tz, setTz] = useState('UTC')
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, showToast] = useToast()

  const load = useCallback(async () => {
    try {
      const [d, s] = await Promise.all([tc.teamTimesheets(periodStart), tc.settings()])
      setData(d)
      setTz(s.timezone)
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load timesheets.')
    }
  }, [periodStart])
  useEffect(() => { load() }, [load])

  const rows = useMemo(() => {
    // Search: name, role, timesheet status (as shown) and "still clocked in"
    const list = (data?.rows || []).map((r) => ({ ...r, id: r.userId }))
      .filter((r) => matchSearch(q, [r.name, (r.roleName || roleLabel(r.role)), SHEET_STATUS[r.status]?.label, r.hasOpenEntry ? 'still clocked in' : null]))
    if (filter === 'submitted') return list.filter((r) => r.status === 'SUBMITTED')
    if (filter === 'open') return list.filter((r) => r.status === 'OPEN' || r.status === 'REJECTED')
    if (filter === 'approved') return list.filter((r) => r.status === 'APPROVED')
    return list
  }, [data, filter, q])

  const counts = useMemo(() => {
    const c = { SUBMITTED: 0, APPROVED: 0, OPEN: 0, REJECTED: 0, paid: 0, ot: 0 }
    ;(data?.rows || []).forEach((r) => { c[r.status] += 1; c.paid += r.totals.paidMinutes; c.ot += r.totals.overtimeMinutes })
    return c
  }, [data])

  const shownSubmitted = rows.filter((r) => r.status === 'SUBMITTED').length
  const narrowed = Boolean(q.trim()) || filter !== 'all'

  const goPeriod = (start) => {
    const next = new URLSearchParams(params)
    if (start) next.set('period', start)
    else next.delete('period')
    setParams(next)
  }

  // Approve every submitted timesheet you're allowed to approve (not your own unless you're the owner).
  async function approveAllSubmitted() {
    const isOwner = String(user?.role || '').toUpperCase() === 'OWNER'
    // Only the timesheets shown (a search or filter hides the rest), so nothing you can't see gets approved
    const targets = rows.filter((r) => r.status === 'SUBMITTED' && !r.hasOpenEntry && (isOwner || r.userId !== user?.userId))
    if (!targets.length) return
    setBusy(true)
    let ok = 0
    const failed = []
    for (const r of targets) {
      try {
        await tc.approve(r.userId, data.periodStart)
        ok += 1
      } catch (e) {
        failed.push(`${r.name}: ${e.message}`)
      }
    }
    setBusy(false)
    showToast(failed.length ? `Approved ${ok}. ${failed.length} couldn't be approved.` : `Approved ${ok} timesheet${ok === 1 ? '' : 's'}`, failed.length ? 'error' : 'ok')
    if (failed.length) setError(failed.join(' · '))
    load()
  }

  const today = todayIn(tz)
  const isCurrent = data && data.periodStart <= today && today <= data.periodEnd

  const columns = [
    {
      key: 'name',
      label: 'Person',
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
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <span className="flex flex-col items-start gap-0.5">
          <span className="flex flex-wrap gap-1.5">
            <SheetStatus status={r.status} />
            {r.hasOpenEntry && <Pill tone="amber">Still clocked in</Pill>}
          </span>
          {r.autoDecided && r.status === 'APPROVED' && <span className="text-[11.5px] text-mist-500">Approved automatically</span>}
          {r.submittedAt && r.status === 'SUBMITTED' && <span className="text-[11.5px] text-mist-500">{r.autoDecided ? 'Sent in automatically' : 'Submitted'} {fmtDateTime(r.submittedAt, tz)}</span>}
        </span>
      ),
    },
    { key: 'shifts', label: 'Shifts', align: 'right' },
    { key: 'regular', label: 'Regular', align: 'right', sortValue: (r) => r.totals.regularMinutes, render: (r) => <span className="font-mono">{fmtMins(r.totals.regularMinutes)}</span> },
    {
      key: 'overtime',
      label: 'Overtime',
      align: 'right',
      sortValue: (r) => r.totals.overtimeMinutes,
      render: (r) => (
        <span className="flex flex-col items-end">
          <span className={`font-mono ${r.totals.overtimeMinutes ? 'font-semibold text-sun-700' : ''}`}>{fmtMins(r.totals.overtimeMinutes)}</span>
          {r.totals.doubleTimeMinutes > 0 && <span className="text-[11.5px] font-semibold text-sun-700">+ {fmtMins(r.totals.doubleTimeMinutes)} double</span>}
        </span>
      ),
    },
    { key: 'pto', label: 'Time off', align: 'right', sortValue: (r) => r.totals.ptoMinutes, render: (r) => <span className="font-mono">{fmtMins(r.totals.ptoMinutes)}</span> },
    { key: 'paid', label: 'Total paid', align: 'right', sortValue: (r) => r.totals.paidMinutes, render: (r) => <span className="font-mono font-semibold">{fmtMins(r.totals.paidMinutes)}</span> },
    {
      key: 'flags',
      label: 'Needs a look',
      sortValue: (r) => (r.issues?.length || 0) * 100 + r.flags?.late + r.flags?.leftEarly + r.flags?.breakOver,
      render: (r) => {
        // Approved timesheets: nothing left to look at. Otherwise the reasons it wasn't approved automatically first.
        if (r.status === 'APPROVED') return <span className="text-mist-400">—</span>
        const other = flagText({ ...r.flags, autoClosed: 0, noShow: 0, mealWaived: 0 })
        if (!r.issues?.length && !other) return <span className="text-mist-400">—</span>
        return (
          <span className="flex flex-col gap-0.5 text-[12.5px] font-semibold text-sun-700">
            {r.issues?.map((x) => <span key={x}>{x}</span>)}
            {other && <span className="font-normal text-mist-600">{other}</span>}
          </span>
        )
      },
    },
    {
      key: 'open',
      label: '',
      locked: true,
      end: true,
      sortable: false,
      align: 'right',
      render: (r) => <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); navigate(`/app/timeclock/timesheet?user=${r.userId}&period=${data.periodStart}`) }}>Review</Button>,
    },
  ]

  return (
    <div>
      {toast}
      <PageHeader
        title="Timesheet approvals"
        subtitle="After each pay period, timesheets with nothing to check are approved on their own. The rest wait here with the reason."
        actions={data && (
          <PeriodNav start={data.periodStart} end={data.periodEnd} prev={data.previousStart} next={data.nextStart} onChange={goPeriod} isCurrent={isCurrent} onToday={() => goPeriod(null)} />
        )}
      />
      <Alert>{error}</Alert>
      {data && (
        <PeriodBanner closed={data.closed} periodStart={data.periodStart} periodEnd={data.periodEnd} tz={tz}
          canClose={data.rows.some((r) => r.shifts > 0) && data.rows.every((r) => r.status === 'APPROVED' || (r.shifts === 0 && !r.totals.ptoMinutes))}
          onChanged={(msg) => { showToast(msg); load() }} />
      )}
      <FixesCard
        fixes={data?.fixes}
        tz={tz}
        title="Time fixes waiting"
        subtitle="People asked to fix their time. Tick one to approve or deny it. Fixes that match the schedule are applied on their own."
        onDone={(msg, failed) => { showToast(msg, failed ? 'error' : 'ok'); load() }}
      />
      <Toolbar
        right={(
          <Button onClick={approveAllSubmitted} disabled={busy || !shownSubmitted}>
            {busy ? 'Approving…' : narrowed ? `Approve ${shownSubmitted} shown` : 'Approve all submitted'}
          </Button>
        )}
      >
        <SearchInput value={q} onChange={setQ} placeholder="Search name, role, status…" />
        <FilterSelect
          label="Status"
          value={filter === 'all' ? 'ALL' : filter}
          onChange={(v) => setFilter(v === 'ALL' ? 'all' : v)}
          allLabel="Everyone"
          allCount={data?.rows?.length ?? 0}
          options={[
            { value: 'submitted', label: 'Waiting for approval', count: counts.SUBMITTED },
            { value: 'approved', label: 'Approved', count: counts.APPROVED },
            { value: 'open', label: 'Not submitted or sent back', count: counts.OPEN + counts.REJECTED },
          ]}
        />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        loading={!data && !error}
        empty={q.trim() ? 'Nobody matches this search or this filter.' : 'Nobody matches this filter.'}
        onRowClick={(r) => navigate(`/app/timeclock/timesheet?user=${r.userId}&period=${data.periodStart}`)}
      />
    </div>
  )
}
