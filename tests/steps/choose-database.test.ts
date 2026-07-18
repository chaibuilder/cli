import { describe, expect, it, vi } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { chooseDatabase } from '../../src/steps/choose-database.js'
import { createFakePorts, createScriptedPrompts } from '../fakes.js'

vi.mock('@libsql/client', () => ({
  createClient: () => ({
    execute: async () => ({ rows: [] })
  })
}))

const base: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('chooseDatabase', () => {
  it('local file', async () => {
    const ports = createFakePorts({ prompts: createScriptedPrompts(['local']) })
    const patch = await chooseDatabase(base, ports)
    expect(patch).toEqual({
      dbChoice: 'sqlite',
      databaseUrl: 'file:./local.db',
      databaseAuthToken: undefined,
    })
  })

  it('remote with url + auth token', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['remote', 'libsql://my-db.turso.io', 'tok_123']),
    })
    const patch = await chooseDatabase(base, ports)
    expect(patch).toEqual({
      dbChoice: 'sqlite',
      databaseUrl: 'libsql://my-db.turso.io',
      databaseAuthToken: 'tok_123',
    })
  })

  it('remote with blank token omits token', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['remote', 'libsql://my-db.turso.io', '  ']),
    })
    const patch = await chooseDatabase(base, ports)
    expect(patch.databaseUrl).toBe('libsql://my-db.turso.io')
    expect(patch.databaseAuthToken).toBeUndefined()
  })

  it('rejects a bad remote url via validate', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['remote', 'mysql://localhost/db', 'tok']),
    })
    await expect(chooseDatabase(base, ports)).rejects.toBeInstanceOf(Error)
  })

  it('is a no-op when postgres was already chosen', async () => {
    const ports = createFakePorts({ prompts: createScriptedPrompts([]) })
    const patch = await chooseDatabase(
      { ...base, dbChoice: 'postgres', databaseUrl: 'postgres://u:p@h:5432/db' },
      ports,
    )
    expect(patch).toEqual({})
  })

  it('throws on cancel', async () => {
    const ports = createFakePorts({ prompts: createScriptedPrompts(['CANCEL']) })
    await expect(chooseDatabase(base, ports)).rejects.toBeInstanceOf(CliError)
  })
})
