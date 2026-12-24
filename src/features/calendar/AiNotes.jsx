import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Alert, Button, INPUT, Loading, Modal, Pill, fmtRelative } from '../crm/ui'
import { useTeam } from '../workspace/kit'
import { AI_NOTES_LABEL, calendarApi } from './calendarApi'

/*
 * AI meeting notes (phase 7): made from Google Meet's transcript after the meeting. The organizer reviews the
 * draft, fixes it, and approves it; only then are notes saved and tasks made. Nothing is sent to anyone.
 */

const TONE = { WAITING: 'gray', NO_TRANSCRIPT: 'amber', DRAFT: 'amber', APPROVED: 'green', DISCARDED: 'gray', FAILED: 'red' }
const DESTINATION = {
  CRM: 'the linked CRM records (notes on the timeline, tasks in CRM)',
  PROJECT: 'the project (tasks on the project board)',
  WORKSPACE: 'My work (tasks for the people you choose)',
}

/** The "AI notes" part of the event panel. autoOpen opens the review when the draft is ready (from the bell). */
export function AiNotesSection({ event, autoOpen = false, onToast }) {
  const [state, setState] = useState({ id: null, notes: null, error: '' })
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [opened, setOpened] = useState(false)

  useEffect(() => {
    let live = true
    calendarApi.aiNotes(event.id)
      .then((notes) => { if (live) setState({ id: event.id, notes, error: '' }) })
      .catch((err) => { if (live) setState({ id: event.id, notes: null, error: err.status === 404 ? '' : err.message || 'Could not load the AI notes.' }) })
    return () => { live = false }
  }, [event.id, version])

  const loaded = state.id === event.id ? state : { notes: null, error: '' }
  const n = loaded.notes
  if (autoOpen && !opened && n?.status === 'DRAFT' && event.organizerSelf) {
    setOpened(true)
    setReviewing(true)
  }

  async function checkNow() {
    setBusy(true)
    try {
      const next = await calendarApi.aiNotesCheck(event.id)
      setState({ id: event.id, notes: next, error: '' })
      onToast?.(next.status === 'DRAFT' ? 'AI notes are ready to review' : 'Checked with Google')
    } catch (err) {
      setState((s) => ({ ...s, error: err.message }))
    } finally {
      setBusy(false)
    }
  }

  if (!n && !loaded.error) return <Block><Loading /></Block>
  if (!n) return loaded.error ? <Block><p className="m-0 text-[12.5px] text-danger-600">{loaded.error}</p></Block> : null
  const organizer = event.organizerSelf
  const ended = new Date(event.endsAt) < new Date()

  return (
    <Block>
      <div className="flex items-center gap-2">
        {n.status ? <Pill tone={TONE[n.status] || 'gray'} dot>{AI_NOTES_LABEL[n.status] || n.status}</Pill> : <span className="text-mist-500">Not asked for</span>}
        {n.updatedAt && <span className="text-[11.5px] text-mist-500">{fmtRelative(n.updatedAt)}</span>}
      </div>
      {n.status === 'WAITING' && (
        <p className="m-0 mt-1.5 text-[12.5px] leading-[1.45] text-mist-600">
          {ended
            ? 'Utessa checks for Google’s transcript every few minutes after the meeting ends.'
            : 'After the meeting, Utessa reads Google’s transcript and drafts notes for you. Turn on transcription in Meet when the call starts.'}
        </p>
      )}
      {loaded.error && <p className="m-0 mt-1.5 text-[12.5px] text-danger-600">{loaded.error}</p>}
      {n.error && n.status !== 'APPROVED' && <p className="m-0 mt-1.5 text-[12.5px] text-mist-600">{n.error}</p>}
      {n.status === 'DRAFT' && organizer && (
        <p className="m-0 mt-1.5 text-[12.5px] text-mist-600">A draft is ready. Nothing is saved until you approve it.</p>
      )}
      {n.status === 'APPROVED' && <ApprovedNotes notes={n} />}
      {organizer && (
        <div className="mt-2 flex flex-wrap gap-2">
          {n.status === 'DRAFT' && <Button size="sm" onClick={() => setReviewing(true)}>Review notes</Button>}
          {ended && ['WAITING', 'NO_TRANSCRIPT', 'FAILED'].includes(n.status) && (
            <Button size="sm" variant="secondary" onClick={checkNow} disabled={busy}>{busy ? 'Checking…' : 'Check now'}</Button>
          )}
        </div>
      )}
      <AiNotesReview
        open={reviewing}
        eventId={event.id}
        title={event.title}
        notes={n}
        onClose={() => setReviewing(false)}
        onDone={(msg) => { setReviewing(false); setVersion((x) => x + 1); onToast?.(msg) }}
      />
    </Block>
  )
}

