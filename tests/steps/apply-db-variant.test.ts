import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { applyDbVariant } from '../../src/steps/apply-db-variant.js'
import { createFakeFs, createFakePorts } from '../fakes.js'

const manifest = JSON.stringify({
  variants: {
    sqlite: {
      files: [{ from: 'db/sqlite/payload-db.ts', to: 'src/db/payload-db.ts' }],
    },
  },
  cleanup: ['cli-templates'],
})

describe('applyDbVariant', () => {
  it('copies files and cleans up', async () => {
    const fs = createFakeFs()
    const appDir = '/tmp/app'
    await fs.writeFile(
      `${appDir}/cli-templates/manifest.json`,
      manifest,
    )
    await fs.writeFile(
      `${appDir}/cli-templates/db/sqlite/payload-db.ts`,
      'export const db = "sqlite"',
    )
    const ports = createFakePorts({ fs })
    const ctx: WizardState = {
      appName: 'app',
      appDir,
      packageManager: 'pnpm',
      dbChoice: 'sqlite',
      databaseUrl: 'file:./local.db',
    }
    await applyDbVariant(ctx, ports)
    expect(await fs.readFile(`${appDir}/src/db/payload-db.ts`)).toContain('sqlite')
    expect(await fs.exists(`${appDir}/cli-templates`)).toBe(false)
  })

  it('fails when manifest missing', async () => {
    const ports = createFakePorts({ fs: createFakeFs() })
    await expect(
      applyDbVariant(
        {
          appName: 'app',
          appDir: '/tmp/app',
          packageManager: 'pnpm',
          dbChoice: 'sqlite',
          databaseUrl: '',
        },
        ports,
      ),
    ).rejects.toBeInstanceOf(CliError)
  })
})
