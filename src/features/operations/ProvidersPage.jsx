import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useAuth } from '../../shared/auth/AuthContext'
import { canManageTeam } from '../../shared/security/roles'
import { ops } from './opsApi'
import { ResourceWorkspace, useResourceList } from '../../shared/ui/ResourceWorkspace'
import { dateCol, daysUntil, dueCol, openItemTone, peopleStatusCol, textCol } from './opsShared'
import { PEOPLE_STATUS, inviteAfterSave, staffDefaults, staffFromRow, staffSections, toStaffPayload } from './staffFormConfig'

const TABS = [
  { key: 'details', label: 'Provider details', caption: 'Fields saved on each provider’s record' },
  { key: 'more', label: 'Compliance', caption: 'Readiness, open items, payers, privileges and CME' },
]

// The columns the table shows until an owner or admin changes them
const DEFAULT_COLUMNS = ['name', 'specialty', 'npi', 'deaNumber', 'license', 'licenseExpiresOn', 'status']

const licenseText = (r) => (r.licenseNumber ? `${r.licenseType || 'License'} · ${r.licenseNumber}` : '')
const ofText = (a, b, word) => (b ? `${a} of ${b} ${word}` : '')

/** Every column the Providers table can show. */
const COLUMNS = [
  {
    key: 'name', label: 'Provider', locked: true, type: 'person', desc: 'Name, links to the profile', tab: 'details',
    csv: (r) => `${r.firstName || ''} ${r.lastName || ''}`.trim(),
    render: (r) => <Link to={`/app/providers/${r.id}`} className="block max-w-[16rem] break-all font-bold text-ink-950 hover:text-brand-700">{r.firstName} {r.lastName}</Link>,
  },
  textCol('specialty', 'Specialty', 'Main specialty', { csv: (r) => r.specialty || r.jobTitle, render: (r) => r.specialty || r.jobTitle }),
  textCol('subspecialty', 'Subspecialty', 'Subspecialty, if any'),
  textCol('jobTitle', 'Clinical title', 'Title shown on the profile'),
  textCol('department', 'Department', 'Department or clinic'),
  textCol('location', 'Location', 'Primary location'),
  textCol('supervisorName', 'Supervising provider', 'Collaborating or supervising provider'),
  textCol('populationFocus', 'Population focus', 'Patients this provider focuses on'),
  textCol('languages', 'Languages', 'Languages spoken'),
  dateCol('startDate', 'Start date', 'Credentialing or start date'),
  textCol('employmentType', 'Employment type', 'Full time, part time or contract', { type: 'status' }),
  textCol('fte', 'FTE', 'Full-time equivalent', { type: 'number' }),
  peopleStatusCol(),
  textCol('email', 'Work email', 'Work email address', { type: 'email' }),
  textCol('mobilePhone', 'Mobile phone', 'Mobile number', { type: 'phone', nowrap: true }),
  textCol('workPhone', 'Work phone', 'Work phone or extension', { type: 'phone', nowrap: true }),
  textCol('npi', 'NPI', 'Individual NPI', { type: 'number' }),
  textCol('taxonomyCode', 'Taxonomy code', 'Provider taxonomy code'),
  textCol('caqhId', 'CAQH ID', 'CAQH ProView ID', { type: 'number' }),
  textCol('deaNumber', 'DEA', 'DEA registration number', {
    csv: (r) => (r.deaNumber ? `${String(r.deaNumber).slice(0, 2)}•••••${String(r.deaNumber).slice(-2)}` : ''),
    render: (r) => (r.deaNumber ? `${String(r.deaNumber).slice(0, 2)}•••••${String(r.deaNumber).slice(-2)}` : ''),
  }),
  dueCol('deaExpiresOn', 'DEA expires'),
  textCol('license', 'License', 'Primary license type and number', { csv: licenseText, render: licenseText }),
  dueCol('licenseExpiresOn', 'License expires'),
  textCol('boardStatus', 'Board status', 'Board certification status', { type: 'status' }),
  textCol('boardName', 'Certifying board', 'Board that certified the provider'),
  dueCol('boardExpiresOn', 'Board expires'),
  {
    key: 'readiness', label: 'Readiness', type: 'progress', tab: 'more', desc: 'Share of compliance checks that pass', nowrap: true,
    csv: (r) => (r.compliance ? `${r.compliance.readiness}%` : ''),
    render: (r) => r.compliance && (
      <span className="inline-flex items-center gap-2">
        <span className="inline-block h-1.5 w-[70px] overflow-hidden rounded-full bg-mist-100">
          <span className={`block h-full rounded-full ${r.compliance.readiness >= 90 ? 'bg-brand-600' : 'bg-sun-600'}`} style={{ width: `${r.compliance.readiness}%` }} />
        </span>
        <b className="font-semibold">{r.compliance.readiness}%</b>
      </span>
    ),
  },
  {
    key: 'openItems', label: 'Open items', type: 'number', tab: 'more', desc: 'Compliance items that need action', nowrap: true,
    csv: (r) => r.compliance?.openItems?.length ?? '',
    render: (r) => {
      const n = r.compliance?.openItems?.length
      return n == null ? null : n ? `${n} ${n === 1 ? 'item' : 'items'}` : 'None'
    },
    tone: (r) => (r.compliance ? (!r.compliance.openItems?.length ? 'green' : r.compliance.openItems.some((i) => openItemTone(i) === 'red') ? 'red' : 'amber') : null),
  },
  {
    key: 'nextAction', label: 'Next action', type: 'text', tab: 'more', desc: 'The most urgent open item',
    csv: (r) => nextAction(r),
    render: (r) => nextAction(r) && <span className="block max-w-[260px] text-[12.5px]">{nextAction(r)}</span>,
  },
  {
    key: 'payers', label: 'Payers', type: 'progress', tab: 'more', desc: 'Insurance credentialing approved', nowrap: true,
    csv: (r) => ofText(r.compliance?.payersApproved, r.compliance?.payersTotal, 'approved'),
    render: (r) => ofText(r.compliance?.payersApproved, r.compliance?.payersTotal, 'approved') || null,
    tone: (r) => (r.compliance?.payersTotal ? (r.compliance.payersApproved === r.compliance.payersTotal ? 'green' : 'amber') : null),
  },
  {
    key: 'privileges', label: 'Hospital privileges', type: 'progress', tab: 'more', desc: 'Hospital privileges granted', nowrap: true,
    csv: (r) => ofText(r.compliance?.privilegesGranted, r.compliance?.privilegesTotal, 'granted'),
    render: (r) => ofText(r.compliance?.privilegesGranted, r.compliance?.privilegesTotal, 'granted') || null,
  },
  {
    key: 'file', label: 'Application file', type: 'progress', tab: 'more', desc: 'What insurance applications need', nowrap: true,
    csv: (r) => (r.file ? `${r.file.percent}%` : ''),
    render: (r) => r.file && <span title={r.file.missing.length ? `Missing: ${r.file.missing.join(', ')}` : 'Complete'}>{r.file.percent}%</span>,
    tone: (r) => (r.file ? (r.file.percent === 100 ? 'green' : 'amber') : null),
  },
  {
    key: 'cme', label: 'CME credits', type: 'number', tab: 'more', desc: 'CME credits earned this cycle', nowrap: true,
    csv: (r) => (r.compliance?.cmeNeeded ? `${r.compliance.cmeCredits}/${r.compliance.cmeNeeded}` : ''),
    render: (r) => (r.compliance?.cmeNeeded ? `${r.compliance.cmeCredits}/${r.compliance.cmeNeeded}` : null),
    tone: (r) => (r.compliance?.cmeNeeded && r.compliance.cmeCredits < r.compliance.cmeNeeded / 2 ? 'amber' : null),
  },
]

