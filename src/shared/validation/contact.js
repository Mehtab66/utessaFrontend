/** Shared ZIP, phone, email, date, FTE, hours and pay checks for forms. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ZIP = /^\d{5}(-\d{4})?$/

export function digitsOnly(value) {
  return String(value ?? '').replace(/\D/g, '')
}

export function zipError(value, { required = false, label = 'ZIP' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (!ZIP.test(raw)) return `${label} must be 5 digits, or 5 digits plus 4 (12345 or 12345-6789).`
  return ''
}

export function phoneError(value, { required = false, label = 'Phone', allowExtension = false } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (/[A-Za-z]/.test(raw)) return `Enter a valid ${label.toLowerCase()} with 10 digits.`
  let digits = digitsOnly(raw)
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  if (allowExtension) {
    if (digits.length < 10) return `Enter a valid ${label.toLowerCase()} with 10 digits.`
    return ''
  }
  if (digits.length !== 10) return `Enter a valid ${label.toLowerCase()} with 10 digits.`
  return ''
}

export function emailError(value, { required = false, label = 'Email' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (!EMAIL.test(raw)) return `${label} is not valid.`
  return ''
}

function parseDay(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const d = new Date(`${raw.slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

function today() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export function dateOfBirthError(value, { label = 'Date of birth' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const d = parseDay(raw)
  if (!d) return `${label} is not a valid date.`
  if (d > today()) return `${label} cannot be in the future.`
  if (d.getFullYear() < 1900) return `${label} must be in 1900 or later.`
  const oldest = today()
  oldest.setFullYear(oldest.getFullYear() - 120)
  if (d < oldest) return `${label} cannot be more than 120 years ago.`
  return ''
}

const STATES = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '))

export function stateError(value, { required = false, label = 'State' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (!STATES.has(raw.toUpperCase())) return 'Choose a state from the list.'
  return ''
}

export function npiError(value, { required = false, label = 'NPI' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (!/^[12]\d{9}$/.test(raw) || !validNpi(raw)) return 'The NPI is not valid.'
  return ''
}

/** The last digit of an NPI is a check digit (Luhn, with 80840 in front). */
export function validNpi(npi) {
  if (!/^[12]\d{9}$/.test(npi)) return false
  const sum = [...npi].reverse().reduce((s, c, i) => { const d = Number(c) * (i % 2 ? 2 : 1); return s + (d > 9 ? d - 9 : d) }, 24)
  return sum % 10 === 0
}

