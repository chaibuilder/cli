import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import { runNewApp } from '../../src/commands/new-app-run.js'
import { parseEnv } from '../../src/lib/env-file.js'
import { createFakeFs, createFakePorts, createRecordingExec, createScriptedPrompts } from '../fakes.js'

let userRows: any[] = []
vi.mock('@libsql/client', () => ({
  createClient: () => ({
    execute: async (q: any) => {
      const sql = typeof q === 'string' ? q : q.sql
      if (/FROM users WHERE email/i.test(sql)) return { rows: userRows }
      if (/INSERT INTO apps \(/.test(sql)) return { rows: [{ id: 'app-xyz' }] }
      return { rows: [] }
    },
    close: () => {},
  }),
}))

// Deterministic package manager so the admin-runner exec key is stable.
vi.mock('../../src/lib/package-manager.js', async (orig) => ({
  ...(await orig<typeof import('../../src/lib/package-manager.js')>()),
  resolvePackageManagerForDir: async () => 'pnpm' as const,
}))

async function appFs(env = 'DATABASE_URL=file:./local.db\n') {
  const fs = createFakeFs('/app')
  await fs.writeFile('/app/.env', env)
  return fs
}

describe('runNewApp', () => {
  beforeEach(() => {
    userRows = []
  })

  it('reuses an existing user (no password prompt) and switches env to the new app', async () => {
    userRows = [{ id: 'user-1' }] // email already exists
    const fs = await appFs('DATABASE_URL=file:./local.db\nCHAIBUILDER_APP_KEY=old\n')
    const ports = createFakePorts({
      fs,
      prompts: createScriptedPrompts(['Store', 'admin@example.com']), // name, email — no password
    })
    await runNewApp(ports)
    const env = parseEnv(await fs.readFile('/app/.env'))
    expect(env.CHAIBUILDER_APP_KEY).toBe('app-xyz')

    const names = ports.telemetry.events.map((e) => e.event)
    expect(names).toContain('new:create_app:finish:success')
    expect(names).not.toContain('new:create_user:start') // existing user reused
    expect(names).toContain('new:done')
    expect(names).not.toContain('new:failed')
    expect(ports.telemetry.flushed).toBeGreaterThan(0)
    expect(JSON.stringify(ports.telemetry.events)).not.toMatch(/admin@example|password/)
  })

  it('creates a new user via the Payload admin-runner when the email is unknown', async () => {
    userRows = [] // not found → create
    const fs = await appFs()
    const exec = createRecordingExec({
      'pnpm exec tsx': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"userId":"user-2","created":true}}',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({
      fs,
      exec,
      prompts: createScriptedPrompts(['Store', 'new@example.com', 'password123']),
    })
    await runNewApp(ports)
    const env = parseEnv(await fs.readFile('/app/.env'))
    expect(env.CHAIBUILDER_APP_KEY).toBe('app-xyz')
    expect(exec.calls.some((c) => c.args.includes('create-user'))).toBe(true)

    const names = ports.telemetry.events.map((e) => e.event)
    expect(names).toContain('new:create_user:start')
    expect(names).toContain('new:create_user:finish:success')
    expect(names).toContain('new:create_app:finish:success')
  })

  it('errors when not run inside an app (no .env)', async () => {
    const fs = createFakeFs('/empty')
    const ports = createFakePorts({ fs, prompts: createScriptedPrompts([]) })
    await expect(runNewApp(ports)).rejects.toThrow(CliError)
  })
})
