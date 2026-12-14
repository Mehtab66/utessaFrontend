import { useEffect, useState } from 'react'
import {
  Alert, Button, Card, ConfirmModal, DataTable, INPUT, PageHeader, PatientPicker, Segmented, fmtRelative, useAsync,
  useCanOpen, useCrmRefs, useToast,
} from '../crm/ui'
import { ops } from '../operations/opsApi'
import AiGate from './AiGate'
import { tools } from './toolsApi'

/** What the writer can draft, with a hint for the details box. */
const KINDS = [
  { value: 'REFERRAL_LETTER', label: 'Referral letter', hint: 'Reason for referral, relevant history, what you want the specialist to do, how urgent.' },
  { value: 'PRIOR_AUTH', label: 'Prior authorization / medical necessity', hint: 'Service or drug requested with codes, diagnosis, why it is needed, what was tried before.' },
  { value: 'APPEAL', label: 'Insurance denial appeal', hint: 'Claim number, date of service, denial reason, why the service was needed or billed correctly.' },
  { value: 'PATIENT_LETTER', label: 'Letter to a patient', hint: 'What the letter is about: normal results, overdue visit, balance, practice change…' },
  { value: 'PATIENT_MESSAGE', label: 'Text or portal message', hint: 'What the patient needs to know or do. Kept short and free of extra medical details.' },
  { value: 'STAFF_MEMO', label: 'Memo to staff', hint: 'What is changing, when, and what staff need to do.' },
  { value: 'POLICY', label: 'Policy or procedure', hint: 'The topic, for example "Patient no-show policy" or "Handling a HIPAA breach".' },
  { value: 'JOB_POSTING', label: 'Job posting', hint: 'Role, schedule, required licenses, location.' },
  { value: 'EMAIL', label: 'Professional email', hint: 'Who it goes to and what you need to say.' },
  { value: 'OTHER', label: 'Something else', hint: 'Describe what you want written.' },
]
const LANGUAGES = ['Spanish', 'Chinese (Simplified)', 'Vietnamese', 'Tagalog', 'Arabic', 'Korean', 'Russian', 'Haitian Creole', 'Portuguese', 'French', 'Hindi', 'Urdu']

export default function AiWriterPage() {
  return (
    <div>
      <PageHeader
        title="AI Writer"
        subtitle="Draft referral letters, prior authorizations, appeals, patient letters, memos and policies in seconds. Always check the draft before you send it."
      />
      <AiGate><Writer /></AiGate>
    </div>
  )
}

