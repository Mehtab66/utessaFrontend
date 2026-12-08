import { useEffect, useState } from 'react'
import { Alert, Button, Card, Loading, PageHeader, useToast } from '../crm/ui'
import { tc } from './timeclockApi'
import { fmtRange } from './tcShared'

const INPUT = 'mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 disabled:bg-mist-25 disabled:text-mist-600'
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
const cap = (d) => d.charAt(0) + d.slice(1).toLowerCase()

function timeZones(current) {
  let list = []
  try { list = Intl.supportedValuesOf('timeZone') } catch { list = [] }
  if (!list.length) list = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'UTC']
  if (current && !list.includes(current)) list = [current, ...list]
  return list
}

/** Pay period, overtime, rounding and staff self-corrections. Managers can read; owners and admins edit. */
export default function TimeClockSettingsPage() {
  const [settings, setSettings] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, showToast] = useToast()

  useEffect(() => {
    tc.settings()
      .then((s) => { setSettings(s); setForm(toForm(s)) })
      .catch((e) => setError(e.message || 'Could not load settings.'))
  }, [])

  if (!form && !error) return <Loading label="Loading settings…" />
  if (!form) return <Alert>{error}</Alert>

  const readOnly = !settings.canEdit
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const s = await tc.saveSettings({
        timezone: form.timezone,
        payPeriod: form.payPeriod,
        periodAnchor: form.periodAnchor || null,
        weekStart: form.weekStart,
        weeklyOtHours: form.weeklyOt ? Number(form.weeklyOtHours) : 0,
        dailyOtHours: form.dailyOt ? Number(form.dailyOtHours) : 0,
        roundingMinutes: Number(form.roundingMinutes),
        allowManualEntries: form.allowManualEntries,
        restBreakMinutes: Number(form.restBreakMinutes),
        restBreakPaid: form.restBreakPaid,
        mealBreakMinutes: Number(form.mealBreakMinutes),
        mealBreakAfterHours: form.mealAsk ? Number(form.mealBreakAfterHours) : 0,
        autoClockOutHours: form.autoClockOut ? Number(form.autoClockOutHours) : 0,
        otMultiplier: Number(form.otMultiplier),
        lateGraceMinutes: Number(form.lateGraceMinutes),
        earlyClockInMinutes: form.earlyLimit ? Number(form.earlyClockInMinutes) : -1,
        trackBalances: form.trackBalances,
        ptoAccrualPerHours: form.ptoAccrue ? Number(form.ptoAccrualPerHours) : 0,
        ptoCapHours: form.ptoCap ? Number(form.ptoCapHours) : 0,
        sickAccrualPerHours: form.sickAccrue ? Number(form.sickAccrualPerHours) : 0,
        sickCapHours: form.sickCap ? Number(form.sickCapHours) : 0,
        emailAlerts: form.emailAlerts,
      })
      setSettings(s)
      setForm(toForm(s))
      showToast('Settings saved')
    } catch (err) {
      setError(err.message || 'Could not save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      {toast}
      <PageHeader
        title="Time clock settings"
        subtitle={`Current pay period: ${fmtRange(settings.currentPeriodStart, settings.currentPeriodEnd)}`}
      />
      {readOnly && <Alert tone="warn">Only the practice owner or an admin can change these settings.</Alert>}
      <Alert>{error}</Alert>

      <form onSubmit={save} className="grid gap-4 lg:grid-cols-2">
        <Card title="Pay period" subtitle="How often you run payroll">
          <div className="grid gap-3">
            <label className="text-[13px] font-medium text-ink-900">
              Pay frequency
              <select className={INPUT} value={form.payPeriod} onChange={set('payPeriod')} disabled={readOnly}>
                <option value="WEEKLY">Every week</option>
                <option value="BIWEEKLY">Every two weeks</option>
                <option value="SEMI_MONTHLY">Twice a month (1st–15th, 16th–end)</option>
              </select>
            </label>
            {form.payPeriod !== 'SEMI_MONTHLY' && (
              <label className="text-[13px] font-medium text-ink-900">
                A day in the first week of any pay period
                <input type="date" className={INPUT} value={form.periodAnchor} onChange={set('periodAnchor')} disabled={readOnly} />
                <span className="mt-1 block text-[12px] font-normal text-mist-600">Periods start on the first day of that workweek.</span>
              </label>
            )}
            <label className="text-[13px] font-medium text-ink-900">
              Workweek starts on
              <select className={INPUT} value={form.weekStart} onChange={set('weekStart')} disabled={readOnly}>
                {DAYS.map((d) => <option key={d} value={d}>{cap(d)}</option>)}
              </select>
            </label>
            <label className="text-[13px] font-medium text-ink-900">
              Practice time zone
              <select className={INPUT} value={form.timezone} onChange={set('timezone')} disabled={readOnly}>
                {timeZones(form.timezone).map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
              </select>
              <span className="mt-1 block text-[12px] font-normal text-mist-600">Days, weeks and pay periods follow this time zone.</span>
            </label>
          </div>
        </Card>

        <Card title="Overtime" subtitle="Check your state's rules (for example California pays daily overtime after 8 hours)">
          <div className="grid gap-3">
            <label className="flex items-start gap-2.5 text-[13px] text-ink-900">
              <input type="checkbox" className="mt-0.5" checked={form.weeklyOt} onChange={set('weeklyOt')} disabled={readOnly} />
              <span>
                <span className="font-medium">Weekly overtime</span>
                <span className="block text-mist-600">Hours over the weekly limit in a workweek</span>
              </span>
            </label>
            {form.weeklyOt && (
              <label className="text-[13px] font-medium text-ink-900">
                Weekly limit (hours)
                <input type="number" min="1" max="168" step="0.5" className={INPUT} value={form.weeklyOtHours} onChange={set('weeklyOtHours')} disabled={readOnly} />
              </label>
            )}
            <label className="flex items-start gap-2.5 text-[13px] text-ink-900">
              <input type="checkbox" className="mt-0.5" checked={form.dailyOt} onChange={set('dailyOt')} disabled={readOnly} />
              <span>
                <span className="font-medium">Daily overtime</span>
                <span className="block text-mist-600">Hours over the daily limit in one day (counted before weekly overtime)</span>
              </span>
            </label>
            {form.dailyOt && (
              <label className="text-[13px] font-medium text-ink-900">
                Daily limit (hours)
                <input type="number" min="1" max="24" step="0.5" className={INPUT} value={form.dailyOtHours} onChange={set('dailyOtHours')} disabled={readOnly} />
              </label>
            )}
          </div>
        </Card>

        <Card title="Rounding" subtitle="Applied to finished shifts when hours are totalled">
          <label className="text-[13px] font-medium text-ink-900">
            Round clock-in and clock-out to the nearest
            <select className={INPUT} value={form.roundingMinutes} onChange={set('roundingMinutes')} disabled={readOnly}>
              <option value="0">No rounding (exact minute)</option>
              <option value="5">5 minutes</option>
              <option value="6">6 minutes (tenth of an hour)</option>
              <option value="10">10 minutes</option>
              <option value="15">15 minutes (quarter hour)</option>
            </select>
          </label>
        </Card>

        <Card title="Corrections" subtitle="Who can fix mistakes">
          <label className="flex items-start gap-2.5 text-[13px] text-ink-900">
            <input type="checkbox" className="mt-0.5" checked={form.allowManualEntries} onChange={set('allowManualEntries')} disabled={readOnly} />
            <span>
              <span className="font-medium">Staff can add missed shifts and fix their own time</span>
              <span className="block text-mist-600">Until they submit their timesheet. Every change needs a reason and is kept in the history. Managers can always correct time.</span>
            </span>
          </label>
        </Card>

        <Card title="Breaks" subtitle="Check your state's rest and meal break rules">
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-[13px] font-medium text-ink-900">
                Rest break length (minutes)
                <input type="number" min="1" max="60" className={INPUT} value={form.restBreakMinutes} onChange={set('restBreakMinutes')} disabled={readOnly} />
              </label>
              <label className="text-[13px] font-medium text-ink-900">
                Meal break length (minutes)
                <input type="number" min="5" max="120" className={INPUT} value={form.mealBreakMinutes} onChange={set('mealBreakMinutes')} disabled={readOnly} />
              </label>
            </div>
            <Check checked={form.restBreakPaid} onChange={set('restBreakPaid')} disabled={readOnly} title="Rest breaks are paid"
              hint="Paid up to the length above. Time past it is unpaid and flagged. Meal breaks are always unpaid." />
            <Check checked={form.mealAsk} onChange={set('mealAsk')} disabled={readOnly} title="Ask about the meal break at clock-out"
              hint="On long shifts with no meal break, staff confirm whether they took one or worked through it." />
            {form.mealAsk && (
              <label className="text-[13px] font-medium text-ink-900">
                Ask when the shift is longer than (hours)
                <input type="number" min="1" max="16" step="0.5" className={INPUT} value={form.mealBreakAfterHours} onChange={set('mealBreakAfterHours')} disabled={readOnly} />
              </label>
            )}
          </div>
        </Card>

        <Card title="Missed clock-outs and lateness" subtitle="Compared with the schedule">
          <div className="grid gap-3">
            <Check checked={form.autoClockOut} onChange={set('autoClockOut')} disabled={readOnly} title="Clock people out automatically"
              hint="Closes a shift left open too long. The person and managers get an alert to fix the real end time." />
            {form.autoClockOut && (
              <label className="text-[13px] font-medium text-ink-900">
                After this many hours
                <input type="number" min="4" max="24" step="0.5" className={INPUT} value={form.autoClockOutHours} onChange={set('autoClockOutHours')} disabled={readOnly} />
              </label>
            )}
            <label className="text-[13px] font-medium text-ink-900">
              Late grace period (minutes)
              <input type="number" min="0" max="60" className={INPUT} value={form.lateGraceMinutes} onChange={set('lateGraceMinutes')} disabled={readOnly} />
              <span className="mt-1 block text-[12px] font-normal text-mist-600">Punches within this many minutes of the scheduled time aren&apos;t marked late or early.</span>
            </label>
            <Check checked={form.earlyLimit} onChange={set('earlyLimit')} disabled={readOnly} title="Limit early clock-in"
              hint="On days with a scheduled shift, staff can't clock in long before it starts. Unscheduled days aren't limited." />
            {form.earlyLimit && (
              <label className="text-[13px] font-medium text-ink-900">
                Earliest clock-in before the shift (minutes)
                <input type="number" min="0" max="240" className={INPUT} value={form.earlyClockInMinutes} onChange={set('earlyClockInMinutes')} disabled={readOnly} />
              </label>
            )}
          </div>
        </Card>

        <Card title="Overtime pay" subtitle="Used for gross pay in payroll">
          <label className="text-[13px] font-medium text-ink-900">
            Overtime pay rate
            <select className={INPUT} value={form.otMultiplier} onChange={set('otMultiplier')} disabled={readOnly}>
              <option value="1.5">1.5x the hourly rate (time and a half)</option>
              <option value="2">2x the hourly rate (double time)</option>
              <option value="1">1x (no extra pay)</option>
            </select>
          </label>
        </Card>

        <Card title="Time off balances" subtitle="Hours are earned when a timesheet is approved">
          <div className="grid gap-3">
            <Check checked={form.trackBalances} onChange={set('trackBalances')} disabled={readOnly} title="Limit time off to the balance"
              hint="Vacation and personal use paid time off; sick uses sick time. Holiday, bereavement and unpaid leave don't use a balance." />
            <Check checked={form.ptoAccrue} onChange={set('ptoAccrue')} disabled={readOnly} title="Earn paid time off from hours worked" />
            {form.ptoAccrue && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-[13px] font-medium text-ink-900">
                  1 hour for every … hours worked
                  <input type="number" min="1" step="0.5" className={INPUT} value={form.ptoAccrualPerHours} onChange={set('ptoAccrualPerHours')} disabled={readOnly} />
                </label>
                <label className="text-[13px] font-medium text-ink-900">
                  <span className="flex items-center gap-2"><input type="checkbox" checked={form.ptoCap} onChange={set('ptoCap')} disabled={readOnly} /> Cap (hours)</span>
                  <input type="number" min="1" className={INPUT} value={form.ptoCapHours} onChange={set('ptoCapHours')} disabled={readOnly || !form.ptoCap} />
                </label>
              </div>
            )}
            <Check checked={form.sickAccrue} onChange={set('sickAccrue')} disabled={readOnly} title="Earn sick time from hours worked" hint="Many states require 1 hour per 30 hours worked." />
            {form.sickAccrue && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-[13px] font-medium text-ink-900">
                  1 hour for every … hours worked
                  <input type="number" min="1" step="0.5" className={INPUT} value={form.sickAccrualPerHours} onChange={set('sickAccrualPerHours')} disabled={readOnly} />
                </label>
                <label className="text-[13px] font-medium text-ink-900">
                  <span className="flex items-center gap-2"><input type="checkbox" checked={form.sickCap} onChange={set('sickCap')} disabled={readOnly} /> Cap (hours)</span>
                  <input type="number" min="1" className={INPUT} value={form.sickCapHours} onChange={set('sickCapHours')} disabled={readOnly || !form.sickCap} />
                </label>
              </div>
            )}
          </div>
        </Card>

        <Card title="Alerts" subtitle="Shown under the bell in the top bar">
          <Check checked={form.emailAlerts} onChange={set('emailAlerts')} disabled={readOnly} title="Also send alerts by email"
            hint="Timesheets to approve, time off requests and answers, automatic clock-outs, people not in for their shift, schedule changes." />
        </Card>

        {!readOnly && (
          <div className="flex justify-end lg:col-span-2">
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
          </div>
        )}
      </form>
    </div>
  )
}

