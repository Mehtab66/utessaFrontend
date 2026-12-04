import { useEffect, useState } from 'react'
import { Button, ConfirmModal, Field, Modal, Pill, SidePanel } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { team } from './teamApi'

/** Icons a role can use (the server checks the same list). */
export const ROLE_ICONS = ['shield', 'settings', 'building', 'phone', 'heartUser', 'stethoscope', 'creditCard', 'megaphone',
  'users', 'user', 'calendar', 'clock', 'checkSquare', 'chart', 'pulse', 'lock', 'star', 'bookmark']

const iconBtn = 'flex h-7 w-7 items-center justify-center rounded-[5px] text-mist-500 hover:bg-mist-50 hover:text-ink-950 disabled:opacity-30 disabled:hover:bg-transparent'

let tempSeq = 0

/**
 * Customize roles: add roles, rename, reorder, change the icon and description, hide or delete.
 * Built-in and added roles sit in one list. Built-in roles can be hidden, not deleted; the owner
 * role is fixed. Same panel pattern as Customize folders on provider profiles.
 */
export default function RoleLayoutEditor({ open, roles, onClose, onSaved }) {
  const [rows, setRows] = useState([])
  const [deleted, setDeleted] = useState([])
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [moveTo, setMoveTo] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // Copy the list only when the panel opens, so unsaved changes survive a reload behind it.
  useEffect(() => {
    if (!open) return
    setRows(roles.map((r) => ({
      id: r.role, key: r.role, name: r.label, description: r.description || '', icon: r.icon || 'user',
      hidden: !!r.hidden, builtIn: r.builtIn !== false, locked: !!r.locked, people: (r.people || 0) + (r.invites || 0),
    })))
    setDeleted([])
    setEditing(null)
    setError('')
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (id, p) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const move = (index, dir) => setRows((rs) => {
    const j = index + dir
    if (j < 0 || j >= rs.length) return rs
    const next = [...rs]
    ;[next[index], next[j]] = [next[j], next[index]]
    return next
  })

  function addRole() {
    tempSeq += 1
    const id = `new-${tempSeq}`
    setRows((rs) => [...rs, { id, key: null, name: 'New role', description: '', icon: 'user', hidden: false, builtIn: false, locked: false, people: 0, copyFrom: 'MEMBER' }])
    setEditing(id)
  }

  function startRemove(r) {
    setRemoving(r)
    setMoveTo('')
  }

  function confirmRemove() {
    const r = removing
    if (r.people > 0 && !moveTo) return
    if (r.key) {
      const to = r.people > 0 ? moveTo : null
      // Anyone already moving onto this role moves on to its new target instead
      setDeleted((d) => [...d.map((x) => (x.moveTo === r.key ? { ...x, moveTo: to } : x)), { key: r.key, moveTo: to }])
      if (r.people > 0) patch(moveTo, { people: (rows.find((x) => x.id === moveTo)?.people || 0) + r.people })
    }
    setRows((rs) => rs.filter((x) => x.id !== r.id))
    if (editing === r.id) setEditing(null)
    setRemoving(null)
  }

  async function save() {
    const names = new Set()
    for (const r of rows) {
      const n = (r.name || '').trim()
      if (!n) return setError('Every role needs a name.')
      if (names.has(n.toLowerCase())) return setError(`Two roles are called “${n}”. Give each role its own name.`)
      names.add(n.toLowerCase())
    }
    setSaving(true)
    setError('')
    try {
      const res = await team.saveRoleLayout({
        roles: rows.map((r) => ({
          key: r.key, name: r.name.trim(), description: r.description.trim() || null, icon: r.icon, hidden: r.hidden,
          copyFrom: r.key ? null : r.copyFrom || null,
        })),
        deleted,
      })
      onSaved(res, 'Roles saved')
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  async function reset() {
    setSaving(true)
    try {
      const res = await team.resetRoleLayout()
      onSaved(res, 'Built-in roles reset')
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
      setConfirmReset(false)
    }
  }

  // Roles a new role can copy its pages from, and roles people can move to.
  const savedRoles = rows.filter((r) => r.key && !r.locked)
  const copyOptions = [{ value: '', label: 'No pages (start empty)' }, ...savedRoles.map((r) => ({ value: r.key, label: r.name }))]

  function renderDetails(r) {
    return (
      <div className="mb-1 mt-1 rounded-[5px] border border-mist-200 bg-mist-25 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {r.locked ? (
            <div>
              <p className="m-0 text-[12.5px] font-semibold text-navy">Role name</p>
              <p className="m-0 mt-1 text-[13px] text-mist-700">{r.name} <span className="text-mist-500">· the owner role can't be renamed</span></p>
            </div>
          ) : (
            <Field field={{ name: 'name', label: 'Role name', placeholder: 'e.g. Scheduler' }} value={r.name} onChange={(x) => patch(r.id, { name: x.slice(0, 80) })} />
          )}
          {!r.key && (
            <Field field={{ name: 'copyFrom', label: 'Start with the pages of', type: 'select', noEmpty: true, options: copyOptions, hint: 'You can change the pages after saving.' }}
              value={r.copyFrom || ''} onChange={(x) => patch(r.id, { copyFrom: x })} />
          )}
          <Field field={{ name: 'description', label: 'Description', type: 'textarea', rows: 2, placeholder: 'What this role is for' }}
            value={r.description} onChange={(x) => patch(r.id, { description: x.slice(0, 300) })} />
        </div>
        <p className="m-0 mb-1.5 mt-3 text-[12.5px] font-semibold text-navy">Icon</p>
        <div className="flex flex-wrap gap-1.5">
          {ROLE_ICONS.map((ic) => (
            <button key={ic} type="button" title={ic} aria-label={ic} aria-pressed={r.icon === ic} onClick={() => patch(r.id, { icon: ic })}
              className={`flex h-8 w-8 items-center justify-center rounded-[5px] border ${r.icon === ic ? 'border-brand-500 bg-white text-brand-700' : 'border-mist-200 bg-white text-mist-600 hover:border-mist-300'}`}>
              <Icon name={ic} className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>
    )
  }

  const moveOptions = removing
    ? rows.filter((x) => x.id !== removing.id && x.key && !x.locked && !x.hidden).map((x) => ({ value: x.id, label: x.name }))
    : []

  return (
    <>
      <SidePanel
        open={open}
        title="Customize roles"
        subtitle="Add roles, rename them, change the order or icon, or hide roles you don't use."
        onClose={onClose}
        escapeEnabled={!removing && !confirmReset}
        footer={(
          <>
            {error && <p className="mr-auto text-[13px] font-semibold text-warn" role="alert">{error}</p>}
            <Button variant="secondary" className="mr-auto" onClick={() => setConfirmReset(true)}>Reset to default</Button>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save roles'}</Button>
          </>
        )}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={addRole}><Icon name="plus" className="h-3.5 w-3.5" /> Add role</Button>
        </div>
        <p className="m-0 mb-2 text-[12.5px] text-mist-600">
          Click a role to rename it or change its icon and description. Built-in roles can be hidden but not deleted.
          A hidden role can't be given to anyone, so move its people first.
        </p>
        {rows.map((r, i) => {
          const canHide = !r.locked && (r.hidden || r.people === 0)
          return (
            <div key={r.id}>
              <div className={`mt-1 flex items-center gap-1.5 rounded-[5px] border px-2 py-1 ${editing === r.id ? 'border-brand-300 bg-brand-50' : 'border-mist-200 bg-white'}`}>
                <span className="flex w-7 justify-center"><Icon name={r.icon} className="h-4 w-4 text-mist-600" /></span>
                <button type="button" onClick={() => setEditing(editing === r.id ? null : r.id)}
                  className={`min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-ink-950 ${r.hidden ? 'line-through opacity-60' : ''}`}>
                  {r.name || 'Untitled role'}
                  <span className="ml-2 text-[11.5px] font-normal text-mist-500">{r.people} {r.people === 1 ? 'person' : 'people'}</span>
                </button>
                <Pill tone={r.builtIn ? 'gray' : 'blue'}>{r.builtIn ? 'Built-in' : r.key ? 'Added' : 'New'}</Pill>
                {r.hidden && <Pill tone="amber">Hidden</Pill>}
                <button type="button" className={iconBtn} title="Move up" aria-label={`Move ${r.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevronUp" className="h-3.5 w-3.5" /></button>
                <button type="button" className={iconBtn} title="Move down" aria-label={`Move ${r.name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}><Icon name="chevronDown" className="h-3.5 w-3.5" /></button>
                <button type="button" className={iconBtn} title="Edit" aria-label={`Edit ${r.name}`} onClick={() => setEditing(editing === r.id ? null : r.id)}><Icon name="edit" className="h-3.5 w-3.5" /></button>
                <button type="button" disabled={!canHide}
                  title={r.locked ? "The owner role can't be hidden" : !canHide ? 'Move the people on this role before hiding it' : undefined}
                  className="rounded-[5px] px-2 py-1 text-[12px] font-semibold text-mist-700 hover:bg-mist-50 disabled:opacity-30 disabled:hover:bg-transparent"
                  onClick={() => patch(r.id, { hidden: !r.hidden })}>{r.hidden ? 'Show' : 'Hide'}</button>
                {r.builtIn
                  ? <span className="w-7" title="Built-in roles can be hidden, not deleted" />
                  : <button type="button" className={`${iconBtn} hover:text-danger-600`} title="Delete" aria-label={`Delete ${r.name}`} onClick={() => startRemove(r)}><Icon name="trash" className="h-3.5 w-3.5" /></button>}
              </div>
              {editing === r.id && renderDetails(r)}
            </div>
          )
        })}
      </SidePanel>

      <Modal
        open={Boolean(removing)}
        title={`Delete ${removing?.name || 'role'}?`}
        size="sm"
        onClose={() => setRemoving(null)}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="danger" disabled={removing?.people > 0 && !moveTo} onClick={confirmRemove}>Delete role</Button>
          </>
        )}
      >
        {removing?.people > 0 ? (
          <div className="grid gap-3">
            <p className="m-0 text-[13px] text-mist-700">
              {removing.people} {removing.people === 1 ? 'person or invite is' : 'people or invites are'} on this role. Choose the role they move to.
            </p>
            <Field field={{ name: 'moveTo', label: 'Move them to', type: 'select', options: moveOptions }} value={moveTo} onChange={setMoveTo} />
          </div>
        ) : (
          <p className="m-0 text-[13px] text-mist-700">Nobody has this role. It's removed when you save.</p>
        )}
      </Modal>

      <ConfirmModal
        open={confirmReset}
        title="Reset built-in roles?"
        message="Built-in roles get their standard names, icons, descriptions and order back, and hidden ones show again. Roles you added stay, and nobody's access changes."
        confirmLabel="Reset"
        danger={false}
        onClose={() => setConfirmReset(false)}
        onConfirm={reset}
      />
    </>
  )
}
