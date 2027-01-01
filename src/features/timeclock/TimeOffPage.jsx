import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, AppLink, Button, ConfirmModal, DataTable, Modal, PageHeader, Pill, SearchInput, Tabs, useToast } from '../crm/ui'
import TimeOffCalendar from './TimeOffCalendar'
import { earnText } from './TimeOffPoliciesPage'
import Icon from '../../shared/ui/Icon'
import { tc } from './timeclockApi'
import { PTO_STATUS, PTO_TYPES, addDays, fmtDateTime, fmtDay, matchSearch, ptoLabel, todayIn } from './tcShared'

const INPUT = 'mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

/** Time off: request it, track it; managers approve or deny the team's requests. */
export default function TimeOffPage() {
  const [settings, setSettings] = useState(null)
  const [tab, setTab] = useState('mine')
  const [mine, setMine] = useState(null)
  const [team, setTeam] = useState(null)
  const [balance, setBalance] = useState(null)
  const [teamBalances, setTeamBalances] = useState(null)
  const [adjusting, setAdjusting] = useState(null) // team balance row
  const [ledgerFor, setLedgerFor] = useState(null) // userId
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  const [deciding, setDeciding] = useState(null) // { request, approve }
  const [cancelling, setCancelling] = useState(null)
  const [q, setQ] = useState('')
  const [toast, showToast] = useToast()
  const manager = Boolean(settings?.manager)
  // An owner who doesn't track their own time only manages the team's requests.
  const ownTime = settings ? settings.tracksTime !== false : true
  const tz = settings?.timezone

  const load = useCallback(async () => {
    try {
      const s = await tc.settings()
      setSettings(s)
      if (s.tracksTime === false) setTab((t) => (t === 'mine' ? 'pending' : t))
      const [m, t, b, tb] = await Promise.all([
        tc.pto('mine'),
        s.manager ? tc.pto('team') : Promise.resolve(null),
        tc.balances(),
        s.manager ? tc.teamBalances() : Promise.resolve(null),
      ])
      setMine(m)
      setTeam(t)
      setBalance(b)
      setTeamBalances(tb)
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load time off.')
    }
  }, [])
  useEffect(() => { load() }, [load])

  const pending = useMemo(() => (team || []).filter((r) => r.status === 'PENDING'), [team])

  // Search the tab you're on: person, type, dates (as written or shown), hours, reason, status, who decided and their note
  const find = (list) => (list || []).filter((r) => matchSearch(q, [
    r.userName, ptoLabel(r.type), r.hours, r.reason, PTO_STATUS[r.status]?.label, r.decidedByName, r.decisionNote,
  ], [r.startDate, r.endDate]))
  const noMatch = (none) => (q.trim() ? 'No requests match this search.' : none)

  async function cancel(r) {
    try {
      await tc.cancelPto(r.id)
      showToast('Request cancelled')
      load()
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  const columns = (showName) => [
    ...(showName ? [{ key: 'userName', label: 'Person', locked: true, render: (r) => <span className="font-semibold">{r.userName}</span> }] : []),
    { key: 'type', label: 'Type', render: (r) => ptoLabel(r.type) },
    {
      key: 'startDate',
      label: 'Dates',
      nowrap: true,
      render: (r) => (r.startDate === r.endDate ? fmtDay(r.startDate) : `${fmtDay(r.startDate)} – ${fmtDay(r.endDate)}`),
    },
    { key: 'hours', label: 'Hours', align: 'right', sortValue: (r) => Number(r.hours), render: (r) => Number(r.hours).toFixed(2).replace(/\.00$/, '') },
    { key: 'reason', label: 'Reason', render: (r) => r.reason },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <span className="flex flex-col items-start gap-0.5">
          <Pill tone={PTO_STATUS[r.status].tone} dot>{PTO_STATUS[r.status].label}</Pill>
          {r.decidedByName === 'Automatic' && <span className="text-[11.5px] text-mist-500">automatically · {fmtDateTime(r.decidedAt, tz)}</span>}
          {r.decidedByName && r.decidedByName !== 'Automatic' && <span className="text-[11.5px] text-mist-500">by {r.decidedByName} · {fmtDateTime(r.decidedAt, tz)}</span>}
          {r.decisionNote && r.decidedByName !== 'Automatic' && <span className="text-[11.5px] text-mist-600">“{r.decisionNote}”</span>}
          {r.ruleNote && <span className="max-w-[260px] text-[11.5px] font-semibold text-sun-700">Over the daily limit: {r.ruleNote}</span>}
        </span>
      ),
    },
    {
      key: 'actions',
      label: '',
      locked: true,
      end: true,
      sortable: false,
      align: 'right',
      render: (r) => (
        <span className="flex justify-end gap-1.5">
          {r.canDecide && <Button size="sm" onClick={() => setDeciding({ request: r, approve: true })}>Approve</Button>}
          {r.canDecide && <Button size="sm" variant="danger" onClick={() => setDeciding({ request: r, approve: false })}>Deny</Button>}
          {r.canCancel && <Button size="sm" variant="secondary" onClick={() => setCancelling(r)}>Cancel request</Button>}
        </span>
      ),
    },
  ]

  return (
    <div>
      {toast}
      <PageHeader
        title="Time off"
        subtitle="Approved time off shows on timesheets and counts in payroll (except unpaid leave)."
        actions={ownTime ? <Button onClick={() => setAsking(true)}><Icon name="plus" className="h-4 w-4" /> Request time off</Button> : null}
      />
      <Alert>{error}</Alert>
      {balance && ownTime && <MyBalances balance={balance} />}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={manager ? [
          ...(ownTime ? [{ value: 'mine', label: 'My requests', count: mine?.length }] : []),
          { value: 'pending', label: 'To approve', count: pending.length },
          { value: 'team', label: 'All team requests', count: team?.length },
          { value: 'calendar', label: 'Calendar' },
          { value: 'balances', label: 'Balances', count: teamBalances?.length },
        ] : [
          { value: 'mine', label: 'My requests', count: mine?.length },
          { value: 'calendar', label: 'Calendar' },
        ]}
      />
      {tab === 'calendar' && <TimeOffCalendar tz={tz} />}
      <div className={`mb-3 ${tab === 'balances' || tab === 'calendar' ? 'hidden' : ''}`}>
        <SearchInput value={q} onChange={setQ} placeholder={tab === 'mine' ? 'Search type, dates, reason, status…' : 'Search person, type, dates, reason…'} />
      </div>
      {tab === 'mine' && (
        <DataTable columns={columns(false)} rows={find(mine)} loading={!mine && !error} empty={noMatch("You haven't requested any time off.")} />
      )}
      {tab === 'pending' && (
        <DataTable columns={columns(true)} rows={find(pending)} loading={!team && !error} empty={noMatch('Nothing waiting for approval.')} />
      )}
      {tab === 'team' && (
        <DataTable columns={columns(true)} rows={find(team)} loading={!team && !error} empty={noMatch('No time off requests yet.')} />
      )}
      {tab === 'balances' && (
        <>
          <div className="mb-3">
            <SearchInput value={q} onChange={setQ} placeholder="Search person, role or policy…" />
          </div>
          {!settings?.trackBalances && (
            <Alert tone="warn">
              Balances are shown but don&apos;t limit requests. Turn on &quot;Limit time off to the balance&quot; on{' '}
              <AppLink to="/app/timeclock/time-off-policies" className="font-semibold underline">Time off policies</AppLink>.
            </Alert>
          )}
          <DataTable
            columns={[
              { key: 'name', label: 'Person', locked: true, render: (r) => <span><span className="block font-semibold">{r.name}</span><span className="block text-[12px] text-mist-500">{r.roleName}</span></span> },
              {
                key: 'policyName', label: 'Policy',
                render: (r) => (
                  <span>
                    <span className="block">{r.policyName || '—'}</span>
                    <span className="block text-[12px] text-mist-500">{[r.employmentType, r.hireDate && `since ${fmtDay(r.hireDate, { month: 'short', year: 'numeric' })}`].filter(Boolean).join(' · ')}</span>
                  </span>
                ),
              },
              { key: 'pto', label: 'Paid time off left', align: 'right', sortValue: (r) => Number(r.pto.available), render: (r) => <BankCell bank={r.pto} /> },
              { key: 'sick', label: 'Sick time left', align: 'right', sortValue: (r) => Number(r.sick.available), render: (r) => <BankCell bank={r.sick} /> },
              {
                key: 'actions', label: '', locked: true, end: true, sortable: false, align: 'right',
                render: (r) => (
                  <span className="flex justify-end gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => setLedgerFor(r.userId)}>History</Button>
                    <Button size="sm" onClick={() => setAdjusting(r)}>Add or remove hours</Button>
                  </span>
                ),
              },
            ]}
            rows={(teamBalances || []).filter((r) => matchSearch(q, [r.name, r.roleName, r.policyName, r.employmentType])).map((r) => ({ ...r, id: r.userId }))}
            loading={!teamBalances && !error}
            empty="No team members yet."
          />
        </>
      )}
      <AdjustModal row={adjusting} onClose={() => setAdjusting(null)} onDone={() => { setAdjusting(null); showToast('Balance updated'); load() }} />
      <LedgerModal userId={ledgerFor} tz={tz} onClose={() => setLedgerFor(null)} />

      <RequestModal
        open={asking}
        tz={tz}
        balance={balance}
        onClose={() => setAsking(false)}
        onSaved={() => { setAsking(false); setTab('mine'); showToast('Request sent'); load() }}
      />
      <DecideModal
        state={deciding}
        onClose={() => setDeciding(null)}
        onDone={(msg) => { setDeciding(null); showToast(msg); load() }}
      />
      <ConfirmModal
        open={Boolean(cancelling)}
        title="Cancel this time off request?"
        message="The request will be marked cancelled. You can send a new request later if you still need the time off."
        confirmLabel="Cancel request"
        onClose={() => setCancelling(null)}
        onConfirm={async () => {
          await cancel(cancelling)
          setCancelling(null)
        }}
      />
    </div>
  )
}

