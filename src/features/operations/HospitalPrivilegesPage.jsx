import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Button, ConfirmModal, DataTable, Field, FilterSelect, FormModal, Modal, PageHeader, Pill, SearchInput,
  Segmented, Toolbar, bulkResult, deleteAction, fmtDate, useToast,
} from '../crm/ui'
import { ops } from './opsApi'
import { DueCell, HistoryList, dueCol, dueState, personName, personOptions, searchHit, today } from './opsShared'
import { notFutureDateError } from '../../shared/validation/contact'

/** Small icon and one-line description for each column in the + list. */
const PRIV_COLUMN_INFO = {
  provider: ['person', 'Provider with the privileges'],
  facility: ['text', 'Hospital or surgery center'],
  category: ['status', 'Active, courtesy, consulting staff…'],
  status: ['status', 'Where the privileges are now'],
  appliedOn: ['date', 'Date the application was sent'],
  reappointDue: ['date', 'Next reappointment date'],
  fppeStatus: ['status', 'Focused review status'],
}

export const PRIV_TONE = {
  'Not started': 'gray',
  'Application submitted': 'blue',
  'Credentials committee review': 'blue',
  'MEC / board approval pending': 'blue',
  Granted: 'green',
  'Temporary privileges': 'amber',
  Denied: 'red',
  'Resigned / inactive': 'gray',
}
const ACTIVE = ['Granted', 'Temporary privileges']
// One-character status for the matrix boxes
const SHORT = {
  Granted: '✓', 'Temporary privileges': 'T', 'Application submitted': '…', 'Credentials committee review': '…',
  'MEC / board approval pending': '…', Denied: '✕', 'Not started': '—', 'Resigned / inactive': '–',
}

