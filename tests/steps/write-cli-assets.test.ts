import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { writeCliAssets } from '../../src/steps/write-cli-assets.js'
import { createFakeFs, createFakePorts } from '../fakes.js'

const ctx: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('writeCliAssets', () => {
  it('copies bundled cli-templates and scripts/cli into the app dir', async () => {
    const fs = createFakeFs()
    await fs.writeFile('/assets/cli-templates/manifest.json', '{}')
    await fs.writeFile('/assets/cli-templates/db/sqlite/payload-db.ts', 'sqlite')
    await fs.writeFile('/assets/scripts/cli/check-admin.ts', '// check')
    const ports = createFakePorts({ fs, assetsRoot: '/assets' })

    await writeCliAssets(ctx, ports)

    expect(await fs.readFile('/tmp/app/cli-templates/manifest.json')).toBe('{}')
    expect(await fs.readFile('/tmp/app/cli-templates/db/sqlite/payload-db.ts')).toBe('sqlite')
    expect(await fs.readFile('/tmp/app/scripts/cli/check-admin.ts')).toBe('// check')
  })

  it('throws when a bundled asset is missing', async () => {
    const ports = createFakePorts({ fs: createFakeFs(), assetsRoot: '/assets' })
    await expect(writeCliAssets(ctx, ports)).rejects.toBeInstanceOf(CliError)
  })
})
