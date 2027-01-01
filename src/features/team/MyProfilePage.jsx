import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { accessibleModuleIds, permissionsFor, roleLabel } from '../../shared/security/roles'
import Icon from '../../shared/ui/Icon'
import { api } from '../../shared/api/client'
import {
  Alert, AppLink, Button, Card, ConfirmModal, DataTable, DetailGrid, Empty, FormModal, Loading, Pill, fmtDate, fmtDateTime,
  INPUT, Modal, fmtRelative, initials, useAsync, useCanOpen, useToast,
} from '../crm/ui'
import { Toggle } from '../workspace/kit'
import { DOC_CATALOG, EXPIRING_DOCS, LinkButton, ProfileHeader, UploadModal, categoryOf, dueState, fmtSize, requiredDocs } from '../operations/opsShared'
import { CaqhModal } from '../operations/officialChecks'
import ApplicationFile from '../operations/ApplicationFile'
import { ENROLL_TONE } from '../operations/InsuranceCredentialingPage'
import { PRIV_TONE } from '../operations/HospitalPrivilegesPage'
import { BackupCodes, TwoStepScan } from './TwoStepParts'
import { myAccount, myProfile, myProfileSave, team } from './teamApi'
import { ops } from '../operations/opsApi'
import { GoogleAccountCard, MicrosoftAccountCard, ZoomAccountCard } from '../calendar/GoogleConnect'
import { useRingCentralPhone } from '../crm/RingCentralPhone'
import { tc } from '../timeclock/timeclockApi'

const STATUS_LABEL = { ACTIVE: 'Active', ONBOARDING: 'Onboarding', SUSPENDED: 'Suspended', INACTIVE: 'Inactive' }
const STATUS_TONE = { ACTIVE: 'green', ONBOARDING: 'amber', SUSPENDED: 'red', INACTIVE: 'gray' }
const MODULE_NAME = { crm: 'Patient Access', ops: 'Operations', mkt: 'Marketing', tc: 'Time Clock', pm: 'Projects' }

/* Same "Current / Due in 20d / Expired" colours as the provider profile */
function DueStatus({ date, number }) {
  if (!date) return number ? <Pill tone="gray">No expiration set</Pill> : <Pill tone="amber">Missing</Pill>
  const st = dueState(date)
  return <Pill tone={st.tone}>{st.label}</Pill>
}

