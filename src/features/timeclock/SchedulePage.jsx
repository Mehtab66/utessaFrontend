import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, ConfirmModal, DataTable, Loading, Modal, PageHeader, Pill, SearchInput, SidePanel, Tabs, Toolbar, bulkResult, eachRow, useToast } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { tc } from './timeclockApi'
import { addDays, fmtClock, fmtDay, fmtMins, fmtRange, matchSearch, todayIn, zonedIso, zonedParts } from './tcShared'
import { AvailabilityTab, PatternsTab, ScheduleRulesTab, fmtTime } from './ScheduleSetup'

const INPUT = 'mt-1 w-full rounded-[5px] border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

function confirmLongShift(startsAt, endsAt, overnight) {
  const hours = (new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 36e5
  if (!overnight && hours <= 12) return true
  const why = overnight
    ? `This shift ends the next day and lasts ${hours.toFixed(1)} hours.`
    : `This shift lasts ${hours.toFixed(1)} hours.`
  return window.confirm(`${why} Post it anyway?`)
}

/** Monday-first (or the practice's workweek start) week containing a date. */
function weekStartOf(date, weekStart) {
  const order = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
  const [y, m, d] = date.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const back = (dow - order.indexOf(weekStart || 'MONDAY') + 7) % 7
  return addDays(date, -back)
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a YYYY-MM-DD date. */
function isoWeekday(date) {
  const [y, m, d] = date.split('-').map(Number)
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1
}

/**
 * The schedule. Managers plan the week (drafts until published), post open shifts, and set up repeating shifts,
 * availability and rules that keep the schedule filled. Staff see their shifts, pick up open shifts and offer
 * shifts they can't work.
 */
export default function SchedulePage() {
  const [settings, setSettings] = useState(null)
  const [manager, setManager] = useState(null)
  const [tab, setTab] = useState('week')
  const [error, setError] = useState('')

  useEffect(() => {
    tc.settings().then(setSettings).catch((e) => setError(e.message || 'Could not load the schedule.'))
  }, [])

  if (!settings && !error) return <Loading label="Loading schedule…" />
  const tz = settings?.timezone
  const tabs = manager
    ? [{ value: 'week', label: 'Week' }, { value: 'patterns', label: 'Repeating shifts' }, { value: 'availability', label: 'Availability' }, { value: 'rules', label: 'Rules' }]
    : [{ value: 'week', label: 'Week' }, { value: 'availability', label: 'My availability' }]

  return (
    <div>
      <Alert>{error}</Alert>
      {manager != null && <Tabs value={tab} onChange={setTab} tabs={tabs} />}
      {tab === 'week' && settings && <WeekView settings={settings} onRole={setManager} />}
      {tab === 'patterns' && <PatternsTab tz={tz} />}
      {tab === 'availability' && <AvailabilityTab manager={manager} />}
      {tab === 'rules' && <ScheduleRulesTab />}
    </div>
  )
}

function WeekView({ settings, onRole }) {
  const tz = settings.timezone
  const [week, setWeek] = useState(() => weekStartOf(todayIn(tz), settings.weekStart))
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null) // { shift? , userId?, date? }
  const [openShift, setOpenShift] = useState(null) // { shift? , date? }
  const [offering, setOffering] = useState(null)
  const [copying, setCopying] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [filling, setFilling] = useState(false)
  const [toast, showToast] = useToast()

  const load = useCallback(async () => {
    try {
      const d = await tc.schedule({ from: week, to: addDays(week, 6) })
      setData(d)
      onRole(d.canEdit)
      setError('')
    } catch (e) {
      setError(e.message || 'Could not load the schedule.')
    }
  }, [week, onRole])
  useEffect(() => { load() }, [load])

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week])
  const byCell = useMemo(() => {
    const m = {}
    ;(data?.shifts || []).forEach((s) => { (m[`${s.userId}|${s.date}`] ||= []).push(s) })
    return m
  }, [data])
  const openByDay = useMemo(() => {
    const m = {}
    ;(data?.openShifts || []).forEach((o) => { (m[o.date] ||= []).push(o) })
    return m
  }, [data])
  const unavailable = useMemo(() => {
    const m = {}
    ;(data?.availability || []).forEach((a) => { (m[`${a.userId}|${a.weekday}`] ||= []).push(a) })
    return m
  }, [data])

  if (!data && !error) return <Loading label="Loading schedule…" />

  const today = todayIn(tz)
  const canEdit = Boolean(data?.canEdit)
  const people = (data?.people || []).filter((p) => matchSearch(q, [p.name, p.roleName]))
  const weekTotal = (data?.shifts || []).reduce((s, x) => s + x.minutes, 0)
  const ot = data?.weeklyOtMinutes
  const openCount = (data?.openShifts || []).filter((o) => o.status === 'OPEN').length
  const problemCount = (data?.shifts || []).filter((s) => s.problems?.length).length
  const coverage = data?.coverage || []
  const showCoverage = coverage.some((c) => c.appointments > 0 || c.needed != null)

  async function copyLastWeek() {
    try {
      const r = await tc.copyWeek(addDays(week, -7), week)
      setCopying(false)
      showToast(r.copied ? `Copied ${r.copied} shift${r.copied === 1 ? '' : 's'}` : 'Nothing to copy (or every shift is already here)')
      load()
    } catch (e) {
      setCopying(false)
      showToast(e.message, 'error')
    }
  }

  async function publish() {
    try {
      const r = await tc.publishSchedule(week, addDays(week, 6))
      setPublishing(false)
      showToast(`Published ${r.published} shift${r.published === 1 ? '' : 's'}. ${r.people} ${r.people === 1 ? 'person was' : 'people were'} told.`)
      load()
    } catch (e) {
      setPublishing(false)
      showToast(e.message, 'error')
    }
  }

  async function autoFill() {
    try {
      const r = await tc.autoFillOpenShifts(week, addDays(week, 6))
      setFilling(false)
      showToast(r.filled ? `Filled ${r.filled} open shift${r.filled === 1 ? '' : 's'}${r.left ? `. ${r.left} still open: nobody can work them without a problem.` : '.'}`
        : r.left ? 'Nobody can work these shifts without a problem. Pick someone by hand.' : 'No open shifts this week.', r.filled ? undefined : 'error')
      load()
    } catch (e) {
      setFilling(false)
      showToast(e.message, 'error')
    }
  }

  return (
    <div>
      {toast}
      <PageHeader
        title={canEdit ? 'Schedule' : 'My schedule'}
        subtitle={`${canEdit ? 'Plan shifts. Every shift is checked for overlaps, time off, availability, overtime and licenses.' : 'Your shifts, open shifts you can pick up, and shifts colleagues are offering.'} Times in ${tz}.`}
        actions={canEdit && (
          <>
            <Button variant="secondary" onClick={() => setCopying(true)}><Icon name="calendar" className="h-4 w-4" /> Copy last week</Button>
            {openCount > 0 && <Button variant="secondary" onClick={() => setFilling(true)}>Fill open shifts</Button>}
            <Button onClick={() => setPublishing(true)} disabled={!data?.drafts}>
              {data?.drafts ? `Publish ${data.drafts} draft${data.drafts === 1 ? '' : 's'}` : 'Nothing to publish'}
            </Button>
          </>
        )}
      />
      <Alert>{error}</Alert>
      <TradesCard trades={data?.trades || []} tz={tz} canEdit={canEdit} onDone={(msg, bad) => { showToast(msg, bad ? 'error' : undefined); load() }} />

      <Toolbar
        right={(
          <span className="text-[13px] text-mist-600">
            {fmtMins(weekTotal)} scheduled
            {canEdit && problemCount > 0 && <b className="ml-2 text-sun-700">{problemCount} shift{problemCount === 1 ? '' : 's'} with issues</b>}
          </span>
        )}
      >
        <Button variant="secondary" size="sm" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week"><Icon name="chevronLeft" className="h-4 w-4" /></Button>
        <span className="min-w-[170px] text-center text-[13.5px] font-semibold text-ink-950">{fmtRange(week, addDays(week, 6))}</span>
        <Button variant="secondary" size="sm" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week"><Icon name="chevronRight" className="h-4 w-4" /></Button>
        {week !== weekStartOf(today, settings.weekStart) && (
          <Button variant="ghost" size="sm" onClick={() => setWeek(weekStartOf(today, settings.weekStart))}>This week</Button>
        )}
        {canEdit && <SearchInput value={q} onChange={setQ} placeholder="Search person or role…" />}
      </Toolbar>

      <div className="overflow-x-auto rounded-[5px] border border-mist-200 bg-white">
        <table className="w-full min-w-[960px] border-collapse text-[13px]">
          <thead>
            <tr className="bg-mist-50">
              <th className="w-[180px] border-b border-r border-mist-200 px-3 py-2 text-left font-semibold text-ink-900">Person</th>
              {days.map((d) => (
                <th key={d} className={`border-b border-r border-mist-200 px-2 py-2 text-left font-semibold last:border-r-0 ${d === today ? 'today-line bg-brand-50 text-brand-800' : 'text-ink-900'}`}>
                  {fmtDay(d)}
                </th>
              ))}
              <th className="w-[90px] border-b border-mist-200 px-3 py-2 text-right font-semibold text-ink-900">Hours</th>
            </tr>
          </thead>
          <tbody>
            {(canEdit || (data?.openShifts || []).length > 0) && (
              <tr className="align-top bg-sun-50/30">
                <td className="border-b border-r border-mist-200 px-3 py-2">
                  <span className="block font-semibold text-ink-950">Open shifts</span>
                  <span className="block text-[12px] text-mist-500">{canEdit ? 'Anyone eligible can pick up' : 'Pick one up if you can work it'}</span>
                </td>
                {days.map((d) => (
                  <td key={d} className="group border-b border-r border-mist-200 px-1.5 py-1.5">
                    <div className="flex min-h-[44px] flex-col gap-1">
                      {(openByDay[d] || []).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setOpenShift({ shift: o })}
                          className={`rounded-[5px] border px-2 py-1 text-left text-[12.5px] font-semibold ${
                            o.status === 'FILLED' ? 'border-mist-200 bg-mist-25 text-mist-600' : 'border-dashed border-sun-400 bg-white text-ink-900 hover:border-sun-600'
                          }`}
                        >
                          {fmtClock(o.startsAt, tz)} – {fmtClock(o.endsAt, tz)}
                          <span className="block truncate text-[11.5px] font-normal text-mist-600">
                            {o.status === 'FILLED' ? `Filled by ${o.filledByName}` : o.requestedByMe ? 'You asked for it' : o.requests ? `${o.requests} asked` : o.roleNames.length ? o.roleNames.join(', ') : 'Anyone'}
                          </span>
                        </button>
                      ))}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setOpenShift({ date: d })}
                          className="rounded-[5px] px-2 py-1 text-left text-[12px] font-semibold text-mist-400 opacity-0 transition hover:bg-mist-50 hover:text-brand-700 focus:opacity-100 group-hover:opacity-100"
                          aria-label={`Add an open shift on ${fmtDay(d)}`}
                        >
                          + Open shift
                        </button>
                      )}
                    </div>
                  </td>
                ))}
                <td className="border-b border-mist-200 px-3 py-2 text-right text-mist-500">{openCount ? `${openCount} open` : '—'}</td>
              </tr>
            )}
            {people.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-6 text-center text-mist-600">{q ? 'Nobody matches this search.' : 'No team members yet.'}</td></tr>
            )}
            {people.map((p) => {
              const total = days.reduce((s, d) => s + (byCell[`${p.userId}|${d}`] || []).reduce((a, x) => a + x.minutes, 0), 0)
              const over = canEdit && ot && total > ot
              return (
                <tr key={p.userId} className="align-top">
                  <td className="border-b border-r border-mist-200 px-3 py-2">
                    <span className="block font-semibold text-ink-950">{p.name}</span>
                    <span className="block text-[12px] text-mist-500">{p.roleName}</span>
                  </td>
                  {days.map((d) => {
                    const shifts = byCell[`${p.userId}|${d}`] || []
                    const na = unavailable[`${p.userId}|${isoWeekday(d)}`] || []
                    return (
                      <td key={d} className={`group border-b border-r border-mist-200 px-1.5 py-1.5 ${d === today ? 'bg-brand-50/40' : ''}`}>
                        <div className="flex min-h-[44px] flex-col gap-1">
                          {na.map((a) => (
                            <span key={a.id} className="rounded-[5px] bg-mist-50 px-2 py-0.5 text-[11.5px] text-mist-600" title={a.note || undefined}>
                              {a.startTime ? `Not available ${fmtTime(a.startTime)} – ${fmtTime(a.endTime)}` : 'Not available'}
                            </span>
                          ))}
                          {shifts.map((s) => (
                            <ShiftChip key={s.id} s={s} tz={tz} canEdit={canEdit} mine={!canEdit} onClick={() => (canEdit ? setEditing({ shift: s }) : setOffering(s))} />
                          ))}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setEditing({ userId: p.userId, date: d })}
                              className="rounded-[5px] px-2 py-1 text-left text-[12px] font-semibold text-mist-400 opacity-0 transition hover:bg-mist-50 hover:text-brand-700 focus:opacity-100 group-hover:opacity-100"
                              aria-label={`Add a shift for ${p.name} on ${fmtDay(d)}`}
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      </td>
                    )
                  })}
                  <td className={`border-b border-mist-200 px-3 py-2 text-right font-mono font-semibold ${over ? 'text-sun-700' : 'text-ink-950'}`} title={over ? `Over ${fmtMins(ot)}: overtime` : undefined}>
                    {total ? fmtMins(total) : '—'}
                  </td>
                </tr>
              )
            })}
            {canEdit && showCoverage && (
              <tr className="align-top bg-mist-25">
                <td className="border-r border-mist-200 px-3 py-2">
                  <span className="block font-semibold text-ink-950">Appointments</span>
                  <span className="block text-[12px] text-mist-500">Booked vs. people on shift</span>
                </td>
                {coverage.map((c) => {
                  const short = c.needed != null && c.staff < c.needed
                  return (
                    <td key={c.date} className="border-r border-mist-200 px-2 py-2 text-[12px]">
                      <span className="block text-ink-900">{c.appointments} appt{c.appointments === 1 ? '' : 's'} · {c.staff} on shift</span>
                      {short && <b className="block text-sun-700">Need {c.needed}: {c.needed - c.staff} more</b>}
                      {c.unscheduled.length > 0 && <span className="block text-sun-700">No shift: {c.unscheduled.join(', ')}</span>}
                    </td>
                  )
                })}
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!canEdit && <p className="m-0 mt-2 text-[12.5px] text-mist-600">Can&apos;t work a shift? Click it to offer it to your team.</p>}

      <ShiftModal
        state={editing}
        people={data?.people || []}
        tz={tz}
        onClose={() => setEditing(null)}
        onSaved={(msg) => { setEditing(null); showToast(msg); load() }}
      />
      {openShift && (canEdit
        ? <OpenShiftPanel state={openShift} tz={tz} ownerTracksTime={Boolean(settings.ownerTracksTime)} onClose={() => setOpenShift(null)} onSaved={(msg) => { setOpenShift(null); showToast(msg); load() }} />
        : <PickUpModal shift={openShift.shift} tz={tz} onClose={() => setOpenShift(null)} onDone={(msg) => { setOpenShift(null); showToast(msg); load() }} />)}
      {offering && <OfferModal shift={offering} tz={tz} onClose={() => setOffering(null)} onDone={(msg) => { setOffering(null); showToast(msg); load() }} />}
      <ConfirmModal
        open={copying}
        title="Copy last week's shifts?"
        message={`Every shift from ${fmtRange(addDays(week, -7), addDays(week, -1))} is copied into this week at the same times. Shifts that would overlap one already here are skipped.`}
        confirmLabel="Copy shifts"
        danger={false}
        onConfirm={copyLastWeek}
        onClose={() => setCopying(false)}
      />
      <ConfirmModal
        open={publishing}
        title={`Publish ${data?.drafts || 0} draft shift${data?.drafts === 1 ? '' : 's'}?`}
        message="Everyone with a shift this week sees it and gets one message with their shifts."
        confirmLabel="Publish"
        danger={false}
        onConfirm={publish}
        onClose={() => setPublishing(false)}
      />
      <ConfirmModal
        open={filling}
        title="Fill this week's open shifts?"
        message="Each open shift goes to the person with the fewest hours this week who passes every check (no overlap, time off, availability, overtime, role or license problem). Shifts nobody can work stay open."
        confirmLabel="Fill open shifts"
        danger={false}
        onConfirm={autoFill}
        onClose={() => setFilling(false)}
      />
    </div>
  )
}

