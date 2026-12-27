import { useEffect, useState } from 'react'
import { Alert, Button, Field, Loading, Modal, Pill, fmtDate, fmtDateTime } from '../crm/ui'
import { LinkButton, today } from './opsShared'

/* The private yes and no questions: the provider answers them, the office can only read them. */

const CLAIM_FIELDS = [
  { name: 'happenedOn', label: 'When it happened *', type: 'date', max: today() },
  { name: 'filedOn', label: 'When it was filed', type: 'date', max: today() },
  { name: 'carrier', label: 'Insurance company' },
  { name: 'status', label: 'Status *', type: 'select', options: ['Open', 'Dismissed', 'Settled', 'Judgment for the provider', 'Judgment for the patient'] },
  { name: 'amount', label: 'Amount paid', placeholder: 'e.g. $25,000' },
  { name: 'about', label: 'What was it about? *', type: 'textarea', rows: 2, hint: 'Do not write the patient’s name.' },
]

const topics = (questions) => [...new Set(questions.map((q) => q.topic))]
const CONFIRM = 'I confirm that these answers are true and complete. I will tell my practice when something changes.'

export function DisclosureForm({ open, api, onClose, onSaved }) {
  const [data, setData] = useState(null)
  const [answers, setAnswers] = useState({})
  const [signedName, setSignedName] = useState('')
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    setData(null)
    setError('')
    setSignedName('')
    setAgree(false)
    api.disclosures().then((d) => { if (alive) { setData(d); setAnswers(d.answers || {}) } }).catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = (key, patch) => setAnswers((a) => ({ ...a, [key]: { ...a[key], ...patch } }))
  const setClaim = (i, patch) => set('claims', { claims: (answers.claims?.claims || []).map((c, k) => (k === i ? { ...c, ...patch } : c)) })
  const left = data ? data.questions.filter((q) => !answers[q.key]?.answer).length : 0

  async function run(confirm) {
    setBusy(true)
    setError('')
    try {
      await (confirm ? api.confirmDisclosures({ answers, signedName, agree }) : api.saveDisclosures({ answers }))
      onSaved(confirm ? 'Answers confirmed' : 'Saved. You can finish later')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      size="lg"
      title="Disclosure questions"
      subtitle="Insurance companies ask these. Your answers are private: only people your practice allows can read them after you confirm, and every view is recorded."
      onClose={onClose}
      footer={(
        <>
          {error && <p className="mr-auto max-w-[60%] text-[13px] font-semibold text-warn" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" onClick={() => run(false)} disabled={busy || !data}>Save for later</Button>
          <Button onClick={() => run(true)} disabled={busy || !data || left > 0 || !agree || !signedName.trim()}>{busy ? 'Saving…' : 'Confirm answers'}</Button>
        </>
      )}
    >
      {!data ? (!error && <Loading />) : (
        <div className="space-y-6">
          {topics(data.questions).map((topic) => (
            <section key={topic}>
              <h3 className="m-0 mb-1 text-[12px] font-semibold text-brand-700">{topic}</h3>
              <div className="divide-y divide-mist-200">
                {data.questions.filter((q) => q.topic === topic).map((q) => {
                  const a = answers[q.key] || {}
                  const explain = a.answer === q.explain
                  const claims = a.claims || []
                  return (
                    <fieldset key={q.key} className="m-0 min-w-0 border-0 px-0 py-3">
                      <legend className="sr-only">{q.text}</legend>
                      <div className="flex items-start justify-between gap-4">
                        <p className="m-0 text-[13.5px] text-ink-950">{q.text}</p>
                        <span className="flex shrink-0 gap-4 text-[13.5px]">
                          {['YES', 'NO'].map((v) => (
                            <label key={v} className="flex items-center gap-1.5">
                              <input type="radio" name={`disclosure-${q.key}`} checked={a.answer === v} onChange={() => set(q.key, { answer: v })} /> {v === 'YES' ? 'Yes' : 'No'}
                            </label>
                          ))}
                        </span>
                      </div>
                      {explain && q.key === 'claims' && (
                        <div className="mt-3 space-y-3">
                          {claims.map((c, i) => (
                            <div key={i} className="rounded-[5px] border border-mist-200 bg-mist-25 p-3">
                              <div className="mb-2 flex justify-between text-[13px]"><b className="font-semibold">Claim {i + 1}</b><LinkButton onClick={() => set('claims', { claims: claims.filter((_, k) => k !== i) })}>Remove</LinkButton></div>
                              <div className="grid gap-3 sm:grid-cols-2">
                                {CLAIM_FIELDS.map((f) => <Field key={f.name} field={f} value={c[f.name]} values={c} onChange={(v) => setClaim(i, { [f.name]: v })} />)}
                              </div>
                            </div>
                          ))}
                          <Button size="sm" variant="secondary" onClick={() => set('claims', { claims: [...claims, {}] })}>Add a claim</Button>
                        </div>
                      )}
                      {explain && q.key !== 'claims' && (
                        <div className="mt-3"><Field field={{ label: 'Explain what happened and how it ended *', type: 'textarea' }} value={a.details} onChange={(v) => set(q.key, { details: v })} /></div>
                      )}
                    </fieldset>
                  )
                })}
              </div>
            </section>
          ))}
          <section className="rounded-[5px] border border-mist-200 p-4">
            <h3 className="m-0 mb-2 text-[12px] font-semibold text-brand-700">Confirm</h3>
            {left > 0 && <p className="m-0 mb-3 text-[13px] text-sun-700">{left} question{left === 1 ? '' : 's'} left to answer.</p>}
            <Field field={{ label: CONFIRM, type: 'checkbox' }} value={agree} onChange={setAgree} />
            <div className="mt-3 max-w-sm"><Field field={{ label: 'Your full name, as your signature *' }} value={signedName} onChange={setSignedName} /></div>
          </section>
        </div>
      )}
    </Modal>
  )
}

/** For people in the office with permission. Opening it is recorded on the server. */
export function DisclosureReader({ open, api, name, onClose }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return undefined
    let alive = true
    setData(null)
    setError('')
    api.openDisclosures().then((d) => { if (alive) setData(d) }).catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const last = data?.confirmed[0]
  return (
    <Modal
      open={open}
      size="lg"
      title={`Disclosure answers of ${name}`}
      subtitle={last ? `Confirmed by ${last.signedName} on ${fmtDate(last.confirmedAt)}. Only the provider can change them.` : ''}
      onClose={onClose}
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <Alert>{error}</Alert>
      {!data ? (!error && <Loading />) : (
        <div className="space-y-5">
          {topics(data.questions).map((topic) => (
            <section key={topic}>
              <h3 className="m-0 mb-1 text-[12px] font-semibold text-brand-700">{topic}</h3>
              <div className="divide-y divide-mist-200">
                {data.questions.filter((q) => q.topic === topic).map((q) => {
                  const a = data.answers[q.key]
                  return (
                    <div key={q.key} className="py-2.5">
                      <div className="flex items-start justify-between gap-4 text-[13.5px]">
                        <span className="text-ink-950">{q.text}</span>
                        <Pill tone={!a ? 'gray' : a.answer === q.explain ? 'amber' : 'green'}>{!a ? 'Not asked' : a.answer === 'YES' ? 'Yes' : 'No'}</Pill>
                      </div>
                      {a?.details && <p className="m-0 mt-1.5 whitespace-pre-wrap text-[13px] text-mist-700">{a.details}</p>}
                      {(a?.claims || []).map((c, i) => (
                        <p key={i} className="m-0 mt-1.5 text-[13px] text-mist-700">
                          <b className="font-semibold">Claim {i + 1}:</b> {[fmtDate(c.happenedOn), c.filedOn && `filed ${fmtDate(c.filedOn)}`, c.carrier, c.status, c.amount].filter(Boolean).join(' · ')}<br />{c.about}
                        </p>
                      ))}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
          <section>
            <h3 className="m-0 mb-1 text-[12px] font-semibold text-brand-700">Who opened these answers</h3>
            <ul className="m-0 list-none p-0 text-[13px] text-mist-700">{data.views.map((v) => <li key={v.id} className="py-0.5">{v.viewerName}, {fmtDateTime(v.viewedAt)}</li>)}</ul>
          </section>
        </div>
      )}
    </Modal>
  )
}
