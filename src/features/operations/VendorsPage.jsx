import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../shared/api/client'
import { ResourceWorkspace, useResourceList } from '../../shared/ui/ResourceWorkspace'
import { dateCol, dueCol, textCol } from './opsShared'
import { notFutureDateError } from '../../shared/validation/contact'

const BAA_TONE = {
  SIGNED: 'green',
  PENDING: 'amber',
  MISSING: 'red',
  NOT_REQUIRED: 'gray',
}

const BAA_LABEL = { SIGNED: 'Signed', PENDING: 'Pending', MISSING: 'Missing', NOT_REQUIRED: 'Not required' }
const money = (v) => (v != null && v !== '' ? `$${Number(v).toLocaleString()}` : null)
const yesNo = (v) => (v ? 'Yes' : 'No')

const TABS = [
  { key: 'details', label: 'Vendor details', caption: 'Who the vendor is and how to reach them' },
  { key: 'more', label: 'Contract & compliance', caption: 'Contract dates, cost, PHI and BAA' },
]

// The columns the table shows until an owner or admin changes them
const DEFAULT_COLUMNS = ['name', 'specialty', 'folder', 'contactName', 'handlesPhi', 'baaStatus', 'monthlyCost', 'active']

/** Every column the Vendors table can show. */
const COLUMNS = [
  {
    key: 'name', label: 'Vendor', locked: true, type: 'person', desc: 'Name, links to the vendor', tab: 'details',
    csv: (r) => r.name, render: (r) => <Link to={`/app/vendors/${r.id}`} className="font-bold text-ink-950 hover:text-brand-700">{r.name}</Link>,
  },
  textCol('specialty', 'Specialty', 'What the vendor does'),
  textCol('folder', 'Folder', 'Folder in the vendor list', { csv: (r) => r.folder || r.category, render: (r) => r.folder || r.category }),
  textCol('contactName', 'Contact', 'Main contact person'),
  textCol('contactRole', 'Contact role', 'Main contact’s job'),
  textCol('email', 'Email', 'Contact email', { type: 'email' }),
  textCol('phone', 'Phone', 'Contact phone', { type: 'phone', nowrap: true }),
  textCol('website', 'Website', 'Vendor website', { type: 'link' }),
  {
    key: 'active', label: 'Active', type: 'status', tab: 'details', desc: 'Active or inactive', nowrap: true,
    csv: (r) => yesNo(r.active), render: (r) => (r.active ? 'Active' : 'Inactive'), tone: (r) => (r.active ? 'green' : 'gray'),
  },
  {
    key: 'handlesPhi', label: 'PHI', type: 'status', tab: 'more', desc: 'Handles patient health information', nowrap: true,
    csv: (r) => yesNo(r.handlesPhi), render: (r) => yesNo(r.handlesPhi), tone: (r) => (r.handlesPhi ? 'amber' : null),
  },
  {
    key: 'baaStatus', label: 'BAA', type: 'status', tab: 'more', desc: 'Business associate agreement', nowrap: true,
    csv: (r) => BAA_LABEL[r.baaStatus] || r.baaStatus, render: (r) => BAA_LABEL[r.baaStatus] || r.baaStatus, tone: (r) => BAA_TONE[r.baaStatus] || 'gray',
  },
  dateCol('baaSignedOn', 'BAA signed', 'Date the BAA was signed', { tab: 'more' }),
  dateCol('contractStart', 'Contract start', 'First day of the contract', { tab: 'more' }),
  dueCol('contractEnd', 'Contract end', 'Turns yellow 60 days before it ends, red in the last 30 days', { tab: 'more' }),
  { key: 'autoRenews', label: 'Auto-renews', type: 'status', tab: 'more', desc: 'Contract renews by itself', csv: (r) => yesNo(r.autoRenews), render: (r) => yesNo(r.autoRenews) },
  textCol('cancellationNoticeDays', 'Notice days', 'Days of notice to cancel', { type: 'number', tab: 'more' }),
  { key: 'monthlyCost', label: 'Monthly', type: 'number', tab: 'more', desc: 'Monthly cost', nowrap: true, csv: (r) => r.monthlyCost ?? '', render: (r) => money(r.monthlyCost) },
  textCol('paymentTerms', 'Payment terms', 'For example Net 30', { tab: 'more' }),
  {
    key: 'documents', label: 'Documents', type: 'number', tab: 'more', desc: 'Files saved on the vendor', nowrap: true,
    csv: (r) => r.documents?.length ?? 0, render: (r) => `${r.documents?.length ?? 0}`,
  },
]