function ShiftChip({ s, tz, canEdit, mine, onClick }) {
  const draft = s.status === 'DRAFT'
  const issues = s.problems?.length || 0
  return (
    <button
      type="button"
      onClick={onClick}
      title={[s.note, ...(s.problems || [])].filter(Boolean).join('\n') || undefined}
      className={`rounded-[5px] border px-2 py-1 text-left text-[12.5px] font-semibold ${
        issues ? 'border-sun-400 bg-sun-50 text-ink-900 hover:border-sun-600'
          : draft ? 'border-dashed border-brand-300 bg-white text-brand-800 hover:border-brand-500'
            : 'border-brand-200 bg-brand-50 text-brand-800 hover:border-brand-400'
      }`}
      aria-label={mine ? `Your shift ${fmtClock(s.startsAt, tz)} to ${fmtClock(s.endsAt, tz)}. Offer it to your team` : undefined}
    >
      {fmtClock(s.startsAt, tz)} – {fmtClock(s.endsAt, tz)}
      {s.note && <span className="block truncate text-[11.5px] font-normal">{s.note}</span>}
      {(draft || issues > 0 || s.offerId || (canEdit && s.patternId)) && (
        <span className="mt-0.5 block text-[11px] font-semibold">
          {[draft && 'Draft', issues > 0 && `${issues} issue${issues === 1 ? '' : 's'}`, s.offerId && 'Offered', canEdit && s.patternId && 'Repeats']
            .filter(Boolean).join(' · ')}
        </span>
      )}
    </button>
  )
}

