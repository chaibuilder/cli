import { describe, expect, it, vi } from 'vitest'
import type { WizardState } from '../../src/core/context.js'
import { detectPm } from '../../src/steps/detect-package-manager.js'
import { createFakeFs, createFakePorts } from '../fakes.js'

vi.mock('../../src/lib/package-manager.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/package-manager.js')>()
  return {
    ...actual,
    getInstalledNodeManagers: () => ['pnpm', 'npm', 'yarn', 'bun']
  }
})

describe('detectPm', () => {
  it('uses userAgent from ctx', async () => {
    const fs = createFakeFs()
    const appDir = '/tmp/chai-cwd/app'
    await fs.mkdir(appDir, { recursive: true })
    const ports = createFakePorts({ fs })
    const patch = await detectPm(
      {
        appName: 'app',
        appDir,
        packageManager: 'npm',
        dbChoice: 'sqlite',
        databaseUrl: '',
        userAgent: 'yarn/1.22.0',
      },
      ports,
    )
    expect(patch.packageManager).toBe('yarn')
  })

  it('falls back to lockfile', async () => {
    const fs = createFakeFs()
    const appDir = '/tmp/chai-cwd/app'
    await fs.mkdir(appDir, { recursive: true })
    await fs.writeFile(`${appDir}/bun.lockb`, '')
    const ports = createFakePorts({ fs })
    const ctx: WizardState = {
      appName: 'app',
      appDir,
      packageManager: 'npm',
      dbChoice: 'sqlite',
      databaseUrl: '',
      userAgent: '',
    }
    const patch = await detectPm(ctx, ports)
    expect(patch.packageManager).toBe('bun')
  })
})