/** Editor for one privilege record, used here and on the provider profile. */
export function PrivilegeModal({ open, record, providers, facilities, statuses, onClose, onSaved, fixedStaffId }) {
  const isNew = !record?.id
  const [v, setV] = useState({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const savingLock = useRef(false)
  useEffect(() => {
    if (!open) return
    setError('')
    setV(record?.id ? { ...record, note: '' } : {
      staffId: fixedStaffId || record?.staffId || '', facilityId: record?.facilityId || '', status: 'Application submitted', appliedOn: today(),
      category: 'Active staff', fppeStatus: 'Not started', note: '',
    })
  }, [open, record, fixedStaffId])

  async function save() {
    if (!v.staffId) return setError('Pick the provider.')
    if (!v.facilityId) return setError('Pick the facility.')
    const approved = notFutureDateError(v.approvedOn, { label: 'Approval date' })
    if (approved) return setError(approved)
    if (savingLock.current) return
    savingLock.current = true
    setSaving(true)
    setError('')
    try {
      const body = { ...v }
      ;['appliedOn', 'approvedOn', 'reappointDue', 'fppeDue', 'oppeDue'].forEach((k) => { if (!body[k]) body[k] = null })
      if (isNew) await ops.privileges.create(body)
      else await ops.privileges.update(record.id, body)
      onSaved?.()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      savingLock.current = false
      setSaving(false)
    }
  }

  const fields = [
    { name: 'staffId', label: 'Provider *', type: 'select', options: personOptions(providers), show: () => isNew && !fixedStaffId },
    { name: 'facilityId', label: 'Facility *', type: 'select', options: facilities.map((f) => ({ value: f.id, label: f.name })), show: () => isNew },
    { name: 'status', label: 'Status *', type: 'select', noEmpty: true, options: statuses },
    { name: 'category', label: 'Staff category', type: 'select', options: ['Active staff', 'Courtesy staff', 'Consulting staff', 'Allied health professional (AHP)', 'Telemedicine', 'Temporary'] },
    { name: 'department', label: 'Department' },
    { name: 'contact', label: 'Medical staff office contact' },
    { name: 'privileges', label: 'Privileges requested / granted', type: 'textarea', rows: 2 },
    { name: 'appliedOn', label: 'Applied', type: 'date' },
    { name: 'approvedOn', label: 'Approved', type: 'date', show: (x) => ACTIVE.includes(x.status) },
    { name: 'reappointDue', label: v.status === 'Temporary privileges' ? 'Temporary privileges end' : 'Reappointment due', type: 'date', show: (x) => ACTIVE.includes(x.status), hint: 'Left empty, it is set from the facility’s cycle.' },
    { name: 'fppeStatus', label: 'FPPE', type: 'select', options: ['Not started', 'In progress', 'Extended', 'Completed', 'Not required'] },
    { name: 'fppeDue', label: 'FPPE due', type: 'date' },
    { name: 'oppeDue', label: 'Next OPPE', type: 'date' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
    { name: 'note', label: isNew ? 'First history note' : 'Add to history', type: 'textarea', rows: 2 },
  ]
  const fac = facilities.find((f) => f.id === v.facilityId)

  return (
    <Modal
      open={open}
      size="lg"
      title={isNew ? 'Request hospital privileges' : `${personName(providers.find((p) => p.id === v.staffId))} · ${fac?.name || ''}`}
      subtitle={isNew ? 'Track the application from submission to board approval.' : 'Each status change and note is saved to the history.'}
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto text-[13px] font-semibold text-warn" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : isNew ? 'Create record' : 'Save update'}</Button>
        </>
      }
    >
      {isNew && facilities.length === 0 && <Alert tone="warn">Add a facility first (Facilities view).</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.filter((f) => !f.show || f.show(v)).map((f) => (
          <Field key={f.name} field={f} value={v[f.name]} values={v} onChange={(val) => setV((p) => ({ ...p, [f.name]: val }))} />
        ))}
      </div>
      {!isNew && (
        <section className="mt-5">
          <h3 className="m-0 mb-2 text-[12px] font-semibold text-brand-700">History</h3>
          <HistoryList items={record.history} />
        </section>
      )}
    </Modal>
  )
}

const PRIV_DEFAULT_COLUMNS = ['provider', 'facility', 'category', 'status', 'appliedOn', 'reappointDue', 'fppeStatus', 'actions']
const PRIV_COLUMN_TABS = [
  { key: 'details', label: 'Privilege details', caption: 'Provider, facility, status and dates' },
  { key: 'more', label: 'Reviews', caption: 'Privileges granted, FPPE, OPPE and the latest update' },
]

export default function HospitalPrivilegesPage() {
  const [view, setView] = useState('matrix')
  const [providers, setProviders] = useState([])
  const [facilities, setFacilities] = useState([])
  const [rows, setRows] = useState([])
  const [statuses, setStatuses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [fFac, setFFac] = useState('ALL')
  const [fStatus, setFStatus] = useState('ALL')
  const [editing, setEditing] = useState(null)
  const [facForm, setFacForm] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [toast, showToast] = useToast()

  async function load() {
    setLoading(true)
    try {
      const [p, f, r, opt] = await Promise.all([ops.providers(), ops.facilities.list(), ops.privileges.list(), ops.credOptions()])
      setProviders(p.filter((m) => m.status !== 'INACTIVE'))
      setFacilities(f)
      setRows(r)
      setStatuses(opt.privilegeStatuses)
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const provById = useMemo(() => Object.fromEntries(providers.map((m) => [m.id, m])), [providers])
  const facById = useMemo(() => Object.fromEntries(facilities.map((f) => [f.id, f])), [facilities])

  const list = rows.filter((r) => provById[r.staffId]).map((r) => ({ ...r, provider: personName(provById[r.staffId]), facility: facById[r.facilityId]?.name || '' }))
    .filter((r) => searchHit(q, [
      r.provider, provById[r.staffId]?.specialty, r.facility, facById[r.facilityId]?.facilityType, r.category, r.department, r.status,
      r.privileges, r.fppeStatus, r.notes, ...(r.history || []).flatMap((h) => [h.status, h.note]),
    ], [r.appliedOn, r.approvedOn, r.reappointDue, r.fppeDue, r.oppeDue])
      && (fFac === 'ALL' || r.facilityId === fFac) && (fStatus === 'ALL' || r.status === fStatus))
  // Matrix: facilities marked "Show in matrix" (picking one facility in the filter shows it either way)
  const matrixFacilities = facilities.filter((f) => (fFac === 'ALL' ? f.showInMatrix !== false : f.id === fFac))
  const hiddenFacilities = facilities.filter((f) => f.showInMatrix === false)
  const matrixProviders = providers.filter((m) => searchHit(q, [personName(m), m.specialty])
    || rows.some((r) => r.staffId === m.id && searchHit(q, [facById[r.facilityId]?.name, r.status, r.category])))
  // The record for one box: an active one first, otherwise the most recently applied
  const cell = (m, f) => rows.filter((r) => r.staffId === m.id && r.facilityId === f.id)
    .sort((a, b) => (ACTIVE.includes(b.status) - ACTIVE.includes(a.status)) || String(b.appliedOn || '').localeCompare(String(a.appliedOn || '')))[0]
  const dueRing = (r) => {
    if (!ACTIVE.includes(r.status) || !r.reappointDue) return ''
    const { tone } = dueState(r.reappointDue) // same colours as every other date: yellow within 90 days, red in the last 30
    return tone === 'red' ? 'ring-[1.5px] ring-danger-600' : tone === 'amber' ? 'ring-[1.5px] ring-sun-500' : ''
  }
  const facList = facilities.filter((f) => searchHit(q, [f.name, f.facilityType, f.contact, f.notes, f.cycleMonths && `${f.cycleMonths} months`]))

  const columns = [
    { key: 'provider', label: 'Provider', locked: true, render: (r) => <b className="font-semibold">{r.provider}</b> },
    { key: 'facility', label: 'Facility' },
    { key: 'category', label: 'Category' },
    { key: 'status', label: 'Status', render: (r) => <Pill tone={PRIV_TONE[r.status]} dot>{r.status}</Pill> },
    { key: 'appliedOn', label: 'Applied', render: (r) => fmtDate(r.appliedOn) },
    { key: 'reappointDue', label: 'Reappointment', render: (r) => (ACTIVE.includes(r.status) ? <DueCell date={r.reappointDue} /> : '—') },
    { key: 'fppeStatus', label: 'FPPE', render: (r) => r.fppeStatus || '—' },
    // Extra columns owners and admins can add with the + at the end of the column titles
    { key: 'specialty', label: 'Specialty', desc: 'Provider’s specialty', render: (r) => provById[r.staffId]?.specialty },
    { key: 'facilityType', label: 'Facility type', desc: 'Hospital, surgery center…', type: 'status', render: (r) => facById[r.facilityId]?.facilityType },
    { key: 'department', label: 'Department', desc: 'Department at the facility' },
    { key: 'contact', label: 'Staff office contact', desc: 'Medical staff office contact', type: 'person' },
    { key: 'approvedOn', label: 'Approved', desc: 'Date privileges were granted', type: 'date', nowrap: true, render: (r) => fmtDate(r.approvedOn) },
    { key: 'privileges', label: 'Privileges', desc: 'Privileges requested or granted', tab: 'more' },
    dueCol('fppeDue', 'FPPE due', null, { tab: 'more' }),
    dueCol('oppeDue', 'Next OPPE', null, { tab: 'more' }),
    { key: 'lastNote', label: 'Last update', desc: 'Latest history note', tab: 'more', render: (r) => r.history?.[r.history.length - 1]?.note },
  ]
  const done = (verb) => (r) => { showToast(bulkResult(verb, r), r.failed ? 'error' : undefined); load() }
  const privActions = (sel) => [
    sel.length === 1 && { label: 'Open', tone: 'primary', onClick: () => setEditing(sel[0]) },
    deleteAction(sel, { one: 'privilege record', many: 'privilege records', message: 'This removes the records and their history.', remove: (r) => ops.privileges.remove(r.id), after: done('deleted') }),
  ]
  const facActions = (sel) => [
    sel.length === 1 && { label: 'Edit', tone: 'primary', onClick: () => setFacForm(sel[0]) },
    deleteAction(sel, {
      one: sel[0].name, many: 'facilities',
      message: sel.length === 1 ? 'This also removes every privilege record at this facility.' : 'This also removes every privilege record at these facilities.',
      remove: (f) => ops.facilities.remove(f.id), after: done('deleted'),
    }),
  ]
  const facColumns = [
    { key: 'name', label: 'Facility', render: (f) => <b className="font-semibold">{f.name}</b> },
    { key: 'facilityType', label: 'Type' },
    { key: 'contact', label: 'Medical staff office' },
    { key: 'cycleMonths', label: 'Reappointment cycle', render: (f) => (f.cycleMonths ? `${f.cycleMonths} months` : '—') },
    { key: 'active', label: 'Active appointments', render: (f) => rows.filter((r) => r.facilityId === f.id && ACTIVE.includes(r.status)).length },
    { key: 'showInMatrix', label: 'In matrix', render: (f) => (f.showInMatrix !== false ? 'Yes' : 'No') },
  ]

  return (
    <div>
      <PageHeader
        title="Hospital privileges"
        subtitle="Facility appointments for every provider: applications, committee and board review, temporary privileges, FPPE / OPPE and reappointment dates."
        actions={
          <>
            <Button variant="secondary" onClick={() => setFacForm({})}>Add facility</Button>
            <Button onClick={() => setEditing({})}>Request privileges</Button>
          </>
        }
      />
      <Alert>{error}</Alert>
      <Toolbar right={<Segmented value={view} onChange={setView} options={[{ value: 'matrix', label: 'By provider and facility' }, { value: 'list', label: 'Privileges' }, { value: 'facilities', label: 'Facilities' }]} />}>
        <SearchInput value={q} onChange={setQ} placeholder={view === 'facilities' ? 'Search facility, type or office…' : 'Search provider, facility, status, date…'} />
        {view === 'matrix' && (
          <FilterSelect label="Facility" value={fFac} onChange={setFFac} allLabel="Any facility" allCount={rows.length} options={facilities.map((f) => ({ value: f.id, label: f.name, count: rows.filter((r) => r.facilityId === f.id).length }))} />
        )}
        {view === 'list' && (
          <>
            <FilterSelect label="Facility" value={fFac} onChange={setFFac} allLabel="Any facility" allCount={rows.length} options={facilities.map((f) => ({ value: f.id, label: f.name, count: rows.filter((r) => r.facilityId === f.id).length }))} />
            <FilterSelect label="Status" value={fStatus} onChange={setFStatus} allLabel="Any status" allCount={rows.length} options={statuses.map((s) => ({ value: s, label: s, count: rows.filter((r) => r.status === s).length }))} />
          </>
        )}
      </Toolbar>
      {view === 'matrix' && (
        <div className="overflow-hidden rounded-[5px] border border-mist-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-mist-25">
                  <th className="sticky left-0 whitespace-nowrap border-b border-mist-200 bg-mist-25 px-3 py-2.5 text-[12px] font-semibold text-mist-600">Provider</th>
                  {matrixFacilities.map((f) => (
                    <th key={f.id} className="whitespace-nowrap border-b border-mist-200 px-2 py-2.5 text-center text-[12px] font-semibold text-mist-600" title={f.name}>{f.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!loading && (matrixProviders.length === 0 || matrixFacilities.length === 0) && (
                  <tr><td colSpan={matrixFacilities.length + 1} className="px-3 py-10 text-center text-sm text-mist-700">
                    {!facilities.length ? 'Add the hospitals and surgery centers you work with first (“Add facility”).'
                      : !matrixFacilities.length ? 'Every facility is hidden from the matrix. Tick “Show in matrix” on a facility in Facilities.'
                        : providers.length ? 'No providers match this search.' : 'No providers yet. Register providers on the Providers page.'}
                  </td></tr>
                )}
                {matrixFacilities.length > 0 && matrixProviders.map((m) => (
                  <tr key={m.id} className="hover:bg-mist-25">
                    <td className="sticky left-0 whitespace-nowrap border-b border-mist-100 bg-white px-3 py-2.5">
                      <span className="block text-[13.5px] font-semibold text-ink-950">{personName(m)}</span>
                      {m.specialty && <span className="block text-[12px] text-mist-500">{m.specialty}</span>}
                    </td>
                    {matrixFacilities.map((f) => {
                      const r = cell(m, f)
                      const due = r && ACTIVE.includes(r.status) && r.reappointDue ? ` · reappointment ${r.reappointDue < today() ? 'was due' : 'due'} ${fmtDate(r.reappointDue)}` : ''
                      return (
                        <td key={f.id} className="border-b border-mist-100 px-1.5 py-2 text-center">
                          <button
                            type="button"
                            title={r ? `${f.name}: ${r.status}${due}` : `Request privileges at ${f.name}`}
                            onClick={() => setEditing(r || { staffId: m.id, facilityId: f.id })}
                            className="inline-flex min-w-9 justify-center"
                          >
                            {r
                              ? <span className={`inline-flex rounded-[5px] ${dueRing(r)}`}><Pill tone={PRIV_TONE[r.status]}>{SHORT[r.status] || '·'}</Pill></span>
                              : <span className="rounded-[5px] px-2 py-1 text-[12px] font-semibold text-mist-300 hover:bg-brand-50 hover:text-brand-700">+</span>}
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {fFac === 'ALL' && hiddenFacilities.length > 0 && (
            <div className="border-t border-mist-200 px-3 py-2 text-[12px] text-mist-600">
              {hiddenFacilities.length} hidden: {hiddenFacilities.map((f) => f.name).join(', ')} ·{' '}
              <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setView('facilities')}>Manage in Facilities</button>
            </div>
          )}
        </div>
      )}
      {view === 'list' && (
        <DataTable columns={columns} actions={privActions} tableKey="privileges" columnInfo={PRIV_COLUMN_INFO} defaultColumns={PRIV_DEFAULT_COLUMNS} columnTabs={PRIV_COLUMN_TABS} rows={list} loading={loading} empty={rows.length ? 'No privileges match this search or these filters.' : facilities.length ? 'No privilege records yet. Use “Request privileges”.' : 'Add the hospitals and surgery centers you work with first (“Add facility”).'} />
      )}
      {view === 'facilities' && <DataTable columns={facColumns} actions={facActions} rows={facList} loading={loading} empty={facilities.length ? 'No facilities match this search.' : 'No facilities yet.'} />}

      <PrivilegeModal
        open={Boolean(editing)}
        record={editing}
        providers={providers}
        facilities={facilities}
        statuses={statuses}
        onClose={() => setEditing(null)}
        onSaved={() => { showToast('Privileges saved'); load() }}
      />
      <FormModal
        open={Boolean(facForm)}
        title={facForm?.id ? 'Edit facility' : 'Add a facility'}
        size="md"
        initial={facForm?.id ? { ...facForm, showInMatrix: facForm.showInMatrix !== false } : { facilityType: 'Hospital', cycleMonths: 24, showInMatrix: true }}
        sections={[{
          fields: [
            { name: 'name', label: 'Facility name *', required: true, span: 2 },
            { name: 'facilityType', label: 'Type', type: 'select', options: ['Hospital', 'Ambulatory surgery center', 'Imaging center', 'Skilled nursing facility', 'Other'] },
            { name: 'cycleMonths', label: 'Reappointment cycle (months)', type: 'number', min: 1, max: 120, minMessage: 'Reappointment cycle must be at least 1 month.', maxMessage: 'Reappointment cycle cannot be more than 120 months.' },
            { name: 'contact', label: 'Medical staff office contact', span: 2 },
            { name: 'showInMatrix', label: 'Show in matrix', type: 'checkbox', span: 2, hint: 'Gives this facility a column in the matrix' },
          ],
        }]}
        extraFooter={facForm?.id ? <Button variant="danger" className="mr-auto" onClick={() => { setConfirm({ facility: facForm }); setFacForm(null) }}>Delete</Button> : null}
        onClose={() => setFacForm(null)}
        onSubmit={async (v) => {
          const body = { ...v, cycleMonths: v.cycleMonths === '' ? null : v.cycleMonths }
          if (facForm.id) await ops.facilities.update(facForm.id, body)
          else await ops.facilities.create(body)
          setFacForm(null)
          showToast('Facility saved')
          load()
        }}
      />
      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.facility ? 'Delete facility?' : 'Delete privilege record?'}
        message={confirm?.facility ? `This removes ${confirm.facility.name} and every privilege record there.` : 'This removes the record and its history.'}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          try {
            if (confirm.facility) await ops.facilities.remove(confirm.facility.id)
            else await ops.privileges.remove(confirm.id)
            showToast('Deleted')
            load()
          } catch (e) {
            showToast(e.message, 'error')
          }
          setConfirm(null)
        }}
      />
      {toast}
    </div>
  )
}