/** Pick-ups and give-aways: managers approve or deny; staff take offered shifts or cancel their own requests. */
function TradesCard({ trades, tz, canEdit, onDone }) {
  if (!trades.length) return null
  const kindText = (t) => (t.kind === 'PICKUP' ? `${t.toName} wants to pick up an open shift`
    : t.status === 'OFFERED' ? `${t.fromName} is offering ${t.toName ? `to ${t.toName}` : 'to anyone'}`
      : `${t.toName} wants to take ${t.fromName}'s shift`)
  return (
    <Card title="Shift requests" subtitle={canEdit ? 'Requests that failed a check wait here. Tick one to approve or deny it.' : 'Tick a shift to take it, or cancel your own request.'} className="mb-4">
      <DataTable
        rows={trades}
        columns={[
          { key: 'date', label: 'Shift', render: (t) => <span className="font-semibold text-ink-950">{t.startsAt ? `${fmtDay(t.date)}, ${fmtClock(t.startsAt, tz)} – ${fmtClock(t.endsAt, tz)}` : '—'}</span> },
          { key: 'kind', label: 'Request', render: (t) => <span>{kindText(t)}{t.note && <span className="block text-[12px] text-mist-600">“{t.note}”</span>}</span> },
          {
            key: 'status', label: 'Status',
            render: (t) => (
              <span className="flex flex-col gap-1">
                <Pill tone={t.status === 'OFFERED' ? 'blue' : 'amber'} dot>{t.status === 'OFFERED' ? 'Waiting for someone' : 'Waiting for a manager'}</Pill>
                {t.problems.map((x) => <span key={x} className="text-[11.5px] font-semibold text-sun-700">{x}</span>)}
              </span>
            ),
          },
        ]}
        actions={(rows) => {
          const out = []
          const decide = rows.filter((r) => r.canDecide)
          const take = rows.filter((r) => r.canTake)
          const cancel = rows.filter((r) => r.canCancel)
          if (decide.length === rows.length) {
            out.push({ label: 'Approve', tone: 'primary', onClick: async () => { const r = await eachRow(rows, (t) => tc.approveTrade(t.id)); onDone(bulkResult('approved', r), r.failed) } })
            out.push({ label: 'Deny', onClick: async () => { const r = await eachRow(rows, (t) => tc.denyTrade(t.id)); onDone(bulkResult('denied', r), r.failed) } })
          }
          if (take.length === rows.length && rows.length === 1) {
            out.push({ label: 'Take this shift', tone: 'primary', onClick: async () => {
              try {
                const t = await tc.takeShift(rows[0].id)
                onDone(t.status === 'APPROVED' ? 'The shift is yours' : 'Asked a manager: it needs approval')
              } catch (e) { onDone(e.message, true) }
            } })
          }
          if (cancel.length === rows.length) {
            out.push({ label: 'Cancel request', tone: 'danger', confirm: { title: 'Cancel this request?', message: 'The shift stays where it is.' },
              onClick: async () => { const r = await eachRow(rows, (t) => tc.cancelTrade(t.id)); onDone(bulkResult('cancelled', r), r.failed) } })
          }
          return out
        }}
      />
    </Card>
  )
}

