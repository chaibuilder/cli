import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { runMigrations } from '../../src/steps/run-migrations.js'
import { createFakePorts, createRecordingExec } from '../fakes.js'

const ctx: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('runMigrations', () => {
  it('happy path', async () => {
    const exec = createRecordingExec({
      'pnpm exec payload migrate': { stdout: 'ok', stderr: '', exitCode: 0 },
    })
    const ports = createFakePorts({ exec })
    await runMigrations(ctx, ports)
    expect(exec.calls).toHaveLength(1)
  })

  it('failure', async () => {
    const exec = createRecordingExec({
      'pnpm exec payload migrate': { stdout: '', stderr: 'migrate fail', exitCode: 1 },
    })
    const ports = createFakePorts({ exec })
    await expect(runMigrations(ctx, ports)).rejects.toBeInstanceOf(CliError)
  })
})
