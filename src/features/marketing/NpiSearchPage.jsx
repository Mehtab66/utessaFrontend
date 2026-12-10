import { useState } from 'react'
import { Alert, Button, Card, DataTable, DetailGrid, PageHeader, SearchInput, Segmented, SidePanel, Toolbar, useCanOpen, useToast } from '../crm/ui'
import { mkt } from './marketingApi'
import { INPUT, LABEL } from './mktShared'

const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')

/** Plain names mapped to the wording the NPI Registry uses for each specialty. */
export const PROVIDER_TYPES = [
  ['Doctors', [
    ['Cardiologist', 'Cardiovascular Disease'],
    ['Interventional cardiologist', 'Interventional Cardiology'],
    ['Family medicine doctor', 'Family Medicine'],
    ['Internal medicine doctor', 'Internal Medicine'],
    ['Pediatrician', 'Pediatrics'],
    ['Geriatric medicine doctor', 'Geriatric Medicine'],
    ['OB-GYN', 'Obstetrics & Gynecology'],
    ['Orthopedic surgeon', 'Orthopaedic Surgery'],
    ['Neurologist', 'Neurology'],
    ['Endocrinologist (diabetes)', 'Endocrinology, Diabetes & Metabolism'],
    ['Gastroenterologist', 'Gastroenterology'],
    ['Nephrologist (kidney)', 'Nephrology'],
    ['Pulmonologist (lung)', 'Pulmonary Disease'],
    ['Oncologist (cancer)', 'Hematology & Oncology'],
    ['Rheumatologist', 'Rheumatology'],
    ['Infectious disease doctor', 'Infectious Disease'],
    ['Allergist', 'Allergy & Immunology'],
    ['Dermatologist', 'Dermatology'],
    ['Psychiatrist', 'Psychiatry'],
    ['Urologist', 'Urology'],
    ['Ophthalmologist (eye)', 'Ophthalmology'],
    ['ENT (ear, nose, throat)', 'Otolaryngology'],
    ['Pain medicine', 'Pain Medicine'],
    ['Sleep medicine', 'Sleep Medicine'],
    ['Physical medicine & rehab', 'Physical Medicine & Rehabilitation'],
    ['Vascular surgeon', 'Vascular Surgery'],
    ['Radiologist', 'Radiology'],
  ]],
  ['Other clinicians', [
    ['Nurse practitioner', 'Nurse Practitioner'],
    ['Podiatrist', 'Podiatrist'],
    ['Chiropractor', 'Chiropractor'],
    ['Physical therapist', 'Physical Therapist'],
  ]],
  ['Facilities', [
    ['Hospital', 'General Acute Care Hospital'],
    ['Urgent care', 'Urgent Care'],
    ['Home health agency', 'Home Health'],
    ['Skilled nursing facility', 'Skilled Nursing Facility'],
    ['Hospice', 'Hospice Care'],
    ['Clinical lab', 'Clinical Laboratory'],
  ]],
]
const KINDS = [{ value: '', label: 'All' }, { value: 'INDIVIDUAL', label: 'Individuals' }, { value: 'ORGANIZATION', label: 'Practices' }]
const address = (r) => [[r.street, r.street2].filter(Boolean).join(' '), r.city, r.state, r.zip].filter(Boolean).join(', ')

