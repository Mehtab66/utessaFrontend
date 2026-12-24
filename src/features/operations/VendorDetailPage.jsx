import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Card, DetailGrid, Kpi, Loading, PageHeader, Pill, Tabs, fmtDate, fmtMoney, useToast } from '../crm/ui'
import { ops } from './opsApi'
import Icon from '../../shared/ui/Icon'
import LibraryBrowser, { pathOf } from './LibraryBrowser'
import { InvoiceTable, invoiceMatches, invoiceMoney, invoiceState, invoiceTotals } from './vendorInvoices'
import { DueCell, FindBox, ProfileHeader, fileMatches, useFileViewer } from './opsShared'
import { folderIconStyle } from './profileLayout'

const BAA_TONE = { SIGNED: 'green', PENDING: 'amber', MISSING: 'red', NOT_REQUIRED: 'gray' }

/** One vendor: details, invoices and its file cabinet. */
export default function VendorDetailPage() {
  const { id } = useParams()
  const [vendor, setVendor] = useState(null)
  const [vendors, setVendors] = useState([])
  const [invoices, setInvoices] = useState([])
  const [tab, setTab] = useState('overview')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [toast, showToast] = useToast()
  const [library, setLibrary] = useState({ folders: [], files: [] })
  const [find, setFind] = useState('')
  const [focus, setFocus] = useState(null)
  const viewer = useFileViewer()

  async function load() {
    try {
      const [all, inv, folders, files] = await Promise.all([
        ops.vendors(), ops.invoices.list({ vendorId: id }),
        ops.folders('VENDOR', id).catch(() => []), ops.files('VENDOR', { vendorId: id }).catch(() => []),
      ])
      const v = all.find((x) => x.id === id)
      if (!v) throw new Error('Vendor not found.')
      setVendors(all)
      setVendor(v)
      setInvoices(inv)
      setLibrary({ folders, files })
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <Loading />
  if (!vendor) return <div><PageHeader title="Vendor" /><Alert>{error}</Alert><Link to="/app/vendors" className="text-sm font-semibold text-brand-700">Back to vendors</Link></div>
  const t = invoiceTotals(invoices)

  const details = [
    ['Contact', [vendor.contactName, vendor.contactRole].filter(Boolean).join(' · ')],
    ['Phone', vendor.phone],
    ['Email', vendor.email],
    ['Website', vendor.website],
    ['Account #', vendor.accountNumber],
    ['Specialty', vendor.specialty],
    ['Folder', vendor.folder || vendor.category],
    ['Contract', vendor.contractStart || vendor.contractEnd ? `${fmtDate(vendor.contractStart)} – ${fmtDate(vendor.contractEnd)}` : null],
    ['Auto-renews', vendor.autoRenews ? `Yes${vendor.cancellationNoticeDays ? ` · ${vendor.cancellationNoticeDays} days notice` : ''}` : 'No'],
    ['Monthly cost', vendor.monthlyCost != null ? fmtMoney(vendor.monthlyCost) : null],
    ['Payment terms', vendor.paymentTerms],
    ['BAA signed', fmtDate(vendor.baaSignedOn)],
    ['Notes', vendor.notes],
  ]

  /* ── Search: vendor details, invoices, file folders and documents ─── */
  const needle = find.trim().toLowerCase()
  const hit = (s) => String(s ?? '').toLowerCase().includes(needle)
  const folderPath = (folderId) => pathOf(library.folders, folderId).map((x) => x.name).join(' › ')
  const openFolder = (folderId) => { setTab('files'); setFocus({ folderId, n: Date.now() }) }
  const results = []
  if (needle) {
    details.filter(([, value]) => value && hit(value)).forEach(([label, value]) => results.push({
      type: 'detail', id: `v:${label}`, label: String(value), sub: label, where: 'Overview › Vendor details', pick: () => setTab('overview'),
    }))
    invoices.filter((i) => invoiceMatches(i, needle)).forEach((i) => results.push({
      type: 'invoice', id: `i:${i.id}`, label: `Invoice ${i.number || ''}`.trim(),
      sub: [i.description, invoiceMoney(i.amount), invoiceState(i).label].filter(Boolean).join(' · '), where: `Invoices · ${fmtDate(i.invoiceDate)}`, pick: () => setTab('invoices'),
    }))
    library.folders.filter((f) => hit(f.name)).forEach((f) => results.push({
      type: 'folder', id: `f:${f.id}`, label: f.name, where: f.parentId ? `Files › ${folderPath(f.parentId)}` : 'Files',
      icon: <Icon name="folder" className="mt-0.5 h-4 w-4 shrink-0" style={folderIconStyle()} />,
      pick: () => openFolder(f.id),
    }))
    library.files.filter((f) => fileMatches(f, needle)).forEach((f) => results.push({
      type: 'file', id: `d:${f.id}`, label: f.docType || f.name, sub: f.docType && f.name !== f.docType ? f.name : '',
      where: f.folderId ? `Files › ${folderPath(f.folderId)}` : 'Files', pick: () => { openFolder(f.folderId); viewer.open(f) },
    }))
  }

  return (
    <div>
      <p className="mb-2 text-[13px]"><Link to="/app/vendors" className="font-semibold text-brand-700 hover:underline">Vendors</Link> <span className="text-mist-400">›</span> <span className="text-mist-600">{vendor.name}</span></p>
      {/* Same header as the provider and staff profiles (light teal fading to white) */}
      <ProfileHeader
        initials={String(vendor.name || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
        title={vendor.name}
        pills={<><Pill tone={vendor.handlesPhi ? 'amber' : 'gray'}>{vendor.handlesPhi ? 'Handles PHI' : 'No PHI'}</Pill><Pill tone={BAA_TONE[vendor.baaStatus] || 'gray'} dot>BAA {String(vendor.baaStatus || 'unknown').replace('_', ' ').toLowerCase()}</Pill></>}
        meta={[vendor.specialty, vendor.folder || vendor.category, vendor.contactName].filter(Boolean).join(' · ') || null}
        metaIcon="building"
      />
      <Alert>{error}</Alert>
      {vendor.handlesPhi && vendor.baaStatus !== 'SIGNED' && <Alert tone="warn">This vendor handles patient data but has no signed Business Associate Agreement. Upload the signed BAA to “BAA and compliance” and update the vendor record.</Alert>}
      <FindBox
        popover
        className="mb-3 max-w-md"
        value={find}
        onChange={setFind}
        results={results}
        groups={[['detail', 'Vendor details', 'info'], ['invoice', 'Invoices', 'creditCard'], ['folder', 'Folders'], ['file', 'Documents', 'paperclip']]}
        placeholder="Search details, invoices, files…"
      />
      <Alert tone="error">{viewer.error}</Alert>
      <Tabs tabs={[{ value: 'overview', label: 'Overview' }, { value: 'invoices', label: 'Invoices', count: invoices.length || null }, { value: 'files', label: 'Files' }]} value={tab} onChange={setTab} />
      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card title="Vendor details">
            <DetailGrid items={details} />
            <p className="m-0 mt-3 text-[12.5px] text-mist-600">Edit these details from the vendor list.</p>
          </Card>
          <div className="space-y-4">
            {vendor.contractEnd && (
              <Card title="Contract renewal">
                <DueCell date={vendor.contractEnd} />
                {vendor.autoRenews && <p className="m-0 mt-2 text-[12.5px] text-mist-600">Auto-renews — review before the {vendor.cancellationNoticeDays || 30}-day notice window.</p>}
              </Card>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Kpi label="Unpaid" value={fmtMoney(t.unpaid)} hint={`${t.unpaidN} invoices`} tone="amber" onClick={() => setTab('invoices')} />
              <Kpi label="Paid this year" value={fmtMoney(t.paidYear)} tone="green" onClick={() => setTab('invoices')} />
            </div>
          </div>
        </div>
      )}
      {tab === 'invoices' && <InvoiceTable invoices={invoices} vendors={vendors} showVendor={false} fixedVendorId={vendor.id} onChanged={load} onToast={showToast} />}
      {tab === 'files' && <LibraryBrowser space="VENDOR" vendorId={vendor.id} focus={focus} onChange={setLibrary} />}
      {toast}
      {viewer.node}
    </div>
  )
}
