import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import { runSwitchApp } from '../../src/commands/switch-app-run.js'
import { parseEnv } from '../../src/lib/env-file.js'
import { createFakeFs, createFakePorts, createScriptedPrompts } from '../fakes.js'

let appRows: any[] = []
vi.mock('@libsql/client', () => ({
  createClient: () => ({
    execute: async (q: any) => {
      const sql = typeof q === 'string' ? q : q.sql
      if (/FROM apps/i.test(sql)) return { rows: appRows }
      return { rows: [] }
    },
    close: () => {},
  }),
}))

async function appFs(env: string) {
  const fs = createFakeFs('/app')
  await fs.writeFile('/app/.env', env)
  return fs
}

describe('runSwitchApp', () => {
  beforeEach(() => {
    appRows = []
  })

  it('lists apps and switches env to the selected one', async () => {
    appRows = [
      { id: 'app-a', name: 'Alpha' },
      { id: 'app-b', name: 'Beta' },
    ]
    const fs = await appFs('DATABASE_URL=file:./local.db\nCHAIBUILDER_APP_KEY=app-a\n')
    const ports = createFakePorts({ fs, prompts: createScriptedPrompts(['app-b']) })
    await runSwitchApp(ports)
    expect(parseEnv(await fs.readFile('/app/.env')).CHAIBUILDER_APP_KEY).toBe('app-b')

    const names = ports.telemetry.events.map((e) => e.event)
    expect(names).toContain('switch:load_apps:finish:success')
    expect(names).toContain('switch:switch_app:finish:success')
    const done = ports.telemetry.events.find((e) => e.event === 'switch:done')!
    expect(done).toBeTruthy()
    expect(done.properties.changed).toBe(true)
    expect(ports.telemetry.flushed).toBeGreaterThan(0)
  })

  it('leaves env unchanged when the current app is selected', async () => {
    appRows = [{ id: 'app-a', name: 'Alpha' }]
    const fs = await appFs('DATABASE_URL=file:./local.db\nCHAIBUILDER_APP_KEY=app-a\n')
    const ports = createFakePorts({ fs, prompts: createScriptedPrompts(['app-a']) })
    await runSwitchApp(ports)
    expect(parseEnv(await fs.readFile('/app/.env')).CHAIBUILDER_APP_KEY).toBe('app-a')
    const done = ports.telemetry.events.find((e) => e.event === 'switch:done')!
    expect(done).toBeTruthy()
    expect(done.properties.changed).toBe(false)
  })

  it('errors when no apps exist', async () => {
    appRows = []
    const fs = await appFs('DATABASE_URL=file:./local.db\n')
    const ports = createFakePorts({ fs, prompts: createScriptedPrompts([]) })
    await expect(runSwitchApp(ports)).rejects.toThrow(CliError)
  })

  it('errors when not run inside an app (no .env)', async () => {
    const fs = createFakeFs('/empty')
    const ports = createFakePorts({ fs, prompts: createScriptedPrompts([]) })
    await expect(runSwitchApp(ports)).rejects.toThrow(CliError)
  })
})