export default function VendorsPage() {
  const { rows, loading, error, refresh } = useResourceList(() => api('/api/v1/vendors'))
  const [params] = useSearchParams()
  const rowFilter = params.get('baa') === 'open'
    ? (r) => r.active !== false && (r.baaStatus === 'PENDING' || r.baaStatus === 'MISSING')
    : undefined
  const [specialties, setSpecialties] = useState([])
  useEffect(() => {
    api('/api/v1/operations/specialty-templates').then((t) => setSpecialties(t.map((x) => x.name))).catch(() => setSpecialties([]))
  }, [])
  const form = useMemo(() => withSpecialty(vendorForm, specialties), [specialties])

  return (
    <ResourceWorkspace
      title="Vendors"
      subtitle="Vendor records with PHI flags, contract terms, cost, BAA and account details."
      addLabel="+ Add vendor"
      tableKey="vendors"
      columns={COLUMNS}
      defaultColumns={DEFAULT_COLUMNS}
      columnTabs={TABS}
      rows={rows}
      loading={loading}
      error={error}
      empty="No vendors yet. Add labs, IT, billing companies and other BA partners."
      exportName="vendors"
      searchPlaceholder="Search vendor, specialty, contact, email…"
      searchFields={['contactRole', 'phone', 'email', 'website', 'notes', 'paymentTerms']}
      rowFilter={rowFilter}
      statusField={{ key: 'active', label: 'Status', options: [{ value: true, label: 'Active' }, { value: false, label: 'Inactive' }] }}
      onRefresh={refresh}
      onCreate={(body) => api('/api/v1/vendors', { method: 'POST', body: toPayload(body) })}
      onEdit={(id, body) => api(`/api/v1/vendors/${id}`, { method: 'PUT', body: toPayload(body) })}
      onDelete={(id) => api(`/api/v1/vendors/${id}`, { method: 'DELETE' })}
      form={form}
    />
  )
}