function Check({ checked, onChange, disabled, title, hint }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] text-ink-900">
      <input type="checkbox" className="mt-0.5" checked={Boolean(checked)} onChange={onChange} disabled={disabled} />
      <span>
        <span className="font-medium">{title}</span>
        {hint && <span className="block text-mist-600">{hint}</span>}
      </span>
    </label>
  )
}

const num = (v, d) => (v != null ? String(Number(v)) : d)

function toForm(s) {
  return {
    restBreakMinutes: String(s.restBreakMinutes ?? 10),
    restBreakPaid: s.restBreakPaid ?? true,
    mealBreakMinutes: String(s.mealBreakMinutes ?? 30),
    mealAsk: s.mealBreakAfterHours != null,
    mealBreakAfterHours: num(s.mealBreakAfterHours, '6'),
    autoClockOut: s.autoClockOutHours != null,
    autoClockOutHours: num(s.autoClockOutHours, '12'),
    otMultiplier: String(Number(s.otMultiplier ?? 1.5)),
    lateGraceMinutes: String(s.lateGraceMinutes ?? 5),
    earlyLimit: s.earlyClockInMinutes != null,
    earlyClockInMinutes: num(s.earlyClockInMinutes, '15'),
    trackBalances: Boolean(s.trackBalances),
    ptoAccrue: s.ptoAccrualPerHours != null,
    ptoAccrualPerHours: num(s.ptoAccrualPerHours, '20'),
    ptoCap: s.ptoCapHours != null,
    ptoCapHours: num(s.ptoCapHours, '80'),
    sickAccrue: s.sickAccrualPerHours != null,
    sickAccrualPerHours: num(s.sickAccrualPerHours, '30'),
    sickCap: s.sickCapHours != null,
    sickCapHours: num(s.sickCapHours, '40'),
    emailAlerts: s.emailAlerts ?? true,
    timezone: s.timezone,
    payPeriod: s.payPeriod,
    periodAnchor: s.periodAnchor || '',
    weekStart: s.weekStart,
    weeklyOt: s.weeklyOtHours != null,
    weeklyOtHours: s.weeklyOtHours != null ? String(Number(s.weeklyOtHours)) : '40',
    dailyOt: s.dailyOtHours != null,
    dailyOtHours: s.dailyOtHours != null ? String(Number(s.dailyOtHours)) : '8',
    roundingMinutes: String(s.roundingMinutes),
    allowManualEntries: s.allowManualEntries,
  }
}
