import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Button, Card, DataTable, Modal, PageHeader, Segmented, Toolbar, bulkResult, deleteAction, fmtDateTime, fromLocalInput,
  toLocalInput, useAsync, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { mkt } from './marketingApi'
import { INPUT, IssueList, LABEL } from './mktShared'

const NETWORKS = [['FACEBOOK', 'Facebook'], ['INSTAGRAM', 'Instagram'], ['GOOGLE', 'Google Business'], ['LINKEDIN', 'LinkedIn'], ['X', 'X']]
const netLabel = (n) => NETWORKS.find((x) => x[0] === n)?.[1] || n
const STATUS = { DRAFT: ['gray', 'Draft'], SCHEDULED: ['blue', 'Scheduled'], POSTED: ['green', 'Posted'] }

/** Plan social posts on a calendar. You post in each network, then mark the post as posted. */
export default function SocialPage() {
  const { data, loading, error, reload } = useAsync(() => mkt.socialPosts(), [])
  const [view, setView] = useState('calendar')
  const [editing, setEditing] = useState(null)
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [toast, showToast] = useToast()

  const columns = [
    { key: 'body', label: 'Post', locked: true, render: (p) => <span className="line-clamp-2 max-w-md">{p.body}</span> },
    { key: 'networks', label: 'Where', render: (p) => p.networks.map(netLabel).join(', ') || '—' },
    { key: 'status', label: 'Status', tone: (p) => STATUS[p.status]?.[0], render: (p) => STATUS[p.status]?.[1] },
    { key: 'scheduledFor', label: 'Planned for', render: (p) => fmtDateTime(p.scheduledFor) || '—' },
    { key: 'check', label: 'Privacy check', tone: (p) => (p.issues.some((i) => i.level === 'ERROR') ? 'red' : null), render: (p) => (p.issues.some((i) => i.level === 'ERROR') ? 'Needs a fix' : 'OK') },
  ]

  return (
    <div>
      {toast}
      <PageHeader
        title="Social posts"
        subtitle="Plan posts in one place. Each post is checked so no patient details go out without a signed release."
        actions={<Button onClick={() => setEditing({ status: 'DRAFT', networks: [] })}><Icon name="plus" className="h-4 w-4" /> New post</Button>}
      />
      <Alert>{error}</Alert>
      <Toolbar right={view === 'calendar' && (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}>Previous</Button>
          <b className="min-w-[130px] text-center text-[13.5px]">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>
          <Button size="sm" variant="secondary" onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}>Next</Button>
        </div>
      )}>
        <Segmented value={view} onChange={setView} options={[{ value: 'calendar', label: 'Calendar' }, { value: 'list', label: 'List' }]} />
      </Toolbar>
      {view === 'calendar'
        ? <Calendar month={month} posts={data || []} onOpen={setEditing} onNew={(d) => setEditing({ status: 'SCHEDULED', networks: [], scheduledFor: d.toISOString() })} />
        : (
          <DataTable
            columns={columns}
            rows={data || []}
            loading={loading}
            empty="No posts yet."
            onRowClick={setEditing}
            actions={(sel) => [
              sel.length === 1 && { label: 'Edit', onClick: () => setEditing(sel[0]) },
              deleteAction(sel, {
                one: 'post', many: 'posts', message: 'This only removes it from the planner.',
                remove: (p) => mkt.deleteSocialPost(p.id),
                after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : 'ok'); reload() },
              }),
            ]}
          />
        )}
      <PostEditor post={editing} onClose={() => setEditing(null)} onSaved={(msg) => { setEditing(null); showToast(msg); reload() }} />
    </div>
  )
}

