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

const manifest = JSON.stringify({
  variants: {
    sqlite: {
      files: [{ from: 'db/sqlite/payload-db.ts', to: 'src/db/payload-db.ts' }],
    },
  },
  cleanup: ['cli-templates'],
})

const ASSETS = '/assets'

// Bundled CLI assets (shipped with the package, copied into the app by writeCliAssets).
async function seedAssets(fs: ReturnType<typeof createFakeFs>) {
  await fs.writeFile(`${ASSETS}/cli-templates/manifest.json`, manifest)
  await fs.writeFile(`${ASSETS}/cli-templates/db/sqlite/payload-db.ts`, 'export const db = "sqlite"')
  await fs.writeFile(`${ASSETS}/scripts/cli/check-admin.ts`, '// check-admin')
}

// Files provided by the downloaded template itself.
async function seedTemplateFiles(fs: ReturnType<typeof createFakeFs>, appDir: string) {
  await fs.writeFile(`${appDir}/.env.example`, 'FOO=1\n')
  await fs.writeFile(`${appDir}/pnpm-lock.yaml`, '')
}

function seededExec(appName: string) {
  return createRecordingExec({
    'pnpm install': { stdout: '', stderr: '', exitCode: 0 },
    'pnpm exec payload migrate': { stdout: '', stderr: '', exitCode: 0 },
    'pnpm exec tsx scripts/cli/check-admin.ts': {
      stdout: 'CHAI_JSON:{"ok":true,"data":{"exists":true,"userId":"u1","email":"a@b.com"}}',
      stderr: '',
      exitCode: 0,
    },
    [`pnpm run seed --user-id u1 --app-name ${appName}`]: {
      stdout: 'CHAI_JSON:{"ok":true,"data":{"appId":"app1","appKey":"key1"}}',
      stderr: '',
      exitCode: 0,
    },
  })
}

describe('runCreateApp', () => {
  it('happy path local sqlite', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    await seedAssets(fs)
    template.download = async (_source, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec('my-app'),
      prompts: createScriptedPrompts(['my-app', 'local']),
      randomBytes: fixedRandomBytes(0x22),
      log: createFakeLogger(),
    })

    const state = await runCreateApp(ports, { userAgent: 'pnpm/9.0.0' })
    expect(state.appName).toBe('my-app')
    expect(state.adminUserId).toBe('u1')
    const env = parseEnv(await fs.readFile(`${state.appDir}/.env`))
    expect(env.DATABASE_URL).toBe('file:./local.db')
    expect(env.DATABASE_AUTH_TOKEN).toBeUndefined()
    expect(env.CHAIBUILDER_APP_KEY).toBe('key1')
  })

  it('remote sqlite writes url + auth token', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    await seedAssets(fs)
    template.download = async (_source, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const ports = createFakePorts({
      fs,
      template,
      exec: seededExec('remote-app'),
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
    await seedAssets(fs)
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

  it('missing CHAI_JSON from check-admin', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    await seedAssets(fs)
    template.download = async (_s, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const exec = createRecordingExec({
      'pnpm install': { stdout: '', stderr: '', exitCode: 0 },
      'pnpm exec payload migrate': { stdout: '', stderr: '', exitCode: 0 },
      'pnpm exec tsx scripts/cli/check-admin.ts': {
        stdout: 'no protocol',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({
      fs,
      template,
      exec,
      prompts: createScriptedPrompts(['json-miss', 'local']),
    })

    await expect(runCreateApp(ports, { userAgent: 'pnpm/9' })).rejects.toMatchObject({
      name: 'CliError',
      message: 'Missing CHAI_JSON output',
    })
  })
})
