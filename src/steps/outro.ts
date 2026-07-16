import type { Step } from '../core/context.js'
import { devCommand } from '../lib/package-manager.js'
import { finalSuccess } from '../ui/messages.js'

export const outro: Step = async (ctx, ports) => {
  ports.log.outro(
    finalSuccess({
      appDir: ctx.appDir,
      runCmd: devCommand(ctx.packageManager, ctx.packageManagerVia),
      email: ctx.adminEmail,
    }),
  )
  return {}
}
