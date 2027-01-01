import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, DataTable, PageHeader, Pill, useToast } from '../crm/ui'
import Icon from '../../shared/ui/Icon'
import { downloadCsv, readSpreadsheet, toIsoDate } from '../crm/spreadsheet'
import { US_STATES } from '../../shared/usStates'
import { ops } from './opsApi'
import { normalizePersonName, personNameError } from '../../shared/validation/personName'
import { dateOfBirthError, emailError, npiError, phoneError } from '../../shared/validation/contact'
import { staffDefaults, toStaffPayload } from './staffFormConfig'

/* Column headers we recognise (lower-case, spaces and punctuation removed) → staff field. */
const HEADERS = {
  firstname: 'firstName', first: 'firstName', givenname: 'firstName',
  lastname: 'lastName', last: 'lastName', surname: 'lastName', familyname: 'lastName',
  email: 'email', workemail: 'email',
  mobile: 'mobilePhone', mobilephone: 'mobilePhone', cell: 'mobilePhone', phone: 'mobilePhone',
  jobtitle: 'jobTitle', title: 'jobTitle', position: 'jobTitle',
  department: 'department', dept: 'department',
  designation: 'designation', stafftype: 'designation', role: 'designation',
  category: 'category',
  location: 'location', office: 'location',
  startdate: 'startDate', hiredate: 'startDate', start: 'startDate',
  employmenttype: 'employmentType', type: 'employmentType',
  manager: 'managerName', supervisor: 'managerName',
  npi: 'npi', individualnpi: 'npi', npinumber: 'npi',
  specialty: 'specialty', speciality: 'specialty', providertype: 'designation',
  dateofbirth: 'dateOfBirth', dob: 'dateOfBirth', birthdate: 'dateOfBirth',
  caqhid: 'caqhId', caqh: 'caqhId', taxonomycode: 'taxonomyCode', taxonomy: 'taxonomyCode',
  dea: 'deaNumber', deanumber: 'deaNumber', deaexpires: 'deaExpiresOn', deaexpiration: 'deaExpiresOn',
  licensestate: 'licenseState',
  licensenumber: 'licenseNumber', license: 'licenseNumber',
  licenseexpires: 'licenseExpiresOn', licenseexpiration: 'licenseExpiresOn',
}
const DATES = ['startDate', 'licenseExpiresOn', 'deaExpiresOn', 'dateOfBirth']
const PROVIDER_ONLY = ['npi', 'specialty', 'caqhId', 'taxonomyCode', 'deaNumber', 'deaExpiresOn']
const key = (h) => String(h || '').toLowerCase().replace(/[^a-z]/g, '')

/* Not in the file: left empty, so the profile shows it as missing instead of a guess. */
const BLANK = { boardStatus: '', populationFocus: '', designation: '', licenseType: '' }

const TEMPLATES = {
  staff: [['First name', 'Last name', 'Email', 'Mobile', 'Job title', 'Designation', 'Department', 'Location', 'Start date', 'Employment type', 'Manager'], ['Jordan', 'Lee', 'jordan.lee@example.com', '555-0100', 'Front desk coordinator', 'Front desk', 'Front office', 'Main office', '2026-12-01', 'Full-time', '']],
  provider: [['First name', 'Last name', 'NPI', 'Specialty', 'Provider type', 'Email', 'Mobile', 'Date of birth', 'License number', 'License state', 'License expires', 'DEA number', 'DEA expires', 'CAQH ID', 'Taxonomy code', 'Location', 'Start date'], ['Jordan', 'Lee', '1234567893', 'Cardiology', 'Physician (MD / DO)', 'jordan.lee@example.com', '555-0100', '1980-05-01', 'ME12345', 'FL', '2027-01-31', '', '', '12345678', '207RC0000X', 'Main office', '2026-12-01']],
}