function Writer() {
  const canOpen = useCanOpen()
  const [toast, showToast] = useToast()
  const { partners } = useCrmRefs()
  const canPatients = canOpen('/app/crm/patients')
  const canProviders = canOpen('/app/providers')
  const canPartners = canOpen('/app/crm/referrals')
  const providers = useAsync(() => (canProviders ? ops.providers() : Promise.resolve([])), [canProviders])
  const drafts = useAsync(() => tools.drafts(), [])

  const [kind, setKind] = useState('REFERRAL_LETTER')
  const [tone, setTone] = useState('professional')
  const [instructions, setInstructions] = useState('')
  const [patient, setPatient] = useState({ id: null, label: '' })
  const [providerId, setProviderId] = useState('')
  const [partnerId, setPartnerId] = useState('')
  const [body, setBody] = useState('')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [lang, setLang] = useState('Spanish')
  const [custom, setCustom] = useState('')
  const [remove, setRemove] = useState(null)
  const hint = KINDS.find((k) => k.value === kind)?.hint
  const providerList = (providers.data || []).map((p) => ({ id: p.id, name: [p.firstName, p.lastName].filter(Boolean).join(' ') + (p.designation ? `, ${p.designation}` : '') }))

  useEffect(() => { setErr('') }, [kind])

  async function write() {
    setBusy('draft')
    setErr('')
    try {
      const d = await tools.draft({
        kind, tone, instructions,
        patientId: patient.id || null, providerId: providerId || null, partnerId: partnerId || null,
      })
      setBody(d.body)
      setTitle(d.title)
      drafts.reload()
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy('')
    }
  }

  async function revise(how, extra = {}) {
    setBusy(how)
    setErr('')
    try {
      const r = await tools.revise({ text: body, how, ...extra })
      setBody(r.body)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy('')
    }
  }

  function download() {
    const blob = new Blob([body], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${(title || 'draft').replace(/[^\w-]+/g, '-').toLowerCase()}.txt`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function print() {
    const w = window.open('', '_blank')
    if (!w) return
    w.document.title = title || 'Draft'
    const pre = w.document.createElement('pre')
    pre.style.cssText = 'white-space:pre-wrap;font:14px/1.6 Georgia,serif;margin:48px'
    pre.textContent = body
    w.document.body.appendChild(pre)
    w.print()
  }

  return (
    <div className="space-y-4">
      {toast}
      <div className="grid gap-4 lg:grid-cols-[380px_minmax(0,1fr)]">
        <Card title="What to write">
          <div className="space-y-3">
            <label className="block text-[13px] font-medium text-ink-950">
              Type
              <select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)}>
                {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
            </label>
            {canPatients && (
              <div className="text-[13px] font-medium text-ink-950">
                Patient <span className="font-normal text-mist-600">(optional: fills in name, insurance and contact)</span>
                <PatientPicker value={patient.id} label={patient.label} onChange={(id, label) => setPatient({ id, label: label || '' })} />
              </div>
            )}
            {canProviders && (
              <label className="block text-[13px] font-medium text-ink-950">
                From provider <span className="font-normal text-mist-600">(optional)</span>
                <select className={INPUT} value={providerId} onChange={(e) => setProviderId(e.target.value)}>
                  <option value="">None</option>
                  {providerList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            {canPartners && partners.length > 0 && (
              <label className="block text-[13px] font-medium text-ink-950">
                To referral partner <span className="font-normal text-mist-600">(optional)</span>
                <select className={INPUT} value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
                  <option value="">None</option>
                  {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            <div className="text-[13px] font-medium text-ink-950">
              Tone
              <div className="mt-1">
                <Segmented value={tone} onChange={setTone} options={[{ value: 'professional', label: 'Professional' }, { value: 'friendly', label: 'Friendly' }, { value: 'formal', label: 'Formal' }]} />
              </div>
            </div>
            <label className="block text-[13px] font-medium text-ink-950">
              Details
              <textarea className={`${INPUT} min-h-[150px]`} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder={hint} maxLength={6000} />
            </label>
            <p className="m-0 text-[12px] text-mist-600">The AI only uses what you give it. Anything missing shows as a [placeholder] to fill in.</p>
            <Button onClick={write} disabled={Boolean(busy)} className="w-full justify-center">{busy === 'draft' ? 'Writing…' : body ? 'Write a new draft' : 'Write draft'}</Button>
          </div>
        </Card>

        <Card
          title={title || 'Draft'}
          actions={body && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(body); showToast('Copied') }}>Copy</Button>
              <Button size="sm" variant="secondary" onClick={download}>Download</Button>
              <Button size="sm" variant="secondary" onClick={print}>Print</Button>
            </div>
          )}
        >
          <Alert>{err}</Alert>
          {body ? (
            <>
              <textarea
                className={`${INPUT} min-h-[420px] font-[Georgia,serif] text-[14px] leading-relaxed`}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                aria-label="Draft text"
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] font-semibold text-mist-700">Change it:</span>
                {[['SHORTER', 'Shorter'], ['SIMPLER', 'Simpler words'], ['FORMAL', 'More formal'], ['WARMER', 'Warmer'], ['FIX', 'Fix grammar']].map(([how, label]) => (
                  <Button key={how} size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => revise(how)}>{busy === how ? 'Working…' : label}</Button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select className={`${INPUT} mt-0 w-auto`} value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">
                  {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                </select>
                <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => revise('TRANSLATE', { language: lang })}>{busy === 'TRANSLATE' ? 'Translating…' : 'Translate'}</Button>
                <input className={`${INPUT} mt-0 min-w-[220px] flex-1`} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Or say how to change it, for example: add that we're closed Dec 25" />
                <Button size="sm" variant="secondary" disabled={Boolean(busy) || !custom.trim()} onClick={() => revise('CUSTOM', { instructions: custom })}>{busy === 'CUSTOM' ? 'Working…' : 'Change'}</Button>
              </div>
              <p className="m-0 mt-3 text-[12px] text-mist-600">AI can make mistakes. Check names, dates, codes and clinical details before you send this. Translations should be checked by a qualified interpreter for clinical content.</p>
            </>
          ) : (
            <p className="m-0 py-16 text-center text-[13px] text-mist-600">{busy === 'draft' ? 'Writing your draft… this takes a few seconds.' : 'Choose a type, add the details, and your draft shows here.'}</p>
          )}
        </Card>
      </div>

      <Card title="Your recent drafts" subtitle="Only you can see these. The 30 newest are kept." bodyClassName="p-0">
        <DataTable
          loading={drafts.loading && !drafts.data}
          rows={drafts.data || []}
          pageSize={10}
          empty="No drafts yet."
          onRowClick={(d) => { setBody(d.body); setTitle(d.title); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
          actions={() => [{ label: 'Delete', tone: 'danger', onClick: (list) => setRemove(list) }]}
          columns={[
            { key: 'title', label: 'Draft', render: (d) => <b className="font-semibold">{d.title}</b> },
            { key: 'instructions', label: 'Details', render: (d) => <span className="line-clamp-1 text-mist-700">{d.instructions || '—'}</span> },
            { key: 'createdAt', label: 'Written', nowrap: true, render: (d) => fmtRelative(d.createdAt), sortValue: (d) => d.createdAt },
          ]}
        />
      </Card>

      <ConfirmModal
        open={Boolean(remove)}
        title={remove?.length === 1 ? 'Delete this draft?' : `Delete ${remove?.length} drafts?`}
        message="Deleted drafts can't be brought back."
        onClose={() => setRemove(null)}
        onConfirm={async () => {
          const list = remove
          setRemove(null)
          for (const d of list) await tools.deleteDraft(d.id).catch(() => {})
          drafts.reload()
        }}
      />
    </div>
  )
}
