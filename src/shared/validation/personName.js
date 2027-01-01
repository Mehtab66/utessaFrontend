/** Shared first-name and last-name rules for create, edit, registration, and onboarding. */

export const PERSON_NAME_MAX = 50

const CONTROL = /[\u0000-\u001F\u007F]/
const WHITESPACE = /[\s\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+/g
const ALLOWED = /^[\p{L} .'\u2019-]+$/u
const REPEATED_PUNCT = /[.'\u2019-]{2}/
const PUNCT_AFTER_SPACE = / [.'\u2019-]/
const HYPHEN_OR_APOSTROPHE_BEFORE_SPACE = /['\u2019-] /
const TRAILING_HYPHEN_OR_APOSTROPHE = /[-'\u2019]$/
const HYPHEN_OR_APOSTROPHE_NOT_BEFORE_LETTER = /['\u2019-](?!\p{L})/u

export function normalizePersonName(value) {
  return String(value ?? '').replace(WHITESPACE, ' ').trim()
}

export function personNameError(value, { required = true, label = 'Name' } = {}) {
  const raw = String(value ?? '')
  if (CONTROL.test(raw.replace(/[\t\n\r]/g, ''))) {
    return `${label} cannot include control characters.`
  }
  const name = normalizePersonName(raw)
  if (!name) return required ? `${label} is required.` : ''
  if (name.length > PERSON_NAME_MAX) return `${label} must be ${PERSON_NAME_MAX} characters or fewer.`
  if (!/^\p{L}/u.test(name)) return `${label} must start with a letter.`
  if (TRAILING_HYPHEN_OR_APOSTROPHE.test(name)) return `${label} cannot end with a hyphen or apostrophe.`
  if (!ALLOWED.test(name)) {
    return `${label} can include letters, spaces, hyphens, apostrophes, and periods.`
  }
  if (REPEATED_PUNCT.test(name)) return `${label} cannot include repeated punctuation.`
  if (PUNCT_AFTER_SPACE.test(name) || HYPHEN_OR_APOSTROPHE_BEFORE_SPACE.test(name) || HYPHEN_OR_APOSTROPHE_NOT_BEFORE_LETTER.test(name)) {
    return `${label} can include letters, spaces, hyphens, apostrophes, and periods.`
  }
  return ''
}

export function validatePersonName(value, options) {
  return personNameError(value, options) === ''
}

export function splitFullName(value) {
  const full = normalizePersonName(value)
  if (!full) return { firstName: '', lastName: '' }
  const space = full.indexOf(' ')
  if (space < 0) return { firstName: full, lastName: '' }
  return { firstName: full.slice(0, space), lastName: full.slice(space + 1) }
}

export function fullNameError(value, { required = true, label = 'Name' } = {}) {
  const raw = String(value ?? '')
  if (CONTROL.test(raw.replace(/[\t\n\r]/g, ''))) {
    return `${label} cannot include control characters.`
  }
  const full = normalizePersonName(raw)
  if (!full) return required ? `${label} is required.` : ''
  const { firstName, lastName } = splitFullName(full)
  return personNameError(firstName, { required: true, label: 'First name' })
    || personNameError(lastName, { required: false, label: 'Last name' })
}

export function composeFullName(firstName, lastName) {
  return [normalizePersonName(firstName), normalizePersonName(lastName)].filter(Boolean).join(' ')
}
