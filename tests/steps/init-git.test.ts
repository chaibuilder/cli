import { describe, expect, it } from 'vitest'
import type { WizardState } from '../../src/core/context.js'
import { initGit } from '../../src/steps/init-git.js'
import { createFakePorts, createRecordingExec, createScriptedPrompts } from '../fakes.js'
import type { ExecCall } from '../fakes.js'

const ctx: WizardState = {
  appName: 'app',
  appDir: '/tmp/app',
  packageManager: 'pnpm',
  dbChoice: 'sqlite',
  databaseUrl: '',
}

function gitExec(opts: { installed?: boolean; hasName?: boolean; hasEmail?: boolean; commitFails?: boolean } = {}) {
  const { installed = true, hasName = true, hasEmail = true, commitFails = false } = opts
  return createRecordingExec({
    git: (call: ExecCall) => {
      const a = call.args
      if (a.includes('--version')) return { stdout: 'git version 2.40', stderr: '', exitCode: installed ? 0 : 1 }
      if (a[0] === 'config') {
        const present = a[1] === 'user.name' ? hasName : hasEmail
        return { stdout: present ? 'x' : '', stderr: '', exitCode: present ? 0 : 1 }
      }
      if (a.includes('commit')) return { stdout: '', stderr: commitFails ? 'no identity' : '', exitCode: commitFails ? 1 : 0 }
      return { stdout: '', stderr: '', exitCode: 0 } // init, add, reset
    },
  })
}

const gitCalls = (exec: { calls: ExecCall[] }) => exec.calls.filter((c) => c.cmd === 'git')

describe('initGit', () => {
  it('does nothing (no prompt, no telemetry) when git is not installed', async () => {
    const exec = gitExec({ installed: false })
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([]) })
    await initGit(ctx, ports)
    expect(ports.telemetry.events).toHaveLength(0)
    // only the availability probe ran — never prompted or committed
    expect(gitCalls(exec).map((c) => c.args.join(' '))).toEqual(['--version'])
  })

  it('skips when the scaffold already has a .git directory', async () => {
    const exec = gitExec()
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([]) })
    await ports.fs.mkdir('/tmp/app/.git', { recursive: true })
    await initGit(ctx, ports)
    expect(ports.telemetry.events).toHaveLength(0)
  })

  it('inits + commits when the user confirms', async () => {
    const exec = gitExec()
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([true]) })
    await initGit(ctx, ports)
    const args = gitCalls(exec).map((c) => c.args.join(' '))
    expect(args).toContain('init')
    expect(args).toContain('add -A')
    expect(args.some((a) => a.startsWith('reset -q -- .env'))).toBe(true) // secrets never staged
    expect(args.some((a) => a.startsWith('commit -m'))).toBe(true)
    expect(args.some((a) => a.includes('feat: chaibuilder starter setup'))).toBe(true)

    const names = ports.telemetry.events.map((e) => e.event)
    expect(names).toContain('create:git_init:start')
    const done = ports.telemetry.events.find((e) => e.event === 'create:git_init:finish:success')!
    expect(done.properties.committed).toBe(true)
    expect(typeof done.properties.duration_ms).toBe('number')
  })

  it('falls back to an inline identity when git has no user configured', async () => {
    const exec = gitExec({ hasName: false, hasEmail: false })
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([true]) })
    await initGit(ctx, ports)
    const commit = gitCalls(exec).find((c) => c.args.includes('commit'))!
    expect(commit.args).toContain('user.name=ChaiBuilder')
    expect(commit.args).toContain('user.email=noreply@chaibuilder.com')
  })

  it('only fills the missing identity field, keeping the configured one', async () => {
    const exec = gitExec({ hasName: true, hasEmail: false })
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([true]) })
    await initGit(ctx, ports)
    const commit = gitCalls(exec).find((c) => c.args.includes('commit'))!
    expect(commit.args).not.toContain('user.name=ChaiBuilder') // real name preserved
    expect(commit.args).toContain('user.email=noreply@chaibuilder.com')
  })

  it('treats a cancelled prompt as a skip', async () => {
    const exec = gitExec()
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([Symbol.for('clack.cancelled')]) })
    await initGit(ctx, ports)
    expect(gitCalls(exec).some((c) => c.args.includes('commit'))).toBe(false)
    const done = ports.telemetry.events.find((e) => e.event === 'create:git_init:finish:success')!
    expect(done.properties.declined).toBe(true)
  })

  it('treats a prompt that throws as a skip', async () => {
    const exec = gitExec()
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([]) }) // confirm() throws: no answers
    await expect(initGit(ctx, ports)).resolves.toEqual({})
    expect(gitCalls(exec).some((c) => c.args.includes('commit'))).toBe(false)
    expect(ports.telemetry.events.find((e) => e.event === 'create:git_init:finish:success')!.properties.declined).toBe(true)
  })

  it('records a declined skip without committing', async () => {
    const exec = gitExec()
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([false]) })
    await initGit(ctx, ports)
    expect(gitCalls(exec).some((c) => c.args.includes('commit'))).toBe(false)
    const done = ports.telemetry.events.find((e) => e.event === 'create:git_init:finish:success')!
    expect(done.properties.declined).toBe(true)
    expect(done.properties.committed).toBe(false)
  })

  it('reports a GIT_INIT_FAILED error (and never throws) when the commit fails', async () => {
    const exec = gitExec({ commitFails: true })
    const ports = createFakePorts({ exec, prompts: createScriptedPrompts([true]) })
    await expect(initGit(ctx, ports)).resolves.toEqual({})
    const err = ports.telemetry.events.find((e) => e.event === 'create:git_init:finish:error')!
    expect(err).toBeTruthy()
    expect(err.properties.code).toBe('GIT_INIT_FAILED')
  })
})
