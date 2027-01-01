import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Button, ConfirmModal, DataTable, Field, Modal, PromptModal, SearchInput, Toolbar, bulkResult, deleteAction, fmtDate, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { ops } from './opsApi'
import { folderIconStyle } from './profileLayout'
import { DocumentText, UploadModal, fileMatches, fmtSize, searchHit, useFileViewer } from './opsShared'

const PANEL_KEY = 'utessa.libraryPanel.collapsed'
const VIEW_KEY = 'utessa.libraryView'
/* The top of the folder tree, by library */
const ROOT_NAMES = { RESOURCES: 'Practice resources', TRAINING: 'Training library', VENDOR: 'All files' }
/* Square icon button, same as on the profile's collapsed folder rail */
const RAIL_BTN = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-mist-500 transition-colors hover:bg-mist-50 hover:text-ink-950'

const TRAINING_TYPES = [
  ['guide', 'Training guide'], ['sop', 'Step-by-step procedure (SOP)'], ['check', 'Checklist'], ['quiz', 'Quiz with answer key'],
  ['script', 'Phone or patient script'], ['comp', 'Competency sign-off'],
]
const RESOURCE_TYPES = [
  ['handout', 'Patient handout'], ['policy', 'Policy'], ['sop', 'Step-by-step procedure (SOP)'], ['form', 'Form template'],
  ['letter', 'Letter template'], ['faq', 'FAQ'], ['check', 'Checklist'],
]
const SUGGESTIONS = {
  TRAINING: ['How to check in a new patient and verify insurance', 'Phone etiquette and scheduling new referrals', 'HIPAA privacy basics for new hires', 'Rooming a patient and taking accurate vitals', 'Hand hygiene and cleaning exam rooms', 'Handling upset patients at the front desk'],
  RESOURCES: ['Cancellation and no-show policy', 'Financial responsibility for patients', 'Prescription refill policy', 'Getting ready for your telehealth visit', 'Your first visit with us', 'Work excuse letter'],
}

