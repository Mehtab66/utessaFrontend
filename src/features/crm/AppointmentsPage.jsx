import { useMemo, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { Link, useSearchParams } from 'react-router-dom'
import { APPT_MODES, APPT_STATUSES, APPT_TYPES, BILLING_LEVELS, crm, labelOf } from './crmApi'
import { useCrmEditors } from './CrmEditors'
import { EhrBadge } from './PatientDetailPage'
import {
  Alert, Button, DataTable, EnumPill, FilterSelect, PageHeader, PromptModal, SearchInput,
  Segmented, Toolbar, fmtDateTime, useAsync, useDebounced, useToast,
} from './ui'
import { AppointmentPopover, MonthGrid, TimeGrid, addDays, localInput, startOfDay } from './AppointmentCalendar'

/** Small icon and one-line description for each column in the + list. */
const APPT_COLUMN_INFO = {
  startsAt: ['date', 'Date and start time'],
  patientName: ['person', 'Patient or lead, links to the record'],
  appointmentType: ['status', 'New patient, follow-up and so on'],
  mode: ['status', 'In person or telehealth'],
  providerName: ['person', 'Provider seeing the patient'],
  billing: ['status', 'Is the provider approved with the patient’s insurance on that day'],
  status: ['status', 'Booked, confirmed, showed, no-show…'],
  ehrSyncStatus: ['status', 'Sync status with the EHR'],
}

const APPT_DEFAULT_COLUMNS = ['startsAt', 'patientName', 'appointmentType', 'mode', 'providerName', 'status', 'ehrSyncStatus']
const APPT_COLUMN_TABS = [
  { key: 'details', label: 'Appointment details', caption: 'Time, type, provider and place' },
  { key: 'more', label: 'Patient & follow-up', caption: 'Patient contact, who is assigned and why it was cancelled' },
]
/** Extra columns owners and admins can add with the + at the end of the column titles. */
const APPT_MORE_COLUMNS = [
  { key: 'title', label: 'Title', desc: 'Appointment title' },
  { key: 'endsAt', label: 'Ends', desc: 'End time', type: 'date', nowrap: true, render: (a) => fmtDateTime(a.endsAt) },
  { key: 'durationMinutes', label: 'Length', desc: 'Length in minutes', type: 'number', nowrap: true, render: (a) => (a.durationMinutes ? `${a.durationMinutes} min` : null) },
  { key: 'location', label: 'Location', desc: 'Where it takes place' },
  { key: 'patientPhone', label: 'Patient phone', desc: 'Phone of the patient', type: 'phone', tab: 'more', nowrap: true },
  { key: 'patientLifecycle', label: 'Lead or patient', desc: 'Whether they are a lead or a patient', type: 'status', tab: 'more', render: (a) => (a.patientLifecycle === 'PATIENT' ? 'Patient' : a.patientLifecycle === 'LEAD' ? 'Lead' : a.patientLifecycle) },
  { key: 'assignedName', label: 'Assigned to', desc: 'Team member handling it', type: 'person', tab: 'more' },
  { key: 'reminderNote', label: 'Reminder', desc: 'What happened with the reminders to the patient', tab: 'more' },
  { key: 'cancelReason', label: 'Cancel reason', desc: 'Why it was cancelled or missed', tab: 'more' },
  { key: 'createdAt', label: 'Booked', desc: 'Date it was booked', type: 'date', tab: 'more', nowrap: true, render: (a) => fmtDateTime(a.createdAt) },
]

/** A new link from a message starts the page afresh, also when it is already open. */
export default function AppointmentsPage() {
  const [params] = useSearchParams()
  return <Appointments key={params.toString()} params={params} />
}

function Appointments({ params }) {
  const [toastNode, toast] = useToast()
  // A message about visits that are not in network opens the list of that month: ?billing=RED&from=2027-01-08
  const asked = BILLING_LEVELS.some((l) => l.value === params.get('billing')) ? params.get('billing') : null
  const askedDay = /^\d{4}-\d{2}-\d{2}$/.test(params.get('from') || '') ? new Date(`${params.get('from')}T00:00:00`) : new Date()
  const [range, setRange] = useState(asked ? 'month' : 'week')
  const [view, setView] = useState(asked ? 'list' : 'calendar')
  const [anchor, setAnchor] = useState(() => startOfDay(asked ? askedDay : new Date()))
  const [billing, setBilling] = useState(asked || 'ALL')
  const [status, setStatus] = useState('ALL')
  const [provider, setProvider] = useState('')
  const [reasonFor, setReasonFor] = useState(null)
  const [picked, setPicked] = useState(null)
  const debouncedProvider = useDebounced(provider)

  const from = range === 'day'
    ? anchor
    : range === 'week'
      ? addDays(anchor, -((anchor.getDay() + 6) % 7))
      : new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const to = range === 'day' ? addDays(from, 1) : range === 'week' ? addDays(from, 7) : new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1)
  // the month grid also shows the days around the month, so load those too
  const loadFrom = range === 'month' && view === 'calendar' ? addDays(from, -((from.getDay() + 6) % 7)) : from
  const loadTo = range === 'month' && view === 'calendar' ? addDays(loadFrom, 42) : to

  const { data, error, loading, reload } = useAsync(
    () => crm.appointments({ from: loadFrom.toISOString(), to: loadTo.toISOString(), status, provider: debouncedProvider }),
    [loadFrom.getTime(), loadTo.getTime(), status, debouncedProvider],
  )
  // Extra help, so the page works without it. Off when the practice doesn't use Operations: no column, no filter
  const checks = useAsync(
    () => crm.billingChecks({ from: loadFrom.toISOString(), to: loadTo.toISOString() }).catch(() => null),
    [loadFrom.getTime(), loadTo.getTime(), data],
  ).data
  const checking = Boolean(checks?.on)
  const rows = useMemo(() => (data || [])
    .map((a) => ({ ...a, billing: checks?.visits[a.id]?.level, billingNote: checks?.visits[a.id]?.message }))
    .filter((a) => !checking || billing === 'ALL' || a.billing === billing), [data, checks, checking, billing])
  const inRange = rows.filter((a) => { const t = new Date(a.startsAt); return t >= from && t < to })
  const editors = useCrmEditors({ toast, onSaved: () => reload() })
  const days = useMemo(
    () => (range === 'day' ? [from] : Array.from({ length: 7 }, (_, i) => addDays(from, i))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range, from.getTime()],
  )

  async function setApptStatus(a, next, reason) {
    setPicked(null)
    if ((next === 'CANCELLED' || next === 'NO_SHOW') && reason === undefined) {
      setReasonFor({ a, next })
      return
    }
    try {
      await crm.appointmentStatus(a.id, { status: next, reason: reason || null })
      toast(next === 'NO_SHOW'
        ? 'Marked no-show — added to the No-shows & cancellations call list'
        : next === 'CANCELLED'
          ? 'Cancelled — added to the No-shows & cancellations call list'
          : `Marked ${labelOf(APPT_STATUSES, next).toLowerCase()}`)
      reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const last = addDays(to, -1)
  const mon = (d) => d.toLocaleDateString('en-US', { month: 'short' })
  // "Nov 23 – 29, 2026" · "Nov 30 – Dec 6, 2026" · "Dec 28, 2026 – Jan 3, 2027"
  const weekLabel = from.getFullYear() !== last.getFullYear()
    ? `${mon(from)} ${from.getDate()}, ${from.getFullYear()} – ${mon(last)} ${last.getDate()}, ${last.getFullYear()}`
    : from.getMonth() !== last.getMonth()
      ? `${mon(from)} ${from.getDate()} – ${mon(last)} ${last.getDate()}, ${last.getFullYear()}`
      : `${mon(from)} ${from.getDate()} – ${last.getDate()}, ${last.getFullYear()}`
  const label = range === 'day'
    ? from.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    : range === 'week'
      ? weekLabel
      : from.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const step = (dir) => setAnchor((a) => (range === 'day' ? addDays(a, dir) : range === 'week' ? addDays(a, 7 * dir) : new Date(a.getFullYear(), a.getMonth() + dir, 1)))
  const period = range === 'day' ? 'this day' : range === 'week' ? 'this week' : 'this month'

  const openDay = (d) => { setAnchor(startOfDay(d)); setRange('day'); setView('calendar') }
  const scheduleAt = (start) => editors.open.appointment(null, { startsAt: localInput(start) })
  const rebook = (a) => {
    setPicked(null)
    editors.open.appointment(null, {
      patientId: a.patientId || '', __patientIdLabel: a.patientName,
      appointmentType: a.appointmentType, mode: a.mode, providerName: a.providerName || '', durationMinutes: a.durationMinutes || 30,
    })
  }

  return (
    <div className="flex h-full min-h-[560px] flex-col">
      <PageHeader
        title="Appointments"
        count={data ? `${inRange.length} ${inRange.length === 1 ? 'visit' : 'visits'} ${period}` : null}
        subtitle="Book consults, new-patient visits, telehealth and callbacks. Bookings advance the lead, opportunity and referral automatically."
        actions={<Button onClick={() => editors.open.appointment()}><Icon name="plus" /> Schedule</Button>}
      />
      <Alert>{error}</Alert>

      <Toolbar
        right={(
          <Segmented
            value={view === 'list' ? 'list' : range}
            onChange={(v) => { if (v === 'list') setView('list'); else { setRange(v); setView('calendar') } }}
            options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'list', label: 'List' }]}
          />
        )}
      >
        <div className="flex items-center gap-1">
          <Button size="sm" variant="secondary" onClick={() => step(-1)} aria-label="Previous"><Icon name="chevronLeft" /></Button>
          <Button size="sm" variant="secondary" onClick={() => setAnchor(startOfDay(new Date()))}>Today</Button>
          <Button size="sm" variant="secondary" onClick={() => step(1)} aria-label="Next"><Icon name="chevronRight" /></Button>
        </div>
        <span className="min-w-[150px] text-[14px] font-semibold text-ink-950">{label}</span>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={APPT_STATUSES} />
        {checking && <FilterSelect label="Billing check" value={billing} onChange={setBilling} options={BILLING_LEVELS} />}
        <SearchInput value={provider} onChange={setProvider} placeholder="Provider…" />
      </Toolbar>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[5px] border border-mist-200 bg-white">
        {view === 'list' ? (
          <div className="min-h-0 flex-1 overflow-auto">
            <DataTable
              rows={inRange}
              loading={loading}
              onRowClick={(a) => editors.open.appointment(a)}
              empty="No appointments in this range."
              tableKey="appointments"
              columnInfo={APPT_COLUMN_INFO}
              defaultColumns={checking ? APPT_DEFAULT_COLUMNS.toSpliced(5, 0, 'billing') : APPT_DEFAULT_COLUMNS}
              columnTabs={APPT_COLUMN_TABS}
              columns={[
                { key: 'startsAt', label: 'When', locked: true, nowrap: true, render: (a) => fmtDateTime(a.startsAt) },
                { key: 'patientName', label: 'Patient', render: (a) => <Link onClick={(e) => e.stopPropagation()} to={`/app/crm/patients/${a.patientId}`} className="font-semibold text-brand-700">{a.patientName}</Link> },
                { key: 'appointmentType', label: 'Type', render: (a) => labelOf(APPT_TYPES, a.appointmentType) },
                { key: 'mode', label: 'Mode', render: (a) => labelOf(APPT_MODES, a.mode) },
                { key: 'providerName', label: 'Provider' },
                ...(checking ? [{ key: 'billing', label: 'Billing check', toneList: BILLING_LEVELS, render: (a) => <span title={a.billingNote}><EnumPill list={BILLING_LEVELS} value={a.billing} /></span> }] : []),
                { key: 'status', label: 'Status', toneList: APPT_STATUSES, render: (a) => <EnumPill list={APPT_STATUSES} value={a.status} /> },
                { key: 'ehrSyncStatus', label: 'EHR', render: (a) => <EhrBadge status={a.ehrSyncStatus} /> },
                ...APPT_MORE_COLUMNS,
              ]}
            />
          </div>
        ) : range === 'month' ? (
          <MonthGrid month={from} rows={rows} onPick={(a, el) => setPicked({ a, el })} onDay={openDay} />
        ) : (
          <TimeGrid days={days} rows={inRange} onPick={(a, el) => setPicked({ a, el })} onSlot={scheduleAt} />
        )}
      </div>

      {picked && (
        <AppointmentPopover
          appt={picked.a}
          anchor={picked.el}
          onClose={() => setPicked(null)}
          onStatus={setApptStatus}
          onEdit={(a) => { setPicked(null); editors.open.appointment(a) }}
          onRebook={rebook}
        />
      )}

      <PromptModal
        open={Boolean(reasonFor)}
        title={reasonFor?.next === 'NO_SHOW' ? 'Mark as no-show' : 'Cancel appointment'}
        label="Reason"
        options={reasonFor?.next === 'NO_SHOW'
          ? ['No call / no show', 'Arrived too late', 'Transportation issue', 'Forgot', 'Other']
          : ['Patient request', 'Provider unavailable', 'Insurance issue', 'Illness', 'Weather / emergency', 'Rescheduled', 'Other']}
        onClose={() => setReasonFor(null)}
        onConfirm={async (reason) => {
          await setApptStatus(reasonFor.a, reasonFor.next, reason)
          setReasonFor(null)
        }}
      />
      {editors.node}
      {toastNode}
    </div>
  )
}
