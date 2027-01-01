import { useState } from 'react'
import { Alert, Button, DataTable, FormModal, PageHeader, Pill, SearchInput, Segmented, Toolbar, bulkResult, deleteAction, useAsync, useToast } from '../crm/ui'
import { US_STATES } from '../../shared/usStates'
import { ops } from './opsApi'
import { GroupLookUp, LocationLookUp } from './officialChecks'
import { searchHit } from './opsShared'

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const dayName = (d) => d[0].toUpperCase() + d.slice(1)
const address = (v, p = '') => {
  const f = (k) => v[p ? `${p}${dayName(k)}` : k]
  return [[f('street'), f('suite')].filter(Boolean).join(', '), f('city'), [f('state'), f('zip')].filter(Boolean).join(' ')].filter(Boolean).join(', ')
}

const GROUP_SECTIONS = [
  {
    title: 'Group',
    fields: [
      { name: 'npi', label: 'Group NPI (type 2)', span: 2, hint: 'Start here. Look up fills in the name, taxonomy code, mailing address and phone.', maxLength: 10 },
      { name: '_lookup', type: 'panel', render: (form) => <GroupLookUp {...form} /> },
      { name: 'name', label: 'Legal name *', required: true, span: 2, hint: 'Exactly as on the IRS letter and the W-9.', maxLength: 200 },
      { name: 'dba', label: 'Name patients know (DBA)', maxLength: 200 },
      { name: 'taxId', label: 'Tax ID (EIN)', placeholder: '12-3456789', maxLength: 12 },
      { name: 'taxonomyCode', label: 'Taxonomy code', maxLength: 20 },
      { name: 'medicareNumber', label: 'Medicare group number (PTAN)', maxLength: 20 },
      { name: 'medicaidNumber', label: 'Medicaid group number', maxLength: 20 },
      { name: 'active', label: 'Active', type: 'checkbox', hint: 'Only active groups can be chosen for a new application.' },
    ],
  },
  {
    title: 'Mailing address and contact',
    fields: [
      { name: 'street', label: 'Street address', maxLength: 200 }, { name: 'suite', label: 'Suite', maxLength: 40 }, { name: 'city', label: 'City', maxLength: 80 },
      { name: 'state', label: 'State', type: 'select', options: US_STATES }, { name: 'zip', label: 'ZIP', maxLength: 10 },
      { name: 'phone', label: 'Phone', type: 'tel', maxLength: 30 }, { name: 'fax', label: 'Fax', type: 'tel', maxLength: 30 }, { name: 'email', label: 'Email', type: 'email', maxLength: 254 },
      { name: 'contactName', label: 'Credentialing contact', maxLength: 200 }, { name: 'contactPhone', label: 'Contact’s phone', type: 'tel', maxLength: 30 },
    ],
  },
  {
    title: 'Payment address', hint: 'Only if checks go to another address.',
    fields: [
      { name: 'payStreet', label: 'Street address', maxLength: 200 }, { name: 'paySuite', label: 'Suite', maxLength: 40 }, { name: 'payCity', label: 'City', maxLength: 80 },
      { name: 'payState', label: 'State', type: 'select', options: US_STATES }, { name: 'payZip', label: 'ZIP', maxLength: 10 },
    ],
  },
]

/** Opening and closing time of each day. Saved as "08:00-17:00". */
function Hours({ values, setFields }) {
  const parts = (d) => String(values[d] || '').split('-')
  const set = (d, i, v) => { const p = [parts(d)[0] || '', parts(d)[1] || '']; p[i] = v; setFields({ [d]: p[0] || p[1] ? p.join('-') : '' }) }
  const monday = values.monday
  return (
    <div className="space-y-1.5 text-[13px]">
      {DAYS.map((d) => (
        <div key={d} className="flex items-center gap-2">
          <span className="w-24 font-semibold text-navy">{dayName(d)}</span>
          {[0, 1].map((i) => <input key={i} type="time" aria-label={`${dayName(d)} ${i ? 'closes' : 'opens'}`} value={parts(d)[i] || ''} onChange={(e) => set(d, i, e.target.value)} className="rounded-[5px] border border-mist-300 px-2 py-1" />)}
          {!values[d] && <span className="text-mist-600">Closed</span>}
        </div>
      ))}
      {monday && <Button type="button" size="sm" variant="secondary" onClick={() => setFields(Object.fromEntries(DAYS.slice(1, 5).map((d) => [d, monday])))}>Use Monday’s hours until Friday</Button>}
    </div>
  )
}

const LOCATION_SECTIONS = (groups) => [
  {
    title: 'Location',
    fields: [
      { name: 'name', label: 'Name *', required: true, placeholder: 'e.g. Main office', maxLength: 200 },
      { name: 'groupId', label: 'Group', type: 'select', options: groups.map((g) => ({ value: g.id, label: g.name })) },
      { name: '_lookup', type: 'panel', render: (form) => <LocationLookUp {...form} groups={groups} /> },
      { name: 'street', label: 'Street address *', required: true, maxLength: 200 }, { name: 'suite', label: 'Suite', maxLength: 40 }, { name: 'city', label: 'City *', required: true, maxLength: 80 },
      { name: 'state', label: 'State *', type: 'select', required: true, options: US_STATES }, { name: 'zip', label: 'ZIP *', required: true, maxLength: 10 },
      { name: 'phone', label: 'Phone', type: 'tel', maxLength: 30 }, { name: 'fax', label: 'Fax', type: 'tel', maxLength: 30 }, { name: 'email', label: 'Email', type: 'email', maxLength: 254 },
      { name: 'languages', label: 'Languages spoken', maxLength: 200 },
      { name: 'accessible', label: 'Wheelchair accessible', type: 'checkbox' },
      { name: 'active', label: 'Active', type: 'checkbox' },
    ],
  },
  { title: 'Office hours', fields: [{ name: '_hours', type: 'panel', render: (form) => <Hours {...form} /> }] },
]

