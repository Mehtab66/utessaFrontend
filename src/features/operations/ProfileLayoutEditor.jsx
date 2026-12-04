import { useEffect, useState } from 'react'
import { Button, ConfirmModal, Field, Pill, SidePanel } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { ops } from './opsApi'
import { TrackerEditor } from './TrackersPage'
import { FOLDER_COLORS, FOLDER_ICONS, MAX_DEPTH, findNode, folderIconStyle, newId, sectionDefaultLabel, sectionKind } from './profileLayout'

/* ── Tree helpers (work on a cloned copy) ───────────────────────────── */
function locate(nodes, id) {
  const hit = findNode(nodes, id)
  const list = hit.parent ? hit.parent.children : nodes
  return { ...hit, list, index: list.findIndex((n) => n.id === id) }
}
const folderHeight = (n) => (n.type !== 'folder' ? 0 : 1 + Math.max(0, ...(n.children || []).map(folderHeight)))

const iconBtn ='flex h-7 w-7 items-center justify-center rounded-[5px] text-mist-500 hover:bg-mist-50 hover:text-ink-950 disabled:opacity-30 disabled:hover:bg-transparent'

/**
 * Lets the practice design the profile folder tree: add folders (also inside folders), add Documents or
 * Records sections, rename, reorder, move, hide, colour and icon per folder, help text per section.
 * The layout is shared by every provider (or every staff member) in the practice.
 */
