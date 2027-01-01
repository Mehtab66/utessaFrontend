import { useEffect, useRef, useState } from 'react'
import Select from './Select'
import LogoLoader from './LogoLoader'
import Icon from './Icon'
import { ActionMenu, Button, ConfirmModal, Field as FormField, Modal, toneCell } from '../../features/crm/ui'
import { AddColumnButton, useTableColumns } from './TableColumns'
import { fullNameError, normalizePersonName, personNameError } from '../validation/personName'
import { formFieldError } from '../validation/contact'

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
  rowFilter,
  beforeStatusChange,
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
  const visibleRows = rowFilter ? rows.filter(rowFilter) : rows
  const shownRows = !needle ? visibleRows : visibleRows.filter((r) => [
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
  async function setStatus(value) {
    const option = statusField.options.find((o) => String(o.value) === value)
    if (!option) return
    if (beforeStatusChange) {
      const ok = await beforeStatusChange(selectedRows, option.value)
      if (!ok) {
        setBulkStatus('')
        return
      }
    }
    runBulk(`Status set to ${option.label}`, (row) => {
      const values = form.fromRow(row)
      Object.keys(values).forEach((k) => { if (k in row && typeof values[k] !== 'boolean') values[k] = row[k] ?? '' })
      values[statusField.key] = option.value
      return onEdit(row.id, values)
    })
  }

  function recordLabel(row) {
    return row.name || [row.firstName, row.lastName].filter(Boolean).join(' ') || row.number || 'this record'
  }

  function deleteSelected() {
    const names = selectedRows.map(recordLabel)
    const label = selectedRows.length === 1
      ? names[0]
      : `${selectedRows.length} records (${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''})`
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return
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
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const savingLock = useRef(false)
  const [step, setStep] = useState(0)
  const [dirty, setDirty] = useState(false) // something was typed: ask before closing
  const [asking, setAsking] = useState(false)
  const [notice, setNotice] = useState(null) // what else happened on save: onCreate/onEdit may return { text, error }
  const formRef = useRef(null)
  const [values, setValues] = useState(() => form.defaults())

  const sections = form.sections
    ? form.sections
    : [{ title: null, fields: form.fields || [] }]
  const stepped = form.stepped !== false && sections.length > 1
  const current = sections[step] || sections[0]
  const isLast = step >= sections.length - 1

  // Each step starts at the top of the window
  useEffect(() => { formRef.current?.parentElement?.scrollTo(0, 0) }, [step])

  function change(patch) {
    setDirty(true)
    setValues((prev) => ({ ...prev, ...patch }))
    setFieldErrors((prev) => {
      const names = Object.keys(patch)
      if (!names.some((name) => prev[name])) return prev
      const next = { ...prev }
      names.forEach((name) => { delete next[name] })
      return next
    })
  }

  function blurName(field, next) {
    if (!field.personName && !field.personFullName) return
    const value = normalizePersonName(next)
    setValues((prev) => ({ ...prev, [field.name]: value }))
    const label = field.label.replace(' *', '')
    const message = field.personFullName
      ? fullNameError(value, { required: Boolean(field.required), label })
      : personNameError(value, { required: Boolean(field.required), label })
    setFieldErrors((prev) => {
      const copy = { ...prev }
      if (message) copy[field.name] = message
      else delete copy[field.name]
      return copy
    })
  }

  function closeForm() {
    if (saving) return
    if (dirty) setAsking(true)
    else setOpen(false)
  }

  function openCreate() {
    setDirty(false)
    setEditing(null)
    setValues(form.defaults())
    setFormError('')
    setFieldErrors({})
    setStep(0)
    setOpen(true)
  }

  function openEdit(row) {
    setDirty(false)
    setEditing(row)
    setValues(form.fromRow(row))
    setFormError('')
    setFieldErrors({})
    setStep(0)
    setOpen(true)
  }

  function validateFields(fields) {
    const nextErrors = {}
    const missing = []
    const normalized = { ...values }
    ;(fields || []).forEach((field) => {
      if (field.type === 'checkbox' || field.type === 'heading' || field.type === 'panel') return
      const raw = values[field.name]
      const empty = raw === undefined || raw === null || String(raw).trim() === ''
      if (field.personName || field.personFullName) {
        const next = normalizePersonName(raw)
        normalized[field.name] = next
        const label = field.label.replace(' *', '')
        const message = field.personFullName
          ? fullNameError(raw, { required: Boolean(field.required), label })
          : personNameError(raw, { required: Boolean(field.required), label })
        if (message) nextErrors[field.name] = message
        return
      }
      if (field.required && empty) {
        missing.push(field)
        nextErrors[field.name] = `Please complete ${field.label.replace(' *', '').toLowerCase()}`
        return
      }
      const format = formFieldError(field, raw, values)
      if (format) nextErrors[field.name] = format
    })
    setValues(normalized)
    setFieldErrors(nextErrors)
    if (missing.length) {
      setFormError(`Please complete: ${missing.map((f) => f.label.replace(' *', '')).join(', ')}`)
      return false
    }
    if (Object.keys(nextErrors).length) {
      setFormError('')
      return false
    }
    setFormError('')
    return true
  }

  function validateStep() {
    return validateFields(current.fields || [])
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
    const allFields = sections.flatMap((section) => section.fields || [])
    if (!validateFields(allFields)) {
      const firstBad = sections.findIndex((section) => (section.fields || []).some((field) => {
        const raw = values[field.name]
        const empty = raw === undefined || raw === null || String(raw).trim() === ''
        if (field.required && empty) return true
        if (field.personName || field.personFullName) {
          const label = field.label.replace(' *', '')
          return Boolean(field.personFullName
            ? fullNameError(raw, { required: Boolean(field.required), label })
            : personNameError(raw, { required: Boolean(field.required), label }))
        }
        return Boolean(formFieldError(field, raw, values))
      }))
      if (firstBad >= 0) setStep(firstBad)
      return
    }
    const payload = { ...values }
    sections.flatMap((section) => section.fields || []).forEach((field) => {
      if (field.personName || field.personFullName) payload[field.name] = normalizePersonName(payload[field.name])
    })
    if (savingLock.current) return
    savingLock.current = true
    setSaving(true)
    setFormError('')
    setNotice(null)
    try {
      const done = editing ? await onEdit(editing.id, payload) : await onCreate(payload)
      setNotice(done?.text ? done : null)
      setOpen(false)
      setSelected([])
      await onRefresh()
    } catch (err) {
      setFormError(err.message || 'Could not save.')
    } finally {
      savingLock.current = false
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="page-title m-0">{title}</h1>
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

      {notice && (
        <p className={`mb-4 flex items-start justify-between gap-3 rounded-[5px] border px-3.5 py-3 text-sm font-semibold ${notice.error ? 'border-danger-200 bg-danger-50 text-warn' : 'border-brand-200 bg-brand-50 text-brand-800'}`} role={notice.error ? 'alert' : 'status'}>
          {notice.text}
          <button type="button" aria-label="Close message" onClick={() => setNotice(null)}><Icon name="x" className="h-4 w-4" /></button>
        </p>
      )}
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

      <Modal
        open={open}
        title={editing ? `Edit ${editing.name || [editing.firstName, editing.lastName].filter(Boolean).join(' ') || 'record'}` : String(addLabel).replace(/^\+\s*/, '')}
        onClose={asking ? () => setAsking(false) : closeForm}
        footer={
          <>
            {formError && <p className="mr-auto max-w-[55%] text-[13px] font-semibold text-warn" role="alert">{formError}</p>}
            {stepped && step > 0 && <Button variant="secondary" onClick={goBack}>Back</Button>}
            <Button variant="secondary" onClick={closeForm}>Cancel</Button>
            <Button onClick={() => formRef.current?.requestSubmit()} disabled={saving}>{stepped && !isLast ? 'Next' : saving ? 'Saving…' : 'Save'}</Button>
          </>
        }
      >
        <form ref={formRef} noValidate onSubmit={stepped && !isLast ? goNext : submit}>
          {stepped && (
            <ol className="m-0 mb-5 flex list-none flex-wrap gap-x-6 gap-y-2 border-b border-mist-200 p-0 pb-4">
              {sections.map((section, i) => (
                <li key={section.title || i}>
                  <button
                    type="button"
                    disabled={i >= step}
                    aria-current={i === step ? 'step' : undefined}
                    onClick={() => { setFormError(''); setStep(i) }}
                    className={`flex items-center gap-2 text-left text-[13px] font-bold ${i === step ? 'text-navy' : i < step ? 'text-brand-700 hover:underline' : 'text-mist-500'}`}
                  >
                    <span className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-2 text-[12px] ${i === step ? 'border-brand-600 bg-brand-600 text-white' : i < step ? 'border-brand-600 text-brand-700' : 'border-mist-300'}`}>
                      {i < step ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} /> : i + 1}
                    </span>
                    {(section.title || '').replace(/^\d+\s·\s/, '') || `Step ${i + 1}`}
                  </button>
                </li>
              ))}
            </ol>
          )}
          {current.hint && <p className="m-0 mb-3 text-[12.5px] text-mist-700">{current.hint}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {(current.fields || []).map((field) => (
              <Field
                key={field.name}
                field={field}
                value={values[field.name]}
                values={values}
                setFields={change}
                onChange={(next) => change({ [field.name]: next })}
                onBlur={(next) => blurName(field, next)}
                error={fieldErrors[field.name]}
              />
            ))}
          </div>
          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>
      </Modal>
      <ConfirmModal
        open={open && asking}
        title="Discard changes?"
        message="What you typed in this window will be lost."
        confirmLabel="Discard changes"
        onClose={() => setAsking(false)}
        onConfirm={() => { setAsking(false); setOpen(false) }}
      />
    </div>
  )
}

/** The same fields as every other form window; the select lists here already have their own empty choice. */
function Field({ field, ...rest }) {
  if (field.type === 'heading') {
    return (
      <div className="mt-2 sm:col-span-2 first:mt-0">
        <h3 className="m-0 text-[12px] font-semibold text-brand-700">{field.label}</h3>
        {field.hint && <p className="m-0 mt-0.5 text-[12.5px] text-mist-700">{field.hint}</p>}
      </div>
    )
  }
  return <FormField field={{ ...field, noEmpty: true, span: field.full || field.span2 ? 2 : field.span }} {...rest} />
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
