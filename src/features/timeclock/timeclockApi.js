import { API_ROOT } from '../../shared/auth/practiceAddress'
import { api } from '../../shared/api/client'

const BASE = '/api/v1/timeclock'
const qs = (params = {}) => {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => v != null && v !== '' && sp.set(k, v))
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const tc = {
  // Punching
  status: () => api(`${BASE}/status`),
  clockIn: (note) => api(`${BASE}/clock-in`, { method: 'POST', body: { note } }),
  clockOut: (note, mealBreak) => api(`${BASE}/clock-out`, { method: 'POST', body: { note, mealBreak } }),
  startBreak: (type = 'REST') => api(`${BASE}/break/start`, { method: 'POST', body: { type } }),
  endBreak: () => api(`${BASE}/break/end`, { method: 'POST' }),
  teamNow: () => api(`${BASE}/team/now`),

  // Shifts
  createEntry: (body) => api(`${BASE}/entries`, { method: 'POST', body }),
  updateEntry: (id, body) => api(`${BASE}/entries/${id}`, { method: 'PUT', body }),
  deleteEntry: (id, reason) => api(`${BASE}/entries/${id}${qs({ reason })}`, { method: 'DELETE' }),
  history: (id) => api(`${BASE}/entries/${id}/history`),

  // Timesheets
  timesheet: (params) => api(`${BASE}/timesheet${qs(params)}`),
  submit: (periodStart, note) => api(`${BASE}/timesheet/submit`, { method: 'POST', body: { periodStart, note } }),
  approve: (userId, periodStart, note) => api(`${BASE}/timesheet/approve`, { method: 'POST', body: { userId, periodStart, note } }),
  reject: (userId, periodStart, note) => api(`${BASE}/timesheet/reject`, { method: 'POST', body: { userId, periodStart, note } }),
  teamTimesheets: (periodStart) => api(`${BASE}/team/timesheets${qs({ periodStart })}`),

  // Time off
  pto: (scope = 'mine') => api(`${BASE}/pto${qs({ scope })}`),
  requestPto: (body) => api(`${BASE}/pto`, { method: 'POST', body }),
  approvePto: (id, note) => api(`${BASE}/pto/${id}/approve`, { method: 'POST', body: { note } }),
  denyPto: (id, note) => api(`${BASE}/pto/${id}/deny`, { method: 'POST', body: { note } }),
  cancelPto: (id) => api(`${BASE}/pto/${id}/cancel`, { method: 'POST' }),

  // Payroll
  payroll: (from, to) => api(`${BASE}/payroll${qs({ from, to })}`),
  payrollCsvUrl: (from, to, format) => `${API_ROOT}${BASE}/payroll.csv${qs({ from, to, format })}`,
  payrollRules: () => api(`${BASE}/payroll/rules`),
  savePayrollRules: (body) => api(`${BASE}/payroll/rules`, { method: 'PUT', body }),
  closePeriod: (periodStart) => api(`${BASE}/payroll/close`, { method: 'POST', body: { periodStart } }),
  reopenPeriod: (periodStart) => api(`${BASE}/payroll/reopen`, { method: 'POST', body: { periodStart } }),
  setPayrollId: (userId, payrollId) => api(`${BASE}/payroll/ids/${userId}`, { method: 'PUT', body: { payrollId } }),

  // Time fix requests
  fixes: () => api(`${BASE}/fixes`),
  requestFix: (body) => api(`${BASE}/fixes`, { method: 'POST', body }),
  approveFix: (id, note) => api(`${BASE}/fixes/${id}/approve`, { method: 'POST', body: { note } }),
  denyFix: (id, note) => api(`${BASE}/fixes/${id}/deny`, { method: 'POST', body: { note } }),
  cancelFix: (id) => api(`${BASE}/fixes/${id}`, { method: 'DELETE' }),

  // Schedule
  schedule: (params) => api(`${BASE}/schedule${qs(params)}`),
  createShift: (body) => api(`${BASE}/schedule`, { method: 'POST', body }),
  updateShift: (id, body) => api(`${BASE}/schedule/${id}`, { method: 'PUT', body }),
  deleteShift: (id) => api(`${BASE}/schedule/${id}`, { method: 'DELETE' }),
  copyWeek: (fromWeekStart, toWeekStart) => api(`${BASE}/schedule/copy-week`, { method: 'POST', body: { fromWeekStart, toWeekStart } }),
  publishSchedule: (from, to) => api(`${BASE}/schedule/publish`, { method: 'POST', body: { from, to } }),
  scheduleRules: () => api(`${BASE}/schedule/rules`),
  saveScheduleRules: (body) => api(`${BASE}/schedule/rules`, { method: 'PUT', body }),
  patterns: () => api(`${BASE}/schedule/patterns`),
  createPattern: (body) => api(`${BASE}/schedule/patterns`, { method: 'POST', body }),
  updatePattern: (id, body) => api(`${BASE}/schedule/patterns/${id}`, { method: 'PUT', body }),
  deletePattern: (id) => api(`${BASE}/schedule/patterns/${id}`, { method: 'DELETE' }),
  availability: (userId) => api(`${BASE}/schedule/availability${qs({ userId })}`),
  addAvailability: (body) => api(`${BASE}/schedule/availability`, { method: 'POST', body }),
  deleteAvailability: (id) => api(`${BASE}/schedule/availability/${id}`, { method: 'DELETE' }),
  createOpenShift: (body) => api(`${BASE}/schedule/open`, { method: 'POST', body }),
  updateOpenShift: (id, body) => api(`${BASE}/schedule/open/${id}`, { method: 'PUT', body }),
  cancelOpenShift: (id) => api(`${BASE}/schedule/open/${id}`, { method: 'DELETE' }),
  openShiftCandidates: (id) => api(`${BASE}/schedule/open/${id}/candidates`),
  assignOpenShift: (id, userId) => api(`${BASE}/schedule/open/${id}/assign`, { method: 'POST', body: { userId } }),
  autoFillOpenShifts: (from, to) => api(`${BASE}/schedule/open/auto-fill`, { method: 'POST', body: { from, to } }),
  pickUpShift: (id) => api(`${BASE}/schedule/open/${id}/pick-up`, { method: 'POST' }),
  giveAwayShift: (shiftId, body) => api(`${BASE}/schedule/${shiftId}/give-away`, { method: 'POST', body }),
  takeShift: (tradeId) => api(`${BASE}/schedule/trades/${tradeId}/take`, { method: 'POST' }),
  approveTrade: (id, note) => api(`${BASE}/schedule/trades/${id}/approve`, { method: 'POST', body: { note } }),
  denyTrade: (id, note) => api(`${BASE}/schedule/trades/${id}/deny`, { method: 'POST', body: { note } }),
  cancelTrade: (id) => api(`${BASE}/schedule/trades/${id}`, { method: 'DELETE' }),

  // Balances
  balances: (userId) => api(`${BASE}/balances${qs({ userId })}`),
  teamBalances: () => api(`${BASE}/team/balances`),
  adjustBalance: (body) => api(`${BASE}/balances/adjust`, { method: 'POST', body }),

  // Time off policies, holidays, rules, calendar
  policies: () => api(`${BASE}/time-off/policies`),
  createPolicy: (body) => api(`${BASE}/time-off/policies`, { method: 'POST', body }),
  updatePolicy: (id, body) => api(`${BASE}/time-off/policies/${id}`, { method: 'PUT', body }),
  deletePolicy: (id) => api(`${BASE}/time-off/policies/${id}`, { method: 'DELETE' }),
  assignPolicy: (userId, policyId) => api(`${BASE}/time-off/policies/assign`, { method: 'POST', body: { userId, policyId } }),
  holidays: (year) => api(`${BASE}/time-off/holidays${qs({ year })}`),
  addHoliday: (body) => api(`${BASE}/time-off/holidays`, { method: 'POST', body }),
  addHolidayPresets: (year, keys) => api(`${BASE}/time-off/holidays/presets`, { method: 'POST', body: { year, keys } }),
  updateHoliday: (id, body) => api(`${BASE}/time-off/holidays/${id}`, { method: 'PUT', body }),
  deleteHoliday: (id) => api(`${BASE}/time-off/holidays/${id}`, { method: 'DELETE' }),
  timeOffRules: () => api(`${BASE}/time-off/rules`),
  saveTimeOffRules: (body) => api(`${BASE}/time-off/rules`, { method: 'PUT', body }),
  addBlackout: (body) => api(`${BASE}/time-off/blackouts`, { method: 'POST', body }),
  updateBlackout: (id, body) => api(`${BASE}/time-off/blackouts/${id}`, { method: 'PUT', body }),
  deleteBlackout: (id) => api(`${BASE}/time-off/blackouts/${id}`, { method: 'DELETE' }),
  timeOffCalendar: (from, to) => api(`${BASE}/time-off/calendar${qs({ from, to })}`),

  // Pay rates
  payRates: () => api(`${BASE}/pay-rates`),
  setPayRate: (body) => api(`${BASE}/pay-rates`, { method: 'POST', body }),
  deletePayRate: (id) => api(`${BASE}/pay-rates/${id}`, { method: 'DELETE' }),

  // Attendance points
  attendance: (userId) => api(`${BASE}/attendance${qs({ userId })}`),
  attendanceTeam: () => api(`${BASE}/attendance/team`),
  addPoints: (body) => api(`${BASE}/attendance/events`, { method: 'POST', body }),
  excusePoint: (id, note) => api(`${BASE}/attendance/events/${id}/excuse`, { method: 'POST', body: { note } }),
  acknowledgeNotice: (id) => api(`${BASE}/attendance/notices/${id}/acknowledge`, { method: 'POST' }),
  attendanceRules: () => api(`${BASE}/attendance/rules`),
  saveAttendanceRules: (body) => api(`${BASE}/attendance/rules`, { method: 'PUT', body }),

  // Alerts
  alerts: () => api(`${BASE}/alerts`),
  readAlert: (id) => api(`${BASE}/alerts/${id}/read`, { method: 'POST' }),
  readAllAlerts: () => api(`${BASE}/alerts/read-all`, { method: 'POST' }),

  // Settings & people
  settings: () => api(`${BASE}/settings`),
  saveSettings: (body) => api(`${BASE}/settings`, { method: 'PUT', body }),
  members: () => api(`${BASE}/members`),
}