function nextAction(r) {
  const item = r.compliance?.openItems?.[0]
  if (!item) return ''
  return [item.label, item.detail].filter(Boolean).join(': ')
}

/** Providers plus their compliance summary (for the Compliance columns). */
async function loadProviders() {
  const [providers, compliance, files] = await Promise.all([
    api('/api/v1/providers'),
    api('/api/v1/operations/compliance/providers').catch(() => []),
    ops.applications().catch(() => []),
  ])
  const byId = Object.fromEntries((compliance || []).map((c) => [c.staffId, c]))
  const fileById = Object.fromEntries((files || []).map((f) => [f.staffId, f]))
  return providers.map((p) => ({ ...p, compliance: byId[p.id] || null, file: fileById[p.id] || null }))
}

async function confirmInactive(providers) {
  const lines = []
  for (const row of providers) {
    const impact = await api(`/api/v1/providers/${row.id}/inactive-impact`)
    const visits = Number(impact.bookedVisits || 0)
    const enrolments = Number(impact.enrollments || 0)
    if (visits || enrolments) {
      const name = `${row.firstName || ''} ${row.lastName || ''}`.trim() || 'This provider'
      lines.push(`${name} has ${visits} booked visit${visits === 1 ? '' : 's'} and ${enrolments} enrolment${enrolments === 1 ? '' : 's'}.`)
    }
  }
  const extra = lines.length
    ? `${lines.join(' ')} They will be hidden from booking.`
    : 'They will be hidden from booking.'
  return window.confirm(`Set ${providers.length === 1 ? 'this provider' : 'these providers'} to Inactive? ${extra}`)
}

