import { useEffect, useState } from 'react'
import { api } from '../../shared/api/client'
import { ConfirmModal, DataTable, Modal, useAsync, useToast } from '../crm/ui'
import { PageHeader, StatusPill } from './ui'

const BASE = '/api/v1/platform/jobs'
const STATUS = {
  OK: ['ok', 'Working'],
  PROBLEMS: ['warn', 'Some problems'],
  FAILED: ['bad', 'Failed'],
  INTERRUPTED: ['warn', 'Interrupted'],
  RUNNING: ['info', 'Running now'],
  PAUSED: ['warn', 'Paused'],
  NEVER: ['mute', 'Not run yet'],
}

const when = (v) => (v ? new Date(v).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }) : '—')
const took = (ms) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : ms < 60000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 60000)} min`)
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function repeats(job) {
  if (job.everyMs == null) return 'Every day'
  const s = Math.round(job.everyMs / 1000)
  if (s < 60) return s === 1 ? 'Every second' : `Every ${s} seconds`
  if (s < 3600) return s < 120 ? (s === 60 ? 'Every minute' : `Every ${s} seconds`) : `Every ${Math.round(s / 60)} minutes`
  return s < 7200 ? 'Every hour' : `Every ${Math.round(s / 3600)} hours`
}

const Pill = ({ status }) => {
  const [tone, label] = STATUS[status] || ['mute', status]
  return <StatusPill tone={tone}>{label}</StatusPill>
}

const COLUMNS = [
  {
    key: 'name',
    label: 'Job',
    render: (j) => (
      <div className="min-w-[220px] max-w-[340px]">
        <p className="m-0 font-semibold">{j.name}</p>
        <p className="m-0 mt-0.5 text-[12.5px] text-mist-700">{j.about}</p>
      </div>
    ),
  },
  { key: 'group', label: 'Area', nowrap: true },
  { key: 'status', label: 'Status', nowrap: true, render: (j) => <Pill status={j.status} /> },
  { key: 'everyMs', label: 'Runs', nowrap: true, sortValue: (j) => j.everyMs ?? 86400000, render: repeats },
  { key: 'lastStartedAt', label: 'Last run', nowrap: true, render: (j) => when(j.lastStartedAt) },
  { key: 'nextRunAt', label: 'Next run', nowrap: true, render: (j) => (j.status === 'PAUSED' ? 'Paused' : j.status === 'RUNNING' ? 'After this run' : when(j.nextRunAt)) },
  { key: 'lastMs', label: 'Time taken', align: 'right', nowrap: true, render: (j) => took(j.lastMs) },
]

/** The background work of the whole platform: is it running, when does it run next, and what went wrong. */
export default function JobsPage() {
  const [toastNode, toast] = useToast()
  const { data, loading, error, reload } = useAsync(() => api(BASE), [])
  const [openKey, setOpenKey] = useState(null)
  const [pausing, setPausing] = useState(null)
  const rows = (data || []).map((j) => ({ ...j, id: j.key }))

  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) reload().catch(() => {}) }, 10000)
    return () => clearInterval(t)
  }, [reload])

  const send = async (jobs, action, done) => {
    const failed = []
    for (const j of jobs) {
      try {
        await api(`${BASE}/${j.key}/${action}`, { method: 'POST' })
      } catch (err) {
        failed.push(`${j.name}: ${err.message}`)
      }
    }
    if (failed.length) toast(failed.join(' '), 'error', 6000)
    else toast(done)
    await reload()
  }

  const paused = rows.filter((j) => j.status === 'PAUSED').length
  const bad = rows.filter((j) => j.status === 'FAILED').length

  return (
    <div>
      <PageHeader
        title="Scheduled jobs"
        subtitle="Work Utessa does by itself. Platform admins get an email when a job fails 3 times in a row or stops, and again when it works."
        right={rows.length ? `${plural(rows.length, 'job')}${bad ? `, ${bad} failed` : ''}${paused ? `, ${paused} paused` : ''}` : null}
      />
      {error && <p role="alert" className="mb-4 rounded-[5px] border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm font-semibold text-danger-700">{error}</p>}
      <DataTable
        columns={COLUMNS}
        rows={rows}
        loading={loading && !data}
        pageSize={50}
        empty="No jobs on this server."
        onRowClick={(j) => setOpenKey(j.key)}
        actions={(sel) => [
          { label: 'Run now', onClick: () => send(sel, 'run', sel.length === 1 ? `${sel[0].name} starts in a moment.` : `${sel.length} jobs start in a moment.`), hidden: sel.some((j) => j.status === 'PAUSED') },
          { label: 'Pause', onClick: () => setPausing(sel), hidden: sel.some((j) => j.status === 'PAUSED') },
          { label: 'Resume', onClick: () => send(sel, 'resume', 'Resumed.'), hidden: sel.some((j) => j.status !== 'PAUSED') },
          sel.length === 1 && { label: 'History', onClick: () => setOpenKey(sel[0].key) },
        ].filter((a) => a && !a.hidden)}
      />
      <History job={rows.find((j) => j.key === openKey)} onClose={() => setOpenKey(null)} />
      <ConfirmModal
        open={Boolean(pausing)}
        title={pausing?.length === 1 ? `Pause ${pausing[0].name}?` : `Pause ${pausing?.length} jobs?`}
        message="This stops the work for every practice until somebody resumes it. Runs that are missed are not made up for."
        confirmLabel="Pause"
        onClose={() => setPausing(null)}
        onConfirm={async () => { await send(pausing, 'pause', 'Paused.'); setPausing(null) }}
      />
      {toastNode}
    </div>
  )
}

function History({ job, onClose }) {
  const { data, loading, error } = useAsync(() => (job ? api(`${BASE}/${job.key}/runs`) : Promise.resolve([])), [job?.key, job?.lastStartedAt])
  if (!job) return null
  return (
    <Modal open title={job.name} subtitle={job.about} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm text-brand-950">
        <dl className="m-0 grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
          <dt className="text-mist-700">Status</dt><dd className="m-0"><Pill status={job.status} /></dd>
          <dt className="text-mist-700">Runs</dt><dd className="m-0">{repeats(job)}</dd>
          <dt className="text-mist-700">Last good run</dt><dd className="m-0">{when(job.lastOkAt)}</dd>
          {job.failures > 0 && <><dt className="text-mist-700">Failed</dt><dd className="m-0">{plural(job.failures, 'time')} in a row</dd></>}
          {job.error && <><dt className="text-mist-700">Last error</dt><dd className="m-0 break-words">{job.error}</dd></>}
          {job.pausedAt && <><dt className="text-mist-700">Paused by</dt><dd className="m-0">{job.pausedByName}, {when(job.pausedAt)}</dd></>}
        </dl>
        {job.everyMs != null && job.everyMs < 900000 && <p className="m-0 text-mist-700">This job runs often, so runs with nothing to do are not listed.</p>}
        {error && <p role="alert" className="m-0 font-semibold text-danger-700">{error}</p>}
        <DataTable
          columns={[
            { key: 'startedAt', label: 'Started', nowrap: true, render: (r) => when(r.startedAt) },
            { key: 'status', label: 'Result', nowrap: true, render: (r) => (r.status === 'OK' ? <StatusPill tone="ok">Done</StatusPill> : <Pill status={r.status} />) },
            { key: 'items', label: 'Done', align: 'right', render: (r) => String(r.items) },
            { key: 'problems', label: 'Problems', align: 'right', render: (r) => String(r.problems) },
            { key: 'ms', label: 'Time taken', align: 'right', nowrap: true, render: (r) => took(r.ms) },
            { key: 'error', label: 'Details', sortable: false, render: (r) => [r.error, r.requestedByName && `Started by ${r.requestedByName}`].filter(Boolean).join('. ') },
          ]}
          rows={data || []}
          loading={loading && !data}
          empty="No runs saved yet."
        />
      </div>
    </Modal>
  )
}
