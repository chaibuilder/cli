import { describe, expect, it } from 'vitest'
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

// Files provided by the downloaded template itself (db files, scripts, etc.
// now ship with the template — the CLI no longer copies anything in).
async function seedTemplateFiles(fs: ReturnType<typeof createFakeFs>, appDir: string) {
  await fs.writeFile(`${appDir}/.env.example`, 'FOO=1\n')
  await fs.writeFile(`${appDir}/pnpm-lock.yaml`, '')
}

function seededExec() {
  return createRecordingExec({
    'pnpm install': { stdout: '', stderr: '', exitCode: 0 },
    'pnpm exec payload migrate': { stdout: '', stderr: '', exitCode: 0 },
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
      exec: seededExec(),
      prompts: createScriptedPrompts(['my-app', 'local']),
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
      exec: seededExec(),
      prompts: createScriptedPrompts([
        'remote-app',
        'remote',
        'libsql://my-db.turso.io',
        'tok_abc',
      ]),
    })

    const state = await runCreateApp(ports, { userAgent: 'pnpm/9' })
    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`))
    expect(env.DATABASE_URL).toBe('libsql://my-db.turso.io')
    expect(env.DATABASE_AUTH_TOKEN).toBe('tok_abc')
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
    })
    const ports = createFakePorts({
      fs,
      template,
      exec,
      prompts: createScriptedPrompts(['fail-app', 'local']),
    })

    await expect(runCreateApp(ports, { userAgent: 'pnpm/9' })).rejects.toBeInstanceOf(CliError)
  })
})
