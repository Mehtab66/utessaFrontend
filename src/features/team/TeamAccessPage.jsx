import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import Select from '../../shared/ui/Select'
import { MODULES, assignableRoles, navForRole, enabledModuleIds, practiceRoleList, roleIcon, roleLabel, setPracticeRolePermissions } from '../../shared/security/roles'
import Icon from '../../shared/ui/Icon'
import {
  ActionMenu, Alert, Avatar, Button, Card, ConfirmModal, DataTable, DetailGrid, FilterSelect, INPUT, Modal, PageHeader, Pill,
  SearchInput, Segmented, SidePanel, Tabs, Timeline, Toolbar, fmtDate, fmtDateTime, fmtRelative, useAsync, useToast,
} from '../crm/ui'
import { team } from './teamApi'
import RolesPermissions from './RolesPermissions'

/* ── Lists and labels ─────────────────────────────────────────────── */
const STATUS = [
  { value: 'Active', label: 'Active', tone: 'green' },
  { value: 'Invited', label: 'Invited', tone: 'amber' },
  { value: 'Expired', label: 'Invite expired', tone: 'red' },
]
/** A role shown as its icon and name (no colours: roles are told apart by icon). */
function RoleName({ role, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${className}`}>
      <Icon name={roleIcon(role)} className="h-4 w-4 shrink-0 text-mist-500" />
      {roleLabel(role)}
    </span>
  )
}
const ACCESS = [
  { value: 'On', label: 'On', tone: 'green' },
  { value: 'Off', label: 'Off', tone: 'gray' },
]
const ACTION_LABEL = {
  INVITE_SENT: 'Invite sent',
  INVITE_RESENT: 'Invite resent',
  INVITE_CANCELLED: 'Invite cancelled',
  INVITE_ACCEPTED: 'Joined the practice',
  ROLE_CHANGED: 'Role changed',
  RECORD_LINKED: 'Record linked',
  RECORD_UNLINKED: 'Record unlinked',
  ACCESS_REMOVED: 'Access removed',
  ROLE_PERMISSIONS_CHANGED: 'Role access changed',
  ROLES_CUSTOMIZED: 'Roles customized',
  ROLE_DELETED: 'Role deleted',
  PROFILE_UPDATED: 'Updated own profile',
  PASSWORD_CHANGED: 'Changed password',
  SIGNED_OUT_OTHERS: 'Signed out other devices',
  TWO_STEP_ON: 'Turned on two-step sign-in',
  TWO_STEP_OFF: 'Turned off two-step sign-in',
  BACKUP_CODES_RENEWED: 'Made new backup codes',
  TWO_STEP_RESET: 'Two-step sign-in reset',
  TWO_STEP_REQUIRED: 'Two-step sign-in required',
  TWO_STEP_NOT_REQUIRED: 'Two-step sign-in made optional',
}
const ACTION_TONES = [
  { value: 'INVITE_SENT', tone: 'amber' }, { value: 'INVITE_RESENT', tone: 'amber' }, { value: 'INVITE_CANCELLED', tone: 'gray' },
  { value: 'INVITE_ACCEPTED', tone: 'green' }, { value: 'ROLE_CHANGED', tone: 'blue' }, { value: 'RECORD_LINKED', tone: 'teal' },
  { value: 'RECORD_UNLINKED', tone: 'gray' }, { value: 'ACCESS_REMOVED', tone: 'red' }, { value: 'ROLE_PERMISSIONS_CHANGED', tone: 'ink' },
  { value: 'ROLES_CUSTOMIZED', tone: 'ink' }, { value: 'ROLE_DELETED', tone: 'red' },
  { value: 'PROFILE_UPDATED', tone: 'teal' }, { value: 'PASSWORD_CHANGED', tone: 'ink' }, { value: 'SIGNED_OUT_OTHERS', tone: 'gray' },
  { value: 'TWO_STEP_ON', tone: 'green' }, { value: 'TWO_STEP_OFF', tone: 'amber' }, { value: 'BACKUP_CODES_RENEWED', tone: 'gray' },
  { value: 'TWO_STEP_RESET', tone: 'red' }, { value: 'TWO_STEP_REQUIRED', tone: 'green' }, { value: 'TWO_STEP_NOT_REQUIRED', tone: 'amber' },
]
const CHANGE_GROUPS = {
  invites: ['INVITE_SENT', 'INVITE_RESENT', 'INVITE_CANCELLED', 'INVITE_ACCEPTED'],
  roles: ['ROLE_CHANGED', 'ROLE_PERMISSIONS_CHANGED', 'ROLES_CUSTOMIZED', 'ROLE_DELETED'],
  records: ['RECORD_LINKED', 'RECORD_UNLINKED'],
  removed: ['ACCESS_REMOVED'],
  security: ['TWO_STEP_REQUIRED', 'TWO_STEP_NOT_REQUIRED', 'TWO_STEP_RESET'],
  self: ['PROFILE_UPDATED', 'PASSWORD_CHANGED', 'SIGNED_OUT_OTHERS', 'TWO_STEP_ON', 'TWO_STEP_OFF', 'BACKUP_CODES_RENEWED', 'TWO_STEP_RESET'],
}
// For the person's activity list (reuses the shared Timeline look)
const TIMELINE_TYPE = {
  INVITE_SENT: 'EMAIL', INVITE_RESENT: 'EMAIL', INVITE_CANCELLED: 'SYSTEM', INVITE_ACCEPTED: 'MEETING',
  ROLE_CHANGED: 'STATUS_CHANGE', RECORD_LINKED: 'NOTE', RECORD_UNLINKED: 'NOTE', ACCESS_REMOVED: 'SYSTEM',
  PROFILE_UPDATED: 'NOTE', PASSWORD_CHANGED: 'SYSTEM', SIGNED_OUT_OTHERS: 'SYSTEM',
  TWO_STEP_ON: 'SYSTEM', TWO_STEP_OFF: 'SYSTEM', BACKUP_CODES_RENEWED: 'SYSTEM', TWO_STEP_RESET: 'SYSTEM',
}

const ONLINE_MS = 10 * 60 * 1000
/** Roles that can be given out right now, in the practice's order (read at render time). */
const roleOptions = () => assignableRoles().map((r) => ({ value: r.key, label: r.name }))
const recordLabel = (r) => `${r.name} · ${r.provider ? 'Provider' : 'Staff'}${r.jobTitle ? ` · ${r.jobTitle}` : ''}`
const linkedLabel = (type) => (type === 'PROVIDER' ? 'Provider' : type === 'STAFF' ? 'Staff' : null)
const isOnline = (iso) => iso && Date.now() - new Date(iso).getTime() < ONLINE_MS
const ROW_INPUT = INPUT.replace('mt-1 ', '')
const EMAIL_RE = /[^\s@,;<>"']+@[^\s@,;<>"']+\.[^\s@,;<>"']+/g

/** What a role can use in each module the practice has on. */
function moduleAccess(role, enabledServices) {
  const sections = navForRole(role, enabledServices)
  const on = new Set(enabledModuleIds(enabledServices))
  return MODULES.filter((m) => on.has(m.id)).map((m) => {
    const section = sections.find((s) => s.items.some((i) => i.service === m.id))
    const pages = section ? section.items.map((i) => i.label) : []
    return { id: m.id, module: m.name, access: pages.length ? 'On' : 'Off', pages: pages.join(', ') }
  })
}

function downloadCsv(filename, header, rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Team access manager (owner and admin only). Strict role-based access: what a person can use comes
 * from their one role. Members and open invites share one People list. Same page the top-bar team button opens.
 */
export default function TeamAccessPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => team.overview(), [])
  const records = useAsync(() => team.records(), [])
  const history = useAsync(() => team.history(), [])
  // The practice's saved role settings, so module counts show what each role really gets
  const roleSettings = useAsync(() => team.roles().then((d) => { setPracticeRolePermissions(d.roles); return d }), [])
  const [tab, setTab] = useState('people')
  const [rolesFocus, setRolesFocus] = useState(null)
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [linkFilter, setLinkFilter] = useState('ALL')
  const [view, setView] = useState('list')
  const [selected, setSelected] = useState([])
  const [inviteOpen, setInviteOpen] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [bulkRole, setBulkRole] = useState(false)
  const [toast, showToast] = useToast()

  const members = data?.members || []
  const invites = data?.invites || []
  const seats = data?.seats
  const seatsLeft = seats ? Math.max(0, seats.max - seats.used - seats.reserved) : null
  // Same module list as Billing: the plan or trial, not only the modules currently switched on.
  const enabledServices = Array.isArray(user?.entitledModules) ? user.entitledModules : user?.enabledServices
  const totalModules = useMemo(() => enabledModuleIds(enabledServices).length, [enabledServices])

  // One list: people with access, then open invites
  const people = useMemo(() => {
    const m = members.map((x) => ({
      ...x,
      id: `u:${x.userId}`,
      kind: 'member',
      name: x.fullName,
      status: 'Active',
      record: x.staffName ? `${linkedLabel(x.linkedType)} · ${x.staffName}` : null,
      modules: moduleAccess(x.role, enabledServices).filter((r) => r.access === 'On').length,
    }))
    const i = invites.map((x) => ({
      ...x,
      id: `i:${x.id}`,
      inviteId: x.id,
      kind: 'invite',
      sentAt: x.sentAt || x.createdAt,
      resent: !!x.sentAt && new Date(x.sentAt).getTime() - new Date(x.createdAt).getTime() > 60000,
      name: x.fullName,
      status: x.status === 'EXPIRED' ? 'Expired' : 'Invited',
      record: x.staffName || null,
      modules: moduleAccess(x.role, enabledServices).filter((r) => r.access === 'On').length,
    }))
    return [...m, ...i]
  }, [members, invites, enabledServices])

  const counts = useMemo(() => {
    const c = { role: {}, status: {}, linked: 0, unlinked: 0 }
    people.forEach((p) => {
      c.role[p.role] = (c.role[p.role] || 0) + 1
      c.status[p.status] = (c.status[p.status] || 0) + 1
      if (p.kind === 'member') p.record ? c.linked++ : c.unlinked++
    })
    return c
  }, [people])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return people
      .filter((p) => roleFilter === 'ALL' || p.role === roleFilter)
      .filter((p) => statusFilter === 'ALL' || p.status === statusFilter)
      .filter((p) => linkFilter === 'ALL' || (p.kind === 'member' && (linkFilter === 'LINKED' ? !!p.record : !p.record)))
      .filter((p) => !q || `${p.name || ''} ${p.email} ${p.record || ''}`.toLowerCase().includes(q))
  }, [people, roleFilter, statusFilter, linkFilter, query])

  const open = people.find((p) => p.id === openId) || null
  const chosen = people.filter((p) => selected.includes(p.id))
  const chosenMembers = chosen.filter((p) => p.kind === 'member' && p.role !== 'OWNER' && !p.you)
  const chosenInvites = chosen.filter((p) => p.kind === 'invite')
  const expiredCount = counts.status.Expired || 0

  async function refresh() {
    await Promise.all([reload(), records.reload(), history.reload()])
  }

  async function resend(p) {
    try {
      await team.resend(p.inviteId)
      showToast(`New invite link sent to ${p.email}`)
      await refresh()
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  /** Runs one call per person and reports how many worked. */
  async function runBulk(list, fn, done) {
    let ok = 0
    let firstError = null
    for (const p of list) {
      try {
        await fn(p)
        ok++
      } catch (e) {
        firstError = firstError || e.message
      }
    }
    setSelected([])
    await refresh()
    if (firstError) showToast(`${ok} of ${list.length} done. ${firstError}`, 'error')
    else showToast(done(ok))
  }

  function editRole(role) {
    setRolesFocus(role)
    setTab('roles')
  }

  function exportPeople() {
    downloadCsv(
      'team.csv',
      ['Name', 'Email', 'Role', 'Status', 'Linked record', 'Joined', 'Last active'],
      filtered.map((p) => [p.name || '', p.email, roleLabel(p.role), p.status, p.record || '', p.joinedAt ? fmtDate(p.joinedAt) : '', p.lastActiveAt ? fmtDateTime(p.lastActiveAt) : '']),
    )
  }

  const rowActions = (p) => p.kind === 'member'
    ? [
        { label: 'Open details', onClick: () => setOpenId(p.id) },
        { label: 'Change role', onClick: () => setOpenId(p.id), hidden: p.role === 'OWNER' || p.you },
        { label: 'Meet with…', onClick: () => navigate(`/app/calendar?meet=${p.userId}`), hidden: p.you || p.status !== 'Active' },
        { label: p.record ? 'Change linked record' : 'Link a staff record', onClick: () => setOpenId(p.id) },
        { label: 'Turn off two-step sign-in', onClick: () => setConfirm({ twoStep: p }), hidden: !p.twoStepOn || p.you || p.role === 'OWNER' },
        { label: 'Remove access', danger: true, onClick: () => setConfirm({ member: p }), hidden: p.role === 'OWNER' || p.you },
      ]
    : [
        { label: 'Open details', onClick: () => setOpenId(p.id) },
        { label: 'Resend invite', onClick: () => resend(p) },
        { label: 'Cancel invite', danger: true, onClick: () => setConfirm({ invite: p }) },
      ]

  const columns = [
    {
      key: 'name',
      label: 'Person',
      sortValue: (p) => (p.name || p.email).toLowerCase(),
      render: (p) => (
        <span className="flex items-center gap-2.5">
          {p.kind === 'invite'
            ? <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-mist-300 text-[11px] font-semibold text-mist-500">{(p.name || p.email)[0].toUpperCase()}</span>
            : <Avatar name={p.name} size="sm" />}
          <span className="min-w-0">
            <span className="block font-semibold">
              {p.name || <span className="font-normal text-mist-500">No name yet</span>}
              {p.you && <span className="ml-1 text-[12px] font-normal text-mist-600">· you</span>}
            </span>
            <span className="block text-[12px] text-mist-600">{p.email}</span>
          </span>
        </span>
      ),
    },
    { key: 'role', label: 'Role', nowrap: true, render: (p) => <RoleName role={p.role} />, sortValue: (p) => roleLabel(p.role) },
    { key: 'status', label: 'Status', nowrap: true, toneList: STATUS, render: (p) => STATUS.find((s) => s.value === p.status)?.label },
    {
      key: 'record',
      label: 'Linked record',
      render: (p) => p.record || (p.kind === 'member' ? <span className="text-mist-500">Not linked</span> : null),
    },
    {
      key: 'modules',
      label: 'Modules',
      nowrap: true,
      render: (p) => (
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex gap-[3px]" aria-hidden="true">
            {Array.from({ length: totalModules }, (_, k) => (
              <i key={k} className={`h-[7px] w-[7px] rounded-[2px] ${k < p.modules ? 'bg-brand-500' : 'bg-mist-200'}`} />
            ))}
          </span>
          <span className="text-[12.5px] text-mist-600">{p.modules} of {totalModules}</span>
        </span>
      ),
    },
    {
      key: 'lastActiveAt',
      label: 'Last active',
      nowrap: true,
      sortValue: (p) => (p.kind === 'member' ? p.lastActiveAt || '' : ''),
      render: (p) => {
        if (p.kind === 'invite') {
          return (
            <span className="text-[12.5px] text-mist-600" title={`${p.resent ? 'Resent' : 'Sent'} ${fmtDateTime(p.sentAt)}`}>
              {p.status === 'Expired' ? `Expired ${fmtDate(p.expiresAt)}` : `${p.resent ? 'Resent' : 'Sent'} ${fmtRelative(p.sentAt)} · expires ${fmtDate(p.expiresAt)}`}
            </span>
          )
        }
        if (!p.lastActiveAt) return <span className="text-mist-500">Not yet</span>
        return isOnline(p.lastActiveAt)
          ? <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-brand-600" />Active now</span>
          : <span title={fmtDateTime(p.lastActiveAt)}>{fmtRelative(p.lastActiveAt)}</span>
      },
    },
    { key: 'actions', label: '', sortable: false, render: (p) => <span className="flex justify-end"><ActionMenu items={rowActions(p)} /></span> },
  ]

  const table = (rows, empty) => (
    <DataTable
      loading={loading && !data}
      rows={rows}
      empty={empty}
      selectable
      selected={selected}
      onSelect={setSelected}
      onRowClick={(p) => setOpenId(p.id)}
      columns={columns}
    />
  )

  const groups = useMemo(() => {
    const order = practiceRoleList().map((r) => r.key)
    const extra = [...new Set(filtered.map((p) => p.role))].filter((r) => !order.includes(r))
    return [...order, ...extra].map((r) => ({ role: r, rows: filtered.filter((p) => p.role === r) })).filter((g) => g.rows.length)
  }, [filtered, roleSettings.data]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      {toast}
      <PageHeader
        title="Team"
        subtitle={(
          <>
            Invite people, choose their role and see who can use what.
            {seats && <SeatNote seats={seats} left={seatsLeft} />}
          </>
        )}
        actions={(
          <>
            {tab === 'people' && <Button variant="secondary" onClick={exportPeople} disabled={!filtered.length}>Export list</Button>}
            <Button onClick={() => setInviteOpen(true)}>Invite people</Button>
          </>
        )}
      />
      <Alert>{error}</Alert>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'people', label: 'People', count: people.length },
          { value: 'roles', label: 'Roles and permissions' },
          { value: 'security', label: 'Sign-in security' },
          { value: 'history', label: 'Access history' },
        ]}
      />

      {tab === 'security' && <SignInSecurity members={members} onChanged={refresh} showToast={showToast} />}

      {tab === 'people' && (
        <>
          {(expiredCount > 0 || counts.unlinked > 0) && (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-sun-100 bg-sun-50 px-3.5 py-2.5 text-[13px] text-sun-700">
              <b className="font-semibold">Needs attention:</b>
              <span>
                {[
                  expiredCount > 0 && `${expiredCount} invite${expiredCount === 1 ? ' has' : 's have'} expired`,
                  counts.unlinked > 0 && `${counts.unlinked} ${counts.unlinked === 1 ? 'person is' : 'people are'} not linked to a staff or provider record`,
                ].filter(Boolean).join(' · ')}
              </span>
              <span className="ml-auto flex gap-1.5">
                {expiredCount > 0 && <Button size="sm" variant="secondary" onClick={() => { setStatusFilter('Expired'); setLinkFilter('ALL') }}>Show expired</Button>}
                {counts.unlinked > 0 && <Button size="sm" variant="secondary" onClick={() => { setLinkFilter('UNLINKED'); setStatusFilter('ALL') }}>Show not linked</Button>}
              </span>
            </div>
          )}

          <Toolbar right={<Segmented value={view} onChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'role', label: 'By role' }]} />}>
            <SearchInput value={query} onChange={setQuery} placeholder="Search name or email" />
            <FilterSelect
              label="Role"
              value={roleFilter}
              onChange={setRoleFilter}
              allCount={people.length}
              options={Object.keys(counts.role).map((r) => ({ value: r, label: roleLabel(r), count: counts.role[r] }))}
            />
            <FilterSelect
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              allCount={people.length}
              options={STATUS.filter((s) => counts.status[s.value]).map((s) => ({ value: s.value, label: s.label, count: counts.status[s.value] }))}
            />
            <FilterSelect
              label="Record"
              value={linkFilter}
              onChange={setLinkFilter}
              options={[{ value: 'LINKED', label: 'Linked', count: counts.linked }, { value: 'UNLINKED', label: 'Not linked', count: counts.unlinked }]}
            />
          </Toolbar>

          {selected.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[5px] border border-brand-100 bg-brand-50 px-3 py-2 text-[13px]">
              <b className="text-navy">{selected.length} selected</b>
              {chosenMembers.length > 0 && <Button size="sm" variant="secondary" onClick={() => setBulkRole(true)}>Change role…</Button>}
              {chosenInvites.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => runBulk(chosenInvites, (p) => team.resend(p.inviteId), (n) => `${n} invite${n === 1 ? '' : 's'} resent`)}
                >
                  Resend invite{chosenInvites.length === 1 ? '' : 's'}
                </Button>
              )}
              {(chosenMembers.length > 0 || chosenInvites.length > 0) && (
                <Button size="sm" variant="danger" onClick={() => setConfirm({ bulk: [...chosenMembers, ...chosenInvites] })}>Remove</Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
              {chosen.length > chosenMembers.length + chosenInvites.length && (
                <span className="text-[12px] text-mist-600">The owner and you are skipped.</span>
              )}
            </div>
          )}

          {view === 'list'
            ? table(filtered, people.length ? 'No one matches these filters.' : 'No one here yet. Invite people to give them access.')
            : (
              <div className="space-y-4">
                {!groups.length && table([], 'No one matches these filters.')}
                {groups.map((g) => (
                  <section key={g.role}>
                    <div className="mb-2 flex flex-wrap items-center gap-2.5">
                      <RoleName role={g.role} className="text-[14px] font-semibold text-ink-950" />
                      <span className="text-[13px] text-mist-600">{g.rows.length} {g.rows.length === 1 ? 'person' : 'people'}</span>
                      <Button size="sm" variant="ghost" className="ml-auto" onClick={() => editRole(g.role)}>
                        {g.role === 'OWNER' ? 'See what this role can use' : 'Edit what this role can use'}
                      </Button>
                    </div>
                    {table(g.rows, '')}
                  </section>
                ))}
              </div>
            )}
          <p className="mt-2 text-[12.5px] text-mist-600">Click a person to see their access and activity, change their role or link their staff record.</p>
        </>
      )}

      {tab === 'roles' && <RolesPermissions showToast={showToast} initialRole={rolesFocus} members={members} onRolesChanged={() => { reload(); history.reload?.(); roleSettings.reload?.() }} />}
      {tab === 'history' && <AccessHistory history={history} />}

      <PersonPanel
        person={open}
        records={records.data || []}
        enabledServices={enabledServices}
        history={history.data || []}
        onClose={() => setOpenId(null)}
        onSaved={async () => {
          showToast('Access updated')
          await refresh()
        }}
        onRemove={(p) => setConfirm(p.kind === 'member' ? { member: p } : { invite: p })}
        onResend={resend}
        onEditRole={editRole}
      />

      <InviteModal
        open={inviteOpen}
        seatsLeft={seatsLeft}
        trial={seats?.trial}
        records={(records.data || []).filter((r) => !r.userId)}
        onClose={() => setInviteOpen(false)}
        onSent={async (n) => {
          setInviteOpen(false)
          showToast(n === 1 ? 'Invite sent' : `${n} invites sent`)
          await refresh()
        }}
        onPartial={refresh}
      />

      <BulkRoleModal
        open={bulkRole}
        count={chosenMembers.length}
        onClose={() => setBulkRole(false)}
        onConfirm={async (role) => {
          setBulkRole(false)
          await runBulk(
            chosenMembers,
            (p) => team.updateMember(p.userId, { role, staffMemberId: p.staffMemberId || null }),
            (n) => `${n} ${n === 1 ? 'person is' : 'people are'} now ${roleLabel(role)}`,
          )
        }}
      />

      <ConfirmModal
        open={!!confirm?.twoStep}
        title={`Turn off two-step sign-in for ${confirm?.twoStep?.fullName || 'this person'}?`}
        message="Use this when they lost their phone and their backup codes. They sign in with their password only, and can turn two-step sign-in on again from My profile."
        confirmLabel="Turn off"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          const p = confirm.twoStep
          setConfirm(null)
          try {
            await team.resetTwoStep(p.userId)
            showToast(`Two-step sign-in is off for ${p.fullName}`)
            await refresh()
          } catch (e) {
            showToast(e.message, 'error')
          }
        }}
      />

      <ConfirmModal
        open={!!confirm && !confirm.twoStep}
        title={confirm?.bulk
          ? `Remove ${confirm.bulk.length} ${confirm.bulk.length === 1 ? 'person' : 'people'}?`
          : confirm?.member ? `Remove ${confirm.member.fullName}?` : 'Cancel this invite?'}
        message={confirm?.bulk
          ? 'People lose access right away. Open invites are cancelled and their links stop working. Their tasks, time punches and notes stay.'
          : confirm?.member
            ? 'They lose access to this practice right away and can no longer sign in. Their tasks, time punches and notes stay. You can invite them again later.'
            : `The link sent to ${confirm?.invite?.email} stops working and the seat is freed.`}
        confirmLabel={confirm?.bulk ? 'Remove' : confirm?.member ? 'Remove access' : 'Cancel invite'}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (confirm.bulk) {
            const list = confirm.bulk
            setConfirm(null)
            await runBulk(list, (p) => (p.kind === 'member' ? team.removeMember(p.userId) : team.cancel(p.inviteId)), (n) => `${n} removed`)
            return
          }
          try {
            if (confirm.member) {
              await team.removeMember(confirm.member.userId)
              showToast(`${confirm.member.fullName} no longer has access`)
            } else {
              await team.cancel(confirm.invite.inviteId)
              showToast('Invite cancelled')
            }
            setOpenId(null)
            setConfirm(null)
            await refresh()
          } catch (e) {
            showToast(e.message, 'error')
          }
        }}
      />
    </div>
  )
}

/* ── Seats: one short line under the page title ─────────────────── */
function SeatNote({ seats, left }) {
  let text
  if (seats.trial) {
    text = left > 0
      ? `Free trial: invite up to ${seats.max} people. ${left} left.`
      : `Free trial: all ${seats.max} invites are used.`
  } else if (seats.max > 0) {
    text = `${seats.used + seats.reserved} of ${seats.max} seats used.`
  } else {
    text = 'Choose a plan in Billing to invite people.'
  }
  const needBilling = !seats.trial && left <= 0
  return (
    <span className="block">
      {text}
      {needBilling && <> <Link to="/app/billing" className="font-semibold text-brand-700 hover:underline">Go to Billing</Link></>}
    </span>
  )
}

/* ── Person side panel ────────────────────────────────────────────── */
function PersonPanel({ person, records, enabledServices, history, onClose, onSaved, onRemove, onResend, onEditRole }) {
  const [tab, setTab] = useState('access')
  const [role, setRole] = useState('')
  const [staffId, setStaffId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [lastId, setLastId] = useState(null)

  if (person && person.id !== lastId) {
    setLastId(person.id)
    setRole(person.role)
    setStaffId(person.staffMemberId || '')
    setError('')
    setTab('access')
  }
  if (!person && lastId) setLastId(null)

  const isMember = person?.kind === 'member'
  const isOwner = person?.role === 'OWNER'
  const roleLocked = !isMember || isOwner || person?.you
  const choices = (records || []).filter((r) => !r.userId || r.userId === person?.userId)
  const dirty = isMember && (role !== person.role || (staffId || '') !== (person.staffMemberId || ''))
  const shownRole = roleLocked ? person?.role : role
  const access = person ? moduleAccess(shownRole, enabledServices) : []
  const onCount = access.filter((a) => a.access === 'On').length

  const activity = useMemo(() => {
    if (!person) return []
    const email = person.email?.toLowerCase()
    return history
      .filter((a) => (person.userId && a.subjectUserId === person.userId) || (email && a.subjectEmail?.toLowerCase() === email))
      .map((a) => ({
        id: a.id,
        type: TIMELINE_TYPE[a.action] || 'SYSTEM',
        subject: ACTION_LABEL[a.action] || a.action,
        body: a.detail,
        actorName: a.actorName,
        occurredAt: a.createdAt,
      }))
  }, [person, history])

  async function save() {
    setSaving(true)
    setError('')
    try {
      await team.updateMember(person.userId, { role, staffMemberId: staffId || null })
      await onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const status = person ? STATUS.find((s) => s.value === person.status) : null

  return (
    <SidePanel
      open={!!person}
      onClose={onClose}
      title={person?.name || person?.email || ''}
      subtitle={person && (
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <span>{person.email}</span>
          <span className="text-mist-300">·</span>
          <RoleName role={person.role} className="text-ink-950" />
          {status && <Pill tone={status.tone}>{status.label}</Pill>}
        </span>
      )}
      footer={person && (isMember ? (
        <>
          {error && <p className="m-0 mr-auto max-w-[55%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          {!error && !roleLocked && <Button variant="danger" className="mr-auto" onClick={() => onRemove(person)}>Remove access</Button>}
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button onClick={save} disabled={saving || !dirty}>{saving ? 'Saving…' : 'Save changes'}</Button>
        </>
      ) : (
        <>
          <Button variant="danger" className="mr-auto" onClick={() => onRemove(person)}>Cancel invite</Button>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button onClick={() => onResend(person)}>Resend invite</Button>
        </>
      ))}
    >
      {person && (
        <>
          <div className="mb-4 rounded-[5px] border border-mist-200 px-4 py-3">
            <DetailGrid
              items={isMember ? [
                ['Joined', fmtDate(person.joinedAt)],
                ['Last active', person.lastActiveAt ? (isOnline(person.lastActiveAt) ? 'Active now' : `${fmtRelative(person.lastActiveAt)} · ${fmtDateTime(person.lastActiveAt)}`) : 'Not yet'],
                ['Phone', person.phone],
                ['Two-step sign-in', person.twoStepOn ? 'On' : 'Off'],
                ['Modules', `${onCount} of ${access.length}`],
              ] : [
                ['Sent by', person.invitedByName],
                [person.resent ? 'Last sent' : 'Sent', fmtDateTime(person.sentAt)],
                person.resent && ['First sent', fmtDateTime(person.createdAt)],
                [person.status === 'Expired' ? 'Link expired' : 'Link expires', fmtDateTime(person.expiresAt)],
                ['Linked record', person.record],
              ]}
            />
          </div>

          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'access', label: 'Access' },
              { value: 'activity', label: 'Activity', count: activity.length },
            ]}
          />

          {tab === 'access' && (
            <div className="space-y-4">
              {isMember && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-[12.5px] font-semibold text-navy">
                    Role
                    {roleLocked ? (
                      <p className="m-0 mt-1 rounded-lg border border-mist-200 bg-mist-25 px-3 py-2 text-sm font-normal text-mist-700">{roleLabel(person.role)}</p>
                    ) : (
                      <Select className={INPUT} value={role} onChange={(e) => setRole(e.target.value)}>
                        {roleOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </Select>
                    )}
                    <span className="mt-1 block text-[11.5px] font-normal text-mist-500">
                      {isOwner ? "The owner's role can't be changed." : person.you ? "You can't change your own role." : 'Takes effect on their next click.'}
                    </span>
                  </label>
                  <label className="block text-[12.5px] font-semibold text-navy">
                    Linked record
                    <Select className={INPUT} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                      <option value="">No record</option>
                      {choices.map((r) => <option key={r.id} value={r.id}>{recordLabel(r)}</option>)}
                    </Select>
                    <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Shown to them on My profile.</span>
                  </label>
                </div>
              )}
              <div>
                <p className="m-0 mb-1.5 text-[12.5px] font-semibold text-navy">
                  {isMember ? `What ${roleLabel(shownRole)} can use` : `What they'll get as ${roleLabel(shownRole)}`}
                </p>
                <DataTable
                  rows={access}
                  pageSize={20}
                  columns={[
                    { key: 'module', label: 'Module', sortable: false, nowrap: true },
                    { key: 'access', label: 'Access', sortable: false, toneList: ACCESS },
                    { key: 'pages', label: 'Pages', sortable: false, render: (r) => r.pages || 'None' },
                  ]}
                />
                <p className="m-0 mt-1.5 text-[11.5px] text-mist-500">
                  Access comes only from the role. To give someone more or less, pick a different role, or{' '}
                  <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => { onClose(); onEditRole(shownRole) }}>
                    change what {roleLabel(shownRole)} can use
                  </button>.
                </p>
              </div>
            </div>
          )}

          {tab === 'activity' && <Timeline items={activity} empty="No access changes for this person yet." />}
        </>
      )}
    </SidePanel>
  )
}