const mask = (v) => (v && v.length > 4 ? `•••• ${v.slice(-4)}` : v)
const joinAddress = (r) => [[r.street, r.apt].filter(Boolean).join(', '), [r.city, [r.state, r.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', ')
const hours = (v) => (v == null ? '—' : `${Number(v).toFixed(Number(v) % 1 ? 1 : 0)} h`)
const minutes = (m) => `${Math.floor((m || 0) / 60)}h ${String((m || 0) % 60).padStart(2, '0')}m`

/**
 * My profile: the signed-in person's own record and login account, one section at a time with the
 * section menu on the left (the same layout as the staff and provider profiles). People change their
 * own contact details, photo, password, sessions and alerts here; job, pay and credential records
 * stay with the roles that manage staff.
 */
export default function MyProfilePage() {
  const { user } = useAuth()
  const { data, loading, error, reload } = useAsync(() => myProfile.get(), [])
  const { data: account, reload: reloadAccount } = useAsync(() => myAccount.get(), [])
  const [params, setParams] = useSearchParams()
  const [toast, showToast] = useToast()
  const [uploadOpen, setUploadOpen] = useState(null) // what the form starts with
  const [photoError, setPhotoError] = useState('')
  const photoInput = useRef(null)

  const linked = Boolean(data?.linked)
  const r = data?.record
  const modules = accessibleModuleIds(user?.role, user?.accessServices)
  const perms = permissionsFor(user?.role)
  const showTime = modules.includes('tc') && perms.has('timeclock') && user?.tracksOwnTime !== false

  const sections = useMemo(() => [
    { id: 'overview', label: 'Overview', icon: 'home' },
    { id: 'personal', label: 'Personal details', icon: 'user', desc: 'How to reach you and who to call in an emergency. Changes save at once and HR sees what changed.' },
    { id: 'job', label: 'Job and access', icon: 'building', desc: 'Your job as your practice keeps it, and what your role can open. To correct something, ask your office manager or HR.' },
    linked && { id: 'credentials', label: 'Licenses and credentials', icon: 'shield', desc: 'Your licenses, registrations and certifications, with their expiration dates.' },
    linked && r?.provider && { id: 'file', label: 'My credentialing file', icon: 'checkSquare', desc: 'Everything insurance companies ask about you. Fill it in once and your practice uses it for every application.' },
    linked && { id: 'documents', label: 'Documents', icon: 'paperclip', desc: 'Papers on your record. Upload renewed licenses and certificates here.' },
    showTime && { id: 'time', label: 'Time off and shifts', icon: 'clock', desc: 'Your hours, time off balances and next shifts.' },
    linked && { id: 'equipment', label: 'Equipment', icon: 'checkSquare', desc: 'Devices, keys and other items the practice has given you.' },
    { id: 'apps', label: 'Connected apps', icon: 'link', desc: 'Accounts you connected to Utessa. Only you can see and use them.' },
    { id: 'security', label: 'Sign-in and security', icon: 'lock', desc: 'Your password, where you are signed in, and recent sign-ins to your account.' },
    { id: 'notifications', label: 'Notifications', icon: 'bell', desc: 'Choose which alerts and emails you get.' },
  ].filter(Boolean), [linked, r?.provider, showTime])

  const asked = params.get('section') || 'overview'
  const section = sections.some((s) => s.id === asked) ? asked : 'overview'
  const current = sections.find((s) => s.id === section)
  const go = (id) => setParams(id === 'overview' ? {} : { section: id }, { replace: false })

  if ((loading && !data) || !account) return <Loading />

  const name = linked
    ? `${r.preferredName || r.firstName || ''} ${r.lastName || ''}`.trim()
    : account.fullName || user?.fullName || ''
  const roleName = user?.roleName || roleLabel(user?.role)

  async function pickPhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoError('')
    try {
      await myAccount.uploadPhoto(file)
      await reloadAccount()
      showToast('Photo updated')
    } catch (err) {
      setPhotoError(err.message)
    }
  }
  async function removePhoto() {
    setPhotoError('')
    try {
      await myAccount.removePhoto()
      await reloadAccount()
      showToast('Photo removed')
    } catch (err) {
      setPhotoError(err.message)
    }
  }

  const ctx = { data, r, linked, account, reload, reloadAccount, showToast, removePhoto, openUpload: () => setUploadOpen({ category: 'Licenses and certifications' }), go, roleName, modules, user }

  return (
    <div>
      {toast}
      <ProfileHeader
        initials={initials(name)}
        photo={account.hasPhoto ? myAccount.photoUrl(account.photoUpdatedAt) : null}
        onPhotoClick={() => photoInput.current?.click()}
        photoLabel={account.hasPhoto ? 'Change photo' : 'Add photo'}
        title={name}
        pills={linked
          ? <Pill tone={STATUS_TONE[r.status] || 'gray'} dot>{STATUS_LABEL[r.status] || r.status}</Pill>
          : <Pill tone="gray" dot>{roleName}</Pill>}
        meta={(linked
          ? [user?.organizationName, r.jobTitle, r.department, roleName, r.startDate && `Since ${fmtDate(r.startDate)}`]
          : [user?.organizationName, account.email, `${roleName} role`]).filter(Boolean).join(' · ')}
        aside={<input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickPhoto} />}
      />
      <Alert>{error || photoError}</Alert>

      <div className="grid items-start gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
        <nav aria-label="Profile sections" className="rounded-[5px] border border-mist-200 bg-white p-2 lg:sticky lg:top-0">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => go(s.id)}
              aria-current={section === s.id ? 'page' : undefined}
              className={`flex w-full items-center gap-2 rounded-[5px] px-3 py-2 text-left text-[13.5px] ${section === s.id ? 'bg-brand-50 font-semibold text-brand-800' : 'font-medium text-ink-950 hover:bg-mist-25'}`}
            >
              <Icon name={s.icon} className="h-4 w-4 shrink-0" /> {s.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {section !== 'overview' && (
            <div className="mb-3">
              <p className="m-0 text-[12.5px] text-mist-600"><button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => go('overview')}>Overview</button> <span className="text-mist-400">›</span> {current.label}</p>
              <h2 className="m-0 mt-0.5 text-[18px] font-semibold text-ink-950">{current.label}</h2>
              {current.desc && <p className="m-0 mt-0.5 text-[13px] text-mist-600">{current.desc}</p>}
            </div>
          )}
          {section === 'overview' && <OverviewSection {...ctx} sections={sections} />}
          {section === 'personal' && <PersonalSection {...ctx} />}
          {section === 'job' && <JobSection {...ctx} />}
          {section === 'credentials' && <CredentialsSection {...ctx} />}
          {section === 'file' && <ApplicationFile name={name} version={`${data.files.length}:${r.updatedAt}`} showToast={showToast} onChanged={reload} onUpload={(docType) => setUploadOpen({ category: categoryOf(docType), docType })} />}
          {section === 'documents' && <DocumentsSection {...ctx} />}
          {section === 'time' && <TimeSection />}
          {section === 'equipment' && <EquipmentSection {...ctx} />}
          {section === 'apps' && <AppsSection />}
          {section === 'security' && <SecuritySection {...ctx} />}
          {section === 'notifications' && <NotificationsSection {...ctx} />}
        </div>
      </div>

      {linked && (
        <UploadModal
          open={Boolean(uploadOpen)}
          title="Upload a document"
          subtitle="It is added to your record, and your practice is able to review it."
          initial={uploadOpen || {}}
          fields={[
            { name: 'category', label: 'Category *', required: true, type: 'select', noEmpty: true, options: DOC_CATALOG.map(([c]) => c) },
            { name: 'docType', label: 'Document type *', required: true, type: 'select', options: (v) => DOC_CATALOG.find(([c]) => c === v.category)?.[1] || [] },
            { name: 'expiresOn', label: 'Expires', type: 'date', show: (v) => EXPIRING_DOCS.has(v.docType) },
            { name: 'notes', label: 'Notes', type: 'textarea' },
          ]}
          onClose={() => setUploadOpen(null)}
          onSubmit={async (file, v) => {
            await myProfile.upload(file, v)
            showToast('Uploaded')
            reload()
          }}
        />
      )}
    </div>
  )
}

/* ── Helpers shared by the sections ─────────────────────────────────── */

function credentialRows(r) {
  return r.provider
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
}

function missingDocs(data) {
  const have = new Set((data.files || []).map((f) => f.docType))
  return requiredDocs(data.record).filter((d) => !have.has(d))
}

/** "View" link in a card's corner, to open a section. */
function Open({ to, go, children = 'View' }) {
  return <LinkButton onClick={() => go(to)}>{children}</LinkButton>
}

/* ── Overview ──────────────────────────────────────────────────────── */

