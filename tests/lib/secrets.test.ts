import { describe, expect, it } from 'vitest'
import { generatePayloadSecret } from '../../src/lib/secrets.js'

describe('generatePayloadSecret', () => {
  it('returns 64 hex chars from 32 bytes', () => {
    const secret = generatePayloadSecret((n) => Buffer.alloc(n, 0x0f))
    expect(secret).toHaveLength(64)
    expect(secret).toMatch(/^[0-9a-f]+$/)
    expect(secret).toBe('0f'.repeat(32))
  })
})
