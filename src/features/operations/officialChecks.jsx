import { useEffect, useRef, useState } from 'react'
import { Button, Card, DataTable, FormModal, Pill, fmtDate, fmtDateTime } from '../crm/ui'
import { ops } from './opsApi'
import { LinkButton, today } from './opsShared'

/* NPI, OIG and SAM.gov checks, CAQH dates and checks people record by hand. Used by the Official checks page,
   the provider and staff profiles and My profile. */

export const CHECK_SOURCES = {
  OIG: ['OIG exclusion list', 'https://exclusions.oig.hhs.gov/'],
  SAM: ['SAM.gov exclusion list', 'https://sam.gov/search/?index=ex'],
  NPI: ['NPI registry', 'https://npiregistry.cms.hhs.gov/'],
  CAQH: ['CAQH attestation', 'https://proview.caqh.org/'],
  STATE_BOARD: ['State license board', 'https://www.docinfo.org/'],
  NPDB: ['NPDB', 'https://www.npdb.hrsa.gov/'],
}
export const sourceName = (s) => CHECK_SOURCES[s]?.[0] || s

const PROOF = { STATE_BOARD: ['Licenses and certifications', 'License copy'], NPDB: ['Credentialing file', 'NPDB query result'] }
const FINDING_STATUS = { OPEN: ['To review', 'amber'], CLEARED: ['Not a problem', 'green'], CONFIRMED: ['Confirmed', 'red'], GONE: ['No longer found', 'gray'] }
const RESULT = { CLEAR: ['Nothing found', 'green'], FOUND: ['Something found', 'amber'], ATTESTED: ['Attested', 'green'] }

/** What one check says about a person now: [text, tone]. */
export function checkState(source, { npi, latest = [], findings = [] }, lists = []) {
  const mine = findings.filter((f) => f.source === source)
  if (mine.some((f) => f.status === 'CONFIRMED')) return ['Confirmed', 'red']
  if (mine.some((f) => f.status === 'OPEN')) return ['To review', 'amber']
  const check = latest.find((c) => c.source === source)
  if (source === 'NPI' && !npi) return ['No NPI', 'gray']
  if (check && check.result !== 'NONE') return ['Clear', 'green']
  const list = lists.find((l) => l.source === source)
  if (list && !list.setUp) return ['Not set up', 'gray']
  if (list?.error && !list.listDate) return ['Could not check', 'red']
  return ['Not checked yet', 'gray']
}

/** Says when a list could not be downloaded, and which one is still used. */
export function listProblems(lists = []) {
  return lists.filter((l) => l.setUp && l.error).map((l) => `Could not check the newest ${sourceName(l.source)}. ${l.error} ${
    l.listDate ? `The list of ${fmtDate(l.listDate)} is still used.` : 'Nobody is checked against it yet.'} We try again every 6 hours.`)
}

const External = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 hover:underline">{children}</a>

/** A person decides about something a check found. */
export function ReviewModal({ finding, name, onClose, onSaved }) {
  const exclusion = ['OIG', 'SAM'].includes(finding?.source)
  return (
    <FormModal
      open={Boolean(finding)}
      size="md"
      title={finding?.title || ''}
      subtitle={name}
      initial={{ status: '', reason: '' }}
      sections={[{
        fields: [
          { name: 'details', type: 'info', text: finding?.details || '' },
          exclusion && {
            name: 'verify', type: 'panel',
            render: () => <p className="m-0 text-[13px] text-mist-700">Compare the name, birth date and address. To be sure, search on <External href={CHECK_SOURCES[finding.source][1]}>the official website</External>{finding.source === 'OIG' ? ', where you can also compare the Social Security number.' : '.'}</p>,
          },
          {
            name: 'status', label: 'Your answer *', type: 'select', required: true, span: 2, emptyLabel: 'Choose…',
            options: exclusion
              ? [{ value: 'CLEARED', label: 'Not the same person' }, { value: 'CONFIRMED', label: 'Confirmed: it is this person' }]
              : [{ value: 'CLEARED', label: 'Not a problem' }, ...(finding?.source === 'NPI' ? [] : [{ value: 'CONFIRMED', label: 'Confirmed: this is a problem' }])],
          },
          { name: 'warn', type: 'info', tone: 'warn', show: (v) => exclusion && v.status === 'CONFIRMED', text: 'An excluded person can’t work on anything that a federal health program pays for. Stop that work and speak to your compliance adviser.' },
          finding?.source === 'NPI' && { name: 'npiNote', type: 'info', text: 'Is the NPI or the name on the profile wrong? Correct it on the profile instead, and it is checked again.' },
          { name: 'reason', label: 'How did you check it? *', type: 'textarea', required: true, placeholder: 'e.g. Different birth date on the OIG website' },
        ].filter(Boolean),
      }]}
      submitLabel="Save answer"
      onClose={onClose}
      onSubmit={async (v) => onSaved(await ops.reviewFinding(finding.id, { status: v.status, reason: v.reason }))}
    />
  )
}