function OverviewSection({ data, r, linked, account, go, roleName, sections }) {
  const { data: sec } = useAsync(() => myAccount.security(), [])
  const has = (id) => sections.some((s) => s.id === id)
  const creds = linked ? credentialRows(r).filter((c) => c.expiresOn) : []
  const dueTones = creds.map((c) => dueState(c.expiresOn).tone).filter((t) => t === 'amber' || t === 'red')
  const due = dueTones.length
  const missing = linked ? missingDocs(data) : []
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Personal details" actions={<Open to="personal" go={go} />}>
        <DetailGrid items={linked
          ? [['Mobile', r.mobilePhone], ['Work email', r.email], ['Home address', joinAddress(r)], ['Emergency contact', r.emergencyName && `${r.emergencyName}${r.emergencyRelationship ? ` (${r.emergencyRelationship})` : ''}`]]
          : [['Name', account.fullName], ['Login email', account.email], ['Phone', account.phone], ['Pronouns', account.pronouns]]}
        />
      </Card>
      <Card title="Job and access" actions={<Open to="job" go={go} />}>
        <DetailGrid items={[
          linked && ['Job title', r.jobTitle],
          linked && ['Department', r.department],
          ['Role in Utessa', roleName],
          linked && ['Start date', fmtDate(r.startDate)],
        ]}
        />
      </Card>
      {has('credentials') && (
        <Card title="Licenses and credentials" actions={<Open to="credentials" go={go} />}>
          <DetailGrid items={[
            ['On file', creds.length],
            ['Expiring soon or expired', due ? <Pill tone={dueTones.includes('red') ? 'red' : 'amber'}>{due}</Pill> : 'None'],
          ]}
          />
        </Card>
      )}
      {has('documents') && (
        <Card title="Documents" actions={<Open to="documents" go={go} />}>
          <DetailGrid items={[
            ['On file', (data.files || []).length],
            ['Required and missing', missing.length ? <Pill tone="amber">{missing.length}</Pill> : 'None'],
          ]}
          />
        </Card>
      )}
      <Card title="Sign-in and security" actions={<Open to="security" go={go} />}>
        <DetailGrid items={[
          ['Password last changed', account.passwordChangedAt ? fmtDate(account.passwordChangedAt) : 'Not changed since the account was made'],
          ['Signed in on', sec ? `${sec.sessions.length} device${sec.sessions.length === 1 ? '' : 's'}` : '…'],
          ['Two-step sign-in', account.twoStep?.enabled ? <Pill tone="green" dot>On</Pill> : <Pill tone="gray" dot>Off</Pill>],
        ]}
        />
      </Card>
      {has('equipment') && (
        <Card title="Equipment" actions={<Open to="equipment" go={go} />}>
          <DetailGrid items={[['Items given to you', (data.equipment || []).length]]} />
        </Card>
      )}
    </div>
  )
}

/* ── Personal details ──────────────────────────────────────────────── */

const PERSONAL_FIELDS = ['preferredName', 'mobilePhone', 'homePhone', 'personalEmail', 'street', 'apt', 'city', 'state', 'zip', 'emergencyName', 'emergencyRelationship', 'emergencyPhone', 'languages']

const STAFF_CATEGORIES = ['Administrative', 'Clinical support', 'Nursing', 'Billing & revenue cycle', 'Leadership', 'Technologist', 'Therapy', 'Pharmacy']

/**
 * Shown when this login has no staff or provider record. Owners and admins link their own
 * record right here; everyone else is told to ask them.
 */
function LinkOwnRecord({ reload, showToast }) {
  const { user } = useAuth()
  const canOpen = useCanOpen()
  const canLink = canOpen('/app/team')
  const records = useAsync(() => (canLink ? team.records() : Promise.resolve([])), [canLink])
  const [pick, setPick] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [creating, setCreating] = useState(false)
  const canCreate = canOpen('/app/staff')
  const free = (records.data || []).filter((x) => !x.userId)
  const mine = free.find((x) => x.email && user?.email && x.email.toLowerCase() === user.email.toLowerCase())
  useEffect(() => {
    if (mine && !pick) setPick(mine.id)
  }, [mine]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!canLink) {
    return (
      <Empty title="Your login isn't linked to a staff or provider record yet">
        Ask your practice owner or admin to link it on the Team page. Then your address, emergency contact, licenses and documents show here.
      </Empty>
    )
  }
  async function link(id = pick) {
    if (!id) { setErr('Choose your record.'); return }
    setBusy(true)
    setErr('')
    try {
      await team.updateMember(user.userId, { role: user.roleKey || user.role, staffMemberId: id })
      showToast('Your record is linked')
      reload()
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card
      title="Link your staff or provider record"
      subtitle="Your login isn't linked to a record yet. Link it to see and edit your address, emergency contact, licenses and documents here."
    >
      <Alert>{err || records.error}</Alert>
      {records.loading && !records.data ? <Loading /> : free.length ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="block min-w-[260px] flex-1 text-[13px] font-medium text-ink-950">
            Your record
            <select className={INPUT} value={pick} onChange={(e) => { setPick(e.target.value); setErr('') }}>
              <option value="">Choose…</option>
              {free.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}{x.jobTitle ? ` · ${x.jobTitle}` : ''}{x.provider ? ' · Provider' : ' · Staff'}{x.id === mine?.id ? ' (same email as you)' : ''}
                </option>
              ))}
            </select>
          </label>
          <Button onClick={() => link()} disabled={busy || !pick}>{busy ? 'Linking…' : 'Link to me'}</Button>
        </div>
      ) : (
        <p className="m-0 text-[13px] text-mist-700">There's no unlinked staff or provider record for you yet.</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-[12.5px] text-mist-600">
        {canCreate && <Button size="sm" variant={free.length ? 'secondary' : 'primary'} onClick={() => setCreating(true)}>Create my staff record</Button>}
        <span>
          {canCreate ? 'Clinicians who see patients: ' : 'Ask your practice owner or admin to add a record for you. '}
          {canCreate && <>add yourself on the <AppLink to="/app/providers" fallback="text" className="font-semibold text-brand-700 hover:underline">Providers</AppLink> page instead, then link it here.</>}
        </span>
      </div>
      <FormModal
        open={creating}
        size="md"
        title="Create my staff record"
        subtitle="A record on the Staff page, linked to your login. You can add the rest from Personal details."
        submitLabel="Create and link"
        initial={{
          firstName: (user?.fullName || '').trim().split(/\s+/)[0] || '',
          lastName: (user?.fullName || '').trim().split(/\s+/).slice(1).join(' '),
          jobTitle: user?.role === 'OWNER' ? 'Practice owner' : '',
          category: 'Leadership',
        }}
        sections={[{ fields: [
          { name: 'firstName', label: 'First name *', required: true, personName: true },
          { name: 'lastName', label: 'Last name *', required: true, personName: true },
          { name: 'jobTitle', label: 'Job title *', required: true, span: 2 },
          { name: 'category', label: 'Category *', type: 'select', required: true, span: 2, options: STAFF_CATEGORIES },
        ] }]}
        onClose={() => setCreating(false)}
        onSubmit={async (v) => {
          const rec = await ops.createStaff({ ...v, email: user?.email, status: 'ACTIVE' })
          await team.updateMember(user.userId, { role: user.roleKey || user.role, staffMemberId: rec.id })
          setCreating(false)
          showToast('Your staff record is created and linked')
          reload()
        }}
      />
    </Card>
  )
}

