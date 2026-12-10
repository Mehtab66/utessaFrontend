import { useEffect, useState } from 'react'
import { Alert, Button, Card, ConfirmModal, DataTable, Loading, Modal, Pill, PromptModal, bulkResult, eachRow, useToast } from '../crm/ui'
import { tc } from './timeclockApi'
import { addDays, fmtClock, fmtDateTime, fmtDay, fmtHours, fmtPay, fmtRange, todayIn, zonedIso, zonedParts } from './tcShared'

const INPUT = 'mt-1 w-full rounded-[5px] border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

export const PAYROLL_FORMATS = [
  { value: 'GENERIC', label: 'Standard CSV (every column)' },
  { value: 'GUSTO', label: 'Gusto' },
  { value: 'ADP', label: 'ADP' },
  { value: 'PAYCHEX', label: 'Paychex' },
  { value: 'QUICKBOOKS', label: 'QuickBooks Payroll' },
]

const FIX_STATUS = {
  PENDING: { label: 'Waiting for a manager', tone: 'amber' },
  APPROVED: { label: 'Fixed', tone: 'green' },
  DENIED: { label: 'Not approved', tone: 'red' },
  CANCELLED: { label: 'Cancelled', tone: 'gray' },
}

const span = (a, b, tz) => (a ? `${fmtClock(a, tz)} – ${b ? fmtClock(b, tz) : '…'}` : '—')

/* ═══════════════════════════════════════════════════════════════════════
   Asking for a fix (staff)
   ═══════════════════════════════════════════════════════════════════════ */

