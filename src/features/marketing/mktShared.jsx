import { Pill } from '../crm/ui'

export const CHANNELS = [
  { value: 'SMS', label: 'Text' },
  { value: 'EMAIL', label: 'Email' },
]

export const PURPOSES = [
  { value: 'CARE', label: 'Care message', hint: 'Reminders, recalls, office news. No promotion. Needs the normal text or email OK on the patient record.' },
  { value: 'MARKETING', label: 'Marketing', hint: 'Anything that promotes a service or offer. Needs written marketing consent from each person.' },
]

export const channelLabel = (c) => (c === 'SMS' ? 'Text' : c === 'EMAIL' ? 'Email' : c === 'CALL' ? 'Call' : c)
export const purposeLabel = (p) => (p === 'MARKETING' ? 'Marketing' : 'Care')

const SEND_TONES = {
  SENT: ['green', 'Sent'],
  QUEUED: ['amber', 'Waiting for phone line'],
  DEFERRED: ['amber', 'Waiting (quiet hours)'],
  PENDING: ['amber', 'Pending'],
  SKIPPED: ['gray', 'Skipped'],
  FAILED: ['red', 'Failed'],
  SEND: ['green', 'Will send'],
  WAIT: ['amber', 'Will wait'],
  SKIP: ['gray', 'Skipped'],
}

export function SendStatus({ value }) {
  const [tone, label] = SEND_TONES[value] || ['gray', value]
  return <Pill tone={tone} dot>{label}</Pill>
}

const CAMPAIGN_TONES = {
  DRAFT: ['gray', 'Draft'],
  SCHEDULED: ['blue', 'Scheduled'],
  SENDING: ['blue', 'Sending'],
  SENT: ['green', 'Sent'],
  CANCELLED: ['gray', 'Stopped'],
}

export function CampaignStatus({ value }) {
  const [tone, label] = CAMPAIGN_TONES[value] || ['gray', value]
  return <Pill tone={tone} dot>{label}</Pill>
}

export const campaignTone = (v) => (CAMPAIGN_TONES[v] || ['gray'])[0]

const CONSENT = {
  YES: ['green', 'Yes'],
  NO: ['gray', 'No'],
  REVOKED: ['red', 'Withdrawn'],
  OPTED_OUT: ['red', 'Opted out'],
}

export function ConsentPill({ value }) {
  const [tone, label] = CONSENT[value] || ['gray', value]
  return <Pill tone={tone}>{label}</Pill>
}

export const consentTone = (v) => (CONSENT[v] || ['gray'])[0]
export const consentLabel = (v) => (CONSENT[v] || [null, v])[1]

/** Problems and warnings from the server's message check. */
export function IssueList({ issues }) {
  if (!issues?.length) return null
  const style = {
    ERROR: 'border-danger-200 bg-danger-50 text-danger-600',
    WARNING: 'border-sun-100 bg-sun-50 text-sun-700',
    OK: 'border-brand-100 bg-brand-50 text-brand-800',
    TIP: 'border-mist-200 bg-mist-25 text-mist-700',
  }
  return (
    <ul className="m-0 mt-2 list-none space-y-1.5 p-0">
      {issues.map((i, n) => (
        <li key={n} className={`rounded-[5px] border px-3 py-2 text-[12.5px] font-medium ${style[i.level] || style.TIP}`}>
          {i.message}
        </li>
      ))}
    </ul>
  )
}

export const MERGE_HELP = 'You can use {{firstName}} and {{practiceName}}. Health details are never added to messages.'

export function fmtPct(part, total) {
  if (!total) return '—'
  return `${Math.round((part / total) * 100)}%`
}

export const INPUT = 'mt-1 w-full rounded-[5px] border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'
export const LABEL = 'block text-[12.5px] font-semibold text-navy'
