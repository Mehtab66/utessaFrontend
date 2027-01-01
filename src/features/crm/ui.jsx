import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { practiceScope, registerPracticeReset } from '../../shared/auth/practiceSession'
import Icon from '../../shared/ui/Icon'
import { crm, labelOf, toneOf } from './crmApi'
import { workspace } from '../workspace/workspaceApi'
import { canOpen, canOpenPath } from '../../shared/security/roles'
import Select from '../../shared/ui/Select'
import LogoLoader from '../../shared/ui/LogoLoader'
import { AddColumnButton, ColumnMenu, useColumnPicker } from '../../shared/ui/TableColumns'
import { fullNameError, normalizePersonName, personNameError, PERSON_NAME_MAX } from '../../shared/validation/personName'
import { formFieldError } from '../../shared/validation/contact'

/* ═══════════════════════════════════════════════════════════════════════
   Formatting
   ═══════════════════════════════════════════════════════════════════════ */
/** (972) 555-0100 for 10-digit US numbers; anything else is returned as typed. */
export function formatPhone(raw) {
  const d = String(raw || '').replace(/\D/g, '').slice(-10)
  if (d.length !== 10) return raw
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

export function fmtDate(value) {
  if (!value) return '—'
  const d = typeof value === 'string' && value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
export function fmtDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const opts = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric'
  return d.toLocaleString('en-US', opts)
}
export function fmtTime(value) {
  if (!value) return ''
  return new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}
export function fmtMoney(value) {
  const n = Number(value || 0)
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
export function fmtRelative(value) {
  if (!value) return '—'
  const diff = new Date(value).getTime() - Date.now()
  const abs = Math.abs(diff)
  const mins = Math.round(abs / 60000)
  const unit = mins < 60 ? [mins, 'min'] : mins < 1440 ? [Math.round(mins / 60), 'hr'] : [Math.round(mins / 1440), 'day']
  const label = `${unit[0]} ${unit[1]}${unit[0] === 1 ? '' : 's'}`
  if (mins < 1) return 'just now'
  return diff < 0 ? `${label} ago` : `in ${label}`
}
export function ageFrom(dob) {
  if (!dob) return null
  const d = new Date(`${dob}T00:00:00`)
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1
  return age
}
export function initials(name) {
  return (name || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
}
/** datetime-local input value <-> ISO instant */
export function toLocalInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
/** The day on this computer's clock, YYYY-MM-DD. */
export const dayOf = (iso) => toLocalInput(iso).slice(0, 10)
export function fromLocalInput(value) {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}
export function nullify(values) {
  const out = {}
  Object.entries(values).forEach(([k, v]) => {
    if (k.startsWith('__')) return
    out[k] = v === '' ? null : v
  })
  return out
}

/* ═══════════════════════════════════════════════════════════════════════
   Data hooks
   ═══════════════════════════════════════════════════════════════════════ */
export function useAsync(loader, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await loaderRef.current()
      setData(result)
      return result
    } catch (err) {
      setError(err.message || 'Could not load data')
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loading, error, reload, setData }
}

let refsCache = null
let refsPromise = null
let refsPromiseScope = ''

const CRM_PAGE_KEYS = ['crmdash', 'calls', 'patients', 'recalls', 'referrals', 'opportunities', 'appointments', 'crmtasks', 'crmadmin']

/** Can this person read CRM lists (team, referral partners)? The server allows it with any CRM page. */
function usesCrm(user) {
  return CRM_PAGE_KEYS.some((k) => canOpen(user?.role, user?.accessServices, k))
}

function sessionScope(user) {
  const base = practiceScope(user)
  return base ? `${base}:${usesCrm(user) ? 'crm' : 'ws'}` : ''
}

registerPracticeReset(() => {
  refsCache = null
  refsPromise = null
  refsPromiseScope = ''
})

/** Team members + referral partners for selects, cached for the signed-in practice only. */
export function useCrmRefs() {
  const { user } = useAuth()
  const scope = sessionScope(user)
  const [refs, setRefs] = useState(() => (refsCache?.scope === scope ? refsCache : { team: [], partners: [] }))
  const [seenScope, setSeenScope] = useState(scope)
  if (seenScope !== scope) {
    setSeenScope(scope)
    setRefs(refsCache?.scope === scope ? refsCache : { team: [], partners: [] })
  }

  const scopeRef = useRef(scope)
  scopeRef.current = scope

  const load = useCallback(async (force = false) => {
    if (!scope) return { team: [], partners: [] }
    if (refsCache?.scope === scope && !force) {
      if (scopeRef.current === scope) setRefs(refsCache)
      return refsCache
    }
    let promise = refsPromise
    if (!promise || refsPromiseScope !== scope || force) {
      const requested = scope
      refsPromiseScope = requested
      // People without CRM access get the team from the always-on workspace and no partner list,
      // so a form on e.g. Inventory never asks the server for CRM data the role can't read.
      const crmOk = requested.endsWith(':crm')
      promise = Promise.all([
        (crmOk ? crm.team() : workspace.team()).catch(() => []),
        crmOk ? crm.partners().catch(() => []) : Promise.resolve([]),
      ])
        .then(([team, partners]) => ({
          scope: requested,
          team: Array.isArray(team) ? team : [],
          partners: Array.isArray(partners) ? partners : [],
        }))
        .finally(() => {
          if (refsPromise === promise) refsPromise = null
        })
      refsPromise = promise
    }
    const result = await promise
    if (!result || result.scope !== scope || scopeRef.current !== scope) return { team: [], partners: [] }
    if (refsPromiseScope === scope) refsCache = result
    setRefs(result)
    return result
  }, [scope])

  useEffect(() => {
    load()
  }, [load])

  return { team: refs.team || [], partners: refs.partners || [], refreshRefs: () => load(true) }
}

export function useToast() {
  const [toast, setToast] = useState(null)
  const timer = useRef(null)
  const show = useCallback((message, tone = 'ok', ms = 3200) => {
    setToast({ message, tone })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), ms)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const node = toast ? (
    <div
      role="status"
      className={`fixed bottom-6 right-6 z-[70] max-w-sm rounded-xl px-4 py-3 text-sm font-semibold shadow-xl ${
        toast.tone === 'error' ? 'bg-danger-700 text-white' : 'bg-ink-950 text-white'
      }`}
    >
      {toast.message}
    </div>
  ) : null
  return [node, show]
}

export function useDebounced(value, delay = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}

/* ═══════════════════════════════════════════════════════════════════════
   Primitives
   ═══════════════════════════════════════════════════════════════════════ */
const TONES = {
  green: 'bg-brand-50 text-brand-800',
  amber: 'bg-sun-50 text-sun-700',
  red: 'bg-danger-100 text-danger-700',
  blue: 'bg-info-100 text-info-700',
  gray: 'bg-mist-100 text-mist-800',
  teal: 'bg-brand-50 text-brand-700',
  ink: 'bg-iris-100 text-iris-700',
}
const DOTS = {
  green: 'bg-brand-800',
  amber: 'bg-sun-600',
  red: 'bg-danger-600',
  blue: 'bg-info-700',
  gray: 'bg-mist-400',
  teal: 'bg-brand-600',
  ink: 'bg-iris-700',
}

/** className + style for a fully coloured table cell in this tone (same look as DataTable's toneList cells). */
export function toneCell(tone) {
  if (!tone) return { className: '', style: undefined }
  return { className: `tone-cell ${TONES[tone] || TONES.gray}`, style: { '--tone-accent': ACCENTS[tone] || ACCENTS.gray } }
}

// Accent strip colour for fully coloured table cells (matches DOTS).
const ACCENTS = {
  green: 'var(--color-brand-800)',
  amber: 'var(--color-sun-600)',
  red: 'var(--color-danger-600)',
  blue: 'var(--color-info-700)',
  gray: 'var(--color-mist-400)',
  teal: 'var(--color-brand-600)',
  ink: 'var(--color-iris-700)',
}

export function Pill({ tone = 'gray', children, dot = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-semibold ${TONES[tone] || TONES.gray} ${className}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOTS[tone] || DOTS.gray}`} />}
      {children}
    </span>
  )
}

export function EnumPill({ list, value, dot = true }) {
  if (!value) return <span className="text-mist-500">—</span>
  return <Pill tone={toneOf(list, value)} dot={dot}>{labelOf(list, value)}</Pill>
}

export function Dot({ tone = 'teal' }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${DOTS[tone] || DOTS.teal}`} />
}

const BTN = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 border border-brand-600',
  secondary: 'bg-white text-ink-950 border border-mist-300 hover:bg-mist-25',
  ghost: 'bg-transparent text-brand-700 border border-transparent hover:bg-brand-50',
  danger: 'bg-white text-danger-600 border border-danger-200 hover:bg-danger-50',
  dark: 'bg-ink-950 text-white border border-ink-950 hover:bg-ink-800',
}
export function Button({ variant = 'primary', size = 'md', className = '', children, ...props }) {
  const sizes = { sm: 'min-h-8 px-2.5 text-[12.5px]', md: 'min-h-9 px-3.5 text-[13.5px]', lg: 'min-h-10 px-5 text-sm' }
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-55 ${sizes[size]} ${BTN[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

/**
 * A link to another page that follows role access. When the role can't open the target it shows
 * the plain text (fallback="text", for names in tables) or nothing at all (fallback="hide", for
 * buttons and "Open …" links), so nobody clicks into a page that would refuse them.
 */
export function AppLink({ to, fallback = 'text', children, className = '', ...props }) {
  const { user } = useAuth()
  if (canOpenPath(user?.role, user?.accessServices, to)) {
    return <Link to={to} className={className} {...props}>{children}</Link>
  }
  if (fallback === 'hide') return null
  // Same look minus the link colour and hover, so it reads as plain text
  const plain = className.split(/\s+/).filter((c) => c && !/^(text-brand-\d+|hover:.+|underline)$/.test(c)).join(' ')
  return <span className={plain || undefined}>{children}</span>
}

/** "From referral: Dr. Patel's office" on a lead or patient, opens the referral. */
export function FromReferral({ referral, className = '' }) {
  if (!referral) return null
  return (
    <AppLink to={`/app/crm/referrals/${referral.id}`} onClick={(e) => e.stopPropagation()} className={`font-medium text-brand-700 hover:underline ${className}`}>
      From referral{referral.from ? `: ${referral.from}` : ''}
    </AppLink>
  )
}

/** Can the signed-in person open this /app URL? For buttons that navigate. */
export function useCanOpen() {
  const { user } = useAuth()
  return (to) => canOpenPath(user?.role, user?.accessServices, to)
}

/*
 * Page title row. The module name is already in the navigation above, so the small
 * label over the title is opt-in (pass `eyebrow`). `count` shows a chip like "12 open".
 */
export function PageHeader({ eyebrow, title, subtitle, actions, count }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[13px] font-semibold text-brand-700">{eyebrow}</p>}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="page-title m-0">{title}</h1>
          {count != null && count !== '' && (
            <span className="rounded-md bg-mist-200 px-2.5 py-0.5 text-[12.5px] font-medium text-mist-700">{count}</span>
          )}
        </div>
        {subtitle && <p className="mt-1 max-w-3xl text-[13.5px] text-mist-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className = '', bodyClassName = '', subtitle }) {
  return (
    <section className={`min-w-0 rounded-[5px] border border-mist-200 bg-white ${className}`}>
      {(title || actions) && (
        <div className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3.5${children === undefined ? '' : ' border-b border-mist-200'}`}>
          <div className="min-w-0">
            {title && <h2 className="m-0 text-[15px] font-semibold text-ink-950">{title}</h2>}
            {subtitle && <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {/* Default padding unless the caller sets its own all-round padding (with both, "p-5" wins over "p-0").
          One-side classes such as "pt-2" or "py-8" still sit on top of the default, as before. */}
      {children !== undefined && <div className={`${/(^|\s)p-/.test(bodyClassName) ? '' : 'p-5'} ${bodyClassName}`}>{children}</div>}
    </section>
  )
}

/* Note under a KPI takes the meaning color of its tone (teal = normal, red = needs action …) */
const KPI_NOTE = {
  teal: 'text-brand-700',
  green: 'text-success-600',
  amber: 'text-sun-600',
  red: 'text-danger-600',
  blue: 'text-info-600',
  ink: 'text-iris-600',
  gray: 'text-mist-600',
}

export function Kpi({ label, value, hint, tone = 'teal', onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group rounded-[5px] border border-mist-200 bg-white px-5 py-4 text-left ${
        onClick ? 'transition-colors hover:border-brand-300 focus-visible:outline-2 focus-visible:outline-brand-500' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-mist-600">{label}</span>
        {onClick && <Icon name="arrowRight" className="h-3.5 w-3.5 text-mist-300 transition-colors group-hover:text-brand-600" />}
      </div>
      <div className="mt-1.5 font-mono text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink-950">{value ?? '—'}</div>
      {hint && <div className={`mt-1 text-[12.5px] font-medium ${KPI_NOTE[tone] || KPI_NOTE.teal}`}>{hint}</div>}
    </Tag>
  )
}

export function Alert({ tone = 'error', children }) {
  if (!children) return null
  const cls = tone === 'error'
    ? 'border-danger-200 bg-danger-50 text-danger-600'
    : tone === 'warn'
      ? 'border-sun-100 bg-sun-50 text-sun-700'
      : 'border-brand-100 bg-brand-50 text-brand-800'
  return <div role="alert" className={`mb-4 rounded-lg border px-3.5 py-3 text-sm font-medium ${cls}`}>{children}</div>
}

export function Empty({ title = 'Nothing here yet', children, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[5px] border border-dashed border-mist-200 bg-mist-25 px-4 py-10 text-center">
      <p className="m-0 text-sm font-semibold text-navy">{title}</p>
      {children && <p className="m-0 mt-1 max-w-md text-[13px] text-mist-700">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function Loading({ label = 'Loading…' }) {
  return <LogoLoader label={label} className="px-1 py-8" />
}

const AVATAR_TONES = {
  teal: 'bg-brand-100 text-brand-800',
  blue: 'bg-info-100 text-info-700',
  ink: 'bg-iris-100 text-iris-700',
  sun: 'bg-sun-100 text-sun-700',
  green: 'bg-success-100 text-success-700',
}
const AVATAR_CYCLE = ['teal', 'ink', 'sun', 'green', 'blue']

export function Avatar({ name, size = 'md', tone }) {
  const sizes = { sm: 'h-7 w-7 text-[11px]', md: 'h-9 w-9 text-[12px]', lg: 'h-14 w-14 text-[18px]' }
  const key = tone || AVATAR_CYCLE[[...String(name || '?')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATAR_CYCLE.length]
  const bg = AVATAR_TONES[key] || AVATAR_TONES.teal
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sizes[size]} ${bg}`}>
      {initials(name)}
    </span>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1 border-b border-mist-200" role="tablist">
      {tabs.map((t) => {
        const active = t.value === value
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={`relative px-3.5 pb-2.5 pt-2 text-[13px] font-medium transition-colors ${active ? 'font-semibold text-ink-950' : 'text-mist-600 hover:text-ink-950'}`}
          >
            {t.label}
            {t.count != null && (
              <span className={`ml-1.5 rounded-md px-1.5 py-0.5 text-[11px] ${active ? 'bg-brand-50 text-brand-700' : 'bg-mist-200 text-mist-600'}`}>
                {t.count}
              </span>
            )}
            {active && <span className="tab-line" />}
          </button>
        )
      })}
    </div>
  )
}

export function Segmented({ options, value, onChange }) {
  return (
    <div className="inline-flex rounded-lg bg-mist-200 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition ${
            value === o.value ? 'bg-white text-ink-950 shadow-[0_1px_2px_rgba(17,20,58,0.1)]' : 'text-mist-600 hover:text-ink-950'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Toolbar & filters
   ═══════════════════════════════════════════════════════════════════════ */
export function Toolbar({ children, right }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-1 flex-wrap items-center gap-2">{children}</div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <div className={`relative min-w-[200px] flex-1 sm:max-w-xs ${className}`}>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="7" /><line x1="16.5" y1="16.5" x2="22" y2="22" />
      </svg>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-8 w-full rounded-lg border border-mist-200 bg-white pl-8 pr-3 text-[13px] outline-none transition placeholder:text-mist-500 hover:border-mist-300 focus:border-brand-400 focus:ring-4 focus:ring-brand-400/15"
      />
    </div>
  )
}

/* Options may carry a `count`, shown on the right in the open list (allCount does the same for the "All" choice). */
export function FilterSelect({ value, onChange, options, allLabel = 'All', label, allCount }) {
  const isAll = value === 'ALL' || value === '' || value == null
  const filtering = allLabel != null && !isAll
  const current = isAll ? allLabel : (options.find((o) => String(o.value) === String(value))?.label ?? value)
  const showValue = !isAll || allLabel == null || !label
  return (
    <label
      className={`relative inline-flex h-8 max-w-[260px] cursor-pointer items-center gap-1 rounded-lg border px-3 text-[12.5px] transition-colors focus-within:ring-4 focus-within:ring-brand-400/15 ${
        filtering
          ? 'border-brand-200 bg-brand-50 text-brand-800'
          : isAll && allLabel != null
            ? 'border-dashed border-mist-300 bg-white text-mist-700 hover:border-mist-400 hover:text-ink-950'
            : 'border-mist-200 bg-white text-ink-950 hover:border-mist-300'
      }`}
    >
      {label && <span className="shrink-0 font-medium">{label}{showValue ? ':' : ''}</span>}
      {showValue && <span className="truncate font-semibold">{current}</span>}
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label || allLabel || 'Filter'}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
      >
        {allLabel != null && <option value="ALL" data-count={allCount}>{allLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} data-count={o.count}>{o.label}</option>
        ))}
      </Select>
    </label>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Table
   ═══════════════════════════════════════════════════════════════════════ */
/* `totals` (optional) adds a totals row at the bottom: { [columnKey]: value }. It sums every row, not just the current page. */
/**
 * Table with sorting and paging. Pass tableKey (plus a column catalog with tab/desc/type on each
 * column, and defaultColumns) to let owners and admins add, remove and move columns for the practice.
 *
 * Row actions: pass `actions={(rows) => [...]}` instead of buttons in a column. Each row gets a checkbox
 * on the left; ticking rows shows a bar with the actions for the ticked rows (like Providers).
 * An action: { label, onClick, tone?: 'primary' | 'danger', href?, download?, disabled?, confirm?: { title, message, confirmLabel } }.
 * With `confirm`, the bar asks first and then awaits onClick. Return [] or skip actions that don't apply.
 */
export function DataTable({ columns: pageColumns, rows, loading, empty = 'No records yet.', onRowClick, selectable: selectableProp, selected: selectedProp = [], onSelect: onSelectProp, pageSize = 25, totals, tableKey, defaultColumns, columnTabs, columnInfo, actions }) {
  // With `actions` and no outside selection, the table keeps track of the ticked rows itself
  const [ownSelected, setOwnSelected] = useState([])
  const selfSelect = Boolean(actions) && !onSelectProp
  const selectable = selectableProp || Boolean(actions)
  const selected = selfSelect ? ownSelected : selectedProp
  const onSelect = selfSelect ? setOwnSelected : onSelectProp
  // Rows that leave the table (deleted, filtered out) are unticked, so an action never touches a row you can't see
  useEffect(() => {
    if (selfSelect) setOwnSelected((sel) => (sel.some((id) => !rows.some((r) => r.id === id)) ? sel.filter((id) => rows.some((r) => r.id === id)) : sel))
  }, [rows, selfSelect])
  const selectedRows = actions ? rows.filter((r) => selected.includes(r.id)) : []

  // columnInfo = { key: [type, description] } fills in the small icon and grey line in the + list
  const catalog = columnInfo
    ? pageColumns.map((c) => (columnInfo[c.key] && !c.desc ? { ...c, type: c.type || columnInfo[c.key][0], desc: columnInfo[c.key][1] } : c))
    : pageColumns
  const picker = useColumnPicker({ tableKey, catalog, defaultColumns })
  const columns = picker.columns
  const extra = (selectable ? 1 : 0) + (picker.canEdit ? 1 : 0)
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState(null)
  useEffect(() => setPage(0), [rows])

  const sorted = useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.key === sort.key)
    const get = col?.sortValue || ((r) => r[sort.key])
    return [...rows].sort((a, b) => {
      const va = get(a) ?? ''
      const vb = get(b) ?? ''
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))
      return sort.dir === 'asc' ? cmp : -cmp
    })
  }, [rows, sort, columns])

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const visible = sorted.slice(page * pageSize, page * pageSize + pageSize)
  const allChecked = selectable && visible.length > 0 && visible.every((r) => selected.includes(r.id))

  return (
    <>
    {actions && selectedRows.length > 0 && (
      <SelectionBar rows={selectedRows} actions={actions(selectedRows).filter(Boolean)} onClear={() => onSelect([])} />
    )}
    <div className="overflow-hidden rounded-[5px] border border-mist-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-mist-25">
              {selectable && (
                <th className="w-10 border-b border-mist-200 px-3 py-2.5">
                  <input
                    type="checkbox"
                    className="h-[18px] w-[18px] cursor-pointer align-middle"
                    aria-label="Select all on page"
                    checked={allChecked}
                    onChange={(e) => {
                      const ids = visible.map((r) => r.id)
                      onSelect(e.target.checked ? [...new Set([...selected, ...ids])] : selected.filter((id) => !ids.includes(id)))
                    }}
                  />
                </th>
              )}
              {columns.map((col, i) => (
                <th
                  key={col.key}
                  className={`group whitespace-nowrap border-b border-mist-200 px-3 py-2.5 text-[12px] font-semibold text-mist-600 ${col.align === 'right' ? 'text-right' : ''}`}
                >
                  <span className="inline-flex items-center gap-1">
                  {col.sortable === false ? col.label : (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 hover:text-ink-950"
                      onClick={() => setSort((s) => (s?.key === col.key ? { key: col.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: col.key, dir: 'asc' }))}
                    >
                      {col.label}
                      {sort?.key === col.key && <Icon name={sort.dir === 'asc' ? 'chevronUp' : 'chevronDown'} className="h-3 w-3" strokeWidth={2.4} />}
                    </button>
                  )}
                  {picker.canEdit && !col.locked && <ColumnMenu picker={picker} col={col} index={i} ActionMenu={ActionMenu} />}
                  </span>
                </th>
              ))}
              {picker.canEdit && (
                <th className="sticky right-0 z-[1] w-[52px] border-b border-l border-mist-200 bg-mist-25 p-0">
                  <AddColumnButton catalog={catalog} tabs={columnTabs || [{ key: 'details', label: 'Columns' }]} keys={picker.keys} onToggle={picker.toggle} />
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={columns.length + extra} className="px-3"><Loading /></td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={columns.length + extra} className="px-3 py-10 text-center text-sm text-mist-700">{empty}</td></tr>
            )}
            {!loading && visible.map((row) => (
              <tr
                key={row.id}
                className={`transition hover:bg-mist-25 ${onRowClick ? 'cursor-pointer' : ''} ${selected.includes(row.id) ? 'bg-brand-50' : ''}`}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {selectable && (
                  <td className="border-b border-mist-200 px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="h-[18px] w-[18px] cursor-pointer align-middle"
                      aria-label="Select row"
                      checked={selected.includes(row.id)}
                      onChange={(e) => onSelect(e.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))}
                    />
                  </td>
                )}
                {columns.map((col) => {
                  const tone = col.tone ? col.tone(row) : col.toneList && row[col.key] ? toneOf(col.toneList, row[col.key]) || 'gray' : null
                  return (
                  <td
                    key={col.key}
                    className={`border-b border-mist-100 px-3 py-3 text-[13.5px] text-ink-950 ${col.align === 'right' ? 'text-right' : ''} ${col.nowrap ? 'whitespace-nowrap' : ''} ${tone ? `tone-cell ${TONES[tone] || TONES.gray}` : ''}`}
                    style={tone ? { '--tone-accent': ACCENTS[tone] || ACCENTS.gray } : undefined}
                  >
                    {(() => {
                      const v = col.render ? col.render(row) : row[col.key]
                      return v === null || v === undefined || v === '' || v === '—' ? <span className="text-mist-300">—</span> : v
                    })()}
                  </td>
                  )
                })}
                {picker.canEdit && <td className="sticky right-0 border-b border-l border-mist-100 bg-white" />}
              </tr>
            ))}
          </tbody>
          {totals && !loading && rows.length > 0 && (
            <tfoot>
              <tr className="bg-mist-50">
                {selectable && <td className="border-t-2 border-mist-200 px-3 py-3" />}
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`border-t-2 border-mist-200 px-3 py-3 text-[13.5px] font-semibold text-ink-950 ${col.align === 'right' ? 'text-right' : ''}`}
                  >
                    {totals[col.key] ?? ''}
                  </td>
                ))}
                {picker.canEdit && <td className="border-t-2 border-mist-200" />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {!loading && rows.length > pageSize && (
        <div className="flex items-center justify-between border-t border-mist-200 px-3 py-2 text-[12.5px] text-mist-700">
          <span>
            {page * pageSize + 1}–{Math.min(rows.length, (page + 1) * pageSize)} of {rows.length}
          </span>
          <div className="flex gap-1.5">
            <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button size="sm" variant="secondary" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
    </>
  )
}

/** Bar above a table with the actions for the ticked rows (see DataTable `actions`). */
function SelectionBar({ rows, actions, onClear }) {
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState(false)
  async function run(a) {
    setBusy(true)
    try {
      await a.onClick(rows)
      onClear()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[5px] border border-brand-100 bg-brand-50 px-3 py-2 text-[13px]">
      <b className="text-navy">{rows.length} selected</b>
      {actions.map((a) => (a.href ? (
        <a
          key={a.label}
          href={a.href}
          download={a.download}
          target={a.download ? undefined : '_blank'}
          rel="noopener noreferrer"
          className="inline-flex min-h-8 items-center rounded-[5px] border border-mist-300 bg-white px-2.5 text-[12.5px] font-semibold text-ink-950 hover:bg-mist-25"
        >
          {a.label}
        </a>
      ) : (
        <Button
          key={a.label}
          size="sm"
          variant={a.tone === 'danger' ? 'danger' : a.tone === 'primary' ? 'primary' : 'secondary'}
          disabled={busy || a.disabled}
          onClick={() => (a.confirm ? setAsking(a) : run(a))}
        >
          {a.label}
        </Button>
      )))}
      <Button size="sm" variant="ghost" disabled={busy} onClick={onClear}>Clear</Button>
      {busy && <span className="text-[12.5px] text-mist-600">Working…</span>}
      <ConfirmModal
        open={Boolean(asking)}
        title={asking?.confirm?.title}
        message={asking?.confirm?.message}
        confirmLabel={asking?.confirm?.confirmLabel || asking?.label}
        danger={asking?.tone === 'danger'}
        onClose={() => setAsking(null)}
        onConfirm={async () => {
          const a = asking
          await run(a)
          setAsking(null)
        }}
      />
    </div>
  )
}

/** Runs fn on each row one after another; returns how many worked and the first error message. */
export async function eachRow(rows, fn) {
  let ok = 0
  let error = ''
  for (const r of rows) {
    try {
      await fn(r)
      ok += 1
    } catch (e) {
      error = error || e.message || 'Something went wrong'
    }
  }
  return { ok, failed: rows.length - ok, error }
}

/**
 * The usual Delete action for a table's selection bar: asks first, deletes each ticked row, then
 * hands the result to `after` (show a message, reload). one / many name the records, e.g. 'invoice' / 'invoices'.
 */
export function deleteAction(rows, { one, many, message, remove, after }) {
  return {
    label: 'Delete',
    tone: 'danger',
    confirm: { title: rows.length === 1 ? `Delete ${one}?` : `Delete ${rows.length} ${many}?`, message },
    onClick: async () => after(await eachRow(rows, remove)),
  }
}

/** Plain-English result of a bulk action, e.g. "3 deleted" or "2 of 3 deleted · Not allowed". */
export function bulkResult(verb, { ok, failed, error }) {
  return failed ? `${ok} of ${ok + failed} ${verb} · ${error}` : `${ok} ${verb}`
}

/*
 * Right-side panel (same style as the AI assistant panel). It sits below pop-up windows (z-50),
 * so confirmations open on top of it.
 */
export function SidePanel({ open, title, subtitle, onClose, footer, children, escapeEnabled = true, width = 'w-[560px]' }) {
  useEffect(() => {
    if (!open || !escapeEnabled) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, escapeEnabled, onClose])
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-[44] bg-ink-950/10 transition-opacity duration-200 ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        aria-hidden={!open}
        className={`fixed bottom-3 right-3 top-3 z-[45] flex ${width} max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[5px] border border-mist-200 bg-white shadow-[0_24px_60px_-20px_rgba(17,20,58,0.35)] transition-transform duration-200 ${
          open ? 'translate-x-0' : 'pointer-events-none translate-x-[110%]'
        }`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-mist-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="m-0 text-lg font-semibold text-ink-950">{title}</h2>
            {subtitle && <div className="m-0 mt-0.5 text-[13px] text-mist-700">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-mist-700 hover:bg-mist-50 hover:text-navy" aria-label="Close">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{open && children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-mist-200 bg-white px-5 py-3">{footer}</div>}
      </aside>
    </>
  )
}

/**
 * "⋯" button that opens a small menu of row actions. items: [{ label, onClick, danger, hidden }].
 * The menu is fixed-positioned so a table's scroll box can't clip it.
 */
export function ActionMenu({ items, label = 'More actions' }) {
  const [pos, setPos] = useState(null)
  const btn = useRef(null)
  const menu = useRef(null)
  const shown = items.filter((i) => i && !i.hidden)
  useEffect(() => {
    if (!pos) return undefined
    const close = (e) => {
      if (menu.current?.contains(e.target) || btn.current?.contains(e.target)) return
      setPos(null)
    }
    const onKey = (e) => e.key === 'Escape' && setPos(null)
    const onScroll = () => setPos(null)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [pos])
  if (!shown.length) return null
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!pos}
        onClick={() => {
          if (pos) return setPos(null)
          const r = btn.current.getBoundingClientRect()
          const h = shown.length * 37 + 12
          setPos({ right: window.innerWidth - r.right, top: r.bottom + h + 8 > window.innerHeight ? r.top - h - 4 : r.bottom + 4 })
        }}
        className="flex h-7 w-7 items-center justify-center rounded-[5px] text-mist-500 hover:bg-mist-100 hover:text-ink-950"
      >
        <Icon name="more" className="h-4 w-4" strokeWidth={3} />
      </button>
      {pos && (
        <div ref={menu} role="menu" className="menu-surface fixed z-[46] w-52" style={{ top: pos.top, right: pos.right }}>
          {shown.map((i) => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              className={`menu-item text-left text-[13.5px] ${i.danger ? 'text-danger-600' : 'text-ink-950'}`}
              onClick={() => { setPos(null); i.onClick() }}
            >
              {i.label}
            </button>
          ))}
        </div>
      )}
    </span>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Modal + config-driven form
   ═══════════════════════════════════════════════════════════════════════ */
export function Modal({ open, title, subtitle, onClose, children, footer, size = 'lg' }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink-950/45 px-3 py-6 sm:py-10" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" className={`flex max-h-[calc(100vh-48px)] w-full ${widths[size]} flex-col overflow-hidden rounded-[5px] border border-mist-200 bg-white shadow-[0_24px_48px_-16px_rgba(17,20,58,0.28)]`}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-mist-200 px-5 py-4">
          <div>
            <h2 className="m-0 text-lg font-semibold text-ink-950">{title}</h2>
            {subtitle && <div className="m-0 mt-0.5 text-[13px] text-mist-700">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm font-semibold text-mist-700 hover:bg-mist-50 hover:text-navy" aria-label="Close">
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-mist-200 bg-white px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

/**
 * Config-driven form in a modal.
 * sections: [{ title, hint, fields: [{ name, label, type, required, options, span, placeholder, hint, show(values) }] }]
 * Field types: text, email, tel, number, date, datetime, textarea, select, checkbox, file, patient, member, partner, heading, info
 */
export function FormModal({ open, title, subtitle, sections, initial, onSubmit, onClose, submitLabel = 'Save', size = 'lg', extraFooter }) {
  const [values, setValues] = useState(initial || {})
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [asking, setAsking] = useState(false)
  const submitting = useRef(false)
  const { team, partners } = useCrmRefs()

  useEffect(() => {
    if (open) {
      setValues(initial || {})
      setError('')
      setFieldErrors({})
      setDirty(false)
      setAsking(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (name, v) => {
    setDirty(true)
    setValues((prev) => ({ ...prev, [name]: v }))
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  function requestClose() {
    if (saving) return
    if (dirty) setAsking(true)
    else onClose()
  }

  const blurName = (field, next) => {
    if (!field.personName && !field.personFullName) return
    const value = next ?? values[field.name]
    setValues((prev) => ({ ...prev, [field.name]: field.personName || field.personFullName ? normalizePersonName(value) : value }))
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

  async function run(fn) {
    setSaving(true)
    setError('')
    try {
      await fn(values)
    } catch (err) {
      setError(err.message || 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  async function submit(e) {
    e?.preventDefault()
    const visible = sections
      .flatMap((s) => s.fields)
      .filter((f) => !f.show || f.show(values))
    const nextErrors = {}
    const normalized = { ...values }
    visible.forEach((f) => {
      const raw = values[f.name]
      const empty = raw === undefined || raw === null || String(raw).trim() === ''
      if (f.personName) {
        const next = normalizePersonName(raw)
        normalized[f.name] = next
        const message = personNameError(raw, { required: Boolean(f.required), label: f.label.replace(' *', '') })
        if (message) nextErrors[f.name] = message
        return
      }
      if (f.personFullName) {
        const next = normalizePersonName(raw)
        normalized[f.name] = next
        const message = fullNameError(raw, { required: Boolean(f.required), label: f.label.replace(' *', '') })
        if (message) nextErrors[f.name] = message
        return
      }
      if (f.required && empty) {
        nextErrors[f.name] = `Please complete ${f.label.replace(' *', '').toLowerCase()}`
        return
      }
      const format = formFieldError(f, raw, values)
      if (format) nextErrors[f.name] = format
    })
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors)
      setError('')
      return
    }
    setValues(normalized)
    setFieldErrors({})
    // Instant lock: a double-click or Enter + click must never save the same record twice.
    if (submitting.current) return
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      await onSubmit(normalized, setValues)
    } catch (err) {
      setError(err.message || 'Could not save.')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        title={title}
        subtitle={subtitle}
        onClose={asking ? () => setAsking(false) : requestClose}
        size={size}
        footer={
          <>
            {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-warn" role="alert">{error}</p>}
            {typeof extraFooter === 'function' ? extraFooter(values, run, saving) : extraFooter}
            <Button variant="secondary" onClick={requestClose}>Cancel</Button>
            <Button onClick={submit} disabled={saving}>{saving ? 'Saving…' : submitLabel}</Button>
          </>
        }
      >
        <form noValidate onSubmit={submit} className="space-y-5">
          {sections.map((section, i) => {
            const fields = section.fields.filter((f) => !f.show || f.show(values))
            if (!fields.length) return null
            return (
              <section key={section.title || i}>
                {section.title && <h3 className="m-0 mb-0.5 text-[12px] font-semibold text-brand-700">{section.title}</h3>}
                {section.hint && <p className="m-0 mb-2 text-[12.5px] text-mist-700">{section.hint}</p>}
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {fields.map((field) => (
                    <Field key={field.name} field={field} value={values[field.name]} values={values} error={fieldErrors[field.name]} onChange={(v) => set(field.name, v)} onBlur={(next) => blurName(field, next)} setFields={(patch) => { setDirty(true); setValues((prev) => ({ ...prev, ...patch })) }} team={team} partners={partners} />
                  ))}
                </div>
              </section>
            )
          })}
          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>
      </Modal>
      <ConfirmModal
        open={open && asking}
        title="Discard changes?"
        message="What you typed in this window will be lost."
        confirmLabel="Discard changes"
        danger={false}
        onClose={() => setAsking(false)}
        onConfirm={() => { setAsking(false); onClose() }}
      />
    </>
  )
}

export const INPUT = 'mt-1 w-full rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'

export function Field({ field, value, values, onChange, onBlur, setFields, team = [], partners = [], error }) {
  const span = field.span === 2 || field.type === 'textarea' ? 'sm:col-span-2' : ''
  if (field.type === 'heading') {
    return <p className="m-0 text-[12px] font-semibold text-mist-700 sm:col-span-2">{field.label}</p>
  }
  if (field.type === 'panel') {
    // Something of the page's own that can read the form and fill several fields
    return <div className="sm:col-span-2">{field.render({ values: values || {}, setFields })}</div>
  }
  if (field.type === 'info') {
    // A short note inside the form; text may depend on the other values
    const text = typeof field.text === 'function' ? field.text(values || {}) : field.text
    return <p className={`m-0 rounded-[5px] border px-3 py-2.5 text-[13px] sm:col-span-2 ${field.tone === 'warn' ? 'border-sun-100 bg-sun-50 text-sun-700' : 'border-mist-200 bg-mist-25 text-mist-800'}`}>{text}</p>
  }
  if (field.type === 'checkbox') {
    // disabled may depend on the other values, e.g. greyed out until another box is ticked
    const off = typeof field.disabled === 'function' ? field.disabled(values || {}) : Boolean(field.disabled)
    return (
      <label className={`flex items-start gap-2 pt-1 text-[13px] font-semibold text-navy ${off ? 'opacity-50' : ''} ${span}`}>
        <input type="checkbox" className="mt-0.5" checked={Boolean(value)} disabled={off} onChange={(e) => {
          const checked = e.target.checked
          onChange(checked)
          if (field.name === 'doNotContact' && checked && setFields) {
            setFields({ consentCall: false, consentSms: false, consentEmail: false })
          }
        }} />
        <span>
          {field.label}
          {field.hint && <span className="block text-[12px] font-normal text-mist-600">{field.hint}</span>}
        </span>
      </label>
    )
  }
  let control
  if (field.type === 'select' || field.type === 'member' || field.type === 'partner') {
    const options = field.type === 'member'
      ? team.map((m) => ({ value: m.userId, label: m.fullName }))
      : field.type === 'partner'
        ? partners.map((p) => ({ value: p.id, label: p.name }))
        : (typeof field.options === 'function' ? field.options(values) : field.options) || []
    const normalized = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
    control = (
      <Select className={INPUT} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {!field.noEmpty && <option value="">{field.emptyLabel || (field.type === 'member' ? 'Unassigned' : '—')}</option>}
        {normalized.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    )
  } else if (field.type === 'textarea') {
    control = (
      <>
        <textarea className={INPUT} rows={field.rows || 3} value={value ?? ''} placeholder={field.placeholder} maxLength={field.maxLength} onChange={(e) => onChange(e.target.value)} />
        {field.maxLength && <span className="mt-1 block text-[12px] font-normal text-mist-500">{String(value ?? '').length} / {field.maxLength}</span>}
      </>
    )
  } else if (field.type === 'file') {
    control = <input className={INPUT} type="file" accept={field.accept} onChange={(e) => onChange(e.target.files[0] || null)} />
  } else if (field.type === 'custom') {
    control = field.render(value, onChange)
  } else if (field.type === 'suggest') {
    control = <SuggestInput value={value} onChange={onChange} load={field.load} placeholder={field.placeholder} label={field.label} />
  } else if (field.type === 'patient') {
    control = <PatientPicker value={value} label={values?.[`__${field.name}Label`]} onChange={onChange} lifecycle={field.lifecycle} />
  } else {
    const type = field.type === 'datetime' ? 'datetime-local' : field.type || 'text'
    control = (
      <input
        className={INPUT}
        type={type}
        value={value ?? ''}
        placeholder={field.placeholder}
        step={field.step}
        min={field.min}
        max={field.max}
        autoComplete={field.autoComplete}
        maxLength={field.maxLength || (field.personName || field.personFullName ? PERSON_NAME_MAX : undefined)}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => {
          if (field.personName || field.personFullName) {
            const next = normalizePersonName(e.target.value)
            if (next !== e.target.value) onChange(next)
            onBlur?.(next)
          } else {
            onBlur?.(e.target.value)
          }
        }}
      />
    )
  }
  return (
    <label className={`block text-[12.5px] font-semibold text-navy ${span}`}>
      {field.label}
      {control}
      {error && <span className="mt-1 block text-[12px] font-semibold text-warn" role="alert">{error}</span>}
      {field.hint && <span className="mt-1 block text-[11.5px] font-normal text-mist-500">{field.hint}</span>}
    </label>
  )
}

/** Async patient/lead search select. */
/** A text box with a list to choose from. Any other text may be typed too. load: gives [{ value, note }]. */
export function SuggestInput({ value, onChange, load, placeholder, label }) {
  const [options, setOptions] = useState([])
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false) // until something is typed, the whole list shows
  const [at, setAt] = useState(-1)
  useEffect(() => {
    let alive = true
    load().then((list) => { if (alive) setOptions(list) }).catch(() => {})
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const q = typed ? String(value || '').trim().toLowerCase() : ''
  const rows = options.filter((o) => !q || o.value.toLowerCase().includes(q))
  const show = open && rows.length > 0
  const pick = (o) => { onChange(o.value); setOpen(false); setTyped(false); setAt(-1) }
  return (
    <span className="relative block">
      <input
        className={INPUT}
        value={value ?? ''}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-label={label?.replace(' *', '')}
        aria-expanded={show}
        onFocus={() => { setOpen(true); setTyped(false) }}
        onBlur={() => { setOpen(false); setAt(-1) }}
        onChange={(e) => { onChange(e.target.value); setTyped(true); setOpen(true); setAt(-1) }}
        onKeyDown={(e) => {
          if (!show) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setAt((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length)
          } else if (e.key === 'Enter' && at >= 0) {
            e.preventDefault()
            pick(rows[at])
          } else if (e.key === 'Escape') {
            e.stopPropagation()
            setOpen(false)
          }
        }}
      />
      {show && (
        <span className="menu-surface absolute left-0 right-0 top-full z-20 mt-1.5 block max-h-56 overflow-y-auto" role="listbox">
          {rows.map((o, i) => (
            // mousedown keeps the focus in the box, so the list is still there for the click
            <button key={`${o.value}${i}`} type="button" role="option" aria-selected={i === at} tabIndex={-1} className={`menu-item justify-between ${i === at ? 'bg-mist-50' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); pick(o) }}>
              <span className="text-navy">{o.value}</span>
              {o.note && <span className="text-[12px] text-mist-600">{o.note}</span>}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

export function PatientPicker({ value, label, onChange, lifecycle }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [results, setResults] = useState([])
  const [current, setCurrent] = useState(label || '')
  const debounced = useDebounced(query, 250)
  const ref = useRef(null)

  useEffect(() => {
    setCurrent(label || '')
  }, [label])

  useEffect(() => {
    if (value && !current) {
      crm.patient(value).then((p) => setCurrent(`${p.fullName}${p.phone ? ` · ${p.phone}` : ''}`)).catch(() => {})
    }
  }, [value, current])

  useEffect(() => {
    if (!open) return
    let alive = true
    crm.patients({ q: debounced || undefined, lifecycle })
      .then((rows) => alive && setResults(rows.slice(0, 12)))
      .catch(() => alive && setResults([]))
    return () => {
      alive = false
    }
  }, [debounced, open, lifecycle])

  useEffect(() => {
    function h(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <input
        className={INPUT}
        value={open ? query : current}
        placeholder="Search patient or lead by name, phone, MRN…"
        onFocus={() => {
          setOpen(true)
          setQuery('')
        }}
        onChange={(e) => setQuery(e.target.value)}
      />
      {open && (
        <div className="menu-surface absolute left-0 right-0 top-full z-20 mt-1.5 max-h-64 overflow-y-auto">
          {results.length === 0 && <p className="m-0 px-3 py-3 text-[13px] text-mist-500">No matches</p>}
          {results.map((p) => (
            <button
              key={p.id}
              type="button"
              className="menu-item justify-between"
              onClick={() => {
                onChange(p.id)
                setCurrent(`${p.fullName}${p.phone ? ` · ${p.phone}` : ''}`)
                setOpen(false)
              }}
            >
              <span>
                <b className="text-navy">{p.fullName}</b>
                <span className="ml-2 text-mist-500">{p.phone || p.email || ''}</span>
              </span>
              <Pill tone={p.lifecycleStage === 'PATIENT' ? 'green' : 'blue'}>{p.lifecycleStage === 'PATIENT' ? 'Patient' : 'Lead'}</Pill>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Small prompt for a single reason / note (status changes, cancellations). */
export function PromptModal({ open, title, label, required, confirmLabel = 'Confirm', onConfirm, onClose, options, maxLength, initialValue = '', fileName = false }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (open) {
      setValue(initialValue || '')
      setError('')
    }
  }, [open, initialValue])
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-warn">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (required && !value.trim()) {
                setError(fileName ? 'Enter a name.' : 'This is required.')
                return
              }
              if (fileName && /[\\/:*?"<>|]/.test(value) || (fileName && [...value].some((c) => c.charCodeAt(0) < 32))) {
                setError('A name cannot contain \\ / : * ? " < > |')
                return
              }
              if (maxLength && value.trim().length > maxLength) {
                setError(`This can be up to ${maxLength} characters.`)
                return
              }
              setBusy(true)
              try {
                await onConfirm(value.trim())
              } catch (err) {
                setError(err.message || 'Failed')
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Saving…' : confirmLabel}
          </Button>
        </>
      }
    >
      <label className="block text-[12.5px] font-semibold text-navy">
        {label}
        {options ? (
          <Select className={INPUT} value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="">Select…</option>
            {options.map((o) => <option key={o} value={o}>{o}</option>)}
          </Select>
        ) : (
          <textarea className={INPUT} rows={3} maxLength={maxLength} value={value} onChange={(e) => setValue(e.target.value)} />
        )}
      </label>
    </Modal>
  )
}

export function ConfirmModal({ open, title, message, confirmLabel = 'Delete', onConfirm, onClose, danger = true }) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      <p className="m-0 text-sm text-mist-700">{message}</p>
    </Modal>
  )
}

/* ═══════════════════════════════════════════════════════════════════════
   Activity timeline
   ═══════════════════════════════════════════════════════════════════════ */
const ACTIVITY_ICON = {
  CALL_INBOUND: 'phoneIn',
  CALL_OUTBOUND: 'phoneOut',
  NOTE: 'note',
  SMS: 'message',
  EMAIL: 'mail',
  MEETING: 'calendar',
  STATUS_CHANGE: 'swap',
  SYSTEM: 'info',
}
const ACTIVITY_TONE = {
  CALL_INBOUND: 'bg-brand-50 text-brand-700',
  CALL_OUTBOUND: 'bg-brand-50 text-brand-700',
  NOTE: 'bg-mist-100 text-mist-800',
  SMS: 'bg-info-100 text-info-700',
  EMAIL: 'bg-info-100 text-info-700',
  MEETING: 'bg-iris-100 text-iris-700',
  STATUS_CHANGE: 'bg-mist-100 text-mist-800',
  SYSTEM: 'bg-mist-100 text-mist-500',
}

export function Timeline({ items, loading, showPatient = false, empty = 'No activity yet.' }) {
  if (loading) return <Loading />
  if (!items?.length) return <p className="m-0 py-4 text-sm text-mist-500">{empty}</p>
  return (
    <ol className="relative m-0 list-none space-y-0 p-0">
      {items.map((a, i) => (
        <li key={a.id} className="relative flex gap-3 pb-4">
          {i < items.length - 1 && <span className="absolute left-[15px] top-8 bottom-0 w-px bg-mist-200" />}
          <span className={`z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ${ACTIVITY_TONE[a.type] || ACTIVITY_TONE.SYSTEM}`}>
            <Icon name={a.callOutcome === 'Missed' ? 'phoneMissed' : ACTIVITY_ICON[a.type] || 'info'} className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="m-0 text-[13.5px] font-semibold text-navy">
                {a.subject}
                {showPatient && a.patientName && <span className="font-normal text-mist-500"> · {a.patientName}</span>}
              </p>
              <span className="text-[11.5px] text-mist-500" title={fmtDateTime(a.occurredAt)}>{fmtRelative(a.occurredAt)}</span>
            </div>
            {a.body && <p className="m-0 mt-0.5 whitespace-pre-line text-[13px] text-mist-700">{a.body}</p>}
            <p className="m-0 mt-0.5 text-[11.5px] text-mist-500">
              {a.actorName || 'System'}
              {a.durationSeconds ? ` · ${Math.round(a.durationSeconds / 60)} min` : ''}
              {a.phone && (a.type === 'CALL_INBOUND' || a.type === 'CALL_OUTBOUND') ? ` · ${a.phone}` : ''}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** Simple horizontal bars (dashboard). */
export function BarList({ rows, color = '#03767E', format = (v) => v }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.value) || 0))
  if (!rows.length) return <p className="m-0 text-sm text-mist-500">No data yet.</p>
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[minmax(0,1.1fr)_minmax(80px,1.6fr)_auto] items-center gap-2.5 text-[13px]">
          <span className="truncate font-medium text-navy" title={row.label}>{row.label}</span>
          <span className="h-2 overflow-hidden rounded-sm bg-mist-100">
            <i className="block h-full rounded-sm" style={{ width: `${row.value ? Math.max(4, (row.value / max) * 100) : 0}%`, background: row.color || color }} />
          </span>
          <b className="min-w-[3ch] text-right font-mono font-semibold text-ink-950">{format(row.value)}</b>
        </div>
      ))}
    </div>
  )
}

/** Health-care style stage path (chevrons). */
export function StagePath({ stages, value, onSelect, disabled }) {
  const idx = stages.findIndex((s) => s.value === value)
  return (
    <div className="flex w-full gap-1 overflow-x-auto rounded-[5px] border border-mist-200 bg-white p-1">
      {stages.map((s, i) => {
        const current = i === idx
        const done = idx > -1 && i < idx
        const lost = s.value === 'LOST' || s.value === 'DECLINED' || s.value === 'CANCELLED' || s.value === 'NOT_QUALIFIED'
        return (
          <button
            key={s.value}
            type="button"
            disabled={disabled}
            onClick={() => onSelect?.(s.value)}
            className={`relative flex min-w-[110px] flex-1 items-center justify-center gap-1 rounded-[5px] px-3 py-2 text-[12px] font-semibold transition ${
              current
                ? lost ? 'bg-danger-600 text-white' : 'bg-brand-600 text-white'
                : done
                  ? 'bg-brand-50 text-brand-800 hover:bg-brand-100'
                  : 'bg-mist-50 text-mist-500 hover:bg-mist-100'
            } ${disabled ? 'cursor-default' : ''}`}
            title={s.label}
          >
            {done && <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.4} />}
            <span className="truncate">{s.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function DetailGrid({ items }) {
  return (
    <dl className="m-0 grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.filter(Boolean).map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[12.5px] font-medium text-mist-600">{label}</dt>
          <dd className="m-0 mt-0.5 break-words text-[13.5px] text-navy">{value === null || value === undefined || value === '' ? '—' : value}</dd>
        </div>
      ))}
    </dl>
  )
}
