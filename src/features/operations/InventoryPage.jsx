import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Button, ConfirmModal, DataTable, FilterSelect, FormModal, Modal, PageHeader, Pill, SearchInput, Tabs, Toolbar,
  bulkResult, deleteAction, fmtDate, fmtMoney, useToast,
} from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { ops } from './opsApi'
import { DueCell, HistoryList, daysUntil, personName, personOptions, searchHit } from './opsShared'
import { notPastDateError } from '../../shared/validation/contact'

/** Small icon and one-line description for each column in the + list. */
const SUPPLY_COLUMN_INFO = {
  name: ['text', 'Name, SKU and maker'],
  category: ['status', 'Kind of supply'],
  location: ['text', 'Where it is stored'],
  qty: ['number', 'Count now, flagged when low'],
  levels: ['number', 'Reorder level and target level'],
  price: ['number', 'Price per unit'],
  vendorName: ['person', 'Usual vendor'],
  expiresOn: ['date', 'Turns yellow 60 days before, red in the last 30 days'],
}

/** Small icon and one-line description for each column in the + list. */
const EQUIPMENT_COLUMN_INFO = {
  name: ['text', 'Name, asset tag, type and maker'],
  location: ['text', 'Location and room'],
  assigned: ['person', 'Person using it'],
  status: ['status', 'In use, in storage, repair or retired'],
  serial: ['number', 'Serial number'],
  warrantyEnds: ['date', 'Warranty end date'],
  nextPmDue: ['date', 'Next preventive maintenance'],
  login: ['text', 'Hostname, IP and username'],
}

/** Small icon and one-line description for each column in the + list. */
const REQUEST_COLUMN_INFO = {
  name: ['text', 'Item, quantity and SKU'],
  requestedByName: ['person', 'Who asked for it'],
  createdAt: ['date', 'Date it was asked for'],
  neededBy: ['date', 'Date it is needed'],
  priority: ['status', 'Urgent or normal'],
  status: ['status', 'Requested, approved, ordered, received…'],
  estimate: ['number', 'Estimated cost'],
  order: ['text', 'Vendor, PO number and ETA'],
}

const REQ_TONE = { Requested: 'amber', Approved: 'teal', Ordered: 'ink', Received: 'green', Denied: 'red', Cancelled: 'gray' }
const CATEGORIES = ['Medical supplies', 'Specialty supplies', 'Cleaning & infection control', 'Office supplies', 'Medications', 'Vaccines', 'Lab supplies', 'Other']
const ASSET_TYPES = ['Exam table', 'EKG machine', 'Ultrasound / echo machine', 'Monitor', 'AED', 'Autoclave', 'Refrigerator (vaccine / med)', 'Computer', 'Laptop', 'Printer', 'Scanner', 'Phone', 'Tablet', 'Network equipment', 'Furniture', 'Other']
const IT_TYPES = new Set(['Computer', 'Laptop', 'Printer', 'Scanner', 'Phone', 'Tablet', 'Network equipment'])
const num = (v) => (v === '' || v == null ? null : Number(v))

function stockState(i) {
  if (i.qty <= 0) return { tone: 'red', label: 'Out of stock' }
  if (i.reorderLevel != null && i.qty <= i.reorderLevel) return { tone: 'amber', label: 'Reorder' }
  return null
}

/** Supplies, equipment and device logins. Anyone can request supplies; admins approve, order and receive. */
const SUPPLY_DEFAULT_COLUMNS = ['name', 'category', 'location', 'qty', 'levels', 'price', 'vendorName', 'expiresOn', 'actions']
const EQUIPMENT_DEFAULT_COLUMNS = ['name', 'location', 'assigned', 'status', 'serial', 'warrantyEnds', 'nextPmDue', 'login', 'actions']
const EQUIPMENT_COLUMN_TABS = [
  { key: 'details', label: 'Equipment details', caption: 'Where it is, who has it, warranty and service' },
  { key: 'more', label: 'IT details', caption: 'For computers, phones and network devices' },
]
const REQUEST_DEFAULT_COLUMNS = ['name', 'requestedByName', 'createdAt', 'neededBy', 'priority', 'status', 'estimate', 'order', 'actions']
const REQUEST_COLUMN_TABS = [
  { key: 'details', label: 'Request details', caption: 'Who asked, when it is needed and status' },
  { key: 'more', label: 'Ordering', caption: 'Reason, vendor, PO and delivery' },
]