/** Asks for the day the provider attested in CAQH. */
export function CaqhModal({ open, attestedOn, cycleDays, withProof = false, onClose, onSubmit }) {
  return (
    <FormModal
      open={open}
      size="md"
      title="CAQH attestation"
      subtitle="Attest on the CAQH website first. Then add the date here."
      initial={{ attestedOn: attestedOn ? '' : today(), illinois: cycleDays === 180, file: null }}
      sections={[{
        fields: [
          { name: 'attestedOn', label: 'Attested on *', type: 'date', required: true, max: today(), span: 2 },
          { name: 'illinois', label: 'Practices in Illinois', type: 'checkbox', span: 2, hint: 'CAQH asks for a new attestation every 180 days there, and every 120 days everywhere else.' },
          withProof && { name: 'file', label: 'Proof (optional)', type: 'file', span: 2, hint: 'For example a screenshot of the CAQH confirmation.' },
        ].filter(Boolean),
      }]}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  )
}

const COMPANY_PARTS = [
  ['Legal name', { name: 'legalName' }], ['Taxonomy code', { taxonomyCode: 'taxonomyCode' }],
  ['Mailing address', { street: 'street', suite: 'suite', city: 'city', state: 'state', zip: 'zip' }], ['Phone', { phone: 'phone' }],
]
const OFFICE_PARTS = [
  ['Address', { street: 'street', suite: 'street2', city: 'city', state: 'state', zip: 'zip' }], ['Phone', { phone: 'phone' }], ['Fax', { fax: 'fax' }],
]
const PROVIDER_PARTS = [
  ['First name', { firstName: 'firstName' }], ['Middle name', { middleName: 'middleName' }], ['Last name', { lastName: 'lastName' }],
  ['Provider type', { designation: 'designation' }], ['Specialty', { specialty: 'specialty' }], ['Taxonomy code', { taxonomyCode: 'taxonomyCode' }],
  ['License', { licenseNumber: 'licenseNumber', licenseState: 'licenseState' }], ['License type', { licenseType: 'licenseType' }],
  ['Work phone', { workPhone: 'workPhone' }],
]
/** The start of a taxonomy code tells the profession: [start, provider type, license type], as the provider form names them. */
const PROFESSIONS = [
  ['20', 'Physician (MD / DO)', 'State medical license'], ['363L', 'Nurse practitioner (APRN / CRNP)', 'APRN license'],
  ['363A', 'Physician assistant (PA-C)', 'PA license'], ['367A', 'Certified nurse midwife (CNM)', 'APRN license'],
  ['364S', 'Clinical nurse specialist (CNS)', 'APRN license'], ['1223', 'Dentist (DDS / DMD)', 'Dental license'],
  ['213E', 'Podiatrist (DPM)', 'Other'], ['152W', 'Optometrist (OD)', 'Other'], ['103T', 'Psychologist', 'Other'], ['103G', 'Psychologist', 'Other'],
]
const profession = (code) => PROFESSIONS.find(([start]) => String(code || '').startsWith(start)) || []
const joined = (o, keys) => keys.map((k) => String(o[k] || '').trim()).filter(Boolean).join(', ')
/** The registry's answers, part by part, next to what the form has. */
const compareParts = (parts, company, form) => parts.map(([label, map]) => ({
  label, mine: joined(form, Object.keys(map)), theirs: joined(company, Object.values(map)),
  patch: Object.fromEntries(Object.entries(map).map(([to, from]) => [to, company[from] || ''])),
})).filter((r) => r.theirs)

