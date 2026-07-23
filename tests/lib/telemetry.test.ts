import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createTelemetry,
  errorCode,
  errorDetails,
  isCI,
  redact,
  resolveDistinctId,
  stepEvent,
  telemetryDebug,
  telemetryDisabled,
  trackStep,
} from '../../src/lib/telemetry.js'
import { drainQueue } from '../../src/lib/telemetry-queue.js'
import { createFakeTelemetry } from '../fakes.js'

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
    delete process.env.CHAIBUILDER_TELEMETRY_DEBUG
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
    expect(calls[0].url).toBe('https://www.chaibuilder.com/in/cli/track')
    expect(calls[0].body).toMatchObject({
      event: 'create:template_clone:start',
      cli_version: '9.9.9',
      os: process.platform,
      properties: { template: 'x' },
    })
    expect(calls[0].body.distinct_id).toBeTruthy()
    expect(calls[0].body.run_id).toBeTruthy()
    expect(calls[0].body.run_id).not.toBe(calls[0].body.distinct_id) // persistent id vs per-run id
    expect(calls[0].body.distinct_id).toBe(calls[1].body.distinct_id) // stable within a run
    expect(calls[0].body.run_id).toBe(calls[1].body.run_id) // stable within a run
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

  it('redact scrubs credentials, bearer tokens, prefixed keys, and more URL schemes', () => {
    expect(redact('PAYLOAD_SECRET=super-secret-value')).not.toContain('super-secret-value')
    expect(redact('password: hunter2xyz')).not.toContain('hunter2xyz')
    expect(redact('Authorization: Bearer abc.def.ghijkl')).not.toContain('abc.def.ghijkl')
    expect(redact('using ghp_ABCDEFGHIJKLMNOP1234')).toContain('<token>')
    expect(redact('key sk-live-abcdEFGH1234')).toContain('<token>')
    expect(redact('id AKIAIOSFODNN7EXAMPLE denied')).toContain('<token>')
    expect(redact('mongodb+srv://u:p@cluster0.mongodb.net/db')).toContain('<url>')
  })

  it('redact leaves benign text intact', () => {
    expect(redact('migration failed on table users')).toBe('migration failed on table users')
    expect(redact('exit code 1 while running install')).toBe('exit code 1 while running install')
  })

  it('redact never leaks embedded secrets (fuzz)', () => {
    const secrets = ['ghp_' + 'a'.repeat(30), 'sk-live-' + 'b'.repeat(24), 'AKIA' + 'C'.repeat(16), 'x'.repeat(40)]
    const templates = [
      (s: string) => `connect failed authToken=${s} at /home/u/app.ts`,
      (s: string) => `error: password=${s};`,
      (s: string) => `open libsql://db.turso.io?token=${s}`,
      (s: string) => `Bearer ${s} was rejected`,
    ]
    for (const s of secrets) {
      for (const t of templates) {
        expect(redact(t(s))).not.toContain(s)
      }
    }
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

  it('telemetryDebug reflects CHAIBUILDER_TELEMETRY_DEBUG', () => {
    expect(telemetryDebug()).toBe(false)
    process.env.CHAIBUILDER_TELEMETRY_DEBUG = '1'
    expect(telemetryDebug()).toBe(true)
  })

  it('echoes events to stderr in debug mode', async () => {
    process.env.CHAIBUILDER_TELEMETRY_DEBUG = '1'
    const writes: string[] = []
    const spy = vi.spyOn(process.stderr, 'write').mockImplementation(((s: any) => {
      writes.push(String(s))
      return true
    }) as any)
    const { fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl })
    t.capture('create:setup:start', { template: 'x' })
    await t.flush()
    spy.mockRestore()
    expect(writes.some((w) => w.includes('[telemetry]') && w.includes('create:setup:start'))).toBe(true)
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

  it('queues a failed send and resends it on the next init', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'chai-tq-')), 'queue.jsonl')
    // run 1: fetch always fails → the event is queued
    const failing = vi.fn(async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    const t1 = createTelemetry({ cliVersion: '1.0.0', fetchImpl: failing, queueFile: file, disabled: false })
    t1.capture('create:setup:start')
    await t1.flush()
    expect(failing).toHaveBeenCalledTimes(1)

    // run 2: fetch succeeds → the queued event is drained and resent
    const ok = stubFetch()
    const t2 = createTelemetry({ cliVersion: '1.0.0', fetchImpl: ok.fetchImpl, queueFile: file, disabled: false })
    await t2.flush()
    expect(ok.calls.some((c) => c.body.event === 'create:setup:start')).toBe(true)
  })

  it('does not touch the queue when no queueFile is given', async () => {
    const failing = vi.fn(async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl: failing, disabled: false })
    t.capture('x')
    await expect(t.flush()).resolves.toBeUndefined() // no throw, no queue side effects
  })

  it('does not re-queue permanent (4xx) failures', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'chai-tq4-')), 'queue.jsonl')
    const fetch400 = vi.fn(async () => new Response(null, { status: 400 })) as unknown as typeof fetch
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl: fetch400, queueFile: file, disabled: false })
    t.capture('x')
    await t.flush()
    expect(drainQueue(file)).toEqual([]) // 4xx is permanent — not retried
  })

  it('queues already-redacted bodies (no secret leak into the retry file)', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'chai-tqr-')), 'queue.jsonl')
    const failing = vi.fn(async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl: failing, queueFile: file, disabled: false })
    t.capture('create:db_migration:finish:error', errorDetails(new Error('boom password=hunter2secret')))
    await t.flush()
    const queued = drainQueue(file).join('\n')
    expect(queued).not.toContain('hunter2secret')
    expect(queued).toContain('<redacted>')
  })

  it('uses the provided persistent distinctId with a separate run_id', async () => {
    const { calls, fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl, distinctId: 'persist-123' })
    t.capture('x')
    await t.flush()
    expect(calls[0].body.distinct_id).toBe('persist-123')
    expect(calls[0].body.run_id).toBeTruthy()
    expect(calls[0].body.run_id).not.toBe('persist-123')
  })

  it('adds is_ci to every event’s properties', async () => {
    const { calls, fetchImpl } = stubFetch()
    const t = createTelemetry({ cliVersion: '1.0.0', fetchImpl })
    t.capture('x', { template: 'y' })
    await t.flush()
    expect(typeof calls[0].body.properties.is_ci).toBe('boolean')
    expect(calls[0].body.properties.template).toBe('y')
  })

  it('isCI reflects known CI env vars', () => {
    const keys = ['CI', 'CONTINUOUS_INTEGRATION', 'GITHUB_ACTIONS', 'GITLAB_CI', 'CIRCLECI', 'TRAVIS', 'BUILDKITE', 'TF_BUILD', 'JENKINS_URL']
    const saved = keys.map((k) => [k, process.env[k]] as const)
    for (const k of keys) delete process.env[k]
    expect(isCI()).toBe(false)
    process.env.GITHUB_ACTIONS = 'true'
    expect(isCI()).toBe(true)
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  it('errorCode maps steps to stable enums', () => {
    expect(errorCode('db_migration')).toBe('MIGRATION_FAILED')
    expect(errorCode('template_clone')).toBe('TEMPLATE_DOWNLOAD_FAILED')
    expect(errorCode('install_deps')).toBe('INSTALL_DEPS_FAILED')
  })

  it('trackStep records duration_ms on success and code+duration on error', async () => {
    const t = createFakeTelemetry()
    await trackStep(t, 'new', 'create_app', async () => 'ok')
    const ok = t.events.find((e) => e.event === 'new:create_app:finish:success')!
    expect(typeof ok.properties.duration_ms).toBe('number')

    await expect(
      trackStep(t, 'create', 'db_migration', async () => {
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    const err = t.events.find((e) => e.event === 'create:db_migration:finish:error')!
    expect(err.properties.code).toBe('MIGRATION_FAILED')
    expect(typeof err.properties.duration_ms).toBe('number')
  })
})

describe('resolveDistinctId', () => {
  it('creates an id once, persists it, and reuses it', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'chai-id-')), 'id')
    const first = resolveDistinctId(file)
    expect(first.length).toBeGreaterThan(8)
    expect(readFileSync(file, 'utf8').trim()).toBe(first)
    expect(resolveDistinctId(file)).toBe(first) // reused, not regenerated
  })

  it('returns an id (best-effort) even when the path is unwritable', () => {
    const blocker = join(mkdtempSync(join(tmpdir(), 'chai-id-')), 'blocker')
    writeFileSync(blocker, 'x')
    // parent of the id file is a regular file → read and mkdir/write both fail
    expect(resolveDistinctId(join(blocker, 'id'))).toBeTruthy()
  })
})