function PersonalSection({ r, linked, account, reload, reloadAccount, showToast, removePhoto }) {
  const canOpen = useCanOpen()
  const [edit, setEdit] = useState(null)
  const pick = () => Object.fromEntries(PERSONAL_FIELDS.map((k) => [k, r?.[k] ?? '']))
  const savePersonal = async (v) => {
    await myProfileSave.personal(Object.fromEntries(PERSONAL_FIELDS.map((k) => [k, v[k]])))
    setEdit(null)
    showToast('Saved. HR can see what changed.')
    reload()
  }
  return (
    <div className="space-y-4">
      <Card title="Login account" subtitle="The name and phone on your Utessa login." actions={<Button size="sm" variant="secondary" onClick={() => setEdit('account')}>Edit</Button>}>
        <DetailGrid items={[['Name', account.fullName], ['Login email', account.email], ['Phone', account.phone], ['Pronouns', account.pronouns]]} />
        <p className="m-0 mt-3 text-[12.5px] text-mist-600">
          To change your photo, click your picture at the top.{canOpen('/app/team') ? '' : ' To change your login email, ask your practice owner or admin.'}
          {account.hasPhoto && <> <LinkButton tone="danger" onClick={removePhoto}>Remove photo</LinkButton></>}
        </p>
      </Card>

      {linked ? (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Contact" actions={<Button size="sm" variant="secondary" onClick={() => setEdit('contact')}>Edit</Button>}>
              <DetailGrid items={[
                ['Legal name', [r.firstName, r.lastName].filter(Boolean).join(' ')],
                ['Preferred name', r.preferredName],
                ['Mobile', r.mobilePhone],
                ['Home phone', r.homePhone],
                ['Work phone', r.workPhone],
                ['Work email', r.email],
                ['Personal email', r.personalEmail],
                ['Languages', r.languages],
              ]}
              />
            </Card>
            <Card title="Home address" actions={<Button size="sm" variant="secondary" onClick={() => setEdit('address')}>Edit</Button>}>
              <DetailGrid items={[
                ['Street', r.street],
                ['Apt or suite', r.apt],
                ['City', r.city],
                ['State', r.state],
                ['ZIP', r.zip],
              ]}
              />
            </Card>
          </div>
          <Card title="Emergency contact" actions={<Button size="sm" variant="secondary" onClick={() => setEdit('emergency')}>Edit</Button>}>
            <DetailGrid items={[['Name', r.emergencyName], ['Relationship', r.emergencyRelationship], ['Phone', r.emergencyPhone]]} />
          </Card>
          <p className="m-0 text-[12.5px] text-mist-600">Your legal name, work phone and work email are kept by HR. Ask your office manager to change them.</p>
        </>
      ) : (
        <LinkOwnRecord reload={reload} showToast={showToast} />
      )}

      <FormModal
        open={edit === 'account'}
        title="Edit login account"
        initial={{ fullName: account.fullName || '', phone: account.phone || '', pronouns: account.pronouns || '' }}
        sections={[{ fields: [
          { name: 'fullName', label: 'Name *', required: true, span: 2, personFullName: true },
          { name: 'phone', label: 'Phone', type: 'tel' },
          { name: 'pronouns', label: 'Pronouns', type: 'select', options: ['she/her', 'he/him', 'they/them', 'Prefer not to say'] },
        ] }]}
        onClose={() => setEdit(null)}
        onSubmit={async (v) => {
          await myAccount.update(v)
          setEdit(null)
          showToast('Saved')
          reloadAccount()
        }}
      />
      {linked && (
        <FormModal
          open={['contact', 'address', 'emergency'].includes(edit)}
          title={{ contact: 'Edit contact', address: 'Edit home address', emergency: 'Edit emergency contact' }[edit] || ''}
          subtitle="Saves at once. A note goes to your practice's team history so HR sees what changed."
          initial={pick()}
          sections={[
            edit === 'contact' && { fields: [
              { name: 'preferredName', label: 'Preferred name' },
              { name: 'languages', label: 'Languages you speak', placeholder: 'English, Spanish' },
              { name: 'mobilePhone', label: 'Mobile', type: 'tel' },
              { name: 'homePhone', label: 'Home phone', type: 'tel' },
              { name: 'personalEmail', label: 'Personal email', type: 'email', span: 2 },
            ] },
            edit === 'address' && { fields: [
              { name: 'street', label: 'Street', span: 2 },
              { name: 'apt', label: 'Apt or suite' },
              { name: 'city', label: 'City' },
              { name: 'state', label: 'State' },
              { name: 'zip', label: 'ZIP' },
            ] },
            edit === 'emergency' && { fields: [
              { name: 'emergencyName', label: 'Name', span: 2 },
              { name: 'emergencyRelationship', label: 'Relationship', placeholder: 'Spouse, parent, friend' },
              { name: 'emergencyPhone', label: 'Phone', type: 'tel' },
            ] },
          ].filter(Boolean)}
          onClose={() => setEdit(null)}
          onSubmit={savePersonal}
        />
      )}
    </div>
  )
}

/* ── Job and access ────────────────────────────────────────────────── */

