import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert, Button, ConfirmModal, DataTable, DetailGrid, FilterSelect, FormModal, PageHeader, Pill, SearchInput, SidePanel,
  Toolbar, formatPhone, useAsync, useToast,
} from '../crm/ui'
import { tools } from './toolsApi'

/** Types of outside contacts people add, plus the record types the directory reads. */
export const DIRECTORY_TYPES = [
  { value: 'LAB', label: 'Lab', tone: 'teal' },
  { value: 'PHARMACY', label: 'Pharmacy', tone: 'green' },
  { value: 'HOSPITAL', label: 'Hospital', tone: 'red' },
  { value: 'IMAGING', label: 'Imaging center', tone: 'blue' },
  { value: 'PAYER', label: 'Insurance / payer', tone: 'amber' },
  { value: 'SPECIALIST', label: 'Specialist office', tone: 'ink' },
  { value: 'HOME_HEALTH', label: 'Home health / hospice', tone: 'teal' },
  { value: 'DME', label: 'Medical equipment (DME)', tone: 'gray' },
  { value: 'INTERPRETER', label: 'Interpreter service', tone: 'blue' },
  { value: 'GOVERNMENT', label: 'Government / public health', tone: 'gray' },
  { value: 'OTHER', label: 'Other', tone: 'gray' },
]
const RECORD_TYPES = [
  { value: 'STAFF', label: 'Staff', tone: 'gray' },
  { value: 'PROVIDER', label: 'Provider', tone: 'ink' },
  { value: 'VENDOR', label: 'Vendor', tone: 'amber' },
  { value: 'PARTNER', label: 'Referral partner', tone: 'blue' },
]
const ALL_TYPES = [...DIRECTORY_TYPES, ...RECORD_TYPES]
const typeOf = (v) => ALL_TYPES.find((t) => t.value === v) || { label: v, tone: 'gray' }

