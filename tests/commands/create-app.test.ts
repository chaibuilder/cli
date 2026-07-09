import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import { runCreateApp } from '../../src/commands/create-app-run.js'
import { parseEnv } from '../../src/lib/env-file.js'
import {
  createFakeFs,
  createFakeLogger,
  createFakeNet,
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
    postgres: {
      files: [{ from: 'db/postgres/payload-db.ts', to: 'src/db/payload-db.ts' }],
    },
  },
  cleanup: ['cli-templates'],
})

const ASSETS = '/assets'

// Bundled CLI assets (shipped with the package, copied into the app by writeCliAssets).
async function seedAssets(fs: ReturnType<typeof createFakeFs>, variant: 'sqlite' | 'postgres') {
  await fs.writeFile(`${ASSETS}/cli-templates/manifest.json`, manifest)
  await fs.writeFile(
    `${ASSETS}/cli-templates/db/${variant}/payload-db.ts`,
    `export const db = "${variant}"`,
  )
  await fs.writeFile(`${ASSETS}/scripts/cli/check-admin.ts`, '// check-admin')
}

// Files provided by the downloaded template itself.
async function seedTemplateFiles(fs: ReturnType<typeof createFakeFs>, appDir: string) {
  await fs.writeFile(`${appDir}/.env.example`, 'FOO=1\n')
  await fs.writeFile(`${appDir}/pnpm-lock.yaml`, '')
}

describe('runCreateApp', () => {
  it('happy path sqlite', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    await seedAssets(fs, 'sqlite')
    template.download = async (_source, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const exec = createRecordingExec({
      'pnpm install': { stdout: '', stderr: '', exitCode: 0 },
      'pnpm exec payload migrate': { stdout: '', stderr: '', exitCode: 0 },
      'pnpm exec tsx scripts/cli/check-admin.ts': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"exists":true,"userId":"u1","email":"a@b.com"}}',
        stderr: '',
        exitCode: 0,
      },
      'pnpm run seed --user-id u1 --app-name my-app': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"appId":"app1","appKey":"key1"}}',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({
      fs,
      template,
      exec,
      prompts: createScriptedPrompts(['my-app', 'sqlite']),
      randomBytes: fixedRandomBytes(0x22),
      log: createFakeLogger(),
    })

    const state = await runCreateApp(ports, { userAgent: 'pnpm/9.0.0' })
    expect(state.appName).toBe('my-app')
    expect(state.adminUserId).toBe('u1')
    expect(parseEnv(await fs.readFile(`${state.appDir}/.env`)).CHAIBUILDER_APP_KEY).toBe('key1')
  })

  it('postgres url retry then success', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    await seedAssets(fs, 'postgres')
    template.download = async (_s, dest) => {
      await seedTemplateFiles(fs, dest)
    }
    const net = createFakeNet({ failTimes: 1 })
    const exec = createRecordingExec({
      'pnpm install': { stdout: '', stderr: '', exitCode: 0 },
      'pnpm exec payload migrate': { stdout: '', stderr: '', exitCode: 0 },
      'pnpm exec tsx scripts/cli/check-admin.ts': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"exists":true,"userId":"u1"}}',
        stderr: '',
        exitCode: 0,
      },
      'pnpm run seed --user-id u1 --app-name pg-app': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"appId":"a","appKey":"k"}}',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({
      fs,
      template,
      exec,
      net,
      prompts: createScriptedPrompts([
        'pg-app',
        'postgres',
        'postgresql://localhost/db',
        'postgresql://localhost/db',
      ]),
    })

    const state = await runCreateApp(ports, { userAgent: 'pnpm/9' })
    expect(state.dbChoice).toBe('postgres')
    expect(net.attempts).toBe(2)
  })

  it('migrate failure', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    await seedAssets(fs, 'sqlite')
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
      prompts: createScriptedPrompts(['fail-app', 'sqlite']),
    })

    await expect(runCreateApp(ports, { userAgent: 'pnpm/9' })).rejects.toBeInstanceOf(CliError)
  })

  it('missing CHAI_JSON from check-admin', async () => {
    const fs = createFakeFs('/work')
    const template = createFakeTemplate()
    await seedAssets(fs, 'sqlite')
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
      prompts: createScriptedPrompts(['json-miss', 'sqlite']),
    })

    await expect(runCreateApp(ports, { userAgent: 'pnpm/9' })).rejects.toMatchObject({
      name: 'CliError',
      message: 'Missing CHAI_JSON output',
    })
  })
})
