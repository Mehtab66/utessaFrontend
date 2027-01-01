import { useState } from 'react'
import { Button, DataTable, FormModal, Pill, bulkResult, deleteAction, fmtDate } from '../crm/ui'
import { ops } from './opsApi'
import { invoiceFileError } from './opsShared'
import { daysUntil, today } from './opsShared'

/** Small icon and one-line description for each column in the + list. */
const INVOICE_COLUMN_INFO = {
  vendor: ['person', 'Vendor who sent the invoice'],
  number: ['number', 'Invoice number'],
  invoiceDate: ['date', 'Date on the invoice'],
  description: ['text', 'What the invoice is for'],
  amount: ['number', 'Invoice total'],
  dueDate: ['date', 'Date payment is due'],
  status: ['status', 'Unpaid, paid, overdue, disputed or void'],
  paid: ['date', 'Paid date, method and reference'],
}

const money = (v) => (v != null && v !== '' ? `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : null)
const INVOICE_DEFAULT_COLUMNS = ['vendor', 'number', 'invoiceDate', 'description', 'amount', 'dueDate', 'status', 'paid', 'actions']
const INVOICE_COLUMN_TABS = [
  { key: 'details', label: 'Invoice details', caption: 'Number, date, amount and status' },
  { key: 'more', label: 'Payment', caption: 'When and how it was paid' },
]

export const INVOICE_TONE = { Unpaid: 'amber', Paid: 'green', Disputed: 'red', Void: 'gray' }

export function invoiceState(inv) {
  if (inv.status === 'Unpaid' && inv.dueDate && daysUntil(inv.dueDate) < 0) return { tone: 'red', label: 'Overdue' }
  return { tone: INVOICE_TONE[inv.status] || 'gray', label: inv.status }
}

/** Invoice amount as shown in the table, e.g. "$1,240.50" (empty when there is none). */
export const invoiceMoney = (amount) => (amount != null && amount !== '' ? `$${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '')

/**
 * Does an invoice match a search? Looks at the vendor name, invoice #, description, amount (as typed or as shown),
 * status (including Overdue), payment method and reference, and every date (as shown or as written).
 */
export function invoiceMatches(inv, query, vendorName = '') {
  const needle = String(query || '').trim().toLowerCase()
  if (!needle) return true
  const dates = [inv.invoiceDate, inv.dueDate, inv.paidOn].filter(Boolean).flatMap((d) => [d, fmtDate(d)])
  return [vendorName, inv.number, inv.description, inv.amount, invoiceMoney(inv.amount), invoiceState(inv).label, inv.status, inv.method, inv.reference, inv.notes, ...dates]
    .some((x) => x != null && x !== '' && String(x).toLowerCase().includes(needle))
}

/** Table of invoices plus the add / edit form (with an optional PDF saved to the vendor's Invoices folder). */
export function InvoiceTable({ invoices, vendors, loading, showVendor = true, onChanged, onToast, fixedVendorId, addLabel, empty = 'No invoices yet.' }) {
  const [form, setForm] = useState(null)
  const [file, setFile] = useState(null)
  const vendorById = Object.fromEntries(vendors.map((v) => [v.id, v]))

  const columns = [
    ...(showVendor ? [{ key: 'vendor', label: 'Vendor', locked: true, sortValue: (i) => vendorById[i.vendorId]?.name || '', render: (i) => <b className="font-semibold">{vendorById[i.vendorId]?.name || '—'}</b> }] : []),
    { key: 'number', label: 'Invoice #', locked: !showVendor, render: (i) => <span className="font-mono text-[12.5px]">{i.number}</span> },
    { key: 'invoiceDate', label: 'Date', render: (i) => fmtDate(i.invoiceDate) },
    { key: 'description', label: 'Description' },
    { key: 'amount', label: 'Amount', align: 'right', sortValue: (i) => Number(i.amount || 0), render: (i) => (i.amount != null ? `$${Number(i.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—') },
    { key: 'dueDate', label: 'Due', render: (i) => fmtDate(i.dueDate) },
    { key: 'status', label: 'Status', render: (i) => { const s = invoiceState(i); return <Pill tone={s.tone} dot>{s.label}</Pill> } },
    { key: 'paid', label: 'Paid', sortable: false, render: (i) => (i.status === 'Paid' ? <span className="text-[12.5px]">{fmtDate(i.paidOn)}{i.method ? ` · ${i.method}` : ''}{i.reference ? <span className="block text-mist-500">{i.reference}</span> : null}</span> : '—') },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'paidOn', label: 'Paid on', desc: 'Date it was paid', type: 'date', tab: 'more', nowrap: true, render: (i) => (i.paidOn ? fmtDate(i.paidOn) : null) },
    { key: 'paidAmount', label: 'Amount paid', desc: 'What was paid', type: 'number', tab: 'more', align: 'right', sortValue: (i) => Number(i.paidAmount || 0), render: (i) => money(i.paidAmount) },
    { key: 'balance', label: 'Balance', desc: 'Amount minus amount paid', type: 'number', tab: 'more', align: 'right', sortValue: (i) => Number(i.amount || 0) - Number(i.paidAmount || 0), render: (i) => (i.amount != null ? money(Number(i.amount) - Number(i.paidAmount || 0)) : null) },
    { key: 'method', label: 'Method', desc: 'ACH, check, card…', type: 'status', tab: 'more' },
    { key: 'reference', label: 'Payment reference', desc: 'Check or confirmation number', type: 'number', tab: 'more' },
    { key: 'hasFile', label: 'PDF', desc: 'Invoice file attached', type: 'status', tab: 'more', render: (i) => (i.fileId ? 'Attached' : 'None') },
  ]
  const one = (sel) => (sel.length === 1 ? sel[0] : null)
  const invoiceActions = (sel) => [
    one(sel)?.fileId && { label: 'View PDF', href: ops.fileUrl(sel[0].fileId) },
    one(sel)?.status === 'Unpaid' && { label: 'Mark paid', onClick: () => setForm({ ...sel[0], status: 'Paid', paidOn: today(), paidAmount: sel[0].amount }) },
    one(sel) && { label: 'Edit', tone: 'primary', onClick: () => setForm(sel[0]) },
    deleteAction(sel, {
      one: `invoice ${sel[0].number}`, many: 'invoices', message: 'This cannot be undone.', remove: (i) => ops.invoices.remove(i.id),
      after: (r) => { onToast?.(bulkResult('deleted', r), r.failed ? 'error' : undefined); onChanged() },
    }),
  ]

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button size="sm" onClick={() => { setFile(null); setForm({ vendorId: fixedVendorId || '', status: 'Unpaid', invoiceDate: today() }) }}>{addLabel || 'Add invoice'}</Button>
      </div>
      <DataTable columns={columns} actions={invoiceActions} tableKey="vendor-invoices" columnInfo={INVOICE_COLUMN_INFO} defaultColumns={INVOICE_DEFAULT_COLUMNS} columnTabs={INVOICE_COLUMN_TABS} rows={invoices} loading={loading} empty={empty} />
      <FormModal
        open={Boolean(form)}
        size="md"
        title={form?.id ? `Invoice ${form.number}` : 'Add an invoice'}
        initial={form || {}}
        sections={[
          { fields: [
            { name: 'vendorId', label: 'Vendor *', required: true, type: 'select', options: vendors.map((v) => ({ value: v.id, label: v.name })), show: () => !fixedVendorId && !form?.id, span: 2 },
            { name: 'number', label: 'Invoice # *', required: true },
            { name: 'amount', label: 'Amount (USD)', type: 'number', step: '0.01', min: 0.01, minMessage: 'Amount must be more than 0.' },
            { name: 'invoiceDate', label: 'Invoice date', type: 'date' },
            { name: 'dueDate', label: 'Due date', type: 'date', validate: (v, values) => (v && values?.invoiceDate && v < values.invoiceDate ? 'Due date cannot be before the invoice date.' : '') },
            { name: 'description', label: 'Description', span: 2 },
            { name: 'status', label: 'Status', type: 'select', noEmpty: true, options: ['Unpaid', 'Paid', 'Disputed', 'Void'] },
          ] },
          { title: 'Payment', fields: [
            { name: 'paidOn', label: 'Paid on *', type: 'date', required: true, show: (v) => v.status === 'Paid', validate: (v, values) => (!v ? 'Enter the paid date.' : v && values?.invoiceDate && v < values.invoiceDate ? 'Paid date cannot be before the invoice date.' : '') },
            { name: 'paidAmount', label: 'Amount paid', type: 'number', step: '0.01', min: 0, minMessage: 'Amount paid cannot be negative.', show: (v) => v.status === 'Paid', validate: (v, values) => (v !== '' && values?.amount != null && Number(v) > Number(values.amount) ? 'Amount paid cannot be more than the invoice amount.' : '') },
            { name: 'method', label: 'Method *', type: 'select', required: true, options: ['ACH', 'Autopay', 'Check', 'Credit card', 'Wire'], show: (v) => v.status === 'Paid', validate: (v) => (v ? '' : 'Enter the payment method.') },
            { name: 'reference', label: 'Payment reference', show: (v) => v.status === 'Paid' },
          ] },
        ]}
        extraFooter={
          <label className="mr-auto flex items-center gap-2 text-[12.5px] font-semibold text-navy">
            Invoice PDF
            <input type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="max-w-[200px] text-[12px]" />
          </label>
        }
        onClose={() => setForm(null)}
        onSubmit={async (v) => {
          const vendorId = fixedVendorId || v.vendorId || form.vendorId
          let fileId = form.fileId || null
          if (file) {
            const bad = invoiceFileError(file)
            if (bad) throw new Error(bad)
            const folders = await ops.folders('VENDOR', vendorId)
            const inv = folders.find((f) => f.locked && f.name === 'Invoices')
            const up = await ops.uploadFile('VENDOR', file, { vendorId, folderId: inv?.id || '' })
            fileId = up.id
          }
          const body = {
            ...v, vendorId, fileId,
            amount: v.amount === '' || v.amount == null ? null : Number(v.amount),
            paidAmount: v.paidAmount === '' || v.paidAmount == null ? null : Number(v.paidAmount),
            invoiceDate: v.invoiceDate || null, dueDate: v.dueDate || null, paidOn: v.paidOn || null,
          }
          if (form.id) await ops.invoices.update(form.id, body)
          else await ops.invoices.create(body)
          setForm(null)
          onToast?.('Invoice saved')
          onChanged()
        }}
      />
    </>
  )
}

export function invoiceTotals(invoices) {
  const unpaid = invoices.filter((i) => i.status === 'Unpaid')
  const overdue = unpaid.filter((i) => i.dueDate && daysUntil(i.dueDate) < 0)
  const year = new Date().getFullYear()
  return {
    unpaidN: unpaid.length,
    unpaid: unpaid.reduce((s, i) => s + Number(i.amount || 0), 0),
    overdueN: overdue.length,
    overdue: overdue.reduce((s, i) => s + Number(i.amount || 0), 0),
    paidYear: invoices.filter((i) => i.status === 'Paid' && String(i.paidOn || '').startsWith(String(year))).reduce((s, i) => s + Number(i.paidAmount || i.amount || 0), 0),
    disputedN: invoices.filter((i) => i.status === 'Disputed').length,
  }
}

