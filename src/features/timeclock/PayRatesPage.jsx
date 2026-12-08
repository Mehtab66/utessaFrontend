import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Avatar, Button, DataTable, Modal, PageHeader, Pill, SearchInput, Toolbar, useToast } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { tc } from './timeclockApi'
import { fmtDay, fmtPay, matchSearch, todayIn } from './tcShared'

const INPUT = 'mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

/**
 * Hourly pay rates, used for gross pay in payroll. Each rate starts on a date, so a raise from the
 * 15th pays the new rate from the 15th on. Overtime-exempt (salaried) people get no overtime.
 */
export default function PayRatesPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const [tz, setTz] = useState(undefined)
  const [mult, setMult] = useState(1.5)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null) // person row
  const [toast, showToast] = useToast()

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([tc.payRates(), tc.settings()])
      setRows(r)
      setTz(s.timezone)
      setMult(Number(s.otMultiplier || 1.5))
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load pay rates.')
    }
  }, [])
  useEffect(() => { load() }, [load])

  const missing = (rows || []).filter((r) => !r.current).length
  const shown = (rows || []).filter((r) => matchSearch(q, [r.name, r.roleName, r.current ? 'set' : 'no rate']))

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
            <span className="block text-[12px] text-mist-500">{r.roleName}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'rate',
      label: 'Hourly rate',
      align: 'right',
      sortValue: (r) => Number(r.current?.hourlyRate || -1),
      render: (r) => (r.current ? <span className="font-mono font-semibold">{fmtPay(r.current.hourlyRate)}</span> : <Pill tone="red">No rate</Pill>),
    },
    {
      key: 'ot',
      label: 'Overtime',
      sortValue: (r) => (r.current?.otExempt ? 1 : 0),
      render: (r) => (!r.current ? '—' : r.current.otExempt ? 'Exempt (salaried)' : `${mult}x · ${fmtPay(Number(r.current.hourlyRate) * mult)}/h`),
    },
    {
      key: 'since',
      label: 'Since',
      sortValue: (r) => r.current?.effectiveFrom || '',
      render: (r) => (r.current ? fmtDay(r.current.effectiveFrom, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'),
    },
    {
      key: 'history',
      label: 'Changes',
      align: 'right',
      sortValue: (r) => r.history.length,
      render: (r) => (r.history.length > 1 ? `${r.history.length} rates` : r.history.length === 1 ? '1 rate' : '—'),
    },
    {
      key: 'actions',
      label: '',
      locked: true,
      end: true,
      sortable: false,
      align: 'right',
      render: (r) => <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setEditing(r) }}>{r.current ? 'Change' : 'Set rate'}</Button>,
    },
  ]

  return (
    <div>
      {toast}
      <button type="button" onClick={() => navigate('/app/timeclock/payroll')} className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline">
        <Icon name="arrowLeft" className="h-3.5 w-3.5" /> Back to payroll
      </button>
      <PageHeader title="Pay rates" subtitle="Hourly rates for gross pay in payroll. A new rate starts on the date you choose; earlier days keep the old rate." />
      <Alert>{error}</Alert>
      {missing > 0 && <Alert tone="warn">{missing} {missing === 1 ? 'person has' : 'people have'} no pay rate. Their gross pay can&apos;t be worked out.</Alert>}
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search name or role…" />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={shown.map((r) => ({ ...r, id: r.userId }))}
        loading={!rows && !error}
        empty={q ? 'Nobody matches this search.' : 'No team members yet.'}
        onRowClick={(r) => setEditing(r)}
      />
      <RateModal
        person={editing}
        tz={tz}
        onClose={() => setEditing(null)}
        onChanged={(msg) => { showToast(msg); setEditing(null); load() }}
      />
    </div>
  )
}

function RateModal({ person, tz, onClose, onChanged }) {
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!person) return
    setForm({
      hourlyRate: person.current ? String(person.current.hourlyRate) : '',
      effectiveFrom: person.current ? todayIn(tz) : '2000-01-01',
      otExempt: Boolean(person.current?.otExempt),
    })
    setError('')
  }, [person, tz])

  if (!person) return null
  const first = !person.current

  async function save() {
    const rate = Number(form.hourlyRate)
    if (form.hourlyRate === '' || !(rate >= 0)) return setError('Enter the hourly rate.')
    if (!form.effectiveFrom) return setError('Choose the date the rate starts.')
    setBusy(true)
    setError('')
    try {
      await tc.setPayRate({ userId: person.userId, hourlyRate: rate, effectiveFrom: form.effectiveFrom, otExempt: form.otExempt })
      onChanged('Pay rate saved')
    } catch (e) {
      setError(e.message || 'Could not save the rate.')
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    try {
      await tc.deletePayRate(id)
      onChanged('Rate removed')
    } catch (e) {
      setError(e.message || 'Could not remove the rate.')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={`${person.name}'s pay rate`}
      footer={(
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save rate'}</Button>
        </>
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-[13px] font-medium text-ink-900">
          Hourly rate (USD)
          <input type="number" min="0" step="0.01" className={INPUT} value={form.hourlyRate ?? ''} onChange={(e) => setForm((f) => ({ ...f, hourlyRate: e.target.value }))} autoFocus />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Starts on
          <input type="date" className={INPUT} value={form.effectiveFrom || ''} onChange={(e) => setForm((f) => ({ ...f, effectiveFrom: e.target.value }))} />
          {first && <span className="mt-1 block text-[12px] font-normal text-mist-600">Left early so it covers all past time.</span>}
        </label>
        <label className="flex items-start gap-2 text-[13px] font-medium text-ink-900 sm:col-span-2">
          <input type="checkbox" className="mt-0.5" checked={Boolean(form.otExempt)} onChange={(e) => setForm((f) => ({ ...f, otExempt: e.target.checked }))} />
          <span>
            Overtime exempt (salaried)
            <span className="block text-[12px] font-normal text-mist-600">All hours count as regular. Only for roles that are legally exempt from overtime.</span>
          </span>
        </label>
      </div>
      {person.history.length > 0 && (
        <div className="mt-5">
          <p className="m-0 mb-2 text-[13px] font-semibold text-ink-950">Rate history</p>
          <ul className="divide-y divide-mist-100 rounded-lg border border-mist-200">
            {person.history.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]">
                <span>
                  <b className="font-mono font-semibold text-ink-950">{fmtPay(h.hourlyRate)}</b>
                  <span className="ml-2 text-mist-600">from {fmtDay(h.effectiveFrom, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  {h.otExempt && <span className="ml-2 text-mist-500">· exempt</span>}
                </span>
                <Button size="sm" variant="ghost" onClick={() => remove(h.id)}>Remove</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  )
}
