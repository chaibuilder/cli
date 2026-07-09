import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { seedApp } from '../../src/steps/seed-app.js'
import { parseEnv } from '../../src/lib/env-file.js'
import { createFakeFs, createFakePorts, createRecordingExec } from '../fakes.js'

const ctx: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
  adminUserId: 'u1',
}

describe('seedApp', () => {
  it('happy path upserts app key', async () => {
    const fs = createFakeFs()
    await fs.writeFile('/tmp/app/.env', 'DATABASE_URL=file:./local.db\n')
    const exec = createRecordingExec({
      'pnpm run seed --user-id u1 --app-name app': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"appId":"app1","appKey":"key1"}}',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({ fs, exec })
    const patch = await seedApp(ctx, ports)
    expect(patch.appId).toBe('app1')
    expect(parseEnv(await fs.readFile('/tmp/app/.env')).CHAIBUILDER_APP_KEY).toBe('key1')
  })

  it('fails without CHAI_JSON', async () => {
    const exec = createRecordingExec({
      'pnpm run seed --user-id u1 --app-name app': {
        stdout: 'done',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({ exec })
    await expect(seedApp(ctx, ports)).rejects.toBeInstanceOf(CliError)
  })
})
