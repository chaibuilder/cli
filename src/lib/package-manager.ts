import type { PackageManager } from '../core/context.js'
import fs from 'node:fs'
import path from 'node:path'

function findExecutablePath(command: string) {
    const envPath = process.env.PATH || '';
    const paths = envPath.split(path.delimiter);
    
    const isWindows = process.platform === 'win32';
    const extensions = isWindows 
        ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').toLowerCase().split(';') 
        : [''];

    for (const dir of paths) {
        if (!dir) continue;
        for (const ext of extensions) {
            const fullPath = path.join(dir, command + ext);
            try {
                if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
                    return fullPath;
                }
            } catch (err) {
                continue;
            }
        }
    }
    return null;
}

export function getInstalledNodeManagers(): PackageManager[] {
    const managers: PackageManager[] = ['pnpm', 'npm', 'yarn', 'bun'];
    return managers.filter(pm => !!findExecutablePath(pm));
}

export function detectPackageManager(
  userAgent: string | undefined,
  lockfiles: { pnpm?: boolean; npm?: boolean; yarn?: boolean; bun?: boolean },
): PackageManager | undefined {
  if (userAgent) {
    const ua = userAgent.toLowerCase()
    if (ua.includes('pnpm')) return 'pnpm'
    if (ua.includes('npm')) return 'npm'
    if (ua.includes('yarn')) return 'yarn'
    if (ua.includes('bun')) return 'bun'
  }

  if (lockfiles.pnpm) return 'pnpm'
  if (lockfiles.npm) return 'npm'
  if (lockfiles.yarn) return 'yarn'
  if (lockfiles.bun) return 'bun'

  return undefined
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
