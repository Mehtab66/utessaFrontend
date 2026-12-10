import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, DataTable, Modal, PageHeader, Pill, SearchInput, SidePanel, Tabs, bulkResult, deleteAction, eachRow, useToast } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { tc } from './timeclockApi'
import { fmtDay, matchSearch } from './tcShared'

const INPUT = 'mt-1 w-full rounded-[5px] border border-mist-300 bg-white px-3 py-2 text-sm font-normal text-navy outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 disabled:bg-mist-25 disabled:text-mist-600'
const LABEL = 'block text-[13px] font-medium text-ink-900'
const hrs = (v) => (v == null || v === '' ? '' : String(Number(Number(v).toFixed(2))))

export const METHODS = [
  { value: 'NONE', label: 'Not earned' },
  { value: 'PER_HOUR', label: 'For every hour worked' },
  { value: 'PER_PERIOD', label: 'Each pay period' },
  { value: 'YEARLY', label: 'Fixed hours each year' },
]

/** "1h per 20h worked", "4h each pay period", "80h a year" or "Not earned". */
export function earnText(method, rate) {
  if (!method || method === 'NONE' || rate == null) return 'Not earned'
  if (method === 'PER_HOUR') return `1h per ${hrs(rate)}h worked`
  if (method === 'PER_PERIOD') return `${hrs(rate)}h each pay period`
  return `${hrs(rate)}h a year`
}

const SOURCE = {
  MANUAL: { label: 'Chosen by hand', tone: 'ink' },
  EMPLOYMENT_TYPE: { label: 'Employment type', tone: 'teal' },
  ROLE: { label: 'Role', tone: 'blue' },
  DEFAULT: { label: 'Default', tone: 'gray' },
}

/**
 * Time off policies, company holidays and time off rules. Set once; after that PTO is earned, granted,
 * capped, carried over and approved without anyone doing it by hand. Managers of time (tcadmin), HR included.
 */
export default function TimeOffPoliciesPage() {
  const [tab, setTab] = useState('policies')
  return (
    <div>
      <PageHeader
        title="Time off policies"
        subtitle="Set the rules once. Time off is then earned, given, carried over and approved automatically."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'policies', label: 'Policies' },
          { value: 'holidays', label: 'Company holidays' },
          { value: 'rules', label: 'Rules and approvals' },
        ]}
      />
      {tab === 'policies' && <PoliciesTab />}
      {tab === 'holidays' && <HolidaysTab />}
      {tab === 'rules' && <RulesTab />}
    </div>
  )
}

/* ═══ Policies ═══════════════════════════════════════════════════════ */

