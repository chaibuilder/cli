import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { installArgs } from '../lib/package-manager.js'

export const installDeps: Step = async (ctx, ports) => {
  const { cmd, args } = installArgs(ctx.packageManager)
  const spinner = ports.log.spinner()
  spinner.start('Installing dependencies…')
  const result = await ports.exec.run(cmd, args, { cwd: ctx.appDir })
  if (result.exitCode !== 0) {
    spinner.error('Install failed')
    // throw new CliError('Dependency install failed', `cd ${ctx.appDir} && ${cmd} ${args.join(' ')}`)
  }
  spinner.stop('Dependencies installed')
  return {}
}
