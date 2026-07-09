import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { extractJsonProtocol } from '../lib/json-protocol.js'
import { execArgs } from '../lib/package-manager.js'

export const ensureAdmin: Step = async (ctx, ports) => {
  const check = execArgs(ctx.packageManager, ['tsx', 'scripts/cli/check-admin.ts'])
  const checkResult = await ports.exec.run(check.cmd, check.args, { cwd: ctx.appDir })
  const parsed = extractJsonProtocol(checkResult.stdout)

  if (!parsed.ok) {
    throw new CliError(parsed.error, 'Expected CHAI_JSON from check-admin')
  }

  const data = parsed.data as { exists?: boolean; userId?: string; email?: string }
  if (data.exists && data.userId) {
    return { adminUserId: String(data.userId), adminEmail: data.email }
  }

  const email = await ports.prompts.text({
    message: 'Admin email',
    validate: (v) => (v.includes('@') ? undefined : 'Enter a valid email'),
  })
  if (ports.prompts.isCancel(email)) throw new CliError('Cancelled')

  const password = await ports.prompts.password({
    message: 'Admin password',
    validate: (v) => (v.length >= 8 ? undefined : 'Password must be at least 8 characters'),
  })
  if (ports.prompts.isCancel(password)) throw new CliError('Cancelled')

  const create = execArgs(ctx.packageManager, [
    'tsx',
    'scripts/cli/create-admin.ts',
    '--email',
    String(email),
    '--password',
    String(password),
  ])
  const createResult = await ports.exec.run(create.cmd, create.args, { cwd: ctx.appDir })
  const created = extractJsonProtocol(createResult.stdout)
  if (!created.ok) {
    throw new CliError(created.error, 'Failed to create admin user')
  }
  const createdData = created.data as { userId?: string }
  if (!createdData.userId) {
    throw new CliError('create-admin did not return userId')
  }

  return { adminUserId: String(createdData.userId), adminEmail: String(email) }
}
