import { describe, expect, it } from 'vitest'
import type { WizardState } from '../../src/core/context.js'
import { outro } from '../../src/steps/outro.js'
import { createFakeLogger, createFakePorts } from '../fakes.js'

describe('outro', () => {
  it('prints success', async () => {
    const log = createFakeLogger()
    const ports = createFakePorts({ log })
    await outro(
      {
        appName: 'app',
        appDir: '/tmp/app',
        packageManager: 'pnpm',
        dbChoice: 'sqlite',
        databaseUrl: '',
        adminEmail: 'a@b.com',
      } satisfies WizardState,
      ports,
    )
    expect(log.messages.some((m) => m.level === 'outro' && m.msg.includes('pnpm dev'))).toBe(
      true,
    )
  })
})
