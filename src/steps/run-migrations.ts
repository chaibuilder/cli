import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { execArgs } from '../lib/package-manager.js'

export const runMigrations: Step = async (ctx, ports) => {
  const { cmd, args } = execArgs(ctx.packageManager, ['payload', 'migrate'])
  const spinner = ports.log.spinner()
  spinner.start('Running migrations…')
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
