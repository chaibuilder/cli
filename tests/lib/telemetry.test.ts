import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTelemetry, errorDetails, redact, stepEvent, telemetryDisabled } from '../../src/lib/telemetry.js'

type Call = { url: string; body: any }

function stubFetch() {
  const calls: Call[] = []
  const fetchImpl = vi.fn(async (url: any, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) })
    return new Response(null, { status: 202 })
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}

describe('telemetry', () => {
  const savedEnv = { ...process.env }
  beforeEach(() => {
    delete process.env.DO_NOT_TRACK
    delete process.env.CHAIBUILDER_TELEMETRY_DISABLED
    delete process.env.CHAIBUILDER_TELEMETRY_URL
  })
  afterEach(() => {
    for (const k of Object.keys(process.env)) if (!(k in savedEnv)) delete process.env[k]
    Object.assign(process.env, savedEnv)
    vi.restoreAllMocks()
  })

  it('captures a step event with OS-only base props to the default endpoint', async () => {
    const { calls, fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '9.9.9', fetchImpl })
    t.capture(stepEvent('create', 'template_clone', 'start'), { template: 'x' })
    t.capture(stepEvent('create', 'template_clone', 'finish', 'success'))
    await t.flush()

    expect(calls).toHaveLength(2)
    expect(calls[0].url).toBe('https://chaibuilder.com/in/cli/track')
    expect(calls[0].body).toMatchObject({
      event: 'create:template_clone:start',
      cli_version: '9.9.9',
      os: process.platform,
      properties: { template: 'x' },
    })
    expect(calls[0].body.distinct_id).toBeTruthy()
    expect(calls[0].body.run_id).toBe(calls[0].body.distinct_id)
    expect(calls[0].body.distinct_id).toBe(calls[1].body.distinct_id) // stable within a run
    // OS only — no node version or CPU arch
    expect(calls[0].body).not.toHaveProperty('node')
    expect(calls[0].body).not.toHaveProperty('arch')
  })

  it('stepEvent builds colon-delimited names (start has no result)', () => {
    expect(stepEvent('create', 'template_clone', 'start')).toBe('create:template_clone:start')
    expect(stepEvent('create', 'db_migration', 'finish', 'success')).toBe('create:db_migration:finish:success')
    expect(stepEvent('create', 'db_migration', 'finish', 'error')).toBe('create:db_migration:finish:error')
  })

  it('errorDetails returns the class + a redacted message (no secrets)', () => {
    const err = new Error('connect failed for libsql://db.turso.io?authToken=abcdEFGH1234ijklMNOP5678 at /Users/me/app/x.ts')
    const d = errorDetails(err)
    expect(d.error_type).toBe('Error')
    const msg = String(d.error)
    expect(msg).not.toMatch(/turso\.io|authToken=abcd|\/Users\/me/)
    expect(msg).toMatch(/<url>|<path>|<token>/)
  })

  it('redact scrubs emails, urls, paths, and long tokens', () => {
    expect(redact('user admin@example.com failed')).toContain('<email>')
    expect(redact('open libsql://x.turso.io/db')).toContain('<url>')
    expect(redact('at /Users/me/project/file.ts:3')).toContain('<path>')
    expect(redact('key ABCDEFGHIJKLMNOPQRSTUVWX12')).toContain('<token>')
  })

  it('sends nothing when disabled via option', async () => {
    const { calls, fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl, disabled: true })
    t.capture('cli_started')
    await t.flush()
    expect(calls).toHaveLength(0)
  })

  it('honors DO_NOT_TRACK and CHAIBUILDER_TELEMETRY_DISABLED', () => {
    expect(telemetryDisabled()).toBe(false)
    process.env.DO_NOT_TRACK = '1'
    expect(telemetryDisabled()).toBe(true)
    delete process.env.DO_NOT_TRACK
    process.env.CHAIBUILDER_TELEMETRY_DISABLED = '1'
    expect(telemetryDisabled()).toBe(true)
  })

  it('respects CHAIBUILDER_TELEMETRY_URL override', async () => {
    process.env.CHAIBUILDER_TELEMETRY_URL = 'https://example.test/track'
    const { calls, fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl })
    t.capture('cli_started')
    await t.flush()
    expect(calls[0].url).toBe('https://example.test/track')
  })

  it('flush resolves within its timeout even if a send never completes', async () => {
    const fetchImpl = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch // hangs forever
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl })
    t.capture('cli_started')
    const start = Date.now()
    await t.flush(50)
    expect(Date.now() - start).toBeLessThan(1000)
  })

  it('never throws when fetch rejects, and flush still resolves', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down')
    }) as unknown as typeof fetch
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl })
    expect(() => t.capture('cli_started')).not.toThrow()
    await expect(t.flush()).resolves.toBeUndefined()
  })
})
