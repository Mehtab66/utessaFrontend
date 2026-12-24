import { useEffect, useRef, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { Alert, Button, Field, Modal, Pill, fmtDate } from '../crm/ui'
import { ops } from './opsApi'

/* Shared pieces for the Practice Operations pages. They reuse the app's existing UI kit
   (features/crm/ui) so every new screen looks like the rest of Utessa. */

export const personName = (m) => (m ? `${m.firstName || ''} ${m.lastName || ''}`.trim() : '')

export function daysUntil(date) {
  if (!date) return null
  const d = new Date(`${String(date).slice(0, 10)}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  return Math.round((d - now) / 86400000)
}

/** Tone + label for an expiration or due date. */
export function dueState(date, window = 90) {
  const n = daysUntil(date)
  if (n === null) return null
  if (n < 0) return { tone: 'red', label: `Expired ${Math.abs(n)}d ago`, n }
  if (n <= 30) return { tone: 'red', label: n === 0 ? 'Due today' : `Due in ${n}d`, n }
  if (n <= window) return { tone: 'amber', label: `Due in ${n}d`, n }
  return { tone: 'green', label: 'Current', n }
}

const OPEN_ITEM_TONE = { EXPIRED: 'red', ACTION: 'red', MISSING: 'amber', DUE: 'amber' }
/** Colour of an open compliance item. Same rule as dueState, so a date looks the same everywhere. */
export const openItemTone = (i) => (i.state === 'DUE' && i.days != null && i.days <= 30 ? 'red' : OPEN_ITEM_TONE[i.state] || 'gray')

/* ── Column helpers for tables with practice-chosen columns (shared/ui/TableColumns) ── */

/** A plain text column. */
export const textCol = (key, label, desc, extra = {}) => ({ key, label, desc, type: 'text', tab: 'details', ...extra })

/** A date column that turns yellow when due within 60 days and red in the last 30 days or when expired. */
export function dueCol(key, label, desc, extra = {}) {
  return {
    key,
    label,
    desc: desc || 'Turns yellow 60 days before, red in the last 30 days',
    type: 'date',
    tab: 'details',
    nowrap: true,
    csv: (r) => r[key] || '',
    render: (r) => {
      if (!r[key]) return null
      const st = dueState(r[key], 60)
      return st && st.tone !== 'green' ? `${st.label} · ${fmtDate(r[key])}` : fmtDate(r[key])
    },
    tone: (r) => {
      const st = r[key] ? dueState(r[key], 60) : null
      return st && st.tone !== 'green' ? st.tone : null
    },
    ...extra,
  }
}

/** A plain date column. */
export const dateCol = (key, label, desc, extra = {}) => ({
  key, label, desc, type: 'date', tab: 'details', nowrap: true, csv: (r) => r[key] || '', render: (r) => (r[key] ? fmtDate(r[key]) : null), ...extra,
})

const STATUS_LABEL = { ACTIVE: 'Active', ONBOARDING: 'Onboarding', SUSPENDED: 'Suspended', INACTIVE: 'Inactive' }
const STATUS_TONE = { ACTIVE: 'green', ONBOARDING: 'amber', SUSPENDED: 'red', INACTIVE: 'gray' }

/** Employment status as a coloured cell. */
export const peopleStatusCol = (extra = {}) => ({
  key: 'status', label: 'Status', desc: 'Active, onboarding, suspended or inactive', type: 'status', tab: 'details', nowrap: true,
  csv: (r) => STATUS_LABEL[r.status] || r.status, render: (r) => STATUS_LABEL[r.status] || r.status, tone: (r) => STATUS_TONE[r.status] || 'gray', ...extra,
})

export function DueCell({ date, window, empty = '—' }) {
  if (!date) return <span className="text-mist-300">{empty}</span>
  const st = dueState(date, window)
  return (
    <span className="inline-flex flex-col gap-1">
      <span className="whitespace-nowrap">{fmtDate(date)}</span>
      {st && <Pill tone={st.tone}>{st.label}</Pill>}
    </span>
  )
}

export function fmtSize(bytes) {
  const n = Number(bytes || 0)
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export const today = () => new Date().toLocaleDateString('en-CA') // yyyy-mm-dd in the browser's zone

/** Loads providers + staff once per mount; returns a combined list and a lookup. */
export function usePeople({ providers = true, staff = true } = {}) {
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([
      providers ? ops.providers().catch((e) => { if (e.status !== 403) throw e; return [] }) : Promise.resolve([]),
      staff ? ops.staff().catch((e) => { if (e.status !== 403) throw e; return [] }) : Promise.resolve([]),
    ])
      .then(([p, s]) => {
        if (!alive) return
        const map = new Map()
        ;[...(p || []), ...(s || [])].forEach((m) => map.set(m.id, m))
        setPeople([...map.values()].sort((a, b) => personName(a).localeCompare(personName(b))))
        setError('')
      })
      .catch((e) => alive && setError(e.message || 'Could not load people'))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [providers, staff, tick])
  const byId = Object.fromEntries(people.map((m) => [m.id, m]))
  return { people, byId, loading, error, reload: () => setTick((t) => t + 1) }
}

export function personOptions(list) {
  return list.map((m) => ({ value: m.id, label: `${personName(m)}${m.specialty || m.designation || m.jobTitle ? ` · ${m.specialty || m.designation || m.jobTitle}` : ''}` }))
}

/** Status history (newest first). */
export function HistoryList({ items, empty = 'No history yet.' }) {
  const list = [...(items || [])].reverse()
  if (!list.length) return <p className="m-0 text-[13px] text-mist-500">{empty}</p>
  return (
    <ol className="m-0 list-none space-y-2.5 p-0">
      {list.map((h, i) => (
        <li key={i} className="flex gap-3 text-[13px]">
          <span className="w-24 shrink-0 text-mist-500">{fmtDate(h.date || h.at)}</span>
          <span className="min-w-0">
            {h.status && <b className="font-semibold text-ink-950">{h.status}</b>}
            {h.text && <span className="text-ink-950">{h.text}</span>}
            {h.note && <span className="text-mist-700"> · {h.note}</span>}
            {h.by && <span className="text-mist-500"> · {h.by}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Renders a written document: lines starting with "# " become headings. */
export function DocumentText({ text }) {
  return (
    <div className="space-y-1 text-[13.5px] leading-relaxed text-ink-950">
      {String(text || '').split('\n').map((line, i) => {
        if (line.startsWith('# ')) return <h3 key={i} className="m-0 pt-3 text-[14px] font-semibold text-ink-950">{line.slice(2)}</h3>
        if (!line.trim()) return <div key={i} className="h-1.5" />
        return <p key={i} className="m-0 whitespace-pre-wrap">{line}</p>
      })}
    </div>
  )
}

/** Opens a file: written documents show in a modal, uploads open in a new tab. */
export function useFileViewer() {
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState('')
  async function open(file) {
    setError('')
    if (file.written) {
      try {
        const d = await ops.fileText(file.id)
        setDoc(d)
      } catch (e) {
        setError(e.message)
      }
    } else {
      window.open(ops.fileUrl(file.id), '_blank', 'noopener')
    }
  }
  const node = (
    <Modal
      open={Boolean(doc)}
      title={doc?.name}
      subtitle="Written document"
      size="lg"
      onClose={() => setDoc(null)}
      footer={
        <>
          <a className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-mist-300 bg-white px-3.5 text-[13.5px] font-semibold text-ink-950 hover:bg-mist-25" href={doc ? ops.fileUrl(doc.id, true) : '#'}>
            <Icon name="download" className="h-4 w-4" /> Download
          </a>
          <Button onClick={() => setDoc(null)}>Close</Button>
        </>
      }
    >
      {doc && <DocumentText text={doc.text} />}
    </Modal>
  )
  return { open, node, error }
}

/**
 * Upload dialog: a file picker plus any extra fields (same field config as FormModal).
 * onSubmit(file, values) must return a promise.
 */
export function UploadModal({ open, title, subtitle, fields = [], initial = {}, onSubmit, onClose, submitLabel = 'Upload', multiple = false }) {
  const [files, setFiles] = useState([])
  const [values, setValues] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef(null)
  useEffect(() => {
    if (open) {
      setFiles([])
      setValues(initial || {})
      setError('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  async function submit() {
    if (!files.length) {
      setError('Choose a file.')
      return
    }
    const missing = fields.filter((f) => f.required && (!f.show || f.show(values)) && !String(values[f.name] ?? '').trim())
    if (missing.length) {
      setError(`Please complete: ${missing.map((f) => f.label.replace(' *', '')).join(', ')}`)
      return
    }
    const big = files.find((f) => f.size > 10 * 1024 * 1024)
    if (big) {
      setError(`${big.name} is larger than 10 MB.`)
      return
    }
    setSaving(true)
    setError('')
    try {
      for (const f of files) await onSubmit(f, values)
      onClose()
    } catch (e) {
      setError(e.message || 'Upload failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={title}
      subtitle={subtitle}
      size="md"
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-warn" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>{saving ? 'Uploading…' : submitLabel}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block text-[12.5px] font-semibold text-navy">
          File{multiple ? 's' : ''} *
          <input
            ref={inputRef}
            type="file"
            multiple={multiple}
            onChange={(e) => setFiles([...(e.target.files || [])])}
            className="mt-1 block w-full rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm text-navy file:mr-3 file:rounded-md file:border-0 file:bg-mist-100 file:px-3 file:py-1 file:text-[12.5px] file:font-semibold file:text-ink-950"
          />
          <span className="mt-1 block text-[11.5px] font-normal text-mist-500">PDF, images or office files, up to 10 MB each.</span>
        </label>
        {fields.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.filter((f) => !f.show || f.show(values)).map((f) => (
              <Field key={f.name} field={f} value={values[f.name]} values={values} onChange={(v) => setValues((p) => ({ ...p, [f.name]: v }))} />
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

/** Small text-link style action button used inside tables. */
/**
 * Does any of these values contain the search text? Dates are matched as shown ("Nov 18, 2026")
 * and as written ("2026-11-18"). An empty search matches everything.
 */
export function searchHit(query, values = [], dates = []) {
  const needle = String(query || '').trim().toLowerCase()
  if (!needle) return true
  return [...values, ...dates.filter(Boolean).flatMap((d) => [String(d).slice(0, 10), fmtDate(d)])]
    .some((x) => x != null && x !== '' && String(x).toLowerCase().includes(needle))
}

/**
 * The first column of a tracker row that matches a search, or null. Dates match as shown or as written.
 * File columns and money columns marked sensitive are never searched, so a search can't reveal a hidden amount.
 */
export function trackerRowMatch(fields = [], vals = {}, query) {
  if (!String(query || '').trim()) return null
  return fields.find((f) => {
    const v = vals?.[f.id]
    if (v === undefined || v === null || v === '' || f.type === 'file' || (f.type === 'money' && f.sensitive)) return false
    return f.type === 'date' || f.type === 'expiry' ? searchHit(query, [], [v]) : searchHit(query, [v])
  }) || null
}

/**
 * Does a stored document match a search? Looks at the file name, document type, category, notes, who uploaded it,
 * its expiry status ("expired", "expiring") and its dates (as shown or as written). `extra` adds page-specific text,
 * such as the person's name.
 */
export function fileMatches(f, query, extra = []) {
  const needle = String(query || '').trim().toLowerCase()
  if (!needle) return true
  const days = f.expiresOn ? daysUntil(f.expiresOn) : null
  const status = days == null ? '' : days < 0 ? 'expired' : days <= 90 ? 'expiring soon due' : 'current'
  const dates = [f.expiresOn, f.createdAt].filter(Boolean).flatMap((d) => [String(d).slice(0, 10), fmtDate(d)])
  return [f.name, f.docType, f.category, f.notes, f.uploadedBy, status, ...dates, ...extra]
    .some((x) => x != null && x !== '' && String(x).toLowerCase().includes(needle))
}

/**
 * Header card for the provider, staff and vendor profiles: light teal fading to white from top to bottom (no hard
 * line) with a faint grid that fades out the same way, a square initials badge on the left, then the title, pills,
 * one detail line, and anything on the right (readiness, buttons).
 * badge: optional small mark on the initials square (e.g. the "Fully compliant" shield).
 */
export function ProfileHeader({ initials, photo = null, onPhotoClick = null, photoLabel = 'Change photo', badge = null, title, pills = null, meta = null, metaIcon = null, aside = null }) {
  return (
    <section
      className="relative mb-4 overflow-hidden rounded-[5px] border border-mist-200"
      style={{ background: 'linear-gradient(180deg, var(--color-brand-50) 0%, color-mix(in srgb, var(--color-brand-50) 45%, white) 45%, #fff 100%)' }}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ WebkitMaskImage: 'linear-gradient(180deg, #000 0%, transparent 75%)', maskImage: 'linear-gradient(180deg, #000 0%, transparent 75%)' }}
        aria-hidden="true"
      >
        <defs>
          <pattern id="profile-header-grid" width="46" height="46" patternUnits="userSpaceOnUse">
            <path d="M46 0H0V46" fill="none" stroke="var(--color-brand-100)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#profile-header-grid)" />
      </svg>
      <div className="h-[62px]" aria-hidden="true" />
      <div className="relative -mt-[34px] flex flex-wrap items-end gap-4 px-5 pb-4">
        <div className="relative shrink-0">
          {(() => {
            const pic = photo
              ? <img src={photo} alt="" className="h-[76px] w-[76px] rounded-[14px] border-4 border-white bg-white object-cover" />
              : <div className="flex h-[76px] w-[76px] items-center justify-center rounded-[14px] border-4 border-white bg-brand-600 text-[26px] font-medium text-white">{initials}</div>
            if (!onPhotoClick) return pic
            // Click the picture to change it; a hint shows on hover and keyboard focus
            return (
              <button type="button" onClick={onPhotoClick} title={photoLabel} aria-label={photoLabel} className="group relative block rounded-[14px] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                {pic}
                <span className="absolute inset-1 flex flex-col items-center justify-center gap-0.5 rounded-[10px] bg-ink-950/55 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Icon name="upload" className="h-4 w-4" />{photoLabel}
                </span>
              </button>
            )
          })()}
          {badge}
        </div>
        <div className="min-w-0 flex-1 pb-0.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Weight set inline: the global h1 rule (600) would otherwise win over a class */}
            <h1 className="m-0 text-[21px] tracking-[-0.01em] text-ink-950" style={{ fontWeight: 500 }}>{title}</h1>
            {pills}
          </div>
          {meta && (
            <p className="m-0 mt-1 flex items-center gap-1.5 text-[13.5px] text-mist-600">
              {metaIcon && <Icon name={metaIcon} className="h-3.5 w-3.5 shrink-0 text-mist-500" />}
              <span className="min-w-0 truncate">{meta}</span>
            </p>
          )}
        </div>
        {aside}
      </div>
    </section>
  )
}

/**
 * Search box with grouped results, used on the provider, staff and vendor profiles.
 * results: [{ id, type, label, sub?, where?, icon?, pick }] — `pick` opens the result (the box clears itself).
 * groups:  [[type, title, iconName]] — the order of the groups; iconName is used when a result has no own icon.
 * popover: show the results in a floating list under the box (otherwise they show right below it, in place).
 * children: what shows under the box while nothing is typed (inline mode only). */
export function FindBox({ value, onChange, results, groups, placeholder = 'Search…', popover = false, className = '', children }) {
  const [idx, setIdx] = useState(0)
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const needle = value.trim().toLowerCase()
  const showing = Boolean(needle) && (!popover || open)
  const ordered = groups.flatMap(([type]) => results.filter((r) => r.type === type))
  const active = Math.min(idx, Math.max(ordered.length - 1, 0))

  useEffect(() => {
    if (!popover || !open) return undefined
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [popover, open])

  const pick = (r) => { onChange(''); setOpen(false); r.pick() }
  function onKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(Math.min(active + 1, ordered.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(Math.max(active - 1, 0)) }
    else if (e.key === 'Enter' && ordered[active]) { e.preventDefault(); pick(ordered[active]) }
    else if (e.key === 'Escape') { onChange(''); setOpen(false) }
  }
  const marked = (text) => {
    const s = String(text || '')
    const at = needle ? s.toLowerCase().indexOf(needle) : -1
    if (at < 0) return s
    return <>{s.slice(0, at)}<mark className="rounded-sm bg-sun-100 text-inherit">{s.slice(at, at + needle.length)}</mark>{s.slice(at + needle.length)}</>
  }

  const list = !ordered.length
    ? <p className="m-0 px-3 py-4 text-center text-[13px] text-mist-600">Nothing matches "{value.trim()}".</p>
    : groups.map(([type, title, iconName]) => {
      const rows = ordered.filter((r) => r.type === type)
      if (!rows.length) return null
      return (
        <div key={type} className="mt-1 first:mt-0">
          <p className="m-0 px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-mist-500">{title} · {rows.length}</p>
          {rows.map((r) => {
            const i = ordered.indexOf(r)
            return (
              <button key={r.id} type="button" onClick={() => pick(r)} onMouseEnter={() => setIdx(i)} className={`flex w-full items-start gap-2 rounded-lg px-3 py-1.5 text-left text-[13px] ${i === active ? 'bg-brand-50' : 'hover:bg-mist-25'}`}>
                {r.icon || <Icon name={iconName} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mist-400" />}
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-ink-950 ${type === 'folder' ? 'font-semibold' : ''}`}>{marked(r.label)}</span>
                  {r.sub && <span className="block truncate text-[12px] text-mist-600">{marked(r.sub)}</span>}
                  {r.where && <span className="block truncate text-[11.5px] text-mist-500">in {r.where}</span>}
                </span>
              </button>
            )
          })}
        </div>
      )
    })

  return (
    <div ref={ref} className={`relative ${className}`}>
      <label className={`relative block ${popover ? '' : 'lg:sticky lg:top-0 lg:z-10 lg:bg-white'}`}>
        <span className="sr-only">{placeholder}</span>
        <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500" />
        <input
          type="search"
          value={value}
          onChange={(e) => { onChange(e.target.value); setIdx(0); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          placeholder={placeholder}
          className="h-9 w-full rounded-lg border border-mist-200 bg-white pl-8 pr-8 text-[13px] outline-none transition placeholder:text-mist-500 hover:border-mist-300 focus:border-brand-400 focus:ring-4 focus:ring-brand-400/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button type="button" onClick={() => { onChange(''); setOpen(false) }} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-mist-500 hover:text-ink-950">
            <Icon name="x" className="h-3.5 w-3.5" />
          </button>
        )}
      </label>
      {popover
        ? showing && <div className="menu-panel absolute left-0 right-0 top-full z-40 mt-1 max-h-[440px] overflow-y-auto p-1.5">{list}</div>
        : <div className="mt-2">{needle ? list : children}</div>}
    </div>
  )
}