function PoliciesTab() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // policy, or {} for a new one
  const [moving, setMoving] = useState(null) // people rows
  const [q, setQ] = useState('')
  const [toast, showToast] = useToast()

  const load = useCallback(() => tc.policies().then((d) => { setData(d); setError('') }).catch((e) => setError(e.message || 'Could not load policies.')), [])
  useEffect(() => { load() }, [load])

  const roleName = useMemo(() => Object.fromEntries((data?.roles || []).map((r) => [r.key, r.name])), [data])
  const people = (data?.people || []).filter((p) => matchSearch(q, [p.name, p.roleName, p.employmentType, p.policyName, SOURCE[p.source]?.label]))

  const policyColumns = [
    {
      key: 'name',
      label: 'Policy',
      locked: true,
      render: (p) => (
        <span className="flex items-center gap-2">
          <span className="font-semibold text-ink-950">{p.name}</span>
          {p.isDefault && <Pill tone="gray">Default</Pill>}
        </span>
      ),
    },
    {
      key: 'appliesTo',
      label: 'Applies to',
      sortable: false,
      render: (p) => {
        const parts = [...p.employmentTypes, ...p.roleKeys.map((k) => roleName[k] || k)]
        return parts.length ? parts.join(', ') : <span className="text-mist-500">{p.isDefault ? 'Everyone else' : 'Only people chosen by hand'}</span>
      },
    },
    { key: 'pto', label: 'Paid time off', render: (p) => <PolicyBank method={p.ptoMethod} rate={p.ptoRate} cap={p.ptoCap} carry={p.ptoCarryover} wait={p.ptoWaitingDays} tiers={p.ptoTiers} /> },
    { key: 'sick', label: 'Sick time', render: (p) => <PolicyBank method={p.sickMethod} rate={p.sickRate} cap={p.sickCap} carry={p.sickCarryover} wait={p.sickWaitingDays} /> },
    {
      key: 'holidays',
      label: 'Holidays',
      render: (p) => (
        <span className="text-[13px]">
          {Number(p.holidayHours) > 0 ? `${hrs(p.holidayHours)}h paid` : 'Unpaid'}
          {p.holidayWorkMultiplier && <span className="block text-[12px] text-mist-600">{hrs(p.holidayWorkMultiplier)}x if worked</span>}
        </span>
      ),
    },
    { key: 'people', label: 'People', align: 'right', render: (p) => <span className="font-mono">{p.people}</span> },
  ]

  const peopleColumns = [
    { key: 'name', label: 'Person', locked: true, render: (p) => <span><span className="block font-semibold">{p.name}</span><span className="block text-[12px] text-mist-500">{p.roleName}</span></span> },
    { key: 'employmentType', label: 'Employment type', render: (p) => p.employmentType || <span className="text-mist-500">Not on Staff record</span> },
    { key: 'hireDate', label: 'Start date', nowrap: true, render: (p) => (p.hireDate ? fmtDay(p.hireDate, { month: 'short', day: 'numeric', year: 'numeric' }) : '—') },
    { key: 'policyName', label: 'Policy', render: (p) => <span className="font-semibold">{p.policyName || '—'}</span> },
    { key: 'source', label: 'Chosen by', render: (p) => (SOURCE[p.source] ? <Pill tone={SOURCE[p.source].tone}>{SOURCE[p.source].label}</Pill> : '—') },
  ]

  return (
    <div className="grid gap-5">
      {toast}
      <Alert>{error}</Alert>
      <Card
        title="Policies"
        subtitle="Each person is placed automatically: by employment type on their Staff record, then by role, otherwise the default policy."
        actions={<Button size="sm" onClick={() => setEditing({})}><Icon name="plus" className="h-4 w-4" /> Add policy</Button>}
        bodyClassName="p-0"
      >
        <DataTable
          columns={policyColumns}
          rows={data?.policies || []}
          loading={!data && !error}
          onRowClick={(p) => setEditing(p)}
          empty="No policies yet."
          actions={(rows) => {
            if (rows.some((r) => r.isDefault)) return []
            return [deleteAction(rows, {
              one: 'policy',
              many: 'policies',
              message: 'People on it move to their automatic match (or the default policy). Their balances stay.',
              remove: (r) => tc.deletePolicy(r.id),
              after: (res) => { showToast(bulkResult('deleted', res), res.failed ? 'error' : undefined); load() },
            })]
          }}
        />
      </Card>

      <Card title="Who is on which policy" subtitle="New staff are placed automatically. Choose by hand only for exceptions." bodyClassName="p-0">
        <div className="px-4 pt-3">
          <SearchInput value={q} onChange={setQ} placeholder="Search person, role, employment type, policy…" />
        </div>
        <DataTable
          columns={peopleColumns}
          rows={people.map((p) => ({ ...p, id: p.userId }))}
          loading={!data && !error}
          empty={q ? 'Nobody matches this search.' : 'No team members yet.'}
          actions={(rows) => [{ label: 'Change policy', tone: 'primary', onClick: () => setMoving(rows) }]}
        />
      </Card>

      <PolicyPanel
        policy={editing}
        data={data}
        onClose={() => setEditing(null)}
        onSaved={(msg) => { setEditing(null); showToast(msg); load() }}
      />
      <MoveModal
        rows={moving}
        policies={data?.policies || []}
        onClose={() => setMoving(null)}
        onDone={(msg, failed) => { setMoving(null); showToast(msg, failed ? 'error' : undefined); load() }}
      />
    </div>
  )
}