export default function ProfileLayoutEditor({ open, scope, isProvider, layout, trackers, onClose, onSaved, onTrackersChanged }) {
  const [nodes, setNodes] = useState([])
  const [editing, setEditing] = useState(null)
  const [collapsed, setCollapsed] = useState({})
  const [trackerFor, setTrackerFor] = useState(undefined)
  const [confirm, setConfirm] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // Copy the layout only when the editor opens, so a tracker reload while editing keeps unsaved changes.
  useEffect(() => {
    if (!open) return
    setNodes(structuredClone(layout?.nodes || []))
    setEditing(null)
    setCollapsed({})
    setError('')
    setTrackerFor(undefined)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const ctx = { isProvider, trackers }
  const change = (fn) => setNodes((prev) => { const next = structuredClone(prev); fn(next); return next })
  const patch = (id, p) => change((ns) => Object.assign(findNode(ns, id).node, p))
  const move = (id, dir) => change((ns) => {
    const { list, index } = locate(ns, id)
    const j = index + dir
    if (j >= 0 && j < list.length) [list[index], list[j]] = [list[j], list[index]]
  })
  const moveTo = (id, folderId) => change((ns) => {
    const { list, index } = locate(ns, id)
    const [n] = list.splice(index, 1)
    ;(folderId ? findNode(ns, folderId).node.children : ns).push(n)
  })
  // Deleting a folder keeps what was inside it: its contents move up one level.
  const remove = (id) => change((ns) => {
    const { list, index, node } = locate(ns, id)
    list.splice(index, 1, ...(node.type === 'folder' ? node.children : []))
  })
  const addInto = (folderId, node) => {
    change((ns) => (folderId ? findNode(ns, folderId).node.children : ns).push(node))
    if (folderId) setCollapsed((c) => ({ ...c, [folderId]: false }))
    setEditing(node.id)
  }
  const addFolder = (parentId) => addInto(parentId, { id: newId('f'), type: 'folder', name: 'New folder', open: true, hidden: false, children: [] })
  const addDocs = (folderId) => {
    const key = Math.random().toString(36).slice(2, 10)
    addInto(folderId, { id: `s-d-${key}`, type: 'section', ref: `d:${key}`, label: 'New documents section', hidden: false })
  }

  /** Folders a node may move into, keeping folders at most MAX_DEPTH levels deep. */
  function moveOptions(n) {
    const opts = [{ value: '', label: 'Top level (no folder)' }]
    const h = folderHeight(n)
    const visit = (list, depth, prefix) => list.forEach((f) => {
      if (f.type !== 'folder' || f.id === n.id) return
      if (depth + h <= MAX_DEPTH) opts.push({ value: f.id, label: `${prefix}${f.name}` })
      visit(f.children, depth + 1, `${prefix}${f.name} › `)
    })
    visit(nodes, 1, '')
    return opts
  }

  async function save() {
    let blank = false
    const check = (list) => list.forEach((n) => { if (n.type === 'folder') { if (!n.name?.trim()) blank = true; check(n.children) } })
    check(nodes)
    if (blank) return setError('Every folder needs a name.')
    setSaving(true)
    setError('')
    try {
      const res = await ops.saveProfileLayout(scope, { version: 1, nodes })
      onSaved(res)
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
      const res = await ops.resetProfileLayout(scope)
      onSaved(res)
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
      setConfirm(null)
    }
  }

  // Plain render functions (not components), so text boxes keep focus while typing.
  function renderDetails(n, depth) {
    const isFolder = n.type === 'folder'
    const parentId = findNode(nodes, n.id)?.parent?.id || ''
    return (
      <div className="mb-1 mt-1 rounded-[5px] border border-mist-200 bg-mist-25 p-3" style={{ marginLeft: (depth - 1) * 20 }}>
        <div className="grid gap-3 sm:grid-cols-2">
          {isFolder ? (
            <Field field={{ name: 'name', label: 'Folder name' }} value={n.name} onChange={(x) => patch(n.id, { name: x })} />
          ) : (
            <Field field={{ name: 'label', label: 'Section name', placeholder: sectionDefaultLabel(n.ref, ctx), hint: n.ref.startsWith('t:') || n.ref.startsWith('d:') ? null : 'Leave empty to use the standard name.' }} value={n.label || ''} onChange={(x) => patch(n.id, { label: x })} />
          )}
          <Field field={{ name: 'parent', label: 'Folder', type: 'select', noEmpty: true, options: moveOptions(n) }} value={parentId} onChange={(x) => moveTo(n.id, x)} />
          {!isFolder && (
            <Field field={{ name: 'description', label: 'Help text shown at the top of this section', type: 'textarea', rows: 2, placeholder: 'e.g. Upload the signed contract here.' }} value={n.description || ''} onChange={(x) => patch(n.id, { description: x })} />
          )}
        </div>
        {isFolder && (
          <>
            <p className="m-0 mb-1.5 mt-3 text-[12.5px] font-semibold text-navy">Colour</p>
            <div className="flex flex-wrap gap-2">
              {FOLDER_COLORS.map(([hex, label]) => (
                <button key={hex} type="button" title={label} aria-label={label} aria-pressed={(n.color || FOLDER_COLORS[0][0]) === hex} onClick={() => patch(n.id, { color: hex })}
                  className={`h-7 w-7 rounded-full border-2 ${(n.color || FOLDER_COLORS[0][0]) === hex ? 'border-ink-950' : 'border-white'}`} style={{ background: hex }} />
              ))}
            </div>
            <p className="m-0 mb-1.5 mt-3 text-[12.5px] font-semibold text-navy">Icon</p>
            <div className="flex flex-wrap gap-1.5">
              {FOLDER_ICONS.map((ic) => (
                <button key={ic} type="button" title={ic} aria-label={ic} aria-pressed={(n.icon || 'folder') === ic} onClick={() => patch(n.id, { icon: ic })}
                  className={`flex h-8 w-8 items-center justify-center rounded-[5px] border ${(n.icon || 'folder') === ic ? 'border-brand-500 bg-white' : 'border-mist-200 bg-white hover:border-mist-300'}`}>
                  <Icon name={ic} className="h-4 w-4" style={folderIconStyle(n.color, ic)} />
                </button>
              ))}
            </div>
            <div className="mt-3">
              <Field field={{ name: 'open', label: 'Start this folder open on the profile', type: 'checkbox' }} value={n.open !== false} onChange={(x) => patch(n.id, { open: x })} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-mist-200 pt-3">
              <span className="self-center text-[12.5px] font-semibold text-mist-700">Add inside this folder:</span>
              {depth < MAX_DEPTH && <Button size="sm" variant="secondary" onClick={() => addFolder(n.id)}><Icon name="folder" className="h-3.5 w-3.5" /> Folder</Button>}
              <Button size="sm" variant="secondary" onClick={() => addDocs(n.id)}><Icon name="upload" className="h-3.5 w-3.5" /> Documents section</Button>
              <Button size="sm" variant="secondary" onClick={() => setTrackerFor(n.id)}><Icon name="list" className="h-3.5 w-3.5" /> Records section</Button>
            </div>
          </>
        )}
      </div>
    )
  }

  function renderRows(list, depth) {
    return list.map((n, i) => {
      const isFolder = n.type === 'folder'
      const label = isFolder ? (n.name || 'Untitled folder') : (n.label || sectionDefaultLabel(n.ref, ctx))
      const canDelete = isFolder || n.ref.startsWith('d:')
      return (
        <div key={n.id}>
          <div className={`mt-1 flex items-center gap-1.5 rounded-[5px] border px-2 py-1 ${editing === n.id ? 'border-brand-300 bg-brand-50' : 'border-mist-200 bg-white'}`} style={{ marginLeft: (depth - 1) * 20 }}>
            {isFolder ? (
              <button type="button" className={iconBtn} aria-label={collapsed[n.id] ? `Expand ${label}` : `Collapse ${label}`} onClick={() => setCollapsed((c) => ({ ...c, [n.id]: !c[n.id] }))}>
                <Icon name={collapsed[n.id] ? 'chevronRight' : 'chevronDown'} className="h-3.5 w-3.5" />
              </button>
            ) : <span className="w-7" />}
            {isFolder
              ? <Icon name={n.icon && n.icon !== 'folder' ? n.icon : collapsed[n.id] ? 'folder' : 'folderOpen'} className="h-4 w-4" style={folderIconStyle(n.color, n.icon)} />
              : <Icon name="note" className="h-4 w-4 text-mist-400" />}
            <button type="button" onClick={() => setEditing(editing === n.id ? null : n.id)} className={`min-w-0 flex-1 truncate text-left text-[13px] ${isFolder ? 'font-semibold text-ink-950' : 'text-mist-700'} ${n.hidden ? 'line-through opacity-60' : ''}`}>{label}</button>
            {!isFolder && <Pill tone={n.ref.startsWith('d:') ? 'blue' : n.ref.startsWith('t:') ? 'green' : 'gray'}>{sectionKind(n.ref)}</Pill>}
            {n.hidden && <Pill tone="amber">Hidden</Pill>}
            <button type="button" className={iconBtn} title="Move up" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => move(n.id, -1)}><Icon name="chevronUp" className="h-3.5 w-3.5" /></button>
            <button type="button" className={iconBtn} title="Move down" aria-label={`Move ${label} down`} disabled={i === list.length - 1} onClick={() => move(n.id, 1)}><Icon name="chevronDown" className="h-3.5 w-3.5" /></button>
            <button type="button" className={iconBtn} title="Edit" aria-label={`Edit ${label}`} onClick={() => setEditing(editing === n.id ? null : n.id)}><Icon name="edit" className="h-3.5 w-3.5" /></button>
            <button type="button" className="rounded-[5px] px-2 py-1 text-[12px] font-semibold text-mist-700 hover:bg-mist-50" onClick={() => patch(n.id, { hidden: !n.hidden })}>{n.hidden ? 'Show' : 'Hide'}</button>
            {canDelete
              ? <button type="button" className={`${iconBtn} hover:text-danger-600`} title="Delete" aria-label={`Delete ${label}`} onClick={() => setConfirm(n)}><Icon name="trash" className="h-3.5 w-3.5" /></button>
              : <span className="w-7" title="Built-in and records sections can be hidden, not deleted" />}
          </div>
          {editing === n.id && renderDetails(n, depth)}
          {isFolder && !collapsed[n.id] && (n.children.length
            ? renderRows(n.children, depth + 1)
            : <p className="m-0 mt-1 py-1 text-[12px] text-mist-500" style={{ marginLeft: depth * 20 + 8 }}>Empty folder. Open it with the pencil to add sections. Empty folders do not show on profiles.</p>)}
        </div>
      )
    })
  }

  const who = isProvider ? 'provider' : 'staff'
  return (
    <>
      <SidePanel
        open={open}
        title="Customize folders"
        subtitle={`Changes apply to every ${who} profile in your practice.`}
        onClose={onClose}
        escapeEnabled={!confirm && trackerFor === undefined}
        footer={(
          <>
            {error && <p className="mr-auto text-[13px] font-semibold text-warn" role="alert">{error}</p>}
            <Button variant="secondary" className="mr-auto" onClick={() => setConfirm('reset')}>Reset to default</Button>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save layout'}</Button>
          </>
        )}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => addFolder(null)}><Icon name="plus" className="h-3.5 w-3.5" /> Add folder</Button>
          <Button size="sm" variant="secondary" onClick={() => addDocs(null)}><Icon name="upload" className="h-3.5 w-3.5" /> Add documents section</Button>
          <Button size="sm" variant="secondary" onClick={() => setTrackerFor(null)}><Icon name="list" className="h-3.5 w-3.5" /> Add records section</Button>
        </div>
        <p className="m-0 mb-2 text-[12.5px] text-mist-600">
          <b className="font-semibold text-mist-700">Documents</b> sections hold uploaded files. <b className="font-semibold text-mist-700">Records</b> sections are tables with your own columns.
          Click any row to rename it, move it to another folder, or change its colour, icon and help text. Folders can go {MAX_DEPTH} levels deep.
        </p>
        {renderRows(nodes, 1)}
      </SidePanel>

      <TrackerEditor
        open={trackerFor !== undefined}
        scope={scope}
        tab={null}
        onClose={() => setTrackerFor(undefined)}
        onSaved={(saved) => {
          if (saved?.id) addInto(trackerFor, { id: `s-t:${saved.id}`, type: 'section', ref: `t:${saved.id}`, hidden: false })
          onTrackersChanged?.()
        }}
      />

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm === 'reset' ? 'Reset to the default layout?' : 'Delete?'}
        confirmLabel={confirm === 'reset' ? 'Reset' : 'Delete'}
        message={confirm === 'reset'
          ? `Every ${who} profile goes back to the standard folders. Records sections stay. Documents sections you added are removed from the folders, but their files stay in Documents.`
          : confirm?.type === 'folder'
            ? `Delete the folder “${confirm.name}”? Anything inside it moves up one level, nothing is lost.`
            : `Delete the section “${confirm?.label || ''}”? Files already uploaded to it stay in Documents.`}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm === 'reset') return reset()
          remove(confirm.id)
          if (editing === confirm.id) setEditing(null)
          setConfirm(null)
          return undefined
        }}
      />
    </>
  )
}
