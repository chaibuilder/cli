import { describe, expect, it } from 'vitest'
import { dequoteUrl, validateLibsqlUrlShape } from '../../src/lib/sqlite-url.js'

describe('dequoteUrl', () => {
  it('trims and strips quotes', () => {
    expect(dequoteUrl('  "libsql://x"  ')).toBe('libsql://x')
    expect(dequoteUrl("'file:./local.db'")).toBe('file:./local.db')
  })
})

describe('validateLibsqlUrlShape', () => {
  it('accepts libsql/https/file urls', () => {
    expect(validateLibsqlUrlShape('libsql://my-db.turso.io')).toBeUndefined()
    expect(validateLibsqlUrlShape('https://my-db.turso.io')).toBeUndefined()
    expect(validateLibsqlUrlShape('file:./local.db')).toBeUndefined()
  })

  it('rejects empty', () => {
    expect(validateLibsqlUrlShape('   ')).toBeTruthy()
  })

  it('rejects bad scheme', () => {
    expect(validateLibsqlUrlShape('mysql://localhost/db')).toBeTruthy()
  })

  it('rejects missing host', () => {
    expect(validateLibsqlUrlShape('libsql://')).toBeTruthy()
  })
})
