import { describe, expect, it, vi } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import { runCreateApp } from '../../src/commands/create-app-run.js'
import { parseEnv } from '../../src/lib/env-file.js'
import {
  createFakeFs,
  createFakeLogger,
  createFakePorts,
  createFakeTemplate,
  createRecordingExec,
  createScriptedPrompts,
  fixedRandomBytes,
} from '../fakes.js'

vi.mock('@libsql/client', () => ({
  createClient: () => ({
    execute: async () => ({ rows: [{ id: 'mock-id' }] })
  })
}))

vi.mock('../../src/lib/package-manager.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/package-manager.js')>()
  return {
    ...actual,
    getInstalledNodeManagers: () => ['pnpm', 'npm', 'yarn', 'bun']
  }
})

// Files provided by the downloaded template itself (db files, scripts, etc.
// now ship with the template — the CLI no longer copies anything in).
async function seedTemplateFiles(fs: ReturnType<typeof createFakeFs>, appDir: string) {
  await fs.writeFile(`${appDir}/.env.example`, 'FOO=1\n')
  await fs.writeFile(`${appDir}/pnpm-lock.yaml`, '')
}

function seededExec(fs: ReturnType<typeof createFakeFs>) {
  return createRecordingExec({
    'pnpm install': { stdout: '', stderr: '', exitCode: 0 },
    'pnpm exec payload migrate': { stdout: '', stderr: '', exitCode: 0 },
    'pnpm exec tsx seed-temp.ts': { stdout: '---\n---SEED_RESULT---\n{"userId":1}\n---END_SEED_RESULT---\n', stderr: '', exitCode: 0 },
  })
}

describe('runCreateApp', () => {
  it('happy path local sqlite', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    template.download = async (_source, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec(fs),
      prompts: createScriptedPrompts(['my-app', 'sqlite', 'local', 'admin@example.com', 'password123']),
      randomBytes: fixedRandomBytes(0x22),
      log: createFakeLogger(),
    })

    const state = await runCreateApp(ports, { userAgent: 'pnpm/9.0.0' })
    expect(state.appName).toBe('my-app')
    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`))
    expect(env.DATABASE_URL).toBe('file:./local.db')
    expect(env.DATABASE_AUTH_TOKEN).toBeUndefined()
    expect(env.PAYLOAD_SECRET).toBeTruthy()
  })

  it('remote sqlite writes url + auth token', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    template.download = async (_source, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec(fs),
      prompts: createScriptedPrompts([
        'remote-app',
        'sqlite',
        'remote',
        'libsql://my-db.turso.io',
        'tok_abc',
        'admin@example.com',
        'password123'
      ]),
    })

    const state = await runCreateApp(ports, { userAgent: 'pnpm/9' })
    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`))
    expect(env.DATABASE_URL).toBe('libsql://my-db.turso.io')
    expect(env.DATABASE_AUTH_TOKEN).toBe('tok_abc')
  })

  it('postgres writes connection url and pulls the postgres template', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    template.download = async (source, dest) => {
      template.downloads.push({ source, dest })
      await seedTemplateFiles(fs, dest)
    }
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec(fs),
      prompts: createScriptedPrompts([
        'pg-app',
        'postgres',
        'postgres://user:pass@db.example.com:5432/mydb',
        'admin@example.com',
        'password123',
      ]),
    })

    const state = await runCreateApp(ports, { userAgent: 'pnpm/9' })
    expect(state.dbChoice).toBe('postgres')
    expect(template.downloads[0]?.source).toBe('github:chaibuilder/chaibuilder-app#postgres')
    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`))
    expect(env.DATABASE_URL).toBe('postgres://user:pass@db.example.com:5432/mydb')
    expect(env.DATABASE_AUTH_TOKEN).toBeUndefined()
    expect(env.PAYLOAD_SECRET).toBeTruthy()
  })

  it('migrate failure', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    template.download = async (_s, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const exec = createRecordingExec({
      'pnpm install': { stdout: '', stderr: '', exitCode: 0 },
      'pnpm exec payload migrate': { stdout: '', stderr: 'migrate boom', exitCode: 1 },
      'pnpm exec tsx seed-temp.ts': { stdout: '---\n---SEED_RESULT---\n{"userId":1}\n---END_SEED_RESULT---\n', stderr: '', exitCode: 0 },
    })
    const ports = createFakePorts({
      fs,
      template,
      exec,
      prompts: createScriptedPrompts(['fail-app', 'sqlite', 'local', 'admin@example.com', 'password123']),
    })

    await expect(runCreateApp(ports, { userAgent: 'pnpm/9' })).rejects.toThrow(/process\.exit/)
  })
})