/** Writes a first draft with the built-in writer, lets the user edit it, then saves it to a folder. */
function DraftModal({ open, space, folders, folderId, onClose, onSaved }) {
  const training = space === 'TRAINING'
  const [v, setV] = useState({})
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const tops = folders.filter((f) => !f.parentId)
  useEffect(() => {
    if (!open) return
    setDraft(null)
    setError('')
    const top = folders.find((f) => f.id === folderId)
    setV({ prompt: '', type: training ? 'guide' : 'handout', audience: training ? (top && !top.parentId ? top.name : 'All staff') : '', length: 'std', quiz: training, signature: training, folderId: folderId || '' })
  }, [open, space, folderId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function generate() {
    if (!String(v.prompt || '').trim()) return setError('Describe what the document should cover.')
    setBusy(true)
    setError('')
    try {
      const d = await ops.draft({ space, prompt: v.prompt, type: v.type, audience: v.audience, length: v.length, quiz: v.quiz, signature: v.signature })
      setDraft({ ...d, name: d.title })
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!draft.name.trim()) return setError('Give the document a name.')
    setBusy(true)
    try {
      await ops.createText({ space, folderId: v.folderId || null, name: draft.name.trim(), docType: (training ? TRAINING_TYPES : RESOURCE_TYPES).find(([k]) => k === v.type)?.[1], text: draft.text })
      onSaved()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const folderOptions = folders.map((f) => ({ value: f.id, label: pathOf(folders, f.id).map((x) => x.name).join(' › ') }))

  return (
    <Modal
      open={open}
      size="xl"
      title={training ? 'Write a training document' : 'Write a practice resource'}
      subtitle="Describe what you need. A first draft is written from the built-in library; edit it, then save it to a folder. Always review drafts before use."
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-warn" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          {draft ? (
            <>
              <Button variant="secondary" onClick={() => setDraft(null)}>Back</Button>
              <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save document'}</Button>
            </>
          ) : <Button onClick={generate} disabled={busy}><Icon name="sparkles" className="h-4 w-4" /> {busy ? 'Writing…' : 'Write draft'}</Button>}
        </>
      }
    >
      {!draft ? (
        <div className="space-y-4">
          <Field field={{ name: 'prompt', label: 'What should it cover? *', type: 'textarea', rows: 3, placeholder: training ? 'e.g. How to check in a new patient and verify insurance' : 'e.g. Cancellation and no-show policy' }} value={v.prompt} onChange={(x) => setV((p) => ({ ...p, prompt: x }))} />
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS[space].map((s) => (
              <button key={s} type="button" onClick={() => setV((p) => ({ ...p, prompt: s }))} className="rounded-md border border-mist-200 bg-white px-2.5 py-1 text-[12px] font-medium text-mist-700 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-800">{s}</button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field field={{ name: 'type', label: 'Document type', type: 'select', noEmpty: true, options: (training ? TRAINING_TYPES : RESOURCE_TYPES).map(([value, label]) => ({ value, label })) }} value={v.type} onChange={(x) => setV((p) => ({ ...p, type: x }))} />
            {training && <Field field={{ name: 'audience', label: 'For (designation)', type: 'select', noEmpty: true, options: ['All staff', ...tops.map((f) => f.name).filter((n) => n !== 'All staff')] }} value={v.audience} onChange={(x) => setV((p) => ({ ...p, audience: x }))} />}
            <Field field={{ name: 'length', label: 'Length', type: 'select', noEmpty: true, options: [{ value: 'short', label: 'Short' }, { value: 'std', label: 'Standard' }, { value: 'long', label: 'Detailed' }] }} value={v.length} onChange={(x) => setV((p) => ({ ...p, length: x }))} />
            <Field field={{ name: 'folderId', label: 'Save to folder', type: 'select', emptyLabel: 'Top level', options: folderOptions }} value={v.folderId} onChange={(x) => setV((p) => ({ ...p, folderId: x }))} />
            {training && <Field field={{ name: 'quiz', label: 'Add a short quiz with answer key', type: 'checkbox' }} value={v.quiz} onChange={(x) => setV((p) => ({ ...p, quiz: x }))} />}
            {training && <Field field={{ name: 'signature', label: 'Add an acknowledgment signature line', type: 'checkbox' }} value={v.signature} onChange={(x) => setV((p) => ({ ...p, signature: x }))} />}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            {!draft.matched && <Alert tone="warn">This topic isn’t in the built-in library, so the draft is a general outline. Fill in the specifics before use.</Alert>}
            <Field field={{ name: 'name', label: 'Document name *' }} value={draft.name} onChange={(x) => setDraft((d) => ({ ...d, name: x }))} />
            <Field field={{ name: 'text', label: 'Text (lines starting with “# ” are headings)', type: 'textarea', rows: 18 }} value={draft.text} onChange={(x) => setDraft((d) => ({ ...d, text: x }))} />
          </div>
          <div className="max-h-[60vh] overflow-y-auto rounded-[5px] border border-mist-200 bg-mist-25 p-4">
            <p className="m-0 mb-2 text-[12px] font-semibold text-mist-600">Preview</p>
            <DocumentText text={draft.text} />
          </div>
        </div>
      )}
    </Modal>
  )
}

export function pathOf(folders, id) {
  const out = []
  let cur = folders.find((f) => f.id === id)
  const seen = new Set()
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    out.unshift(cur)
    cur = cur.parentId ? folders.find((f) => f.id === cur.parentId) : null
  }
  return out
}

/**
 * Folder tree + file list for one library: RESOURCES, TRAINING, or a vendor's VENDOR cabinet.
 * Readers can browse and open; editors can add folders, upload, write drafts, rename, move and delete.
 */
export default function LibraryBrowser({ space, vendorId, writer = false, extraColumns = [], onChange, focus }) {
  const [folders, setFolders] = useState([])
  const [files, setFiles] = useState([])
  const [canEdit, setCanEdit] = useState(false)
  const [current, setCurrent] = useState(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const [newFolder, setNewFolder] = useState(false)
  const [rename, setRename] = useState(null)
  const [move, setMove] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [editText, setEditText] = useState(null)
  const [toast, showToast] = useToast()
  const viewer = useFileViewer()
  // Folder panel collapsed to a narrow rail; remembered on this device (shared by vendor files, Training and Resources)
  const [railOnly, setRailOnly] = useState(() => { try { return localStorage.getItem(PANEL_KEY) === '1' } catch { return false } })
  const setPanel = (collapsed) => {
    setRailOnly(collapsed)
    try { localStorage.setItem(PANEL_KEY, collapsed ? '1' : '0') } catch { /* private window: just don't remember */ }
  }

  // Grid (folder and file tiles) or List (the table); remembered on this device
  const [viewMode, setViewModeState] = useState(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid' } catch { return 'grid' } })
  const setViewMode = (v) => { setViewModeState(v); try { localStorage.setItem(VIEW_KEY, v) } catch { /* private window: just don't remember */ } }

  async function load() {
    setLoading(true)
    try {
      const [f, d, acc] = await Promise.all([ops.folders(space, vendorId), ops.files(space, { vendorId }), ops.libraryAccess(space).catch(() => ({ canEdit: false }))])
      setFolders(f)
      setFiles(d)
      setCanEdit(Boolean(acc.canEdit))
      setError('')
      onChange?.({ folders: f, files: d })
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [space, vendorId]) // eslint-disable-line react-hooks/exhaustive-deps
  // Another part of the page asked to show one folder (focus = { folderId, n }; n changes on every request)
  useEffect(() => {
    if (!focus) return
    setCurrent(focus.folderId || null)
    setQ('')
    if (focus.folderId) setOpen((o) => ({ ...o, ...Object.fromEntries(pathOf(folders, focus.folderId).map((x) => [x.id, true])) }))
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps

  const kids = (pid) => folders.filter((f) => (f.parentId || null) === (pid || null))
  const descendants = (id) => [id, ...kids(id).flatMap((k) => descendants(k.id))]
  const countIn = (id) => { const ids = new Set(descendants(id)); return files.filter((x) => ids.has(x.folderId)).length }
  const path = current ? pathOf(folders, current) : []

  const shown = useMemo(() => {
    // Search: every detail of a file (name, type, category, notes, uploader, dates) and the folder it sits in
    if (q.trim()) return files.filter((f) => fileMatches(f, q, [f.folderId ? pathOf(folders, f.folderId).map((x) => x.name).join(' ') : '']))
    return files.filter((f) => (f.folderId || null) === (current || null))
  }, [files, folders, current, q])

  // While searching, the folder cards show the folders whose name matches (anywhere in the tree)
  const subfolders = q.trim() ? folders.filter((f) => searchHit(q, [f.name])) : kids(current)

  const tree = []
  ;(function walk(pid, depth) {
    kids(pid).forEach((f) => {
      const hasKids = kids(f.id).length > 0
      const isOpen = open[f.id] || path.some((p) => p.id === f.id)
      tree.push({ f, depth, hasKids, isOpen })
      if (isOpen) walk(f.id, depth + 1)
    })
  })(null, 0)

  const columns = [
    {
      key: 'name',
      label: 'Name',
      render: (f) => (
        <button type="button" onClick={() => viewer.open(f)} className="flex items-center gap-2 text-left font-semibold text-ink-950 hover:text-brand-700">
          <Icon name={f.written ? 'edit' : 'note'} className="h-4 w-4 shrink-0 text-mist-500" />{f.name}
        </button>
      ),
    },
    ...(q.trim() ? [{ key: 'folder', label: 'Folder', render: (f) => (f.folderId ? pathOf(folders, f.folderId).map((x) => x.name).join(' › ') : 'Top level') }] : []),
    { key: 'docType', label: 'Type', render: (f) => f.docType || (f.written ? 'Written document' : (f.contentType || '').split('/').pop()) },
    ...extraColumns,
    { key: 'sizeBytes', label: 'Size', render: (f) => fmtSize(f.sizeBytes), sortValue: (f) => f.sizeBytes || 0 },
    { key: 'updatedAt', label: 'Updated', render: (f) => fmtDate(f.updatedAt) },
  ]
  // Tick files on the left; the bar above the table shows what you can do with them
  const tickedFileActions = (sel) => {
    const f = sel.length === 1 ? sel[0] : null
    return [
      f && { label: 'Download', href: ops.fileUrl(f.id, true), download: true },
      canEdit && f?.written && { label: 'Edit text', tone: 'primary', onClick: async () => { try { const t = await ops.fileText(f.id); setEditText({ ...t }) } catch (e) { showToast(e.message, 'error') } } },
      canEdit && f && { label: 'Rename', onClick: () => setRename({ file: f }) },
      canEdit && f && { label: 'Move', onClick: () => setMove({ file: f, target: f.folderId || '' }) },
      canEdit && deleteAction(sel, {
        one: sel[0].name, many: 'files', message: 'This cannot be undone.', remove: (x) => ops.deleteFile(x.id),
        after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : undefined); load() },
      }),
    ]
  }

  const rootName = ROOT_NAMES[space] || 'All files'
  const go = (id) => { setCurrent(id); setQ('') }
  // Items directly inside a folder (its subfolders and files), shown under each folder tile
  const itemsIn = (id) => kids(id).length + files.filter((x) => x.folderId === id).length
  const emptyText = q.trim()
    ? 'No files or folders match this search.'
    : canEdit ? (writer ? 'This folder is empty. Upload a file or write a draft.' : 'This folder is empty. Upload a file.') : 'This folder is empty.'

  /* ••• menu items. Locked (built-in) folders can be opened but not renamed, moved or deleted. */
  const folderActions = (f, withOpen = false) => [
    ...(withOpen ? [{ label: 'Open', icon: 'folderOpen', onClick: () => go(f.id) }] : []),
    ...(canEdit ? [{ label: 'New folder inside', icon: 'plus', onClick: () => { go(f.id); setNewFolder(true) } }] : []),
    ...(canEdit && !f.locked ? [
      { label: 'Rename', icon: 'edit', onClick: () => setRename({ folder: f }) },
      { label: 'Move', icon: 'arrowRight', onClick: () => setMove({ folder: f, target: f.parentId || '' }) },
      { label: 'Delete', icon: 'trash', danger: true, onClick: () => setConfirm({ folder: f }) },
    ] : []),
  ]
  const fileActions = (f) => [
    { label: 'Open', icon: 'note', onClick: () => viewer.open(f) },
    { label: 'Download', icon: 'download', href: ops.fileUrl(f.id, true) },
    ...(canEdit && f.written ? [{ label: 'Edit text', icon: 'edit', onClick: async () => { try { const t = await ops.fileText(f.id); setEditText({ ...t }) } catch (e) { showToast(e.message, 'error') } } }] : []),
    ...(canEdit ? [
      { label: 'Rename', icon: 'edit', onClick: () => setRename({ file: f }) },
      { label: 'Move', icon: 'arrowRight', onClick: () => setMove({ file: f, target: f.folderId || '' }) },
      { label: 'Delete', icon: 'trash', danger: true, onClick: () => setConfirm({ file: f }) },
    ] : []),
  ]

  const folderOptions = (exclude) => folders
    .filter((f) => !exclude || !descendants(exclude).includes(f.id))
    .map((f) => ({ value: f.id, label: pathOf(folders, f.id).map((x) => x.name).join(' › ') }))

  return (
    <div>
      <Alert>{error}</Alert>
      <Alert tone="error">{viewer.error}</Alert>
      {/* Toolbar: search, grid / list, and the editor buttons */}
      <Toolbar
        right={(
          <>
            <div className="inline-flex rounded-lg bg-mist-200 p-0.5" role="group" aria-label="View">
              {[['grid', 'grid', 'Grid view'], ['list', 'list', 'List view']].map(([v, icon, label]) => (
                <button key={v} type="button" onClick={() => setViewMode(v)} aria-pressed={viewMode === v} aria-label={label} title={label} className={`flex h-7 w-8 items-center justify-center rounded-md transition ${viewMode === v ? 'bg-white text-ink-950 shadow-[0_1px_2px_rgba(17,20,58,0.1)]' : 'text-mist-500 hover:text-ink-950'}`}>
                  <Icon name={icon} className="h-4 w-4" />
                </button>
              ))}
            </div>
            {canEdit && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setNewFolder(true)}><Icon name="plus" className="h-3.5 w-3.5" /> Folder</Button>
                {writer && <Button variant="secondary" size="sm" onClick={() => setDrafting(true)}><Icon name="sparkles" className="h-3.5 w-3.5" /> Write with AI</Button>}
                <Button size="sm" onClick={() => setUploading(true)}><Icon name="upload" className="h-3.5 w-3.5" /> Upload</Button>
              </>
            )}
          </>
        )}
      >
        <SearchInput value={q} onChange={setQ} placeholder="Search files, folders, types, notes…" />
      </Toolbar>

      {/* One card: folder tree on the left (light grey), folders and files on the right (white) */}
      <div className={`grid rounded-[5px] border border-mist-200 bg-white lg:min-h-[420px] ${railOnly ? 'lg:grid-cols-[52px_minmax(0,1fr)]' : 'lg:grid-cols-[260px_minmax(0,1fr)]'}`}>
        {railOnly ? (
          <aside className="hidden flex-col items-center gap-1 rounded-l-[5px] border-r border-mist-200 bg-mist-25 p-2 lg:flex">
            <button type="button" onClick={() => setPanel(false)} aria-label="Expand folders" title="Expand folders" className={RAIL_BTN}>
              <Icon name="chevronsRight" className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => go(null)} aria-label={rootName} title={`${rootName} · ${files.length}`} className={`${RAIL_BTN} ${!current && !q ? 'bg-brand-50 text-brand-700' : ''}`}>
              <Icon name="home" className="h-4 w-4" />
            </button>
            <span className="my-1 h-px w-6 bg-mist-200" />
            {kids(null).map((f) => {
              const here = current && pathOf(folders, current).some((p) => p.id === f.id)
              return (
                <button key={f.id} type="button" onClick={() => go(f.id)} aria-label={f.name} title={`${f.name} · ${countIn(f.id)} file${countIn(f.id) === 1 ? '' : 's'}`} className={`${RAIL_BTN} ${here && !q ? 'bg-brand-50' : ''}`}>
                  <Icon name="folder" className="h-4 w-4" style={folderIconStyle()} />
                </button>
              )
            })}
          </aside>
        ) : null}
        <aside className={`rounded-t-[5px] border-b border-mist-200 bg-mist-25 p-2 lg:rounded-l-[5px] lg:rounded-tr-none lg:border-b-0 lg:border-r ${railOnly ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => go(null)} className={`flex min-w-0 flex-1 items-center rounded-lg px-3 py-2 text-left text-[14px] ${!current && !q ? 'bg-brand-50 font-semibold text-brand-800' : 'font-medium text-ink-950 hover:bg-mist-50'}`}>
              <span className="truncate">{rootName}</span>
            </button>
            <button type="button" onClick={() => setPanel(true)} aria-label="Collapse folders" title="Collapse folders" className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-mist-500 transition-colors hover:bg-mist-50 hover:text-ink-950 lg:flex">
              <Icon name="chevronsLeft" className="h-4 w-4" />
            </button>
          </div>
          {tree.map(({ f, depth, hasKids, isOpen }) => {
            const active = current === f.id && !q
            return (
              <div key={f.id} className={`group flex items-center rounded-lg ${active ? 'bg-brand-50' : 'hover:bg-mist-50'}`} style={{ paddingLeft: 4 + depth * 18 }}>
                <button type="button" aria-label={isOpen ? `Collapse ${f.name}` : `Expand ${f.name}`} onClick={() => setOpen((o) => ({ ...o, [f.id]: !isOpen }))} className={`flex h-8 w-5 shrink-0 items-center justify-center text-mist-500 ${hasKids ? '' : 'invisible'}`}>
                  <svg viewBox="0 0 10 10" className={`h-2 w-2 transition-transform ${isOpen ? 'rotate-90' : ''}`} aria-hidden="true"><path d="M3 1.5 7.5 5 3 8.5z" fill="currentColor" /></svg>
                </button>
                <button type="button" onClick={() => go(f.id)} className={`flex min-w-0 flex-1 items-center gap-2 py-2 pr-1 text-left text-[14px] ${active ? 'font-semibold text-brand-800' : 'text-ink-950'}`}>
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-[12px] font-normal text-mist-500">{countIn(f.id) || ''}</span>
                </button>
                <DotsMenu label={`Actions for ${f.name}`} items={folderActions(f)} />
              </div>
            )
          })}
        </aside>

        <div className="min-w-0 p-4">
          {/* Where you are (a search shows matches from every folder instead) */}
          <p className="m-0 mb-3 flex flex-wrap items-center gap-1.5 text-[13px]">
            {q.trim()
              ? <span className="text-mist-600">Results for “{q.trim()}” in every folder</span>
              : (
                <>
                  <button type="button" className={path.length ? 'font-semibold text-brand-700 hover:underline' : 'font-semibold text-ink-950'} onClick={() => go(null)}>{rootName}</button>
                  {path.map((p, i) => (
                    <span key={p.id} className="flex items-center gap-1.5">
                      <span className="text-mist-400">›</span>
                      <button type="button" className={i === path.length - 1 ? 'font-semibold text-ink-950' : 'font-semibold text-brand-700 hover:underline'} onClick={() => go(p.id)}>{p.name}</button>
                    </span>
                  ))}
                </>
              )}
          </p>

          {viewMode === 'grid' ? (
            loading ? <p className="m-0 py-10 text-center text-sm text-mist-600">Loading…</p>
              : subfolders.length + shown.length === 0 ? <p className="m-0 py-10 text-center text-sm text-mist-600">{emptyText}</p>
                : (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-2">
                    {subfolders.map((f) => (
                      <div key={f.id} className="group relative rounded-[5px] hover:bg-mist-25">
                        <button type="button" onClick={() => go(f.id)} title={f.name} className="flex w-full flex-col items-center px-2 pb-3 pt-4 text-center">
                          <FolderGlyph />
                          <span className="mt-2 line-clamp-2 text-[13.5px] leading-snug text-ink-950">{f.name}</span>
                          <span className="mt-0.5 text-[12px] font-semibold text-brand-700">{itemsIn(f.id)} item{itemsIn(f.id) === 1 ? '' : 's'}</span>
                          {q.trim() && f.parentId && <span className="mt-0.5 line-clamp-1 text-[11px] text-mist-500">in {pathOf(folders, f.parentId).map((x) => x.name).join(' › ')}</span>}
                        </button>
                        <span className="absolute right-1 top-1"><DotsMenu label={`Actions for ${f.name}`} items={folderActions(f, true)} /></span>
                      </div>
                    ))}
                    {shown.map((f) => (
                      <div key={f.id} className="group relative rounded-[5px] hover:bg-mist-25">
                        <button type="button" onClick={() => viewer.open(f)} title={f.name} className="flex w-full flex-col items-center px-2 pb-3 pt-4 text-center">
                          <FileGlyph file={f} />
                          <span className="mt-2 line-clamp-2 break-words text-[13.5px] leading-snug text-ink-950">{f.name}</span>
                          {q.trim() && <span className="mt-0.5 line-clamp-1 text-[11px] text-mist-500">in {f.folderId ? pathOf(folders, f.folderId).map((x) => x.name).join(' › ') : rootName}</span>}
                        </button>
                        <span className="absolute right-1 top-1"><DotsMenu label={`Actions for ${f.name}`} items={fileActions(f)} /></span>
                      </div>
                    ))}
                  </div>
                )
          ) : (
            <>
              {subfolders.length > 0 && (
                <div className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {subfolders.map((f) => (
                    <button key={f.id} type="button" onClick={() => go(f.id)} className="flex items-center justify-between gap-2 rounded-[5px] border border-mist-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-brand-300">
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon name="folder" className="h-4 w-4 shrink-0" style={folderIconStyle()} />
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-semibold text-ink-950">{f.name}</span>
                          {q.trim() && f.parentId && <span className="block truncate text-[11.5px] text-mist-500">in {pathOf(folders, f.parentId).map((x) => x.name).join(' › ')}</span>}
                        </span>
                      </span>
                      <span className="text-[12px] text-mist-500">{itemsIn(f.id)} item{itemsIn(f.id) === 1 ? '' : 's'}</span>
                    </button>
                  ))}
                </div>
              )}
              <DataTable columns={columns} actions={tickedFileActions} rows={shown} loading={loading} empty={emptyText} />
            </>
          )}
        </div>
      </div>

      <UploadModal
        open={uploading}
        multiple
        title="Upload files"
        subtitle={`To ${path.length ? path.map((p) => p.name).join(' › ') : 'the top level'}`}
        onClose={() => setUploading(false)}
        onSubmit={async (file) => { await ops.uploadFile(space, file, { folderId: current || '', vendorId }) }}
        submitLabel="Upload"
      />
      {/* UploadModal closes itself after the last file; reload whenever it closes */}
      <ReloadOnClose open={uploading} onClosed={load} />
      {writer && <DraftModal open={drafting} space={space} folders={folders} folderId={current} onClose={() => setDrafting(false)} onSaved={() => { showToast('Document saved'); load() }} />}
      <PromptModal
        open={newFolder}
        title="New folder"
        label={`Folder name${path.length ? ` (inside ${path[path.length - 1].name})` : ''}`}
        required
        fileName
        maxLength={150}
        confirmLabel="Create"
        onClose={() => setNewFolder(false)}
        onConfirm={async (name) => {
          try {
            await ops.createFolder({ space, vendorId, parentId: current, name })
            setNewFolder(false)
            load()
          } catch (e) { showToast(e.message, 'error') }
        }}
      />
      <PromptModal
        open={Boolean(rename)}
        title={rename?.folder ? 'Rename folder' : 'Rename file'}
        label="New name"
        required
        fileName
        initialValue={rename?.folder ? rename.folder.name : rename?.file?.name || ''}
        maxLength={rename?.folder ? 150 : 255}
        confirmLabel="Rename"
        onClose={() => setRename(null)}
        onConfirm={async (name) => {
          try {
            if (rename.folder) await ops.updateFolder(rename.folder.id, { name })
            else await ops.updateFile(rename.file.id, { name })
            setRename(null)
            load()
          } catch (e) { showToast(e.message, 'error') }
        }}
      />
      <Modal
        open={Boolean(move)}
        size="sm"
        title={move?.folder ? `Move folder ${move.folder.name}` : `Move ${move?.file?.name || ''}`}
        onClose={() => setMove(null)}
        footer={<><Button variant="secondary" onClick={() => setMove(null)}>Cancel</Button><Button onClick={async () => {
          try {
            if (move.folder) await ops.updateFolder(move.folder.id, move.target ? { parentId: move.target } : { moveToTop: true })
            else await ops.updateFile(move.file.id, move.target ? { folderId: move.target } : { moveToTop: true })
            setMove(null)
            load()
          } catch (e) { showToast(e.message, 'error') }
        }}>Move</Button></>}
      >
        {move && <Field field={{ name: 'target', label: 'Move to', type: 'select', emptyLabel: 'Top level', options: folderOptions(move.folder?.id) }} value={move.target} onChange={(x) => setMove((m) => ({ ...m, target: x }))} />}
      </Modal>
      <Modal
        open={Boolean(editText)}
        size="xl"
        title={`Edit ${editText?.name || ''}`}
        onClose={() => setEditText(null)}
        footer={<><Button variant="secondary" onClick={() => setEditText(null)}>Cancel</Button><Button onClick={async () => {
          try { await ops.updateFile(editText.id, { text: editText.text }); setEditText(null); showToast('Saved'); load() } catch (e) { showToast(e.message, 'error') }
        }}>Save</Button></>}
      >
        {editText && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Field field={{ name: 'text', label: 'Text (lines starting with “# ” are headings)', type: 'textarea', rows: 20 }} value={editText.text} onChange={(x) => setEditText((t) => ({ ...t, text: x }))} />
            <div className="max-h-[60vh] overflow-y-auto rounded-[5px] border border-mist-200 bg-mist-25 p-4"><DocumentText text={editText.text} /></div>
          </div>
        )}
      </Modal>
      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.folder ? 'Delete folder?' : 'Delete file?'}
        message={confirm?.folder ? `Delete ${confirm.folder.name}, its subfolders and every file inside? This cannot be undone.` : `Delete ${confirm?.file?.name}? This cannot be undone.`}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            if (confirm.folder) {
              await ops.deleteFolder(confirm.folder.id)
              setCurrent(confirm.folder.parentId || null)
            } else await ops.deleteFile(confirm.file.id)
            load()
          } catch (e) { showToast(e.message, 'error') }
          setConfirm(null)
        }}
      />
      {viewer.node}
      {toast}
    </div>
  )
}

/** "•••" button with a small menu of actions. Closes on a choice, an outside click or Esc. Hidden when there are no actions. */
function DotsMenu({ label, items }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  if (!items.length) return null
  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
        className={`flex h-7 w-7 items-center justify-center rounded-md text-mist-400 transition hover:bg-mist-100 hover:text-ink-950 ${open ? 'bg-mist-100 text-ink-950' : ''}`}
      >
        <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" /></svg>
      </button>
      {open && (
        <div role="menu" className="menu-surface absolute right-0 top-8 z-40 min-w-[180px]">
          {items.map((it) => {
            const cls = `menu-item text-left ${it.danger ? 'text-danger-600' : ''}`
            const body = <><Icon name={it.icon} className="h-4 w-4 shrink-0" />{it.label}</>
            return it.href
              ? <a key={it.label} role="menuitem" href={it.href} className={`${cls} no-underline`} onClick={() => setOpen(false)}>{body}</a>
              : <button key={it.label} role="menuitem" type="button" className={cls} onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick() }}>{body}</button>
          })}
        </div>
      )}
    </span>
  )
}

/** Large yellow folder for the grid view */
function FolderGlyph() {
  return (
    <svg viewBox="0 0 64 52" className="h-[52px] w-[64px]" aria-hidden="true">
      <path d="M4 9a4 4 0 0 1 4-4h15.5a4 4 0 0 1 2.9 1.2L31 11h25a4 4 0 0 1 4 4v3H4z" fill="#E5AE3A" />
      <rect x="4" y="15" width="56" height="34" rx="4" fill="#F4C653" />
    </svg>
  )
}

/* File kinds by extension or type: the short label and colour on the file icon */
const FILE_KINDS = [
  [/\.pdf$|application\/pdf/i, 'PDF', '#D92D20'],
  [/\.docx?$|msword|wordprocessing/i, 'DOC', '#2563EB'],
  [/\.(xlsx?|csv)$|spreadsheet|ms-excel|text\/csv/i, 'XLS', '#16A34A'],
  [/\.pptx?$|presentation|powerpoint/i, 'PPT', '#D97706'],
  [/\.(png|jpe?g|gif|webp|heic|bmp|svg)$|^image\//i, 'IMG', '#7C3AED'],
  [/\.txt$|text\/plain/i, 'TXT', '#64748B'],
]
function fileKind(f) {
  if (f.written) return ['DOC', '#03767E'] // written in the app
  const hay = `${f.name || ''} ${f.contentType || ''}`
  const hit = FILE_KINDS.find(([re]) => re.test(f.name || '') || re.test(f.contentType || '') || re.test(hay))
  return hit ? [hit[1], hit[2]] : ['FILE', '#64748B']
}

/** Page icon with a coloured file-type label (PDF, DOC, XLS…) for the grid view */
function FileGlyph({ file }) {
  const [label, color] = fileKind(file)
  return (
    <svg viewBox="0 0 48 56" className="h-[52px] w-[45px]" aria-hidden="true">
      <path d="M9 2h21l13 13v37a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#fff" stroke="#A3A9C2" strokeWidth="1.5" />
      <path d="M30 2v11a2 2 0 0 0 2 2h11" fill="none" stroke="#A3A9C2" strokeWidth="1.5" />
      <rect x="2" y="30" width={label.length > 3 ? 32 : 28} height="13" rx="2" fill={color} />
      <text x={label.length > 3 ? 18 : 16} y="39.6" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff" fontFamily="inherit">{label}</text>
    </svg>
  )
}

function ReloadOnClose({ open, onClosed }) {
  const [was, setWas] = useState(open)
  useEffect(() => {
    if (was && !open) onClosed()
    setWas(open)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