export function LinkButton({ children, tone = 'brand', ...props }) {
  const cls = tone === 'danger' ? 'text-danger-600 hover:bg-danger-50' : 'text-brand-700 hover:bg-brand-50'
  return (
    <button type="button" className={`rounded-md px-2 py-1 text-[12.5px] font-semibold transition-colors ${cls}`} {...props}>
      {children}
    </button>
  )
}

export function Notice({ children }) {
  return <Alert tone="info">{children}</Alert>
}

/* ── Document vault catalog (categories and document types) ────────────── */
export const DOC_CATALOG = [
  ['Identity and employment eligibility', ['Government photo ID (driver license or passport)', 'I-9 employment eligibility verification', 'W-4 tax withholding']],
  ['Employment', ['Employment contract', 'Offer letter', 'Signed job description', 'Confidentiality agreement', 'Background check result', 'OIG / SAM exclusion check']],
  ['Education and training', ['Diploma or degree', 'Professional school diploma (MD, DO, NP, PA)', 'Residency certificate', 'Fellowship certificate', 'ECFMG certificate', 'Transcript']],
  ['Licenses and certifications', ['License copy', 'License primary-source verification printout', 'Board certificate', 'DEA certificate', 'Life support card (BLS / ACLS / PALS)', 'Specialty or registry certificate']],
  ['Credentialing file', ['Curriculum vitae (CV)', 'Work history and gap explanation', 'Peer references', 'CAQH attestation', 'NPDB query result', 'Malpractice certificate of insurance (COI)', 'Malpractice claims history / loss runs', 'Credentialing attestation and release']],
  ['Hospital privileges', ['Privileges application', 'Hospital privileges letter', 'Delineation of privileges (signed)', 'FPPE / OPPE report', 'Case logs / procedure volume', 'Reappointment application']],
  ['Payer enrollment', ['Payer application', 'Payer approval / welcome letter', 'Payer participation agreement', 'CMS-855I / CMS-855R', 'W-9']],
  ['Health and safety', ['Immunization record', 'TB screening', 'Hepatitis B vaccine or declination', 'Influenza vaccine', 'Respirator fit test']],
  ['Training', ['HIPAA training certificate', 'OSHA / bloodborne pathogens training', 'Compliance training certificate', 'Other training certificate']],
  ['Other', ['Other document']],
]
/** Document types that usually expire (shown with an expiration date field). */
export const EXPIRING_DOCS = new Set([
  'Government photo ID (driver license or passport)', 'OIG / SAM exclusion check', 'License copy', 'Board certificate', 'DEA certificate',
  'Life support card (BLS / ACLS / PALS)', 'Specialty or registry certificate', 'CAQH attestation', 'Malpractice certificate of insurance (COI)',
  'Hospital privileges letter', 'TB screening', 'Influenza vaccine', 'Respirator fit test', 'HIPAA training certificate',
  'OSHA / bloodborne pathogens training', 'Compliance training certificate', 'Other training certificate',
])

