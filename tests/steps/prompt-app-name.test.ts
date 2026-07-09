import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import type { WizardState } from '../../src/core/context.js'
import { promptAppName } from '../../src/steps/prompt-app-name.js'
import {
  createFakeFs,
  createFakePorts,
  createScriptedPrompts,
} from '../fakes.js'

function base(partial: Partial<WizardState> = {}): WizardState {
  return {
    appName: '',
    appDir: '',
    packageManager: 'pnpm',
    dbChoice: 'sqlite',
    databaseUrl: '',
    cwd: '/tmp/chai-cwd',
    ...partial,
  }
}

describe('promptAppName', () => {
  it('happy path', async () => {
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['my-app']),
      fs: createFakeFs('/tmp/chai-cwd'),
    })
    const patch = await promptAppName(base(), ports)
    expect(patch.appName).toBe('my-app')
    expect(patch.appDir).toBe(ports.fs.join('/tmp/chai-cwd', 'my-app'))
  })

  it('rejects non-empty existing dir', async () => {
    const fs = createFakeFs('/tmp/chai-cwd')
    await fs.mkdir('/tmp/chai-cwd/taken', { recursive: true })
    await fs.writeFile('/tmp/chai-cwd/taken/x.txt', 'x')
    const ports = createFakePorts({
      prompts: createScriptedPrompts(['taken']),
      fs,
    })
    await expect(promptAppName(base(), ports)).rejects.toBeInstanceOf(CliError)
  })
})
