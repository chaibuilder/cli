import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTelemetry, telemetryDisabled } from '../../src/lib/telemetry.js'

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
    process.env = { ...savedEnv }
    vi.restoreAllMocks()
  })

  it('captures an event with base props + properties to the default endpoint', async () => {
    const { calls, fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '9.9.9', fetchImpl })
    t.capture('cli_started')
    t.capture('cli_step', { step: 'installDeps', ok: true })
    await t.flush()

    expect(calls).toHaveLength(2)
    expect(calls[0].url).toBe('https://chaibuilder.com/in/cli/track')
    expect(calls[0].body).toMatchObject({ event: 'cli_started', cli_version: '9.9.9' })
    expect(calls[0].body.distinct_id).toBeTruthy()
    expect(calls[0].body.run_id).toBe(calls[0].body.distinct_id)
    expect(calls[0].body.distinct_id).toBe(calls[1].body.distinct_id) // stable within a run
    expect(calls[1].body).toMatchObject({
      event: 'cli_step',
      properties: { step: 'installDeps', ok: true },
    })
  })

  it('never sends the app name, urls, tokens, or emails (caller-controlled, but base is clean)', async () => {
    const { calls, fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl })
    t.capture('cli_completed', { db: 'local' })
    await t.flush()
    const serialized = JSON.stringify(calls[0].body)
    expect(serialized).not.toMatch(/password|adminEmail|databaseAuthToken|appName/i)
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
