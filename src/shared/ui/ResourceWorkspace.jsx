import { useEffect, useState } from 'react'
import Select from './Select'
import LogoLoader from './LogoLoader'
import Icon from './Icon'
import { ActionMenu, toneCell } from '../../features/crm/ui'
import { AddColumnButton, useTableColumns } from './TableColumns'

export function ResourceWorkspace({
  title,
  subtitle,
  addLabel,
  columns: columnCatalog,
  rows,
  loading,
  error,
  empty,
  onRefresh,
  onCreate,
  onEdit,
  onDelete,
  form,
  statusField,
  exportName = 'records',
  searchFields = [],
  searchPlaceholder = 'Search…',
  // Practice-wide columns: tableKey turns it on; `columns` is then every column the table can show
  tableKey,
  defaultColumns,
  columnTabs = [{ key: 'details', label: 'Details' }],
}) {
  const layout = useTableColumns(tableKey, columnCatalog, defaultColumns || columnCatalog.map((c) => c.key))
  const allColumns = columnCatalog
  const columns = tableKey ? layout.columns : columnCatalog
  const toggleColumn = (key, on) => layout.save(on ? [...layout.keys, key] : layout.keys.filter((k) => k !== key)).catch(() => {})
  const moveColumn = (key, dir) => {
    const next = [...layout.keys]
    const i = next.indexOf(key)
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    layout.save(next).catch(() => {})
  }
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState([])
  const [q, setQ] = useState('')

  /* Search looks only at what the table shows (each column's text) plus the extra fields a page names in
     `searchFields`, so private details that are not on screen (SSN, date of birth…) are never searchable. */
  const needle = q.trim().toLowerCase()
  const shownRows = !needle ? rows : rows.filter((r) => [
    ...columns.map((col) => (col.csv ? col.csv(r) : r[col.key])),
    ...searchFields.map((k) => r[k]),
  ].some((v) => v !== null && v !== undefined && typeof v !== 'object' && String(v).toLowerCase().includes(needle)))
  const [bulkStatus, setBulkStatus] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkMessage, setBulkMessage] = useState('')

  // Drop selections for rows that are no longer in the list (after a refresh or delete)
  useEffect(() => {
    setSelected((s) => s.filter((id) => rows.some((r) => r.id === id)))
  }, [rows])

  // A search hides rows: unselect them, so a bulk action never touches records you can't see
  useEffect(() => {
    setSelected((s) => s.filter((id) => shownRows.some((r) => r.id === id)))
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const selectedRows = rows.filter((r) => selected.includes(r.id))
  const allChecked = shownRows.length > 0 && shownRows.every((r) => selected.includes(r.id))

  /* Runs one action on every selected record, then reports how many worked. */
  async function runBulk(label, fn) {
    setBulkBusy(true)
    setBulkMessage('')
    let ok = 0
    const failed = []
    for (const row of selectedRows) {
      try {
        await fn(row)
        ok++
      } catch (err) {
        failed.push(err.message || 'failed')
      }
    }
    setBulkBusy(false)
    setBulkStatus('')
    setBulkMessage(`${label}: ${ok} of ${selectedRows.length} done${failed.length ? ` · ${failed.length} failed (${failed[0]})` : ''}`)
    if (!failed.length) setSelected([])
    await onRefresh()
  }

  /* Saves a record the same way the Edit form does, changing only the status field. */
  function setStatus(value) {
    const option = statusField.options.find((o) => String(o.value) === value)
    if (!option) return
    runBulk(`Status set to ${option.label}`, (row) => {
      const values = form.fromRow(row)
      Object.keys(values).forEach((k) => { if (k in row && typeof values[k] !== 'boolean') values[k] = row[k] ?? '' })
      values[statusField.key] = option.value
      return onEdit(row.id, values)
    })
  }

  function deleteSelected() {
    if (!window.confirm(`Delete ${selectedRows.length} record${selectedRows.length === 1 ? '' : 's'}? This cannot be undone.`)) return
    runBulk('Deleted', (row) => onDelete(row.id))
  }

  function exportSelected() {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const value = (col, r) => {
      const v = col.csv ? col.csv(r) : r[col.key]
      return v !== null && typeof v === 'object' ? '' : v
    }
    const csv = [
      columns.map((c) => esc(c.label)).join(','),
      ...selectedRows.map((r) => columns.map((c) => esc(value(c, r))).join(',')),
    ].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${exportName}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }
  const [editing, setEditing] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [step, setStep] = useState(0)
  const [values, setValues] = useState(() => form.defaults())

  const sections = form.sections
    ? form.sections
    : [{ title: null, fields: form.fields || [] }]
  const stepped = form.stepped !== false && sections.length > 1
  const current = sections[step] || sections[0]
  const isLast = step >= sections.length - 1

  function openCreate() {
    setEditing(null)
    setValues(form.defaults())
    setFormError('')
    setStep(0)
    setOpen(true)
  }

  function openEdit(row) {
    setEditing(row)
    setValues(form.fromRow(row))
    setFormError('')
    setStep(0)
    setOpen(true)
  }

  function validateStep() {
    const missing = (current.fields || []).filter((field) => {
      if (!field.required) return false
      if (field.type === 'checkbox' || field.type === 'heading') return false
      const v = values[field.name]
      return v === undefined || v === null || String(v).trim() === ''
    })
    if (missing.length) {
      setFormError(`Please complete: ${missing.map((f) => f.label.replace(' *', '')).join(', ')}`)
      return false
    }
    setFormError('')
    return true
  }

  function goNext(e) {
    e.preventDefault()
    if (!validateStep()) return
    setStep((s) => Math.min(s + 1, sections.length - 1))
  }

  function goBack() {
    setFormError('')
    setStep((s) => Math.max(s - 1, 0))
  }

  async function submit(e) {
    e.preventDefault()
    if (!validateStep()) return
    setSaving(true)
    setFormError('')
    try {
      if (editing) await onEdit(editing.id, values)
      else await onCreate(values)
      setOpen(false)
      setSelected([])
      await onRefresh()
    } catch (err) {
      setFormError(err.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="m-0 text-[24px] font-semibold tracking-[-0.02em] text-ink-950">{title}</h1>
            {!loading && (
              <span className="rounded-md bg-mist-200 px-2.5 py-0.5 text-[12.5px] font-medium text-mist-700">{rows.length}</span>
            )}
          </div>
          <p className="mt-1 max-w-3xl text-[13.5px] text-mist-600">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-brand-700"
        >
          <span aria-hidden="true" className="text-[16px] leading-none">+</span>
          {String(addLabel).replace(/^\+\s*/, '')}
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm font-semibold text-warn" role="alert">
          {error}
        </p>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><line x1="16.5" y1="16.5" x2="22" y2="22" />
        </svg>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="h-8 w-full rounded-lg border border-mist-200 bg-white pl-8 pr-3 text-[13px] outline-none transition placeholder:text-mist-500 hover:border-mist-300 focus:border-brand-400 focus:ring-4 focus:ring-brand-400/15"
        />
      </div>
      </div>
      {layout.error && (
        <p className="mb-3 flex items-center justify-between gap-2 rounded-[5px] border border-danger-200 bg-danger-50 px-3 py-2 text-[13px] font-semibold text-warn" role="alert">
          {layout.error}
          <button type="button" className="text-[12.5px] font-semibold text-mist-600 hover:text-ink-950" onClick={layout.clearError}>Dismiss</button>
        </p>
      )}

      {bulkMessage && (
        <p className="mb-3 flex items-center justify-between gap-2 rounded-[5px] border border-mist-200 bg-white px-3 py-2 text-[13px] text-ink-950" role="status">
          {bulkMessage}
          <button type="button" className="text-[12.5px] font-semibold text-mist-600 hover:text-ink-950" onClick={() => setBulkMessage('')}>Dismiss</button>
        </p>
      )}

      {selected.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[5px] border border-brand-100 bg-brand-50 px-3 py-2 text-[13px]">
          <b className="text-navy">{selected.length} selected</b>
          {selected.length === 1 && (
            <button type="button" disabled={bulkBusy} onClick={() => openEdit(selectedRows[0])} className="min-h-8 rounded-lg border border-brand-600 bg-brand-600 px-2.5 text-[12.5px] font-semibold text-white hover:bg-brand-700 disabled:opacity-55">Edit</button>
          )}
          {statusField && (
            <label className="inline-flex items-center gap-1.5">
              <Select
                aria-label={`Set ${statusField.label.toLowerCase()} for selected`}
                className="min-h-8 rounded-lg border border-mist-300 bg-white px-2.5 text-[12.5px] font-semibold text-ink-950"
                value={bulkStatus}
                disabled={bulkBusy}
                onChange={(e) => { setBulkStatus(e.target.value); setStatus(e.target.value) }}
              >
                <option value="">Set {statusField.label.toLowerCase()}…</option>
                {statusField.options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
              </Select>
            </label>
          )}
          <button type="button" disabled={bulkBusy} onClick={exportSelected} className="min-h-8 rounded-lg border border-mist-300 bg-white px-2.5 text-[12.5px] font-semibold text-ink-950 hover:bg-mist-25 disabled:opacity-55">Export CSV</button>
          <button type="button" disabled={bulkBusy} onClick={deleteSelected} className="min-h-8 rounded-lg border border-danger-200 bg-white px-2.5 text-[12.5px] font-semibold text-danger-600 hover:bg-danger-50 disabled:opacity-55">Delete</button>
          <button type="button" disabled={bulkBusy} onClick={() => setSelected([])} className="min-h-8 rounded-lg px-2.5 text-[12.5px] font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-55">Clear</button>
          {bulkBusy && <span className="text-[12.5px] text-mist-600">Working…</span>}
        </div>
      )}

      <div className="overflow-hidden rounded-[5px] border border-mist-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-mist-25">
                <th className="w-10 border-b border-mist-200 px-3 py-2.5">
                  <input
                    type="checkbox"
                    className="h-[18px] w-[18px] cursor-pointer align-middle"
                    aria-label="Select all"
                    checked={allChecked}
                    disabled={loading || shownRows.length === 0}
                    onChange={(e) => setSelected(e.target.checked ? shownRows.map((r) => r.id) : [])}
                  />
                </th>
                {columns.map((col, i) => (
                  <th
                    key={col.key}
                    className="group whitespace-nowrap border-b border-mist-200 px-3 py-2.5 text-[12px] font-semibold text-mist-600"
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      {layout.canEdit && !col.locked && (
                        <span className="-my-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                          <ActionMenu
                            label={`${col.label} column`}
                            items={[
                              { label: 'Move left', hidden: i === 0 || columns[i - 1]?.locked, onClick: () => moveColumn(col.key, -1) },
                              { label: 'Move right', hidden: i === columns.length - 1, onClick: () => moveColumn(col.key, 1) },
                              { label: 'Hide column', onClick: () => toggleColumn(col.key, false) },
                            ]}
                          />
                        </span>
                      )}
                    </span>
                  </th>
                ))}
                {layout.canEdit && (
                  <th className="sticky right-0 z-[1] w-[52px] border-b border-l border-mist-200 bg-mist-25 p-0">
                    <AddColumnButton catalog={allColumns} tabs={columnTabs} keys={layout.keys} onToggle={toggleColumn} />
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={columns.length + (layout.canEdit ? 2 : 1)} className="px-3 py-8"><LogoLoader label="Loading…" /></td>
                </tr>
              )}
              {!loading && shownRows.length === 0 && (
                <tr>
                  <td colSpan={columns.length + (layout.canEdit ? 2 : 1)} className="px-3 py-10 text-center text-sm text-mist-700">{rows.length ? 'No records match this search.' : empty}</td>
                </tr>
              )}
              {!loading && shownRows.map((row) => (
                <tr key={row.id} className={`transition-colors ${selected.includes(row.id) ? 'bg-brand-50' : 'hover:bg-mist-25'}`}>
                  <td className="border-b border-mist-100 px-3 py-3">
                    <input
                      type="checkbox"
                      className="h-[18px] w-[18px] cursor-pointer align-middle"
                      aria-label="Select row"
                      checked={selected.includes(row.id)}
                      onChange={(e) => setSelected((s) => (e.target.checked ? [...s, row.id] : s.filter((id) => id !== row.id)))}
                    />
                  </td>
                  {columns.map((col) => {
                    const tone = toneCell(col.tone ? col.tone(row) : null)
                    return (
                      <td key={col.key} className={`border-b border-mist-100 px-3 py-3 text-[13.5px] text-ink-950 ${col.nowrap ? 'whitespace-nowrap' : ''} ${tone.className}`} style={tone.style}>
                        {(() => {
                          const v = col.render ? col.render(row) : row[col.key]
                          return v === null || v === undefined || v === '' || v === '—' ? <span className="text-mist-300">—</span> : v
                        })()}
                      </td>
                    )
                  })}
                  {layout.canEdit && <td className="sticky right-0 border-b border-l border-mist-100 bg-white" />}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-ink-950/45 px-3 py-4 sm:px-4 sm:py-6">
          <form
            onSubmit={stepped && !isLast ? goNext : submit}
            className="flex h-full w-full flex-col overflow-hidden rounded-none bg-white shadow-xl sm:rounded-none"
          >
            <div className="shrink-0 border-b border-mist-200 px-5 pt-4 pb-0">
              <div className="flex items-start justify-between gap-3 pb-3">
                <div>
                  <h2 className="m-0 text-xl font-bold text-navy">{editing ? 'Edit record' : addLabel}</h2>
                </div>
                <button type="button" className="text-sm font-semibold text-mist-700 hover:text-navy" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>

              {stepped && (
                <div
                  className="grid gap-0"
                  style={{ gridTemplateColumns: `repeat(${sections.length}, minmax(0, 1fr))` }}
                  role="tablist"
                  aria-label="Form steps"
                >
                  {sections.map((section, i) => {
                    const label = (section.title || '').replace(/^\d+\s·\s/, '') || `Step ${i + 1}`
                    const active = i === step
                    const done = i < step
                    const clickable = i <= step
                    return (
                      <button
                        key={section.title || i}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={!clickable}
                        title={label}
                        onClick={() => {
                          if (!clickable) return
                          setFormError('')
                          setStep(i)
                        }}
                        className={`relative flex min-w-0 items-center justify-center gap-2 border-b-2 px-2 py-3 text-left transition sm:justify-start sm:px-3 ${
                          active
                            ? 'border-brand-600 bg-brand-50'
                            : done
                              ? 'border-transparent hover:bg-mist-25'
                              : 'border-transparent opacity-55'
                        } ${clickable ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                      >
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
                            active
                              ? 'bg-brand-600 text-white'
                              : done
                                ? 'bg-brand-50 text-brand-800'
                                : 'bg-mist-100 text-mist-500'
                          }`}
                        >
                          {done ? '✓' : i + 1}
                        </span>
                        <span className="hidden min-w-0 sm:block">
                          <span className={`block truncate text-[12px] font-semibold leading-tight ${active ? 'text-brand-700' : 'text-navy'}`}>
                            {label}
                          </span>
                          <span className="block text-[12px] font-medium text-mist-500">
                            {done ? 'Done' : active ? 'Current' : 'Upcoming'}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                <section className="flex min-h-full flex-col rounded-xl border border-mist-200 bg-mist-25 p-5">
                  {current.title && (
                    <h3 className="mb-1 text-[16px] font-bold text-navy">{current.title}</h3>
                  )}
                  {current.hint && <p className="mb-4 text-[13px] text-mist-700">{current.hint}</p>}
                  {!current.hint && current.title && <div className="mb-4" />}
                  <div className="grid flex-1 content-start gap-3 sm:grid-cols-2">
                    {(current.fields || []).map((field) => (
                      <Field
                        key={field.name}
                        field={field}
                        value={values[field.name]}
                        values={values}
                        setFields={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
                        onChange={(next) => setValues((prev) => ({ ...prev, [field.name]: next }))}
                      />
                    ))}
                  </div>
                </section>
              </div>

              {formError && (
                <p className="shrink-0 px-5 pb-2 text-sm font-semibold text-warn" role="alert">
                  {formError}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-mist-200 bg-white px-5 py-4">
              <button type="button" className="min-h-11 rounded-lg border border-mist-300 px-4 text-sm font-semibold" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <div className="flex flex-wrap gap-2">
                {stepped && step > 0 && (
                  <button type="button" className="min-h-11 rounded-lg border border-mist-300 px-4 text-sm font-semibold" onClick={goBack}>
                    Back
                  </button>
                )}
                {stepped && !isLast ? (
                  <button type="submit" className="min-h-11 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-800">
                    Continue
                  </button>
                ) : (
                  <button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function Field({ field, value, values, setFields, onChange }) {
  if (field.type === 'panel') return <div className="sm:col-span-2">{field.render({ values, setFields })}</div>
  if (field.type === 'heading') {
    return (
      <div className="sm:col-span-2 mt-1 border-t border-mist-200 pt-4 first:mt-0 first:border-t-0 first:pt-0">
        <h4 className="m-0 text-[13px] font-semibold text-brand-700">{field.label}</h4>
        {field.hint && <p className="mt-1 text-[12px] font-normal text-mist-700">{field.hint}</p>}
      </div>
    )
  }

  return (
    <label
      className={`block text-[12.5px] font-semibold text-navy ${field.full ? 'sm:col-span-2' : field.span2 ? 'sm:col-span-2' : ''}`}
    >
      {field.label}
      {field.type === 'select' ? (
        <Select
          className="mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2.5 text-sm font-normal"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          required={field.required}
        >
          {(field.options || []).map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </Select>
      ) : field.type === 'textarea' ? (
        <textarea
          className="mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2.5 text-sm font-normal"
          rows={field.rows || 3}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : field.type === 'checkbox' ? (
        <span className="mt-2 flex items-center gap-2 font-normal">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
          />
          {field.hint || 'Yes'}
        </span>
      ) : (
        <input
          className="mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2.5 text-sm font-normal"
          type={field.type || 'text'}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          required={field.required}
          placeholder={field.placeholder}
          step={field.step}
        />
      )}
    </label>
  )
}

export function useResourceList(loader) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      setRows(await loader())
    } catch (err) {
      setError(err.message || 'Failed to load')
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  return { rows, loading, error, refresh }
}

export function StatusPill({ children, tone = 'gray' }) {
  const tones = {
    green: 'bg-brand-50 text-brand-800',
    amber: 'bg-sun-50 text-sun-700',
    red: 'bg-danger-100 text-danger-700',
    blue: 'bg-info-100 text-info-700',
    gray: 'bg-mist-100 text-mist-800',
    teal: 'bg-brand-50 text-brand-700',
  }
  return (
    <span className={`inline-flex rounded-md px-2.5 py-1 text-[12px] font-semibold ${tones[tone] || tones.gray}`}>
      {children}
    </span>
  )
}

export function emptyToNull(obj, keys = []) {
  const out = { ...obj }
  for (const key of keys) {
    if (out[key] === '') out[key] = null
  }
  return out
}