function PolicyBank({ method, rate, cap, carry, wait, tiers = [] }) {
  const notes = []
  if (tiers.length) notes.push(...tiers.map((t) => `${earnText(method, t.rate)} after ${t.afterYears} yr`))
  if (cap != null) notes.push(`up to ${hrs(cap)}h`)
  if (carry != null) notes.push(Number(carry) === 0 ? 'no carryover' : `keep ${hrs(carry)}h at year end`)
  if (wait > 0) notes.push(`usable after ${wait} days`)
  return (
    <span className="text-[13px]">
      {earnText(method, rate)}
      {method !== 'NONE' && notes.length > 0 && <span className="block text-[12px] text-mist-600">{notes.join(' · ')}</span>}
    </span>
  )
}

function MoveModal({ rows, policies, onClose, onDone }) {
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setChoice('') }, [rows])
  if (!rows) return null
  async function go() {
    setBusy(true)
    const res = await eachRow(rows, (r) => tc.assignPolicy(r.userId, choice || null))
    setBusy(false)
    onDone(bulkResult('updated', res), res.failed)
  }
  return (
    <Modal
      open
      size="md"
      title={rows.length === 1 ? `Change ${rows[0].name}'s policy` : `Change policy for ${rows.length} people`}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={go} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}
    >
      <label className={LABEL}>
        Policy
        <select className={INPUT} value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">Automatic (employment type, role or default)</option>
          {policies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <p className="m-0 mt-2 text-[12.5px] text-mist-600">Balances already earned stay. New hours are earned under the new policy.</p>
    </Modal>
  )
}

/* ── Policy editor ─────────────────────────────────────────────────── */

const blankBank = { method: 'NONE', rate: '', cap: '', carry: '', wait: '' }

function toForm(p) {
  const bank = (m, r, c, k, w) => ({ method: m || 'NONE', rate: hrs(r), cap: hrs(c), carry: hrs(k), wait: w ? String(w) : '' })
  if (!p?.id) {
    return {
      name: '', isDefault: false, employmentTypes: [], roleKeys: [], yearStart: 'JAN1',
      pto: { ...blankBank, method: 'PER_HOUR', rate: '20', cap: '80', carry: '40' }, tiers: [],
      sick: { ...blankBank, method: 'PER_HOUR', rate: '30', cap: '40' },
      prorateFirstYear: true, holidayHours: '8', holidayWorkMultiplier: '',
    }
  }
  return {
    name: p.name, isDefault: p.isDefault, employmentTypes: p.employmentTypes, roleKeys: p.roleKeys, yearStart: p.yearStart,
    pto: bank(p.ptoMethod, p.ptoRate, p.ptoCap, p.ptoCarryover, p.ptoWaitingDays),
    tiers: (p.ptoTiers || []).map((t) => ({ afterYears: String(t.afterYears), rate: hrs(t.rate) })),
    sick: bank(p.sickMethod, p.sickRate, p.sickCap, p.sickCarryover, p.sickWaitingDays),
    prorateFirstYear: p.prorateFirstYear, holidayHours: hrs(p.holidayHours), holidayWorkMultiplier: p.holidayWorkMultiplier ? hrs(p.holidayWorkMultiplier) : '',
  }
}

const numOrNull = (v) => (v === '' || v == null ? null : Number(v))

