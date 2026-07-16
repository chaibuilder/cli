import { describe, expect, it } from 'vitest'
import {
  detectPackageManager,
  devCommand,
  execArgs,
  installArgs,
  runScriptArgs,
  viaCorepack,
} from '../../src/lib/package-manager.js'

describe('detectPackageManager', () => {
  it('lockfile wins over userAgent', () => {
    // npx sets a npm user-agent, but a pnpm lockfile must still win so the
    // install honors the lockfile the template ships.
    expect(detectPackageManager('npm/10 node/v20', { pnpm: true })).toBe('pnpm')
    expect(detectPackageManager('yarn/1.22 npm/? node/v20', { npm: true })).toBe('npm')
  })

  it('uses userAgent only when no lockfile is present', () => {
    expect(detectPackageManager('pnpm/9.0.0', {})).toBe('pnpm')
    expect(detectPackageManager('bun/1.0.0', {})).toBe('bun')
    expect(detectPackageManager('npm/10.0.0', {})).toBe('npm')
  })

  it('uses lockfile preference pnpm>bun>yarn>npm', () => {
    expect(detectPackageManager(undefined, { npm: true, yarn: true, bun: true, pnpm: true })).toBe(
      'pnpm',
    )
    expect(detectPackageManager(undefined, { npm: true, yarn: true, bun: true })).toBe('bun')
    expect(detectPackageManager(undefined, { npm: true, yarn: true })).toBe('yarn')
    expect(detectPackageManager(undefined, { npm: true })).toBe('npm')
  })

  it('defaults to npm', () => {
    expect(detectPackageManager(undefined, {})).toBe('npm')
  })
})

describe('viaCorepack', () => {
  it('passes through when runner is direct or undefined', () => {
    expect(viaCorepack({ cmd: 'pnpm', args: ['install'] }, 'direct')).toEqual({
      cmd: 'pnpm',
      args: ['install'],
    })
    expect(viaCorepack({ cmd: 'pnpm', args: ['install'] }, undefined)).toEqual({
      cmd: 'pnpm',
      args: ['install'],
    })
  })

  it('shims through corepack when runner is corepack', () => {
    expect(viaCorepack({ cmd: 'pnpm', args: ['install'] }, 'corepack')).toEqual({
      cmd: 'corepack',
      args: ['pnpm@latest', 'install'],
    })
    expect(viaCorepack({ cmd: 'pnpm', args: ['exec', 'payload', 'migrate'] }, 'corepack')).toEqual({
      cmd: 'corepack',
      args: ['pnpm@latest', 'exec', 'payload', 'migrate'],
    })
  })
})

describe('devCommand', () => {
  it('builds the dev command per manager and runner', () => {
    expect(devCommand('npm')).toBe('npm run dev')
    expect(devCommand('pnpm')).toBe('pnpm dev')
    expect(devCommand('pnpm', 'corepack')).toBe('corepack pnpm dev')
  })
})

describe('installArgs / execArgs / runScriptArgs', () => {
  it('installArgs', () => {
    expect(installArgs('pnpm')).toEqual({ cmd: 'pnpm', args: ['install'] })
    expect(installArgs('npm')).toEqual({ cmd: 'npm', args: ['install'] })
    expect(installArgs('yarn')).toEqual({ cmd: 'yarn', args: ['install'] })
    expect(installArgs('bun')).toEqual({ cmd: 'bun', args: ['install'] })
  })

  it('execArgs', () => {
    expect(execArgs('pnpm', ['tsx', 'a.ts'])).toEqual({
      cmd: 'pnpm',
      args: ['exec', 'tsx', 'a.ts'],
    })
    expect(execArgs('npm', ['tsx', 'a.ts'])).toEqual({
      cmd: 'npm',
      args: ['exec', '--', 'tsx', 'a.ts'],
    })
    expect(execArgs('yarn', ['tsx', 'a.ts'])).toEqual({ cmd: 'yarn', args: ['tsx', 'a.ts'] })
    expect(execArgs('bun', ['tsx', 'a.ts'])).toEqual({ cmd: 'bunx', args: ['tsx', 'a.ts'] })
  })

  it('runScriptArgs', () => {
    expect(runScriptArgs('pnpm', 'seed', ['--x'])).toEqual({
      cmd: 'pnpm',
      args: ['run', 'seed', '--x'],
    })
    expect(runScriptArgs('npm', 'seed', ['--x'])).toEqual({
      cmd: 'npm',
      args: ['run', 'seed', '--', '--x'],
    })
    expect(runScriptArgs('yarn', 'seed', ['--x'])).toEqual({
      cmd: 'yarn',
      args: ['seed', '--x'],
    })
    expect(runScriptArgs('bun', 'seed', ['--x'])).toEqual({
      cmd: 'bun',
      args: ['run', 'seed', '--x'],
    })
  })
})
