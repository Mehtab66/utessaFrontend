import { useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { roleLabel } from '../../shared/security/roles'
import { Alert, Button, Card, DataTable, DetailGrid, Empty, Loading, PageHeader, Pill, fmtDate, initials, useAsync, useToast } from '../crm/ui'
import { DOC_CATALOG, EXPIRING_DOCS, ProfileHeader, UploadModal, dueState, fmtSize } from '../operations/opsShared'
import { ENROLL_TONE } from '../operations/InsuranceCredentialingPage'
import { PRIV_TONE } from '../operations/HospitalPrivilegesPage'
import { myProfile } from './teamApi'
import { GoogleAccountCard } from '../calendar/GoogleConnect'

const STATUS_LABEL = { ACTIVE: 'Active', ONBOARDING: 'Onboarding', SUSPENDED: 'Suspended', INACTIVE: 'Inactive' }
const STATUS_TONE = { ACTIVE: 'green', ONBOARDING: 'amber', SUSPENDED: 'red', INACTIVE: 'gray' }

/* Same "Current / Due in 20d / Expired" colours as the provider profile */
function DueStatus({ date, number }) {
  if (!date) return number ? <Pill tone="gray">No expiration set</Pill> : <Pill tone="amber">Missing</Pill>
  const st = dueState(date)
  return <Pill tone={st.tone}>{st.label}</Pill>
}

const mask = (v) => (v && v.length > 4 ? `•••• ${v.slice(-4)}` : v)

/**
 * My profile: the signed-in person's own staff or provider record, read-only, plus their documents.
 * Strict role-based access: nobody sees another person's record here, and editing stays with the
 * roles that manage staff and providers.
 */
export default function MyProfilePage() {
  const { user } = useAuth()
  const { data, loading, error, reload } = useAsync(() => myProfile.get(), [])
  const [uploadOpen, setUploadOpen] = useState(false)
  const [toast, showToast] = useToast()

  if (loading && !data) return <Loading />

  if (!data?.linked) {
    return (
      <div>
        <PageHeader title="My profile" subtitle={`${user?.fullName || ''} · ${user?.roleName || roleLabel(user?.role)}`} />
        <Alert>{error}</Alert>
        {!error && (
          <Empty title="Your login isn't linked to a staff or provider record yet">
            Ask your practice owner or admin to link it on the Team page. Then your licenses, credentials and documents show here.
          </Empty>
        )}
        <GoogleAccountCard className="mt-4" />
      </div>
    )
  }

  const r = data.record
  const name = `${r.preferredName || r.firstName || ''} ${r.lastName || ''}`.trim()
  const credRows = r.provider
    ? [
      { id: 'lic', label: r.licenseType || 'State license', number: r.licenseNumber, expiresOn: r.licenseExpiresOn },
      { id: 'dea', label: 'DEA registration', number: mask(r.deaNumber), expiresOn: r.deaExpiresOn },
      { id: 'board', label: r.boardName || 'Board certification', number: r.boardStatus, expiresOn: r.boardExpiresOn },
      ...(r.credentials || []).map((c, i) => ({ id: `c${i}`, label: c.label || c.type, number: c.number, expiresOn: c.expiresOn })),
    ]
    : [
      ...(r.licenseNumber ? [{ id: 'lic', label: r.licenseType || 'License', number: r.licenseNumber, expiresOn: r.licenseExpiresOn }] : []),
      ...(r.credentials || []).map((c, i) => ({ id: `c${i}`, label: c.label || c.type, number: c.number, expiresOn: c.expiresOn })),
    ]

  return (
    <div>
      {toast}
      <ProfileHeader
        initials={initials(name)}
        title={name}
        pills={<Pill tone={STATUS_TONE[r.status] || 'gray'}>{STATUS_LABEL[r.status] || r.status}</Pill>}
        meta={[r.jobTitle, r.department, `${r.provider ? 'Provider' : 'Staff'} record`].filter(Boolean).join(' · ')}
        aside={<Button onClick={() => setUploadOpen(true)}>Upload a document</Button>}
      />
      <Alert>{error}</Alert>
      <p className="m-0 mb-4 text-[12.5px] text-mist-600">
        This is your record as your practice keeps it. To correct something, ask your office manager or HR. You can upload renewed documents yourself.
      </p>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Details">
          <DetailGrid
            items={[
              ['Job title', r.jobTitle],
              ['Department', r.department],
              ['Work email', r.email],
              ['Mobile', r.mobilePhone],
              ['Location', r.location],
              ['Start date', fmtDate(r.startDate)],
              r.provider && ['Specialty', [r.specialty, r.subspecialty].filter(Boolean).join(' · ')],
              r.provider && ['NPI', r.npi],
              r.provider && ['CAQH ID', r.caqhId],
              r.provider && ['Taxonomy', r.taxonomyCode],
            ]}
          />
        </Card>

        <Card title="Licenses and credentials" bodyClassName="p-0">
          <DataTable
            rows={credRows}
            pageSize={10}
            empty="Nothing on file yet."
            columns={[
              { key: 'label', label: 'Record', render: (x) => <b className="font-semibold">{x.label}</b> },
              { key: 'number', label: 'Number', render: (x) => x.number || <span className="text-mist-500">Not on file</span> },
              { key: 'status', label: 'Status', sortable: false, render: (x) => <DueStatus date={x.expiresOn} number={x.number} /> },
              { key: 'expiresOn', label: 'Expires', nowrap: true, render: (x) => fmtDate(x.expiresOn) },
            ]}
          />
        </Card>
      </div>

      {r.provider && (
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <Card title="Insurance enrollments" bodyClassName="p-0">
            <DataTable
              rows={data.enrollments}
              pageSize={10}
              empty="No insurance enrollments yet."
              columns={[
                { key: 'payerName', label: 'Payer' },
                { key: 'status', label: 'Status', toneList: Object.entries(ENROLL_TONE).map(([value, tone]) => ({ value, label: value, tone })) },
                { key: 'effectiveOn', label: 'Effective', nowrap: true, render: (x) => fmtDate(x.effectiveOn) },
                { key: 'recredDue', label: 'Re-credentialing due', nowrap: true, render: (x) => fmtDate(x.recredDue) },
              ]}
            />
          </Card>
          <Card title="Hospital privileges" bodyClassName="p-0">
            <DataTable
              rows={data.privileges}
              pageSize={10}
              empty="No hospital privileges yet."
              columns={[
                { key: 'facilityName', label: 'Facility' },
                { key: 'status', label: 'Status', toneList: Object.entries(PRIV_TONE).map(([value, tone]) => ({ value, label: value, tone })) },
                { key: 'approvedOn', label: 'Approved', nowrap: true, render: (x) => fmtDate(x.approvedOn) },
                { key: 'reappointDue', label: 'Reappointment due', nowrap: true, render: (x) => fmtDate(x.reappointDue) },
              ]}
            />
          </Card>
        </div>
      )}

      <Card title="My documents" className="mt-4" bodyClassName="p-0" actions={<Button size="sm" variant="secondary" onClick={() => setUploadOpen(true)}>Upload</Button>}>
        <DataTable
          rows={data.files}
          empty="No documents yet. Upload your license, certificates and other papers here."
          columns={[
            { key: 'name', label: 'File', render: (f) => <a className="font-semibold text-brand-700 no-underline hover:underline" href={myProfile.fileUrl(f.id)} target="_blank" rel="noreferrer">{f.name}</a> },
            { key: 'docType', label: 'Type' },
            { key: 'expiresOn', label: 'Expires', nowrap: true, render: (f) => (f.expiresOn ? <span className="inline-flex items-center gap-2">{fmtDate(f.expiresOn)} <DueStatus date={f.expiresOn} number /></span> : null) },
            { key: 'sizeBytes', label: 'Size', nowrap: true, render: (f) => fmtSize(f.sizeBytes) },
            { key: 'uploadedBy', label: 'Uploaded by' },
            { key: 'createdAt', label: 'Added', nowrap: true, render: (f) => fmtDate(f.createdAt) },
          ]}
          actions={(sel) => (sel.length === 1 ? [{ label: 'Download', href: myProfile.fileUrl(sel[0].id, true), download: true }] : [])}
        />
      </Card>

      <GoogleAccountCard className="mt-4" />

      <UploadModal
        open={uploadOpen}
        title="Upload a document"
        subtitle="It is added to your record, and your practice is able to review it."
        initial={{ category: 'Licenses and certifications' }}
        fields={[
          { name: 'category', label: 'Category *', required: true, type: 'select', noEmpty: true, options: DOC_CATALOG.map(([c]) => c) },
          { name: 'docType', label: 'Document type *', required: true, type: 'select', options: (v) => DOC_CATALOG.find(([c]) => c === v.category)?.[1] || [] },
          { name: 'expiresOn', label: 'Expires', type: 'date', show: (v) => EXPIRING_DOCS.has(v.docType) },
          { name: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        onClose={() => setUploadOpen(false)}
        onSubmit={async (file, v) => {
          await myProfile.upload(file, v)
          showToast('Uploaded')
          reload()
        }}
      />
    </div>
  )
}