const BANK_OF = { VACATION: 'PTO', PERSONAL: 'PTO', SICK: 'SICK' }
const KIND_LABEL = { ACCRUAL: 'Earned', GRANT: 'Yearly hours', EXPIRED: 'Expired at year start', ADJUSTMENT: 'Changed' }
const hrs = (v) => Number(v || 0).toFixed(2).replace(/\.?0+$/, '') || '0'

function MyBalances({ balance }) {
  return (
    <div className="mb-4 grid gap-3 sm:grid-cols-2">
      {balance.policyName && <p className="m-0 text-[12.5px] text-mist-600 sm:col-span-2">Your time off policy: <b className="text-ink-950">{balance.policyName}</b></p>}
      {balance.banks.map((b) => (
        <div key={b.bank} className="rounded-[5px] border border-mist-200 bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-mist-600">{b.label} available</span>
          </div>
          <div className="mt-1 font-mono text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink-950">{balance.tracked ? `${hrs(b.available)}h` : 'Unlimited'}</div>
          <p className="m-0 mt-1 text-[12.5px] text-mist-600">
            {balance.tracked
              ? <>{hrs(b.earned)}h earned · {hrs(b.used)}h used{Number(b.pending) > 0 ? ` · ${hrs(b.pending)}h pending` : ''}</>
              : (Number(b.pending) > 0 ? `${hrs(b.pending)}h pending` : 'Time off is not limited to a balance.')}
            {balance.tracked && b.method && b.method !== 'NONE' ? ` · ${earnText(b.method, b.rate)}` : ''}
            {balance.tracked && b.capHours ? ` (up to ${hrs(b.capHours)}h)` : ''}
          </p>
          {b.usableFrom && <p className="m-0 mt-1 text-[12.5px] font-semibold text-sun-700">Can be used from {fmtDay(b.usableFrom, { month: 'short', day: 'numeric', year: 'numeric' })}</p>}
          {b.carryover != null && <p className="m-0 mt-0.5 text-[12px] text-mist-500">{Number(b.carryover) === 0 ? 'Unused hours expire at the end of the year' : `Up to ${hrs(b.carryover)}h carries over to next year`}</p>}
        </div>
      ))}
    </div>
  )
}

