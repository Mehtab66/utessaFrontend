import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Avatar, Button, DataTable, FilterSelect, PageHeader, Pill, SearchInput, Toolbar, useAsync, fmtDate } from '../crm/ui'
import { downloadCsv } from '../crm/spreadsheet'
import { ops } from './opsApi'
import { openItemTone, searchHit, today } from './opsShared'

/** Small icon and one-line description for each column in the + list. */
const COMPLIANCE_COLUMN_INFO = {
  name: ['person', 'Provider, links to the profile'],
  status: ['status', 'Status and open compliance items'],
  readiness: ['progress', 'Share of compliance checks that pass'],
  payers: ['progress', 'Insurance credentialing approved'],
  privs: ['progress', 'Hospital privileges granted'],
  cme: ['progress', 'CME credits earned this cycle'],
}

const STATE_LABEL = { EXPIRED: 'Expired', ACTION: 'Action needed', MISSING: 'Missing', DUE: 'Due soon' }
const STATUS_TONE = { 'Action needed': 'red', 'Renewal coming up': 'amber', 'Enrollment in progress': 'blue', 'Fully compliant': 'green' }

function itemWhen(i) {
  if (i.state === 'MISSING') return 'Not on file'
  if (i.days == null) return i.dueOn ? fmtDate(i.dueOn) : ''
  if (i.days < 0) return `${fmtDate(i.dueOn)} · ${Math.abs(i.days)}d ago`
  return `${fmtDate(i.dueOn)} · ${i.days}d`
}

/** Every provider's compliance in one list: credentials, payers, privileges and tracker dates. */
const COMPLIANCE_DEFAULT_COLUMNS = ['name', 'status', 'readiness', 'payers', 'privs', 'cme']
const COMPLIANCE_COLUMN_TABS = [{ key: 'details', label: 'Compliance', caption: 'Readiness, open items, payers, privileges and CME' }]
const NOTE_KEY = 'utessa.compliance.newChecks2'
const countState = (r, state) => r.openItems.filter((i) => i.state === state).length
const nextDue = (r) => r.openItems.filter((i) => i.dueOn).sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0]

