import { useMemo, useState } from 'react'
import { Alert, Button, Card, DataTable, DetailGrid, FormModal, Loading, Pill, bulkResult, deleteAction, fmtDate, useAsync } from '../crm/ui'
import { US_STATES } from '../../shared/usStates'
import { applicationApi } from './applicationApi'
import { DisclosureForm, DisclosureReader } from './DisclosureQuestions'
import { LinkButton, today } from './opsShared'
import { CopySheet } from './PrepareApplication'
import { cellValue, toField } from './TrackersPage'
import { emailError, phoneError } from '../../shared/validation/contact'

/* Everything insurance applications ask about a provider, and what is still missing. The provider sees it in My profile
   (own), the office on the provider's page. What Utessa already knows is shown, not asked again. */

const SECTIONS = [
  ['basics', 'Personal and license details'], ['details', 'Other details'], ['education', 'Education and training'], ['work', 'Work history'],
  ['references', 'References'], ['malpractice', 'Malpractice insurance'], ['locations', 'Practice locations'], ['disclosure', 'Disclosure questions'], ['documents', 'Documents'],
]
const jumpTo = (id) => document.getElementById(`file-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

const WORK_FIELDS = [
  { name: 'employer', label: 'Employer *', required: true, span: 2 },
  { name: 'title', label: 'Job title *', required: true },
  { name: 'contact', label: 'Supervisor or contact' },
  { name: 'from', label: 'From *', type: 'date', required: true },
  { name: 'to', label: 'To', type: 'date', hint: 'Leave it empty if you still work there.' },
  { name: 'street', label: 'Street address' },
  { name: 'city', label: 'City' },
  { name: 'state', label: 'State', type: 'select', options: US_STATES },
  { name: 'zip', label: 'ZIP' },
  { name: 'phone', label: 'Phone', type: 'tel' },
  { name: 'reason', label: 'Reason for leaving' },
]
const REFERENCE_FIELDS = [
  { name: 'name', label: 'Name *', required: true },
  { name: 'title', label: 'Title or specialty' },
  { name: 'organization', label: 'Practice or hospital' },
  { name: 'relationship', label: 'How do they know your work? *', required: true, placeholder: 'e.g. Worked together for 3 years' },
  { name: 'phone', label: 'Phone', type: 'tel', hint: 'A phone number or an email is needed.', validate: (v) => phoneError(v, { label: 'Phone' }) },
  { name: 'email', label: 'Email', type: 'email', validate: (v) => emailError(v, { label: 'Email' }) },
  { name: 'knownSince', label: 'Known since (year)' },
]
const DETAIL_LABELS = [
  ['suffix', 'Suffix or title'], ['otherNames', 'Other names used'], ['gender', 'Gender'], ['birthCity', 'City of birth'], ['birthState', 'State of birth'], ['birthCountry', 'Country of birth'],
  ['medicareNumber', 'Medicare number (PTAN)'], ['medicaidNumber', 'Medicaid number'], ['newPatients', 'Accepting new patients'], ['admitting', 'Who admits your patients to hospital'], ['covering', 'Covering providers'],
  ['licenseIssued', 'License started'], ['licenseCompact', 'Compact license'], ['deaState', 'State of the DEA registration'], ['deaIssued', 'DEA registration started'], ['boardNumber', 'Board certificate number'], ['boardIssued', 'Board certificate started'],
]

const DETAIL_DATES = ['licenseIssued', 'deaIssued', 'boardIssued']
const basicValue = (b) => {
  if (b.type !== 'date') return b.value
  return b.key.endsWith('ExpiresOn') && b.value < today() ? <>{fmtDate(b.value)} <Pill tone="red">Expired</Pill></> : fmtDate(b.value)
}
const Missing = () => <Pill tone="amber">Missing</Pill>

export default function ApplicationFile({ staffId, name, showToast, onUpload, onChanged, version }) {
  const api = useMemo(() => applicationApi(staffId), [staffId])
  const own = !staffId
  const { data, loading, error, reload, setData } = useAsync(() => api.get(), [api, version])
  const [form, setForm] = useState(null) // { type, record }
  const [busy, setBusy] = useState(false)
  if (loading && !data) return <Loading />
  if (!data) return <Alert>{error}</Alert>

  const open = data.items.filter((i) => !i.done)
  const missing = (section) => open.filter((i) => i.section === section)
  const close = () => setForm(null)
  const saved = (next, text = 'Saved') => { setData(next); close(); showToast(text); onChanged?.() }
  const missingBasics = data.basics.filter((b) => missing('basics').some((i) => i.label === b.label))
  const removeMany = (sel, one, many, remove) => deleteAction(sel, {
    one, many, message: 'This cannot be undone.', remove: (r) => remove(r.id),
    after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : undefined); reload(); onChanged?.() },
  })
  const status = (section) => (missing(section).length ? <Missing /> : <Pill tone="green">Complete</Pill>)

  async function remind() {
    setBusy(true)
    try {
      const r = await api.remind()
      showToast(r.emailed ? 'Reminder sent' : 'Shown under their bell. Emails about credentials are off in Automations')
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const recordCard = (t) => (
    <Card
      key={t.tabId}
      title={t.name}
      actions={<>{t.code === 'mal' && status('malpractice')}<Button size="sm" variant="secondary" onClick={() => setForm({ type: 'record', tab: t, record: null })}>Add</Button></>}
      bodyClassName="p-0"
    >
      <DataTable
        columns={[
          ...t.fields.filter((f) => f.inTable !== false).slice(0, 6).map((f) => ({ key: f.id, label: f.label, sortValue: (r) => r.vals[f.id] ?? '', render: (r) => cellValue(f, r.vals[f.id]) || '—' })),
          { key: 'locked', label: 'Checked', sortable: false, render: (r) => (r.locked ? <Pill tone="green">By the office</Pill> : '—') },
        ]}
        rows={t.rows}
        actions={(sel) => (sel.some((r) => r.locked) ? [] : [
          sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => setForm({ type: 'record', tab: t, record: sel[0] }) },
          removeMany(sel, 'record', 'records', api.removeRecord),
        ])}
        empty="Nothing here yet."
      />
    </Card>
  )

  const d = data.disclosure
  return (
    <div className="space-y-4">
      <Card
        title={open.length ? `${open.length} thing${open.length === 1 ? '' : 's'} missing` : 'The file is complete'}
        actions={!own && <><Button size="sm" variant="secondary" onClick={() => setForm({ type: 'copy' })}>Copy sheet</Button>{open.length > 0 && <Button size="sm" variant="secondary" onClick={remind} disabled={busy}>Remind the provider</Button>}</>}
      >
        <div className="mb-1.5 flex justify-between text-[13px]"><span className="text-mist-700">{data.items.length - open.length} of {data.items.length} done</span><b className="font-semibold">{data.percent}%</b></div>
        <span className="block h-2 overflow-hidden rounded-sm bg-mist-100"><i className={`block h-full rounded-sm ${open.length ? 'bg-sun-400' : 'bg-brand-600'}`} style={{ width: `${data.percent}%` }} /></span>
        {open.length > 0 && (
          <ul className="m-0 mt-3 list-none space-y-1.5 p-0 text-[13px]">
            {SECTIONS.filter(([k]) => missing(k).length).map(([k, label]) => (
              <li key={k}><span className="-ml-2"><LinkButton onClick={() => jumpTo(k)}>{label}</LinkButton></span>{['basics', 'details', 'documents'].includes(k) && <span className="block text-mist-600">{missing(k).map((i) => i.label).join(', ')}</span>}</li>
            ))}
          </ul>
        )}
        <p className="m-0 mt-3 text-[12.5px] text-mist-600">
          {own ? 'Insurance companies ask for all of this. Add a little at a time: it is saved, and nobody asks you again.' : 'The provider can fill this in under My profile, or you can do it here. Only the provider can answer the disclosure questions.'}
          {' '}Utessa never stores the Social Security number.
        </p>
      </Card>

      <div id="file-basics" className="scroll-mt-4">
        <Card title="Personal and license details" actions={<>{status('basics')}{missingBasics.length > 0 && <Button size="sm" onClick={() => setForm({ type: 'basics' })}>Add what is missing</Button>}</>}>
          <DetailGrid items={data.basics.filter((b) => b.value || missingBasics.includes(b)).map((b) => [b.label, b.value ? basicValue(b) : <Missing />])} />
          <p className="m-0 mt-3 text-[12.5px] text-mist-600">{own ? 'Is something wrong? Ask the person who manages credentialing to correct it.' : 'To correct something, use Edit details at the top of this page.'}</p>
        </Card>
      </div>

      <div id="file-details" className="scroll-mt-4">
        <Card title="Other details" actions={<>{status('details')}<Button size="sm" variant="secondary" onClick={() => setForm({ type: 'details' })}>Edit</Button></>}>
          <DetailGrid items={DETAIL_LABELS.filter(([k]) => k !== 'admitting' || !data.admitsKnown || data.details.admitting).map(([k, label]) => [label, (DETAIL_DATES.includes(k) ? data.details[k] && fmtDate(data.details[k]) : data.details[k]) || '—'])} />
        </Card>
      </div>

      <div id="file-education" className="scroll-mt-4 space-y-4">
        {missing('education').length > 0 && <p className="m-0 text-[13px] text-sun-700">Add at least one degree with its graduation date.</p>}
        {data.records.filter((t) => t.code !== 'mal').map(recordCard)}
      </div>

      <div id="file-work" className="scroll-mt-4">
        <Card title="Work history" subtitle="The last 5 years, without gaps" actions={<>{status('work')}<Button size="sm" variant="secondary" onClick={() => setForm({ type: 'work', record: null })}>Add a job</Button></>} bodyClassName="p-0">
          {data.gaps.map((g) => (
            <div key={g.from} className={`flex items-center justify-between gap-3 border-b border-mist-200 px-4 py-2.5 text-[13px] ${g.explanation ? '' : 'bg-sun-50'}`}>
              <span><b className="font-semibold">{g.explanation ? 'Gap explained' : 'Gap to explain'}:</b> {fmtDate(g.from)} to {g.current ? 'today' : fmtDate(g.to)} ({g.days} days){g.explanation && <span className="block text-mist-700">{g.explanation}</span>}</span>
              <LinkButton onClick={() => setForm({ type: 'gap', record: g })}>{g.explanation ? 'Change' : 'Explain'}</LinkButton>
            </div>
          ))}
          <DataTable
            columns={[
              { key: 'employer', label: 'Employer', sortValue: (r) => r.vals.employer, render: (r) => <b className="font-semibold">{r.vals.employer}</b> },
              { key: 'title', label: 'Job title', sortValue: (r) => r.vals.title, render: (r) => r.vals.title },
              { key: 'from', label: 'From', sortValue: (r) => r.vals.from, render: (r) => fmtDate(r.vals.from) },
              { key: 'to', label: 'To', sortValue: (r) => r.vals.to || '9999', render: (r) => (r.vals.to ? fmtDate(r.vals.to) : 'Now') },
              { key: 'reason', label: 'Reason for leaving', sortable: false, render: (r) => r.vals.reason || '—' },
            ]}
            rows={[...data.work].sort((a, b) => b.vals.from.localeCompare(a.vals.from))}
            actions={(sel) => [sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => setForm({ type: 'work', record: sel[0] }) }, removeMany(sel, 'job', 'jobs', api.removeEntry)]}
            empty="No jobs yet."
          />
          <p className="m-0 border-t border-mist-200 px-4 py-2.5 text-[12.5px] text-mist-600">Every time of more than 30 days without work or training needs a short explanation.</p>
        </Card>
      </div>

      <div id="file-references" className="scroll-mt-4">
        <Card title="Professional references" subtitle="At least 3 people who know your clinical work. Not family." actions={<>{status('references')}<Button size="sm" variant="secondary" onClick={() => setForm({ type: 'reference', record: null })}>Add a reference</Button></>} bodyClassName="p-0">
          <DataTable
            columns={[
              { key: 'name', label: 'Name', sortValue: (r) => r.vals.name, render: (r) => <b className="font-semibold">{r.vals.name}</b> },
              { key: 'title', label: 'Title', sortable: false, render: (r) => r.vals.title || '—' },
              { key: 'relationship', label: 'How they know you', sortable: false, render: (r) => r.vals.relationship },
              { key: 'phone', label: 'Phone', sortable: false, render: (r) => r.vals.phone || '—' },
              { key: 'email', label: 'Email', sortable: false, render: (r) => r.vals.email || '—' },
            ]}
            rows={data.references}
            actions={(sel) => [sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => setForm({ type: 'reference', record: sel[0] }) }, removeMany(sel, 'reference', 'references', api.removeEntry)]}
            empty="No references yet."
          />
        </Card>
      </div>

      <div id="file-malpractice" className="scroll-mt-4">{data.records.filter((t) => t.code === 'mal').map(recordCard)}</div>

      <div id="file-locations" className="scroll-mt-4">
        <Card title="Practice locations" actions={<>{status('locations')}{data.locations.length > 0 && <Button size="sm" variant="secondary" onClick={() => setForm({ type: 'locations' })}>Choose</Button>}</>}>
          {data.locations.some((l) => l.chosen)
            ? <ul className="m-0 list-none space-y-1.5 p-0 text-[13.5px]">{data.locations.filter((l) => l.chosen).map((l) => <li key={l.id}><b className="font-semibold">{l.name}</b>{l.primary && <span className="ml-2"><Pill tone="teal">Main</Pill></span>}<span className="block text-[13px] text-mist-600">{[l.address, l.group].filter(Boolean).join(' · ')}</span></li>)}</ul>
            : <p className="m-0 text-[13px] text-mist-600">{data.locations.length ? 'No location chosen yet.' : own ? 'Your office has not added its locations yet.' : 'Add your offices on the Groups and locations page first.'}</p>}
        </Card>
      </div>

      <div id="file-disclosure" className="scroll-mt-4">
        <Card
          title="Disclosure questions"
          actions={(
            <>
              {status('disclosure')}
              {own && <Button size="sm" onClick={() => setForm({ type: 'disclosure' })}>{d?.done && !d.draft ? 'Review answers' : d ? 'Continue' : 'Answer'}</Button>}
              {!own && data.canReadDisclosures && d?.confirmedAt && <Button size="sm" variant="secondary" onClick={() => setForm({ type: 'read' })}>Read answers</Button>}
            </>
          )}
        >
          <p className="m-0 text-[13.5px] text-ink-950">
            {d?.confirmedAt ? `Confirmed by ${d.signedName} on ${fmtDate(d.confirmedAt)}.` : 'Not confirmed yet.'}
            {own && d?.draft && ' You have saved changes that are not confirmed.'}
          </p>
          {d?.confirmedAt && !d.done && <p className="m-0 mt-1.5 text-[13px] text-sun-700">The questions changed. Please check and confirm the answers again.</p>}
          {d?.done && d.old && <p className="m-0 mt-1.5 text-[13px] text-sun-700">This was more than 120 days ago. Many insurance companies want a newer confirmation, so confirm again before the next application.</p>}
          <p className="m-0 mt-2 text-[12.5px] text-mist-600">
            {own ? 'Questions about licenses, claims, sanctions and convictions. Only you can answer them.'
              : `${data.hasLogin ? 'Only the provider can answer these, in My profile.' : 'Only the provider can answer these, and they have no login yet. Invite them on the Team page.'} ${data.canReadDisclosures ? 'Each time someone reads the answers, it is recorded.' : 'You need the “Read providers’ disclosure answers” permission to read them.'}`}
          </p>
        </Card>
      </div>

      <div id="file-documents" className="scroll-mt-4">
        <Card title="Documents" actions={status('documents')}>
          <ul className="m-0 list-none space-y-2 p-0">
            {data.items.filter((i) => i.section === 'documents').map((i) => (
              <li key={i.label} className="flex items-center justify-between gap-2 text-[13px]"><span>{i.label}</span>{i.done ? <Pill tone="green">On file</Pill> : <LinkButton onClick={() => onUpload(i.label)}>Upload</LinkButton>}</li>
            ))}
          </ul>
        </Card>
      </div>

      <FormModal
        open={form?.type === 'basics'} size="md" title="Add what is missing" subtitle={name} initial={{}}
        sections={[{ fields: missingBasics.map((b) => ({ name: b.key, label: b.label, type: b.type === 'state' ? 'select' : b.type, options: b.type === 'state' ? US_STATES : undefined })) }]}
        onClose={close}
        onSubmit={async (v) => saved(await api.basics(v))}
      />
      <FormModal
        open={form?.type === 'details'} size="md" title="Other details" subtitle={name} initial={{ birthCountry: 'United States', ...data.details }}
        sections={[{
          fields: [
            { name: 'suffix', label: 'Suffix or title', placeholder: 'e.g. Jr., M.D.' },
            { name: 'otherNames', label: 'Other names used', placeholder: 'e.g. a name before marriage' },
            { name: 'gender', label: 'Gender', type: 'select', options: ['Female', 'Male', 'Another gender', 'Prefer not to say'] },
            { name: 'birthCity', label: 'City of birth' },
            { name: 'birthState', label: 'State of birth', type: 'select', options: US_STATES, emptyLabel: 'Not in the US' },
            { name: 'birthCountry', label: 'Country of birth' },
            { name: 'newPatients', label: 'Accepting new patients', type: 'select', options: ['Yes', 'No', 'Only with a referral'] },
            { name: 'medicareNumber', label: 'Medicare number (PTAN)', hint: 'Only if there is one already.' },
            { name: 'medicaidNumber', label: 'Medicaid number', hint: 'Only if there is one already.' },
            { name: 'licenseIssued', label: 'License started on', type: 'date', hint: 'Payer forms, such as Medicare’s, ask for these dates.' },
            { name: 'licenseCompact', label: 'Is it a compact license?', type: 'select', options: ['Yes', 'No'], hint: 'A license that counts in several states.' },
            { name: 'deaState', label: 'State of the DEA registration', type: 'select', options: US_STATES },
            { name: 'deaIssued', label: 'DEA registration started on', type: 'date' },
            { name: 'boardNumber', label: 'Board certificate number' },
            { name: 'boardIssued', label: 'Board certificate started on', type: 'date' },
            { name: 'admitting', label: 'Who admits your patients to hospital', span: 2, hint: data.admitsKnown ? 'Hospital privileges are on file, so this can stay empty.' : 'No hospital privileges are on file. Name the hospitalist group or colleague who admits for you.' },
            { name: 'covering', label: 'Covering providers', span: 2, placeholder: 'Who sees your patients when you are away' },
            !data.basics.find((b) => b.key === 'deaNumber')?.value && { name: 'noDea', label: 'This provider does not need a DEA number', type: 'checkbox', span: 2 },
          ].filter(Boolean),
        }]}
        onClose={close}
        onSubmit={async (v) => saved(await api.details(v.noDea ? v : { ...v, noDea: null }))}
      />
      <FormModal
        open={form?.type === 'work'} size="md" title={form?.record ? 'Edit job' : 'Add a job'} subtitle={name} initial={form?.record?.vals || {}}
        sections={[{ fields: WORK_FIELDS }]} onClose={close}
        onSubmit={async (v) => saved(await api.saveEntry(form.record?.id, 'WORK', v))}
      />
      <FormModal
        open={form?.type === 'reference'} size="md" title={form?.record ? 'Edit reference' : 'Add a reference'} subtitle={name} initial={form?.record?.vals || {}}
        sections={[{ fields: REFERENCE_FIELDS }]} onClose={close}
        onSubmit={async (v) => saved(await api.saveEntry(form.record?.id, 'REFERENCE', v))}
      />
      <FormModal
        open={form?.type === 'gap'} size="md" title="Explain this gap"
        subtitle={form?.type === 'gap' ? `${fmtDate(form.record.from)} to ${form.record.current ? 'today' : fmtDate(form.record.to)}` : ''}
        initial={{ explanation: form?.record?.explanation || '' }}
        sections={[{ fields: [{ name: 'explanation', label: 'What did you do in this time? *', type: 'textarea', required: true, placeholder: 'e.g. Parental leave, travel, moving to another state' }] }]}
        onClose={close}
        onSubmit={async (v) => saved(await api.saveEntry(form.record.explanationId, 'GAP', { from: form.record.from, to: form.record.current ? null : form.record.to, explanation: v.explanation }))}
      />
      <FormModal
        open={form?.type === 'record'} size="md" title={`${form?.record ? 'Edit' : 'Add'}: ${form?.tab?.name || ''}`} subtitle={name} initial={form?.record?.vals || {}}
        sections={[{ fields: (form?.tab?.fields || []).map((f) => ({ ...toField(f), name: f.id, required: Boolean(f.required) })) }]}
        onClose={close}
        onSubmit={async (v) => {
          if (v.grad && v.grad > today()) throw new Error('Graduation date cannot be in the future.')
          saved(await api.saveRecord(form.record?.id, form.tab.tabId, v))
        }}
      />
      <FormModal
        open={form?.type === 'locations'} size="md" title="Practice locations" subtitle={name}
        initial={{ ...Object.fromEntries(data.locations.map((l) => [l.id, l.chosen])), primaryId: data.locations.find((l) => l.primary)?.id || '' }}
        sections={[{
          fields: [
            ...data.locations.map((l) => ({ name: l.id, label: l.name, type: 'checkbox', span: 2, hint: [l.address, l.group, !l.active && 'not active'].filter(Boolean).join(' · ') })),
            { name: 'primaryId', label: 'Main location', type: 'select', span: 2, show: (v) => data.locations.filter((l) => v[l.id]).length > 1, options: (v) => data.locations.filter((l) => v?.[l.id]).map((l) => ({ value: l.id, label: l.name })) },
          ],
        }]}
        onClose={close}
        onSubmit={async (v) => saved(await api.locations({ ids: data.locations.filter((l) => v[l.id]).map((l) => l.id), primaryId: v.primaryId || null }))}
      />
      {form?.type === 'copy' && <CopySheet staffId={staffId} name={data.name} showToast={showToast} onClose={close} />}
      <DisclosureForm open={form?.type === 'disclosure'} api={api} onClose={close} onSaved={(text) => { close(); showToast(text); reload(); onChanged?.() }} />
      <DisclosureReader open={form?.type === 'read'} api={api} name={data.name} onClose={close} />
    </div>
  )
}
