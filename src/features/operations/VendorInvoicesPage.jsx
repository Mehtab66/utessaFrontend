import { useEffect, useState } from 'react'
import { Alert, FilterSelect, PageHeader, SearchInput, Toolbar, fmtMoney, useToast } from '../crm/ui'
import { ops } from './opsApi'
import { InvoiceTable, invoiceMatches, invoiceState, invoiceTotals } from './vendorInvoices'

/** Every vendor invoice in one list: what is unpaid, overdue or disputed. */
export default function VendorInvoicesPage() {
  const [vendors, setVendors] = useState([])
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [fStatus, setFStatus] = useState('ALL')
  const [fVendor, setFVendor] = useState('ALL')
  const [toast, showToast] = useToast()

  async function load() {
    setLoading(true)
    try {
      const [v, i] = await Promise.all([ops.vendors(), ops.invoices.list()])
      setVendors(v)
      setInvoices(i)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const t = invoiceTotals(invoices)
  const byId = Object.fromEntries(vendors.map((v) => [v.id, v]))
  const shown = invoices.filter((i) => invoiceMatches(i, q, byId[i.vendorId]?.name)
    && (fVendor === 'ALL' || i.vendorId === fVendor)
    && (fStatus === 'ALL' || (fStatus === 'Overdue' ? invoiceState(i).label === 'Overdue' : i.status === fStatus)))

  return (
    <div>
      <PageHeader title="Vendor invoices" subtitle="Invoices from every vendor: what is due, overdue, disputed and paid, with the PDF kept in the vendor’s Invoices folder." />
      <Alert>{error}</Alert>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search vendor, invoice #, amount, status, date…" />
        <FilterSelect label="Vendor" value={fVendor} onChange={setFVendor} allLabel="All vendors" allCount={invoices.length} options={vendors.map((v) => ({ value: v.id, label: v.name, count: invoices.filter((i) => i.vendorId === v.id).length }))} />
        {/* Unpaid and overdue also show the amount owed, which the old cards showed */}
        <FilterSelect
          label="Status"
          value={fStatus}
          onChange={setFStatus}
          allLabel="Any status"
          allCount={invoices.length}
          options={[
            { value: 'Unpaid', label: 'Unpaid', count: `${t.unpaidN} · ${fmtMoney(t.unpaid)}` },
            { value: 'Overdue', label: 'Overdue', count: `${t.overdueN} · ${fmtMoney(t.overdue)}` },
            ...['Paid', 'Disputed', 'Void'].map((s) => ({ value: s, label: s, count: invoices.filter((i) => i.status === s).length })),
          ]}
        />
      </Toolbar>
      <InvoiceTable invoices={shown} vendors={vendors} loading={loading} onChanged={load} onToast={showToast} empty={invoices.length ? 'No invoices match this search or these filters.' : 'No invoices yet.'} />
      {toast}
    </div>
  )
}