/* ── Invite: several people at once ───────────────────────────────── */
const blankRow = () => ({ key: Math.random().toString(36).slice(2), email: '', fullName: '', role: 'MEMBER', staffMemberId: '', error: '' })

function InviteModal({ open, seatsLeft, trial, records, onClose, onSent, onPartial }) {
  const [rows, setRows] = useState([blankRow()])
  const [mode, setMode] = useState('rows')
  const [paste, setPaste] = useState('')
  const [pasteRole, setPasteRole] = useState('MEMBER')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [wasOpen, setWasOpen] = useState(false)

  if (open && !wasOpen) {
    setWasOpen(true)
    setRows([blankRow()])
    setMode('rows')
    setPaste('')
    setError('')
  }
  if (!open && wasOpen) setWasOpen(false)

  const filled = rows.filter((r) => r.email.trim())
  const left = seatsLeft == null ? null : seatsLeft - filled.length
  const usedRecords = new Set(rows.map((r) => r.staffMemberId).filter(Boolean))
  const set = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch, error: '' } : r)))

  function addPasted() {
    const found = [...new Set((paste.match(EMAIL_RE) || []).map((e) => e.toLowerCase()))]
    if (!found.length) {
      setError('No email addresses found. Separate them with commas, spaces or new lines.')
      return
    }
    const have = new Set(rows.map((r) => r.email.trim().toLowerCase()))
    const added = found.filter((e) => !have.has(e)).map((email) => ({ ...blankRow(), email, role: pasteRole }))
    setRows((rs) => [...rs.filter((r) => r.email.trim()), ...added])
    setPaste('')
    setError('')
    setMode('rows')
  }

  async function send() {
    if (!filled.length) {
      setError('Add at least one email address.')
      return
    }
    setBusy(true)
    setError('')
    let sent = 0
    const failed = []
    for (const r of filled) {
      try {
        await team.invite({ email: r.email.trim(), fullName: r.fullName.trim() || null, role: r.role, staffMemberId: r.staffMemberId || null })
        sent++
      } catch (e) {
        failed.push({ ...r, error: e.message })
      }
    }
    setBusy(false)
    if (!failed.length) {
      await onSent(sent)
      return
    }
    // Keep only the rows that did not go out, each with its reason
    setRows(failed)
    setError(sent ? `${sent} sent. ${failed.length} could not be sent — see below.` : '')
    if (sent) await onPartial()
  }

  const after = Math.max(0, seatsLeft - (filled.length || 1))
  const hint = seatsLeft == null ? null
    : seatsLeft === 0
      ? (
        <span className="font-semibold text-danger-600">
          No seats left — add a seat in <Link to="/app/billing" className="underline">Billing</Link>
        </span>
      )
    : left < 0
      ? (
        <span className="font-semibold text-danger-600">
          {trial
            ? <>The free trial lets you invite {seatsLeft} more {seatsLeft === 1 ? 'person' : 'people'}. Remove {-left} from the list, or <Link to="/app/billing" className="underline">choose a plan</Link> to invite more.</>
            : <>Not enough seats: you have {seatsLeft} free. Remove {-left} {-left === 1 ? 'person' : 'people'} or <Link to="/app/billing" className="underline">add seats</Link>.</>}
        </span>
      )
      : trial
        ? `Free trial: you can invite ${after} more ${after === 1 ? 'person' : 'people'} after this.`
        : `Uses ${filled.length || 1} seat${(filled.length || 1) === 1 ? '' : 's'}. ${after} seat${after === 1 ? '' : 's'} left after this.`

  return (
    <Modal
      open={open}
      size="xl"
      title="Invite people"
      subtitle="Each person gets an email link to set their name and password. Links work for 7 days."
      onClose={onClose}
      footer={(
        <>
          {error && <p className="m-0 mr-auto text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={send} disabled={busy || mode !== 'rows' || !filled.length || seatsLeft === 0 || (left != null && left < 0)}>
            {busy ? 'Sending…' : filled.length > 1 ? `Send ${filled.length} invites` : 'Send invite'}
          </Button>
        </>
      )}
    >
      <div className="mb-4">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'rows', label: 'One by one' }, { value: 'paste', label: 'Paste many emails' }]} />
      </div>

      {mode === 'paste' ? (
        <div className="space-y-3">
          <label className="block text-[12.5px] font-semibold text-navy">
            Email addresses
            <textarea
              className={INPUT}
              rows={6}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'jose@practice.com, priya@practice.com\nmark@practice.com'}
            />
            <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Paste from a spreadsheet or email. We pick out the addresses.</span>
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block w-60 text-[12.5px] font-semibold text-navy">
              Role for everyone
              <Select className={INPUT} value={pasteRole} onChange={(e) => setPasteRole(e.target.value)}>
                {roleOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </label>
            <Button onClick={addPasted}>Add to list</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden grid-cols-[1.4fr_1fr_0.9fr_1.3fr_32px] gap-2 pb-1 text-[12px] font-semibold text-mist-600 sm:grid">
            <span>Email</span><span>Full name</span><span>Role</span><span>Link to staff or provider record</span><span />
          </div>
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.key}>
                <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_0.9fr_1.3fr_32px] sm:items-center">
                  <input
                    className={`${ROW_INPUT} ${r.error ? 'border-danger-300' : ''}`}
                    type="email"
                    aria-label="Email"
                    placeholder="name@practice.com"
                    value={r.email}
                    onChange={(e) => set(r.key, { email: e.target.value })}
                  />
                  <input className={`${ROW_INPUT}`} aria-label="Full name" placeholder="Full name (optional)" value={r.fullName} onChange={(e) => set(r.key, { fullName: e.target.value })} />
                  <Select className={`${ROW_INPUT}`} aria-label="Role" value={r.role} onChange={(e) => set(r.key, { role: e.target.value })}>
                    {roleOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                  <Select className={`${ROW_INPUT}`} aria-label="Linked record" value={r.staffMemberId} onChange={(e) => set(r.key, { staffMemberId: e.target.value })}>
                    <option value="">No record</option>
                    {records.filter((x) => x.id === r.staffMemberId || !usedRecords.has(x.id)).map((x) => <option key={x.id} value={x.id}>{recordLabel(x)}</option>)}
                  </Select>
                  <button
                    type="button"
                    aria-label="Remove this person"
                    disabled={rows.length === 1}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    className="flex h-8 w-8 items-center justify-center rounded-[5px] text-lg text-mist-500 hover:bg-mist-50 hover:text-ink-950 disabled:opacity-30"
                  >
                    ×
                  </button>
                </div>
                {r.error && <p className="m-0 mt-1 text-[12px] font-semibold text-danger-600">{r.error}</p>}
              </div>
            ))}
          </div>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setRows((rs) => [...rs, blankRow()])}>+ Add another person</Button>
        </>
      )}

      {hint && <p className="m-0 mt-4 rounded-lg border border-mist-200 bg-mist-25 px-3 py-2 text-[12.5px] text-mist-700">{hint}</p>}
    </Modal>
  )
}