export default function InventoryPage() {
  const [tab, setTab] = useState('supplies')
  const [admin, setAdmin] = useState(false)
  const [items, setItems] = useState([])
  const [assets, setAssets] = useState([])
  const [requests, setRequests] = useState([])
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [fCat, setFCat] = useState('ALL')
  const [fLoc, setFLoc] = useState('ALL')
  const [fStock, setFStock] = useState('ALL')
  const [fReq, setFReq] = useState('open')
  const [itemForm, setItemForm] = useState(null)
  const [assetForm, setAssetForm] = useState(null)
  const [requestForm, setRequestForm] = useState(null)
  const [orderForm, setOrderForm] = useState(null)
  const [serviceForm, setServiceForm] = useState(null)
  const [secret, setSecret] = useState(null)
  const [logOf, setLogOf] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [requestDetail, setRequestDetail] = useState(null)
  const [toast, showToast] = useToast()

  async function load() {
    setLoading(true)
    try {
      const [acc, it, as, rq] = await Promise.all([ops.inventoryAccess(), ops.items.list(), ops.assets.list(), ops.requests()])
      setAdmin(acc.admin)
      setItems(it)
      setAssets(as)
      setRequests(rq)
      if (acc.admin) {
        const [p, s] = await Promise.all([ops.providers().catch(() => []), ops.staff().catch(() => [])])
        setPeople([...p, ...s].filter((m) => m.status !== 'INACTIVE'))
      }
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const peopleById = useMemo(() => Object.fromEntries(people.map((m) => [m.id, m])), [people])
  const locations = [...new Set([...items, ...assets].map((x) => x.location).filter(Boolean))].sort()
  const low = items.filter((i) => stockState(i))
  const expiringLots = items.filter((i) => i.expiresOn && daysUntil(i.expiresOn) <= 60)
  const openReq = requests.filter((r) => ['Requested', 'Approved', 'Ordered'].includes(r.status))

  /* Search covers every detail on each tab, dates as shown or as written. Device logins (username, password) are never searched. */
  const itemHit = (i) => searchHit(q, [
    i.name, i.sku, i.vendorName, i.category, i.location, i.room, i.unit, i.lot, i.notes, stockState(i)?.label,
    i.expiresOn && daysUntil(i.expiresOn) < 0 ? 'expired' : null,
  ], [i.expiresOn])
  const assetHit = (a) => searchHit(q, [
    a.name, a.tag, a.serial, a.assetType, a.manufacturer, a.vendorName, a.location, a.room, a.status, a.notes,
    admin ? personName(peopleById[a.assignedStaffId]) : null, admin ? a.itHost : null, admin ? a.itOs : null,
    ...(a.service || []).flatMap((s) => [s.kind, s.note, s.by]),
  ], [a.purchasedOn, a.warrantyEnds, a.lastPmOn, ...(a.service || []).map((s) => s.date)])
  const reqHit = (r) => searchHit(q, [r.name, r.requestedByName, r.status, r.priority, r.reason, r.poNumber, r.vendorName, r.notes, r.note], [r.neededBy, r.eta, r.createdAt])

  const shownItems = items.filter((i) => itemHit(i)
    && (fCat === 'ALL' || i.category === fCat) && (fLoc === 'ALL' || i.location === fLoc)
    && (fStock === 'ALL' || (fStock === 'low' && stockState(i)) || (fStock === 'exp' && i.expiresOn && daysUntil(i.expiresOn) <= 60)))
  const shownAssets = assets.filter((a) => assetHit(a)
    && (fLoc === 'ALL' || a.location === fLoc))
  const shownReq = requests.filter((r) => reqHit(r)
    && (fReq === 'ALL' || (fReq === 'open' ? ['Requested', 'Approved', 'Ordered'].includes(r.status) : r.status === fReq)))

  async function act(fn, msg) {
    try {
      await fn()
      if (msg) showToast(msg)
      load()
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  const itemColumns = [
    { key: 'name', label: 'Item', locked: true, render: (i) => <span className="flex flex-col"><b className="font-semibold">{i.name}</b><span className="text-[12px] text-mist-500">{[i.sku, i.manufacturer].filter(Boolean).join(' · ')}</span></span> },
    { key: 'category', label: 'Category' },
    { key: 'location', label: 'Location' },
    {
      key: 'qty', label: 'On hand', sortValue: (i) => i.qty,
      render: (i) => { const st = stockState(i); return <span className="flex flex-col items-start gap-1"><b className="font-mono font-semibold">{i.qty} {i.unit || ''}</b>{st && <Pill tone={st.tone}>{st.label}</Pill>}</span> },
    },
    { key: 'levels', label: 'Reorder / par', sortable: false, render: (i) => (i.reorderLevel != null || i.parLevel != null ? `${i.reorderLevel ?? '—'} / ${i.parLevel ?? '—'}` : '—') },
    { key: 'price', label: 'Unit price', render: (i) => (i.price != null ? `$${Number(i.price).toFixed(2)}` : '—') },
    { key: 'vendorName', label: 'Vendor' },
    { key: 'expiresOn', label: 'Lot expires', render: (i) => (i.expiresOn ? <DueCell date={i.expiresOn} window={60} /> : '—') },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'sku', label: 'SKU', desc: 'SKU or catalog number', type: 'number' },
    { key: 'manufacturer', label: 'Manufacturer', desc: 'Who makes it' },
    { key: 'unit', label: 'Unit', desc: 'Box, case, each…' },
    { key: 'lot', label: 'Lot #', desc: 'Lot number', type: 'number' },
    { key: 'stockValue', label: 'Stock value', desc: 'On hand × unit price', type: 'number', align: 'right', sortValue: (i) => (i.qty || 0) * Number(i.price || 0), render: (i) => (i.price != null ? `$${((i.qty || 0) * Number(i.price)).toFixed(2)}` : null) },
    { key: 'toOrder', label: 'To reach par', desc: 'How many to order to reach par', type: 'number', sortValue: (i) => Math.max(0, (i.parLevel || 0) - (i.qty || 0)), render: (i) => (i.parLevel != null ? `${Math.max(0, i.parLevel - (i.qty || 0))}` : null) },
    { key: 'notes', label: 'Notes', desc: 'Notes on the item' },
  ]

  const assetColumns = [
    { key: 'name', label: 'Equipment', locked: true, render: (a) => <span className="flex flex-col"><b className="font-semibold">{a.name}</b><span className="text-[12px] text-mist-500">{[a.tag, a.assetType, a.manufacturer].filter(Boolean).join(' · ')}</span></span> },
    { key: 'location', label: 'Location', render: (a) => [a.location, a.room].filter(Boolean).join(' · ') },
    ...(admin ? [{ key: 'assigned', label: 'Assigned to', render: (a) => personName(peopleById[a.assignedStaffId]) || '—' }] : []),
    { key: 'status', label: 'Status', render: (a) => <Pill tone={a.status === 'In use' ? 'green' : a.status === 'Repair' ? 'amber' : 'gray'}>{a.status}</Pill> },
    { key: 'serial', label: 'Serial #' },
    { key: 'warrantyEnds', label: 'Warranty', render: (a) => (a.warrantyEnds ? <DueCell date={a.warrantyEnds} /> : '—') },
    { key: 'nextPmDue', label: 'Next maintenance', render: (a) => (a.nextPmDue ? <DueCell date={a.nextPmDue} window={30} /> : '—') },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'assetType', label: 'Type', desc: 'Kind of equipment', type: 'status' },
    { key: 'tag', label: 'Asset tag', desc: 'Practice asset tag', type: 'number' },
    { key: 'manufacturer', label: 'Manufacturer', desc: 'Who makes it' },
    { key: 'room', label: 'Room', desc: 'Room it is in' },
    { key: 'vendorName', label: 'Service vendor', desc: 'Who services it' },
    { key: 'purchasedOn', label: 'Purchased', desc: 'Purchase date', type: 'date', nowrap: true, render: (a) => (a.purchasedOn ? fmtDate(a.purchasedOn) : null) },
    { key: 'price', label: 'Price', desc: 'Purchase price', type: 'number', align: 'right', render: (a) => (a.price != null ? fmtMoney(a.price) : null) },
    { key: 'lastPmOn', label: 'Last maintenance', desc: 'Date of the last maintenance', type: 'date', nowrap: true, render: (a) => (a.lastPmOn ? fmtDate(a.lastPmOn) : null) },
    { key: 'serviceCount', label: 'Service visits', desc: 'Entries in the service history', type: 'number', sortValue: (a) => (a.service || []).length, render: (a) => `${(a.service || []).length}` },
    ...(admin ? [{ key: 'itOs', label: 'Operating system', desc: 'For computers and devices', tab: 'more' }, { key: 'itRotatedOn', label: 'Password changed', desc: 'When the device password was last changed', type: 'date', tab: 'more', nowrap: true, render: (a) => (a.itRotatedOn ? fmtDate(a.itRotatedOn) : null) }] : []),
    ...(admin ? [{ key: 'login', label: 'Device login', sortable: false, render: (a) => (a.itUsername || a.hasPassword ? <span className="flex flex-col text-[12.5px]"><span>{a.itHost}{a.itIp ? ` · ${a.itIp}` : ''}</span><span className="text-mist-600">{a.itUsername}{a.hasPassword ? ' · ••••••' : ''}</span></span> : '—') }] : []),
  ]

  // Tick rows on the left; the bar above the table shows what you can do with them
  const done = (verb) => (r) => { showToast(bulkResult(verb, r), r.failed ? 'error' : undefined); load() }
  const itemActions = (sel) => {
    const i = sel.length === 1 ? sel[0] : null
    return [
      i && { label: 'Request', tone: 'primary', onClick: () => setRequestForm({ itemId: i.id, qty: Math.max(1, (i.parLevel || 0) - i.qty) || 1, __item: i }) },
      i && { label: 'Use 1', disabled: i.qty <= 0, onClick: () => act(() => ops.adjustItem(i.id, -1), `Used 1 ${i.unit || ''}`) },
      admin && i && { label: 'Edit', onClick: () => setItemForm(i) },
      admin && deleteAction(sel, { one: sel[0].name, many: 'supplies', message: 'This cannot be undone.', remove: (x) => ops.items.remove(x.id), after: done('deleted') }),
    ]
  }
  const assetActions = (sel) => {
    const a = sel.length === 1 ? sel[0] : null
    return [
      a && (a.service || []).length > 0 && { label: 'Service history', onClick: () => setLogOf({ title: `${a.name} · service history`, items: a.service.map((s) => ({ date: s.date, status: s.kind, note: [s.notes, s.cost != null ? fmtMoney(s.cost) : null].filter(Boolean).join(' · '), by: s.by })) }) },
      admin && a?.hasPassword && { label: 'Show password', onClick: () => act(async () => { const s = await ops.revealPassword(a.id); setSecret({ asset: a, password: s.password }) }) },
      admin && a && { label: 'Log service', onClick: () => setServiceForm({ asset: a }) },
      admin && a && { label: 'Edit', tone: 'primary', onClick: () => setAssetForm(a) },
      admin && deleteAction(sel, { one: sel[0].name, many: 'pieces of equipment', message: 'Their service history is deleted too.', remove: (x) => ops.assets.remove(x.id), after: done('deleted') }),
    ]
  }
  const requestActions = (sel) => {
    const r = sel.length === 1 ? sel[0] : null
    const st = r?.status
    return r ? [
      { label: 'Activity log', onClick: () => setLogOf({ title: `${r.name} · activity`, items: (r.log || []).map((l) => ({ at: l.at, text: l.text })), reason: r.reason }) },
      admin && st === 'Requested' && { label: 'Approve', tone: 'primary', onClick: () => act(() => ops.requestStatus(r.id, { status: 'Approved' }), 'Approved') },
      admin && ['Requested', 'Approved'].includes(st) && { label: 'Order', onClick: () => setOrderForm({ request: r, mode: 'Ordered', vendorName: r.vendorName || '', qty: r.qty }) },
      admin && ['Approved', 'Ordered'].includes(st) && { label: 'Receive', onClick: () => setOrderForm({ request: r, mode: 'Received', receivedQty: r.qty, unitCost: r.unitCost ?? '' }) },
      admin && st === 'Requested' && { label: 'Deny', tone: 'danger', onClick: () => setOrderForm({ request: r, mode: 'Denied' }) },
      (r.mine || admin) && ['Requested', 'Approved'].includes(st) && { label: 'Cancel request', tone: 'danger', onClick: () => act(() => ops.requestStatus(r.id, { status: 'Cancelled' }), 'Cancelled') },
    ] : []
  }
  const requestColumns = [
    { key: 'name', label: 'Item', locked: true, render: (r) => <span className="flex flex-col"><b className="font-semibold">{r.name}</b><span className="text-[12px] text-mist-500">{r.qty} {r.unit || ''}{r.sku ? ` · ${r.sku}` : ''}</span></span> },
    { key: 'requestedByName', label: 'Requested by', render: (r) => `${r.requestedByName || '—'}${r.mine ? ' (you)' : ''}` },
    { key: 'createdAt', label: 'Requested', render: (r) => fmtDate(r.createdAt) },
    { key: 'neededBy', label: 'Needed by', render: (r) => {
      if (!r.neededBy) return '—'
      const overdue = ['Requested', 'Approved', 'Ordered'].includes(r.status) && daysUntil(r.neededBy) < 0
      return <span className={overdue ? 'font-semibold text-danger-600' : ''}>{fmtDate(r.neededBy)}{overdue ? ' · Overdue' : ''}</span>
    } },
    { key: 'priority', label: 'Priority', render: (r) => <Pill tone={r.priority === 'Urgent' ? 'red' : 'gray'}>{r.priority}</Pill> },
    { key: 'status', label: 'Status', render: (r) => <Pill tone={REQ_TONE[r.status]} dot>{r.status}</Pill> },
    { key: 'estimate', label: 'Estimate', render: (r) => (r.estimate != null ? `$${Number(r.estimate).toFixed(2)}` : '—') },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'reason', label: 'Reason', desc: 'Why it is needed', tab: 'more' },
    { key: 'vendorName', label: 'Vendor', desc: 'Vendor it is ordered from', tab: 'more' },
    { key: 'poNumber', label: 'PO #', desc: 'Purchase order number', type: 'number', tab: 'more' },
    { key: 'eta', label: 'ETA', desc: 'Expected delivery', type: 'date', tab: 'more', nowrap: true, render: (r) => (r.eta ? fmtDate(r.eta) : null) },
    { key: 'unitCost', label: 'Unit cost', desc: 'Cost per unit when received', type: 'number', tab: 'more', render: (r) => (r.unitCost != null ? `$${Number(r.unitCost).toFixed(2)}` : null) },
    { key: 'order', label: 'Order', sortable: false, render: (r) => (r.poNumber || r.vendorName ? <span className="text-[12.5px]">{[r.vendorName, r.poNumber].filter(Boolean).join(' · ')}{r.eta ? <span className="block text-mist-500">ETA {fmtDate(r.eta)}</span> : null}</span> : '—') },
  ]

  const tabs = [
    { value: 'supplies', label: 'Supplies', count: items.length || null },
    { value: 'equipment', label: 'Equipment & devices', count: assets.length || null },
    { value: 'requests', label: admin ? 'Requests' : 'My requests', count: openReq.length || null },
  ]

  return (
    <div>
      <PageHeader
        title="Inventory"
        subtitle={admin
          ? 'Supplies, equipment and device logins. Staff ask for what they need; you approve, order and receive it into stock.'
          : 'See what is in stock and ask for supplies. An admin approves and orders them, and you can follow your requests here.'}
        actions={
          <>
            <Button variant={admin ? 'secondary' : 'primary'} onClick={() => setRequestForm({ qty: 1, priority: 'Routine' })}>Request supplies</Button>
            {admin && tab === 'equipment' && <Button onClick={() => setAssetForm({})}><Icon name="plus" className="h-4 w-4" /> Add equipment</Button>}
            {admin && tab !== 'equipment' && <Button onClick={() => setItemForm({})}><Icon name="plus" className="h-4 w-4" /> Add supply</Button>}
          </>
        }
      />
      <Alert>{error}</Alert>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={tab === 'supplies' ? 'Search item, SKU, vendor, lot, location…' : tab === 'equipment' ? 'Search equipment, tag, serial, service…' : 'Search item, requester, status, PO…'} />
        {tab !== 'requests' && locations.length > 0 && <FilterSelect label="Location" value={fLoc} onChange={setFLoc} allLabel="All locations" allCount={(tab === 'supplies' ? items : assets).length} options={locations.map((l) => ({ value: l, label: l, count: (tab === 'supplies' ? items : assets).filter((x) => x.location === l).length }))} />}
        {tab === 'supplies' && <FilterSelect label="Category" value={fCat} onChange={setFCat} allLabel="Any category" allCount={items.length} options={CATEGORIES.map((c) => ({ value: c, label: c, count: items.filter((i) => i.category === c).length }))} />}
        {tab === 'supplies' && <FilterSelect label="Stock" value={fStock} onChange={setFStock} allLabel="All items" allCount={items.length} options={[{ value: 'low', label: 'Low or out', count: low.length }, { value: 'exp', label: 'Lot expiring ≤ 60d', count: expiringLots.length }]} />}
        {tab === 'requests' && <FilterSelect label="Status" value={fReq} onChange={setFReq} allLabel="All" allCount={requests.length} options={[{ value: 'open', label: 'Open', count: openReq.length }, ...Object.keys(REQ_TONE).map((s) => ({ value: s, label: s, count: requests.filter((r) => r.status === s).length }))]} />}
      </Toolbar>
      {tab === 'supplies' && <DataTable columns={itemColumns} actions={itemActions} tableKey="inventory-supplies" columnInfo={SUPPLY_COLUMN_INFO} defaultColumns={SUPPLY_DEFAULT_COLUMNS} columnTabs={[{ key: 'details', label: 'Supply details', caption: 'Stock, levels, price and vendor' }]} rows={shownItems} loading={loading} empty={items.length ? 'No supplies match this search or these filters.' : admin ?'No supplies yet. Add the items you stock, with reorder and par levels.' : 'No supplies have been added yet.'} />}
      {tab === 'equipment' && <DataTable columns={assetColumns} actions={assetActions} tableKey="inventory-equipment" columnInfo={EQUIPMENT_COLUMN_INFO} defaultColumns={EQUIPMENT_DEFAULT_COLUMNS} columnTabs={EQUIPMENT_COLUMN_TABS} rows={shownAssets} loading={loading} empty={assets.length ? 'No equipment matches this search or these filters.' : admin ?'No equipment yet. Add exam tables, EKG machines, computers and other devices.' : 'No equipment has been added yet.'} />}
      {tab === 'requests' && <DataTable columns={requestColumns} actions={requestActions} onRowClick={setRequestDetail} tableKey="inventory-requests" columnInfo={REQUEST_COLUMN_INFO} defaultColumns={REQUEST_DEFAULT_COLUMNS} columnTabs={REQUEST_COLUMN_TABS} rows={shownReq} loading={loading} empty={requests.length ? 'No requests match this search or this filter.' : 'No requests here.'} />}

      <FormModal
        open={Boolean(itemForm)}
        title={itemForm?.id ? 'Edit supply' : 'Add a supply'}
        initial={itemForm?.id ? itemForm : { category: 'Medical supplies', unit: 'box', qty: 0 }}
        sections={[
          { title: 'Item', fields: [
            { name: 'name', label: 'Item name *', required: true, span: 2 },
            { name: 'sku', label: 'SKU / catalog #' },
            { name: 'manufacturer', label: 'Manufacturer' },
            { name: 'category', label: 'Category', type: 'select', options: CATEGORIES },
            { name: 'vendorName', label: 'Usual vendor' },
            { name: 'unit', label: 'Unit', placeholder: 'box, case, each' },
            { name: 'price', label: 'Unit price (USD)', type: 'number', step: '0.01', min: 0, minMessage: 'Unit price cannot be negative.' },
          ] },
          { title: 'Stock', fields: [
            { name: 'qty', label: 'On hand', type: 'number', min: 0, minMessage: 'On hand cannot be negative.' },
            { name: 'location', label: 'Location' },
            { name: 'reorderLevel', label: 'Reorder at', type: 'number', hint: 'Flagged when stock falls to this level' },
            { name: 'parLevel', label: 'Par level', type: 'number', hint: 'How many you want on hand' },
            { name: 'lot', label: 'Lot #' },
            { name: 'expiresOn', label: 'Lot expires', type: 'date' },
            { name: 'notes', label: 'Notes', type: 'textarea' },
          ] },
        ]}
        onClose={() => setItemForm(null)}
        onSubmit={async (v) => {
          if (v.reorderLevel !== '' && v.parLevel !== '' && Number(v.reorderLevel) > Number(v.parLevel)) {
            throw new Error('Reorder at cannot be higher than par level.')
          }
          if (v.expiresOn && v.expiresOn < new Date().toISOString().slice(0, 10) && !window.confirm('This lot is already expired. Save it anyway?')) {
            throw new Error('Lot expires cannot be in the past unless you confirm.')
          }
          const body = { ...v, price: num(v.price), qty: num(v.qty) ?? 0, reorderLevel: num(v.reorderLevel), parLevel: num(v.parLevel), expiresOn: v.expiresOn || null }
          if (itemForm.id) await ops.items.update(itemForm.id, body)
          else await ops.items.create(body)
          setItemForm(null)
          showToast('Supply saved')
          load()
        }}
      />
      <FormModal
        open={Boolean(assetForm)}
        title={assetForm?.id ? 'Edit equipment' : 'Add equipment'}
        size="xl"
        initial={assetForm?.id ? { ...assetForm, itPassword: '' } : { assetType: 'Computer', status: 'In use' }}
        sections={[
          { title: 'Equipment', fields: [
            { name: 'assetType', label: 'Type *', required: true, type: 'select', noEmpty: true, options: ASSET_TYPES },
            { name: 'name', label: 'Name / model *', required: true },
            { name: 'tag', label: 'Asset tag', placeholder: 'Assigned automatically if empty' },
            { name: 'manufacturer', label: 'Manufacturer' },
            { name: 'serial', label: 'Serial #' },
            { name: 'status', label: 'Status', type: 'select', noEmpty: true, options: ['In use', 'In storage', 'Repair', 'Retired'] },
            { name: 'location', label: 'Location' },
            { name: 'room', label: 'Room' },
            { name: 'assignedStaffId', label: 'Assigned to', type: 'select', emptyLabel: 'Nobody', options: personOptions(people) },
            { name: 'vendorName', label: 'Service vendor' },
          ] },
          { title: 'Purchase & maintenance', fields: [
            { name: 'purchasedOn', label: 'Purchased', type: 'date' },
            { name: 'price', label: 'Price (USD)', type: 'number', step: '0.01', min: 0, minMessage: 'Price cannot be negative.' },
            { name: 'warrantyEnds', label: 'Warranty ends', type: 'date', validate: (v, values) => (v && values?.purchasedOn && v <= values.purchasedOn ? 'Warranty end date must be after the purchase date.' : '') },
            { name: 'pmMonths', label: 'Preventive maintenance every (months)', type: 'number', min: 0, max: 120, minMessage: 'Preventive maintenance months cannot be negative.', maxMessage: 'Preventive maintenance months cannot be more than 120.' },
            { name: 'lastPmOn', label: 'Last maintenance', type: 'date' },
            { name: 'notes', label: 'Notes', type: 'textarea' },
          ] },
          { title: 'Device login', hint: 'Only inventory admins can see these. The password is stored encrypted and shown only on request.', fields: [
            { name: 'itHost', label: 'Hostname / extension', show: (v) => IT_TYPES.has(v.assetType) },
            { name: 'itIp', label: 'IP address', show: (v) => IT_TYPES.has(v.assetType), maxLength: 45 },
            { name: 'itUsername', label: 'Username', show: (v) => IT_TYPES.has(v.assetType) },
            { name: 'itPassword', label: 'Password', type: 'password', show: (v) => IT_TYPES.has(v.assetType), hint: assetForm?.hasPassword ? 'Leave empty to keep the saved password' : '' },
            { name: 'itOs', label: 'Operating system', show: (v) => IT_TYPES.has(v.assetType) },
            { name: 'itRotatedOn', label: 'Password last changed', type: 'date', show: (v) => IT_TYPES.has(v.assetType) },
          ] },
        ]}
        onClose={() => setAssetForm(null)}
        onSubmit={async (v) => {
          const body = { ...v, price: num(v.price), pmMonths: num(v.pmMonths), assignedStaffId: v.assignedStaffId || null }
          ;['purchasedOn', 'warrantyEnds', 'lastPmOn', 'itRotatedOn'].forEach((k) => { if (!body[k]) body[k] = null })
          body.itPassword = v.itPassword ? v.itPassword : null
          delete body.service
          if (assetForm.id) await ops.assets.update(assetForm.id, body)
          else await ops.assets.create(body)
          setAssetForm(null)
          showToast('Equipment saved')
          load()
        }}
      />
      <FormModal
        open={Boolean(requestForm)}
        size="md"
        title="Request supplies"
        subtitle={requestForm?.__item ? `${requestForm.__item.name} · ${requestForm.__item.qty} ${requestForm.__item.unit || ''} on hand` : 'Pick a stocked item or describe something new.'}
        initial={requestForm || {}}
        sections={[{
          fields: [
            { name: 'itemId', label: 'Item', type: 'select', emptyLabel: 'Something new (describe below)', options: items.map((i) => ({ value: i.id, label: `${i.name}${i.location ? ` · ${i.location}` : ''}` })), span: 2 },
            { name: 'name', label: 'What do you need? *', show: (v) => !v.itemId, span: 2 },
            { name: 'qty', label: 'Quantity *', required: true, type: 'number', min: 1, max: 10000, maxMessage: 'Quantity cannot be more than 10,000.' },
            { name: 'unit', label: 'Unit', show: (v) => !v.itemId },
            { name: 'neededBy', label: 'Needed by', type: 'date', validate: (v) => notPastDateError(v, { label: 'Needed by' }) },
            { name: 'priority', label: 'Priority', type: 'select', noEmpty: true, options: ['Routine', 'Urgent'] },
            { name: 'reason', label: 'Why / notes', type: 'textarea' },
          ],
        }]}
        submitLabel="Send request"
        onClose={() => setRequestForm(null)}
        onSubmit={async (v) => {
          if (!v.itemId && !String(v.name || '').trim()) throw new Error('Say what you need.')
          await ops.createRequest({ itemId: v.itemId || null, name: v.name, unit: v.unit, qty: Number(v.qty), neededBy: v.neededBy || null, priority: v.priority, reason: v.reason })
          setRequestForm(null)
          setTab('requests')
          setFReq('open')
          showToast('Request sent')
          load()
        }}
      />
      <FormModal
        open={Boolean(orderForm)}
        size="md"
        title={orderForm?.mode === 'Ordered' ? 'Mark as ordered' : orderForm?.mode === 'Received' ? 'Receive into stock' : 'Deny request'}
        subtitle={orderForm ? `${orderForm.request.name} · ${orderForm.request.qty} ${orderForm.request.unit || ''}` : ''}
        initial={orderForm || {}}
        sections={[{
          fields: orderForm?.mode === 'Ordered' ? [
            { name: 'vendorName', label: 'Vendor' },
            { name: 'poNumber', label: 'PO #' },
            { name: 'eta', label: 'Expected', type: 'date', validate: (v) => notPastDateError(v, { label: 'Expected date' }) },
            { name: 'unitCost', label: 'Unit cost (USD)', type: 'number', step: '0.01', min: 0, minMessage: 'Unit cost cannot be negative.' },
            { name: 'note', label: 'Note', type: 'textarea' },
          ] : orderForm?.mode === 'Received' ? [
            { name: 'receivedQty', label: 'Quantity received', type: 'number', min: 1, minMessage: 'Quantity received must be at least 1.', hint: orderForm?.request.itemId ? 'Added to the item’s stock' : 'New item: add it under Supplies to track stock' },
            { name: 'unitCost', label: 'Unit cost (USD)', type: 'number', step: '0.01', min: 0, minMessage: 'Unit cost cannot be negative.' },
            { name: 'note', label: 'Note', type: 'textarea' },
          ] : [
            { name: 'note', label: 'Reason (shown to the requester) *', type: 'textarea', required: true, validate: (v) => (String(v || '').trim() ? '' : 'Enter a reason for denying this request.') },
          ],
        }]}
        submitLabel={orderForm?.mode === 'Ordered' ? 'Mark ordered' : orderForm?.mode === 'Received' ? 'Receive' : 'Deny'}
        onClose={() => setOrderForm(null)}
        onSubmit={async (v) => {
          await ops.requestStatus(orderForm.request.id, { status: orderForm.mode, poNumber: v.poNumber, vendorName: v.vendorName, eta: v.eta || null, unitCost: num(v.unitCost), receivedQty: num(v.receivedQty), note: v.note })
          setOrderForm(null)
          showToast(orderForm.mode)
          load()
        }}
      />
      <FormModal
        open={Boolean(serviceForm)}
        size="md"
        title="Log service"
        subtitle={serviceForm?.asset.name}
        initial={{ date: new Date().toISOString().slice(0, 10), kind: 'Preventive maintenance' }}
        sections={[{
          fields: [
            { name: 'date', label: 'Date *', type: 'date', required: true },
            { name: 'kind', label: 'Type *', required: true, type: 'select', noEmpty: true, options: ['Preventive maintenance', 'Repair', 'Calibration', 'Safety inspection', 'Software update', 'Other'] },
            { name: 'by', label: 'Done by' },
            { name: 'cost', label: 'Cost (USD)', type: 'number', step: '0.01' },
            { name: 'notes', label: 'Notes', type: 'textarea' },
          ],
        }]}
        onClose={() => setServiceForm(null)}
        onSubmit={async (v) => {
          await ops.addService(serviceForm.asset.id, { ...v, cost: num(v.cost) })
          setServiceForm(null)
          showToast('Service logged')
          load()
        }}
      />
      <Modal open={Boolean(secret)} size="sm" title={`${secret?.asset.name || ''} login`} onClose={() => setSecret(null)} footer={<Button onClick={() => setSecret(null)}>Done</Button>}>
        {secret && (
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13.5px]">
            <dt className="text-mist-600">Host</dt><dd className="m-0">{secret.asset.itHost || '—'}</dd>
            <dt className="text-mist-600">Username</dt><dd className="m-0 font-mono">{secret.asset.itUsername || '—'}</dd>
            <dt className="text-mist-600">Password</dt><dd className="m-0 font-mono">{secret.password}</dd>
          </dl>
        )}
      </Modal>
      <Modal open={Boolean(logOf)} size="md" title={logOf?.title} onClose={() => setLogOf(null)} footer={<Button onClick={() => setLogOf(null)}>Close</Button>}>
        {logOf?.reason && <p className="m-0 mb-3 text-[13px] text-mist-700"><b className="font-semibold text-ink-950">Reason:</b> {logOf.reason}</p>}
        <HistoryList items={logOf?.items} />
      </Modal>
      <ConfirmModal
        open={Boolean(confirm)}
        title="Delete?"
        message={confirm?.item ? `Delete ${confirm.item.name}?` : `Delete ${confirm?.asset?.name} and its service history?`}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          await act(() => (confirm.item ? ops.items.remove(confirm.item.id) : ops.assets.remove(confirm.asset.id)), 'Deleted')
          setConfirm(null)
        }}
      />
      <Modal
        open={Boolean(requestDetail)}
        title={requestDetail?.name || 'Supply request'}
        subtitle={requestDetail ? `${requestDetail.qty} ${requestDetail.unit || ''} · ${requestDetail.status}` : ''}
        onClose={() => setRequestDetail(null)}
        footer={<Button variant="secondary" onClick={() => setRequestDetail(null)}>Close</Button>}
      >
        {requestDetail && (
          <div className="space-y-3 text-[13.5px] text-ink-900">
            <p className="m-0"><b>Requested by</b> {requestDetail.requestedByName || '—'}{requestDetail.mine ? ' (you)' : ''}</p>
            <p className="m-0"><b>Needed by</b> {requestDetail.neededBy ? fmtDate(requestDetail.neededBy) : '—'}{requestDetail.neededBy && ['Requested', 'Approved', 'Ordered'].includes(requestDetail.status) && daysUntil(requestDetail.neededBy) < 0 ? ' · Overdue' : ''}</p>
            {requestDetail.reason && <p className="m-0"><b>Reason</b> {requestDetail.reason}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {requestActions([requestDetail]).filter(Boolean).map((a) => (
                <Button key={a.label} size="sm" variant={a.tone === 'danger' ? 'danger' : a.tone === 'primary' ? 'primary' : 'secondary'} onClick={() => { setRequestDetail(null); a.onClick() }}>{a.label}</Button>
              ))}
            </div>
          </div>
        )}
      </Modal>
      {toast}
    </div>
  )
}
