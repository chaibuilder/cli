import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { installArgs } from '../lib/package-manager.js'
import pc from 'picocolors'

export const installDeps: Step = async (ctx, ports) => {
  const { cmd, args } = installArgs(ctx.packageManager)
  const spinner = ports.log.spinner()
  spinner.start('Installing dependencies…')
  const result = await ports.exec.run(cmd, args, { 
    cwd: ctx.appDir, 
    stdio: 'pipe',
    onProgress: (data) => {
      const text = data.trim().split('\n')[0]?.trim()
      if (text) {
        const truncated = text.length > 80 ? text.substring(0, 77) + ' ...' : text
        spinner.message(
          'Installing dependencies…\n' +
          pc.dim('│  ') + pc.dim(pc.italic('This may take some time. Please hold on.')) + '\n' +
          pc.dim('│  ' + truncated)
        )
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