function PolicyPanel({ policy, data, onClose, onSaved }) {
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (policy) { setForm(toForm(policy)); setError('') } }, [policy])
  const open = Boolean(policy && form)
  const isNew = !policy?.id
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setBank = (b, k, v) => setForm((f) => ({ ...f, [b]: { ...f[b], [k]: v } }))
  const toggle = (k, v) => setForm((f) => ({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] }))
  // Types and roles already on another policy can't be picked twice
  const taken = useMemo(() => {
    const t = {}
    ;(data?.policies || []).filter((p) => p.id !== policy?.id).forEach((p) => {
      p.employmentTypes.forEach((x) => { t[`type:${x.toLowerCase()}`] = p.name })
      p.roleKeys.forEach((x) => { t[`role:${x}`] = p.name })
    })
    return t
  }, [data, policy])

  async function save() {
    setBusy(true)
    setError('')
    const body = {
      name: form.name,
      isDefault: form.isDefault,
      employmentTypes: form.employmentTypes,
      roleKeys: form.roleKeys,
      yearStart: form.yearStart,
      ptoMethod: form.pto.method,
      ptoRate: numOrNull(form.pto.rate),
      ptoTiers: form.tiers.filter((t) => t.afterYears && t.rate).map((t) => ({ afterYears: Number(t.afterYears), rate: Number(t.rate) })),
      ptoCap: numOrNull(form.pto.cap),
      ptoCarryover: numOrNull(form.pto.carry),
      ptoWaitingDays: Number(form.pto.wait || 0),
      sickMethod: form.sick.method,
      sickRate: numOrNull(form.sick.rate),
      sickCap: numOrNull(form.sick.cap),
      sickCarryover: numOrNull(form.sick.carry),
      sickWaitingDays: Number(form.sick.wait || 0),
      prorateFirstYear: form.prorateFirstYear,
      holidayHours: Number(form.holidayHours || 0),
      holidayWorkMultiplier: numOrNull(form.holidayWorkMultiplier),
    }
    try {
      if (isNew) await tc.createPolicy(body)
      else await tc.updatePolicy(policy.id, body)
      onSaved(isNew ? 'Policy added' : 'Policy saved')
    } catch (e) {
      setError(e.message || 'Could not save the policy.')
    } finally {
      setBusy(false)
    }
  }

  const yearly = form && (form.pto.method === 'YEARLY' || form.sick.method === 'YEARLY')
  return (
    <SidePanel
      open={open}
      title={isNew ? 'Add policy' : policy?.name}
      subtitle={isNew ? 'For example "Full-time staff" or "Providers"' : `${policy?.people ?? 0} people on this policy`}
      onClose={onClose}
      width="w-[640px]"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save policy'}</Button></>}
    >
      {form && (
        <div className="grid gap-5">
          <Alert>{error}</Alert>
          <label className={LABEL}>
            Policy name
            <input className={INPUT} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Full-time staff" />
          </label>

          <Section title="Who it applies to" hint="People are placed on it automatically. Employment type comes from their Staff record.">
            <span className="text-[12.5px] font-medium text-mist-700">Employment type</span>
            <ChipPicker
              options={(data?.employmentTypes || []).map((t) => ({ value: t, label: t, takenBy: taken[`type:${t.toLowerCase()}`] }))}
              selected={form.employmentTypes}
              onToggle={(v) => toggle('employmentTypes', v)}
            />
            <span className="mt-2 text-[12.5px] font-medium text-mist-700">Or role</span>
            <ChipPicker
              options={(data?.roles || []).map((r) => ({ value: r.key, label: r.name, takenBy: taken[`role:${r.key}`] }))}
              selected={form.roleKeys}
              onToggle={(v) => toggle('roleKeys', v)}
            />
            <label className="mt-2 flex items-start gap-2 text-[13px] text-ink-900">
              <input type="checkbox" className="mt-0.5" checked={form.isDefault} disabled={policy?.isDefault} onChange={(e) => set('isDefault', e.target.checked)} />
              <span><span className="font-medium">Default policy</span><span className="block text-mist-600">For everyone who doesn&apos;t match another policy.</span></span>
            </label>
          </Section>

          <Section title="Paid time off" hint="Used by vacation and personal time off.">
            <BankFields bank={form.pto} onChange={(k, v) => setBank('pto', k, v)} />
            {form.pto.method !== 'NONE' && (
              <div className="mt-1">
                <span className="text-[12.5px] font-medium text-mist-700">More with years of service</span>
                {form.tiers.map((t, i) => (
                  <div key={i} className="mt-1.5 flex items-center gap-2 text-[13px]">
                    After
                    <input type="number" min="1" className={`${INPUT} mt-0 max-w-20 shrink-0`} value={t.afterYears}
                      onChange={(e) => set('tiers', form.tiers.map((x, j) => (j === i ? { ...x, afterYears: e.target.value } : x)))} />
                    years:
                    <input type="number" min="0" step="0.5" className={`${INPUT} mt-0 max-w-24 shrink-0`} value={t.rate}
                      onChange={(e) => set('tiers', form.tiers.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} />
                    <span className="whitespace-nowrap text-mist-600">{rateUnit(form.pto.method)}</span>
                    <button type="button" className="ml-auto text-[12.5px] font-semibold text-danger-700 hover:underline" onClick={() => set('tiers', form.tiers.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                ))}
                <button type="button" className="mt-1.5 block text-[12.5px] font-semibold text-brand-700 hover:underline"
                  onClick={() => set('tiers', [...form.tiers, { afterYears: String((Number(form.tiers.at(-1)?.afterYears) || 0) + 2 || 3), rate: '' }])}>
                  + Add a step
                </button>
              </div>
            )}
          </Section>

          <Section title="Sick time" hint="Many states require at least 1 hour per 30 hours worked.">
            <BankFields bank={form.sick} onChange={(k, v) => setBank('sick', k, v)} />
          </Section>

          <Section title="Policy year">
            <label className={LABEL}>
              The year starts
              <select className={INPUT} value={form.yearStart} onChange={(e) => set('yearStart', e.target.value)}>
                <option value="JAN1">On January 1 for everyone</option>
                <option value="HIRE_DATE">On each person&apos;s start date</option>
              </select>
            </label>
            <p className="m-0 text-[12.5px] text-mist-600">At the start of each year, hours over the carryover limit expire automatically{yearly ? ' and the yearly hours are added' : ''}.</p>
            {yearly && (
              <label className="flex items-start gap-2 text-[13px] text-ink-900">
                <input type="checkbox" className="mt-0.5" checked={form.prorateFirstYear} onChange={(e) => set('prorateFirstYear', e.target.checked)} />
                <span><span className="font-medium">New hires get their share of the year</span><span className="block text-mist-600">Someone starting in July gets about half the yearly hours.</span></span>
              </label>
            )}
          </Section>

          <Section title="Company holidays">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>
                Paid hours per holiday
                <input type="number" min="0" max="24" step="0.5" className={INPUT} value={form.holidayHours} onChange={(e) => set('holidayHours', e.target.value)} />
              </label>
              <label className={LABEL}>
                Working on a holiday pays
                <select className={INPUT} value={form.holidayWorkMultiplier} onChange={(e) => set('holidayWorkMultiplier', e.target.value)}>
                  <option value="">The normal rate</option>
                  <option value="1.5">1.5x the hourly rate</option>
                  <option value="2">2x the hourly rate</option>
                </select>
              </label>
            </div>
            <p className="m-0 text-[12.5px] text-mist-600">Holiday hours go on timesheets and payroll automatically. Use 0 for staff who don&apos;t get paid holidays.</p>
          </Section>
        </div>
      )}
    </SidePanel>
  )
}

function rateUnit(method) {
  if (method === 'PER_HOUR') return 'worked hours earn 1 hour'
  if (method === 'PER_PERIOD') return 'hours each pay period'
  return 'hours a year'
}

function BankFields({ bank, onChange }) {
  const on = bank.method !== 'NONE'
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={LABEL}>
        Earned
        <select className={INPUT} value={bank.method} onChange={(e) => onChange('method', e.target.value)}>
          {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </label>
      {on && (
        <label className={LABEL}>
          {bank.method === 'PER_HOUR' ? 'Worked hours for 1 hour off' : bank.method === 'PER_PERIOD' ? 'Hours each pay period' : 'Hours each year'}
          <input type="number" min="0" step="0.5" className={INPUT} value={bank.rate} onChange={(e) => onChange('rate', e.target.value)} />
        </label>
      )}
      {on && (
        <label className={LABEL}>
          Most hours someone can have
          <input type="number" min="0" className={INPUT} value={bank.cap} placeholder="No limit" onChange={(e) => onChange('cap', e.target.value)} />
        </label>
      )}
      {on && (
        <label className={LABEL}>
          Hours kept at year end
          <input type="number" min="0" className={INPUT} value={bank.carry} placeholder="Keep all" onChange={(e) => onChange('carry', e.target.value)} />
        </label>
      )}
      {on && (
        <label className={LABEL}>
          Can be used after (days from start date)
          <input type="number" min="0" className={INPUT} value={bank.wait} placeholder="Right away" onChange={(e) => onChange('wait', e.target.value)} />
        </label>
      )}
    </div>
  )
}

function Section({ title, hint, children }) {
  return (
    <section className="grid gap-2 border-t border-mist-200 pt-4">
      <div>
        <h3 className="m-0 text-[14px] font-semibold text-ink-950">{title}</h3>
        {hint && <p className="m-0 text-[12.5px] text-mist-600">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function ChipPicker({ options, selected, onToggle }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = selected.includes(o.value)
        const blocked = Boolean(o.takenBy) && !on
        return (
          <button
            key={o.value}
            type="button"
            disabled={blocked}
            title={blocked ? `Already on "${o.takenBy}"` : undefined}
            onClick={() => onToggle(o.value)}
            className={`rounded-[5px] border px-2.5 py-1 text-[12.5px] font-medium ${
              on ? 'border-brand-600 bg-brand-50 text-brand-800' : blocked ? 'cursor-not-allowed border-mist-200 bg-mist-25 text-mist-400' : 'border-mist-300 bg-white text-ink-900 hover:border-brand-600'
            }`}
          >
            {o.label}{blocked ? ` · ${o.takenBy}` : ''}
          </button>
        )
      })}
    </div>
  )
}

/* ═══ Holidays ═══════════════════════════════════════════════════════ */

function HolidaysTab() {
  const [year, setYear] = useState(new Date().getFullYear())
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [presets, setPresets] = useState(false)
  const [editing, setEditing] = useState(null) // holiday or {}
  const [toast, showToast] = useToast()

  const load = useCallback(() => tc.holidays(year).then((d) => { setData(d); setError('') }).catch((e) => setError(e.message || 'Could not load holidays.')), [year])
  useEffect(() => { setData(null); load() }, [load])

  return (
    <div className="grid gap-5">
      {toast}
      <Alert>{error}</Alert>
      <Card
        title={
          <span className="flex items-center gap-2">
            <button type="button" className="rounded-[5px] px-1.5 text-mist-600 hover:bg-mist-50" onClick={() => setYear(year - 1)} aria-label="Previous year"><Icon name="chevronLeft" className="h-4 w-4" /></button>
            Holidays in {year}
            <button type="button" className="rounded-[5px] px-1.5 text-mist-600 hover:bg-mist-50" onClick={() => setYear(year + 1)} aria-label="Next year"><Icon name="chevronRight" className="h-4 w-4" /></button>
          </span>
        }
        subtitle="Paid automatically under each person's policy. Repeating holidays are added for next year by themselves, on the right date."
        actions={
          <span className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing({})}>Add a holiday</Button>
            <Button size="sm" onClick={() => setPresets(true)}>Add US holidays</Button>
          </span>
        }
        bodyClassName="p-0"
      >
        <DataTable
          columns={[
            { key: 'date', label: 'Date', nowrap: true, render: (h) => fmtDay(h.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) },
            { key: 'name', label: 'Holiday', render: (h) => <span className="font-semibold">{h.name}</span> },
            { key: 'recurring', label: 'Every year', render: (h) => (h.recurring ? 'Yes' : 'This year only') },
          ]}
          rows={data?.holidays || []}
          loading={!data && !error}
          onRowClick={(h) => setEditing(h)}
          empty={`No holidays in ${year} yet. Click "Add US holidays" to load the usual ones.`}
          actions={(rows) => [deleteAction(rows, {
            one: 'holiday',
            many: 'holidays',
            message: 'It comes off timesheets and payroll for that day.',
            remove: (r) => tc.deleteHoliday(r.id),
            after: (res) => { showToast(bulkResult('deleted', res), res.failed ? 'error' : undefined); load() },
          })]}
        />
      </Card>
      <PresetModal
        open={presets}
        data={data}
        onClose={() => setPresets(false)}
        onDone={(n) => { setPresets(false); showToast(n ? `${n} holidays added` : 'Nothing new to add'); load() }}
      />
      <HolidayModal holiday={editing} onClose={() => setEditing(null)} onDone={(msg) => { setEditing(null); showToast(msg); load() }} />
    </div>
  )
}

