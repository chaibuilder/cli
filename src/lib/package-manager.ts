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

/** corepack ships with Node (16.9+) and can run pnpm/yarn on demand. */
export function isCorepackAvailable(): boolean {
  return !!findExecutablePath('corepack')
}

/** How a package-manager command is executed: directly, or shimmed through corepack. */
export type PmRunner = 'direct' | 'corepack'

export function detectPackageManager(
  userAgent: string | undefined,
  lockfiles: { pnpm?: boolean; npm?: boolean; yarn?: boolean; bun?: boolean },
): PackageManager {
  // A lockfile in the scaffolded template is authoritative: installing with a
  // different manager ignores it and re-resolves, breaking reproducibility.
  // So the lockfile wins over the invoking tool's user-agent (e.g. npx → npm).
  if (lockfiles.pnpm) return 'pnpm'
  if (lockfiles.bun) return 'bun'
  if (lockfiles.yarn) return 'yarn'
  if (lockfiles.npm) return 'npm'

  // No lockfile — defer to whatever tool invoked the CLI.
  if (userAgent) {
    const ua = userAgent.toLowerCase()
    if (ua.startsWith('pnpm')) return 'pnpm'
    if (ua.startsWith('bun')) return 'bun'
    if (ua.startsWith('yarn')) return 'yarn'
    if (ua.startsWith('npm')) return 'npm'
  }

  return 'npm'
}

/**
 * Wraps a base command so it runs through corepack, which provisions pnpm/yarn
 * on demand even when they aren't globally installed. `@latest` is used because
 * the template pins no `packageManager` field; add one to pin an exact version.
 */
export function viaCorepack(
  base: { cmd: string; args: string[] },
  runner: PmRunner | undefined,
): { cmd: string; args: string[] } {
  if (runner !== 'corepack') return base
  return { cmd: 'corepack', args: [`${base.cmd}@latest`, ...base.args] }
}

/** The command shown in "next steps" for starting the dev server. */
export function devCommand(pm: PackageManager, runner?: PmRunner): string {
  const base = pm === 'npm' ? 'npm run dev' : `${pm} dev`
  return runner === 'corepack' ? `corepack ${base}` : base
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

/**
 * Pick the package manager for an already-scaffolded app directory (for commands
 * like `new`/`switch` that run outside the create wizard). Honors the lockfile,
 * falling back to any installed manager. Returns the manager to run tsx/scripts with.
 */
export async function resolvePackageManagerForDir(
  fs: { exists(p: string): Promise<boolean>; join(...parts: string[]): string },
  appDir: string,
  userAgent?: string,
): Promise<PackageManager> {
  const lockfiles = {
    pnpm: await fs.exists(fs.join(appDir, 'pnpm-lock.yaml')),
    npm: await fs.exists(fs.join(appDir, 'package-lock.json')),
    yarn: await fs.exists(fs.join(appDir, 'yarn.lock')),
    bun: await fs.exists(fs.join(appDir, 'bun.lockb')),
  }
  const detected = detectPackageManager(userAgent, lockfiles)
  const installed = getInstalledNodeManagers()
  if (installed.includes(detected)) return detected
  return installed.includes('npm') ? 'npm' : (installed[0] ?? detected)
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
