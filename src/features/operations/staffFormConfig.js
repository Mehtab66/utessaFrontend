import { createElement } from 'react'
import { US_STATES } from '../../shared/usStates'
import { ProviderLookUp } from './officialChecks'
import InviteBox from './InviteBox'
import { team } from '../team/teamApi'
import {
  dateOfBirthError, emailError, expiryDateError, fteError, hoursError, joiningDateError, notPastDateError, payError, phoneError, zipError,
} from '../../shared/validation/contact'

function expiredCredentialError(value, label, expiredMessage) {
  const format = expiryDateError(value, { label })
  if (format) return format
  const past = notPastDateError(value, { label })
  return past ? expiredMessage : ''
}

/** Staff / provider registration sections */

/** Non-provider staff designations */
export const STAFF_DESIGNATIONS = [
  'Front desk / patient access',
  'Scheduler / call center',
  'Medical assistant (CMA / RMA)',
  'Certified nursing assistant (CNA)',
  'Licensed practical nurse (LPN)',
  'Registered nurse (RN)',
  'Billing specialist',
  'Office manager',
  'HR / staff administrator',
  'IT administrator',
  'Physician liaison / marketing',
  'Other',
]

/** Credentialed clinician types only — used on Providers form */
export const PROVIDER_TYPES = [
  'Physician (MD / DO)',
  'Nurse practitioner (APRN / CRNP)',
  'Physician assistant (PA-C)',
  'Certified nurse midwife (CNM)',
  'Clinical nurse specialist (CNS)',
  'Dentist (DDS / DMD)',
  'Podiatrist (DPM)',
  'Optometrist (OD)',
  'Psychologist',
  'Other provider',
]

export function staffDefaults(provider = false) {
  return {
    firstName: '',
    middleName: '',
    lastName: '',
    preferredName: '',
    dateOfBirth: '',
    languages: '',
    street: '',
    apt: '',
    city: '',
    state: '',
    zip: '',
    homePhone: '',
    mobilePhone: '',
    workPhone: '',
    personalEmail: '',
    email: '',
    emergencyName: '',
    emergencyRelationship: '',
    emergencyPhone: '',
    jobTitle: provider ? '' : 'Front desk / patient access',
    department: provider ? '' : 'Front office',
    designation: provider ? '' : 'Front desk / patient access',
    managerName: '',
    category: provider ? 'Provider' : 'Administrative',
    provider,
    status: 'ONBOARDING',
    employmentType: 'Full-time',
    fte: '1.0',
    hoursPerWeek: '40',
    shift: 'Day',
    workArrangement: 'On-site',
    payType: 'Salary',
    payRate: '',
    payFrequency: 'Biweekly',
    evalPlan: 'annual',
    accessRole: provider ? 'PROVIDER' : 'FRONT',
    createLogin: false,
    specialty: '',
    subspecialty: '',
    boardStatus: provider ? 'Board certified' : '',
    boardName: '',
    boardExpiresOn: '',
    populationFocus: provider ? 'Adult' : '',
    supervisorName: '',
    npi: '',
    deaNumber: '',
    deaExpiresOn: '',
    taxonomyCode: '',
    caqhId: '',
    licenseType: '',
    licenseNumber: '',
    licenseState: '',
    licenseExpiresOn: '',
    location: '',
    startDate: '',
    termDate: '',
    lastDayWorked: '',
    separationType: '',
    rehireEligibility: '',
    separationNotes: '',
    notes: '',
    credentials: [],
  }
}

/** Status choices for the bulk "Set status" action on the Providers and Staff lists. */
export const PEOPLE_STATUS = {
  key: 'status',
  label: 'Status',
  options: [
    { value: 'ACTIVE', label: 'Active' },
    { value: 'ONBOARDING', label: 'Onboarding' },
    { value: 'SUSPENDED', label: 'Suspended' },
    { value: 'INACTIVE', label: 'Inactive' },
  ],
}

