/*
 * Practice-designed folder tree for the provider and staff profile pages.
 *
 * A layout is { version: 1, nodes: [...] } where each node is either
 *   { id, type: 'folder', name, color, icon, open, hidden, children: [...] }   (folders nest up to MAX_DEPTH levels)
 *   { id, type: 'section', ref, label, description, hidden }
 * A section's ref says what it shows:
 *   built-in  'lic' 'dea' 'board' 'creds' 'npi' 'caqh' 'payers' 'hp' 'file' 'checks' 'docs' 'notes'
 *   records   't:<trackerId>'   a tracker (table with the practice's own columns)
 *   documents 'd:<id>'          an upload area the practice added
 * Until a practice saves its own layout, the default below is used (the original fixed tree).
 */

export const MAX_DEPTH = 3

/* The first colour is the default for folders the practice has not coloured. */
export const FOLDER_COLORS = [
  ['#D69508', 'Yellow'],
  ['#1E8E94', 'Teal'], ['#2563EB', 'Blue'], ['#16A34A', 'Green'], ['#D97706', 'Amber'],
  ['#DC2626', 'Red'], ['#7C3AED', 'Purple'], ['#64748B', 'Slate'],
]
/** Colour for a folder icon: outline in the folder's colour, and a soft fill of the same colour for folder shapes. */
export function folderIconStyle(color, iconName) {
  const c = color || FOLDER_COLORS[0][0]
  const isFolderShape = !iconName || iconName === 'folder' || iconName === 'folderOpen'
  return isFolderShape ? { color: c, fill: `color-mix(in srgb, ${c} 28%, white)` } : { color: c }
}

export const FOLDER_ICONS = ['folder', 'shield', 'stethoscope', 'building', 'creditCard', 'users', 'user', 'calendar', 'checkSquare', 'chart', 'star', 'bookmark']

/* Tracker group → default folder (prototype: Licenses, NPI & IDs, Education, Payers, Hospital affiliations,
   Risk & quality, Employment, Records). */
const TRACKER_FOLDER = { Education: 'Education', 'Risk & quality': 'Risk & quality', Compliance: 'Risk & quality', Employment: 'Employment', 'HR & contracts': 'Employment', Onboarding: 'Onboarding & reviews', Reviews: 'Onboarding & reviews' }

/** Built-in sections: [ref, default label, default folder]. */
export function builtinSections(isProvider) {
  return isProvider
    ? [
        ['lic', 'State license', 'Licenses'], ['dea', 'DEA', 'Licenses'], ['board', 'Board certification', 'Licenses'],
        ['creds', 'Other licenses & certifications', 'Licenses'], ['npi', 'Individual NPI', 'NPI & IDs'], ['caqh', 'CAQH ProView', 'NPI & IDs'],
        ['payers', 'All payers', 'Payers'], ['hp', 'Hospital privileges', 'Hospital affiliations'],
        ['file', 'Application file', 'Records'], ['checks', 'Checks', 'Records'], ['docs', 'Documents', 'Records'], ['notes', 'Notes & activity', 'Records'],
      ]
    : [
        ['lic', 'State license', 'Licenses & certifications'], ['dea', 'DEA', 'Licenses & certifications'],
        ['creds', 'Certifications', 'Licenses & certifications'], ['checks', 'Checks', 'Records'], ['docs', 'Documents', 'Records'], ['notes', 'Notes & activity', 'Records'],
      ]
}

