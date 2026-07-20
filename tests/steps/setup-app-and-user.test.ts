import { describe, expect, it, vi } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { setupAppAndUser } from '../../src/steps/setup-app-and-user.js'
import { createFakeFs, createFakePorts, createScriptedPrompts } from '../fakes.js'

let clientRows: { id: string }[] = []
let closed = 0
const clientUrls: string[] = []

vi.mock('@libsql/client', () => ({
  createClient: (opts: { url: string }) => {
    clientUrls.push(opts.url)
    return {
      execute: async () => ({ rows: clientRows }),
      close: () => {
        closed += 1
      },
    }
  },
}))

const baseCtx: WizardState = {
  appName: 'app',
  appDir: '/work/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: 'file:./local.db',
}

describe('setupAppAndUser', () => {
  it('returns admin credentials and a token, closing the local connection', async () => {
    clientRows = []
    closed = 0
    clientUrls.length = 0
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/app/local.db', 'data')
    const ports = createFakePorts({
      fs,
      prompts: createScriptedPrompts(['admin@example.com', 'password123']),
    })

    const patch = await setupAppAndUser(baseCtx, ports)

    expect(patch.adminEmail).toBe('admin@example.com')
    expect(patch.adminPassword).toBe('password123')
    expect(patch.payloadToken).toMatch(/^[0-9a-f]{48}$/)
    // The pre-check connection must be released so finalize can reopen the file.
    expect(closed).toBe(1)
    // Resolves the file: url to an absolute path under the app dir.
    expect(clientUrls[0]?.replace(/\\/g, '/')).toContain('/work/app/local.db')
  })

  it('skips the local pre-check when the db file is missing', async () => {
    clientRows = []
    closed = 0
    clientUrls.length = 0
    const fs = createFakeFs('/work')
    // No local.db written.
    const ports = createFakePorts({
      fs,
      prompts: createScriptedPrompts(['admin@example.com', 'password123']),
    })

    const patch = await setupAppAndUser(baseCtx, ports)

    expect(patch.adminEmail).toBe('admin@example.com')
    // No client should have been created since url was blanked out.
    expect(clientUrls).toEqual([])
    expect(closed).toBe(0)
  })

  it('uses the remote url directly for a remote database', async () => {
    clientRows = [{ id: 'existing' }]
    closed = 0
    clientUrls.length = 0
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['admin@example.com', 'password123']),
    })

    await setupAppAndUser(
      { ...baseCtx, databaseUrl: 'libsql://my-db.turso.io', databaseAuthToken: 'tok' },
      ports,
    )

    expect(clientUrls).toEqual(['libsql://my-db.turso.io'])
    expect(closed).toBe(1)
  })

  it('throws when the email prompt is cancelled', async () => {
    clientRows = []
    // The cancel symbol bypasses validation and is caught by isCancel.
    const ports = createFakePorts({
      prompts: createScriptedPrompts([Symbol.for('clack.cancelled')]),
    })

    await expect(setupAppAndUser(baseCtx, ports)).rejects.toBeInstanceOf(CliError)
  })
})