/** Find doctors, practices and facilities by type and area in the free CMS NPI Registry, then add them to outreach. */
export default function NpiSearchPage() {
  const [mode, setMode] = useState('type')
  const [form, setForm] = useState({ type: '', other: '', kind: '', lastName: '', firstName: '', organizationName: '', npi: '', city: '', state: '', zip: '' })
  const [rows, setRows] = useState(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [toast, showToast] = useToast()
  const canAdd = useCanOpen()('/app/provider-leads')
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  async function search(e) {
    e?.preventDefault()
    setError('')
    const specialty = mode === 'type' ? (form.type === 'OTHER' ? form.other : form.type) : ''
    if (mode === 'type' && !specialty) { setError('Choose what kind of provider you are looking for.'); return }
    if (mode === 'type' && !form.city && !form.state && !form.zip) { setError('Add a city, state or ZIP code.'); return }
    setBusy(true)
    try {
      const params = mode === 'type'
        ? { specialty, kind: form.kind, city: form.city, state: form.state, zip: form.zip }
        : { lastName: form.lastName, firstName: form.firstName, organizationName: form.organizationName, npi: form.npi, city: form.city, state: form.state, zip: form.zip }
      setRows((await mkt.npiSearch(params)).map((r) => ({ ...r, id: r.npi })))
      setQ('')
    } catch (err) {
      setError(err.message)
      setRows(null)
    } finally {
      setBusy(false)
    }
  }

  const add = async (list) => {
    let ok = 0
    let msg = ''
    for (const r of list) {
      try {
        const contact = r.contactName && `Contact: ${r.contactName}${r.contactTitle ? ` (${r.contactTitle})` : ''}${r.contactPhone ? `, ${r.contactPhone}` : ''}`
        await mkt.saveProviderLead(null, {
          npi: r.npi, name: r.name, credential: r.credential, specialty: r.specialty, organizationName: r.organizationName,
          phone: r.phone, fax: r.fax, street: [r.street, r.street2].filter(Boolean).join(' '), city: r.city, state: r.state, zip: r.zip,
          stage: 'NEW', notes: contact || null,
        })
        ok += 1
      } catch (err) {
        msg = msg || err.message
      }
    }
    const added = (r) => (list.some((x) => x.npi === r.npi) ? { ...r, alreadyAdded: true } : r)
    setRows((prev) => prev.map(added))
    setOpen((o) => (o ? added(o) : o))
    showToast(msg ? `${ok} added · ${msg}` : `${ok} added to provider outreach.`, msg && !ok ? 'error' : 'ok')
  }

  const shown = (rows || []).filter((r) => !q || `${r.name} ${r.organizationName || ''} ${r.specialty || ''} ${r.city || ''} ${r.zip || ''}`.toLowerCase().includes(q.toLowerCase()))
  const columns = [
    { key: 'name', label: 'Name', locked: true, render: (r) => <span><b>{r.name}</b>{r.credential && <span className="text-mist-500">, {r.credential}</span>}<span className="block text-[12px] text-mist-500">{r.type === 'Organization' ? 'Practice / group' : 'Individual'}</span></span> },
    { key: 'specialty', label: 'Main specialty' },
    { key: 'organizationName', label: 'Practice', render: (r) => r.organizationName || '—' },
    { key: 'address', label: 'Address', render: address },
    { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
    { key: 'fax', label: 'Fax', render: (r) => r.fax || '—' },
    { key: 'npi', label: 'NPI', render: (r) => <span className="font-mono text-[12.5px]">{r.npi}</span> },
    { key: 'alreadyAdded', label: 'On your list', tone: (r) => (r.alreadyAdded ? 'green' : null), render: (r) => (r.alreadyAdded ? 'Yes' : '—') },
  ]

  return (
    <div>
      {toast}
      <PageHeader title="Find providers" subtitle="Pick a type of provider and an area to see everyone listed in the free CMS NPI Registry. Only your search words are sent; no patient data leaves Utessa." />
      <Card className="mb-4">
        <div className="mb-3">
          <Segmented value={mode} onChange={(v) => { setMode(v); setError('') }} options={[{ value: 'type', label: 'By type and area' }, { value: 'name', label: 'By name or NPI' }]} />
        </div>
        <form onSubmit={search} className="space-y-3">
          {mode === 'type' ? (
            <div className="grid gap-3 sm:grid-cols-4">
              <label className={`${LABEL} sm:col-span-2`}>What kind of provider?
                <select className={INPUT} value={form.type} onChange={(e) => set('type', e.target.value)}>
                  <option value="">Choose a type…</option>
                  {PROVIDER_TYPES.map(([group, items]) => (
                    <optgroup key={group} label={group}>{items.map(([l, v]) => <option key={v} value={v}>{l}</option>)}</optgroup>
                  ))}
                  <option value="OTHER">Other (type it)…</option>
                </select>
              </label>
              {form.type === 'OTHER'
                ? <label className={`${LABEL} sm:col-span-2`}>Specialty words<input className={INPUT} value={form.other} onChange={(e) => set('other', e.target.value)} placeholder="For example: Sports Medicine" /></label>
                : (
                  <div className="sm:col-span-2">
                    <p className={`${LABEL} m-0`}>Show</p>
                    <div className="mt-1"><Segmented value={form.kind} onChange={(v) => set('kind', v)} options={KINDS} /></div>
                  </div>
                )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-4">
              <label className={LABEL}>Last name<input className={INPUT} value={form.lastName} onChange={(e) => set('lastName', e.target.value)} /></label>
              <label className={LABEL}>First name<input className={INPUT} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} /></label>
              <label className={LABEL}>Practice name<input className={INPUT} value={form.organizationName} onChange={(e) => set('organizationName', e.target.value)} /></label>
              <label className={LABEL}>NPI number<input className={INPUT} value={form.npi} onChange={(e) => set('npi', e.target.value)} /></label>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <label className={LABEL}>City<input className={INPUT} value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="Chicago" /></label>
            <label className={LABEL}>State
              <select className={INPUT} value={form.state} onChange={(e) => set('state', e.target.value)}>
                <option value="">Any</option>{US_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className={LABEL}>ZIP<input className={INPUT} value={form.zip} onChange={(e) => set('zip', e.target.value)} placeholder="60611" /></label>
            <div className="flex items-end"><Button type="submit" disabled={busy} className="w-full">{busy ? 'Searching…' : 'Search'}</Button></div>
          </div>
        </form>
      </Card>
      <Alert>{error}</Alert>
      {rows && (
        <>
          <Toolbar right={<span className="text-[13px] text-mist-600">{rows.length === 200 ? 'Showing the first 200. Add a city or ZIP to narrow it down.' : `${rows.length} found`}</span>}>
            <SearchInput value={q} onChange={setQ} placeholder="Filter these results…" />
          </Toolbar>
          <DataTable
            columns={columns}
            rows={shown}
            empty="No providers found. Try a nearby city, just the state, or another type."
            onRowClick={setOpen}
            actions={canAdd ? (sel) => [
              sel.some((r) => !r.alreadyAdded) && { label: 'Add to provider outreach', tone: 'primary', onClick: () => add(sel.filter((r) => !r.alreadyAdded)) },
            ] : undefined}
          />
        </>
      )}
      <ProviderRecord r={open} canAdd={canAdd} onAdd={() => add([open])} onClose={() => setOpen(null)} />
    </div>
  )
}

function ProviderRecord({ r, canAdd, onAdd, onClose }) {
  if (!r) return null
  return (
    <SidePanel open title={`${r.name}${r.credential ? `, ${r.credential}` : ''}`} subtitle={`${r.type === 'Organization' ? 'Practice / group' : 'Individual provider'} · NPI ${r.npi}`} onClose={onClose}
      footer={canAdd && (r.alreadyAdded ? <span className="text-[13px] font-semibold text-success-700">On your provider outreach list</span> : <Button onClick={onAdd}>Add to provider outreach</Button>)}>
      <div className="space-y-5">
        <DetailGrid items={[
          ['Main specialty', r.specialty],
          ['Practice', r.organizationName],
          ['Practice address', address(r)],
          ['Phone', r.phone],
          ['Fax', r.fax],
          ['Mailing address', r.mailingAddress],
          r.contactName && ['Contact person', `${r.contactName}${r.contactTitle ? ` (${r.contactTitle})` : ''}`],
          r.contactPhone && ['Contact phone', r.contactPhone],
          r.otherNames?.length > 0 && ['Also known as', r.otherNames.join(', ')],
          ['NPI status', r.status],
          ['In the registry since', r.enumerationDate],
          ['Last updated', r.lastUpdated],
        ]} />
        {r.specialties?.length > 0 && (
          <div>
            <h3 className="m-0 mb-2 text-[13px] font-semibold text-ink-950">All specialties</h3>
            <div className="rounded-[5px] border border-mist-200">
              {r.specialties.map((s, i) => (
                <div key={i} className="flex items-center justify-between gap-2 border-b border-mist-100 px-3 py-2 text-[13px] last:border-0">
                  <span>{s.description}{s.primary && <b className="ml-2 text-[12px] text-brand-700">Main</b>}</span>
                  <span className="text-[12px] text-mist-500">{s.license ? `License ${s.license}${s.state ? ` (${s.state})` : ''}` : ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="m-0 text-[12px] text-mist-600">This is the public record from the CMS NPI Registry. Practices keep it up to date themselves, so call to confirm before visiting.</p>
      </div>
    </SidePanel>
  )
}
