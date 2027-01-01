import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  dateOfBirthError, emailError, fteError, hoursError, joiningDateError, payError, phoneError, zipError,
} from './contact.js'

describe('zipError', () => {
  it('accepts 5-digit and ZIP+4 values', () => {
    assert.equal(zipError('75001'), '')
    assert.equal(zipError('75001-1234'), '')
  })
  it('rejects letters and short values', () => {
    assert.match(zipError('12ab'), /5 digits/)
    assert.match(zipError('1234'), /5 digits/)
  })
})

describe('phoneError', () => {
  it('accepts a 10-digit US number with punctuation', () => {
    assert.equal(phoneError('(555) 123-4567'), '')
    assert.equal(phoneError('5551234567'), '')
  })
  it('rejects letters and short values', () => {
    assert.match(phoneError('abc12'), /10 digits/)
    assert.match(phoneError('abcdef'), /10 digits/)
  })
})

describe('emailError', () => {
  it('rejects a value without @', () => {
    assert.equal(emailError('not-an-email'), 'Email is not valid.')
  })
})

describe('dateOfBirthError', () => {
  it('rejects a future date', () => {
    assert.equal(dateOfBirthError('2031-01-01'), 'Date of birth cannot be in the future.')
  })
})

describe('staff numbers and dates', () => {
  it('rejects negative FTE, pay and unrealistic hours or joining dates', () => {
    assert.equal(fteError('-5'), 'FTE cannot be negative.')
    assert.equal(hoursError('200'), 'Scheduled hours / week cannot be more than 80.')
    assert.equal(payError('-100'), 'Base pay / rate cannot be negative.')
    assert.match(joiningDateError('1900-01-01'), /1950/)
  })
})
