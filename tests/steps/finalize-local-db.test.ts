import { describe, expect, it, vi } from 'vitest'
import type { WizardState } from '../../src/core/context.js'
import { finalizeLocalDb } from '../../src/steps/finalize-local-db.js'
import { createFakeFs, createFakePorts } from '../fakes.js'

const executed: string[] = []
let closed = 0
let checkpointBusy = 0
let throwMessage = ''

vi.mock('@libsql/client', () => ({
  createClient: () => ({
    execute: async (sql: string) => {
      executed.push(sql)
      if (throwMessage) throw new Error(throwMessage)
      if (sql.includes('wal_checkpoint')) {
        return { rows: [{ busy: checkpointBusy, log: 0, checkpointed: 0 }] }
      }
      return { rows: [{ journal_mode: 'wal' }] }
    },
    close: () => {
      closed += 1
    },
  }),
}))

const baseCtx: WizardState = {
  appName: 'app',
  appDir: '/work/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: 'file:./local.db',
}

describe('finalizeLocalDb', () => {
  it('switches the local db to WAL mode and removes sidecars', async () => {
    executed.length = 0
    closed = 0
    checkpointBusy = 0
    throwMessage = ''
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/app/local.db', 'data')
    await fs.writeFile('/work/app/local.db-wal', 'wal')
    await fs.writeFile('/work/app/local.db-shm', 'shm')
    const ports = createFakePorts({ fs })

    await finalizeLocalDb(baseCtx, ports)

    expect(executed).toEqual(['PRAGMA journal_mode=WAL', 'PRAGMA wal_checkpoint(TRUNCATE)'])
    expect(closed).toBe(1)
    expect(await fs.exists('/work/app/local.db')).toBe(true)
    expect(await fs.exists('/work/app/local.db-wal')).toBe(false)
    expect(await fs.exists('/work/app/local.db-shm')).toBe(false)
  })

  it('resolves a file: url without a ./ prefix', async () => {
    executed.length = 0
    checkpointBusy = 0
    throwMessage = ''
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/app/local.db', 'data')
    const ports = createFakePorts({ fs })

    const patch = await finalizeLocalDb({ ...baseCtx, databaseUrl: 'file:local.db' }, ports)

    expect(patch).toEqual({})
    expect(executed).toEqual(['PRAGMA journal_mode=WAL', 'PRAGMA wal_checkpoint(TRUNCATE)'])
  })

  it('keeps sidecars and warns when the checkpoint is busy', async () => {
    executed.length = 0
    checkpointBusy = 1
    throwMessage = ''
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/app/local.db', 'data')
    await fs.writeFile('/work/app/local.db-wal', 'wal')
    const ports = createFakePorts({ fs })

    await finalizeLocalDb(baseCtx, ports)

    // Sidecar preserved so no un-checkpointed rows are lost.
    expect(await fs.exists('/work/app/local.db-wal')).toBe(true)
    expect(ports.log.messages.some((m) => m.level === 'warn')).toBe(true)
  })

  it('warns and stays non-fatal when the db cannot be opened', async () => {
    executed.length = 0
    checkpointBusy = 0
    throwMessage = 'unable to open database file'
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/app/local.db', 'data')
    await fs.writeFile('/work/app/local.db-wal', 'wal')
    const ports = createFakePorts({ fs })

    const patch = await finalizeLocalDb(baseCtx, ports)

    expect(patch).toEqual({})
    // Sidecars left untouched since finalization failed.
    expect(await fs.exists('/work/app/local.db-wal')).toBe(true)
    expect(ports.log.messages.some((m) => m.level === 'warn')).toBe(true)
  })

  it('is a no-op for remote databases', async () => {
    executed.length = 0
    checkpointBusy = 0
    throwMessage = ''
    const fs = createFakeFs('/work')
    const ports = createFakePorts({ fs })

    const patch = await finalizeLocalDb(
      { ...baseCtx, databaseUrl: 'libsql://my-db.turso.io' },
      ports,
    )

    expect(patch).toEqual({})
    expect(executed).toEqual([])
  })

  it('is a no-op when the local db file is missing', async () => {
    executed.length = 0
    checkpointBusy = 0
    throwMessage = ''
    const fs = createFakeFs('/work')
    const ports = createFakePorts({ fs })

    await finalizeLocalDb(baseCtx, ports)

    expect(executed).toEqual([])
  })
})
