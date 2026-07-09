import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { installDeps } from '../../src/steps/install-deps.js'
import { createFakePorts, createRecordingExec } from '../fakes.js'

const ctx: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('installDeps', () => {
  it('happy path', async () => {
    const exec = createRecordingExec({
      'pnpm install': { stdout: 'ok', stderr: '', exitCode: 0 },
    })
    const ports = createFakePorts({ exec })
    await installDeps(ctx, ports)
    expect(exec.calls[0]).toMatchObject({ cmd: 'pnpm', args: ['install'] })
  })

  it('failure with resume hint', async () => {
    const exec = createRecordingExec({
      'pnpm install': { stdout: '', stderr: 'boom', exitCode: 1 },
    })
    const ports = createFakePorts({ exec })
    await expect(installDeps(ctx, ports)).rejects.toMatchObject({
      name: 'CliError',
      hint: expect.stringContaining('pnpm install'),
    })
  })
})
