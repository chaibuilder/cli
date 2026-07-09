import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { upsertEnv } from '../lib/env-file.js'
import { extractJsonProtocol } from '../lib/json-protocol.js'
import { runScriptArgs } from '../lib/package-manager.js'

export const seedApp: Step = async (ctx, ports) => {
  if (!ctx.adminUserId) {
    throw new CliError('Missing admin user id for seed')
  }

  const { cmd, args } = runScriptArgs(ctx.packageManager, 'seed', [
    '--user-id',
    ctx.adminUserId,
    '--app-name',
    ctx.appName,
  ])

  const spinner = ports.log.spinner()
  spinner.start('Seeding app…')
  const result = await ports.exec.run(cmd, args, { cwd: ctx.appDir })
  if (result.exitCode !== 0) {
    spinner.error('Seed failed')
    throw new CliError('Seed failed', result.stderr || result.stdout || undefined)
  }

  const parsed = extractJsonProtocol(result.stdout)
  if (!parsed.ok) {
    spinner.error('Seed failed')
    throw new CliError(parsed.error, 'Expected CHAI_JSON from seed')
  }

  const data = parsed.data as { appId?: string; appKey?: string }
  const appId = data.appId ? String(data.appId) : undefined
  const appKey = data.appKey ? String(data.appKey) : appId

  if (!appKey) {
    spinner.error('Seed failed')
    throw new CliError('Seed did not return app key')
  }

  const envPath = ports.fs.join(ctx.appDir, '.env')
  const existing = (await ports.fs.exists(envPath)) ? await ports.fs.readFile(envPath) : ''
  const next = upsertEnv(existing, { CHAIBUILDER_APP_KEY: appKey })
  await ports.fs.writeFile(envPath, next)

  spinner.stop('App seeded')
  return { appId }
}
