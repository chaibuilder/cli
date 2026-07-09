import { describe, expect, it } from 'vitest'
import { normalizeAppName, validateAppName } from '../../src/lib/app-name.js'

describe('normalizeAppName', () => {
  it('trims lowercases and kebabs spaces', () => {
    expect(normalizeAppName('  My Cool App  ')).toBe('my-cool-app')
  })

  it('strips invalid chars', () => {
    expect(normalizeAppName('Foo@Bar!')).toBe('foobar')
  })

  it('collapses hyphens and strips edges', () => {
    expect(normalizeAppName('--foo--bar--')).toBe('foo-bar')
  })
})

describe('validateAppName', () => {
  it('rejects empty', () => {
    expect(validateAppName('')).toBeTruthy()
    expect(validateAppName('   ')).toBeTruthy()
  })

  it('rejects path separators', () => {
    expect(validateAppName('foo/bar')).toBeTruthy()
    expect(validateAppName('foo\\bar')).toBeTruthy()
    expect(validateAppName('..')).toBeTruthy()
  })

  it('accepts kebab names', () => {
    expect(validateAppName('my-app')).toBeUndefined()
    expect(validateAppName('a')).toBeUndefined()
    expect(validateAppName('app_1')).toBeUndefined()
  })

  it('rejects leading/trailing hyphen', () => {
    expect(validateAppName('-bad')).toBeTruthy()
    expect(validateAppName('bad-')).toBeTruthy()
  })
})
