import { useMemo, useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { enabledModuleIds, setPracticeRolePermissions } from '../../shared/security/roles'
import { Alert, Avatar, Button, Card, ConfirmModal, DataTable, Loading, Segmented, useAsync } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import RoleLayoutEditor from './RoleLayoutEditor'
import { team } from './teamApi'

const ON = [{ value: 'On', label: 'On', tone: 'green' }]

/**
 * Roles and permissions (owner and admin). Strict role-based access: the owner chooses which pages
 * each role may use; everyone with that role gets the same access. The server enforces every tick.
 */
export default function RolesPermissions({ showToast, initialRole, members = [], onRolesChanged }) {
  const { user, refresh } = useAuth()
  const { data, loading, error, setData } = useAsync(async () => {
    const d = await team.roles()
    setPracticeRolePermissions(d.roles)
    return d
  }, [])
  const [view, setView] = useState('edit')
  const [current, setCurrent] = useState(initialRole || 'FRONT')
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [customizing, setCustomizing] = useState(false)

  const enabled = useMemo(() => new Set(enabledModuleIds(user?.enabledServices)), [user?.enabledServices])

  if (loading && !data) return <Loading />
  if (!data) return <Alert>{error}</Alert>

  const row = data.roles.find((r) => r.role === current) || data.roles[0]
  const saved = new Set(row.permissions)
  const draft = drafts[row.role] || saved
  const dirty = (role) => {
    const d = drafts[role]
    if (!d) return false
    const s = new Set(data.roles.find((r) => r.role === role).permissions)
    return d.size !== s.size || [...d].some((k) => !s.has(k))
  }

  function toggle(key, on) {
    const next = new Set(draft)
    if (on) next.add(key)
    else next.delete(key)
    setDrafts((d) => ({ ...d, [row.role]: next }))
  }

  async function apply(promise, message) {
    setSaving(true)
    setSaveError('')
    try {
      const next = await promise
      setPracticeRolePermissions(next.roles)
      setData(next)
      setDrafts((d) => {
        const copy = { ...d }
        delete copy[row.role]
        return copy
      })
      await refresh() // the signed-in person's own menu follows at once
      showToast(message)
    } catch (e) {
      setSaveError(e.message)
    } finally {
      setSaving(false)
    }
  }

  function setGroup(keys, on) {
    const next = new Set(draft)
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)))
    setDrafts((d) => ({ ...d, [row.role]: next }))
  }

  function layoutSaved(next, message) {
    setPracticeRolePermissions(next.roles)
    setData(next)
    if (!next.roles.some((r) => r.role === current)) setCurrent(next.roles[0]?.role)
    onRolesChanged?.()
    refresh()
    showToast(message)
  }

  const peopleText = (r) => `${r.people} ${r.people === 1 ? 'person' : 'people'}`
  const allPages = data.groups.flatMap((g) => g.permissions.map((p) => p.key))
  const pagesOn = row.locked ? allPages.length : allPages.filter((k) => draft.has(k)).length

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-[13px] text-mist-600">Choose what each role can use. Everyone with that role gets the same access, on their next click.</p>
        <Segmented value={view} onChange={setView} options={[{ value: 'edit', label: 'Edit a role' }, { value: 'compare', label: 'Compare roles' }]} />
      </div>

      {view === 'edit' && (
        <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
          <nav aria-label="Roles" className="self-start overflow-hidden rounded-[5px] border border-mist-200 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-mist-200 py-2 pl-3 pr-1.5">
              <p className="m-0 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-mist-500">Roles</p>
              <button type="button" onClick={() => setCustomizing(true)} title="Customize roles" className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-brand-700 hover:bg-brand-50">
                <Icon name="sliders" className="h-3.5 w-3.5" /> Customize
              </button>
            </div>
            {data.roles.filter((r) => !r.hidden || r.role === row.role).map((r) => {
              const active = r.role === row.role
              return (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => { setCurrent(r.role); setSaveError('') }}
                  className={`flex w-full items-center gap-2.5 border-l-[3px] px-3 py-2.5 text-left text-[13px] transition ${active ? 'border-brand-600 bg-mist-50 font-semibold text-ink-950' : 'border-transparent text-ink-950 hover:bg-mist-25'}`}
                >
                  <Icon name={r.icon || 'user'} className={`h-4 w-4 shrink-0 ${active ? 'text-brand-700' : 'text-mist-500'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.label}</span>
                    <span className="block text-[11.5px] font-normal text-mist-600">
                      {peopleText(r)}{r.locked ? ' · locked' : ''}{r.customized ? ' · changed' : ''}{r.hidden ? ' · hidden' : ''}{dirty(r.role) ? ' · not saved' : ''}
                    </span>
                  </span>
                </button>
              )
            })}
            {data.roles.some((r) => r.hidden) && (
              <p className="m-0 border-t border-mist-200 px-3 py-2 text-[11.5px] text-mist-500">
                {data.roles.filter((r) => r.hidden).length} hidden. Show them in Customize.
              </p>
            )}
          </nav>

          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="m-0 text-[16px] font-semibold text-ink-950">{row.label}</h2>
                {row.description && <p className="m-0 text-[12.5px] text-mist-700">{row.description}</p>}
                <p className="m-0 text-[12.5px] text-mist-600">
                  {peopleText(row)} {row.people === 1 ? 'has' : 'have'} this role · can use {pagesOn} of {allPages.length} pages
                  {row.locked ? ' · the owner always has full access' : !row.builtIn ? ' · added by your practice' : row.customized ? ' · changed from default' : ' · default access'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <PeopleStack people={members.filter((m) => m.role === row.role)} />
                {!row.locked && row.customized && (
                  <Button size="sm" variant="ghost" onClick={() => setConfirmReset(true)}>Reset to default</Button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {data.groups.map((g) => {
                const off = g.module && !enabled.has(g.module)
                const keys = g.permissions.map((p) => p.key)
                const allOn = keys.every((k) => draft.has(k))
                return (
                  <Card
                    key={g.label}
                    title={g.label}
                    subtitle={off ? 'This module is off for your practice, so nobody sees these pages yet.' : null}
                    actions={row.locked ? null : <Button size="sm" variant="ghost" onClick={() => setGroup(keys, !allOn)}>{allOn ? 'Turn all off' : 'Turn all on'}</Button>}
                    bodyClassName="p-0"
                  >
                    <DataTable
                      rows={g.permissions.map((p) => ({ ...p, id: p.key }))}
                      pageSize={20}
                      columns={[
                        // Fixed content widths keep the columns lined up from card to card
                        { key: 'label', label: 'Page', sortable: false, render: (p) => <span className="block w-[300px] xl:w-[380px]">{p.label}</span> },
                        {
                          key: 'access',
                          label: 'Access',
                          sortable: false,
                          render: (p) => (
                            <span className="block w-14"><input
                              type="checkbox"
                              className="h-[18px] w-[18px] cursor-pointer align-middle accent-brand-600 disabled:cursor-not-allowed"
                              aria-label={`${row.label}: ${p.label}`}
                              checked={row.locked || draft.has(p.key)}
                              disabled={row.locked}
                              onChange={(e) => toggle(p.key, e.target.checked)}
                            /></span>
                          ),
                        },
                        { key: 'note', label: 'Note', sortable: false, render: (p) => <span className="block w-[240px] text-[12.5px] text-mist-600">{p.note || ''}</span> },
                      ]}
                    />
                  </Card>
                )
              })}
            </div>

            <p className="m-0 mt-3 text-[12.5px] text-mist-600">
              Home, inbox, calendar, notes and My profile are always on. Team management, billing and practice settings always stay with Owner and Admin.
            </p>
            {saveError && <Alert>{saveError}</Alert>}
            {!row.locked && (
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="secondary" disabled={!dirty(row.role)} onClick={() => setDrafts((d) => { const c = { ...d }; delete c[row.role]; return c })}>Cancel</Button>
                <Button disabled={saving || !dirty(row.role)} onClick={() => apply(team.saveRole(row.role, [...draft]), `${row.label} access saved`)}>
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {view === 'compare' && <CompareRoles data={data} />}

      <RoleLayoutEditor open={customizing} roles={data.roles} onClose={() => setCustomizing(false)} onSaved={layoutSaved} />

      <ConfirmModal
        open={confirmReset}
        title={`Reset ${row.label} to default?`}
        message="This role goes back to the access Utessa ships with. Everyone with this role gets it on their next click."
        confirmLabel="Reset to default"
        danger={false}
        onClose={() => setConfirmReset(false)}
        onConfirm={async () => {
          await apply(team.resetRole(row.role), `${row.label} reset to default`)
          setConfirmReset(false)
        }}
      />
    </div>
  )
}

/** Read-only grid: every page against every role. */
function CompareRoles({ data }) {
  const roles = data.roles.filter((r) => !r.hidden)
  return (
    <div className="space-y-3">
      {data.groups.map((g) => (
        <Card key={g.label} title={g.label} bodyClassName="p-0">
          <DataTable
            rows={g.permissions.map((p) => ({
              id: p.key,
              label: p.label,
              ...Object.fromEntries(roles.map((r) => [r.role, r.locked || r.permissions.includes(p.key) ? 'On' : ''])),
            }))}
            pageSize={20}
            columns={[
              { key: 'label', label: 'Page', sortable: false, render: (p) => <span className="block w-[240px]">{p.label}</span> },
              ...roles.map((r) => ({ key: r.role, label: r.label, sortable: false, nowrap: true, toneList: ON, render: (x) => <span className="block w-[72px]">{x[r.role] || ''}</span> })),
            ]}
          />
        </Card>
      ))}
    </div>
  )
}

/** Up to four small avatars of the people with a role, then "+N". */
function PeopleStack({ people }) {
  if (!people.length) return null
  const shown = people.slice(0, 4)
  return (
    <span className="flex items-center pl-1.5" title={people.map((p) => p.fullName).join(', ')}>
      {shown.map((p) => (
        <span key={p.userId} className="-ml-1.5 rounded-full ring-2 ring-white">
          <Avatar name={p.fullName} size="sm" />
        </span>
      ))}
      {people.length > shown.length && <span className="ml-1.5 text-[11.5px] font-semibold text-mist-600">+{people.length - shown.length}</span>}
    </span>
  )
}
