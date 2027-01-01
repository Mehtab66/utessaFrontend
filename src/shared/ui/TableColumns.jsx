import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api/client'
import Icon from './Icon'

/*
 * Practice-wide table columns. A page describes every column it can show (its "catalog") and which
 * ones show by default; owners and admins choose the columns for everyone with the + list, the ⋯
 * menu on a column title, or the Columns panel. Only column keys are saved on the server.
 *
 * Catalog entry: { key, label, render?, csv?, tone?(row), locked?, tab, group?, type, desc }
 *   tab  - which tab of the + list it sits in (the page names the tabs)
 *   type - text | number | date | status | progress | email | phone | person (picks the small icon)
 */

const TYPE_ICON = {
  person: 'user', text: 'textType', number: 'hash', date: 'calendar', status: 'statusTag',
  progress: 'progress', email: 'mail', phone: 'phone', link: 'link',
}

// Platform admin tables ("platform-…") have one set of columns for the whole platform
const layoutUrl = (tableKey) => (tableKey.startsWith('platform-') ? `/api/v1/platform/table-layouts/${tableKey}` : `/api/v1/table-layouts/${tableKey}`)
const LAYOUT_EVENT = 'utessa:table-layout'

function publishLayout(tableKey, layout) {
  window.dispatchEvent(new CustomEvent(LAYOUT_EVENT, { detail: { tableKey, layout } }))
}

/** Loads and saves the practice's columns for one table. */
export function useTableColumns(tableKey, catalog, defaultKeys) {
  const [layout, setLayout] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!tableKey) return undefined
    let alive = true
    api(layoutUrl(tableKey))
      .then((next) => { if (alive) setLayout(next) })
      .catch(() => { if (alive) setLayout({ columns: null, canEdit: false }) })
    const onLayout = (e) => {
      if (e.detail?.tableKey === tableKey && e.detail.layout) setLayout(e.detail.layout)
    }
    window.addEventListener(LAYOUT_EVENT, onLayout)
    return () => {
      alive = false
      window.removeEventListener(LAYOUT_EVENT, onLayout)
    }
  }, [tableKey])

  const byKey = Object.fromEntries(catalog.map((c) => [c.key, c]))
  // Locked columns always show: at the start, or at the end when marked `end` (e.g. a row's action buttons)
  const locked = catalog.filter((c) => c.locked && !c.end).map((c) => c.key)
  const lockedEnd = catalog.filter((c) => c.locked && c.end).map((c) => c.key)
  const fixed = [...locked, ...lockedEnd]
  let chosen = (layout?.columns || defaultKeys).filter((k) => byKey[k] && !fixed.includes(k))
  if (!chosen.length) chosen = defaultKeys.filter((k) => byKey[k] && !fixed.includes(k))
  const keys = [...locked, ...chosen, ...lockedEnd]

  async function send(method, body) {
    const before = layout
    if (body) {
      const optimistic = { ...(layout || {}), columns: body.columns }
      setLayout(optimistic)
      publishLayout(tableKey, optimistic)
    }
    setError('')
    try {
      const next = await api(layoutUrl(tableKey), { method, body })
      setLayout(next)
      publishLayout(tableKey, next)
    } catch (e) {
      setLayout(before)
      if (before) publishLayout(tableKey, before)
      setError(e.message || 'Could not save the columns.')
      throw e
    }
  }

  return {
    ready: !tableKey || layout !== null,
    keys,
    columns: keys.map((k) => byKey[k]),
    canEdit: !!tableKey && !!layout?.canEdit,
    isDefault: !layout?.columns,
    error,
    clearError: () => setError(''),
    save: (next) => send('PUT', { columns: next }),
    reset: () => send('DELETE'),
  }
}

/**
 * Everything a table needs for the picker: the columns to draw now, whether this person may change
 * them, and the add/remove/move actions. Without a tableKey the page's columns are used as they are.
 */
export function useColumnPicker({ tableKey, catalog, defaultColumns }) {
  const layout = useTableColumns(tableKey, catalog, defaultColumns || catalog.filter((c) => !c.tab || c.tab === 'details').map((c) => c.key))
  const toggle = (key, on) => layout.save(on ? [...layout.keys, key] : layout.keys.filter((k) => k !== key)).catch(() => {})
  const move = (key, dir) => {
    const next = [...layout.keys]
    const i = next.indexOf(key)
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    layout.save(next).catch(() => {})
  }
  return {
    columns: tableKey ? layout.columns : catalog,
    keys: layout.keys,
    canEdit: layout.canEdit,
    error: layout.error,
    clearError: layout.clearError,
    toggle,
    move,
  }
}

/** The ⋯ menu next to a column title: move left/right and hide. */
export function ColumnMenu({ picker, col, index, ActionMenu }) {
  const cols = picker.columns
  return (
    <span className="-my-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
      <ActionMenu
        label={`${col.label} column`}
        items={[
          { label: 'Move left', hidden: index === 0 || cols[index - 1]?.locked, onClick: () => picker.move(col.key, -1) },
          { label: 'Move right', hidden: index === cols.length - 1 || cols[index + 1]?.locked, onClick: () => picker.move(col.key, 1) },
          { label: 'Hide column', onClick: () => picker.toggle(col.key, false) },
        ]}
      />
    </span>
  )
}

