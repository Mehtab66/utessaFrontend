import { useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { api } from '../../shared/api/client'
import { Alert, Button, Card, INPUT, Loading, Modal, PageHeader, Pill, useAsync, useToast } from '../crm/ui'
import { Toggle } from './kit'

const BASE = '/api/v1/automations'
const ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Puerto_Rico']
const zoneName = (z) => z.replace('America/', '').replace('Pacific/', '').replaceAll('_', ' ')
const LABEL = 'block text-[12.5px] font-semibold text-navy'
const TEXTS = [
  ['text2d', 'Text, 2 days before', 3],
  ['text2h', 'Text, 2 hours before', 3],
  ['video2d', 'Text for a video visit, 2 days before', 3],
  ['emailSubject', 'Email subject', 1],
  ['emailBody', 'Email, 2 days before', 9],
]
const SAMPLE = { 'first name': 'Maria', date: 'Mon, Jan 11', day: 'today', time: '10:30 AM' }

/** What Utessa does for the practice by itself: on or off, who hears about it and the wording for patients. */
export default function AutomationsPage() {
  const [toastNode, toast] = useToast()
  const { user } = useAuth()
  const { data, loading, error, reload } = useAsync(() => api(BASE), [])
  const [editing, setEditing] = useState(null)
  const [failed, setFailed] = useState('')

  async function save(a, change) {
    setFailed('')
    try {
      await api(`${BASE}/${a.key}`, { method: 'PUT', body: { enabled: a.enabled, recipients: a.recipients, texts: a.texts, ...change } })
      await reload()
      toast('Saved.')
      return true
    } catch (e) {
      setFailed(e.message)
      return false
    }
  }

  if (loading && !data) return <Loading />
  if (!data) return <Alert>{error}</Alert>
  const reminders = data.automations.find((a) => a.key === 'visit-reminders')
  const modules = [...new Set(data.automations.map((a) => a.module))]
  // Turning on messages to patients opens the check list first; everything else switches at once.
  const flip = (a) => (a.texts && !a.enabled ? setEditing({ ...a, turnOn: true }) : save(a, { enabled: !a.enabled }))

  return (
    <div className="max-w-4xl">
      <PageHeader title="Automations" subtitle="Work Utessa does by itself for the modules you have." />
      <div className="space-y-4">
        {!editing && <Alert>{failed}</Alert>}
        {!data.timeZoneChosen && <Alert tone="warn">Please check your time zone below and save it. Until then Utessa uses {zoneName(data.timeZone)} time.</Alert>}
        {reminders?.enabled && !data.canText && <Alert>Visit reminders can’t be texted: no RingCentral number that can send texts is connected. Connect it under Patient Access, Integrations.</Alert>}
        <Practice key={`${data.timeZone}|${data.phone}|${data.address}`} data={data} onSaved={async () => { await reload(); toast('Saved.') }} />
        {!modules.length && <Alert tone="warn">Turn on a module to get automations.</Alert>}
        {modules.map((m) => (
          <Card key={m} title={m} bodyClassName="p-0">
            <ul className="m-0 list-none divide-y divide-mist-200 p-0">
              {data.automations.filter((a) => a.module === m).map((a) => (
                <li key={a.key} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_150px]">
                  <div>
                    <p className="m-0 text-[14px] font-semibold text-navy">{a.label}</p>
                    <p className="m-0 mt-1 text-[13px] text-mist-700">{a.about}</p>
                    <p className="m-0 mt-1.5 text-[13px] text-mist-700">
                      {a.texts ? 'Goes to: patients who agreed to texts or email.' 
                        : !a.people ? <>Goes to: {a.defaultPeople.charAt(0).toLowerCase() + a.defaultPeople.slice(1)}{a.hears.length > 0 && ` (now ${a.hears.join(', ')})`}.</>
                          : <>Goes to: {a.hears.length > 5 ? `${a.hears.slice(0, 4).join(', ')} and ${a.hears.length - 4} more` : a.hears.join(', ')}.</>}
                      {' '}
                      {(a.texts || a.people) && <button type="button" onClick={() => { setFailed(''); setEditing(a) }} className="font-semibold text-brand-700 hover:underline">{a.texts ? 'Change the wording' : 'Change people'}</button>}
                    </p>
                    {a.note && a.enabled && <p className="m-0 mt-1.5 text-[13px] font-semibold text-sun-700">{a.note}</p>}
                    <p className="m-0 mt-1.5 text-[13px] text-mist-700">{a.lastRunOn ? `Last run ${a.lastRunOn}: ${a.lastRunMessages} message${a.lastRunMessages === 1 ? '' : 's'} sent.` : 'Not run yet.'}</p>
                  </div>
                  <div className="self-start"><Toggle checked={a.enabled} onChange={() => flip(a)} label={a.label} /></div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
        {user?.role === 'OWNER' && <Suggestions onSaved={() => toast('Saved.')} />}
      </div>
      {editing && (editing.texts
        ? <Wording a={editing} data={data} error={failed} onClose={() => { setEditing(null); setFailed('') }} onSave={async (change) => { if (await save(editing, change)) setEditing(null) }} />
        : <People a={editing} error={failed} onClose={() => { setEditing(null); setFailed('') }} onSave={async (change) => { if (await save(editing, change)) setEditing(null) }} />)}
      {toastNode}
    </div>
  )
}

function Suggestions({ onSaved }) {
  const { data, error, reload } = useAsync(() => api('/api/v1/suggestions/mine'), [])
  const [failed, setFailed] = useState('')
  async function flip() {
    setFailed('')
    try {
      await api('/api/v1/suggestions/mine', { method: 'PUT', body: { on: !data.on } })
      await reload()
      onSaved()
    } catch (e) {
      setFailed(e.message)
    }
  }
  return (
    <Card title="Emails from Utessa" bodyClassName="p-0">
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_150px]">
        <div>
          <Alert>{failed || error}</Alert>
          <p className="m-0 text-[14px] font-semibold text-navy">Module suggestions</p>
          <p className="m-0 mt-1 text-[13px] text-mist-700">At most one email every 14 days about a module your practice does not have. Billing emails and work alerts are not affected.</p>
          <p className="m-0 mt-1.5 text-[13px] text-mist-700">Goes to: only you.</p>
        </div>
        {data && <div className="self-start"><Toggle checked={data.on} onChange={flip} label="Module suggestions" /></div>}
      </div>
    </Card>
  )
}

function Practice({ data, onSaved }) {
  const [form, setForm] = useState({ timeZone: data.timeZone, phone: data.phone || '', address: data.address || '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`${BASE}/practice`, { method: 'PUT', body: form })
      await onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title="Your practice" subtitle="All times follow this time zone. Patients see the phone number and address in visit reminders.">
      <form onSubmit={save}>
        <Alert>{error}</Alert>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={LABEL}>Time zone
            <select className={INPUT} value={form.timeZone} onChange={set('timeZone')}>
              {[...new Set([form.timeZone, ...ZONES])].map((z) => <option key={z} value={z}>{zoneName(z)}</option>)}
            </select>
          </label>
          <label className={LABEL}>Phone patients call<input className={INPUT} type="tel" value={form.phone} onChange={set('phone')} /></label>
          <label className={`${LABEL} sm:col-span-2`}>Address<input className={INPUT} value={form.address} onChange={set('address')} maxLength={300} /></label>
        </div>
        <div className="mt-3 flex justify-end"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></div>
      </form>
    </Card>
  )
}

function People({ a, error, onClose, onSave }) {
  const [standard, setStandard] = useState(!a.recipients)
  const [picked, setPicked] = useState(new Set(a.recipients || []))
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  return (
    <Modal open size="md" title="Who gets this?" subtitle={a.label} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!standard && !picked.size} onClick={() => onSave({ recipients: standard ? null : [...picked] })}>Save</Button></>}
    >
      <div className="space-y-3 text-sm text-brand-950">
        <Alert>{error}</Alert>
        {!standard && !picked.size && <p className="m-0 text-[13px] font-semibold text-warn">Choose at least one person.</p>}
        <label className="flex items-start gap-2"><input type="radio" name="who" className="mt-1" checked={standard} onChange={() => setStandard(true)} /><span>{a.defaultPeople}</span></label>
        <label className="flex items-start gap-2"><input type="radio" name="who" className="mt-1" checked={!standard} onChange={() => setStandard(false)} /><span>Only these people</span></label>
        {!standard && (
          <div className="ml-6 max-h-64 space-y-2 overflow-auto">
            {a.people.map((p) => (
              <label key={p.id} className="flex items-center gap-2"><input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />{p.name}</label>
            ))}
            <p className="m-0 text-[12.5px] text-mist-700">Only people whose role can open the page are listed.</p>
          </div>
        )}
      </div>
    </Modal>
  )
}

function Wording({ a, data, error, onClose, onSave }) {
  const [texts, setTexts] = useState(a.texts)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const fill = (t) => {
    const values = { ...SAMPLE, practice: data.practiceName, 'practice phone': data.phone || '(your phone number)', 'practice address': data.address || '' }
    return (data.address ? t : t.replace(/^\{practice address\}\n?/m, '')).replace(/\{([^{}]*)\}/g, (all, k) => values[k] ?? all)
  }
  const changed = TEXTS.some(([k]) => texts[k] !== a.standardTexts[k])
  return (
    <Modal open size="lg" title={a.turnOn ? 'Turn on visit reminders?' : 'Wording of the visit reminders'} onClose={onClose}
      footer={<>
        {changed && <Button variant="secondary" onClick={() => setTexts(a.standardTexts)}>Use the standard wording</Button>}
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={busy || (a.turnOn && !ready)} onClick={async () => { setBusy(true); await onSave({ texts, enabled: a.turnOn || a.enabled }); setBusy(false) }}>{a.turnOn ? 'Turn on' : 'Save'}</Button>
      </>}
    >
      <div className="space-y-4 text-sm text-brand-950">
        <Alert>{error}</Alert>
        {a.turnOn && (
          <div>
            <p className="m-0 mb-2 font-semibold">Before patients get reminders</p>
            <ul className="m-0 list-disc space-y-1 pl-5">
              <li>RingCentral is connected and its number is approved for business texts. {data.canText ? <Pill tone="green">Connected</Pill> : <Pill tone="red">Not connected</Pill>}</li>
              <li>You have signed BAAs with your text and email providers.</li>
              <li>A lawyer checked the wording and your consent rules (TCPA and HIPAA).</li>
              <li>The phone number and address on this page are right. {data.phone ? null : <Pill tone="red">No phone number yet</Pill>}</li>
            </ul>
            <label className="mt-3 flex items-start gap-2 font-semibold"><input type="checkbox" className="mt-1" checked={ready} onChange={(e) => setReady(e.target.checked)} />I checked these points for our practice</label>
          </div>
        )}
        <p className="m-0 mb-4 text-mist-700">Utessa fills in the words in {'{ }'}. Don’t add the reason for the visit, a specialty or insurance details.</p>
        {TEXTS.map(([k, label, rows]) => (
          <div key={k}>
            <label className={LABEL}>{label}
              {rows === 1
                ? <input className={INPUT} value={texts[k]} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} />
                : <textarea className={INPUT} rows={rows} value={texts[k]} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} />}
            </label>
            <p className="m-0 mt-1 whitespace-pre-line rounded-[5px] bg-mist-100 px-3 py-2 text-[13px] text-mist-700">{fill(texts[k])}</p>
          </div>
        ))}
      </div>
    </Modal>
  )
}
