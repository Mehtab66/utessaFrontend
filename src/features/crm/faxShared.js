import { formatPhone } from './ui'

/* Words and small helpers used by the fax list and the fax page. */

const opt = (pairs) => pairs.map(([value, label, tone]) => ({ value, label, tone }))

export const RECEIVED_STATUSES = opt([
  ['RECEIVED', 'New', 'blue'],
  ['FILED', 'Done', 'green'],
  ['NOT_NEEDED', 'Not needed', 'gray'],
  ['SPLIT', 'Split', 'gray'],
])
export const SENT_STATUSES = opt([
  ['QUEUED', 'Waiting to send', 'amber'],
  ['SENDING', 'Sending', 'blue'],
  ['DELIVERED', 'Delivered', 'green'],
  ['FAILED', 'Failed', 'red'],
])
export const CLOSE_REASONS = opt([
  ['WRONG_NUMBER', 'Wrong number, not for us'],
  ['JUNK', 'Advertising'],
  ['DUPLICATE', 'We already have it'],
  ['OTHER', 'Other'],
])
export const FAX_FILES = '.pdf,.tif,.tiff,.jpg,.jpeg,.png'
export const MAX_UPLOAD = 15

/** Sent with the practice's own web form, not by fax. */
export const isWebForm = (f) => f.source === 'WEB_FORM'
export const isReceived = (f) => f.direction === 'IN'
/** Who it came from or went to. */
export const otherSide = (f) => f.partnerName || f.partyName || (f.faxNumber ? formatPhone(f.faxNumber) : 'Sender not known')
export const faxTime = (f) => f.receivedAt || f.createdAt
export const pageCount = (n) => `${n || 1} ${n > 1 ? 'pages' : 'page'}`

/** [1, 3] on a 5-page fax → [[1, 2], [3, 5]] */
export const partsOf = (starts, pages) => starts.map((from, i) => [from, (starts[i + 1] ?? pages + 1) - 1])