function ShiftModal({ state, people, tz, onClose, onSaved }) {
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const shift = state?.shift

  useEffect(() => {
    if (!state) return
    const s = zonedParts(shift?.startsAt, tz)
    const e = zonedParts(shift?.endsAt, tz)
    setForm({
      userId: shift?.userId || state.userId || people[0]?.userId || '',
      date: s.date || state.date || todayIn(tz),
      start: s.time || '09:00',
      end: e.time || '17:00',
      note: shift?.note || '',
      draft: true,
    })
    setError('')
  }, [state, shift, tz, people])

  if (!state) return null
  const set = (k) => (ev) => setForm((f) => ({ ...f, [k]: ev.target.value }))
  const overnight = form.end && form.start && form.end <= form.start

  async function save(ev) {
    ev?.preventDefault()
    if (!form.userId) return setError('Choose who the shift is for.')
    if (!form.date || !form.start || !form.end) return setError('Enter the date, start and end time.')
    const startsAt = zonedIso(form.date, form.start, tz)
    const endsAt = zonedIso(overnight ? addDays(form.date, 1) : form.date, form.end, tz)
    if (!confirmLongShift(startsAt, endsAt, overnight)) return
    setBusy(true)
    setError('')
    try {
      const body = { userId: form.userId, startsAt, endsAt, note: form.note }
      if (shift) await tc.updateShift(shift.id, body)
      else await tc.createShift({ ...body, draft: form.draft })
      onSaved(shift ? 'Shift updated' : form.draft ? 'Draft shift added. Publish the week when it’s ready.' : 'Shift added')
    } catch (e) {
      setError(e.message || 'Could not save the shift.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await tc.deleteShift(shift.id)
      onSaved('Shift removed')
    } catch (e) {
      setError(e.message || 'Could not remove the shift.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={shift ? 'Change shift' : 'Add a shift'}
      subtitle={`Times are in ${tz}`}
      footer={(
        <>
          {error && <p className="mr-auto max-w-[50%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          {shift && <Button variant="danger" onClick={remove} disabled={busy}>Remove</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : shift ? 'Save changes' : 'Add shift'}</Button>
        </>
      )}
    >
      {shift?.problems?.length > 0 && (
        <div className="mb-3 rounded-[5px] border border-sun-200 bg-sun-50 px-3 py-2 text-[13px] text-ink-900">
          <b className="block text-sun-700">This shift has issues</b>
          <ul className="m-0 mt-1 list-disc pl-5">{shift.problems.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      {shift?.patternId && <p className="m-0 mb-3 text-[12.5px] text-mist-600">Made by a repeating shift. If you change it here, later changes to the repeating shift leave it as it is.</p>}
      {shift?.status === 'DRAFT' && <p className="m-0 mb-3 text-[12.5px] font-semibold text-brand-700">Draft: only managers see it until the week is published.</p>}
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Person
          <select className={INPUT} value={form.userId || ''} onChange={set('userId')}>
            {people.map((p) => <option key={p.userId} value={p.userId}>{p.name} · {p.roleName}</option>)}
          </select>
        </label>
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Date
          <input type="date" className={INPUT} value={form.date || ''} onChange={set('date')} required />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Starts
          <input type="time" className={INPUT} value={form.start || ''} onChange={set('start')} required />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Ends
          <input type="time" className={INPUT} value={form.end || ''} onChange={set('end')} required />
          {overnight && <span className="mt-1 block text-[12px] text-mist-600">Ends the next day</span>}
        </label>
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Note <span className="font-normal text-mist-500">(optional)</span>
          <input className={INPUT} value={form.note || ''} onChange={set('note')} maxLength={500} placeholder="Front desk" />
        </label>
        {!shift && (
          <label className="flex items-start gap-2 text-[13px] text-ink-900 sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={Boolean(form.draft)} onChange={(e) => setForm((f) => ({ ...f, draft: e.target.checked }))} />
            <span>Save as a draft<span className="block text-[12px] text-mist-600">Only managers see drafts. Publish the week to send everyone their shifts at once.</span></span>
          </label>
        )}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  )
}

/** Manager: change an open shift, or give it to someone (best people first, with each person's issues). */
function OpenShiftPanel({ state, tz, ownerTracksTime, onClose, onSaved }) {
  const o = state.shift
  const [form, setForm] = useState(() => {
    const s = zonedParts(o?.startsAt, tz)
    const e = zonedParts(o?.endsAt, tz)
    return { date: s.date || state.date, start: s.time || '09:00', end: e.time || '13:00', note: o?.note || '', roleKeys: o?.roleKeys || [] }
  })
  const [roles, setRoles] = useState([])
  const [candidates, setCandidates] = useState(null)
  const [pick, setPick] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  const filled = o?.status === 'FILLED'

  useEffect(() => {
    tc.policies().then((d) => setRoles((d.roles || []).filter((r) => ownerTracksTime || String(r.key).toUpperCase() !== 'OWNER'))).catch(() => setRoles([]))
    if (o && !filled) tc.openShiftCandidates(o.id).then((d) => { setCandidates(d.candidates); setPick(d.candidates.find((c) => !c.problems.length)?.userId || '') }).catch((e) => setError(e.message))
  }, [o, filled, ownerTracksTime])

  const set = (k) => (ev) => setForm((f) => ({ ...f, [k]: ev.target.value }))
  const overnight = form.end <= form.start
  const body = () => ({
    startsAt: zonedIso(form.date, form.start, tz),
    endsAt: zonedIso(overnight ? addDays(form.date, 1) : form.date, form.end, tz),
    note: form.note,
    roleKeys: form.roleKeys,
  })

  async function save() {
    const payload = body()
    if (!confirmLongShift(payload.startsAt, payload.endsAt, overnight)) return
    setBusy(true)
    setError('')
    try {
      if (o) await tc.updateOpenShift(o.id, payload)
      else await tc.createOpenShift(payload)
      onSaved(o ? 'Open shift updated' : 'Open shift posted. People who can work it were told.')
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  async function assign() {
    setBusy(true)
    setError('')
    try {
      await tc.assignOpenShift(o.id, pick)
      onSaved(`Shift given to ${candidates.find((c) => c.userId === pick)?.name}`)
    } catch (e) {
      setError(e.message || 'Could not give the shift.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    try {
      await tc.cancelOpenShift(o.id)
      onSaved('Open shift removed')
    } catch (e) {
      setRemoving(false)
      setError(e.message)
    }
  }

  const toggleRole = (k) => setForm((f) => ({ ...f, roleKeys: f.roleKeys.includes(k) ? f.roleKeys.filter((x) => x !== k) : [...f.roleKeys, k] }))

  return (
    <SidePanel
      open
      onClose={onClose}
      title={o ? (filled ? 'Filled shift' : 'Open shift') : 'Post an open shift'}
      subtitle={o ? `${fmtDay(o.date)}, ${fmtClock(o.startsAt, tz)} – ${fmtClock(o.endsAt, tz)}` : 'Everyone who can work it is asked to pick it up.'}
      footer={!filled && (
        <>
          {error && <p className="mr-auto max-w-[45%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          {o && <Button variant="danger" onClick={() => setRemoving(true)} disabled={busy}>Remove</Button>}
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : o ? 'Save changes' : 'Post open shift'}</Button>
        </>
      )}
    >
      {filled ? (
        <p className="m-0 text-[13.5px] text-ink-900">Filled by <b>{o.filledByName}</b>. It&apos;s on their schedule now.</p>
      ) : (
        <div className="space-y-5">
          {o?.source === 'TIME_OFF' && <p className="m-0 rounded-[5px] bg-mist-50 px-3 py-2 text-[12.5px] text-mist-700">Posted automatically when {o.releasedByName}&apos;s time off was approved.</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-[13px] font-medium text-ink-900">Date<input type="date" className={INPUT} value={form.date} onChange={set('date')} /></label>
            <label className="text-[13px] font-medium text-ink-900">Starts<input type="time" className={INPUT} value={form.start} onChange={set('start')} /></label>
            <label className="text-[13px] font-medium text-ink-900">Ends<input type="time" className={INPUT} value={form.end} onChange={set('end')} />{overnight && <span className="mt-1 block text-[12px] text-mist-600">Ends the next day</span>}</label>
            <label className="text-[13px] font-medium text-ink-900 sm:col-span-3">Note<input className={INPUT} value={form.note} onChange={set('note')} maxLength={500} placeholder="Extra front desk cover" /></label>
          </div>
          {roles.length > 0 && (
            <div>
              <p className="m-0 text-[13px] font-medium text-ink-900">Who can pick it up</p>
              <p className="m-0 text-[12px] text-mist-600">Leave all off for anyone.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {roles.map((r) => (
                  <button key={r.key} type="button" onClick={() => toggleRole(r.key)}
                    className={`rounded-[5px] border px-2.5 py-1 text-[12.5px] font-semibold ${form.roleKeys.includes(r.key) ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-mist-300 bg-white text-ink-900 hover:bg-mist-25'}`}>
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {o && (
            <div>
              <p className="m-0 text-[13px] font-semibold text-ink-950">Give it to someone</p>
              <p className="m-0 text-[12px] text-mist-600">Best first: no issues, then fewest hours this week.</p>
              {!candidates && <p className="text-[13px] text-mist-600">Loading…</p>}
              <div className="mt-2 divide-y divide-mist-100 rounded-[5px] border border-mist-200">
                {(candidates || []).map((c) => (
                  <label key={c.userId} className="flex cursor-pointer items-start gap-2.5 px-3 py-2 hover:bg-mist-25">
                    <input type="radio" name="candidate" className="mt-1" checked={pick === c.userId} onChange={() => setPick(c.userId)} />
                    <span className="flex-1">
                      <span className="flex justify-between gap-2 text-[13px]">
                        <b className="text-ink-950">{c.name}</b>
                        <span className="font-mono text-mist-600">{fmtMins(c.weekMinutes)} this week</span>
                      </span>
                      <span className="block text-[12px] text-mist-500">{c.roleName}</span>
                      {c.problems.length === 0
                        ? <span className="block text-[12px] font-semibold text-brand-700">No issues</span>
                        : c.problems.map((x) => <span key={x} className="block text-[12px] font-semibold text-sun-700">{x}</span>)}
                    </span>
                  </label>
                ))}
              </div>
              <Button className="mt-3" onClick={assign} disabled={busy || !pick}>Give the shift</Button>
            </div>
          )}
        </div>
      )}
      <ConfirmModal open={removing} title="Remove this open shift?" message="People who asked for it are told." confirmLabel="Remove" onConfirm={remove} onClose={() => setRemoving(false)} />
    </SidePanel>
  )
}

/** Staff: pick up an open shift. */
function PickUpModal({ shift: o, tz, onClose, onDone }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true)
    setError('')
    try {
      const t = await tc.pickUpShift(o.id)
      onDone(t.status === 'APPROVED' ? 'The shift is yours' : 'Asked a manager: they’ll approve or deny it')
    } catch (e) {
      setError(e.message || 'Could not pick up the shift.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title="Pick up this shift?"
      footer={(
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={go} disabled={busy || o.requestedByMe}>{o.requestedByMe ? 'Already asked' : busy ? 'Working…' : 'Pick it up'}</Button>
        </>
      )}
    >
      <p className="m-0 text-[13.5px] text-ink-900">
        <b>{fmtDay(o.date)}, {fmtClock(o.startsAt, tz)} – {fmtClock(o.endsAt, tz)}</b>
        {o.note && <span className="block text-mist-600">{o.note}</span>}
      </p>
      {o.myProblems.length === 0 ? (
        <p className="m-0 mt-3 text-[13px] text-brand-700">You pass every check, so it may be yours right away.</p>
      ) : (
        <div className="mt-3 text-[13px] text-ink-900">
          A manager has to approve it because:
          <ul className="m-0 mt-1 list-disc pl-5 text-sun-700">{o.myProblems.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
    </Modal>
  )
}

/** Staff: offer one of your shifts to the team. */
function OfferModal({ shift: s, tz, onClose, onDone }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const past = new Date(s.startsAt) <= new Date()
  async function go() {
    setBusy(true)
    setError('')
    try {
      await tc.giveAwayShift(s.id, { note })
      onDone('Shift offered. People who can work it were told.')
    } catch (e) {
      setError(e.message || 'Could not offer the shift.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="sm"
      onClose={onClose}
      title="Your shift"
      footer={(
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {!past && !s.offerId && <Button onClick={go} disabled={busy}>{busy ? 'Working…' : 'Offer to the team'}</Button>}
        </>
      )}
    >
      <p className="m-0 text-[13.5px] text-ink-900">
        <b>{fmtDay(s.date)}, {fmtClock(s.startsAt, tz)} – {fmtClock(s.endsAt, tz)}</b>
        {s.note && <span className="block text-mist-600">{s.note}</span>}
      </p>
      {s.offerId ? (
        <p className="m-0 mt-3 text-[13px] text-mist-700">You&apos;re offering this shift. It stays yours until someone takes it.</p>
      ) : past ? null : (
        <>
          <p className="m-0 mt-3 text-[13px] text-mist-700">Can&apos;t work it? Offer it. Colleagues who pass every check are told, and when one takes it, it moves to them. It stays yours until then.</p>
          <input className={INPUT} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Reason (optional)" />
        </>
      )}
    </Modal>
  )
}

