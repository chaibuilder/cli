import pc from 'picocolors'
import type { Ports } from '../core/adapters.js'
import { CliError } from '../core/errors.js'
import { parseEnv, upsertEnv } from '../lib/env-file.js'
import { createAppRecord, findUserIdByEmail, openDb } from '../lib/app-record.js'
import { runAdminOp } from '../lib/admin-runner.js'
import { resolvePackageManagerForDir } from '../lib/package-manager.js'
import { errorDetails, trackStep } from '../lib/telemetry.js'


const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * `chaibuilder-app new` — create a new app in the current app's database and
 * switch to it. Must be run inside a scaffolded ChaiBuilder app (reads its .env).
 * Prompts an admin email: reuses the existing user if that email exists, else
 * takes a password and creates the user. Then adds the app + homepage and points
 * CHAIBUILDER_APP_KEY at it.
 */
export async function runNewApp(ports: Ports): Promise<void> {
  const startedAt = Date.now()
  ports.log.intro('Create a new ChaiBuilder app')
  try {
    const appDir = ports.fs.cwd()
    const envPath = ports.fs.join(appDir, '.env')
    if (!(await ports.fs.exists(envPath))) {
      throw new CliError(
        'No .env found in this directory.',
        'Run this inside a ChaiBuilder app (create one with `npx chaibuilder-app create`).',
      )
    }
    const env = parseEnv(await ports.fs.readFile(envPath))
    if (!env.DATABASE_URL) throw new CliError('DATABASE_URL is missing from .env.')
    const dbCfg = { databaseUrl: env.DATABASE_URL, databaseAuthToken: env.DATABASE_AUTH_TOKEN }

    const appNameRaw = await ports.prompts.text({
      message: 'App name',
      placeholder: 'my-new-app',
      validate: (v) => (String(v || '').trim() ? undefined : 'App name is required'),
    })
    if (ports.prompts.isCancel(appNameRaw)) return void ports.log.outro('Cancelled')
    const appName = String(appNameRaw).trim()

    const emailRaw = await ports.prompts.text({
      message: 'Admin email',
      placeholder: 'admin@example.com',
      validate: (v) => {
        const s = String(v || '').trim()
        if (!s) return 'Email is required'
        if (!EMAIL_RE.test(s)) return 'Please enter a valid email address'
        return undefined
      },
    })
    if (ports.prompts.isCancel(emailRaw)) return void ports.log.outro('Cancelled')
    const email = String(emailRaw).trim()

    let userId = await lookupUser(ports, appDir, dbCfg, email)
    if (userId) {
      ports.log.note(pc.dim('Using the existing user for this email.'))
    } else {
      const passwordRaw = await ports.prompts.password({
        message: 'Password (new user for this email)',
        validate: (v) => {
          const s = String(v || '').trim()
          if (!s) return 'Password is required'
          if (s.length < 4) return 'Password must be at least 4 characters'
          return undefined
        },
      })
      if (ports.prompts.isCancel(passwordRaw)) return void ports.log.outro('Cancelled')
      const password = String(passwordRaw).trim()
      userId = await trackStep(ports.telemetry, 'new', 'create_user', () =>
        createUser(ports, appDir, email, password),
      )
    }

    const spinner = ports.log.spinner()
    spinner.start('Creating app')
    let appId: string
    let client: ReturnType<typeof openDb> | undefined
    try {
      client = openDb(ports.fs, appDir, dbCfg)
      const db = client
      appId = await trackStep(ports.telemetry, 'new', 'create_app', async () =>
        (await createAppRecord(db, { appName, userId })).appId,
      )
    } catch (err: any) {
      spinner.error('Failed to create app')
      throw new CliError('Could not create the app: ' + String(err?.message ?? err))
    } finally {
      try {
        client?.close?.()
      } catch {}
    }
    await ports.fs.writeFile(envPath, upsertEnv(await ports.fs.readFile(envPath), { CHAIBUILDER_APP_KEY: appId }))
    spinner.stop(`Created and switched to "${appName}"`)

    ports.log.message(pc.bold('Next steps'))
    ports.log.note(`Active app is now ${pc.cyan(appName)} (${appId}).`)
    ports.log.note('Restart your dev server to load it.')
    ports.telemetry.capture('new:done', { duration_ms: Date.now() - startedAt })
    ports.log.outro('Done')
  } catch (err) {
    ports.telemetry.capture('new:failed', { ...errorDetails(err), duration_ms: Date.now() - startedAt })
    throw err
  } finally {
    await ports.telemetry.flush()
  }
}

/** Direct DB lookup — no Payload boot needed when the user already exists. */
async function lookupUser(
  ports: Ports,
  appDir: string,
  dbCfg: { databaseUrl: string; databaseAuthToken?: string },
  email: string,
): Promise<string | null> {
  let client: ReturnType<typeof openDb> | undefined
  try {
    client = openDb(ports.fs, appDir, dbCfg)
    return await findUserIdByEmail(client, email)
  } catch (err: any) {
    throw new CliError('Could not read users from the database: ' + String(err?.message ?? err))
  } finally {
    try {
      client?.close?.()
    } catch {}
  }
}

/** Create the user through the app's Payload runtime (correct password hashing). */
async function createUser(ports: Ports, appDir: string, email: string, password: string): Promise<string> {
  const spinner = ports.log.spinner()
  spinner.start('Creating user')
  const packageManager = await resolvePackageManagerForDir(ports.fs, appDir)
  const res = await runAdminOp(ports, { appDir, packageManager, op: 'create-user', email, password })
  if (!res.ok) {
    spinner.error('Failed to create user')
    throw new CliError(res.error || 'Could not create the user.')
  }
  const data = res.data as { userId?: unknown; created?: unknown }
  const userId = String(data?.userId ?? '')
  if (!userId) {
    spinner.error('Failed to create user')
    throw new CliError('Could not resolve the user.')
  }
  spinner.stop(data?.created === false ? 'Using the existing user' : 'User created')
  return userId
}
