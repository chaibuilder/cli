import type { Ports } from '../core/adapters.js'
import { CliError } from '../core/errors.js'
import { extractJsonProtocol } from '../lib/json-protocol.js'
import { detectPackageManager, execArgs } from '../lib/package-manager.js'

export async function runSetPassword(
  ports: Ports,
  opts: { email?: string; password?: string; userAgent?: string } = {},
): Promise<{ ok: true; data: unknown }> {
  let email = opts.email
  let password = opts.password

  if (!email) {
    const v = await ports.prompts.text({
      message: 'Admin email',
      validate: (x) => (x.includes('@') ? undefined : 'Enter a valid email'),
    })
    if (ports.prompts.isCancel(v)) throw new CliError('Cancelled')
    email = String(v)
  }

  if (!password) {
    const v = await ports.prompts.password({
      message: 'New password',
      validate: (x) => (x.length >= 8 ? undefined : 'Password must be at least 8 characters'),
    })
    if (ports.prompts.isCancel(v)) throw new CliError('Cancelled')
    password = String(v)
  }

  const cwd = ports.fs.cwd()
  const lockfiles = {
    pnpm: await ports.fs.exists(ports.fs.join(cwd, 'pnpm-lock.yaml')),
    npm: await ports.fs.exists(ports.fs.join(cwd, 'package-lock.json')),
    yarn: await ports.fs.exists(ports.fs.join(cwd, 'yarn.lock')),
    bun: await ports.fs.exists(ports.fs.join(cwd, 'bun.lockb')),
  }
  const pm = detectPackageManager(opts.userAgent ?? process.env.npm_config_user_agent, lockfiles)
  const { cmd, args } = execArgs(pm, [
    'tsx',
    'scripts/cli/set-password.ts',
    '--email',
    email,
    '--password',
    password,
  ])

  const result = await ports.exec.run(cmd, args, { cwd })
  const parsed = extractJsonProtocol(result.stdout)
  if (!parsed.ok) {
    throw new CliError(parsed.error, 'Expected CHAI_JSON from set-password')
  }
  ports.log.success('Password updated')
  return { ok: true, data: parsed.data }
}
