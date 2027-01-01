import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  composeFullName,
  fullNameError,
  normalizePersonName,
  personNameError,
  splitFullName,
  validatePersonName,
} from './personName.js'

describe('normalizePersonName', () => {
  it('trims and collapses spaces without changing capitalization', () => {
    assert.equal(normalizePersonName('  McDonald  '), 'McDonald')
    assert.equal(normalizePersonName("  O'Connor   de  Silva "), "O'Connor de Silva")
    assert.equal(normalizePersonName('de Silva'), 'de Silva')
  })
})

describe('personNameError', () => {
  const valid = [
    'Ada',
    'McDonald',
    "O'Connor",
    'de Silva',
    'Anne-Marie',
    'José',
    'J.',
    'J. R.',
    'St. John',
    '李',
    'Mary Jane',
  ]

  for (const name of valid) {
    it(`accepts ${name}`, () => {
      assert.equal(personNameError(name, { label: 'First name' }), '')
      assert.equal(validatePersonName(name), true)
    })
  }

  it('requires a value when the field is required', () => {
    assert.equal(personNameError('   ', { label: 'First name' }), 'First name is required.')
    assert.equal(personNameError('', { required: false, label: 'Last name' }), '')
  })

  it('rejects names longer than 50 characters', () => {
    assert.equal(personNameError('A'.repeat(51), { label: 'First name' }), 'First name must be 50 characters or fewer.')
    assert.equal(personNameError('A'.repeat(50), { label: 'First name' }), '')
  })

  it('rejects numbers, emojis, unsupported symbols, and control characters', () => {
    assert.match(personNameError('Ada1', { label: 'First name' }), /letters/)
    assert.match(personNameError('Ada😀', { label: 'First name' }), /letters/)
    assert.match(personNameError('Ada@Lovelace', { label: 'First name' }), /letters/)
    assert.equal(personNameError('Ada\u0007', { label: 'First name' }), 'First name cannot include control characters.')
  })

  it('rejects punctuation at the start, trailing hyphen or apostrophe, and repeated punctuation', () => {
    assert.equal(personNameError('-Ada', { label: 'First name' }), 'First name must start with a letter.')
    assert.equal(personNameError("Ada-", { label: 'First name' }), 'First name cannot end with a hyphen or apostrophe.')
    assert.equal(personNameError("Ada'", { label: 'First name' }), 'First name cannot end with a hyphen or apostrophe.')
    assert.equal(personNameError('Anne--Marie', { label: 'First name' }), 'First name cannot include repeated punctuation.')
    assert.equal(personNameError("O''Connor", { label: 'First name' }), 'First name cannot include repeated punctuation.')
  })
})

describe('full names', () => {
  it('splits a single legal name and a two-part name', () => {
    assert.deepEqual(splitFullName('Madonna'), { firstName: 'Madonna', lastName: '' })
    assert.deepEqual(splitFullName('  Ada   Lovelace '), { firstName: 'Ada', lastName: 'Lovelace' })
    assert.equal(composeFullName(' Ada ', ' Lovelace '), 'Ada Lovelace')
    assert.equal(composeFullName('Madonna', ''), 'Madonna')
  })

  it('accepts titled and single legal names, and rejects invalid parts', () => {
    assert.equal(fullNameError('Dr. Ada Nguyen'), '')
    assert.equal(fullNameError('Madonna'), '')
    assert.match(fullNameError('Ada 1'), /Last name/)
    assert.equal(fullNameError(''), 'Name is required.')
  })
})
