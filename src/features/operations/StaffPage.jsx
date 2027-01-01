import { Link } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { useAuth } from '../../shared/auth/AuthContext'
import { canManageTeam, roleLabel } from '../../shared/security/roles'
import { ResourceWorkspace, useResourceList } from '../../shared/ui/ResourceWorkspace'
import { dateCol, dueCol, peopleStatusCol, textCol } from './opsShared'
import { PEOPLE_STATUS, inviteAfterSave, staffDefaults, staffFromRow, staffSections, toStaffPayload } from './staffFormConfig'

const TABS = [
  { key: 'details', label: 'Staff details', caption: 'Job and employment details' },
  { key: 'more', label: 'Contact & license', caption: 'Email, phone, languages and license' },
]

// The columns the table shows until an owner or admin changes them
const DEFAULT_COLUMNS = ['name', 'designation', 'department', 'employmentType', 'accessRole', 'status']

const licenseText = (r) => (r.licenseNumber ? `${r.licenseType || 'License'} · ${r.licenseNumber}` : '')

/** Every column the Staff table can show. Pay, date of birth and other private fields are left out on purpose. */
const COLUMNS = [
  {
    key: 'name', label: 'Name', locked: true, type: 'person', desc: 'Name, links to the profile', tab: 'details',
    csv: (r) => `${r.firstName || ''} ${r.lastName || ''}`.trim(),
    render: (r) => <Link to={`/app/staff/${r.id}`} className="font-bold text-ink-950 hover:text-brand-700">{r.firstName} {r.lastName}</Link>,
  },
  textCol('designation', 'Designation', 'Role in the practice', { csv: (r) => r.designation || r.jobTitle, render: (r) => r.designation || r.jobTitle }),
  textCol('jobTitle', 'Job title', 'Job title on the profile'),
  textCol('department', 'Department', 'Department or clinic'),
  textCol('location', 'Location', 'Primary location'),
  textCol('managerName', 'Reports to', 'Manager'),
  textCol('category', 'Category', 'Staff category', { type: 'status' }),
  textCol('employmentType', 'Employment', 'Full time, part time or contract', { type: 'status' }),
  textCol('shift', 'Shift', 'Usual shift', { type: 'status' }),
  textCol('workArrangement', 'Work arrangement', 'On site, remote or hybrid', { type: 'status' }),
  textCol('fte', 'FTE', 'Full-time equivalent', { type: 'number' }),
  textCol('hoursPerWeek', 'Hours / week', 'Scheduled hours per week', { type: 'number' }),
  dateCol('startDate', 'Joining date', 'First day at the practice'),
  textCol('accessRole', 'Access', 'Access role on the staff record', { type: 'status', csv: (r) => roleLabel(r.accessRole), render: (r) => roleLabel(r.accessRole) }),
  peopleStatusCol(),
  textCol('email', 'Work email', 'Work email address', { type: 'email', tab: 'more' }),
  textCol('mobilePhone', 'Mobile phone', 'Mobile number', { type: 'phone', tab: 'more', nowrap: true }),
  textCol('workPhone', 'Work phone', 'Work phone or extension', { type: 'phone', tab: 'more', nowrap: true }),
  textCol('languages', 'Languages', 'Languages spoken', { tab: 'more' }),
  textCol('license', 'License', 'License type and number', { tab: 'more', csv: licenseText, render: licenseText }),
  dueCol('licenseExpiresOn', 'License expires', null, { tab: 'more' }),
]

export default function StaffPage() {
  const { rows, loading, error, refresh } = useResourceList(() => api('/api/v1/staff'))
  const canInvite = canManageTeam(useAuth().user?.role)

  return (
    <ResourceWorkspace
      title="Staff"
      subtitle="Staff records with identity, address, job, pay, access, credentials and separation."
      addLabel="+ Add staff"
      tableKey="staff"
      columns={COLUMNS}
      defaultColumns={DEFAULT_COLUMNS}
      columnTabs={TABS}
      rows={rows}
      loading={loading}
      error={error}
      empty="No staff yet. Add teammates using the full registration form."
      exportName="staff"
      searchPlaceholder="Search name, role, department…"
      statusField={PEOPLE_STATUS}
      onRefresh={refresh}
      onCreate={async (body) => inviteAfterSave(body, await api('/api/v1/staff', { method: 'POST', body: toStaffPayload(body) }))}
      onEdit={async (id, body) => inviteAfterSave(body, await api(`/api/v1/staff/${id}`, { method: 'PUT', body: toStaffPayload(body) }))}
      onDelete={(id) => api(`/api/v1/staff/${id}`, { method: 'DELETE' })}
      form={{
        defaults: () => staffDefaults(false),
        fromRow: staffFromRow,
        sections: staffSections({ providerMode: false, canInvite }),
      }}
    />
  )
}