/** Fills a group: the legal name, taxonomy code, mailing address and phone. */
export function GroupLookUp({ values, setFields }) {
  return (
    <NpiFill
      values={values} setFields={setFields} npi={values.npi} parts={COMPANY_PARTS} read={(r) => r.company}
      refused={(r) => `This NPI belongs to a person (${r.name}). Enter the NPI of the group.`}
      note="Check the details: the registry can be out of date, and the legal name must match your W-9. The registry does not show the tax ID, so add it yourself."
    >
      <span className="text-mist-700">Get the details from the national NPI registry.</span>
    </NpiFill>
  )
}

/** Fills an office: the practice address, phone and fax. Starts with the NPI of the chosen group. The NPI itself is not saved. */
export function LocationLookUp({ values, setFields, groups }) {
  const npi = values._npi ?? groups.find((g) => g.id === values.groupId)?.vals.npi ?? ''
  return (
    <NpiFill
      values={values} setFields={setFields} npi={npi} parts={OFFICE_PARTS} read={(r) => (r.street ? r : null)} showName
      refused={(r) => `The registry has no practice address for ${r.name}. Type it by hand.`}
      note="Check the address: the registry can be out of date, and it gives only the main office of an NPI."
    >
      <label className="flex flex-wrap items-center gap-2 font-semibold text-ink-950">
        NPI of the group or office
        <input value={npi} inputMode="numeric" onChange={(e) => setFields({ _npi: e.target.value })} className="w-36 rounded-[5px] border border-mist-300 px-2 py-1 font-normal" />
      </label>
    </NpiFill>
  )
}

/** Fills a provider: name, provider type, specialty, taxonomy code, license and work phone. The registry only has the office address, so the home address stays empty. */
export function ProviderLookUp({ values, setFields }) {
  const read = (r) => {
    if (!r.person) return null
    const all = r.specialties || []
    const [, designation, usualLicense] = profession(all[0]?.code)
    // A nurse practitioner can also list an old RN license: prefer the ones of the main profession
    const own = all.filter((s) => s.license && designation && profession(s.code)[1] === designation)
    const licensed = own.length ? own : all.filter((s) => s.license)
    const license = licensed.find((s) => s.state === values.licenseState) || licensed.find((s) => s.state === values.state) || licensed[0]
    return { ...r.person, designation, licenseType: license ? profession(license.code)[2] : usualLicense, specialty: all[0]?.description, taxonomyCode: all[0]?.code, licenseNumber: license?.license, licenseState: license?.state, workPhone: r.phone }
  }
  return (
    <NpiFill
      values={values} setFields={setFields} npi={values.npi} parts={PROVIDER_PARTS} read={read} showName each
      where="Work phone is lower on this page. Provider type, specialty, taxonomy code and license are on the next step."
      refused={(r) => `This NPI belongs to a company (${r.name}). Enter the provider’s own NPI.`}
      note="Check the details: the registry can be out of date, and it does not prove that the license is valid. Add the license expiry date, the DEA number and the home address yourself."
    >
      <span className="text-mist-700">Fill in the name, work phone, provider type, specialty, taxonomy code and license from the national NPI registry.</span>
    </NpiFill>
  )
}

