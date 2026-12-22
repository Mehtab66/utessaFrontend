import { REFERRAL_STATUSES, crm, labelOf } from './crmApi'

/* Words and small helpers used by the referral list, page, dashboard and forms. */

export const isOut = (r) => r?.direction === 'OUTBOUND'
/** The other office: partner, typed name, or the doctor. */
export const officeOf = (r) => r?.referralPartnerName || r?.officeName || r?.referringProviderName || 'Office not entered'
export const doctorOf = (r) => (isOut(r) ? r.referredToProvider : r.referringProviderName) || ''

/** Main steps, left to right. Other statuses (fax failed, declined …) show in red at the step where they happened. */
const OUT_PATH = ['DRAFT', 'SENT', 'DELIVERED', 'ACCEPTED', 'SCHEDULED', 'SEEN', 'REPORT_RECEIVED', 'COMPLETED']
const IN_PATH = ['RECEIVED', 'INSURANCE_VERIFICATION', 'CONTACTING_PATIENT', 'SCHEDULED', 'SEEN', 'COMPLETED']
const OUT_AT = { FAX_FAILED: 1, NEEDS_INFO: 3, DECLINED: 3, UNREACHABLE: 3, NO_SHOW: 4 }
const IN_AT = { IN_REVIEW: 0, NEEDS_INFO: 0, DECLINED: 0, AUTHORIZATION_PENDING: 1, NO_SHOW: 3 }

export function pathOf(r) {
  const steps = isOut(r) ? OUT_PATH : IN_PATH
  const on = steps.indexOf(r.status)
  if (r.status === 'CANCELLED') return { steps: steps.map((s) => ({ key: s, label: labelOf(REFERRAL_STATUSES, s) })), at: -1 }
  const at = on >= 0 ? on : (isOut(r) ? OUT_AT : IN_AT)[r.status] ?? 0
  const off = on < 0 && r.status !== 'IN_REVIEW'
  return {
    steps: steps.map((s, i) => ({ key: s, label: labelOf(REFERRAL_STATUSES, i === at && off ? r.status : s) })),
    at,
    bad: off && r.status !== 'AUTHORIZATION_PENDING',
  }
}

export const DECLINE_REASONS_OUT = ['Insurance not accepted', 'Not accepting new patients', 'Missing documents', 'Outside their specialty', 'Other']
export const DECLINE_REASONS_IN = ['Insurance not accepted', 'Not accepting new patients', 'Outside our specialty', 'Patient declined', 'Could not reach patient', 'Duplicate referral', 'Other']
export const CANCEL_REASONS = ['Patient no longer needs it', 'Patient chose another office', 'Duplicate referral', 'Created by mistake', 'Other']
export const OTHER_WAYS = [
  { value: 'PORTAL', label: 'Their website or EHR' },
  { value: 'OTHER_FAX', label: 'Another fax machine' },
  { value: 'MAIL', label: 'Mail' },
  { value: 'PHONE', label: 'Phone' },
  { value: 'OTHER', label: 'Other' },
]
export const DOC_FILES = '.pdf,.tif,.tiff,.jpg,.jpeg,.png'

/** Opens a private file in a new tab. The tab is opened first, so the browser doesn't block it as a pop-up. */
export async function openFile(load, toast) {
  const win = window.open('', '_blank')
  try {
    const url = await load()
    if (win) win.location.href = url
    else window.location.assign(url)
    setTimeout(() => URL.revokeObjectURL(url), 120000)
  } catch (err) {
    win?.close()
    toast(err.message || 'The file could not be opened.', 'error')
  }
}
export const openSourceFax = (faxId, toast) => openFile(() => crm.faxDocumentBlob(faxId), toast)

export const JOIN_TO_SEND = 'Join the Utessa network to choose a practice and send the referral straight to it, without a fax or a link. It is free.'