/** Splits a form into the name and the other answers. */
function toBody({ name, groupId, active, _hours, _lookup, _npi, ...vals }) {
  const bad = DAYS.find((d) => vals[d] && !/^\d\d:\d\d-\d\d:\d\d$/.test(vals[d]))
  if (bad) throw new Error(`Enter the opening and closing time for ${dayName(bad)}.`)
  const late = DAYS.find((d) => vals[d] && vals[d].slice(0, 5) >= vals[d].slice(6))
  if (late) throw new Error(`${dayName(late)}: the closing time is before the opening time.`)
  return { name, groupId: groupId || null, active: Boolean(active), vals }
}

/** The practice's legal groups and offices. Payer applications and provider files choose from these. */
export default function GroupsPage() {
  const { data, loading, error, reload } = useAsync(async () => { const [groups, locations] = await Promise.all([ops.groups.list(), ops.locations.list()]); return { groups, locations } }, [])
  const [view, setView] = useState('groups')
  const [q, setQ] = useState('')
  const [form, setForm] = useState(null)
  const [toast, showToast] = useToast()
  const groups = data?.groups || []
  const isGroups = view === 'groups'
  const store = isGroups ? ops.groups : ops.locations
  const rows = (isGroups ? groups : data?.locations || []).filter((r) => searchHit(q, [r.name, r.groupName, ...Object.values(r.vals)]))
  const state = { key: 'active', label: 'Status', render: (r) => <Pill tone={r.active ? 'green' : 'gray'}>{r.active ? 'Active' : 'Not active'}</Pill> }
  const text = (k, label) => ({ key: k, label, nowrap: true, sortValue: (r) => r.vals[k] || '', render: (r) => r.vals[k] || '—' })
  const name = { key: 'name', label: 'Name', nowrap: true, render: (r) => <span><b className="font-semibold text-ink-950">{r.name}</b>{r.vals.dba && <span className="block text-[12.5px] text-mist-600">{r.vals.dba}</span>}</span> }
  const where = { key: 'address', label: 'Address', sortable: false, render: (r) => address(r.vals) || '—' }
  const columns = isGroups
    ? [name, text('taxId', 'Tax ID'), text('npi', 'Group NPI'), where, text('phone', 'Phone'), { key: 'locations', label: 'Locations' }, { key: 'enrollments', label: 'Payer applications' }, state]
    : [name, { key: 'groupName', label: 'Group', render: (r) => r.groupName || '—' }, where, text('phone', 'Phone'), text('fax', 'Fax'), { key: 'providers', label: 'Providers' }, state]

  return (
    <div>
      <PageHeader
        title="Groups and locations"
        subtitle="Your legal groups and offices, entered once. Payer applications and provider files use them."
        actions={<Button onClick={() => setForm({})}>{isGroups ? 'Add group' : 'Add location'}</Button>}
      />
      <Alert>{error}</Alert>
      <Toolbar right={<Segmented value={view} onChange={setView} options={[{ value: 'groups', label: 'Groups' }, { value: 'locations', label: 'Locations' }]} />}>
        <SearchInput value={q} onChange={setQ} placeholder={isGroups ? 'Search name, tax ID, NPI…' : 'Search name, group, address…'} />
      </Toolbar>
      <DataTable
        key={view}
        columns={columns}
        rows={rows}
        loading={loading}
        actions={(sel) => [
          sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => setForm(sel[0]) },
          deleteAction(sel, {
            one: sel[0].name, many: view, message: 'This cannot be undone. One that is in use can’t be deleted: mark it as not active instead.', remove: (r) => store.remove(r.id),
            after: (r) => { showToast(bulkResult('deleted', r), r.failed ? 'error' : undefined); reload() },
          }),
        ]}
        empty={q ? 'Nothing matches this search.' : isGroups ? 'No groups yet. Add the legal entity that bills insurance.' : 'No locations yet. Add each office where providers see patients.'}
      />
      <FormModal
        open={Boolean(form)}
        title={form?.id ? `Edit ${form.name}` : isGroups ? 'Add a group' : 'Add a location'}
        initial={form?.id ? { ...form.vals, name: form.name, groupId: form.groupId || '', active: form.active } : { active: true, groupId: groups.length === 1 ? groups[0].id : '' }}
        sections={isGroups ? GROUP_SECTIONS : LOCATION_SECTIONS(groups)}
        onClose={() => setForm(null)}
        onSubmit={async (v) => {
          const body = toBody(v)
          await (form.id ? store.update(form.id, body) : store.create(body))
          setForm(null)
          showToast('Saved')
          reload()
        }}
      />
      {toast}
    </div>
  )
}