/** Fills empty answers of a form from the NPI registry. Answers that are already there stay until the person presses Replace. */
function NpiFill({ values, setFields, npi: typed, parts, read, refused, note, where, showName, each, children }) {
  const [found, setFound] = useState(null)
  const [filled, setFilled] = useState([]) // what the last look up wrote into empty answers
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const npi = String(typed || '').replace(/\D/g, '')
  const latest = useRef({ values, npi })
  useEffect(() => { latest.current = { values, npi } })
  useEffect(() => { setFound(null); setError('') }, [npi])

  const fill = (rows) => setFields(Object.assign({}, ...rows.map((r) => r.patch)))
  // The number was changed while we waited: the answer is about another company
  const changed = () => latest.current.npi !== npi

  async function lookUp() {
    setBusy(true)
    setError('')
    setFound(null)
    try {
      const r = await ops.lookUpNpi(npi)
      if (changed()) return
      if (!read(r)) {
        setError(refused(r))
        return
      }
      const empty = compareParts(parts, read(r), latest.current.values).filter((x) => !x.mine)
      fill(empty)
      setFilled(empty)
      setFound(r)
    } catch (e) {
      if (!changed()) setError(e.status === 404 ? 'The registry does not know this NPI. Check the number.' : e.message)
    } finally {
      setBusy(false)
    }
  }

  const different = found ? compareParts(parts, read(found), values).filter((r) => r.mine.toLowerCase() !== r.theirs.toLowerCase()) : []
  return (
    <div className="rounded-[5px] border border-mist-200 bg-white p-3 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {children}
        <Button type="button" size="sm" variant="secondary" disabled={busy || npi.length !== 10} onClick={lookUp}>{busy ? 'Looking up…' : 'Look up'}</Button>
      </div>
      {error && <p className="m-0 mt-2 font-semibold text-danger-600" role="alert">{error}</p>}
      {found && (
        <div className="mt-3 grid justify-items-start gap-2" role="status">
          <Pill tone={found.status === 'Active' ? 'green' : 'red'}>{found.status === 'Active' ? 'NPI is active' : 'NPI is not active'}</Pill>
          {showName && <p className="m-0 font-semibold text-ink-950">{found.name}</p>}
          {filled.length > 0 && (
            <div>
              <p className="m-0 font-semibold text-ink-950">Filled in for you:</p>
              {filled.map((f) => <p key={f.label} className="m-0 text-mist-700"><b className="font-semibold text-ink-950">{f.label}:</b> {f.theirs}</p>)}
              {where && <p className="m-0 mt-1 text-mist-700">{where}</p>}
            </div>
          )}
          <p className="m-0 text-mist-700">{note}</p>
          {different.length > 0 && (
            <>
              <p className="m-0 font-semibold text-ink-950">The registry has different details:</p>
              {different.map((r) => <p key={r.label} className="m-0 text-mist-700"><b className="font-semibold text-ink-950">{r.label}:</b> {r.theirs}{each && <button type="button" className="ml-2 font-semibold text-brand-700 underline" aria-label={`Use the registry’s ${r.label.toLowerCase()}`} onClick={() => fill([r])}>Use this</button>}</p>)}
              <Button type="button" size="sm" variant="secondary" onClick={() => fill(different)}>{each ? 'Use all of these' : 'Replace with these'}</Button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** The "Checks" section of a profile: what was found, and the proof of every check. */
export function ChecksSection({ person, name, detail, onDetail, onFilesChanged, showToast }) {
  const [review, setReview] = useState(null)
  const [record, setRecord] = useState(false)
  const [busy, setBusy] = useState(false)
  if (!detail) return <Card><p className="m-0 text-sm text-mist-600">The checks could not be loaded. Please refresh the page.</p></Card>
  const latest = detail.checks.filter((c, i, all) => all.findIndex((x) => x.source === c.source) === i)
  const state = { npi: person.npi, latest, findings: detail.findings }

  async function runNow() {
    setBusy(true)
    try {
      onDetail(await ops.runChecks(person.id))
      showToast('Checked')
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card title="Automatic checks" actions={<Button size="sm" onClick={runNow} disabled={busy}>{busy ? 'Checking…' : 'Check now'}</Button>} bodyClassName="p-0">
        {listProblems(detail.lists).map((t) => <p key={t} className="m-0 border-b border-mist-200 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-600">{t}</p>)}
        <DataTable
          columns={[
            { key: 'source', label: 'Check', sortable: false, render: (r) => <b className="font-semibold">{sourceName(r.id)}</b> },
            { key: 'state', label: 'Result', sortable: false, render: (r) => <Pill tone={r.state[1]}>{r.state[0]}</Pill> },
            { key: 'last', label: 'Last checked', sortable: false, render: (r) => (r.check ? fmtDateTime(r.check.checkedAt) : '—') },
            { key: 'list', label: 'List of', sortable: false, render: (r) => (r.check?.listDate ? fmtDate(r.check.listDate) : '—') },
          ]}
          rows={['OIG', 'SAM', 'NPI'].map((s) => ({ id: s, state: checkState(s, state, detail.lists), check: latest.find((c) => c.source === s) }))}
        />
        {detail.dateOfBirthMissing && <p className="m-0 border-t border-mist-200 px-4 py-2.5 text-[12.5px] text-sun-700">Add the date of birth to this profile. Without it, people with the same name can show up as possible matches.</p>}
      </Card>
      {detail.findings.length > 0 && (
        <Card title="Found by checks" bodyClassName="p-0">
          <DataTable
            columns={[
              {
                key: 'title', label: 'What was found', render: (f) => (
                  <div className="min-w-[240px] whitespace-normal">
                    <b className="font-semibold text-ink-950">{f.title}</b>
                    <div className="text-[12.5px] text-mist-600">{f.details}</div>
                    {f.reason && <div className="mt-1 text-[12.5px] text-mist-700">{f.reviewedBy}, {fmtDate(f.reviewedAt)}: {f.reason}</div>}
                  </div>
                ),
              },
              { key: 'status', label: 'Status', render: (f) => <Pill tone={FINDING_STATUS[f.status][1]}>{FINDING_STATUS[f.status][0]}</Pill> },
              { key: 'firstSeenAt', label: 'Found', nowrap: true, render: (f) => fmtDate(f.firstSeenAt) },
              { key: 'review', label: '', sortable: false, render: (f) => (f.status === 'GONE' ? null : <LinkButton onClick={() => setReview(f)}>{f.status === 'OPEN' ? 'Review' : 'Change answer'}</LinkButton>) },
            ]}
            rows={detail.findings}
          />
        </Card>
      )}
      <Card title="Checks you do yourself" actions={<Button size="sm" variant="secondary" onClick={() => setRecord(true)}>Record a check</Button>}>
        <p className="m-0 text-[13px] text-mist-700">
          These websites don’t allow automatic checks. Check there, then record the result here: <External href="https://www.docinfo.org/">state boards for physicians and PAs</External>, <External href="https://www.nursys.com/">state boards for nurses</External>, <External href={CHECK_SOURCES.NPDB[1]}>NPDB</External>.
        </p>
      </Card>
      <Card title="Check history" subtitle="Keep this as proof for an audit. Checks with the same result in one month share a line." bodyClassName="p-0">
        <DataTable
          columns={[
            { key: 'checkedAt', label: 'Checked', render: (c) => (fmtDate(c.firstCheckedAt) === fmtDate(c.checkedAt) ? fmtDate(c.checkedAt) : `${fmtDate(c.firstCheckedAt)} to ${fmtDate(c.checkedAt)}`) },
            { key: 'source', label: 'Check', render: (c) => sourceName(c.source) },
            { key: 'result', label: 'Result', render: (c) => <Pill tone={RESULT[c.result]?.[1] || 'gray'}>{RESULT[c.result]?.[0] || c.result}</Pill> },
            { key: 'listDate', label: 'List of', render: (c) => (c.listDate ? fmtDate(c.listDate) : '—') },
            { key: 'checkedBy', label: 'By', render: (c) => c.checkedBy || 'Automatic' },
            { key: 'note', label: 'Note', render: (c) => <span className="block max-w-[320px] whitespace-normal">{c.note || '—'}</span> },
          ]}
          rows={detail.checks}
          pageSize={10}
          empty="No checks yet."
        />
      </Card>

      <ReviewModal finding={review} name={name} onClose={() => setReview(null)} onSaved={(d) => { onDetail(d); setReview(null); showToast('Answer saved') }} />
      <FormModal
        open={record}
        size="md"
        title="Record a check"
        subtitle={name}
        initial={{ source: '', checkedOn: today(), result: '', note: '', file: null }}
        sections={[{
          fields: [
            { name: 'source', label: 'What did you check? *', type: 'select', required: true, options: ['STATE_BOARD', 'NPDB'].map((s) => ({ value: s, label: sourceName(s) })) },
            { name: 'checkedOn', label: 'Date *', type: 'date', required: true, max: today() },
            { name: 'result', label: 'Result *', type: 'select', required: true, span: 2, options: [{ value: 'CLEAR', label: 'Nothing found' }, { value: 'FOUND', label: 'I found a problem' }] },
            { name: 'note', label: 'Note', type: 'textarea', hint: 'Needed when you found a problem.' },
            { name: 'file', label: 'Proof (optional)', type: 'file', span: 2, hint: 'PDF or image, up to 10 MB. It is saved in the document vault.' },
          ],
        }]}
        onClose={() => setRecord(false)}
        onSubmit={async (v) => {
          if (v.result === 'FOUND' && !v.note.trim()) throw new Error('Write what you found.')
          // The proof first: when it can't be saved, nothing is recorded and the person can try again
          if (v.file) {
            const [category, docType] = PROOF[v.source]
            await ops.uploadFile('VAULT', v.file, { staffId: person.id, category, docType, notes: v.note, linkRef: 'sec:checks' })
          }
          onDetail(await ops.recordCheck(person.id, { source: v.source, checkedOn: v.checkedOn, result: v.result, note: v.note }))
          if (v.file) onFilesChanged()
          setRecord(false)
          showToast('Check saved')
        }}
      />
    </div>
  )
}
