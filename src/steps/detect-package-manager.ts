import type { Step } from '../core/context.js'
import { detectPackageManager } from '../lib/package-manager.js'

export const detectPm: Step = async (ctx, ports) => {
  const userAgent = ctx.userAgent ?? process.env.npm_config_user_agent
  const lockfiles = {
    pnpm: await ports.fs.exists(ports.fs.join(ctx.appDir, 'pnpm-lock.yaml')),
    npm: await ports.fs.exists(ports.fs.join(ctx.appDir, 'package-lock.json')),
    yarn: await ports.fs.exists(ports.fs.join(ctx.appDir, 'yarn.lock')),
    bun: await ports.fs.exists(ports.fs.join(ctx.appDir, 'bun.lockb')),
  }
  const packageManager = detectPackageManager(userAgent, lockfiles)
  return { packageManager }
}