function Calendar({ month, posts, onOpen, onNew }) {
  const days = useMemo(() => {
    const start = new Date(month)
    start.setDate(1 - ((start.getDay() + 6) % 7))
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  }, [month])
  const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
  const byDay = {}
  posts.filter((p) => p.scheduledFor).forEach((p) => { const k = key(new Date(p.scheduledFor)); (byDay[k] ||= []).push(p) })
  const unplanned = posts.filter((p) => !p.scheduledFor)
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_260px]">
      <div className="overflow-hidden rounded-[5px] border border-mist-200 bg-white">
        <div className="grid grid-cols-7 border-b border-mist-200 bg-mist-25 text-[12px] font-semibold text-mist-600">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const inMonth = d.getMonth() === month.getMonth()
            return (
              <div key={key(d)} className={`group min-h-[96px] border-b border-r border-mist-100 p-1.5 ${inMonth ? '' : 'bg-mist-25 text-mist-400'}`}>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold">{d.getDate()}</span>
                  <button type="button" aria-label="Plan a post this day" className="hidden rounded-[5px] px-1 text-brand-700 hover:bg-brand-50 group-hover:block"
                    onClick={() => { const at = new Date(d); at.setHours(10, 0, 0, 0); onNew(at) }}>+</button>
                </div>
                {(byDay[key(d)] || []).map((p) => (
                  <button key={p.id} type="button" onClick={() => onOpen(p)}
                    className={`mt-1 block w-full truncate rounded-[5px] px-1.5 py-0.5 text-left text-[11.5px] font-semibold ${p.status === 'POSTED' ? 'bg-success-100 text-success-700' : 'bg-info-100 text-info-700'}`}>
                    {p.body}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <Card title="Drafts with no date" bodyClassName="p-3">
        {unplanned.length === 0 && <p className="m-0 text-[13px] text-mist-500">None.</p>}
        {unplanned.map((p) => (
          <button key={p.id} type="button" onClick={() => onOpen(p)} className="mb-1.5 block w-full rounded-[5px] border border-mist-200 px-2.5 py-2 text-left text-[12.5px] hover:border-mist-300">
            <span className="line-clamp-2">{p.body}</span>
          </button>
        ))}
      </Card>
    </div>
  )
}

function PostEditor({ post, onClose, onSaved }) {
  const open = Boolean(post)
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    setForm({
      body: post.body || '', networks: post.networks || [], status: post.status || 'DRAFT',
      scheduledFor: post.scheduledFor ? toLocalInput(post.scheduledFor) : '', postedUrl: post.postedUrl || '', patientPhotoRelease: post.patientPhotoRelease || false,
    })
    setError('')
  }, [open, post])
  if (!open || !Object.keys(form).length) return null
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  return (
    <Modal open size="md" title={post.id ? 'Edit post' : 'New post'} onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-danger-600" role="alert">{error}</p>}
          {post.id && <Button variant="danger" className="mr-auto" onClick={async () => { await mkt.deleteSocialPost(post.id); onSaved('Deleted.') }}>Delete</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={async () => {
            try {
              await mkt.saveSocialPost(post.id, { ...form, scheduledFor: form.scheduledFor ? fromLocalInput(form.scheduledFor) : null })
              onSaved('Saved.')
            } catch (e) { setError(e.message) }
          }}>Save</Button>
        </>
      }>
      <div className="space-y-3">
        <label className={LABEL}>Post
          <textarea className={INPUT} rows={5} value={form.body} onChange={(e) => set('body', e.target.value)} placeholder="Flu shots are here! Walk in Monday to Friday, 9 to 5." />
          <span className="mt-1 block text-[11.5px] font-normal text-mist-500">{form.body?.length || 0} characters</span>
        </label>
        <div>
          <p className={`${LABEL} m-0`}>Where</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {NETWORKS.map(([v, l]) => {
              const on = form.networks?.includes(v)
              return (
                <button key={v} type="button" onClick={() => set('networks', on ? form.networks.filter((x) => x !== v) : [...form.networks, v])}
                  className={`rounded-[5px] border px-2.5 py-1 text-[12.5px] font-semibold ${on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-mist-200 text-mist-700'}`}>{l}</button>
              )
            })}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>Status
            <select className={INPUT} value={form.status} onChange={(e) => set('status', e.target.value)}>
              <option value="DRAFT">Draft</option><option value="SCHEDULED">Scheduled</option><option value="POSTED">Posted</option>
            </select>
          </label>
          <label className={LABEL}>Planned for<input className={INPUT} type="datetime-local" value={form.scheduledFor} onChange={(e) => set('scheduledFor', e.target.value)} /></label>
        </div>
        {form.status === 'POSTED' && <label className={LABEL}>Link to the live post (optional)<input className={INPUT} value={form.postedUrl} onChange={(e) => set('postedUrl', e.target.value)} /></label>}
        <label className="flex items-start gap-2 text-[13px] font-semibold text-navy">
          <input type="checkbox" className="mt-0.5" checked={form.patientPhotoRelease} onChange={(e) => set('patientPhotoRelease', e.target.checked)} />
          <span>Signed release on file<span className="block text-[12px] font-normal text-mist-600">Tick only if a patient appears or is quoted and signed a HIPAA authorization for this post.</span></span>
        </label>
        <IssueList issues={post.issues} />
        <p className="m-0 text-[12px] text-mist-600">Posting happens in each network for now. Utessa keeps the plan, the privacy check and the record.</p>
      </div>
    </Modal>
  )
}
