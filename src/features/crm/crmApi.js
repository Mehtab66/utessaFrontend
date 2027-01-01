import { API_ROOT } from '../../shared/auth/practiceAddress'
import { api, reachError } from '../../shared/api/client'

/* ─── Query helper ─────────────────────────────────────────────────────── */
function qs(params = {}) {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '' || v === 'ALL') return
    sp.set(k, Array.isArray(v) ? v.join(',') : String(v))
  })
  const s = sp.toString()
  return s ? `?${s}` : ''
}

const BASE = '/api/v1/crm'

/** Tell the CRM sidebar to refresh lead, referral, appointment and task counts. */
export function notifyCrmCounts() {
  window.dispatchEvent(new Event('utessa:crm-counts'))
}

/** Multipart upload (the JSON client can't send files). */
async function upload(path, form) {
  let res
  try {
    res = await fetch(`${API_ROOT}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'Utessa' },
      body: form,
    })
  } catch (err) {
    throw reachError(err)
  }
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) {
    const error = new Error(data?.message || 'Upload failed')
    error.status = res.status
    throw error
  }
  return data
}
/** FormData from a plain object; empty values are left out. */
function formOf(values) {
  const form = new FormData()
  Object.entries(values).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') form.append(k, v)
  })
  return form
}
/** A private file fetched with the session cookie, as a local URL. */
async function blobUrl(path) {
  const res = await fetch(`${API_ROOT}${path}`, { credentials: 'include' })
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'Could not open the file')
  return URL.createObjectURL(await res.blob())
}
const tz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return undefined
  }
}

/* ─── Endpoints ────────────────────────────────────────────────────────── */
export const crm = {
  dashboard: () => api(`${BASE}/dashboard${qs({ tz: tz() })}`),
  search: (q) => api(`${BASE}/search${qs({ q })}`),
  team: () => api(`${BASE}/team`),

  patients: (params) => api(`${BASE}/patients${qs(params)}`),
  patient: (id) => api(`${BASE}/patients/${id}`),
  createPatient: (body, allowDuplicate = false) =>
    api(`${BASE}/patients${qs({ allowDuplicate: allowDuplicate || undefined })}`, { method: 'POST', body }),
  importLeads: (body) => api(`${BASE}/patients/import`, { method: 'POST', body }),
  updatePatient: (id, body) => api(`${BASE}/patients/${id}`, { method: 'PUT', body }),
  deletePatient: (id) => api(`${BASE}/patients/${id}`, { method: 'DELETE' }),
  patientStatus: (id, body) => api(`${BASE}/patients/${id}/status`, { method: 'PATCH', body }),
  convertPatient: (id, body) => api(`${BASE}/patients/${id}/convert`, { method: 'POST', body }),
  ehrSync: (id) => api(`${BASE}/patients/${id}/ehr-sync`, { method: 'POST' }),
  timeline: (id) => api(`${BASE}/patients/${id}/timeline`),
  addActivity: (id, body) => api(`${BASE}/patients/${id}/activities`, { method: 'POST', body }),
  duplicates: (params) => api(`${BASE}/patients/duplicates${qs(params)}`),
  bulk: (body) => api(`${BASE}/patients/bulk`, { method: 'POST', body }),

  lookupCaller: (phone) => api(`${BASE}/call-desk/lookup${qs({ phone })}`),
  logCall: (body) => api(`${BASE}/call-desk/calls`, { method: 'POST', body }),
  recentCalls: (limit = 25) => api(`${BASE}/call-desk/calls${qs({ limit })}`),

  partners: () => api(`${BASE}/referral-partners`),
  createPartner: (body) => api(`${BASE}/referral-partners`, { method: 'POST', body }),
  updatePartner: (id, body) => api(`${BASE}/referral-partners/${id}`, { method: 'PUT', body }),
  deletePartner: (id) => api(`${BASE}/referral-partners/${id}`, { method: 'DELETE' }),

  referrals: (params) => api(`${BASE}/referrals${qs(params)}`),
  createReferral: (body) => api(`${BASE}/referrals`, { method: 'POST', body }),
  updateReferral: (id, body) => api(`${BASE}/referrals/${id}`, { method: 'PUT', body }),
  /** refresh: the open page asking again (for a fax result); it is not written to the access log. */
  referralDetail: (id, refresh) => api(`${BASE}/referrals/${id}/detail${qs({ refresh: refresh || undefined })}`),
  referralDashboard: () => api(`${BASE}/referrals/dashboard`),
  referralReport: (range) => api(`${BASE}/referral-reports${qs(range)}`),
  referralOutreach: (range) => api(`${BASE}/referral-reports/outreach${qs(range)}`),
  referralPrivateSteps: () => api(`${BASE}/referrals/private-steps`),
  saveReferralPrivateSteps: (steps) => api(`${BASE}/referrals/private-steps`, { method: 'PUT', body: { steps } }),
  setReferralPrivateStep: (ids, stepId) => api(`${BASE}/referrals/private-step`, { method: 'POST', body: { ids, stepId: stepId || null } }),
  referralTimes: () => api(`${BASE}/referrals/times`),
  saveReferralTimes: (body) => api(`${BASE}/referrals/times`, { method: 'PUT', body }),
  referralOwner: (ids, userId) => api(`${BASE}/referrals/owner`, { method: 'POST', body: { ids, userId: userId || null } }),
  referralRequiredDocs: (params) => api(`${BASE}/referrals/required-documents${qs(params)}`),
  insurance: (patientId, referralId) => api(`${BASE}/insurance/patients/${patientId}${qs({ referralId })}`),
  saveInsurance: (patientId, rank, body) => api(`${BASE}/insurance/patients/${patientId}/${rank}`, { method: 'PUT', body }),
  removeSecondInsurance: (patientId, referralId) => api(`${BASE}/insurance/patients/${patientId}/SECONDARY${qs({ referralId })}`, { method: 'DELETE' }),
  checkInsurance: (patientId, body) => api(`${BASE}/insurance/patients/${patientId}/checks`, { method: 'POST', body }),
  insurancePayers: (q) => api(`${BASE}/insurance/payers${qs({ q })}`),
  insuranceSettings: () => api(`${BASE}/insurance/settings`),
  saveInsuranceSettings: (body) => api(`${BASE}/insurance/settings`, { method: 'PUT', body }),
  connectAvaility: (body) => api(`${BASE}/insurance/account`, { method: 'PUT', body }),
  disconnectAvaility: () => api(`${BASE}/insurance/account`, { method: 'DELETE' }),
  referralStep: (id, step, body = {}) => api(`${BASE}/referrals/${id}/steps/${step}`, { method: 'POST', body: { ...body, timeZone: tz() } }),
  resendReferral: (id, partnerId) => api(`${BASE}/referrals/${id}/resend`, { method: 'POST', body: { partnerId } }),
  referralMessage: (id, text) => api(`${BASE}/referrals/${id}/messages`, { method: 'POST', body: { text } }),
  referralMessagesRead: (id) => api(`${BASE}/referrals/${id}/messages/read`, { method: 'POST' }),
  referralSamePatient: (id, patientId) => api(`${BASE}/referrals/${id}/same-patient`, { method: 'POST', body: { patientId } }),
  networkMe: () => api(`${BASE}/network/me`),
  networkWaiting: () => api(`${BASE}/network/waiting`),
  openWaiting: (linkId) => api(`${BASE}/network/waiting/${linkId}/open`, { method: 'POST' }),
  saveNetworkMe: (body) => api(`${BASE}/network/me`, { method: 'PUT', body }),
  networkNewCode: () => api(`${BASE}/network/me/new-code`, { method: 'POST' }),
  networkLookup: (npi) => api(`${BASE}/network/lookup`, { method: 'POST', body: { npi } }),
  networkPractices: (params) => api(`${BASE}/network/practices${qs(params)}`),
  addNetworkPartner: (id) => api(`${BASE}/network/practices/${id}/partner`, { method: 'POST' }),
  referralWebForm: () => api(`${BASE}/referrals/web-form`),
  saveReferralWebForm: (body) => api(`${BASE}/referrals/web-form`, { method: 'PUT', body }),
  referralAccessLog: (id) => api(`${BASE}/referrals/${id}/access-log`),
  addReferralDocument: (id, documentType, file) => upload(`${BASE}/referrals/${id}/documents`, formOf({ documentType, file })),
  removeReferralDocument: (id, docId) => api(`${BASE}/referrals/${id}/documents/${docId}`, { method: 'DELETE' }),
  attachReferralReport: (id, body) => upload(`${BASE}/referrals/${id}/report`, formOf(body)),
  sendReferralReport: (id, body) => upload(`${BASE}/referrals/${id}/send-report`, formOf(body)),
  referralDocumentBlob: (id, docId) => blobUrl(`${BASE}/referrals/${id}/documents/${docId}/file`),
  referralPreviewBlob: (id) => blobUrl(`${BASE}/referrals/${id}/preview`),

  opportunities: (params) => api(`${BASE}/opportunities${qs(params)}`),
  opportunity: (id) => api(`${BASE}/opportunities/${id}`),
  opportunityTimeline: (id) => api(`${BASE}/opportunities/${id}/timeline`),
  opportunityActivity: (params) => api(`${BASE}/opportunities/activity${qs(params)}`),
  createOpportunity: (body) => api(`${BASE}/opportunities`, { method: 'POST', body }),
  updateOpportunity: (id, body) => api(`${BASE}/opportunities/${id}`, { method: 'PUT', body }),
  opportunityStage: (id, body) => api(`${BASE}/opportunities/${id}/stage`, { method: 'PATCH', body }),
  deleteOpportunity: (id) => api(`${BASE}/opportunities/${id}`, { method: 'DELETE' }),

  appointments: (params) => api(`${BASE}/appointments${qs(params)}`),
  createAppointment: (body) => api(`${BASE}/appointments`, { method: 'POST', body }),
  updateAppointment: (id, body) => api(`${BASE}/appointments/${id}`, { method: 'PUT', body }),
  appointmentStatus: (id, body) => api(`${BASE}/appointments/${id}/status`, { method: 'PATCH', body }),
  deleteAppointment: (id) => api(`${BASE}/appointments/${id}`, { method: 'DELETE' }),

  tasks: (params) => api(`${BASE}/tasks${qs({ tz: tz(), ...params })}`),
  createTask: (body) => api(`${BASE}/tasks`, { method: 'POST', body }),
  updateTask: (id, body) => api(`${BASE}/tasks/${id}`, { method: 'PUT', body }),
  completeTask: (id, body) => api(`${BASE}/tasks/${id}/complete`, { method: 'POST', body: body || {} }),
  deleteTask: (id) => api(`${BASE}/tasks/${id}`, { method: 'DELETE' }),

  targets: () => api(`${BASE}/targets`),
  createTarget: (body) => api(`${BASE}/targets`, { method: 'POST', body }),
  updateTarget: (id, body) => api(`${BASE}/targets/${id}`, { method: 'PUT', body }),
  deleteTarget: (id) => api(`${BASE}/targets/${id}`, { method: 'DELETE' }),

  matchIdentity: (params) => api(`${BASE}/call-desk/match${qs(params)}`),
  linkPhone: (id, phone) => api(`${BASE}/patients/${id}/link-phone`, { method: 'POST', body: { phone } }),
  documentCall: (body) => api(`${BASE}/call-desk/document`, { method: 'POST', body }),
  intake: (body) => api(`${BASE}/call-desk/intake`, { method: 'POST', body }),
  providers: () => api(`${BASE}/providers`),
  // Is the provider approved with the patient's insurance on that day?
  billingCheck: (body) => api(`${BASE}/appointments/billing-check`, { method: 'POST', body }),
  billingChecks: (params) => api(`${BASE}/appointments/billing-checks${qs({ tz: tz(), ...params })}`),
  // The practice's own payers
  payerNames: () => api(`${BASE}/appointments/payers`),
  openings: (params) => api(`${BASE}/appointments/openings${qs(params)}`),
  callAnalytics: (params) => api(`${BASE}/call-analytics${qs({ tz: tz(), ...params })}`),

  recalls: () => api(`${BASE}/recalls`),
  recallAttempt: (id, body) => api(`${BASE}/recalls/${id}/attempts`, { method: 'POST', body }),
  recallReopen: (id) => api(`${BASE}/recalls/${id}/reopen`, { method: 'POST' }),
  recallImport: (body) => api(`${BASE}/recalls/import`, { method: 'POST', body }),
  deleteRecall: (id) => api(`${BASE}/recalls/${id}`, { method: 'DELETE' }),

  phone: () => api(`${BASE}/phone`),
  savePhoneMine: (config) => api(`${BASE}/phone/config/me`, { method: 'PUT', body: { config } }),
  savePhonePractice: (config) => api(`${BASE}/phone/config/practice`, { method: 'PUT', body: { config } }),
  phoneContacts: (params) => api(`${BASE}/phone/contacts${qs(params)}`),
  threads: () => api(`${BASE}/phone/threads`),
  thread: (phone) => api(`${BASE}/phone/threads/${encodeURIComponent(phone)}`),
  markThreadRead: (phone) => api(`${BASE}/phone/threads/${encodeURIComponent(phone)}/read`, { method: 'POST' }),
  sendText: (body) => api(`${BASE}/phone/messages`, { method: 'POST', body }),
  voicemails: () => api(`${BASE}/phone/voicemails`),
  logVoicemail: (body) => api(`${BASE}/phone/voicemails`, { method: 'POST', body }),
  voicemailStatus: (id, status) => api(`${BASE}/phone/voicemails/${id}/status${qs({ status })}`, { method: 'POST' }),
  /** Newest first by the time it arrived, not by when Utessa saved it. */
  faxes: async () => (await api(`${BASE}/phone/faxes`)).sort((a, b) => (b.receivedAt || b.createdAt).localeCompare(a.receivedAt || a.createdAt)),
  createFax: (form) => upload(`${BASE}/phone/faxes`, form),
  fileFax: (id, body) => api(`${BASE}/phone/faxes/${id}/file`, { method: 'POST', body }),
  forwardFax: (id, body) => api(`${BASE}/phone/faxes/${id}/forward`, { method: 'POST', body }),
  faxReceiving: () => api(`${BASE}/phone/faxes/receiving`),
  faxesWaiting: () => api(`${BASE}/phone/faxes/waiting`),
  uploadFax: (file, faxNumber) => {
    const form = new FormData()
    form.append('file', file)
    if (faxNumber) form.append('faxNumber', faxNumber)
    return upload(`${BASE}/phone/faxes/received`, form)
  },
  splitFax: (id, starts) => api(`${BASE}/phone/faxes/${id}/split`, { method: 'POST', body: { starts } }),
  closeFax: (id, body) => api(`${BASE}/phone/faxes/${id}/not-needed`, { method: 'POST', body }),
  reopenFax: (id) => api(`${BASE}/phone/faxes/${id}/reopen`, { method: 'POST' }),
  faxMatches: (id, q) => api(`${BASE}/phone/faxes/${id}/matches${qs({ q })}`),
  attachFax: (id, body) => api(`${BASE}/phone/faxes/${id}/attach`, { method: 'POST', body }),
  faxForm: (id) => api(`${BASE}/phone/faxes/${id}/form`),
  faxReading: (id) => api(`${BASE}/phone/faxes/${id}/reading`),
  readFax: (id) => api(`${BASE}/phone/faxes/${id}/read`, { method: 'POST' }),
  /** Fetches the fax with the session cookie and returns a local blob URL. view: TIFF pages come as a PDF, which browsers can show. */
  faxDocumentBlob: async (id, view = true) => {
    const res = await fetch(`${API_ROOT}${BASE}/phone/faxes/${id}/document${view ? '?view=true' : ''}`, { credentials: 'include' })
    if (!res.ok) throw new Error('Could not load the document')
    return URL.createObjectURL(await res.blob())
  },

  /* RingCentral phone system */
  rcStatus: () => api(`${BASE}/ringcentral/status`),
  rcAuthorizeUrl: () => api(`${BASE}/ringcentral/oauth/url`),
  rcDisconnect: () => api(`${BASE}/ringcentral/disconnect`, { method: 'POST' }),
  rcWebPhone: () => api(`${BASE}/ringcentral/webphone`, { method: 'POST' }),
  rcCalls: (params) => api(`${BASE}/ringcentral/calls${qs(params)}`),
  rcSync: () => api(`${BASE}/ringcentral/sync`, { method: 'POST' }),

  integrations: () => api(`${BASE}/integrations`),
  saveIntegration: (kind, body) => api(`${BASE}/integrations/${kind}`, { method: 'PUT', body }),
}

/* ─── Vocabulary ───────────────────────────────────────────────────────── */
const opt = (pairs) => pairs.map(([value, label, tone]) => ({ value, label, tone }))

export const LEAD_STATUSES = opt([
  ['NEW', 'New', 'blue'],
  ['ATTEMPTING_CONTACT', 'Attempting contact', 'amber'],
  ['CONTACTED', 'Contacted', 'teal'],
  ['QUALIFIED', 'Qualified', 'ink'],
  ['APPOINTMENT_SCHEDULED', 'Appt scheduled', 'blue'],
  ['SHOWED', 'Showed', 'green'],
  ['CONVERTED', 'Converted', 'green'],
  ['NOT_QUALIFIED', 'Not qualified', 'gray'],
  ['LOST', 'Lost', 'red'],
])
export const OPEN_LEAD_STATUSES = ['NEW', 'ATTEMPTING_CONTACT', 'CONTACTED', 'QUALIFIED', 'APPOINTMENT_SCHEDULED', 'SHOWED']

export const PRIORITIES = opt([
  ['URGENT', 'Urgent', 'red'],
  ['HIGH', 'High', 'amber'],
  ['MEDIUM', 'Medium', 'blue'],
  ['LOW', 'Low', 'gray'],
])

export const LIFECYCLES = opt([
  ['LEAD', 'Lead', 'blue'],
  ['PATIENT', 'Patient', 'green'],
  ['INACTIVE', 'Inactive', 'gray'],
])

export const OPP_STAGES = opt([
  ['INQUIRY', 'Inquiry', 'blue'],
  ['QUALIFIED', 'Qualified', 'ink'],
  ['CONSULT_SCHEDULED', 'Consult scheduled', 'blue'],
  ['CONSULT_COMPLETED', 'Consult completed', 'teal'],
  ['TREATMENT_PRESENTED', 'Treatment presented', 'amber'],
  ['WON', 'Won', 'green'],
  ['LOST', 'Lost', 'red'],
])
export const OPEN_OPP_STAGES = ['INQUIRY', 'QUALIFIED', 'CONSULT_SCHEDULED', 'CONSULT_COMPLETED', 'TREATMENT_PRESENTED']

export const APPT_STATUSES = opt([
  ['SCHEDULED', 'Scheduled', 'blue'],
  ['CONFIRMED', 'Confirmed', 'teal'],
  ['CHECKED_IN', 'Checked in', 'ink'],
  ['COMPLETED', 'Completed', 'green'],
  ['NO_SHOW', 'No-show', 'red'],
  ['CANCELLED', 'Cancelled', 'gray'],
  ['RESCHEDULED', 'Rescheduled', 'amber'],
])
export const APPT_TYPES = opt([
  ['NEW_PATIENT', 'New patient visit'],
  ['CONSULTATION', 'Consultation'],
  ['FOLLOW_UP', 'Follow-up visit'],
  ['TELEHEALTH', 'Telehealth visit'],
  ['CALLBACK', 'Scheduled callback'],
  ['MEETING', 'Meeting'],
])
export const APPT_MODES = opt([
  ['IN_PERSON', 'In person'],
  ['TELEHEALTH', 'Telehealth / video'],
  ['PHONE', 'Phone'],
])

export const REFERRAL_STATUSES = opt([
  ['DRAFT', 'Draft', 'gray'],
  ['SENT', 'Sent', 'teal'],
  ['DELIVERED', 'Delivered', 'teal'],
  ['FAX_FAILED', 'Fax failed', 'red'],
  ['RECEIVED', 'New', 'blue'],
  ['IN_REVIEW', 'In review', 'blue'],
  ['ACCEPTED', 'Accepted', 'ink'],
  ['NEEDS_INFO', 'Needs information', 'amber'],
  ['INSURANCE_VERIFICATION', 'Checking insurance', 'amber'],
  ['AUTHORIZATION_PENDING', 'Waiting for authorization', 'amber'],
  ['CONTACTING_PATIENT', 'Contacting patient', 'amber'],
  ['UNREACHABLE', 'Could not reach patient', 'red'],
  ['SCHEDULED', 'Scheduled', 'blue'],
  ['NO_SHOW', 'No-show', 'red'],
  ['SEEN', 'Seen', 'teal'],
  ['REPORT_RECEIVED', 'Report received', 'amber'],
  ['COMPLETED', 'Closed', 'gray'],
  ['DECLINED', 'Declined', 'red'],
  ['CANCELLED', 'Cancelled', 'gray'],
])

export const TASK_STATUSES = opt([
  ['OPEN', 'Open', 'blue'],
  ['IN_PROGRESS', 'In progress', 'amber'],
  ['DONE', 'Done', 'green'],
  ['CANCELLED', 'Cancelled', 'gray'],
])
export const TASK_TYPES = opt([
  ['CALL', 'Call'],
  ['SMS', 'Text message'],
  ['EMAIL', 'Email'],
  ['FOLLOW_UP', 'Follow-up'],
  ['INSURANCE_VERIFICATION', 'Insurance verification'],
  ['RECORDS_REQUEST', 'Records request'],
  ['DOCUMENT', 'Paperwork / forms'],
  ['OTHER', 'Other'],
])

export const ACTIVITY_TYPES = opt([
  ['CALL_INBOUND', 'Inbound call', 'teal'],
  ['CALL_OUTBOUND', 'Outbound call', 'teal'],
  ['NOTE', 'Note', 'gray'],
  ['SMS', 'Text message', 'blue'],
  ['EMAIL', 'Email', 'blue'],
  ['MEETING', 'Meeting / visit', 'ink'],
  ['STATUS_CHANGE', 'Status change', 'gray'],
  ['SYSTEM', 'System', 'gray'],
])

export const LEAD_SOURCES = [
  'Phone call', 'Web form', 'Walk-in', 'Referral', 'Google / search', 'Social media',
  'Insurance directory', 'Health fair / event', 'Existing patient referral', 'Email campaign', 'Other',
]
export const CALL_OUTCOMES = ['Reached', 'Voicemail', 'No answer', 'Busy', 'Callback requested', 'Scheduled', 'Wrong number', 'Not interested']
export const CONTACT_METHODS = ['Mobile', 'Home phone', 'Text', 'Email', 'Patient portal']
export const LANGUAGES = ['English', 'Spanish', 'Chinese', 'Vietnamese', 'Arabic', 'Urdu', 'Hindi', 'French', 'Other']
export const PARTNER_TYPES = opt([
  ['PHYSICIAN', 'Physician'],
  ['PRACTICE', 'Practice / group'],
  ['HOSPITAL', 'Hospital / health system'],
  ['URGENT_CARE', 'Urgent care / ER'],
  ['SPECIALIST', 'Specialist'],
  ['PAYER', 'Insurance / payer'],
  ['EMPLOYER', 'Employer'],
  ['COMMUNITY', 'Community org'],
  ['OTHER', 'Other'],
])
export const PARTNER_STATUSES = opt([
  ['ACTIVE', 'Active', 'green'],
  ['PROSPECT', 'Prospect', 'blue'],
  ['INACTIVE', 'Inactive', 'gray'],
])

export const TARGET_METRICS = opt([
  ['NEW_LEADS', 'New leads'],
  ['CALLS_MADE', 'Outbound calls'],
  ['APPOINTMENTS_BOOKED', 'Appointments booked'],
  ['APPOINTMENTS_COMPLETED', 'Visits completed'],
  ['CONVERSIONS', 'Leads converted'],
  ['REFERRALS_RECEIVED', 'Referrals received'],
  ['REVENUE_WON', 'Revenue won ($)'],
])

export const PHONE_PROVIDERS = ['RingCentral', 'Twilio', 'Weave', 'Vonage', '8x8', 'Nextiva', 'Dialpad', 'Zoom Phone', 'Other']
export const EHR_PROVIDERS = [
  'athenahealth', 'Epic', 'eClinicalWorks', 'NextGen', 'Cerner (Oracle Health)', 'Allscripts / Veradigm',
  'Tebra (Kareo)', 'DrChrono', 'Practice Fusion', 'ModMed', 'AdvancedMD', 'Elation', 'Other',
]

export function labelOf(list, value) {
  return list.find((o) => o.value === value)?.label || value || '—'
}
export function toneOf(list, value) {
  return list.find((o) => o.value === value)?.tone || 'gray'
}

/* ─── Incoming-call flow ───────────────────────────────────────────────── */
export const CALL_REASONS = [
  'Schedule or reschedule',
  'Question for the care team',
  'Prescription refill',
  'Billing or insurance',
  'Test results',
  'Other',
]
export const CALL_DOC_OUTCOMES = [
  'Resolved on the call',
  'Appointment booked or changed',
  'Message sent to care team',
  'Call back needed',
  'Transferred',
]
export const LEAD_REASONS = [
  'Asked about insurance we take',
  'Asked about a provider or service',
  'Will call back to book',
  'Price / self-pay question',
  'Wrong number or spam',
]
export const CALLER_TYPES = opt([
  ['REFERRING_OFFICE', 'Referring office'],
  ['HOSPITAL', 'Hospital / facility'],
  ['PHARMACY', 'Pharmacy'],
  ['PAYER', 'Insurance / payer'],
  ['VENDOR', 'Vendor'],
  ['STAFF', 'Staff'],
  ['OTHER', 'Other'],
])
export const POLICY_HOLDERS = ['Patient', 'Spouse', 'Parent', 'Other']
/** For text boxes with a list (type 'suggest'): the practice's own providers and payers. */
export const providerChoices = () => crm.providers().then((list) => list.map((p) => ({ value: p.name, note: p.specialty })))
export const payerChoices = () => crm.payerNames().then((list) => (list.length ? list : COMMON_PAYERS.filter((n) => n !== 'Other')).map((value) => ({ value })))

/** Billing check of a booked visit: is the provider approved with the patient's insurance. */
export const BILLING_LEVELS = [
  { value: 'RED', label: 'Not in network', tone: 'red' },
  { value: 'YELLOW', label: 'Check first', tone: 'amber' },
  { value: 'UNSURE', label: 'Not sure', tone: 'gray' },
  { value: 'GREEN', label: 'Approved', tone: 'green' },
]

export const COMMON_PAYERS = [
  'Medicare Part B', 'Medicaid', 'Aetna', 'Blue Cross Blue Shield', 'UnitedHealthcare', 'Cigna', 'Humana',
  'Tricare', 'Kaiser Permanente', 'Other',
]

/* ─── Recall call list ─────────────────────────────────────────────────── */
export const RECALL_STATUSES = opt([
  ['TO_CALL', 'To call', 'blue'],
  ['NOT_REACHED', 'Not reached', 'amber'],
  ['REBOOKED', 'Rebooked', 'green'],
  ['CLOSED', 'Closed', 'gray'],
])
export const RECALL_CLOSE_REASONS = [
  'Patient declined',
  'Seen elsewhere',
  'No longer needs the visit',
  'Wrong number / unreachable',
  'Deceased',
  'Other',
]

/* ─── Phone workspace ──────────────────────────────────────────────────── */
export const PRESENCE = opt([
  ['AVAILABLE', 'Available', 'green'],
  ['BUSY', 'Busy', 'amber'],
  ['DND', 'Do not disturb', 'red'],
  ['AWAY', 'Away', 'gray'],
])
export const QUICK_REPLIES = [
  ['Confirm visit', 'Hi {first}, this is a reminder of your upcoming visit. Reply C to confirm.'],
  ['Please call us', 'Hi {first}, please give us a call back at your convenience.'],
  ['Running late', 'Hi {first}, the provider is running about 15 minutes behind today. Thank you for your patience.'],
  ['Forms', 'Hi {first}, your new-patient forms are ready. We will send the link shortly.'],
]
export const FAX_DOC_TYPES = ['Referral', 'Medical records', 'Lab report', 'Prior authorization', 'Insurance', 'Other']
/** Words that suggest clinical detail — texts are not a secure channel. */
export const PHI_PATTERN = /\b(test|result|lab|biopsy|diagnos\w*|hiv|std|pregnan\w*|cancer|mri|ct scan|x-ray|prescription|medication|blood|positive|negative)\b/i