function BankCell({ bank }) {
  const low = Number(bank.available) <= 0
  return (
    <span className="font-mono">
      <b className={`font-semibold ${low ? 'text-mist-500' : 'text-ink-950'}`}>{hrs(bank.available)}h</b>
      {Number(bank.pending) > 0 && <span className="ml-1 text-[12px] text-mist-500">({hrs(bank.pending)}h pending)</span>}
    </span>
  )
}

function AdjustModal({ row, onClose, onDone }) {
  const [form, setForm] = useState({ bank: 'PTO', direction: 'add', hours: '', note: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (row) { setForm({ bank: 'PTO', direction: 'add', hours: '', note: '' }); setError('') } }, [row])
  if (!row) return null
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  async function go() {
    const h = Number(form.hours)
    if (!(h > 0)) return setError('Enter the number of hours.')
    if (!form.note.trim()) return setError('Add a short note.')
    setBusy(true)
    setError('')
    try {
      await tc.adjustBalance({ userId: row.userId, bank: form.bank, hours: form.direction === 'add' ? h : -h, note: form.note })
      onDone()
    } catch (e) {
      setError(e.message || 'Could not change the balance.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title={`Change ${row.name}'s balance`}
      footer={(
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={go} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[13px] font-medium text-ink-900">
          Balance
          <select className={INPUT} value={form.bank} onChange={set('bank')}>
            <option value="PTO">Paid time off ({hrs(row.pto.available)}h now)</option>
            <option value="SICK">Sick time ({hrs(row.sick.available)}h now)</option>
          </select>
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Change
          <select className={INPUT} value={form.direction} onChange={set('direction')}>
            <option value="add">Add hours</option>
            <option value="remove">Remove hours</option>
          </select>
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Hours
          <input type="number" min="0.25" step="0.25" className={INPUT} value={form.hours} onChange={set('hours')} />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Note
          <input className={INPUT} value={form.note} onChange={set('note')} maxLength={500} placeholder="Starting balance" />
        </label>
      </div>
    </Modal>
  )
}

function LedgerModal({ userId, tz, onClose }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!userId) return
    setData(null)
    setError('')
    tc.balances(userId).then(setData).catch((e) => setError(e.message))
  }, [userId])
  return (
    <Modal open={Boolean(userId)} onClose={onClose} size="md" title={data ? `${data.userName}'s balance history` : 'Balance history'} subtitle="Hours earned and changes. Approved time off is taken off the balance.">
      {error && <p className="text-sm text-danger-600">{error}</p>}
      {!data && !error && <p className="text-sm text-mist-600">Loading…</p>}
      {data && (data.history.length === 0 ? (
        <p className="m-0 text-[13.5px] text-mist-600">No hours earned or added yet.</p>
      ) : (
        <ol className="space-y-2">
          {data.history.map((h) => (
            <li key={h.id} className="flex items-start justify-between gap-3 rounded-lg border border-mist-200 px-3.5 py-2.5">
              <span>
                <span className="block text-[13.5px] font-semibold text-ink-950">{h.bank === 'SICK' ? 'Sick time' : 'Paid time off'} · {KIND_LABEL[h.kind] || 'Changed'}</span>
                <span className="block text-[12.5px] text-mist-600">{h.note} · {h.createdByName || 'Someone'} · {fmtDateTime(h.createdAt, tz)}</span>
              </span>
              <b className={`font-mono text-[13.5px] ${Number(h.hours) < 0 ? 'text-danger-600' : 'text-brand-700'}`}>{Number(h.hours) > 0 ? '+' : ''}{hrs(h.hours)}h</b>
            </li>
          ))}
        </ol>
      ))}
    </Modal>
  )
}

function RequestModal({ open, tz, balance, onClose, onSaved }) {
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [hoursTouched, setHoursTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    const start = addDays(todayIn(tz), 1)
    setForm({ type: 'VACATION', startDate: start, endDate: start, hours: '8', reason: '' })
    setHoursTouched(false)
    setError('')
  }, [open, tz])

  // Suggest 8 hours per weekday until the person types their own number.
  const workdays = useMemo(() => countWeekdays(form.startDate, form.endDate), [form.startDate, form.endDate])
  useEffect(() => {
    if (open && !hoursTouched && workdays > 0) setForm((f) => ({ ...f, hours: String(workdays * 8) }))
  }, [workdays, hoursTouched, open])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save(e) {
    e?.preventDefault()
    if (!form.startDate || !form.endDate) return setError('Choose the first and last day off.')
    if (form.endDate < form.startDate) return setError('The last day can’t be before the first day.')
    if (!(Number(form.hours) > 0)) return setError('Hours must be greater than 0.')
    setSaving(true)
    setError('')
    try {
      await tc.requestPto({ type: form.type, startDate: form.startDate, endDate: form.endDate, hours: Number(form.hours), reason: form.reason })
      onSaved()
    } catch (err) {
      setError(err.message || 'Could not send the request.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Request time off"
      footer={(
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Sending…' : 'Send request'}</Button>
        </>
      )}
    >
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Type
          <select className={INPUT} value={form.type || 'VACATION'} onChange={set('type')}>
            {PTO_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          {(() => {
            const bank = balance?.banks.find((b) => b.bank === BANK_OF[form.type])
            if (!bank) return <span className="mt-1 block text-[12px] text-mist-600">Doesn&apos;t use a balance.</span>
            const left = Number(bank.available) - Number(bank.pending)
            return (
              <span className="mt-1 block text-[12px] text-mist-600">
                {balance.tracked
                  ? <>{bank.label}: <b className="text-ink-950">{hrs(left)}h</b> available{Number(bank.pending) > 0 ? ' after pending requests' : ''}</>
                  : <>{bank.label}: unlimited</>}
                {bank.usableFrom && <b className="block text-sun-700">Can be used from {fmtDay(bank.usableFrom, { month: 'short', day: 'numeric', year: 'numeric' })}</b>}
              </span>
            )
          })()}
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          First day
          <input type="date" className={INPUT} value={form.startDate || ''} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value, endDate: f.endDate < e.target.value ? e.target.value : f.endDate }))} required />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Last day
          <input type="date" className={INPUT} min={form.startDate} value={form.endDate || ''} onChange={set('endDate')} required />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Total hours
          <input type="number" min="0.5" step="0.5" className={INPUT} value={form.hours || ''} onChange={(e) => { setHoursTouched(true); set('hours')(e) }} required />
          <span className="mt-1 block text-[12px] text-mist-600">{workdays} weekday{workdays === 1 ? '' : 's'} selected</span>
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Reason <span className="font-normal text-mist-500">(optional)</span>
          <input className={INPUT} value={form.reason || ''} onChange={set('reason')} maxLength={500} placeholder="Family trip" />
        </label>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  )
}

