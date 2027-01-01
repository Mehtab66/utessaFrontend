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
export function formFieldError(field, raw) {
  if (!field || field.type === 'checkbox' || field.type === 'heading' || field.type === 'panel') return ''
  const value = raw == null ? '' : String(raw)
  const empty = value.trim() === ''
  const label = String(field.label || field.name || 'This field').replace(' *', '')
  if (empty) return ''
  if (typeof field.validate === 'function') return field.validate(raw) || ''
  if (field.type === 'email') return emailError(value, { label })
  if (field.type === 'tel' || field.phone) {
    return phoneError(value, { label, allowExtension: /work phone/i.test(label) })
  }
  if (field.zip || field.name === 'zip') return zipError(value, { label })
  if (field.name === 'dateOfBirth') return dateOfBirthError(value, { label })
  if (field.maxLength && value.length > field.maxLength) {
    return `${label} can be at most ${field.maxLength} characters.`
  }
  return ''
}
