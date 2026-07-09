import type { PackageManager } from '../core/context.js'

export function detectPackageManager(
  userAgent: string | undefined,
  lockfiles: { pnpm?: boolean; npm?: boolean; yarn?: boolean; bun?: boolean },
): PackageManager {
  if (userAgent) {
    const ua = userAgent.toLowerCase()
    if (ua.includes('pnpm')) return 'pnpm'
    if (ua.includes('bun')) return 'bun'
    if (ua.includes('yarn')) return 'yarn'
    if (ua.includes('npm')) return 'npm'
  }

  if (lockfiles.pnpm) return 'pnpm'
  if (lockfiles.bun) return 'bun'
  if (lockfiles.yarn) return 'yarn'
  if (lockfiles.npm) return 'npm'

  return 'pnpm'
}

export function installArgs(pm: PackageManager): { cmd: string; args: string[] } {
  switch (pm) {
    case 'pnpm':
      return { cmd: 'pnpm', args: ['install'] }
    case 'npm':
      return { cmd: 'npm', args: ['install'] }
    case 'yarn':
      return { cmd: 'yarn', args: ['install'] }
    case 'bun':
      return { cmd: 'bun', args: ['install'] }
  }
}

export function execArgs(
  pm: PackageManager,
  scriptArgs: string[],
): { cmd: string; args: string[] } {
  switch (pm) {
    case 'pnpm':
      return { cmd: 'pnpm', args: ['exec', ...scriptArgs] }
    case 'npm':
      return { cmd: 'npm', args: ['exec', '--', ...scriptArgs] }
    case 'yarn':
      return { cmd: 'yarn', args: [...scriptArgs] }
    case 'bun':
      return { cmd: 'bunx', args: [...scriptArgs] }
  }
}

export function runScriptArgs(
  pm: PackageManager,
  script: string,
  extraArgs: string[] = [],
): { cmd: string; args: string[] } {
  switch (pm) {
    case 'pnpm':
      return { cmd: 'pnpm', args: ['run', script, ...extraArgs] }
    case 'npm':
      return { cmd: 'npm', args: ['run', script, '--', ...extraArgs] }
    case 'yarn':
      return { cmd: 'yarn', args: [script, ...extraArgs] }
    case 'bun':
      return { cmd: 'bun', args: ['run', script, ...extraArgs] }
  }
}
