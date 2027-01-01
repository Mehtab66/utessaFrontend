import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Alert, Avatar, Button, DataTable, FilterSelect, PageHeader, Pill, SearchInput, Toolbar, bulkResult, eachRow, fmtDate, useAsync, useToast } from '../crm/ui'
import { downloadCsv } from '../crm/spreadsheet'
import { ops } from './opsApi'
import { LinkButton, searchHit, today } from './opsShared'
import { CHECK_SOURCES, ReviewModal, checkState, listProblems, sourceName } from './officialChecks'

const AUTOMATIC = ['OIG', 'SAM', 'NPI']

/** Everyone who works here, checked against the federal exclusion lists and the NPI registry. */
export default function OfficialChecksPage() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => ops.checks(), [])
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [review, setReview] = useState(null)
  const [toast, showToast] = useToast()

  const lists = useMemo(() => data?.lists || [], [data])
  const rows = useMemo(() => (data?.people || []).map((p) => {
    const states = Object.fromEntries(AUTOMATIC.map((s) => [s, checkState(s, p, lists)]))
    return { ...p, id: p.staffId, states, open: p.findings.filter((f) => f.status === 'OPEN'), confirmed: p.findings.filter((f) => f.status === 'CONFIRMED') }
  }), [data, lists])
  const is = {
    review: (r) => r.open.length > 0,
    confirmed: (r) => r.confirmed.length > 0,
    waiting: (r) => AUTOMATIC.some((s) => ['Not checked yet', 'Could not check'].includes(r.states[s][0])),
    providers: (r) => r.provider,
    staff: (r) => !r.provider,
  }
  const count = (k) => rows.filter(is[k]).length
  const shown = rows.filter((r) => searchHit(q, [r.name, r.jobTitle, r.npi, ...r.findings.map((f) => f.title)]) && (filter === 'ALL' || is[filter](r)))
  const lastChecked = (r, s) => r.latest.find((c) => c.source === s && c.result !== 'NONE')?.checkedAt

  function exportRows() {
    downloadCsv(`official-checks-${today()}.csv`, [
      ['Name', 'Type', 'Job title', 'NPI', ...AUTOMATIC.flatMap((s) => [sourceName(s), `${sourceName(s)} last checked`]), 'To review', 'Confirmed'],
      ...shown.map((r) => [r.name, r.provider ? 'Provider' : 'Staff', r.jobTitle, r.npi, ...AUTOMATIC.flatMap((s) => [r.states[s][0], lastChecked(r, s)?.slice(0, 10) || '']),
        r.open.map((f) => f.title).join('; '), r.confirmed.map((f) => `${f.title} (${f.reason || ''})`).join('; ')]),
    ])
  }

  const columns = [
    {
      key: 'name', label: 'Person',
      render: (r) => (
        <button type="button" onClick={() => navigate(`/app/${r.provider ? 'providers' : 'staff'}/${r.staffId}`)} className="flex items-center gap-2.5 text-left">
          <Avatar name={r.name} size="sm" />
          <span className="min-w-0"><b className="block font-semibold text-ink-950 hover:text-brand-700">{r.name}</b><span className="block break-words text-[12.5px] text-mist-600">{[r.provider ? 'Provider' : 'Staff', r.jobTitle, r.department].filter(Boolean).join(' · ')}</span></span>
        </button>
      ),
    },
    ...AUTOMATIC.map((s) => ({
      key: s, label: sourceName(s), sortValue: (r) => r.states[s][0],
      render: (r) => (
        <span className="flex flex-col items-start gap-0.5">
          <Pill tone={r.states[s][1]}>{r.states[s][0]}</Pill>
          {lastChecked(r, s) && <span className="text-[12px] text-mist-600">{fmtDate(lastChecked(r, s))}</span>}
        </span>
      ),
    })),
    {
      key: 'open', label: 'To review', sortValue: (r) => r.open.length * 100 + r.confirmed.length,
      render: (r) => (r.open.length || r.confirmed.length ? (
        <ul className="m-0 list-none space-y-1 p-0 text-[13px]">
          {[...r.open, ...r.confirmed].map((f) => (
            <li key={f.id}>{f.title} <LinkButton onClick={() => setReview({ finding: f, name: r.name })}>{f.status === 'OPEN' ? 'Review' : 'Change answer'}</LinkButton></li>
          ))}
        </ul>
      ) : '—'),
    },
  ]

  const dates = lists.filter((l) => l.listDate).map((l) => `${sourceName(l.source)} of ${fmtDate(l.listDate)}`).join(', ')
  const notSetUp = lists.filter((l) => !l.setUp)
  return (
    <div>
      <PageHeader
        title="Official checks"
        count={loading ? null : rows.length}
        subtitle={lists.some((l) => l.source === 'SAM' && !l.setUp)
          ? 'Everyone who works here, checked against the OIG exclusion list and the NPI registry. SAM.gov is not set up yet, so those results stay empty until a SAM.gov API key is added.'
          : 'Everyone who works here, checked against the federal exclusion lists and the NPI registry. New and changed people are checked within the hour, and everyone again when a new list comes.'}
        actions={<Button variant="secondary" onClick={exportRows} disabled={!shown.length}>Export</Button>}
      />
      <Alert>{error}</Alert>
      {listProblems(lists).map((t) => <Alert key={t}>{t}</Alert>)}
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search person, NPI…" />
        <FilterSelect
          label="Show"
          value={filter}
          onChange={setFilter}
          allLabel="Everyone"
          allCount={rows.length}
          options={[
            { value: 'review', label: 'To review', count: count('review') },
            { value: 'confirmed', label: 'Confirmed problems', count: count('confirmed') },
            { value: 'waiting', label: 'Not checked yet', count: count('waiting') },
            { value: 'providers', label: 'Providers', count: count('providers') },
            { value: 'staff', label: 'Staff', count: count('staff') },
          ]}
        />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={shown}
        loading={loading}
        actions={(sel) => [{
          label: 'Check now',
          tone: 'primary',
          onClick: async () => { const r = await eachRow(sel, (x) => ops.runChecks(x.staffId)); showToast(bulkResult('checked', r), r.failed ? 'error' : undefined); reload() },
        }]}
        empty={rows.length ? 'Nobody matches this search or filter.' : 'No providers or staff yet.'}
      />
      <p className="mt-3 text-[12.5px] text-mist-600">
        {dates ? `Lists in use: ${dates}. ` : ''}{notSetUp.map((l) => `${sourceName(l.source)}: not set up yet. `)}
        A possible match can be someone else with the same name, so a person always decides. Official websites: {['OIG', 'SAM'].map((s, i) => (
          <span key={s}>{i ? ' and ' : ''}<a href={CHECK_SOURCES[s][1]} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">{s === 'OIG' ? 'OIG' : 'SAM.gov'}</a></span>
        ))}.
      </p>
      <ReviewModal finding={review?.finding} name={review?.name} onClose={() => setReview(null)} onSaved={() => { setReview(null); showToast('Answer saved'); reload() }} />
      {toast}
    </div>
  )
}