export default function ProvidersPage() {
  const { rows, loading, error, refresh } = useResourceList(loadProviders)
  const canInvite = canManageTeam(useAuth().user?.role)
  const [params] = useSearchParams()
  const license = params.get('license')
  const rowFilter = license === 'expired'
    ? (r) => r.licenseExpiresOn && daysUntil(r.licenseExpiresOn) < 0
    : license === 'due60'
      ? (r) => {
        const n = daysUntil(r.licenseExpiresOn)
        return n != null && n >= 0 && n <= 60
      }
      : undefined

  return (
    <ResourceWorkspace
      title="Providers"
      subtitle="Full credentialed clinician registration — personal, contact, specialty, licenses, DEA, CAQH, pay and access."
      addLabel="Register provider"
      tableKey="providers"
      columns={COLUMNS}
      defaultColumns={DEFAULT_COLUMNS}
      columnTabs={TABS}
      rows={rows}
      loading={loading}
      error={error}
      empty="No providers yet. Register clinicians with personal, contact, specialty, license and pay details."
      exportName="providers"
      searchPlaceholder="Search provider, specialty, NPI, license…"
      statusField={PEOPLE_STATUS}
      rowFilter={rowFilter}
      beforeStatusChange={async (selected, value) => (value === 'INACTIVE' ? confirmInactive(selected) : true)}
      onRefresh={refresh}
      onCreate={async (body) => inviteAfterSave(body, await api('/api/v1/providers', { method: 'POST', body: toStaffPayload(body, { forceProvider: true }) }))}
      onEdit={async (id, body) => {
        const row = rows.find((r) => r.id === id)
        if (body.status === 'INACTIVE' && row?.status !== 'INACTIVE' && !(await confirmInactive([row || { id, firstName: body.firstName, lastName: body.lastName }]))) {
          throw new Error('Status was not changed.')
        }
        return inviteAfterSave(body, await api(`/api/v1/providers/${id}`, { method: 'PUT', body: toStaffPayload(body, { forceProvider: true }) }))
      }}
      onDelete={(id) => api(`/api/v1/providers/${id}`, { method: 'DELETE' })}
      form={{
        defaults: () => staffDefaults(true),
        fromRow: staffFromRow,
        sections: staffSections({ providerMode: true, canInvite }),
      }}
    />
  )
}