function Block({ children }) {
  return (
    <div className="border-t border-mist-100 py-3">
      <h4 className="m-0 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-mist-500">AI meeting notes</h4>
      {children}
    </div>
  )
}

function ApprovedNotes({ notes }) {
  return (
    <div className="mt-2 grid gap-2 text-[13px] leading-[1.5] text-mist-700">
      {notes.summary && <p className="m-0 whitespace-pre-line">{notes.summary}</p>}
      {notes.decisions?.length > 0 && (
        <div>
          <div className="text-[12px] font-semibold text-navy">Decisions</div>
          <ul className="m-0 mt-0.5 list-disc pl-5">{notes.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul>
        </div>
      )}
      {notes.actionItems?.length > 0 && (
        <div>
          <div className="text-[12px] font-semibold text-navy">Action items</div>
          <ul className="m-0 mt-0.5 list-disc pl-5">
            {notes.actionItems.map((a, i) => <li key={i}>{a.title}{a.owner ? ` · ${a.owner}` : ''}{a.dueDate ? ` · due ${a.dueDate}` : ''}</li>)}
          </ul>
        </div>
      )}
      {notes.approvedByName && <p className="m-0 text-[11.5px] text-mist-500">Approved by {notes.approvedByName}{notes.approvedAt ? ` ${fmtRelative(notes.approvedAt)}` : ''}.</p>}
    </div>
  )
}

const draftOf = (n) => ({
  summary: n?.summary || '',
  decisions: (n?.decisions || []).join('\n'),
  items: (n?.actionItems || []).map((a, i) => ({
    key: i, title: a.title || '', owner: a.owner || '', dueDate: a.dueDate || '', assigneeUserId: a.assigneeUserId || '', create: a.create !== false,
  })),
})

/** Review, fix and approve (or discard) the AI draft. */
function AiNotesReview({ open, eventId, title, notes, onClose, onDone }) {
  const team = useTeam()
  const [d, setD] = useState(() => draftOf(notes))
  const [seen, setSeen] = useState({ open, notes })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  if (seen.open !== open || seen.notes !== notes) {
    setSeen({ open, notes })
    setD(draftOf(notes))
    setError('')
    setConfirmDiscard(false)
  }

  const body = () => ({
    summary: d.summary.trim(),
    decisions: d.decisions.split('\n').map((x) => x.trim()).filter(Boolean),
    actionItems: d.items.filter((a) => a.title.trim()).map((a) => ({
      title: a.title.trim(), owner: a.owner || null, dueDate: a.dueDate || null, assigneeUserId: a.assigneeUserId || null, create: a.create,
    })),
  })
  const setItem = (key, patch) => setD((s) => ({ ...s, items: s.items.map((a) => (a.key === key ? { ...a, ...patch } : a)) }))

  async function run(which, fn) {
    setBusy(which)
    setError('')
    try {
      await fn()
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setBusy('')
    }
  }
  const save = () => run('save', async () => { await calendarApi.aiNotesSave(eventId, body()); onDone('Draft saved') })
  const approve = () => run('approve', async () => {
    if (!d.summary.trim()) throw new Error('Write a summary before approving.')
    const res = await calendarApi.aiNotesApprove(eventId, body())
    onDone(`Notes approved${res.tasksCreated ? ` · ${res.tasksCreated} task${res.tasksCreated === 1 ? '' : 's'} made` : ''}`)
  })
  const discard = () => run('discard', async () => { await calendarApi.aiNotesDiscard(eventId); onDone('AI notes discarded') })

  if (!open) return null
  // A portal: the side panel around this is transformed, which would trap a fixed-position modal inside it.
  return createPortal(
    <Modal
      open={open}
      size="lg"
      title="Review AI meeting notes"
      subtitle={title || 'Meeting'}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          {confirmDiscard ? (
            <span className="mr-auto flex items-center gap-2 text-[12.5px] text-mist-700">
              Discard this draft?
              <Button size="sm" variant="danger" onClick={discard} disabled={Boolean(busy)}>{busy === 'discard' ? 'Discarding…' : 'Discard'}</Button>
              <Button size="sm" variant="secondary" onClick={() => setConfirmDiscard(false)} disabled={Boolean(busy)}>Keep</Button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmDiscard(true)} className="mr-auto text-[13px] font-semibold text-danger-600 hover:underline">Discard draft</button>
          )}
          <Button variant="secondary" onClick={save} disabled={Boolean(busy)}>{busy === 'save' ? 'Saving…' : 'Save draft'}</Button>
          <Button onClick={approve} disabled={Boolean(busy)}>{busy === 'approve' ? 'Approving…' : 'Approve'}</Button>
        </>
      }
    >
      <div className="grid gap-3.5">
        {error && <Alert>{error}</Alert>}
        <Alert tone="info">
          Written by AI from the Meet transcript. Check names, numbers and dates before you approve. Approved notes and ticked tasks go to {DESTINATION[notes?.destination] || 'My work'}.
        </Alert>
        <label className="block text-[12.5px] font-semibold text-navy">Summary
          <textarea className={INPUT} rows={5} value={d.summary} onChange={(e) => setD((s) => ({ ...s, summary: e.target.value }))} maxLength={8000} />
        </label>
        <label className="block text-[12.5px] font-semibold text-navy">Decisions <span className="font-normal text-mist-500">(one per line)</span>
          <textarea className={INPUT} rows={3} value={d.decisions} onChange={(e) => setD((s) => ({ ...s, decisions: e.target.value }))} />
        </label>
        <div>
          <div className="text-[12.5px] font-semibold text-navy">Action items</div>
          {d.items.length === 0 && <p className="m-0 mt-1 text-[12.5px] text-mist-500">No action items found.</p>}
          <ul className="m-0 mt-1.5 list-none space-y-1.5 p-0">
            {d.items.map((a) => (
              <li key={a.key} className="grid grid-cols-[auto_1fr_170px_140px_auto] items-center gap-2 rounded-[5px] border border-mist-100 px-2 py-1.5">
                <input type="checkbox" checked={a.create} onChange={(e) => setItem(a.key, { create: e.target.checked })} title="Make a task" />
                <input className={`${INPUT} mt-0`} value={a.title} onChange={(e) => setItem(a.key, { title: e.target.value })} placeholder="What needs doing" />
                <select className={`${INPUT} mt-0`} value={a.assigneeUserId} onChange={(e) => setItem(a.key, { assigneeUserId: e.target.value })} title={a.owner ? `The transcript says: ${a.owner}` : undefined}>
                  <option value="">{a.owner ? `Assign (${a.owner})` : 'Assign to you'}</option>
                  {team.map((m) => <option key={m.userId} value={m.userId}>{m.you ? `${m.fullName} (you)` : m.fullName}</option>)}
                </select>
                <input className={`${INPUT} mt-0`} type="date" value={a.dueDate} onChange={(e) => setItem(a.key, { dueDate: e.target.value })} />
                <button type="button" onClick={() => setD((s) => ({ ...s, items: s.items.filter((x) => x.key !== a.key) }))} className="px-1 text-[16px] leading-none text-mist-400 hover:text-danger-600" aria-label="Remove">×</button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setD((s) => ({ ...s, items: [...s.items, { key: Date.now(), title: '', owner: '', dueDate: '', assigneeUserId: '', create: true }] }))}
            className="mt-1.5 text-[12.5px] font-semibold text-brand-700 hover:underline"
          >
            Add action item
          </button>
          <p className="m-0 mt-1 text-[11.5px] text-mist-500">Ticked items become tasks when you approve.</p>
        </div>
        {notes?.transcriptKept === false && <p className="m-0 text-[11.5px] text-mist-500">The transcript itself is not kept in Utessa.</p>}
      </div>
    </Modal>,
    document.body,
  )
}
