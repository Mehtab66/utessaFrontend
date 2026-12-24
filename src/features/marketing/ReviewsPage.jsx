import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Alert, Button, Card, DataTable, Modal, PageHeader, PatientPicker, PromptModal, Segmented, Tabs, fmtDateTime, useAsync, useCanOpen, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { crm } from '../crm/crmApi'
import { mkt } from './marketingApi'
import { CHANNELS, INPUT, IssueList, LABEL, channelLabel } from './mktShared'

function Stars({ value }) {
  if (!value) return <span className="text-mist-500">—</span>
  return <span className="font-semibold tracking-[0.05em] text-sun-600" aria-label={`${value} of 5`}>{'★'.repeat(value)}<span className="text-mist-300">{'★'.repeat(5 - value)}</span></span>
}

/**
 * Review requests. Everyone asked gets the same public review link, whatever they rate (no review
 * gating, as the FTC and Google require). Low private ratings open a follow-up for staff.
 */
export default function ReviewsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'requests'
  const { data, loading, error, reload } = useAsync(() => mkt.reviews(), [])
  const [asking, setAsking] = useState(false)
  const [closing, setClosing] = useState(null)
  const [toast, showToast] = useToast()
  const canSettings = useCanOpen()('/app/marketing/settings')

  const rows = (data?.rows || []).filter((r) => tab !== 'followup' || r.followUp === 'OPEN')
  const columns = [
    { key: 'name', label: 'Patient', locked: true, render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: 'channel', label: 'Sent by', render: (r) => channelLabel(r.channel) },
    { key: 'status', label: 'Request', tone: (r) => ({ SENT: 'green', QUEUED: 'amber', FAILED: 'red' }[r.status] || 'gray'), render: (r) => ({ SENT: 'Sent', QUEUED: 'Waiting', FAILED: 'Failed', SKIPPED: 'Skipped' }[r.status] || r.status) },
    { key: 'why', label: 'Why skipped', render: (r) => r.skipReason || '—' },
    { key: 'rating', label: 'Private rating', sortValue: (r) => r.rating || 0, render: (r) => <Stars value={r.rating} /> },
    { key: 'feedback', label: 'Feedback', render: (r) => (r.feedback ? <span className="line-clamp-2 max-w-xs text-[13px]">{r.feedback}</span> : '—') },
    { key: 'clicked', label: 'Opened review site', render: (r) => (r.clickedReviewAt ? 'Yes' : '—') },
    { key: 'followUp', label: 'Follow-up', tone: (r) => ({ OPEN: 'amber', DONE: 'green' }[r.followUp] || null), render: (r) => ({ OPEN: 'Needed', DONE: 'Done' }[r.followUp] || '—') },
    { key: 'createdAt', label: 'Asked', render: (r) => fmtDateTime(r.createdAt) },
  ]

  return (
    <div>
      {toast}
      <PageHeader
        title="Reviews"
        subtitle="Ask patients how their visit went. Everyone gets your public review link; low ratings come to you first so you can make it right."
        actions={<Button onClick={() => setAsking(true)}><Icon name="star" className="h-4 w-4" /> Ask for reviews</Button>}
      />
      <Alert>{error}</Alert>
      {data && (
        <p className="-mt-2 mb-4 text-[13px] text-mist-700">
          {data.sent} asked · {data.rated} rated{data.average != null && <> · average <b>{data.average}</b> of 5</>} · {data.clickedReview} opened the review site
          {data.openFollowUps > 0 && <> · <b className="text-danger-600">{data.openFollowUps} need follow-up</b></>}
        </p>
      )}
      <Tabs
        tabs={[{ value: 'requests', label: 'All requests' }, { value: 'followup', label: 'Needs follow-up', count: data?.openFollowUps || null }, { value: 'reply', label: 'Reply checker' }]}
        value={tab}
        onChange={(v) => setParams(v === 'requests' ? {} : { tab: v })}
      />
      {tab === 'reply' ? <ReplyChecker /> : (
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          empty={tab === 'followup' ? 'Nothing to follow up.' : 'No review requests yet.'}
          actions={(sel) => [
            sel.some((r) => r.followUp !== 'DONE') && { label: 'Mark followed up', tone: 'primary', onClick: () => setClosing(sel) },
            sel.some((r) => r.followUp === 'DONE') && {
              label: 'Reopen follow-up',
              onClick: async () => { for (const r of sel) await mkt.followUp(r.id, 'OPEN', r.followUpNote); reload() },
            },
          ]}
        />
      )}
      <AskModal
        open={asking}
        canSettings={canSettings}
        onClose={() => setAsking(false)}
        onDone={(res) => { setAsking(false); showToast(`${res.sent} sent${res.skipped ? `, ${res.skipped} skipped` : ''}.`); reload() }}
      />
      <PromptModal
        open={Boolean(closing)}
        title="Mark followed up"
        label="What did you do? (for example: called and apologised for the wait)"
        confirmLabel="Save"
        onClose={() => setClosing(null)}
        onConfirm={async (note) => {
          for (const r of closing) await mkt.followUp(r.id, 'DONE', note)
          setClosing(null)
          showToast('Saved.')
          reload()
        }}
      />
    </div>
  )
}