function PresetModal({ open, data, onClose, onDone }) {
  const [keys, setKeys] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open && data) setKeys(data.presets.filter((p) => p.common && !p.added).map((p) => p.key))
    setError('')
  }, [open, data])
  if (!open || !data) return null
  async function go() {
    setBusy(true)
    try {
      const r = await tc.addHolidayPresets(data.year, keys)
      onDone(r.added)
    } catch (e) {
      setError(e.message || 'Could not add the holidays.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="md"
      title={`US holidays for ${data.year}`}
      subtitle="Dates move to Friday or Monday when the holiday falls on a weekend."
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={go} disabled={busy || !keys.length}>{busy ? 'Adding…' : `Add ${keys.length || ''} holidays`}</Button></>}
    >
      <Alert>{error}</Alert>
      <div className="grid gap-1">
        {data.presets.map((p) => (
          <label key={p.key} className={`flex items-center gap-2.5 rounded-[5px] px-2 py-1.5 text-[13.5px] ${p.added ? 'text-mist-500' : 'text-ink-900 hover:bg-mist-25'}`}>
            <input
              type="checkbox"
              disabled={p.added}
              checked={p.added || keys.includes(p.key)}
              onChange={() => setKeys((k) => (k.includes(p.key) ? k.filter((x) => x !== p.key) : [...k, p.key]))}
            />
            <span className="flex-1 font-medium">{p.name}</span>
            <span className="font-mono text-[12.5px] text-mist-600">{fmtDay(p.date)}</span>
            {p.added && <span className="text-[12px]">Added</span>}
          </label>
        ))}
      </div>
    </Modal>
  )
}

