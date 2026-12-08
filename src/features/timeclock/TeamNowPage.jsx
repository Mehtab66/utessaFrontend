import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Avatar, DataTable, FilterSelect, PageHeader, Pill, SearchInput, Toolbar } from '../crm/ui'
import { roleLabel } from '../../shared/security/roles'
import { tc } from './timeclockApi'
import { BREAK_LABEL, STATE, fmtClock, fmtMins, matchSearch } from './tcShared'

/** Live board: who's working, on break or out, with today's and this week's hours. Refreshes every 30 s. */
export default function TeamNowPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const [tz, setTz] = useState(undefined)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [fState, setFState] = useState('ALL')

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([tc.teamNow(), tc.settings()])
      setRows(r)
      setTz(s.timezone)
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load the team.')
    }
  }, [])
  useEffect(() => {
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [load])

  const counts = useMemo(() => {
    const c = { IN: 0, BREAK: 0, OUT: 0, long: 0, off: 0, late: 0 }
    ;(rows || []).forEach((r) => { c[r.state] += 1; if (r.longShift) c.long += 1; if (r.timeOffToday) c.off += 1; if (r.lateMinutes > 0) c.late += 1 })
    return c
  }, [rows])

  const order = { IN: 0, BREAK: 1, OUT: 2 }
  const visible = useMemo(() => (rows || [])
    .filter((r) => matchSearch(q, [r.name, (r.roleName || roleLabel(r.role)), STATE[r.state]?.label, r.timeOffToday, r.longShift ? 'missed clock-out' : null]))
    .filter((r) => fState === 'ALL' || (fState === 'off' ? r.timeOffToday : fState === 'long' ? r.longShift : fState === 'late' ? r.lateMinutes > 0 : r.state === fState))
    .sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name)), [rows, q, fState]) // eslint-disable-line react-hooks/exhaustive-deps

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
      key: 'state',
      label: 'Status',
      sortValue: (r) => order[r.state],
      render: (r) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <Pill tone={STATE[r.state].tone} dot>{r.state === 'BREAK' && r.breakType ? BREAK_LABEL[r.breakType] : STATE[r.state].label}</Pill>
          {r.notIn && <Pill tone="red">Not in · {fmtMins(r.lateMinutes)} late</Pill>}
          {!r.notIn && r.lateMinutes > 0 && <Pill tone="amber">Late {fmtMins(r.lateMinutes)}</Pill>}
          {r.longShift && <Pill tone="red">Over 12h — missed clock-out?</Pill>}
          {r.timeOffToday && <Pill tone="ink">{r.timeOffToday}</Pill>}
        </span>
      ),
    },
    {
      key: 'scheduled',
      label: 'Scheduled today',
      nowrap: true,
      sortValue: (r) => r.scheduledStart || '',
      render: (r) => (r.scheduledStart ? `${fmtClock(r.scheduledStart, tz)} – ${fmtClock(r.scheduledEnd, tz)}` : <span className="text-mist-400">—</span>),
    },
    {
      key: 'since',
      label: 'Since',
      nowrap: true,
      render: (r) => (r.since ? `${r.state === 'OUT' ? 'Left ' : ''}${fmtClock(r.since, tz)}` : '—'),
    },
    { key: 'todayMinutes', label: 'Today', align: 'right', render: (r) => <span className="font-mono">{fmtMins(r.todayMinutes)}</span> },
    { key: 'weekMinutes', label: 'This week', align: 'right', render: (r) => <span className="font-mono">{fmtMins(r.weekMinutes)}</span> },
  ]

  return (
    <div>
      <PageHeader title="Who's working" subtitle="Updates every 30 seconds. Click someone to open their timesheet." />
      <Alert>{error}</Alert>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search name, role, status…" />
        <FilterSelect
          label="Status"
          value={fState}
          onChange={setFState}
          allLabel="Everyone"
          allCount={(rows || []).length}
          options={[
            { value: 'IN', label: 'Working now', count: counts.IN },
            { value: 'BREAK', label: 'On break', count: counts.BREAK },
            { value: 'OUT', label: 'Clocked out', count: counts.OUT },
            { value: 'late', label: 'Late or not in', count: counts.late },
            { value: 'off', label: 'Off today (time off)', count: counts.off },
            { value: 'long', label: 'Possible missed clock-out', count: counts.long },
          ]}
        />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={visible.map((r) => ({ ...r, id: r.userId }))}
        loading={!rows && !error}
        empty={rows?.length ? 'Nobody matches this search or this filter.' : 'No team members yet.'}
        onRowClick={(r) => navigate(`/app/timeclock/timesheet?user=${r.userId}`)}
      />
    </div>
  )
}
