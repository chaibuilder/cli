import type { Ports } from '../core/adapters.js'
import type { PackageManager } from '../core/context.js'
import { extractJsonProtocol, type JsonProtocolResult } from './json-protocol.js'
import { execArgs } from './package-manager.js'

export type AdminOp = 'check' | 'create' | 'set'

const RUNNER_FILENAME = '.chaibuilder-admin-runner.ts'

/**
 * Self-contained Payload local-API runner. Embedded in the CLI (never shipped
 * into the scaffolded app); written to a temp file at the app root just long
 * enough to run, then removed. Lives at the app root so the app's tsconfig
 * resolves `payload`, `@payload-config` and the app's own path aliases.
 *
 * Avoids template literals / `${}` so it can be embedded in a JS template string.
 */
export const ADMIN_RUNNER_SOURCE = `async function loadEnv() {
  try {
    const d = await import('dotenv')
    d.default.config({ path: '.env', override: true })
    d.default.config({ path: '.env.local', override: true })
  } catch {}
}

async function getPayloadLocal() {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  return getPayload({ config })
}

function print(result) {
  console.log('CHAI_JSON:' + JSON.stringify(result))
}

function arg(name) {
  const i = process.argv.indexOf('--' + name)
  return i >= 0 ? process.argv[i + 1] : undefined
}

async function main() {
  await loadEnv()
  const op = arg('op')
  const payload = await getPayloadLocal()

  if (op === 'check') {
    const r = await payload.find({ collection: 'users', limit: 1, overrideAccess: true })
    const u = r.docs[0]
    print({
      ok: true,
      data: u
        ? { exists: true, userId: String(u.id), email: typeof u.email === 'string' ? u.email : undefined }
        : { exists: false },
    })
    return
  }

  const email = arg('email')
  const password = arg('password')
  if (!email || !password) throw new Error('Missing --email or --password')

  if (op === 'create') {
    const existing = await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs.length > 0) {
      print({ ok: false, error: 'User already exists: ' + email, code: 'USER_EXISTS' })
      process.exit(1)
    }
    const u = await payload.create({
      collection: 'users',
      data: { email, password, role: 'super_admin' },
      overrideAccess: true,
    })
    print({ ok: true, data: { userId: String(u.id), email: u.email } })
    return
  }

  if (op === 'set') {
    const existing = await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
    const u = existing.docs[0]
    if (!u) {
      print({ ok: false, error: 'User not found: ' + email, code: 'USER_NOT_FOUND' })
      process.exit(1)
    }
    await payload.update({ collection: 'users', id: u.id, data: { password }, overrideAccess: true })
    print({ ok: true, data: { userId: String(u.id), email } })
    return
  }

  throw new Error('Unknown --op: ' + op)
}

main().catch((error) => {
  print({ ok: false, error: error instanceof Error ? error.message : String(error) })
  process.exit(1)
})
`

/**
 * Runs an admin operation against the app's Payload runtime by writing the
 * embedded runner into the app dir, executing it with the app's tsx, then
 * removing it. Returns the parsed CHAI_JSON protocol result.
 */
export async function runAdminOp(
  ports: Ports,
  opts: {
    appDir: string
    packageManager: PackageManager
    op: AdminOp
    email?: string
    password?: string
  },
): Promise<JsonProtocolResult> {
  const runnerPath = ports.fs.join(opts.appDir, RUNNER_FILENAME)
  await ports.fs.writeFile(runnerPath, ADMIN_RUNNER_SOURCE)
  try {
    const scriptArgs = ['tsx', RUNNER_FILENAME, '--op', opts.op]
    if (opts.email) scriptArgs.push('--email', opts.email)
    if (opts.password) scriptArgs.push('--password', opts.password)
    const { cmd, args } = execArgs(opts.packageManager, scriptArgs)
    const result = await ports.exec.run(cmd, args, { cwd: opts.appDir })
    return extractJsonProtocol(result.stdout)
  } finally {
    await ports.fs.rm(runnerPath, { force: true })
  }
}