/** Bulk import staff, or providers, from a CSV or Excel export (HR system, payroll, spreadsheet). */
export default function StaffImportPage({ provider = false }) {
  const kind = provider ? 'provider' : 'staff'
  const [file, setFile] = useState(null)
  const [rows, setRows] = useState([])
  const [mapped, setMapped] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const [toast, showToast] = useToast()

  useEffect(() => {
    if (!busy) return undefined
    const warn = (e) => {
      e.preventDefault()
      e.returnValue = 'An import is running. Leave anyway?'
    }
    const click = (e) => {
      const a = e.target.closest?.('a')
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return
      if (!window.confirm('An import is running. Leave anyway?')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', click, true)
    }
  }, [busy])

  async function pick(f) {
    setFile(f)
    setDone(null)
    setError('')
    try {
      const sheet = await readSpreadsheet(f)
      const [head = [], ...body] = sheet
      const map = head.map((h) => HEADERS[key(h)] || null).map((f) => (!provider && PROVIDER_ONLY.includes(f) ? null : f))
      // Everyone on file, also people who left: the same NPI is the same person
      const onFile = provider ? await ops.providers() : await ops.staff()
      const seen = new Set()
      const seenEmail = new Set()
      if (!map.includes('firstName') || !map.includes('lastName')) {
        throw new Error('The first row needs at least “First name” and “Last name” columns.')
      }
      setMapped(head.map((h, i) => ({ header: h, field: map[i] })))
      const out = body
        .filter((r) => r.some((c) => String(c || '').trim()))
        .map((r, idx) => {
          const v = {}
          map.forEach((field, i) => { if (field && r[i] != null && String(r[i]).trim()) v[field] = String(r[i]).trim() })
          const problems = []
          let note = ''
          DATES.filter((f) => v[f]).forEach((f) => {
            const d = toIsoDate(v[f])
            if (!d || Number.isNaN(Date.parse(d))) problems.push(`Check the date “${v[f]}”`)
            else if (d < '1950-01-01') problems.push(`The date “${v[f]}” is too far in the past`)
            v[f] = d || ''
          })
          if (v.dateOfBirth) {
            const dob = dateOfBirthError(v.dateOfBirth)
            if (dob) problems.push(dob)
          }
          if (v.email) {
            const emailProblem = emailError(v.email)
            if (emailProblem) problems.push(emailProblem)
            const keyEmail = v.email.toLowerCase()
            const sameEmail = onFile.find((p) => String(p.email || '').toLowerCase() === keyEmail)
            if (sameEmail) problems.push(`Already here: ${sameEmail.firstName} ${sameEmail.lastName}`)
            else if (seenEmail.has(keyEmail)) problems.push('The same email is twice in this file')
            seenEmail.add(keyEmail)
          }
          if (v.mobilePhone) {
            const phoneProblem = phoneError(v.mobilePhone, { label: 'Mobile phone' })
            if (phoneProblem) problems.push(phoneProblem)
          }
          if (v.licenseState) {
            v.licenseState = v.licenseState.toUpperCase()
            if (!US_STATES.includes(v.licenseState)) problems.push('Use two letters for the license state')
          }
          if (v.npi) {
            v.npi = v.npi.replace(/\D/g, '')
            const same = onFile.find((p) => p.npi === v.npi)
            if (npiError(v.npi)) problems.push('The NPI is not valid')
            else if (same) problems.push(`Already here: ${same.firstName} ${same.lastName}`)
            else if (seen.has(v.npi)) problems.push('The same NPI is twice in this file')
            seen.add(v.npi)
          }
          const twin = onFile.find((p) => `${p.firstName} ${p.lastName}`.toLowerCase() === `${v.firstName} ${v.lastName}`.toLowerCase())
          if (provider && !problems.length && twin) note = 'Someone with this name is already here'
          else if (provider && !v.npi) note = 'No NPI: duplicates can’t be checked'
          v.firstName = normalizePersonName(v.firstName)
          v.lastName = normalizePersonName(v.lastName)
          const firstProblem = personNameError(v.firstName, { required: true, label: 'First name' })
          const lastProblem = personNameError(v.lastName, { required: true, label: 'Last name' })
          if (firstProblem) problems.push(firstProblem)
          if (lastProblem) problems.push(lastProblem)
          return { id: idx, ...v, problems, note }
        })
      if (!out.length) {
        setRows([])
        setError(provider ? 'The file has a header row but no providers.' : 'The file has a header row but no staff.')
        return
      }
      setRows(out)
    } catch (e) {
      setRows([])
      setError(e.message)
    }
  }

  async function run() {
    setBusy(true)
    let ok = 0
    const failed = []
    for (const r of rows.filter((x) => !x.problems.length)) {
      const v = { ...staffDefaults(provider), ...(provider ? BLANK : {}), status: 'ONBOARDING' }
      Object.keys(r).forEach((k) => { if (k in v && r[k]) v[k] = r[k] })
      if (!v.jobTitle) v.jobTitle = provider ? r.specialty || r.designation || 'Provider' : r.designation || 'Staff'
      if (!v.category) v.category = 'Administrative'
      try {
        await (provider ? ops.createProvider(toStaffPayload(v, { forceProvider: true })) : ops.createStaff(toStaffPayload(v)))
        ok++
      } catch (e) {
        failed.push(`${r.firstName} ${r.lastName}: ${e.message}`)
      }
    }
    setBusy(false)
    setDone({ ok, failed })
    // Pressing Import again must not add the same people twice
    setRows([])
    showToast(`${ok} ${provider ? 'provider' : 'staff member'}${ok === 1 ? '' : 's'} added`)
  }

  const valid = rows.filter((r) => !r.problems.length).length

  return (
    <div>
      <PageHeader
        title={provider ? 'Import providers' : 'Bulk import staff'}
        subtitle={provider ? 'Add many providers at once from a CSV or Excel file. Providers who are already here are found by their NPI and skipped. Everyone starts as Onboarding.' : 'Add many staff at once from a CSV or Excel file — for example an export from your payroll or HR system. Everyone imported starts as Onboarding.'}
        actions={<Button variant="secondary" onClick={() => downloadCsv(`${kind}-import-template.csv`, TEMPLATES[kind])}><Icon name="download" className="h-4 w-4" /> Download template</Button>}
      />
      <Alert>{error}</Alert>
      {done && (
        <Alert tone="info">
          {done.ok} added. {done.failed.length ? `${done.failed.length} could not be added: ${done.failed.join('; ')}` : ''} <Link to={provider ? '/app/providers' : '/app/staff'} className="font-semibold underline">{provider ? 'Open the providers list' : 'Open the staff directory'}</Link>
        </Alert>
      )}
      <Card title="1 · Choose a file" subtitle={`The first row must be column headers. Recognised columns: ${provider ? 'first name, last name, NPI, specialty, provider type, email, mobile, date of birth, license number, state and expiration, DEA number and expiration, CAQH ID, taxonomy code, location, start date' : 'first name, last name, email, mobile, job title, designation, department, location, start date, employment type, manager, license number'}.`}>
        <input type="file" accept=".csv,.txt,.xlsx,.xls,.xlsm,.ods" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} className="block w-full max-w-md rounded-lg border border-mist-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-mist-100 file:px-3 file:py-1 file:text-[12.5px] file:font-semibold" />
        {mapped.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {mapped.map((m, i) => <Pill key={i} tone={m.field ? 'green' : 'gray'}>{m.header || '(blank)'}{m.field ? ' · recognised' : ' · skipped'}</Pill>)}
          </div>
        )}
      </Card>
      {rows.length > 0 && (
        <Card className="mt-4" title={`2 · Review ${rows.length} row${rows.length === 1 ? '' : 's'}`} subtitle={`${valid} ready to import${rows.length - valid ? ` · ${rows.length - valid} need fixing in the file` : ''}`} actions={<Button onClick={run} disabled={busy || !valid}>{busy ? 'Importing…' : `Import ${valid} ${provider ? (valid === 1 ? 'provider' : 'providers') : 'staff'}`}</Button>} bodyClassName="p-0">
          <DataTable
            columns={[
              { key: 'name', label: 'Name', render: (r) => <b className="font-semibold">{`${r.firstName || ''} ${r.lastName || ''}`.trim() || '—'}</b> },
              { key: 'email', label: 'Email' },
              ...(provider
                ? [{ key: 'npi', label: 'NPI' }, { key: 'specialty', label: 'Specialty' }, { key: 'licenseNumber', label: 'License' }]
                : [{ key: 'jobTitle', label: 'Job title' }, { key: 'department', label: 'Department' }]),
              { key: 'location', label: 'Location' },
              { key: 'startDate', label: 'Start' },
              { key: 'problems', label: 'Check', render: (r) => (r.problems.length ? <Pill tone="red">{r.problems.join(', ')}</Pill> : r.note ? <Pill tone="amber">{r.note}</Pill> : <Pill tone="green">Ready</Pill>) },
            ]}
            rows={rows}
          />
        </Card>
      )}
      {!file && <p className="mt-4 text-[13px] text-mist-600">Logins are not created by the import. Invite people to sign in from <Link to="/app/team" className="font-semibold text-brand-700">Team</Link> when they are ready.</p>}
      {toast}
    </div>
  )
}
