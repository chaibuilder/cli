import { describe, it, expect, vi } from 'vitest'
import path from 'node:path'

// openDb is the only function that constructs a client; capture its config.
const captured: any[] = []
vi.mock('@libsql/client', () => ({
  createClient: (cfg: any) => {
    captured.push(cfg)
    return { execute: async () => ({ rows: [] }) }
  },
}))

import { createAppRecord, findUserIdByEmail, listApps, openDb } from '../../src/lib/app-record.js'

/** A client whose first execute() returns `firstRows`, the rest `[]`. Records calls. */
function fakeClient(firstRows: any[]) {
  const calls: { sql: string; args: any[] }[] = []
  let n = 0
  return {
    calls,
    execute: async (q: any) => {
      const sql = typeof q === 'string' ? q : q.sql
      const args = typeof q === 'string' ? [] : q.args
      calls.push({ sql, args })
      n += 1
      return { rows: n === 1 ? firstRows : [] }
    },
  } as any
}

describe('createAppRecord', () => {
  it('inserts apps, apps_online, app_users, and a homepage; returns appId', async () => {
    const client = fakeClient([{ id: 'app-1' }])
    const { appId } = await createAppRecord(client, { appName: 'Store', userId: 'u1' })
    expect(appId).toBe('app-1')
    const tables = client.calls.map((c: any) => /INSERT INTO (\w+)/.exec(c.sql)?.[1])
    expect(tables).toEqual(['apps', 'apps_online', 'app_users', 'app_pages', 'app_pages_online'])
    const page = client.calls.find((c: any) => /INSERT INTO app_pages \(/.test(c.sql))!
    expect(page.args).toContain('/') // homepage slug
    expect(page.args).toContain('app-1') // linked to the new app
  })

  it('throws if the apps insert returns no id', async () => {
    const client = fakeClient([])
    await expect(createAppRecord(client, { appName: 'x', userId: 'u' })).rejects.toThrow(/appId/)
  })
})

describe('findUserIdByEmail / listApps', () => {
  it('findUserIdByEmail returns the id or null', async () => {
    const found = { execute: async () => ({ rows: [{ id: 'u9' }] }) } as any
    const none = { execute: async () => ({ rows: [] }) } as any
    expect(await findUserIdByEmail(found, 'a@b.c')).toBe('u9')
    expect(await findUserIdByEmail(none, 'x@y.z')).toBeNull()
  })

  it('listApps maps id + name', async () => {
    const client = {
      execute: async () => ({ rows: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }] }),
    } as any
    expect(await listApps(client)).toEqual([
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
    ])
  })
})

describe('openDb', () => {
  it('resolves a local file: url under appDir; passes a remote url through', () => {
    captured.length = 0
    const fs = { join: (...p: string[]) => path.join(...p) } as any
    openDb(fs, '/app', { databaseUrl: 'file:./local.db' })
    openDb(fs, '/app', { databaseUrl: 'libsql://x.turso.io', databaseAuthToken: 'tok' })
    expect(captured[0].url).toBe(`file:${path.join('/app', 'local.db')}`)
    expect(captured[1]).toEqual({ url: 'libsql://x.turso.io', authToken: 'tok' })
  })
})