const CLINICAL = /clinical|nurs|medical assist|\brn\b|lpn|lvn|tech|provider|physician|therap/i

/** Documents every person should have on file, by role. */
export function requiredDocs(m) {
  const r = ['Government photo ID (driver license or passport)', 'I-9 employment eligibility verification', 'W-4 tax withholding', 'Employment contract', 'Confidentiality agreement', 'Background check result', 'HIPAA training certificate']
  const clinical = m.provider || CLINICAL.test(`${m.category || ''} ${m.designation || ''} ${m.jobTitle || ''}`)
  if (clinical) r.push('Immunization record', 'TB screening', 'Hepatitis B vaccine or declination', 'Life support card (BLS / ACLS / PALS)')
  if (m.licenseNumber || m.provider) r.push('License copy')
  if (m.provider) r.push('Curriculum vitae (CV)', 'Professional school diploma (MD, DO, NP, PA)', 'Work history and gap explanation', 'Peer references', 'NPDB query result', 'Malpractice certificate of insurance (COI)', 'Credentialing attestation and release', 'CAQH attestation')
  if (m.deaNumber) r.push('DEA certificate')
  return r
}

export function categoryOf(docType) {
  const hit = DOC_CATALOG.find(([, types]) => types.includes(docType))
  return hit ? hit[0] : 'Other'
}

/* ── Credential catalog used by the credentials editor ─────────────────── */
export const CREDENTIAL_TYPES = [
  ['State license', ['RN license', 'LPN / LVN license', 'APRN license', 'APRN prescriptive authority', 'PA license', 'Medical license (MD / DO)', 'Physical therapist license', 'Pharmacist license', 'Radiologic technologist license', 'Other license']],
  ['Controlled substances', ['DEA registration', 'State controlled substance registration']],
  ['Board and national certification', ['NP national board certification', 'NCCPA certification (PA-C)', 'NBCRNA certification', 'AMCB certification (CNM)', 'Board certification (additional / subspecialty)', 'Medical assistant certification', 'Phlebotomy certification', 'EKG technician certification', 'Coding certification']],
  ['Specialty nursing certification', ['CCRN', 'PCCN', 'CEN', 'CNOR', 'IV therapy certification']],
  ['Registry', ['Echo registry credential', 'RVT (vascular technology)', 'Nuclear medicine registry', 'ARRT registry']],
  ['Life support', ['BLS', 'ACLS', 'PALS', 'NRP', 'ATLS']],
  ['Enrollment and insurance', ['Malpractice insurance', 'CAQH ProView', 'Medicare PTAN']],
  ['Other', ['Other certification']],
]
