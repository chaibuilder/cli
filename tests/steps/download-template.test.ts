import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { downloadTemplate } from '../../src/steps/download-template.js'
import { createFakePorts, createFakeTemplate } from '../fakes.js'

const ctx: WizardState = {
  appName: 'my-app',
  appDir: '/tmp/chai-cwd/my-app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

describe('downloadTemplate', () => {
  it('happy path pulls the main branch for sqlite', async () => {
    const template = createFakeTemplate()
    const ports = createFakePorts({ template })
    await downloadTemplate(ctx, ports)
    expect(template.downloads).toHaveLength(1)
    expect(template.downloads[0]?.dest).toBe(ctx.appDir)
    expect(template.downloads[0]?.source).toBe('github:chaibuilder/chaibuilder-app#main')
  })

  it('pulls the postgres branch for postgres', async () => {
    const template = createFakeTemplate()
    const ports = createFakePorts({ template })
    await downloadTemplate({ ...ctx, dbChoice: 'postgres' }, ports)
    expect(template.downloads[0]?.source).toBe('github:chaibuilder/chaibuilder-app#postgres')
  })

  it('failure wraps CliError', async () => {
    const ports = createFakePorts({
      template: {
        async download() {
          throw new Error('network')
        },
      },
    })
    await expect(downloadTemplate(ctx, ports)).rejects.toBeInstanceOf(CliError)
  })
})