function DecideModal({ state, onClose, onDone }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (state) { setNote(''); setError('') } }, [state])
  if (!state) return null
  const r = state.request
  async function go() {
    setBusy(true)
    setError('')
    try {
      if (state.approve) await tc.approvePto(r.id, note)
      else await tc.denyPto(r.id, note)
      onDone(state.approve ? 'Time off approved' : 'Time off denied')
    } catch (e) {
      setError(e.message || 'That didn’t work.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title={`${state.approve ? 'Approve' : 'Deny'} ${r.userName}'s time off?`}
      footer={(
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={state.approve ? 'primary' : 'danger'} onClick={go} disabled={busy}>{busy ? 'Working…' : state.approve ? 'Approve' : 'Deny'}</Button>
        </>
      )}
    >
      <p className="m-0 mb-3 text-[13.5px] text-ink-900">
        {ptoLabel(r.type)}, {r.startDate === r.endDate ? fmtDay(r.startDate) : `${fmtDay(r.startDate)} – ${fmtDay(r.endDate)}`} · {Number(r.hours)} hours
        {r.reason && <span className="block text-mist-600">“{r.reason}”</span>}
        {r.available != null && (
          <span className={`mt-1 block text-[13px] font-semibold ${Number(r.available) < Number(r.hours) ? 'text-danger-600' : 'text-mist-700'}`}>
            {r.userName} has {hrs(r.available)}h of {r.bank === 'SICK' ? 'sick time' : 'paid time off'} left.
          </span>
        )}
      </p>
      <textarea
        className="min-h-[70px] w-full rounded-lg border border-mist-300 px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
        placeholder="Note for them (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={1000}
      />
    </Modal>
  )
}

function countWeekdays(start, end) {
  if (!start || !end || end < start) return 0
  let n = 0
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const [y, m, day] = d.split('-').map(Number)
    const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay()
    if (dow !== 0 && dow !== 6) n += 1
    if (n > 400) break
  }
  return n
}
