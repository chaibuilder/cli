import type { Step } from '../core/context.js'
import { finalSuccess } from '../ui/messages.js'

export const outro: Step = async (ctx, ports) => {
  ports.log.outro(
    finalSuccess({
      appDir: ctx.appDir,
      pm: ctx.packageManager,
      email: ctx.adminEmail,
    }),
  )
  return {}
}
