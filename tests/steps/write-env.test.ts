import { describe, expect, it } from 'vitest'
import type { WizardState } from '../../src/core/context.js'
import { writeEnv } from '../../src/steps/write-env.js'
import { parseEnv } from '../../src/lib/env-file.js'
import { createFakeFs, createFakePorts, fixedRandomBytes } from '../fakes.js'

describe('writeEnv', () => {
  it('writes .env from example', async () => {
    const fs = createFakeFs()
    const appDir = '/tmp/app'
    await fs.writeFile(`${appDir}/.env.example`, '# ex\nFOO=1\n')
    const ports = createFakePorts({ fs, randomBytes: fixedRandomBytes(0x11) })
    const ctx: WizardState = {
      appName: 'app',
      appDir,
      packageManager: 'pnpm',
      dbChoice: 'sqlite',
      databaseUrl: 'file:./local.db',
    }
    await writeEnv(ctx, ports)
    const env = parseEnv(await fs.readFile(`${appDir}/.env`))
    expect(env.DATABASE_URL).toBe('file:./local.db')
    expect(env.PAYLOAD_SECRET).toHaveLength(64)
    expect(env.NEXT_PUBLIC_SERVER_URL).toBe('http://localhost:3000')
    expect(env.NEXT_PUBLIC_SUBDOMAIN).toBe('localhost')
    expect(env.FOO).toBe('1')
  })

  it('works without .env.example', async () => {
    const fs = createFakeFs()
    const appDir = '/tmp/app'
    await fs.mkdir(appDir, { recursive: true })
    const ports = createFakePorts({ fs })
    await writeEnv(
      {
        appName: 'app',
        appDir,
        packageManager: 'pnpm',
        dbChoice: 'sqlite',
        databaseUrl: 'file:./local.db',
      },
      ports,
    )
    expect(await fs.exists(`${appDir}/.env`)).toBe(true)
  })
})