export default function ProviderCompliancePage() {
  const navigate = useNavigate()
  const [noteSeen, setNoteSeen] = useState(() => { try { return localStorage.getItem(NOTE_KEY) === '1' } catch { return false } })
  const hideNote = () => { setNoteSeen(true); try { localStorage.setItem(NOTE_KEY, '1') } catch { /* private window: it shows again next time */ } }
  const { data, loading, error } = useAsync(() => ops.compliance(), [])
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [kind, setKind] = useState('ALL')
  const [open, setOpen] = useState(null)

  const rows = useMemo(() => (data || []).map((p) => ({ ...p, id: p.staffId })), [data])
  const kinds = useMemo(() => [...new Set(rows.flatMap((r) => r.openItems.map((i) => i.kind)))].sort(), [rows])

  const counts = useMemo(() => ({
    all: rows.length,
    ok: rows.filter((r) => r.status === 'Fully compliant').length,
    enrolling: rows.filter((r) => r.status === 'Enrollment in progress').length,
    open: rows.filter((r) => r.openItems.length > 0).length,
    due: rows.filter((r) => r.openItems.some((i) => i.state === 'DUE')).length,
    expired: rows.filter((r) => r.openItems.some((i) => i.state === 'EXPIRED')).length,
    missing: rows.filter((r) => r.openItems.some((i) => i.state === 'MISSING')).length,
    payer: rows.filter((r) => r.openItems.some((i) => i.kind === 'Payer' && i.state === 'ACTION')).length,
    cme: rows.filter((r) => r.cmeNeeded > 0 && r.cmeCredits < r.cmeNeeded).length,
  }), [rows])

  const shown = rows.filter((r) => {
    // Name and status, or any open item: what it is, its type, its state and its due date (as shown or as written)
    if (!searchHit(q, [r.name, r.status, ...r.openItems.flatMap((i) => [i.label, i.kind, STATE_LABEL[i.state]])], r.openItems.map((i) => i.dueOn))) return false
    if (kind !== 'ALL' && !r.openItems.some((i) => i.kind === kind)) return false
    switch (filter) {
      case 'ok': return r.status === 'Fully compliant'
      case 'enrolling': return r.status === 'Enrollment in progress'
      case 'open': return r.openItems.length > 0
      case 'expired': return r.openItems.some((i) => i.state === 'EXPIRED')
      case 'due': return r.openItems.some((i) => i.state === 'DUE')
      case 'missing': return r.openItems.some((i) => i.state === 'MISSING')
      case 'payer': return r.openItems.some((i) => i.kind === 'Payer' && i.state === 'ACTION')
      case 'cme': return r.cmeNeeded > 0 && r.cmeCredits < r.cmeNeeded
      default: return true
    }
  })

  const columns = [
    {
      key: 'name',
      label: 'Provider',
      locked: true,
      render: (r) => (
        <button type="button" onClick={() => navigate(`/app/providers/${r.staffId}`)} className="flex items-center gap-2.5 text-left">
          <Avatar name={r.name} size="sm" />
          <b className="font-semibold text-ink-950 hover:text-brand-700">{r.name}</b>
        </button>
      ),
    },
    {
      key: 'status',
      label: 'Status & compliance',
      sortValue: (r) => r.openItems.length,
      render: (r) => (
        <div className="flex flex-col items-start gap-1">
          <Pill tone={STATUS_TONE[r.status] || 'gray'} dot>{r.status}</Pill>
          {r.openItems.length > 0 && (
            <button type="button" className="text-[12.5px] font-semibold text-brand-700 hover:underline" onClick={() => setOpen(open === r.staffId ? null : r.staffId)}>
              {r.openItems.length} item{r.openItems.length === 1 ? '' : 's'} · Next: {r.openItems[0].label}
            </button>
          )}
          {(open === r.staffId || (q.trim() && r.openItems.some((i) => searchHit(q, [i.label, i.kind, STATE_LABEL[i.state]], [i.dueOn])))) && (
            <ul className="m-0 mt-1 list-none space-y-1 p-0">
              {r.openItems.map((i, k) => (
                <li key={k} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <Pill tone={openItemTone(i)}>{STATE_LABEL[i.state]}</Pill>
                  <span className="text-ink-950">{i.label}</span>
                  <span className="text-mist-500">{itemWhen(i)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ),
    },
    {
      key: 'readiness',
      label: 'Readiness',
      render: (r) => (
        <span className="inline-flex items-center gap-2">
          <span className="h-1.5 w-16 overflow-hidden rounded-sm bg-mist-100">
            <i className={`block h-full rounded-sm ${r.readiness >= 90 ? 'bg-brand-600' : r.readiness >= 70 ? 'bg-sun-400' : 'bg-danger-500'}`} style={{ width: `${r.readiness}%` }} />
          </span>
          <b className="font-mono text-[12.5px] font-semibold">{r.readiness}%</b>
        </span>
      ),
    },
    { key: 'payers', label: 'Payers approved', sortValue: (r) => r.payersApproved, render: (r) => (r.payersTotal ? `${r.payersApproved} of ${r.payersTotal}` : 'None started') },
    { key: 'privs', label: 'Privileges', sortValue: (r) => r.privilegesGranted, render: (r) => (r.privilegesTotal ? `${r.privilegesGranted} of ${r.privilegesTotal}` : '—') },
    {
      key: 'cme',
      label: 'CME',
      sortValue: (r) => (r.cmeNeeded ? r.cmeCredits / r.cmeNeeded : 1),
      render: (r) => (r.cmeNeeded ? (
        <span className="flex flex-col">
          <span>{r.cmeCredits}/{r.cmeNeeded} credits</span>
          <span className={`text-[12px] ${r.cmeCredits >= r.cmeNeeded ? 'text-success-600' : 'text-sun-700'}`}>{r.cmeCredits >= r.cmeNeeded ? 'Complete' : 'Short'}{r.cmeCycleEnds ? ` · cycle ends ${fmtDate(r.cmeCycleEnds)}` : ''}</span>
        </span>
      ) : '—'),
    },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'checks', label: 'Checks passed', desc: 'Compliance checks that pass', type: 'progress', nowrap: true, sortValue: (r) => r.checksOk, render: (r) => (r.checks ? `${r.checksOk} of ${r.checks}` : null) },
    { key: 'expired', label: 'Expired', desc: 'Items already expired', type: 'number', nowrap: true, sortValue: (r) => countState(r, 'EXPIRED'), render: (r) => `${countState(r, 'EXPIRED')}`, tone: (r) => (countState(r, 'EXPIRED') ? 'red' : null) },
    { key: 'missing', label: 'Missing', desc: 'Items not on file', type: 'number', nowrap: true, sortValue: (r) => countState(r, 'MISSING'), render: (r) => `${countState(r, 'MISSING')}`, tone: (r) => (countState(r, 'MISSING') ? 'amber' : null) },
    { key: 'nextDue', label: 'Next due', desc: 'Earliest open item with a date', type: 'date', nowrap: true, sortValue: (r) => nextDue(r)?.dueOn || '9999', render: (r) => (nextDue(r) ? `${nextDue(r).label} · ${fmtDate(nextDue(r).dueOn)}` : null) },
    { key: 'cmeCycleEnds', label: 'CME cycle ends', desc: 'End of the current CME cycle', type: 'date', nowrap: true, render: (r) => (r.cmeCycleEnds ? fmtDate(r.cmeCycleEnds) : null) },
  ]

  function exportRows() {
    const items = (r, state) => r.openItems.filter((i) => i.state === state).map((i) => (i.dueOn ? `${i.label} (${i.dueOn})` : i.label)).join('; ')
    downloadCsv(`provider-compliance-${today()}.csv`, [
      ['Provider', 'Status', 'Readiness %', 'Expired', 'Action needed', 'Missing', 'Due in 90 days', 'Payers approved', 'Payers', 'Privileges granted', 'Privileges', 'CME credits', 'CME needed'],
      ...shown.map((r) => [r.name, r.status, r.readiness, ...['EXPIRED', 'ACTION', 'MISSING', 'DUE'].map((s) => items(r, s)), r.payersApproved, r.payersTotal, r.privilegesGranted, r.privilegesTotal, r.cmeCredits, r.cmeNeeded]),
    ])
  }

  return (
    <div>
      <PageHeader
        title="Provider compliance"
        count={loading ? null : rows.length}
        subtitle="Everyone who bills under their own NPI: licenses, DEA, CAQH, official checks, payer enrollment, privileges, malpractice and CME in one list. Click a name for the full profile."
        actions={<Button variant="secondary" onClick={exportRows} disabled={!shown.length}>Export</Button>}
      />
      <Alert>{error}</Alert>
      {!noteSeen && rows.length > 0 && (
        <Alert tone="info">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>Some scores are lower than before. CAQH attestation dates and problems found by official checks now count too.</span>
            <Button size="sm" variant="secondary" onClick={hideNote}>Got it</Button>
          </span>
        </Alert>
      )}
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search provider, item, payer, due date…" />
        <FilterSelect
          label="Compliance"
          value={filter}
          onChange={setFilter}
          allLabel="All providers"
          allCount={counts.all}
          options={[
            { value: 'ok', label: 'Fully compliant', count: counts.ok },
            { value: 'enrolling', label: 'Enrollment in progress', count: counts.enrolling },
            { value: 'open', label: 'Has open items', count: counts.open },
            { value: 'expired', label: 'Expired', count: counts.expired },
            { value: 'due', label: 'Due in 90 days', count: counts.due },
            { value: 'missing', label: 'Missing credentials or documents', count: counts.missing },
            { value: 'payer', label: 'Payer needs action', count: counts.payer },
            { value: 'cme', label: 'CME behind', count: counts.cme },
          ]}
        />
        <FilterSelect label="Item type" value={kind} onChange={setKind} allLabel="Any item" allCount={counts.all} options={kinds.map((k) => ({ value: k, label: k, count: rows.filter((r) => r.openItems.some((i) => i.kind === k)).length }))} />
      </Toolbar>
      <DataTable
        columns={columns}
        tableKey="compliance"
        columnInfo={COMPLIANCE_COLUMN_INFO}
        defaultColumns={COMPLIANCE_DEFAULT_COLUMNS}
        columnTabs={COMPLIANCE_COLUMN_TABS}
        rows={shown}
        loading={loading}
        empty={rows.length ? 'No providers match this search or these filters.' : 'No providers yet. Register providers on the Providers page.'}
      />
    </div>
  )
}