function TypeIcon({ type }) {
  return (
    <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[5px] border border-mist-200 bg-mist-25 text-mist-600">
      <Icon name={TYPE_ICON[type] || 'textType'} className="h-[15px] w-[15px]" />
    </span>
  )
}

/** The "+" at the end of the column titles: tabs, a checkbox per column, type icon and description. */
export function AddColumnButton({ catalog, tabs, keys, onToggle }) {
  const [pos, setPos] = useState(null)
  const [tab, setTab] = useState(tabs[0]?.key)
  const [q, setQ] = useState('')
  const btn = useRef(null)
  const pop = useRef(null)

  useEffect(() => {
    if (!pos) return undefined
    const close = (e) => {
      if (pop.current?.contains(e.target) || btn.current?.contains(e.target)) return
      setPos(null)
    }
    const onKey = (e) => e.key === 'Escape' && setPos(null)
    // Keep the list next to the "+" when the page scrolls or the window changes size
    const follow = (e) => {
      if (e.type === 'scroll' && pop.current?.contains(e.target)) return
      setPos(place())
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  }, [!!pos]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Where the list goes: below the "+" when there is room, otherwise above it; never past the window edge. */
  function place() {
    const r = btn.current.getBoundingClientRect()
    const gap = 8
    const below = window.innerHeight - r.bottom - gap * 2
    const above = r.top - gap * 2
    const left = Math.max(gap, Math.min(r.right - 380, window.innerWidth - 380 - gap))
    if (below >= 260 || below >= above) return { top: r.bottom + 4, left, maxHeight: below }
    return { bottom: window.innerHeight - r.top + 4, left, maxHeight: above }
  }

  function open() {
    if (pos) return setPos(null)
    setQ('')
    setPos(place())
  }

  const needle = q.trim().toLowerCase()
  const list = catalog.filter((c) => c.label && (needle ? c.label.toLowerCase().includes(needle) : (c.tab || tabs[0]?.key) === tab))
  const caption = needle ? `Columns matching “${q.trim()}”` : tabs.find((t) => t.key === tab)?.caption

  return (
    <>
      <button
        ref={btn}
        type="button"
        title="Add a column"
        aria-label="Add a column"
        aria-expanded={!!pos}
        onClick={open}
        className={`flex h-[39px] w-full items-center justify-center text-mist-500 hover:bg-mist-100 hover:text-ink-950 ${pos ? 'bg-mist-100 text-ink-950' : ''}`}
      >
        <Icon name="plus" className="h-[18px] w-[18px]" />
      </button>
      {pos && createPortal(
        <div ref={pop} className="fixed z-50 flex w-[380px] flex-col overflow-hidden rounded-[5px] border border-mist-200 bg-white shadow-[0_12px_32px_-12px_rgba(17,20,58,0.28)]" style={pos}>
          <div className="flex shrink-0 border-b border-mist-200 px-2" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key && !needle}
                onClick={() => { setTab(t.key); setQ('') }}
                className={`relative flex-1 px-2 pb-2.5 pt-3 text-[13px] ${tab === t.key && !needle ? 'font-semibold text-ink-950 after:absolute after:inset-x-2.5 after:-bottom-px after:border-b-[3px] after:border-brand-600' : 'font-medium text-mist-600 hover:text-ink-950'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="shrink-0 border-b border-mist-200 p-2">
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search columns…"
              aria-label="Search columns"
              className="h-8 w-full rounded-[5px] border border-mist-200 px-2.5 text-[13px] outline-none focus:border-brand-400"
            />
          </div>
          <div className="max-h-[340px] min-h-0 flex-1 overflow-y-auto py-1">
            {caption && <p className="m-0 px-3 pb-1 pt-1.5 text-[12px] text-mist-600">{caption}</p>}
            {list.map((c) => {
              const on = keys.includes(c.key)
              return (
                <label key={c.key} className={`flex items-center gap-2.5 px-3 py-1.5 ${c.locked ? 'cursor-default opacity-60' : 'cursor-pointer hover:bg-mist-25'}`} title={c.locked ? 'Always shown' : undefined}>
                  <input
                    type="checkbox"
                    className="h-[18px] w-[18px] cursor-pointer accent-brand-600 disabled:cursor-default"
                    checked={on}
                    disabled={c.locked}
                    onChange={(e) => onToggle(c.key, e.target.checked)}
                  />
                  <TypeIcon type={c.type} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-ink-950">{c.label}</span>
                    {c.desc && <span className="block truncate text-[11.5px] text-mist-500">{c.desc}</span>}
                  </span>
                </label>
              )
            })}
            {!list.length && <p className="m-0 px-3 py-3 text-[12.5px] text-mist-600">No columns match.</p>}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