function HolidayModal({ holiday, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', date: '', recurring: true })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (holiday) setForm({ name: holiday.name || '', date: holiday.date || '', recurring: holiday.recurring ?? true })
    setError('')
  }, [holiday])
  if (!holiday) return null
  const isNew = !holiday.id
  async function go() {
    setBusy(true)
    try {
      if (isNew) await tc.addHoliday(form)
      else await tc.updateHoliday(holiday.id, form)
      onDone(isNew ? 'Holiday added' : 'Holiday saved')
    } catch (e) {
      setError(e.message || 'Could not save the holiday.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="md"
      title={isNew ? 'Add a holiday' : 'Edit holiday'}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={go} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}
    >
      <Alert>{error}</Alert>
      <div className="grid gap-3">
        <label className={LABEL}>
          Name
          <input className={INPUT} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Practice anniversary" />
        </label>
        <label className={LABEL}>
          Date
          <input type="date" className={INPUT} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </label>
        <label className="flex items-center gap-2 text-[13px] text-ink-900">
          <input type="checkbox" checked={form.recurring} onChange={(e) => setForm({ ...form, recurring: e.target.checked })} />
          Every year (added for next year automatically)
        </label>
      </div>
    </Modal>
  )
}

/* ═══ Rules ══════════════════════════════════════════════════════════ */

