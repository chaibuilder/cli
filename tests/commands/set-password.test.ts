import { describe, expect, it } from 'vitest'
import { CliError } from '../../src/core/errors.js'
import { runSetPassword } from '../../src/commands/set-password-run.js'
import {
  createFakeFs,
  createFakePorts,
  createRecordingExec,
  createScriptedPrompts,
} from '../fakes.js'

describe('runSetPassword', () => {
  it('happy path with flags', async () => {
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/pnpm-lock.yaml', '')
    const exec = createRecordingExec({
      'pnpm exec tsx scripts/cli/set-password.ts --email a@b.com --password secret123': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{"updated":true}}',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({ fs, exec })
    const result = await runSetPassword(ports, {
      email: 'a@b.com',
      password: 'secret123',
      userAgent: 'pnpm/9',
    })
    expect(result.ok).toBe(true)
  })

  it('prompts when flags missing', async () => {
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/pnpm-lock.yaml', '')
    const exec = createRecordingExec({
      'pnpm exec tsx scripts/cli/set-password.ts --email a@b.com --password secret123': {
        stdout: 'CHAI_JSON:{"ok":true,"data":{}}',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({
      fs,
      exec,
      prompts: createScriptedPrompts(['a@b.com', 'secret123']),
    })
    await runSetPassword(ports, { userAgent: 'pnpm/9' })
    expect(exec.calls).toHaveLength(1)
  })

  it('fails without CHAI_JSON', async () => {
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/pnpm-lock.yaml', '')
    const exec = createRecordingExec({
      'pnpm exec tsx scripts/cli/set-password.ts --email a@b.com --password secret123': {
        stdout: 'ok',
        stderr: '',
        exitCode: 0,
      },
    })
    const ports = createFakePorts({ fs, exec })
    await expect(
      runSetPassword(ports, { email: 'a@b.com', password: 'secret123', userAgent: 'pnpm/9' }),
    ).rejects.toBeInstanceOf(CliError)
  })
})