function JobSection({ r, linked, roleName, modules }) {
  return (
    <div className="space-y-4">
      {linked && (
        <Card title="Job">
          <DetailGrid items={[
            ['Job title', r.jobTitle],
            ['Department', r.department],
            r.designation && ['Credentials', r.designation],
            ['Category', r.category],
            ['Manager', r.managerName],
            r.provider && ['Supervising provider', r.supervisorName],
            ['Location', r.location],
            ['Employment type', r.employmentType],
            ['FTE', r.fte],
            ['Hours per week', r.hoursPerWeek],
            ['Shift', r.shift],
            ['Work arrangement', r.workArrangement],
            ['Start date', fmtDate(r.startDate)],
            ['Status', STATUS_LABEL[r.status] || r.status],
          ]}
          />
        </Card>
      )}
      {linked && r.provider && (
        <Card title="Provider details">
          <DetailGrid items={[
            ['Specialty', [r.specialty, r.subspecialty].filter(Boolean).join(' · ')],
            ['NPI', r.npi],
            ['CAQH ID', r.caqhId],
            ['Taxonomy', r.taxonomyCode],
          ]}
          />
        </Card>
      )}
      <Card title="Access in Utessa">
        <DetailGrid items={[
          ['Role', roleName],
          ['Apps you can open', modules.length ? <span className="flex flex-wrap gap-1.5">{modules.map((m) => <Pill key={m} tone="teal">{MODULE_NAME[m] || m}</Pill>)}</span> : 'Workspace only'],
        ]}
        />
        <p className="m-0 mt-3 text-[12.5px] text-mist-600">Your practice owner or admin sets your role on the Team page.</p>
      </Card>
    </div>
  )
}

/* ── Licenses and credentials ──────────────────────────────────────── */

