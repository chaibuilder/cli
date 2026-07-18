import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { chooseDatabaseType } from '../../src/steps/choose-database-type.js'
import { createFakePorts, createScriptedPrompts } from '../fakes.js'

const base: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('chooseDatabaseType', () => {
  it('sqlite defers to the sqlite step', async () => {
    const ports = createFakePorts({ prompts: createScriptedPrompts(['sqlite']) })
    const patch = await chooseDatabaseType(base, ports)
    expect(patch).toEqual({ dbChoice: 'sqlite' })
  })

  it('postgres captures the connection url', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['postgres', 'postgres://user:pass@host:5432/db']),
    })
    const patch = await chooseDatabaseType(base, ports)
    expect(patch).toEqual({
      dbChoice: 'postgres',
      databaseUrl: 'postgres://user:pass@host:5432/db',
      databaseAuthToken: undefined,
    })
  })

  it('accepts a postgresql:// url and strips quotes', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['postgres', '  "postgresql://u:p@host/db"  ']),
    })
    const patch = await chooseDatabaseType(base, ports)
    expect(patch.databaseUrl).toBe('postgresql://u:p@host/db')
  })

  it('rejects a non-postgres url via validate', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['postgres', 'mysql://localhost/db']),
    })
    await expect(chooseDatabaseType(base, ports)).rejects.toBeInstanceOf(Error)
  })

  it('throws on cancel', async () => {
    const ports = createFakePorts({ prompts: createScriptedPrompts(['CANCEL']) })
    await expect(chooseDatabaseType(base, ports)).rejects.toBeInstanceOf(CliError)
  })
})
