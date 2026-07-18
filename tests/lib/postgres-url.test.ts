import { describe, expect, it } from 'vitest'
import { validatePostgresUrlShape } from '../../src/lib/postgres-url.js'

describe('validatePostgresUrlShape', () => {
  it('accepts postgres/postgresql urls', () => {
    expect(validatePostgresUrlShape('postgres://user:pass@host:5432/db')).toBeUndefined()
    expect(validatePostgresUrlShape('postgresql://user@host/db')).toBeUndefined()
  })

  it('rejects empty', () => {
    expect(validatePostgresUrlShape('   ')).toBeTruthy()
  })

  it('rejects bad scheme', () => {
    expect(validatePostgresUrlShape('mysql://localhost/db')).toBeTruthy()
    expect(validatePostgresUrlShape('libsql://my-db.turso.io')).toBeTruthy()
  })

  it('rejects missing host', () => {
    expect(validatePostgresUrlShape('postgres://')).toBeTruthy()
  })
})
