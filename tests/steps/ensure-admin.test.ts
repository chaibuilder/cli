import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { ensureAdmin } from '../../src/steps/ensure-admin.js'
import {
  createFakePorts,
  createRecordingExec,
  createScriptedPrompts,
} from '../fakes.js'

const ctx: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('ensureAdmin', () => {
  it('reuses existing admin', async () => {
    const exec = createRecordingExec({
      'pnpm exec tsx .chaibuilder-admin-runner.ts --op check': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"exists":true,"userId":"u1","email":"a@b.com"}}',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({ exec })
    const patch = await ensureAdmin(ctx, ports)
    expect(patch).toEqual({ adminUserId: 'u1', adminEmail: 'a@b.com' })
  })

  it('creates admin when missing', async () => {
    const exec = createRecordingExec({
      'pnpm exec tsx .chaibuilder-admin-runner.ts --op check': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"exists":false}}',
        stderr: '',
        exitCode: 0,
      },
      'pnpm exec tsx .chaibuilder-admin-runner.ts --op create --email admin@ex.com --password password123':
        {
          stdout: 'CHAI_JSON:{"ok":true,"data":{"userId":"u2"}}',
          stderr: '',
          exitCode: 0,
        },
    })
    const ports = createFakePorts({
      exec,
      prompts: createScriptedPrompts(['admin@ex.com', 'password123']),
    })
    const patch = await ensureAdmin(ctx, ports)
    expect(patch.adminUserId).toBe('u2')
  })

  it('fails on missing CHAI_JSON', async () => {
    const exec = createRecordingExec({
      'pnpm exec tsx .chaibuilder-admin-runner.ts --op check': {
        stdout: 'no json here',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({ exec })
    await expect(ensureAdmin(ctx, ports)).rejects.toBeInstanceOf(CliError)
  })
})