export function staffFromRow(r) {
  const d = staffDefaults(Boolean(r.provider))
  for (const key of Object.keys(d)) {
    if (r[key] !== undefined && r[key] !== null) d[key] = r[key]
  }
  d.provider = Boolean(r.provider)
  d._recordId = r.id // lets the invite box find this person's login or invite
  d.createLogin = false // means "send an invite now"; InviteBox shows who is already invited
  d.credentials = r.credentials || []
  if (d.provider) {
    d.category = 'Provider'
    d.accessRole = 'PROVIDER'
  }
  return d
}

/**
 * Emails the invite when "Invite to Utessa" was ticked, linked to the saved record.
 * The record is already saved, so a problem with the invite is a message, never a failed save.
 */
export async function inviteAfterSave(values, saved) {
  if (!values.createLogin) return null
  try {
    await team.invite({ email: saved.email, fullName: `${saved.firstName} ${saved.lastName}`.trim(), role: saved.accessRole || 'MEMBER', staffMemberId: saved.id })
    return { text: `Saved. An invite was sent to ${saved.email}. The link works for 7 days. You can resend it on the Team page.` }
  } catch (e) {
    return { error: true, text: `The record was saved, but the invite was not sent: ${e.message}` }
  }
}

/** canInvite: only people who manage the team see the invite box. */
export function staffSections({ providerMode = false, canInvite = false } = {}) {
  const jobFields = providerMode
    ? [
        {
          name: 'designation',
          label: 'Provider type *',
          type: 'select',
          required: true,
          options: [{ value: '', label: '—' }, ...PROVIDER_TYPES.map((d) => ({ value: d, label: d }))],
        },
        { name: 'jobTitle', label: 'Clinical title / display name *', required: true, placeholder: 'e.g. Cardiologist' },
        { name: 'department', label: 'Department / clinic *', required: true },
        { name: 'location', label: 'Primary location *', required: true },
        { name: 'managerName', label: 'Reports to' },
        { name: 'startDate', label: 'Credentialing / start date *', type: 'date', required: true, validate: (v) => joiningDateError(v, { required: true, label: 'Start date' }) },
        {
          name: 'employmentType',
          label: 'Employment type *',
          type: 'select',
          required: true,
          options: ['Full-time', 'Part-time', 'PRN / per diem', 'Contract', 'Locum'].map((v) => ({ value: v, label: v })),
        },
        { name: 'fte', label: 'FTE', validate: (v) => fteError(v) },
        { name: 'hoursPerWeek', label: 'Scheduled hours / week', validate: (v) => hoursError(v) },
        {
          name: 'status',
          label: 'Status *',
          type: 'select',
          required: true,
          options: [
            { value: 'ONBOARDING', label: 'Onboarding' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'SUSPENDED', label: 'Suspended' },
            { value: 'INACTIVE', label: 'Inactive' },
          ],
        },
        { name: 'createLogin', type: 'panel', render: (form) => createElement(InviteBox, form) },
      ]
    : [
        {
          name: 'designation',
          label: 'Designation (staff type) *',
          type: 'select',
          required: true,
          options: STAFF_DESIGNATIONS.map((d) => ({ value: d, label: d })),
        },
        { name: 'jobTitle', label: 'Job title on profile *', required: true },
        { name: 'department', label: 'Department *', required: true },
        { name: 'location', label: 'Primary location *', required: true },
        { name: 'managerName', label: 'Reports to' },
        { name: 'startDate', label: 'Joining date *', type: 'date', required: true, validate: (v) => joiningDateError(v, { required: true, label: 'Joining date' }) },
        {
          name: 'employmentType',
          label: 'Employment type *',
          type: 'select',
          required: true,
          options: ['Full-time', 'Part-time', 'PRN / per diem', 'Contract', 'Temporary'].map((v) => ({ value: v, label: v })),
        },
        { name: 'fte', label: 'FTE', validate: (v) => fteError(v) },
        { name: 'hoursPerWeek', label: 'Scheduled hours / week', validate: (v) => hoursError(v) },
        {
          name: 'shift',
          label: 'Shift',
          type: 'select',
          options: ['Day', 'Evening', 'Night', 'Rotating', 'Variable'].map((v) => ({ value: v, label: v })),
        },
        {
          name: 'workArrangement',
          label: 'Work arrangement',
          type: 'select',
          options: ['On-site', 'Hybrid', 'Remote'].map((v) => ({ value: v, label: v })),
        },
        {
          name: 'status',
          label: 'Status *',
          type: 'select',
          required: true,
          options: [
            { value: 'ONBOARDING', label: 'Onboarding' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'SUSPENDED', label: 'Suspended' },
            { value: 'INACTIVE', label: 'Inactive' },
          ],
        },
        {
          name: 'category',
          label: 'Category *',
          type: 'select',
          required: true,
          options: [
            'Administrative',
            'Clinical support',
            'Nursing',
            'Billing & revenue cycle',
            'Leadership',
            'Technologist',
            'Therapy',
            'Pharmacy',
          ].map((v) => ({ value: v, label: v })),
        },
        {
          name: 'accessRole',
          label: 'Access role *',
          type: 'select',
          required: true,
          options: [
            { value: 'FRONT', label: 'Front desk' },
            { value: 'CLINICAL', label: 'Clinical staff' },
            { value: 'BILLING', label: 'Billing' },
            { value: 'HR', label: 'HR' },
            { value: 'MANAGER', label: 'Office manager' },
            { value: 'OUTREACH', label: 'Outreach' },
            { value: 'ADMIN', label: 'Admin' },
            { value: 'MEMBER', label: 'Team member' },
          ],
        },
        { name: 'createLogin', type: 'panel', render: (form) => createElement(InviteBox, form) },
      ]

  const sections = [
    {
      title: '1 · Personal, address & emergency',
      hint: providerMode ? 'NPI, identity, home address, phones, and who to call in an emergency.' : 'Identity, home address, phones, and who to call in an emergency.',
      fields: [
        ...(providerMode ? [
          { name: 'npi', label: 'NPI *', required: true, full: true, npi: true },
          { name: '_npi_check', type: 'panel', render: (form) => createElement(ProviderLookUp, form) },
        ] : []),
        { name: '_h_personal', type: 'heading', label: 'Personal details' },
        { name: 'firstName', label: 'First name *', required: true, personName: true, autoComplete: 'given-name' },
        { name: 'middleName', label: 'Middle name' },
        { name: 'lastName', label: 'Last name *', required: true, personName: true, autoComplete: 'family-name' },
        { name: 'preferredName', label: 'Preferred name' },
        { name: 'dateOfBirth', label: 'Date of birth', type: 'date', validate: (v) => dateOfBirthError(v) },
        { name: 'languages', label: 'Languages spoken', placeholder: 'English, Spanish…' },
        { name: '_h_address', type: 'heading', label: 'Address and contact' },
        { name: 'street', label: 'Street address *', span2: true, required: true },
        { name: 'apt', label: 'Apt / suite' },
        { name: 'city', label: 'City *', required: true },
        {
          name: 'state',
          label: 'State *',
          type: 'select',
          required: true,
          options: [{ value: '', label: '—' }, ...[...US_STATES, 'Other'].map((s) => ({ value: s, label: s }))],
        },
        { name: 'zip', label: 'ZIP *', required: true, zip: true, validate: (v) => zipError(v, { required: true, label: 'ZIP' }) },
        { name: 'homePhone', label: 'Home phone', type: 'tel', validate: (v) => phoneError(v, { label: 'Home phone' }) },
        { name: 'mobilePhone', label: 'Mobile phone *', type: 'tel', required: true, validate: (v) => phoneError(v, { required: true, label: 'Mobile phone' }) },
        { name: 'workPhone', label: 'Work phone / ext.', type: 'tel', validate: (v) => phoneError(v, { label: 'Work phone', allowExtension: true }) },
        { name: 'personalEmail', label: 'Personal email', type: 'email', validate: (v) => emailError(v, { label: 'Personal email' }) },
        { name: 'email', label: 'Work email *', type: 'email', required: true, validate: (v) => emailError(v, { required: true, label: 'Work email' }) },
        { name: '_h_emergency', type: 'heading', label: 'Emergency contact' },
        { name: 'emergencyName', label: 'Name' },
        { name: 'emergencyRelationship', label: 'Relationship' },
        { name: 'emergencyPhone', label: 'Phone', type: 'tel', validate: (v) => phoneError(v, { label: 'Emergency phone' }) },
      ],
    },
    {
      title: providerMode ? '2 · Placement & credentials' : '2 · Job & employment',
      hint: providerMode
        ? 'Practice placement plus specialty, board and license details.'
        : 'Staff designation, employment, and access — providers are registered separately.',
      fields: providerMode
        ? [
            { name: '_h_job', type: 'heading', label: 'Practice placement' },
            ...jobFields,
            { name: '_h_credentials', type: 'heading', label: 'Specialty & credentials' },
            { name: 'specialty', label: 'Specialty *', required: true },
            { name: 'subspecialty', label: 'Subspecialty' },
            {
              name: 'boardStatus',
              label: 'Board status *',
              type: 'select',
              required: true,
              options: [
                { value: '', label: '—' },
                { value: 'Board certified', label: 'Board certified' },
                { value: 'Board eligible', label: 'Board eligible' },
                { value: 'Not applicable', label: 'Not applicable' },
              ],
            },
            { name: 'boardName', label: 'Certifying board' },
            { name: 'boardExpiresOn', label: 'Board certification expires', type: 'date', validate: (v) => expiryDateError(v, { label: 'Board certification expiry' }) },
            {
              name: 'populationFocus',
              label: 'Population focus *',
              type: 'select',
              required: true,
              options: [
                { value: '', label: '—' },
                { value: 'Adult', label: 'Adult' },
                { value: 'Pediatric', label: 'Pediatric' },
                { value: 'Both', label: 'Both' },
              ],
            },
            { name: 'supervisorName', label: 'Collaborating / supervising provider' },
            { name: 'caqhId', label: 'CAQH ID' },
            { name: 'taxonomyCode', label: 'Taxonomy code' },
            { name: 'deaNumber', label: 'DEA number', dea: true },
            { name: 'deaExpiresOn', label: 'DEA expires', type: 'date', validate: (v) => expiredCredentialError(v, 'DEA expiry', 'DEA registration has expired.') },
            {
              name: 'licenseType',
              label: 'Primary license type',
              type: 'select',
              options: [
                '',
                'State medical license',
                'APRN license',
                'PA license',
                'Dental license',
                'Other',
              ].map((v) => ({ value: v, label: v || '—' })),
            },
            { name: 'licenseNumber', label: 'Primary license number' },
            { name: 'licenseState', label: 'Primary license state', type: 'select', options: [{ value: '', label: '—' }, ...US_STATES.map((s) => ({ value: s, label: s }))] },
            { name: 'licenseExpiresOn', label: 'Primary license expires', type: 'date', validate: (v) => expiredCredentialError(v, 'License expiry', 'Primary license has expired.') },
          ]
        : [
            { name: '_h_job', type: 'heading', label: 'Job and employment' },
            ...jobFields,
            { name: '_h_license', type: 'heading', label: 'License (if applicable)' },
            { name: 'licenseType', label: 'License type', placeholder: 'e.g. RN, LPN, CMA' },
            { name: 'licenseNumber', label: 'License number' },
            { name: 'licenseState', label: 'License state', type: 'select', options: [{ value: '', label: '—' }, ...US_STATES.map((s) => ({ value: s, label: s }))] },
            { name: 'licenseExpiresOn', label: 'License expires', type: 'date', validate: (v) => expiryDateError(v, { label: 'License expiry' }) },
          ],
    },
    {
      title: '3 · Pay, separation & notes',
      hint: 'Compensation, evaluation plan, end-of-employment fields, and internal notes.',
      fields: [
        { name: '_h_pay', type: 'heading', label: 'Pay & evaluation' },
        {
          name: 'payType',
          label: 'Pay type *',
          type: 'select',
          required: true,
          options: ['Hourly', 'Salary', 'Contract', 'Stipend'].map((v) => ({ value: v, label: v })),
        },
        { name: 'payRate', label: 'Base pay / rate', validate: (v) => payError(v) },
        {
          name: 'payFrequency',
          label: 'Pay frequency',
          type: 'select',
          options: ['Weekly', 'Biweekly', 'Semimonthly', 'Monthly'].map((v) => ({ value: v, label: v })),
        },
        {
          name: 'evalPlan',
          label: 'Evaluation timeline *',
          type: 'select',
          required: true,
          options: [
            { value: '90-day', label: '90-day then annual' },
            { value: 'annual', label: 'Annual' },
            { value: 'semiannual', label: 'Semiannual' },
            { value: 'none', label: 'Not set' },
          ],
        },
        { name: '_h_separation', type: 'heading', label: 'Separation (if ending)' },
        { name: 'termDate', label: 'Termination / end date', type: 'date', validate: (v, values) => (v && values?.startDate && v <= values.startDate ? 'Termination date must be after the start date.' : '') },
        { name: 'lastDayWorked', label: 'Last day worked', type: 'date', validate: (v, values) => (v && values?.termDate && v > values.termDate ? 'Last day worked cannot be after the termination date.' : '') },
        {
          name: 'separationType',
          label: 'Separation type',
          type: 'select',
          options: [
            { value: '', label: '—' },
            { value: 'Resignation', label: 'Resignation' },
            { value: 'Termination', label: 'Termination' },
            { value: 'Retirement', label: 'Retirement' },
            { value: 'End of contract', label: 'End of contract' },
          ],
        },
        {
          name: 'rehireEligibility',
          label: 'Rehire eligibility',
          type: 'select',
          options: [
            { value: '', label: '—' },
            { value: 'Eligible', label: 'Eligible' },
            { value: 'Not eligible', label: 'Not eligible' },
            { value: 'Review required', label: 'Review required' },
          ],
        },
        { name: 'separationNotes', label: 'Separation notes (HR only)', type: 'textarea', full: true },
        { name: '_h_notes', type: 'heading', label: 'Notes' },
        { name: 'notes', label: 'Internal notes', type: 'textarea', full: true, rows: 4, maxLength: 4000 },
      ],
    },
  ]

  return canInvite ? sections : sections.map((s) => ({ ...s, fields: s.fields.filter((f) => f.name !== 'createLogin') }))
}

export function toStaffPayload(values, { forceProvider = false } = {}) {
  const dateKeys = [
    'dateOfBirth',
    'boardExpiresOn',
    'deaExpiresOn',
    'licenseExpiresOn',
    'startDate',
    'termDate',
    'lastDayWorked',
  ]
  const body = { ...values, provider: Boolean(forceProvider) }
  for (const key of dateKeys) {
    if (body[key] === '') body[key] = null
  }
  if (!Array.isArray(body.credentials)) body.credentials = []

  for (const key of Object.keys(body)) {
    if (key.startsWith('_')) delete body[key]
  }

  if (forceProvider) {
    body.provider = true
    body.category = 'Provider'
    body.accessRole = 'PROVIDER'
  } else {
    body.provider = false
    if (body.accessRole === 'PROVIDER' || body.accessRole === 'OWNER') {
      body.accessRole = 'MEMBER'
    }
    if (body.category === 'Provider') {
      body.category = 'Administrative'
    }
  }

  return body
}