const EMPTY = { name: '', category: 'LAB', contactName: '', phone: '', fax: '', email: '', website: '', street: '', city: '', state: '', zip: '', hours: '', notes: '', favorite: false }
const FORM = [
  { fields: [
    { name: 'name', label: 'Name *', required: true, span: 2, placeholder: 'For example Quest Diagnostics, Main St' },
    { name: 'category', label: 'Type *', type: 'select', required: true, options: DIRECTORY_TYPES.map(({ value, label }) => ({ value, label })) },
    { name: 'contactName', label: 'Contact person' },
    { name: 'phone', label: 'Phone', type: 'tel' },
    { name: 'fax', label: 'Fax', type: 'tel' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'website', label: 'Website or portal' },
    { name: 'street', label: 'Street', span: 2 },
    { name: 'city', label: 'City' },
    { name: 'state', label: 'State' },
    { name: 'zip', label: 'ZIP' },
    { name: 'hours', label: 'Hours', placeholder: 'Mon–Fri 8–5' },
    { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Account number, best time to call, which fax to use for orders…' },
    { name: 'favorite', label: 'Pin to the top of the directory', type: 'checkbox', span: 2 },
  ] },
]

function Phone({ value }) {
  if (!value) return <span className="text-mist-400">—</span>
  return <a href={`tel:${value}`} onClick={(e) => e.stopPropagation()} className="font-medium text-brand-700 no-underline hover:underline">{formatPhone(value)}</a>
}

/** One phone and fax book: outside contacts the practice adds, plus staff, providers, vendors and referral partners. */
export default function DirectoryPage() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(() => tools.directory(), [])
  const [toast, showToast] = useToast()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('ALL')
  const [openId, setOpenId] = useState(null)
  const [edit, setEdit] = useState(null) // { id?, values }
  const [remove, setRemove] = useState(null)
  const rows = useMemo(() => data || [], [data])

  const counts = useMemo(() => {
    const c = { FAV: 0 }
    rows.forEach((r) => { c[r.category] = (c[r.category] || 0) + 1; if (r.favorite) c.FAV++ })
    return c
  }, [rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return rows
      .filter((r) => type === 'ALL' || (type === 'FAV' ? r.favorite : r.category === type))
      .filter((r) => !q
        || `${r.name || ''} ${r.detail || ''} ${r.contactName || ''} ${r.email || ''} ${r.address || ''} ${r.notes || ''}`.toLowerCase().includes(q)
        || (digits.length >= 3 && `${r.phone || ''} ${r.fax || ''}`.replace(/\D/g, '').includes(digits)))
  }, [rows, type, query])

  const open = rows.find((r) => r.id === openId) || null

  async function startEdit(entry) {
    try {
      const c = await tools.contact(entry.id.slice(2))
      setEdit({ id: c.id, values: { ...EMPTY, ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v ?? (k === 'favorite' ? false : '')])) } })
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  const typeOptions = [
    { value: 'FAV', label: 'Pinned', count: counts.FAV },
    ...ALL_TYPES.filter((t) => counts[t.value]).map((t) => ({ value: t.value, label: t.label, count: counts[t.value] })),
  ]

  return (
    <div>
      {toast}
      <PageHeader
        title="Practice directory"
        subtitle="Phone, fax and email for labs, pharmacies, hospitals, payers and everyone you work with, in one place."
        actions={<Button onClick={() => setEdit({ values: EMPTY })}>Add contact</Button>}
      />
      <Alert>{error}</Alert>
      <Toolbar right={<span className="text-[12.5px] text-mist-600">{filtered.length} of {rows.length}</span>}>
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, phone, fax, notes…" className="w-72" />
        <FilterSelect label="Type" value={type} onChange={setType} options={typeOptions} allCount={rows.length} />
      </Toolbar>
      <DataTable
        loading={loading && !data}
        rows={filtered}
        empty={rows.length ? 'No contacts match.' : 'No contacts yet. Add the labs, pharmacies, hospitals and payers you call most.'}
        onRowClick={(r) => setOpenId(r.id)}
        actions={(sel) => {
          const mine = sel.filter((r) => r.editable)
          if (mine.length !== sel.length) return []
          return [
            { label: sel.every((r) => r.favorite) ? 'Unpin' : 'Pin to top', onClick: async (list) => {
              const pin = !list.every((r) => r.favorite)
              for (const r of list) {
                const c = await tools.contact(r.id.slice(2))
                await tools.updateContact(c.id, { ...c, favorite: pin })
              }
              reload()
            } },
            { label: 'Delete', tone: 'danger', onClick: (list) => setRemove(list) },
          ]
        }}
        columns={[
          {
            key: 'name',
            label: 'Name',
            render: (r) => (
              <span className="block min-w-0">
                <b className="font-semibold text-ink-950">{r.name}</b>{r.favorite && <span className="ml-1.5 text-[11px] font-semibold text-sun-700">Pinned</span>}
                {r.detail && <span className="block text-[12px] text-mist-600">{r.detail}</span>}
              </span>
            ),
            sortValue: (r) => (r.name || '').toLowerCase(),
          },
          { key: 'category', label: 'Type', nowrap: true, render: (r) => <Pill tone={typeOf(r.category).tone}>{typeOf(r.category).label}</Pill>, sortValue: (r) => typeOf(r.category).label },
          { key: 'contactName', label: 'Contact', render: (r) => r.contactName || <span className="text-mist-400">—</span> },
          { key: 'phone', label: 'Phone', nowrap: true, render: (r) => <Phone value={r.phone} /> },
          { key: 'fax', label: 'Fax', nowrap: true, render: (r) => (r.fax ? formatPhone(r.fax) : <span className="text-mist-400">—</span>) },
          { key: 'email', label: 'Email', render: (r) => (r.email ? <a href={`mailto:${r.email}`} onClick={(e) => e.stopPropagation()} className="text-brand-700 no-underline hover:underline">{r.email}</a> : <span className="text-mist-400">—</span>) },
        ]}
      />

      <SidePanel
        open={Boolean(open)}
        title={open?.name}
        subtitle={open && typeOf(open.category).label}
        onClose={() => setOpenId(null)}
        footer={open && (
          open.editable
            ? <><Button variant="secondary" onClick={() => setRemove([open])}>Delete</Button><Button onClick={() => startEdit(open)}>Edit</Button></>
            : open.link ? <Button onClick={() => navigate(open.link)}>Open record</Button> : null
        )}
      >
        {open && (
          <div className="space-y-4">
            <DetailGrid items={[
              open.detail && ['About', open.detail],
              ['Contact person', open.contactName],
              ['Phone', open.phone ? <Phone value={open.phone} /> : null],
              ['Fax', open.fax ? formatPhone(open.fax) : null],
              ['Email', open.email ? <a href={`mailto:${open.email}`} className="text-brand-700">{open.email}</a> : null],
              open.website && ['Website or portal', <a href={/^https?:\/\//.test(open.website) ? open.website : `https://${open.website}`} target="_blank" rel="noopener noreferrer" className="text-brand-700">{open.website}</a>],
              ['Address', open.address],
              open.hours && ['Hours', open.hours],
            ].filter(Boolean)}
            />
            {open.notes && <p className="m-0 whitespace-pre-wrap rounded-[5px] bg-mist-25 p-3 text-[13px] text-ink-950">{open.notes}</p>}
            {!open.editable && open.source === 'CUSTOM' && <p className="m-0 text-[12.5px] text-mist-600">Only the person who added this contact, or an owner or admin, can change it.</p>}
            {open.source !== 'CUSTOM' && <p className="m-0 text-[12.5px] text-mist-600">This comes from the {typeOf(open.category).label.toLowerCase()} record. Change it there.</p>}
          </div>
        )}
      </SidePanel>

      <FormModal
        open={Boolean(edit)}
        size="md"
        title={edit?.id ? 'Edit contact' : 'Add contact'}
        subtitle="Everyone in the practice can see the directory."
        submitLabel={edit?.id ? 'Save' : 'Add contact'}
        initial={edit?.values || EMPTY}
        sections={FORM}
        onClose={() => setEdit(null)}
        onSubmit={async (v) => {
          if (edit.id) await tools.updateContact(edit.id, v)
          else await tools.addContact(v)
          showToast(edit.id ? 'Contact saved' : 'Contact added')
          setEdit(null)
          reload()
        }}
      />

      <ConfirmModal
        open={Boolean(remove)}
        title={remove?.length === 1 ? `Delete ${remove[0].name}?` : `Delete ${remove?.length} contacts?`}
        message="They're removed from the directory for everyone."
        onClose={() => setRemove(null)}
        onConfirm={async () => {
          const list = remove
          setRemove(null)
          try {
            for (const r of list) await tools.deleteContact(r.id.slice(2))
            showToast(list.length === 1 ? 'Contact deleted' : `${list.length} contacts deleted`)
            setOpenId(null)
          } catch (e) {
            showToast(e.message, 'error')
          }
          reload()
        }}
      />
    </div>
  )
}
