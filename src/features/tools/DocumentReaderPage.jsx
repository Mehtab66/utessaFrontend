import { useRef, useState } from 'react'
import { Alert, Button, Card, DetailGrid, INPUT, PageHeader, Pill, fmtDate, useToast } from '../crm/ui'
import { workspace } from '../workspace/workspaceApi'
import AiGate from './AiGate'
import { tools } from './toolsApi'

const MAX = 10 * 1024 * 1024
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

export default function DocumentReaderPage() {
  return (
    <div>
      <PageHeader
        title="AI Document reader"
        subtitle="Upload a referral, EOB, denial letter, lab order, contract or license. Get a plain-English summary, the key dates and what to do next."
      />
      <AiGate><Reader /></AiGate>
    </div>
  )
}

function Reader() {
  const input = useRef(null)
  const [toast, showToast] = useToast()
  const [file, setFile] = useState(null)
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [result, setResult] = useState(null)
  const [drag, setDrag] = useState(false)
  const [made, setMade] = useState({})

  function pick(f) {
    setErr('')
    if (!f) return
    if (!TYPES.includes(f.type)) { setErr('Upload a PDF, JPG, PNG or WebP file.'); return }
    if (f.size > MAX) { setErr('The file is too big (10 MB at most).'); return }
    setFile(f)
    setResult(null)
    setMade({})
  }

  async function read() {
    if (!file) { setErr('Choose a file.'); return }
    setBusy(true)
    setErr('')
    try {
      setResult(await tools.read(file, question.trim()))
      setMade({})
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function makeTask(a, i) {
    try {
      await workspace.createTask({
        title: a.title.slice(0, 255),
        dueDate: a.dueDate || null,
        priority: a.dueDate ? 'HIGH' : 'MEDIUM',
        notes: [a.why, result?.title && `From: ${result.title}${result.docType ? ` (${result.docType})` : ''}`].filter(Boolean).join('\n'),
      })
      setMade((m) => ({ ...m, [i]: true }))
      showToast('Task added to My work')
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  const summaryText = result && [
    result.title, result.docType && `Type: ${result.docType}`, '', result.summary,
    result.facts.length ? '\n' + result.facts.map((f) => `${f.label}: ${f.value}`).join('\n') : '',
    result.dates.length ? '\n' + result.dates.map((d) => `${d.label}: ${fmtDate(d.date)}`).join('\n') : '',
  ].filter((x) => x !== null && x !== undefined).join('\n')

  return (
    <div className="space-y-4">
      {toast}
      <Card title="Document">
        <div
          role="button"
          tabIndex={0}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]) }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-[5px] border border-dashed px-4 py-8 text-center transition ${drag ? 'border-brand-600 bg-brand-50' : 'border-mist-300 bg-mist-25 hover:border-brand-300'}`}
        >
          {file
            ? <><b className="text-[14px] text-ink-950">{file.name}</b><span className="mt-1 text-[12.5px] text-mist-600">{(file.size / 1024 / 1024).toFixed(1)} MB · click to choose another file</span></>
            : <><b className="text-[14px] text-ink-950">Drop a file here or click to choose</b><span className="mt-1 text-[12.5px] text-mist-600">PDF, JPG, PNG or WebP, up to 10 MB. A phone photo of a paper document works too.</span></>}
          <input ref={input} type="file" accept=".pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block min-w-[260px] flex-1 text-[13px] font-medium text-ink-950">
            Question <span className="font-normal text-mist-600">(optional)</span>
            <input className={INPUT} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={1000} placeholder="For example: Why was this claim denied, and what's the appeal deadline?" />
          </label>
          <Button onClick={read} disabled={busy || !file}>{busy ? 'Reading…' : 'Read document'}</Button>
        </div>
        <Alert>{err}</Alert>
        <p className="m-0 mt-3 text-[12px] text-mist-600">The file isn't saved in Utessa. It is sent once to the AI to read and the answer is shown only to you.</p>
      </Card>

      {busy && <p className="m-0 text-center text-[13px] text-mist-600">Reading the document… long PDFs can take up to a minute.</p>}

      {result && (
        <>
          <Card
            title={<span className="flex flex-wrap items-center gap-2">{result.title || 'Document'} {result.docType && <Pill tone="teal">{result.docType}</Pill>}</span>}
            actions={<Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(summaryText); showToast('Copied') }}>Copy summary</Button>}
          >
            {result.warnings.length > 0 && (
              <Alert tone="warn">
                <ul className="m-0 list-disc space-y-0.5 pl-5">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </Alert>
            )}
            <p className="m-0 whitespace-pre-wrap text-[14px] leading-relaxed text-ink-950">{result.summary}</p>
            {result.answer && (
              <div className="mt-4 rounded-[5px] border border-brand-100 bg-brand-50 px-3.5 py-3">
                <p className="m-0 text-[12.5px] font-semibold text-brand-800">Your question</p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-[13.5px] text-ink-950">{result.answer}</p>
              </div>
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Key facts">
              {result.facts.length ? <DetailGrid items={result.facts.map((f) => [f.label, f.value])} /> : <p className="m-0 text-[13px] text-mist-600">No key facts found.</p>}
            </Card>
            <Card title="Dates">
              {result.dates.length ? (
                <ul className="m-0 list-none space-y-2 p-0">
                  {result.dates.map((d) => (
                    <li key={`${d.label}${d.date}`} className="flex items-center justify-between gap-3 text-[13.5px]">
                      <span className="text-mist-700">{d.label}</span>
                      <b className="font-semibold text-ink-950">{fmtDate(d.date)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="m-0 text-[13px] text-mist-600">No dates found.</p>}
            </Card>
          </div>

          <Card title="What to do next" subtitle="Turn a step into a task in My work with one click.">
            {result.actions.length ? (
              <ul className="m-0 list-none divide-y divide-mist-100 p-0">
                {result.actions.map((a, i) => (
                  <li key={a.title} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <b className="block text-[13.5px] font-semibold text-ink-950">{a.title}</b>
                      <span className="text-[12.5px] text-mist-600">{[a.dueDate && `Due ${fmtDate(a.dueDate)}`, a.why].filter(Boolean).join(' · ')}</span>
                    </span>
                    {made[i]
                      ? <Pill tone="green" dot>Task added</Pill>
                      : <Button size="sm" variant="secondary" onClick={() => makeTask(a, i)}>Create task</Button>}
                  </li>
                ))}
              </ul>
            ) : <p className="m-0 text-[13px] text-mist-600">Nothing to do was found in this document.</p>}
          </Card>
          <p className="m-0 text-[12px] text-mist-600">AI can make mistakes. Check important numbers and dates against the document.</p>
        </>
      )}
    </div>
  )
}