function CredentialsSection({ data, r, reload, showToast }) {
  const [caqhOpen, setCaqhOpen] = useState(false)
  return (
    <div className="space-y-4">
      <Card title="Licenses and credentials" bodyClassName="p-0">
        <DataTable
          rows={credentialRows(r)}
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
      {r.provider && r.caqhId && (
        <Card title="CAQH attestation" actions={<Button size="sm" onClick={() => setCaqhOpen(true)}>I attested in CAQH</Button>}>
          <DetailGrid items={[
            ['Last attested', r.caqhAttestedOn ? fmtDate(r.caqhAttestedOn) : 'No date yet'],
            ['Next due', r.caqhDueOn ? <span className="inline-flex items-center gap-2">{fmtDate(r.caqhDueOn)} <Pill tone={dueState(r.caqhDueOn, 30).tone}>{dueState(r.caqhDueOn, 30).label}</Pill></span> : '—'],
          ]}
          />
          <p className="m-0 mt-3 text-[12.5px] text-mist-600">Insurance companies stop using your CAQH profile when the attestation is late. Attest on <a href="https://proview.caqh.org/" target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">the CAQH website</a>, then add the date here.</p>
          <CaqhModal
            open={caqhOpen}
            attestedOn={r.caqhAttestedOn}
            cycleDays={r.caqhCycleDays}
            withProof
            onClose={() => setCaqhOpen(false)}
            onSubmit={async (v) => {
              // The proof first: when it can't be saved, the date is not saved either
              if (v.file) await myProfile.upload(v.file, { category: 'Credentialing file', docType: 'CAQH attestation' })
              await myProfileSave.caqh({ attestedOn: v.attestedOn, illinois: Boolean(v.illinois) })
              setCaqhOpen(false)
              showToast('Date saved')
              reload()
            }}
          />
        </Card>
      )}
      {r.provider && (
        <>
          <Card title="Insurance enrollments" bodyClassName="p-0">
            <DataTable
              rows={data.enrollments}
              pageSize={10}
              empty="No insurance enrollments yet."
              columns={[
                { key: 'payerName', label: 'Payer' },
                { key: 'state', label: 'State' },
                { key: 'products', label: 'Plan' },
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
        </>
      )}
      <p className="m-0 text-[12.5px] text-mist-600">Renewed a license? Upload the new copy under Documents and your practice updates the record.</p>
    </div>
  )
}

/* ── Documents ─────────────────────────────────────────────────────── */

function DocumentsSection({ data, openUpload }) {
  const have = new Set((data.files || []).map((f) => f.docType))
  const required = requiredDocs(data.record).map((d) => ({ id: d, docType: d, onFile: have.has(d) }))
  return (
    <div className="space-y-4">
      <Card title="My documents" bodyClassName="p-0" actions={<Button size="sm" onClick={openUpload}><Icon name="upload" className="h-4 w-4" />Upload</Button>}>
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
      <Card title="Required for your job" subtitle={`${required.filter((d) => d.onFile).length} of ${required.length} on file`} bodyClassName="p-0">
        <DataTable
          rows={required}
          pageSize={20}
          columns={[
            { key: 'docType', label: 'Document' },
            { key: 'onFile', label: 'Status', render: (d) => (d.onFile ? <Pill tone="green">On file</Pill> : <Pill tone="amber">Missing</Pill>) },
          ]}
        />
      </Card>
    </div>
  )
}

/* ── Time off and shifts ───────────────────────────────────────────── */

const PTO_TONE = { PENDING: 'amber', APPROVED: 'green', DENIED: 'red', CANCELLED: 'gray' }

function TimeSection() {
  const { data: status, error } = useAsync(() => tc.status(), [])
  const { data: bal } = useAsync(() => tc.balances().catch(() => null), [])
  const { data: pto } = useAsync(() => tc.pto('mine').catch(() => []), [])
  if (!status && !error) return <Loading />
  const shifts = (status?.schedule || []).slice(0, 5)
  return (
    <div className="space-y-4">
      <Alert>{error}</Alert>
      {status && (
        <Card title="This week" actions={<AppLink to="/app/timeclock" className="text-[13px] font-semibold text-brand-700 hover:underline">Open Time Clock</AppLink>}>
          <DetailGrid items={[
            ['Right now', status.state === 'IN' ? <Pill tone="green" dot>Clocked in</Pill> : status.state === 'BREAK' ? <Pill tone="amber" dot>On break</Pill> : <Pill tone="gray" dot>Clocked out</Pill>],
            ['Today', minutes(status.todayMinutes)],
            ['This week', minutes(status.weekMinutes)],
            ['Pay period', `${fmtDate(status.periodStart)} – ${fmtDate(status.periodEnd)} · ${minutes(status.periodMinutes)}`],
          ]}
          />
        </Card>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Time off balance" actions={<AppLink to="/app/timeclock/time-off" className="text-[13px] font-semibold text-brand-700 hover:underline">Request time off</AppLink>}>
          {bal?.tracked && bal.banks?.length
            ? <DetailGrid items={bal.banks.map((b) => [b.label, `${hours(b.available)} available${Number(b.pending) ? ` · ${hours(b.pending)} pending` : ''}`])} />
            : <p className="m-0 text-[13px] text-mist-600">Your practice doesn't track time off balances for you.</p>}
        </Card>
        <Card title="Next shifts" actions={<AppLink to="/app/timeclock/schedule" className="text-[13px] font-semibold text-brand-700 hover:underline">Open schedule</AppLink>}>
          {shifts.length
            ? <DetailGrid items={shifts.map((s) => [fmtDate(s.date), `${fmtDateTime(s.startsAt).split(', ').pop()} – ${fmtDateTime(s.endsAt).split(', ').pop()}`])} />
            : <p className="m-0 text-[13px] text-mist-600">No shifts scheduled.</p>}
        </Card>
      </div>
      <Card title="My time off requests" bodyClassName="p-0">
        <DataTable
          rows={(pto || []).slice(0, 20)}
          empty="No time off requests yet."
          columns={[
            { key: 'type', label: 'Type' },
            { key: 'startDate', label: 'Dates', nowrap: true, render: (x) => (x.startDate === x.endDate ? fmtDate(x.startDate) : `${fmtDate(x.startDate)} – ${fmtDate(x.endDate)}`) },
            { key: 'hours', label: 'Hours', render: (x) => hours(x.hours) },
            { key: 'status', label: 'Status', toneList: Object.entries(PTO_TONE).map(([value, tone]) => ({ value, label: value.charAt(0) + value.slice(1).toLowerCase(), tone })) },
          ]}
        />
      </Card>
    </div>
  )
}

/* ── Equipment ─────────────────────────────────────────────────────── */

function EquipmentSection({ data }) {
  return (
    <Card title="Equipment" bodyClassName="p-0">
      <DataTable
        rows={data.equipment}
        empty="Nothing is assigned to you."
        columns={[
          { key: 'name', label: 'Item', render: (a) => <b className="font-semibold">{a.name}</b> },
          { key: 'assetType', label: 'Type' },
          { key: 'tag', label: 'Asset tag' },
          { key: 'serial', label: 'Serial number' },
          { key: 'location', label: 'Location', render: (a) => [a.location, a.room].filter(Boolean).join(' · ') },
          { key: 'status', label: 'Status' },
          { key: 'warrantyEnds', label: 'Warranty ends', nowrap: true, render: (a) => fmtDate(a.warrantyEnds) },
        ]}
      />
    </Card>
  )
}

/* ── Connected apps ────────────────────────────────────────────────── */

function AppsSection() {
  return (
    <div className="space-y-4">
      <GoogleAccountCard />
      <MicrosoftAccountCard />
      <ZoomAccountCard />
      <RingCentralCard />
    </div>
  )
}

/** The person's own RingCentral phone line (CRM). Shown only to roles that make calls. */
function RingCentralCard() {
  const phone = useRingCentralPhone()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const s = phone?.status
  if (!phone?.enabled || !s?.configured || !s?.enabled) return null
  const pill = s.connected ? <Pill tone="green" dot>Connected</Pill>
    : s.status === 'NEEDS_RECONNECT' ? <Pill tone="amber" dot>Needs reconnecting</Pill>
      : <Pill tone="gray" dot>Not connected</Pill>
  async function connect() {
    setBusy(true)
    setError('')
    const res = await phone.connect()
    setBusy(false)
    if (res?.ok === false) setError(res.message || 'RingCentral sign-in did not finish.')
  }
  return (
    <Card
      title={<span className="flex flex-wrap items-center gap-2">RingCentral phone {pill}</span>}
      subtitle="Your own phone line for calls and texts from the CRM."
      actions={s.connected ? <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>Disconnect</Button> : null}
    >
      <Alert>{error}</Alert>
      {s.connected
        ? <DetailGrid items={[['Extension', [s.extensionName, s.extensionNumber && `Ext. ${s.extensionNumber}`].filter(Boolean).join(' · ')], ['Caller ID', s.callerIdNumber], ['Texts from', s.smsNumber]]} />
        : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-mist-200 px-4 py-3">
            <p className="m-0 text-[13px] text-mist-700">RingCentral will ask you to sign in and allow Utessa to place calls and send texts for you.</p>
            <Button variant="secondary" onClick={connect} disabled={busy}>{busy ? 'Waiting for RingCentral…' : s.status === 'NEEDS_RECONNECT' ? 'Reconnect' : 'Connect RingCentral'}</Button>
          </div>
        )}
      <ConfirmModal
        open={confirm}
        title="Disconnect RingCentral?"
        message="Utessa stops placing calls and texts from your RingCentral line until you connect it again."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          try { await phone.disconnect() } catch (err) { setError(err.message) }
          setConfirm(false)
        }}
        onClose={() => setConfirm(false)}
      />
    </Card>
  )
}

/* ── Sign-in and security ──────────────────────────────────────────── */

function SecuritySection({ account, reloadAccount, showToast }) {
  const { data, error, reload } = useAsync(() => myAccount.security(), [])
  const [pwOpen, setPwOpen] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [err, setErr] = useState('')
  if (!data && !error) return <Loading />
  const sessions = data?.sessions || []
  const others = sessions.filter((s) => !s.current).length

  async function endOne(s) {
    setErr('')
    try {
      await myAccount.endSession(s.id)
      if (s.current) { window.location.href = '/login'; return }
      showToast('Signed out of that device')
      reload()
    } catch (e) {
      setErr(e.message)
    }
  }
  async function endOthers() {
    setErr('')
    try {
      const res = await myAccount.endOtherSessions()
      showToast(`Signed out of ${res.ended} other device${res.ended === 1 ? '' : 's'}`)
      reload()
    } catch (e) {
      setErr(e.message)
    }
  }

  return (
    <div className="space-y-4">
      <Alert>{error || err}</Alert>
      <Card title="Password" actions={<Button size="sm" variant="secondary" onClick={() => setPwOpen(true)}>Change password</Button>}>
        <DetailGrid items={[
          ['Last changed', data.passwordChangedAt ? fmtDateTime(data.passwordChangedAt) : 'Not changed since the account was made'],
          ['Account made', fmtDate(account.createdAt)],
        ]}
        />
        <p className="m-0 mt-3 text-[12.5px] text-mist-600">Changing your password signs you out on every other device.</p>
      </Card>

      <TwoStepCard account={account} reloadAccount={reloadAccount} showToast={showToast} />

      <Card
        title="Where you're signed in"
        subtitle={`${sessions.length} device${sessions.length === 1 ? '' : 's'}. Don't know one? Sign it out and change your password.`}
        bodyClassName="p-0"
        actions={others > 0 ? <Button size="sm" variant="secondary" onClick={() => setConfirm('others')}>Sign out of all other devices</Button> : null}
      >
        <DataTable
          rows={sessions}
          empty="No open sessions."
          columns={[
            { key: 'device', label: 'Device', render: (s) => <span className="inline-flex flex-wrap items-center gap-2"><b className="font-semibold">{s.browser} on {s.device}</b>{s.current && <Pill tone="teal">This device</Pill>}</span> },
            { key: 'ipAddress', label: 'IP address', render: (s) => s.ipAddress || '—' },
            { key: 'signedInAt', label: 'Signed in', nowrap: true, render: (s) => fmtDateTime(s.signedInAt) },
            { key: 'lastActiveAt', label: 'Last active', nowrap: true, render: (s) => (s.current ? 'Now' : fmtRelative(s.lastActiveAt)) },
          ]}
          actions={(sel) => (sel.length === 1 ? [{ label: sel[0].current ? 'Sign out of this device' : 'Sign out', onClick: () => setConfirm(sel[0]) }] : [])}
        />
      </Card>

      <Card title="Recent sign-ins" subtitle="The last 20 times someone signed in, or tried to, with your email." bodyClassName="p-0">
        <DataTable
          rows={(data.signIns || []).map((e, i) => ({ ...e, id: i }))}
          empty="No sign-ins recorded yet."
          columns={[
            { key: 'success', label: 'Result', render: (e) => (e.success ? <Pill tone="green">Signed in</Pill> : <Pill tone="red">{e.reason || 'Refused'}</Pill>) },
            { key: 'device', label: 'Device', render: (e) => `${e.browser} on ${e.device}` },
            { key: 'ipAddress', label: 'IP address', render: (e) => e.ipAddress || '—' },
            { key: 'at', label: 'When', nowrap: true, render: (e) => fmtDateTime(e.at) },
          ]}
        />
      </Card>

      <FormModal
        open={pwOpen}
        title="Change password"
        subtitle="You stay signed in here. Every other device is signed out."
        submitLabel="Change password"
        initial={{ currentPassword: '', newPassword: '', confirmPassword: '' }}
        sections={[{ fields: [
          { name: 'currentPassword', label: 'Current password *', type: 'password', required: true, span: 2 },
          { name: 'newPassword', label: 'New password *', type: 'password', required: true, hint: 'At least 8 characters.' },
          { name: 'confirmPassword', label: 'Type it again *', type: 'password', required: true },
        ] }]}
        onClose={() => setPwOpen(false)}
        onSubmit={async (v) => {
          if (v.newPassword !== v.confirmPassword) throw new Error('The two new passwords are not the same.')
          await myAccount.changePassword(v.currentPassword, v.newPassword)
          setPwOpen(false)
          showToast('Password changed. Your other devices were signed out.')
          reload()
          reloadAccount()
        }}
      />
      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm === 'others' ? 'Sign out of all other devices?' : confirm?.current ? 'Sign out of this device?' : 'Sign out of this device?'}
        message={confirm === 'others'
          ? `${others} other device${others === 1 ? '' : 's'} will need to sign in again. You stay signed in here.`
          : confirm?.current ? 'You will go to the sign-in page.' : `${confirm?.browser} on ${confirm?.device} will need to sign in again.`}
        confirmLabel="Sign out"
        onConfirm={async () => {
          const c = confirm
          setConfirm(null)
          if (c === 'others') await endOthers()
          else await endOne(c)
        }}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

/* ── Two-step sign-in ──────────────────────────────────────────────── */

function TwoStepCard({ account, reloadAccount, showToast }) {
  const ts = account.twoStep || {}
  const [setup, setSetup] = useState(null) // { secret, otpauthUrl }
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [codes, setCodes] = useState(null) // backup codes to show once
  const [ask, setAsk] = useState(null) // 'off' | 'codes'

  async function start() {
    setErr('')
    setCode('')
    try {
      setSetup(await myAccount.twoStepSetup())
    } catch (e) {
      setErr(e.message)
    }
  }
  async function confirm(e) {
    e?.preventDefault()
    if (code.length !== 6) { setErr('Enter the 6-digit code from your app.'); return }
    setBusy(true)
    setErr('')
    try {
      const res = await myAccount.twoStepEnable(code)
      setSetup(null)
      setCodes(res.codes)
      reloadAccount()
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card
      title={<span className="flex flex-wrap items-center gap-2">Two-step sign-in {ts.enabled ? <Pill tone="green" dot>On</Pill> : <Pill tone="gray" dot>Off</Pill>}</span>}
      subtitle="After your password, Utessa also asks for a code from an authenticator app on your phone. Someone who learns your password still can't get in."
      actions={ts.enabled
        ? (ts.requiredByPractice ? <span className="text-[12.5px] text-mist-600">Required by your practice</span> : <Button size="sm" variant="secondary" onClick={() => setAsk('off')}>Turn off</Button>)
        : <Button size="sm" onClick={start}>Turn on</Button>}
    >
      <Alert>{!setup && err}</Alert>
      {ts.enabled ? (
        <>
          <DetailGrid items={[
            ['Turned on', fmtDate(ts.enabledAt)],
            ['Backup codes left', ts.backupCodesLeft <= 2 ? <Pill tone="amber">{ts.backupCodesLeft} of 10</Pill> : `${ts.backupCodesLeft} of 10`],
          ]}
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button size="sm" variant="secondary" onClick={() => setAsk('codes')}>Make new backup codes</Button>
            <span className="text-[12.5px] text-mist-600">The old backup codes stop working.</span>
          </div>
        </>
      ) : (
        <p className="m-0 text-[13px] text-mist-700">You need an authenticator app, such as Google Authenticator, Microsoft Authenticator or Authy.</p>
      )}

      <Modal
        open={Boolean(setup)}
        size="md"
        title="Turn on two-step sign-in"
        onClose={() => setSetup(null)}
        footer={<><Button variant="secondary" onClick={() => setSetup(null)}>Cancel</Button><Button onClick={confirm} disabled={busy}>{busy ? 'Checking…' : 'Turn on'}</Button></>}
      >
        {setup && (
          <form onSubmit={confirm} className="space-y-4">
            <TwoStepScan setup={setup} code={code} onCode={(v) => { setCode(v); setErr('') }} />
            <Alert>{err}</Alert>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(codes)}
        size="md"
        title="Save your backup codes"
        subtitle="Use one if your phone isn't with you. Each code works once. You won't see them again."
        onClose={() => setCodes(null)}
        footer={<Button onClick={() => { setCodes(null); showToast('Two-step sign-in is on') }}>I saved them</Button>}
      >
        {codes && <BackupCodes codes={codes} email={account.email} onCopied={() => showToast('Copied')} />}
      </Modal>

      <FormModal
        open={Boolean(ask)}
        size="md"
        title={ask === 'off' ? 'Turn off two-step sign-in?' : 'Make new backup codes'}
        subtitle={ask === 'off' ? 'Your account is then protected by your password only.' : 'Your old backup codes stop working.'}
        submitLabel={ask === 'off' ? 'Turn off' : 'Make new codes'}
        initial={{ password: '' }}
        sections={[{ fields: [{ name: 'password', label: 'Your password *', type: 'password', required: true, span: 2 }] }]}
        onClose={() => setAsk(null)}
        onSubmit={async (v) => {
          if (ask === 'off') {
            await myAccount.twoStepDisable(v.password)
            setAsk(null)
            showToast('Two-step sign-in is off')
          } else {
            const res = await myAccount.twoStepBackupCodes(v.password)
            setAsk(null)
            setCodes(res.codes)
          }
          reloadAccount()
        }}
      />
    </Card>
  )
}

/* ── Notifications ─────────────────────────────────────────────────── */

function NotificationsSection({ account, reloadAccount, showToast, modules }) {
  const { user } = useAuth()
  const canReviewIncidents = permissionsFor(user?.role).has('incidents')
  const [prefs, setPrefs] = useState(account.bell || {})
  const [err, setErr] = useState('')
  const summary = useAsync(() => api('/api/v1/automations/mine'), [])
  useEffect(() => { setPrefs(account.bell || {}) }, [account.bell])
  const topics = [
    { id: 'workspace', label: 'Workspace', hint: 'Tasks given to you, due and overdue tasks, messages, and automation reminders.' },
    { id: 'calendar', label: 'Calendar', hint: 'Meetings about to start, and meetings that were changed or cancelled.' },
    modules.includes('pm') && { id: 'projects', label: 'Projects', hint: 'Project tasks given to you, comments and due dates.' },
    modules.includes('tc') && { id: 'timeclock', label: 'Time Clock', hint: 'Timesheets to approve, time off answers and missed clock-outs.' },
    canReviewIncidents && { id: 'incidents', label: 'Incident reports', hint: 'New reports to review, and HIPAA or OSHA deadlines in the next 7 days.' },
  ].filter(Boolean)
  async function flip(id, on) {
    const next = { ...prefs, [id]: on }
    setPrefs(next)
    setErr('')
    try {
      await myAccount.saveBell(next)
      showToast(on ? 'Shown under the bell' : 'Hidden from the bell')
      reloadAccount()
    } catch (e) {
      setPrefs(prefs)
      setErr(e.message)
    }
  }
  async function flipSummary(on) {
    setErr('')
    try {
      await api('/api/v1/automations/mine', { method: 'PUT', body: { on } })
      await summary.reload()
      showToast(on ? 'You get the morning summary' : 'Morning summary turned off for you')
    } catch (e) {
      setErr(e.message)
    }
  }
  return (
    <div className="space-y-4">
      <Alert>{err}</Alert>
      {summary.data?.available && (
        <Card title="Emails to you" subtitle="Only you are affected.">
          <Toggle checked={summary.data.on} onChange={flipSummary} label="Morning summary" hint="Weekdays at 7:00: one short email with what needs attention today." />
        </Card>
      )}
      <Card title="Bell alerts" subtitle="Turn off groups you don't want to see under the bell. Only you are affected.">
        <div className="space-y-2">
          {topics.map((t) => <Toggle key={t.id} checked={prefs[t.id] !== false} onChange={(v) => flip(t.id, v)} label={t.label} hint={t.hint} />)}
        </div>
      </Card>
      <p className="m-0 text-[12.5px] text-mist-600">Emails about your account, such as password resets and invites, are always sent.</p>
    </div>
  )
}