const vendorForm = {
  defaults: () => ({
    name: '',
    specialty: '',
    category: 'IT / EHR',
    folder: 'IT / EHR',
    contactName: '',
    contactRole: '',
    email: '',
    phone: '',
    website: '',
    accountNumber: '',
    handlesPhi: true,
    contractStart: '',
    contractEnd: '',
    autoRenews: false,
    cancellationNoticeDays: '30',
    monthlyCost: '',
    paymentTerms: 'Net 30',
    baaStatus: 'PENDING',
    baaSignedOn: '',
    notes: '',
    active: true,
    documents: [],
  }),
  fromRow: (r) => ({
    name: r.name || '',
    specialty: r.specialty || '',
    category: r.category || '',
    folder: r.folder || r.category || '',
    contactName: r.contactName || '',
    contactRole: r.contactRole || '',
    email: r.email || '',
    phone: r.phone || '',
    website: r.website || '',
    accountNumber: r.accountNumber || '',
    handlesPhi: Boolean(r.handlesPhi),
    contractStart: r.contractStart || '',
    contractEnd: r.contractEnd || '',
    autoRenews: Boolean(r.autoRenews),
    cancellationNoticeDays: r.cancellationNoticeDays != null ? String(r.cancellationNoticeDays) : '',
    monthlyCost: r.monthlyCost != null ? String(r.monthlyCost) : '',
    paymentTerms: r.paymentTerms || '',
    baaStatus: r.baaStatus || 'PENDING',
    baaSignedOn: r.baaSignedOn || '',
    notes: r.notes || '',
    active: r.active !== false,
    documents: r.documents || [],
  }),
  sections: [
    {
      title: '1 · Vendor profile',
      fields: [
        { name: 'name', label: 'Vendor name *', required: true, maxLength: 255 },
        {
          name: 'folder',
          label: 'Folder *',
          type: 'select',
          required: true,
          options: [
            'IT / EHR',
            'Laboratory',
            'Billing company',
            'Imaging',
            'Medical waste',
            'Cleaning',
            'Telecom',
            'Payroll',
            'Other',
          ].map((v) => ({ value: v, label: v })),
        },
        { name: 'category', label: 'Category *', required: true },
        { name: 'contactName', label: 'Contact name and role' },
        { name: 'contactRole', label: 'Contact role' },
        { name: 'phone', label: 'Phone', type: 'tel' },
        { name: 'email', label: 'Email', type: 'email' },
        { name: 'website', label: 'Website', website: true },
        { name: 'accountNumber', label: 'Account / customer number' },
      ],
    },
    {
      title: '2 · PHI & BAA',
      fields: [
        {
          name: 'handlesPhi',
          label: 'Handles patient data (PHI)? *',
          type: 'checkbox',
          hint: 'Yes — requires a Business Associate Agreement',
        },
        {
          name: 'baaStatus',
          label: 'BAA status',
          type: 'select',
          required: true,
          options: [
            { value: 'SIGNED', label: 'Signed' },
            { value: 'PENDING', label: 'Pending' },
            { value: 'MISSING', label: 'Missing' },
            { value: 'NOT_REQUIRED', label: 'Not required' },
          ],
        },
        { name: 'baaSignedOn', label: 'BAA signed', type: 'date', show: (v) => v.baaStatus === 'SIGNED', validate: (v) => notFutureDateError(v, { label: 'BAA signed date' }) },
      ],
    },
    {
      title: '3 · Contract & cost',
      fields: [
        { name: 'contractStart', label: 'Contract start', type: 'date' },
        { name: 'contractEnd', label: 'Contract end / renewal date', type: 'date', validate: (v, values) => (v && values?.contractStart && v <= values.contractStart ? 'Contract end must be after contract start.' : '') },
        { name: 'autoRenews', label: 'Auto-renews?', type: 'checkbox', hint: 'Yes' },
        { name: 'cancellationNoticeDays', label: 'Cancellation notice (days)', type: 'number', min: 0, minMessage: 'Cancellation notice cannot be negative.' },
        { name: 'monthlyCost', label: 'Monthly cost (USD)', type: 'number', step: '0.01', min: 0, max: 9999999.99, minMessage: 'Monthly cost cannot be negative.', maxMessage: 'Enter an amount up to 9999999.99.' },
        { name: 'paymentTerms', label: 'Payment terms' },
        { name: 'active', label: 'Active vendor', type: 'checkbox', hint: 'Currently engaged' },
        { name: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
    },
  ],
}

function toPayload(values) {
  return {
    ...values,
    category: values.category || values.folder,
    folder: values.folder || values.category,
    contractStart: values.contractStart || null,
    contractEnd: values.contractEnd || null,
    baaSignedOn: values.baaSignedOn || null,
    cancellationNoticeDays: values.cancellationNoticeDays === '' ? null : Number(values.cancellationNoticeDays),
    monthlyCost: values.monthlyCost === '' ? null : Number(values.monthlyCost),
    documents: values.documents || [],
  }
}

/** Adds the practice-specialty picker (from Specialty templates) to the vendor profile section. */
function withSpecialty(form, specialties) {
  if (!specialties.length) return form
  const [first, ...rest] = form.sections
  const field = { name: 'specialty', label: 'Specialty', type: 'select', options: [{ value: '', label: '—' }, ...specialties.map((v) => ({ value: v, label: v }))] }
  return { ...form, sections: [{ ...first, fields: [first.fields[0], field, ...first.fields.slice(1)] }, ...rest] }
}