/* ── Bulk role change ─────────────────────────────────────────────── */
function BulkRoleModal({ open, count, onClose, onConfirm }) {
  const [role, setRole] = useState('MEMBER')
  return (
    <Modal
      open={open}
      size="sm"
      title={`Change role for ${count} ${count === 1 ? 'person' : 'people'}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onConfirm(role)}>Change role</Button>
        </>
      )}
    >
      <label className="block text-[12.5px] font-semibold text-navy">
        New role
        <Select className={INPUT} value={role} onChange={(e) => setRole(e.target.value)}>
          {roleOptions().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
        <span className="mt-1 block text-[11.5px] font-normal text-mist-500">Takes effect on their next click. The owner and you are never changed.</span>
      </label>
    </Modal>
  )
}

/* ── Access history ───────────────────────────────────────────────── */
const RANGES = [{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }]

function AccessHistory({ history }) {
  const { data, loading, error } = history
  const [query, setQuery] = useState('')
  const [person, setPerson] = useState('ALL')
  const [change, setChange] = useState('ALL')
  const [range, setRange] = useState('ALL')
  const rows = useMemo(() => data || [], [data])

  const peopleOptions = useMemo(() => {
    const c = {}
    rows.forEach((a) => { if (a.subjectEmail) c[a.subjectEmail] = (c[a.subjectEmail] || 0) + 1 })
    return Object.keys(c).sort().map((e) => ({ value: e, label: e, count: c[e] }))
  }, [rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const since = range === 'ALL' ? 0 : Date.now() - Number(range) * 86400000
    return rows
      .filter((a) => person === 'ALL' || a.subjectEmail === person)
      .filter((a) => change === 'ALL' || CHANGE_GROUPS[change].includes(a.action))
      .filter((a) => !since || new Date(a.createdAt).getTime() >= since)
      .filter((a) => !q || `${a.actorName || ''} ${a.subjectEmail || ''} ${a.detail || ''} ${ACTION_LABEL[a.action] || ''}`.toLowerCase().includes(q))
  }, [rows, person, change, range, query])

  return (
    <>
      <Alert>{error}</Alert>
      <Toolbar
        right={(
          <Button
            size="sm"
            variant="secondary"
            disabled={!filtered.length}
            onClick={() => downloadCsv('access-history.csv', ['When', 'By', 'Person', 'Change', 'Details'],
              filtered.map((a) => [fmtDateTime(a.createdAt), a.actorName || '', a.subjectEmail || '', ACTION_LABEL[a.action] || a.action, a.detail || '']))}
          >
            Download CSV
          </Button>
        )}
      >
        <SearchInput value={query} onChange={setQuery} placeholder="Search person or detail" />
        <FilterSelect label="Person" value={person} onChange={setPerson} allLabel="Everyone" options={peopleOptions} />
        <FilterSelect
          label="Change"
          value={change}
          onChange={setChange}
          options={[{ value: 'invites', label: 'Invites' }, { value: 'roles', label: 'Role changes' }, { value: 'records', label: 'Record links' }, { value: 'removed', label: 'Access removed' }, { value: 'self', label: 'Own profile changes' }, { value: 'security', label: 'Sign-in rules' }]}
        />
        <FilterSelect label="When" value={range} onChange={setRange} allLabel="All time" options={RANGES} />
      </Toolbar>
      <DataTable
        loading={loading && !data}
        rows={filtered}
        empty={rows.length ? 'No changes match these filters.' : 'No access changes yet.'}
        columns={[
          { key: 'createdAt', label: 'When', nowrap: true, render: (a) => fmtDateTime(a.createdAt) },
          { key: 'actorName', label: 'By' },
          { key: 'subjectEmail', label: 'Person' },
          { key: 'action', label: 'Change', nowrap: true, toneList: ACTION_TONES, render: (a) => ACTION_LABEL[a.action] || a.action, sortValue: (a) => ACTION_LABEL[a.action] || a.action },
          { key: 'detail', label: 'Details' },
        ]}
      />
    </>
  )
}

/** Practice-wide sign-in rules: require two-step sign-in for everyone. */
function SignInSecurity({ members, onChanged, showToast }) {
  const { data, error, reload } = useAsync(() => team.security(), [])
  const [confirm, setConfirm] = useState(null)
  const [err, setErr] = useState('')
  if (!data && !error) return null
  const without = (members || []).filter((m) => !m.twoStepOn)
  async function save(on) {
    setErr('')
    try {
      await team.saveSecurity({ requireTwoStep: on })
      showToast(on ? 'Two-step sign-in is now required' : 'Two-step sign-in is now optional')
      reload()
      onChanged()
    } catch (e) {
      setErr(e.message)
    }
  }
  return (
    <div className="space-y-4">
      <Alert>{error || err}</Alert>
      {data && (
        <Card
          title={<span className="flex flex-wrap items-center gap-2">Require two-step sign-in {data.requireTwoStep ? <Pill tone="green" dot>Required</Pill> : <Pill tone="gray" dot>Optional</Pill>}</span>}
          subtitle="Everyone in the practice must enter a code from an authenticator app after their password. Recommended for practices that handle patient information."
          actions={data.requireTwoStep
            ? <Button size="sm" variant="secondary" onClick={() => setConfirm('off')}>Make optional</Button>
            : <Button size="sm" onClick={() => setConfirm('on')} disabled={!data.youHaveTwoStep}>Require for everyone</Button>}
        >
          <DetailGrid items={[
            ['People using it', `${data.membersWithTwoStep} of ${data.members}`],
            data.requireTwoStep && ['Required since', `${fmtDate(data.requiredSince)}${data.requiredBy ? ` · by ${data.requiredBy}` : ''}`],
          ]}
          />
          {!data.youHaveTwoStep && !data.requireTwoStep && (
            <p className="m-0 mt-3 text-[12.5px] text-sun-700">Turn on two-step sign-in for yourself first, in My profile → Sign-in and security. This keeps you from being locked out.</p>
          )}
          <p className="m-0 mt-3 text-[12.5px] text-mist-600">
            When it's required, people who haven't set it up see a setup screen the next time they open Utessa and can't use anything else until it's done. If someone loses their phone and backup codes, turn off their two-step sign-in from the People tab; they set it up again on their next sign-in.
          </p>
        </Card>
      )}
      {without.length > 0 && (
        <Card title="Not using two-step sign-in yet" subtitle={`${without.length} ${without.length === 1 ? 'person' : 'people'}`} bodyClassName="p-0">
          <DataTable
            rows={without.map((m) => ({ ...m, id: m.userId }))}
            pageSize={20}
            columns={[
              { key: 'fullName', label: 'Person', render: (m) => <b className="font-semibold">{m.fullName}</b> },
              { key: 'email', label: 'Email' },
              { key: 'lastActiveAt', label: 'Last active', nowrap: true, render: (m) => (m.lastActiveAt ? fmtRelative(m.lastActiveAt) : 'Not yet') },
            ]}
          />
        </Card>
      )}
      <ConfirmModal
        open={Boolean(confirm)}
        danger={false}
        title={confirm === 'on' ? 'Require two-step sign-in for everyone?' : 'Make two-step sign-in optional?'}
        message={confirm === 'on'
          ? `${without.length} ${without.length === 1 ? 'person has' : 'people have'} not set it up yet. They will see a setup screen the next time they open Utessa.`
          : 'People can turn two-step sign-in off for themselves. Accounts are then protected by passwords only.'}
        confirmLabel={confirm === 'on' ? 'Require it' : 'Make optional'}
        onClose={() => setConfirm(null)}
        onConfirm={async () => { const on = confirm === 'on'; setConfirm(null); await save(on) }}
      />
    </div>
  )
}