const trackerFolder = (t) => TRACKER_FOLDER[t.groupName] || t.groupName || 'Custom'
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'folder'
export const newId = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`

/** The original fixed tree, built from the built-in sections and the practice's visible trackers. */
export function defaultLayout({ isProvider, trackers = [] }) {
  const nodes = []
  const byName = {}
  const add = (name, ref) => {
    if (!byName[name]) {
      byName[name] = { id: `f-${slug(name)}`, type: 'folder', name, open: true, hidden: false, children: [] }
      nodes.push(byName[name])
    }
    byName[name].children.push({ id: `s-${ref}`, type: 'section', ref, hidden: false })
  }
  const built = builtinSections(isProvider)
  const builtin = (refs) => built.filter(([r]) => refs.includes(r)).forEach(([r, , f]) => add(f, r))
  builtin(['lic', 'dea', 'board', 'creds', 'npi', 'caqh'])
  trackers.filter((t) => trackerFolder(t) === 'Education').forEach((t) => add('Education', `t:${t.id}`))
  builtin(['payers', 'hp'])
  trackers.filter((t) => trackerFolder(t) !== 'Education').forEach((t) => add(trackerFolder(t), `t:${t.id}`))
  builtin(['file', 'checks', 'docs', 'notes'])
  return { version: 1, nodes }
}

function walk(nodes, fn, parent = null, depth = 1) {
  nodes.forEach((n, i) => {
    fn(n, parent, depth, i)
    if (n.type === 'folder') walk(n.children || [], fn, n, depth + 1)
  })
}

export function findNode(nodes, id) {
  let hit = null
  walk(nodes, (n, parent, depth) => { if (n.id === id) hit = { node: n, parent, depth } })
  return hit
}

/**
 * The saved layout, cleaned up against what exists today: sections whose tracker was removed are dropped,
 * and sections the layout does not have yet (a new tracker, say) are put in their default folder.
 */
export function mergeLayout(saved, ctx) {
  if (!saved?.nodes) return defaultLayout(ctx)
  const available = new Set([...builtinSections(ctx.isProvider).map(([r]) => r), ...(ctx.trackers || []).map((t) => `t:${t.id}`)])
  const seen = new Set()
  const clean = (list) => list.flatMap((n) => {
    if (n.type === 'folder') return [{ ...n, children: clean(n.children || []) }]
    if (n.type !== 'section' || seen.has(n.ref)) return []
    if (!n.ref?.startsWith('d:') && !available.has(n.ref)) return []
    seen.add(n.ref)
    return [{ ...n }]
  })
  const nodes = clean(saved.nodes)
  defaultLayout(ctx).nodes.forEach((df) => df.children.forEach((sec) => {
    if (seen.has(sec.ref)) return
    let target = null
    walk(nodes, (n) => { if (!target && n.type === 'folder' && n.name === df.name) target = n })
    if (!target) {
      target = { ...df, id: findNode(nodes, df.id) ? newId('f') : df.id, children: [] }
      nodes.push(target)
    }
    target.children.push(sec)
    seen.add(sec.ref)
  }))
  return { version: 1, nodes }
}

/** Default label of a section, used when the practice has not renamed it. */
export function sectionDefaultLabel(ref, { isProvider, trackers = [] }) {
  if (ref.startsWith('t:')) return trackers.find((t) => `t:${t.id}` === ref)?.name || 'Records'
  if (ref.startsWith('d:')) return 'Documents section'
  return builtinSections(isProvider).find(([r]) => r === ref)?.[1] || ref
}

export function sectionKind(ref) {
  if (ref.startsWith('t:')) return 'Records'
  if (ref.startsWith('d:')) return 'Documents'
  return 'Built-in'
}

/**
 * What one person's profile shows: hidden items and empty folders are left out, the payer section expands
 * into one entry per enrolled payer, and staff only get License / DEA when they hold one.
 */
export function resolveTree(layout, { isProvider, person, trackers = [], payers = [], enrollments = [] }) {
  const ctx = { isProvider, trackers }
  const enrolled = payers.filter((p) => enrollments.some((e) => e.payerId === p.id))
  const resolve = (list) => list.flatMap((n) => {
    if (n.hidden) return []
    if (n.type === 'folder') {
      const children = resolve(n.children || [])
      return children.length ? [{ kind: 'folder', id: n.id, name: n.name, color: n.color, icon: n.icon, open: n.open !== false, children }] : []
    }
    if (!isProvider && n.ref === 'lic' && !person.licenseNumber) return []
    if (!isProvider && n.ref === 'dea' && !person.deaNumber) return []
    const item = { kind: 'item', key: n.ref, label: n.label || sectionDefaultLabel(n.ref, ctx), description: n.description || '' }
    if (n.ref === 'payers') return [...enrolled.map((p) => ({ kind: 'item', key: `p:${p.id}`, label: p.shortName, description: '' })), item]
    return [item]
  })
  return resolve(layout.nodes || [])
}

/** Every item in the resolved tree with its folder path (for the breadcrumb). */
export function flattenItems(tree, path = []) {
  return tree.flatMap((n) => (n.kind === 'folder' ? flattenItems(n.children, [...path, n.name]) : [{ ...n, folder: path.join(' › ') }]))
}

export function itemKeys(folder) {
  return folder.children.flatMap((c) => (c.kind === 'folder' ? itemKeys(c) : [c.key]))
}
