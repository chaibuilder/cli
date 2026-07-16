import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { installArgs, viaCorepack } from '../lib/package-manager.js'

export const installDeps: Step = async (ctx, ports) => {
  const { cmd, args } = viaCorepack(installArgs(ctx.packageManager), ctx.packageManagerVia)
  const spinner = ports.log.taskSpinner()
  spinner.start('Installing dependencies… this may take a minute')
  const result = await ports.exec.run(cmd, args, {
    cwd: ctx.appDir,
    stdio: 'pipe',
    onProgress: (data) => {
      const text = data.trim().split('\n')[0]?.trim()
      if (text) {
        spinner.message(`Installing dependencies… ${text}`)
      }
    }
  })
  if (result.exitCode !== 0) {
    spinner.error('Dependency install failed')
    throw new CliError('Dependency install failed', `cd ${ctx.appDir} && ${cmd} ${args.join(' ')}`)
  }
  spinner.stop('Dependencies installed')
  return {}
}
