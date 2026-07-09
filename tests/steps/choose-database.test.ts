import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { chooseDatabase } from '../../src/steps/choose-database.js'
import {
  createFakeNet,
  createFakePorts,
  createScriptedPrompts,
} from '../fakes.js'

const base: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('chooseDatabase', () => {
  it('sqlite happy path', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['sqlite']),
    })
    const patch = await chooseDatabase(base, ports)
    expect(patch).toEqual({ dbChoice: 'sqlite', databaseUrl: 'file:./local.db' })
  })

  it('postgres retries then succeeds', async () => {
    const net = createFakeNet({ failTimes: 2 })
    const ports = createFakePorts({
      prompts: createScriptedPrompts([
        'postgres',
        'postgresql://localhost/db',
        'postgresql://localhost/db',
        'postgresql://localhost/db',
      ]),
      net,
    })
    const patch = await chooseDatabase(base, ports)
    expect(patch.dbChoice).toBe('postgres')
    expect(net.attempts).toBe(3)
  })

  it('postgres exhausts retries', async () => {
    const net = createFakeNet({ failTimes: 99 })
    const urls = Array.from({ length: 5 }, () => 'postgresql://localhost/db')
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['postgres', ...urls]),
      net,
    })
    await expect(chooseDatabase(base, ports)).rejects.toBeInstanceOf(CliError)
  })
})