/** Ask a manager to fix a shift's times ({ entry }) or to add a missing shift ({ date }). */
export function FixModal({ state, tz, onClose, onSent }) {
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const entry = state?.entry

  useEffect(() => {
    if (!state) return
    const inP = zonedParts(entry?.clockIn, tz)
    const outP = zonedParts(entry?.clockOut, tz)
    setForm({
      date: inP.date || state.date || todayIn(tz),
      inTime: inP.time || '09:00',
      outTime: outP.time || '17:00',
      breakMinutes: String(entry?.breakMinutes ?? 30),
      reason: '',
    })
    setError('')
  }, [state, entry, tz])

  if (!state) return null
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function send(e) {
    e?.preventDefault()
    if (!form.reason.trim()) return setError('Say what happened, so your manager knows.')
    const outDate = form.outTime <= form.inTime ? addDays(form.date, 1) : form.date
    setBusy(true)
    setError('')
    try {
      const f = await tc.requestFix({
        entryId: entry?.id,
        clockIn: zonedIso(form.date, form.inTime, tz),
        clockOut: zonedIso(outDate, form.outTime, tz),
        breakMinutes: Number(form.breakMinutes) || 0,
        reason: form.reason,
      })
      onSent(f.status === 'APPROVED' ? 'It matched your schedule, so it was fixed right away' : 'Sent to your manager')
    } catch (err) {
      setError(err.message || 'Could not send the request.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      size="md"
      title={entry ? 'Ask to fix this shift' : 'Ask to add a missing shift'}
      subtitle={entry
        ? `Now ${fmtDay(entry.workDate)}, ${span(entry.clockIn, entry.clockOut, tz)}. Times are in ${tz}.`
        : `Times are in ${tz}. If it matches your schedule it is added right away.`}
      onClose={onClose}
      footer={(
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send request'}</Button>
        </>
      )}
    >
      <form onSubmit={send} className="grid gap-3 sm:grid-cols-2">
        {!entry && (
          <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
            Date
            <input type="date" className={INPUT} value={form.date || ''} max={todayIn(tz)} onChange={set('date')} />
          </label>
        )}
        <label className="text-[13px] font-medium text-ink-900">
          Clock in
          <input type="time" className={INPUT} value={form.inTime || ''} onChange={set('inTime')} />
        </label>
        <label className="text-[13px] font-medium text-ink-900">
          Clock out
          <input type="time" className={INPUT} value={form.outTime || ''} onChange={set('outTime')} />
        </label>
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          Unpaid breaks (minutes)
          <input type="number" min="0" step="5" className={`${INPUT} max-w-32`} value={form.breakMinutes ?? ''} onChange={set('breakMinutes')} />
        </label>
        <label className="text-[13px] font-medium text-ink-900 sm:col-span-2">
          What happened
          <input className={INPUT} value={form.reason || ''} onChange={set('reason')} maxLength={500} placeholder="Forgot to clock out" />
        </label>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   The list of fix requests (managers decide, staff cancel their own)
   ═══════════════════════════════════════════════════════════════════════ */

export function FixesCard({ fixes, tz, title = 'Time fixes', subtitle, showPerson = true, onDone }) {
  const [denying, setDenying] = useState(null)
  if (!fixes?.length) return null
  return (
    <Card title={title} subtitle={subtitle} className="mb-4">
      <DataTable
        rows={fixes}
        columns={[
          ...(showPerson ? [{ key: 'userName', label: 'Person', render: (f) => <span className="font-semibold text-ink-950">{f.userName}</span> }] : []),
          { key: 'date', label: 'Day', render: (f) => fmtDay(f.date) },
          {
            key: 'change', label: 'Change',
            render: (f) => (
              <span>
                {f.entryId && f.oldClockIn
                  ? <><span className="text-mist-500 line-through">{span(f.oldClockIn, f.oldClockOut, tz)}</span> → </>
                  : !f.entryId ? <span className="text-mist-600">Add </span> : null}
                <b className="font-semibold text-ink-950">{span(f.clockIn, f.clockOut, tz)}</b>
                {f.breakMinutes > 0 && <span className="text-mist-600"> · {f.breakMinutes} min break</span>}
              </span>
            ),
          },
          { key: 'reason', label: 'Reason', render: (f) => <span className="text-mist-700">“{f.reason}”</span> },
          {
            key: 'status', label: 'Status',
            render: (f) => (
              <span className="flex flex-col items-start gap-0.5">
                <Pill tone={FIX_STATUS[f.status]?.tone} dot>{FIX_STATUS[f.status]?.label || f.status}</Pill>
                {f.decidedByName && f.status !== 'PENDING' && (
                  <span className="text-[11.5px] text-mist-500">{f.decidedByName}{f.decidedAt ? `, ${fmtDateTime(f.decidedAt, tz)}` : ''}</span>
                )}
                {f.decisionNote && <span className="text-[11.5px] text-mist-600">“{f.decisionNote}”</span>}
              </span>
            ),
          },
        ]}
        actions={(rows) => {
          const out = []
          if (rows.every((r) => r.canDecide)) {
            out.push({ label: 'Approve', tone: 'primary', onClick: async () => { const r = await eachRow(rows, (f) => tc.approveFix(f.id)); onDone(bulkResult('fixed', r), r.failed) } })
            out.push({ label: 'Deny', onClick: () => setDenying(rows) })
          }
          if (rows.every((r) => r.canCancel)) {
            out.push({ label: 'Cancel request', tone: 'danger', confirm: { title: 'Cancel this request?', message: 'Your time stays as it is.' },
              onClick: async () => { const r = await eachRow(rows, (f) => tc.cancelFix(f.id)); onDone(bulkResult('cancelled', r), r.failed) } })
          }
          return out
        }}
      />
      <PromptModal
        open={Boolean(denying)}
        title={denying?.length > 1 ? `Deny ${denying.length} requests?` : 'Deny this request?'}
        label="Tell them why"
        required
        confirmLabel="Deny"
        onClose={() => setDenying(null)}
        onConfirm={async (note) => {
          const r = await eachRow(denying, (f) => tc.denyFix(f.id, note))
          setDenying(null)
          onDone(bulkResult('denied', r), r.failed)
        }}
      />
    </Card>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   A pay period's close state (payroll and approvals pages)
   ═══════════════════════════════════════════════════════════════════════ */

/** Closed: who closed it and when, with Reopen. Not closed but ended: a Close button. */
export function PeriodBanner({ closed, periodStart, periodEnd, tz, canClose, onChanged }) {
  const [asking, setAsking] = useState(null) // 'close' | 'reopen'
  const [error, setError] = useState('')
  const ended = periodEnd && periodEnd < todayIn(tz)
  if (!closed && !(canClose && ended)) return null

  async function run() {
    try {
      if (asking === 'close') await tc.closePeriod(periodStart)
      else await tc.reopenPeriod(periodStart)
      setAsking(null)
      setError('')
      onChanged(asking === 'close' ? 'Pay period closed' : 'Pay period reopened')
    } catch (e) {
      setAsking(null)
      setError(e.message)
    }
  }

  return (
    <>
      {closed ? (
        <Alert tone="ok">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Closed {closed.autoClosed ? 'automatically' : `by ${closed.closedByName}`} on {fmtDateTime(closed.closedAt, tz)}, after every timesheet was approved.
              {closed.exportedAt ? ` Payroll file downloaded ${fmtDateTime(closed.exportedAt, tz)}.` : ' Download the payroll file next.'}
              {' '}Time in this period is locked.
            </span>
            <Button size="sm" variant="secondary" onClick={() => setAsking('reopen')}>Reopen</Button>
          </span>
        </Alert>
      ) : (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-mist-200 bg-white px-4 py-2.5 text-[13px] text-mist-700">
          <span>This pay period has ended. Close it once everything is approved: time is locked and the totals are kept as sent to payroll.</span>
          <Button size="sm" onClick={() => setAsking('close')}>Close pay period</Button>
        </div>
      )}
      <Alert>{error}</Alert>
      <ConfirmModal
        open={Boolean(asking)}
        title={asking === 'close' ? `Close ${fmtRange(periodStart, periodEnd)}?` : `Reopen ${fmtRange(periodStart, periodEnd)}?`}
        message={asking === 'close'
          ? 'Nobody can change time in this period after it is closed. You can reopen it later if something was missed.'
          : 'Time in this period can be changed again. If payroll was already run, send the corrected file to your provider.'}
        confirmLabel={asking === 'close' ? 'Close period' : 'Reopen'}
        danger={asking === 'reopen'}
        onConfirm={run}
        onClose={() => setAsking(null)}
      />
    </>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Payroll automation rules (payroll page, Automation tab)
   ═══════════════════════════════════════════════════════════════════════ */

export function PayrollRulesTab({ tz }) {
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, showToast] = useToast()

  useEffect(() => {
    tc.payrollRules().then((r) => setForm({
      ...r,
      dtOn: r.dailyDtHours != null, dailyDtHours: r.dailyDtHours ?? 12,
      warnOn: r.otWarningHours != null, otWarningHours: r.otWarningHours ?? 4,
    })).catch((e) => setError(e.message))
  }, [])

  if (!form && !error) return <Loading label="Loading…" />
  if (!form) return <Alert>{error}</Alert>
  const check = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.checked }))
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save() {
    setBusy(true)
    setError('')
    try {
      const r = await tc.savePayrollRules({
        autoSubmitTimesheets: form.autoSubmitTimesheets,
        autoApproveTimesheets: form.autoApproveTimesheets,
        timesheetGraceHours: Number(form.timesheetGraceHours) || 0,
        autoApplyFixes: form.autoApplyFixes,
        dailyDtHours: form.dtOn ? Number(form.dailyDtHours) || null : null,
        dtMultiplier: Number(form.dtMultiplier) || 2,
        otWarningHours: form.warnOn ? Number(form.otWarningHours) || null : null,
        weeklySummary: form.weeklySummary,
        autoClosePeriods: form.autoClosePeriods,
        payrollFormat: form.payrollFormat,
      })
      setForm((f) => ({ ...f, recentPeriods: r.recentPeriods }))
      showToast('Rules saved')
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  const row = ({ k, title, hint, children }) => (
    <label key={k} className="flex items-start gap-2.5 py-2">
      <input type="checkbox" className="mt-0.5" checked={Boolean(form[k])} onChange={check(k)} />
      <span className="text-[13.5px] text-ink-950">
        {title}
        <span className="block text-[12.5px] text-mist-600">{hint}</span>
        {form[k] && children}
      </span>
    </label>
  )
  const hrs = (v) => (v == null ? null : Number(v))

  return (
    <div>
      {toast}
      <Alert>{error}</Alert>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Timesheets" subtitle="Managers only see the ones that need a decision.">
          {row({ k: 'autoSubmitTimesheets', title: 'Send timesheets in for people', hint: 'When the pay period ends, timesheets nobody submitted are sent to managers.' })}
          {row({ k: 'autoApproveTimesheets', title: 'Approve timesheets with nothing to check', hint: 'No missed clock-out, missed shift, hand-made change, skipped meal break or waiting fix. The rest wait for a manager, with the reason.' })}
          <label className="block py-2 text-[13.5px] text-ink-950">
            Wait this many hours after the period ends first
            <span className="block text-[12.5px] text-mist-600">Gives people time to fix their own time.</span>
            <input type="number" min={0} max={168} className={`${INPUT} max-w-28`} value={form.timesheetGraceHours} onChange={set('timesheetGraceHours')} />
          </label>
          {row({ k: 'autoApplyFixes', title: 'Apply time fixes that match the schedule', hint: 'A forgotten clock-out fixed to the scheduled end, or a missing shift that matches a scheduled one. Everything else waits for a manager.' })}
          {row({ k: 'autoClosePeriods', title: 'Close the pay period when everything is approved', hint: 'Time is locked and managers are told payroll is ready.' })}
        </Card>
        <Card title="Overtime and pay" subtitle={`Overtime: after ${hrs(form.dailyOtHours) ? `${hrs(form.dailyOtHours)}h a day or ` : ''}${hrs(form.weeklyOtHours) ?? '—'}h a week, at ${hrs(form.otMultiplier) ?? 1.5}x (in Time Clock settings).`}>
          {row({ k: 'dtOn', title: 'Pay double time for long days', hint: 'Required in some states (for example California).', children: (
            <span className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
              After <input type="number" min={1} max={24} step="0.5" className={`${INPUT} mt-0 max-w-20`} value={form.dailyDtHours} onChange={set('dailyDtHours')} /> hours a day, at
              <input type="number" min={1} max={5} step="0.25" className={`${INPUT} mt-0 max-w-20`} value={form.dtMultiplier} onChange={set('dtMultiplier')} /> x pay
            </span>
          ) })}
          {row({ k: 'warnOn', title: 'Warn before weekly overtime', hint: 'Managers and the person get an alert, and managers hear when the schedule will push someone into overtime.', children: (
            <span className="mt-1 flex items-center gap-2 text-[13px]">
              <input type="number" min={1} max={40} className={`${INPUT} mt-0 max-w-20`} value={form.otWarningHours} onChange={set('otWarningHours')} /> hours before overtime starts
            </span>
          ) })}
          {row({ k: 'weeklySummary', title: 'Monday summary for managers', hint: 'Last week’s hours, overtime, late clock-ins and missed shifts in one alert.' })}
          <label className="block py-2 text-[13.5px] text-ink-950">
            Payroll provider
            <span className="block text-[12.5px] text-mist-600">The payroll file is laid out for this provider. Check the columns against your provider’s import once.</span>
            <select className={`${INPUT} max-w-72`} value={form.payrollFormat} onChange={set('payrollFormat')}>
              {PAYROLL_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </label>
        </Card>
      </div>
      <div className="mt-4 flex justify-end">
        <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save rules'}</Button>
      </div>

      {form.recentPeriods?.length > 0 && (
        <Card title="Closed pay periods" className="mt-4">
          <DataTable
            rows={form.recentPeriods}
            columns={[
              { key: 'periodStart', label: 'Pay period', render: (p) => <span className="font-semibold text-ink-950">{fmtRange(p.periodStart, p.periodEnd)}</span> },
              { key: 'closedByName', label: 'Closed', render: (p) => `${p.autoClosed ? 'Automatically' : p.closedByName}, ${fmtDateTime(p.closedAt, tz)}` },
              { key: 'people', label: 'People', align: 'right' },
              { key: 'regularMinutes', label: 'Regular', align: 'right', render: (p) => <span className="font-mono">{fmtHours(p.regularMinutes)}</span> },
              { key: 'overtimeMinutes', label: 'Overtime', align: 'right', render: (p) => <span className="font-mono">{fmtHours(p.overtimeMinutes + p.doubleMinutes)}</span> },
              { key: 'grossPay', label: 'Gross pay', align: 'right', render: (p) => <span className="font-mono font-semibold">{p.grossPay == null ? '—' : fmtPay(p.grossPay)}</span> },
              { key: 'exportedAt', label: 'Payroll file', render: (p) => (p.exportedAt ? <Pill tone="green" dot>Downloaded</Pill> : <Pill tone="amber" dot>Not yet</Pill>) },
            ]}
          />
        </Card>
      )}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Employee ID at the payroll provider
   ═══════════════════════════════════════════════════════════════════════ */

export function PayrollIdModal({ row, onClose, onSaved }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (row) { setValue(row.payrollId || ''); setError('') } }, [row])
  if (!row) return null
  async function save() {
    setBusy(true)
    try {
      await tc.setPayrollId(row.userId, value.trim() || null)
      onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="sm"
      title={`Employee ID for ${row.name}`}
      onClose={onClose}
      footer={(
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-danger-600">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </>
      )}
    >
      <label className="block text-[13px] font-medium text-ink-900">
        The ID your payroll provider uses (ADP file number, Paychex employee ID…)
        <input className={INPUT} value={value} maxLength={50} onChange={(e) => setValue(e.target.value)} placeholder="Leave empty to remove" />
      </label>
    </Modal>
  )
}
