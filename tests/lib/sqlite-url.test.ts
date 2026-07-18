import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { dequoteUrl, localDbPath, validateLibsqlUrlShape } from '../../src/lib/sqlite-url.js'

describe('dequoteUrl', () => {
  it('trims and strips quotes', () => {
    expect(dequoteUrl('  "libsql://x"  ')).toBe('libsql://x')
    expect(dequoteUrl("'file:./local.db'")).toBe('file:./local.db')
  })
})

describe('localDbPath', () => {
  const join = (...parts: string[]) => path.join(...parts)

  it('resolves a file: url against the app dir', () => {
    expect(localDbPath('/work/app', 'file:./local.db', join)).toBe(path.join('/work/app', 'local.db'))
    expect(localDbPath('/work/app', 'file:local.db', join)).toBe(path.join('/work/app', 'local.db'))
    expect(localDbPath('/work/app', 'file:data/local.db', join)).toBe(path.join('/work/app', 'data/local.db'))
  })

  it('returns undefined for remote urls', () => {
    expect(localDbPath('/work/app', 'libsql://my-db.turso.io', join)).toBeUndefined()
    expect(localDbPath('/work/app', 'https://my-db.turso.io', join)).toBeUndefined()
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
