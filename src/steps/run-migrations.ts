import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { execArgs, viaCorepack } from '../lib/package-manager.js'

export const runMigrations: Step = async (ctx, ports) => {
  const isLocalDb = ctx.databaseUrl === 'file:./local.db'

  if (isLocalDb) {
    await ports.fs.writeFile(ports.fs.join(ctx.appDir, 'local.db'), '')
  }

  const { cmd, args } = viaCorepack(execArgs(ctx.packageManager, ['payload', 'migrate']), ctx.packageManagerVia)
  const spinner = ports.log.taskSpinner()
  
  const startMsg = isLocalDb ? 'Creating db and running migration' : 'Migrating db'
  spinner.start(startMsg)

  const result = await ports.exec.run(cmd, args, { cwd: ctx.appDir })
  if (result.exitCode !== 0) {
    spinner.error('Migrations failed')
    throw new CliError(
      'Database migrations failed',
      result.stderr || result.stdout || undefined,
    )
  }
  spinner.stop('Migrations complete')
  return {}
}