export function deaError(value, { required = false, label = 'DEA number' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (!/^[A-Za-z]{2}\d{7}$/.test(raw)) return `${label} must be 2 letters followed by 7 digits.`
  return ''
}

export function icd10Error(value, { required = false, label = 'Diagnosis (ICD-10)' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  for (const part of raw.split(/[,;\s]+/).filter(Boolean)) {
    if (!/^[A-TV-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$/i.test(part)) {
      return `${label} must be a valid ICD-10 code, such as M54.5.`
    }
  }
  return ''
}

export function mrnError(value, { required = false, label = 'MRN' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (raw.length > 100) return 'MRN can be at most 100 characters.'
  if (!/^[A-Za-z0-9-]+$/.test(raw)) return 'MRN can only contain letters, digits and dashes.'
  return ''
}

export function taxIdError(value, { required = false, label = 'Tax ID' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  const digits = raw.replace(/[-\s]/g, '')
  if (!/^\d{9}$/.test(digits)) return `${label} must be 9 digits.`
  return ''
}

export function ipError(value, { required = false, label = 'IP address' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  const parts = raw.split('.')
  if (parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) return ''
  return `Enter a valid ${label.toLowerCase()}, such as 192.168.1.10.`
}

export function websiteError(value, { required = false, label = 'Website' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  if (!/^(https?:\/\/)?([A-Za-z0-9-]+\.)+[A-Za-z]{2,}(\/.*)?$/.test(raw)) {
    return 'Enter a valid website, such as https://example.com.'
  }
  return ''
}

export function notPastDateError(value, { label = 'Date' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const d = parseDay(raw)
  if (!d) return `${label} is not a valid date.`
  if (d < today()) return `${label} cannot be in the past.`
  return ''
}

export function notFutureDateError(value, { label = 'Date' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const d = parseDay(raw)
  if (!d) return `${label} is not a valid date.`
  if (d > today()) return `${label} cannot be in the future.`
  return ''
}

export function joiningDateError(value, { required = false, label = 'Joining date' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return required ? `${label} is required.` : ''
  const d = parseDay(raw)
  if (!d) return `${label} is not a valid date.`
  if (d.getFullYear() < 1950) return `${label} must be in 1950 or later.`
  const latest = today()
  latest.setFullYear(latest.getFullYear() + 2)
  if (d > latest) return `${label} cannot be more than 2 years from today.`
  return ''
}

export function expiryDateError(value, { label = 'Expiration date' } = {}) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const d = parseDay(raw)
  if (!d) return `${label} is not a valid date.`
  if (d.getFullYear() < 1950 || d.getFullYear() > 2100) return `${label} must be between 1950 and 2100.`
  return ''
}

function numberValue(value) {
  const raw = String(value ?? '').trim().replace(/[$,]/g, '')
  if (!raw) return { empty: true, n: null }
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return { empty: false, n: NaN }
  return { empty: false, n: Number(raw) }
}

export function fteError(value, { label = 'FTE' } = {}) {
  const { empty, n } = numberValue(value)
  if (empty) return ''
  if (!Number.isFinite(n)) return `${label} must be a number.`
  if (n < 0) return `${label} cannot be negative.`
  if (n > 2) return `${label} cannot be more than 2.`
  return ''
}

export function hoursError(value, { label = 'Scheduled hours / week' } = {}) {
  const { empty, n } = numberValue(value)
  if (empty) return ''
  if (!Number.isFinite(n)) return `${label} must be a number.`
  if (n < 0) return `${label} cannot be negative.`
  if (n > 80) return `${label} cannot be more than 80.`
  return ''
}

export function payError(value, { label = 'Base pay / rate' } = {}) {
  const { empty, n } = numberValue(value)
  if (empty) return ''
  if (!Number.isFinite(n)) return `${label} must be a number.`
  if (n < 0) return `${label} cannot be negative.`
  return ''
}

/** Format error for a form field, or '' when the value is acceptable. Required-empty is left to the caller. */
export function formFieldError(field, raw, values) {
  if (!field || field.type === 'checkbox' || field.type === 'heading' || field.type === 'panel') return ''
  const value = raw == null ? '' : String(raw)
  const empty = value.trim() === ''
  const label = String(field.label || field.name || 'This field').replace(' *', '')
  if (empty) return ''
  if (typeof field.validate === 'function') return field.validate(raw, values) || ''
  if (field.type === 'email') return emailError(value, { label })
  if (field.type === 'tel' || field.phone) {
    return phoneError(value, { label, allowExtension: /work phone/i.test(label) })
  }
  if (field.zip || field.name === 'zip' || /zip$/i.test(field.name || '')) return zipError(value, { label })
  if (field.taxId || field.name === 'taxId') return taxIdError(value, { label })
  if (field.ip || field.name === 'itIp') return ipError(value, { label })
  if (field.name === 'dateOfBirth') return dateOfBirthError(value, { label })
  if (field.state || field.name === 'state') return stateError(value, { label })
  if (field.npi || field.name === 'npi') return npiError(value, { label })
  if (field.dea || field.name === 'deaNumber') return deaError(value, { label })
  if (field.mrn || field.name === 'mrn') return mrnError(value, { label })
  if (field.website || field.name === 'website') return websiteError(value, { label })
  if (field.maxLength && value.length > field.maxLength) {
    return `${label} can be at most ${field.maxLength} characters.`
  }
  if (field.type === 'number') {
    const n = Number(value)
    if (!Number.isFinite(n)) return `${label} must be a number.`
    if (field.min != null && n < Number(field.min)) {
      return field.minMessage || `${label} must be at least ${field.min}.`
    }
    if (field.max != null && n > Number(field.max)) {
      return field.maxMessage || `${label} cannot be more than ${field.max}.`
    }
  }
  return ''
}