function AskModal({ open, canSettings, onClose, onDone }) {
  const [channel, setChannel] = useState('SMS')
  const [people, setPeople] = useState([])
  const [pick, setPick] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setPeople([]); setPick(''); setError(''); setResult(null) } }, [open])
  if (!open) return null

  async function send() {
    setBusy(true)
    setError('')
    try {
      const res = await mkt.requestReviews(people.map((p) => p.id), channel)
      if (res.skipped) setResult(res)
      else onDone(res)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open size="md" title="Ask for reviews" subtitle="The message names your practice only. No visit or health details are included." onClose={onClose}
      footer={result ? <Button onClick={() => onDone(result)}>Done</Button> : (
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}{!canSettings && error.includes('settings') && ' Ask an admin to add it.'}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || !people.length} onClick={send}>Send to {people.length || ''}</Button>
        </>
      )}>
      {result ? (
        <div className="space-y-2 text-[13px]">
          <p className="m-0"><b>{result.sent} sent.</b> {result.skipped} skipped:</p>
          {result.rows.filter((r) => r.reason).map((r) => (
            <div key={r.patientId} className="flex justify-between rounded-[5px] border border-mist-200 px-3 py-2"><b>{r.name}</b><span className="text-mist-600">{r.reason}</span></div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <Segmented options={CHANNELS} value={channel} onChange={setChannel} />
          <label className={LABEL}>Add a patient
            <PatientPicker value={pick} lifecycle="PATIENT" onChange={async (id) => {
              setPick('')
              if (!id || people.some((p) => p.id === id)) return
              const p = await crm.patient(id)
              setPeople((list) => [...list, { id, name: p.fullName }])
            }} />
          </label>
          <div className="space-y-1.5">
            {people.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-[5px] border border-mist-200 px-3 py-1.5 text-[13px]">
                <b>{p.name}</b>
                <button type="button" className="text-mist-500 hover:text-danger-600" aria-label={`Remove ${p.name}`} onClick={() => setPeople((l) => l.filter((x) => x.id !== p.id))}>
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <p className="m-0 text-[12px] text-mist-600">Patients without text or email consent, who opted out, or who were asked in the last 90 days are skipped automatically.</p>
        </div>
      )}
    </Modal>
  )
}

function ReplyChecker() {
  const [text, setText] = useState('')
  const [issues, setIssues] = useState(null)
  return (
    <Card title="Check a public reply before you post it" subtitle="Replying to an online review must never confirm the person is your patient or mention their care, even if they did.">
      <label className={LABEL}>Your reply
        <textarea className={INPUT} rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thank you for your feedback. We take every comment seriously. Please call our office so we can talk privately." />
      </label>
      <div className="mt-3"><Button onClick={async () => setIssues((await mkt.replyCheck(text)).issues)}>Check reply</Button></div>
      <IssueList issues={issues} />
    </Card>
  )
}
