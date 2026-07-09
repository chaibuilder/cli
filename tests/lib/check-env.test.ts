import { describe, expect, it } from 'vitest'
import { evaluateEnv } from '../../src/lib/check-env.js'

describe('evaluateEnv', () => {
  it('ok when all required present', () => {
    const r = evaluateEnv({ A: '1', B: '2' }, ['A', 'B'])
    expect(r.ok).toBe(true)
    expect(r.missing).toEqual([])
    expect(r.empty).toEqual([])
  })

  it('detects missing and empty', () => {
    const r = evaluateEnv({ A: '', C: 'x' }, ['A', 'B'])
    expect(r.ok).toBe(false)
    expect(r.missing).toEqual(['B'])
    expect(r.empty).toEqual(['A'])
  })

  it('warn groups', () => {
    const r = evaluateEnv(
      { A: '1' },
      ['A'],
      { s3: ['BUCKET', 'KEY'], smtp: ['SMTP_HOST'] },
    )
    expect(r.ok).toBe(true)
    expect(r.warnings).toEqual([
      { group: 's3', missing: ['BUCKET', 'KEY'] },
      { group: 'smtp', missing: ['SMTP_HOST'] },
    ])
  })
})
