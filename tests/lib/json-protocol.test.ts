import { describe, expect, it } from 'vitest'
import { extractJsonProtocol } from '../../src/lib/json-protocol.js'

describe('extractJsonProtocol', () => {
  it('parses last matching line', () => {
    const stdout = 'noise\nCHAI_JSON:{"ok":true,"data":{"id":1}}\n'
    expect(extractJsonProtocol(stdout)).toEqual({ ok: true, data: { id: 1 } })
  })

  it('returns error payload', () => {
    const stdout = 'CHAI_JSON:{"ok":false,"error":"nope","code":"E"}'
    expect(extractJsonProtocol(stdout)).toEqual({ ok: false, error: 'nope', code: 'E' })
  })

  it('missing prefix', () => {
    expect(extractJsonProtocol('hello')).toEqual({
      ok: false,
      error: 'Missing CHAI_JSON output',
    })
  })

  it('malformed json', () => {
    expect(extractJsonProtocol('CHAI_JSON:{bad')).toEqual({
      ok: false,
      error: 'Malformed CHAI_JSON payload',
    })
  })

  it('missing ok field', () => {
    expect(extractJsonProtocol('CHAI_JSON:{"data":1}')).toEqual({
      ok: false,
      error: 'CHAI_JSON payload missing ok field',
    })
  })
})