function RulesTab() {
  const [rules, setRules] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [blackout, setBlackout] = useState(null)
  const [toast, showToast] = useToast()

  const load = useCallback(() => tc.timeOffRules().then((r) => {
    setRules(r)
    setForm({
      autoApprove: r.autoApprove,
      limit: r.maxOffPerDay != null,
      maxOffPerDay: r.maxOffPerDay != null ? String(r.maxOffPerDay) : '2',
      notice: r.minNoticeDays != null,
      minNoticeDays: r.minNoticeDays != null ? String(r.minNoticeDays) : '14',
      removeShifts: r.removeShifts,
      trackBalances: r.trackBalances,
    })
    setError('')
  }).catch((e) => setError(e.message || 'Could not load the rules.')), [])
  useEffect(() => { load() }, [load])

  async function save() {
    setBusy(true)
    setError('')
    try {
      await tc.saveTimeOffRules({
        autoApprove: form.autoApprove,
        maxOffPerDay: form.limit ? Number(form.maxOffPerDay) : 0,
        minNoticeDays: form.notice ? Number(form.minNoticeDays) : 0,
        removeShifts: form.removeShifts,
        trackBalances: form.trackBalances,
      })
      showToast('Rules saved')
      load()
    } catch (e) {
      setError(e.message || 'Could not save the rules.')
    } finally {
      setBusy(false)
    }
  }

  if (!form) return <><Alert>{error}</Alert>{!error && <p className="text-[13px] text-mist-600">Loading…</p>}</>
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {toast}
      <div className="lg:col-span-2"><Alert>{error}</Alert></div>
      <Card title="Approvals" subtitle="Let the rules approve time off, so managers only see the exceptions">
        <div className="grid gap-3">
          <Check checked={form.autoApprove} onChange={set('autoApprove')} title="Approve requests automatically when they meet every rule"
            hint="Enough balance, enough notice, not on blackout dates and not over the daily limit. Anything else waits for a manager, with the reason." />
          <Check checked={form.limit} onChange={set('limit')} title="Limit how many people can be off on the same day" />
          {form.limit && (
            <label className={`${LABEL} ml-6`}>
              Most people off per day
              <input type="number" min="1" className={`${INPUT} w-32`} value={form.maxOffPerDay} onChange={set('maxOffPerDay')} />
            </label>
          )}
          <Check checked={form.notice} onChange={set('notice')} title="Ask for vacation and personal time off in advance" hint="Sick time and bereavement can always be asked for." />
          {form.notice && (
            <label className={`${LABEL} ml-6`}>
              Days of notice
              <input type="number" min="1" className={`${INPUT} w-32`} value={form.minNoticeDays} onChange={set('minNoticeDays')} />
            </label>
          )}
        </div>
      </Card>
      <Card title="Balances and schedule">
        <div className="grid gap-3">
          <Check checked={form.trackBalances} onChange={set('trackBalances')} title="Limit time off to the balance"
            hint="Vacation and personal use paid time off; sick uses sick time. Holiday, bereavement and unpaid leave don't use a balance." />
          <Check checked={form.removeShifts} onChange={set('removeShifts')} title="Remove scheduled shifts when time off is approved"
            hint="So nobody is marked late or a no-show for a day they're off." />
        </div>
      </Card>
      {rules.canEdit && (
        <div className="flex justify-end lg:col-span-2">
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save rules'}</Button>
        </div>
      )}
      <div className="lg:col-span-2">
        <Card
          title="Blackout dates"
          subtitle="Vacation and personal time off can't be asked for on these days"
          actions={<Button size="sm" onClick={() => setBlackout({})}><Icon name="plus" className="h-4 w-4" /> Add blackout dates</Button>}
          bodyClassName="p-0"
        >
          <DataTable
            columns={[
              { key: 'name', label: 'Name', render: (b) => <span className="font-semibold">{b.name}</span> },
              { key: 'startDate', label: 'Dates', nowrap: true, render: (b) => (b.startDate === b.endDate ? fmtDay(b.startDate) : `${fmtDay(b.startDate)} – ${fmtDay(b.endDate)}`) },
            ]}
            rows={rules.blackouts}
            onRowClick={(b) => setBlackout(b)}
            empty="No blackout dates."
            actions={(rows) => [deleteAction(rows, {
              one: 'blackout', many: 'blackouts', message: 'Time off can be asked for on these days again.',
              remove: (r) => tc.deleteBlackout(r.id),
              after: (res) => { showToast(bulkResult('deleted', res), res.failed ? 'error' : undefined); load() },
            })]}
          />
        </Card>
      </div>
      <BlackoutModal item={blackout} onClose={() => setBlackout(null)} onDone={(msg) => { setBlackout(null); showToast(msg); load() }} />
    </div>
  )
}

