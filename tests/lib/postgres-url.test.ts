import { describe, expect, it } from 'vitest'
import { dequoteUrl, validatePostgresUrlShape } from '../../src/lib/postgres-url.js'

describe('dequoteUrl', () => {
  it('trims and strips quotes', () => {
    expect(dequoteUrl('  "postgres://x"  ')).toBe('postgres://x')
    expect(dequoteUrl("'postgresql://x'")).toBe('postgresql://x')
  })
})

describe('validatePostgresUrlShape', () => {
  it('accepts valid urls', () => {
    expect(validatePostgresUrlShape('postgres://u:p@localhost:5432/db')).toBeUndefined()
    expect(validatePostgresUrlShape('postgresql://localhost/db')).toBeUndefined()
  })

  it('rejects bad scheme', () => {
    expect(validatePostgresUrlShape('mysql://localhost/db')).toBeTruthy()
  })

  it('rejects missing host', () => {
    expect(validatePostgresUrlShape('postgres:///db')).toBeTruthy()
  })

  it('rejects unparseable', () => {
    expect(validatePostgresUrlShape('postgres://[bad')).toBeTruthy()
  })
})