function BlackoutModal({ item, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', startDate: '', endDate: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (item) setForm({ name: item.name || '', startDate: item.startDate || '', endDate: item.endDate || '' })
    setError('')
  }, [item])
  if (!item) return null
  async function go() {
    setBusy(true)
    try {
      if (item.id) await tc.updateBlackout(item.id, form)
      else await tc.addBlackout(form)
      onDone(item.id ? 'Blackout dates saved' : 'Blackout dates added')
    } catch (e) {
      setError(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="md"
      title={item.id ? 'Edit blackout dates' : 'Add blackout dates'}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={go} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}
    >
      <Alert>{error}</Alert>
      <div className="grid gap-3">
        <label className={LABEL}>
          Name
          <input className={INPUT} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Year-end audit" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>
            First day
            <input type="date" className={INPUT} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value, endDate: form.endDate || e.target.value })} />
          </label>
          <label className={LABEL}>
            Last day
            <input type="date" className={INPUT} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </label>
        </div>
      </div>
    </Modal>
  )
}

function Check({ checked, onChange, title, hint }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] text-ink-900">
      <input type="checkbox" className="mt-0.5" checked={Boolean(checked)} onChange={onChange} />
      <span>
        <span className="font-medium">{title}</span>
        {hint && <span className="block text-mist-600">{hint}</span>}
      </span>
    </label>
  )
}
