import pc from 'picocolors'
import type { Ports } from '../core/adapters.js'
import { CliError } from '../core/errors.js'
import { parseEnv, upsertEnv } from '../lib/env-file.js'
import { listApps, openDb, type AppSummary } from '../lib/app-record.js'
import { errorDetails, trackStep } from '../lib/telemetry.js'


export async function runSwitchApp(ports: Ports): Promise<void> {
  const startedAt = Date.now()
  ports.log.intro('Switch ChaiBuilder app')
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

    const spinner = ports.log.spinner()
    spinner.start('Loading apps')
    let apps: AppSummary[]
    try {
      apps = await trackStep(ports.telemetry, 'switch', 'load_apps', async () => {
        const client = openDb(ports.fs, appDir, dbCfg)
        try {
          return await listApps(client)
        } finally {
          try {
            client.close?.()
          } catch {}
        }
      })
    } catch (err: any) {
      spinner.error('Failed to load apps')
      throw new CliError('Could not read apps from the database: ' + String(err?.message ?? err))
    }
    spinner.stop(`Found ${apps.length} app${apps.length === 1 ? '' : 's'}`)

    if (apps.length === 0) {
      throw new CliError('No apps found.', 'Create one with `npx chaibuilder-app new`.')
    }

    const current = env.CHAIBUILDER_APP_KEY
    const selected = await ports.prompts.select({
      message: 'Select an app',
      options: apps.map((a) => ({
        value: a.id,
        label: a.name,
        hint: a.id === current ? 'current' : undefined,
      })),
      initialValue: current && apps.some((a) => a.id === current) ? current : apps[0]!.id,
    })
    if (ports.prompts.isCancel(selected)) return void ports.log.outro('Cancelled')

    if (selected === current) {
      ports.telemetry.capture('switch:done', { duration_ms: Date.now() - startedAt, changed: false })
      return void ports.log.outro('No change — already the active app.')
    }

    await trackStep(ports.telemetry, 'switch', 'switch_app', async () => {
      const content = await ports.fs.readFile(envPath)
      await ports.fs.writeFile(envPath, upsertEnv(content, { CHAIBUILDER_APP_KEY: String(selected) }))
    })
    const picked = apps.find((a) => a.id === selected)
    ports.log.message(pc.bold('Switched'))
    ports.log.note(`Active app: ${pc.cyan(picked?.name ?? String(selected))}`)
    ports.log.note('Restart your dev server to load it.')
    ports.telemetry.capture('switch:done', { duration_ms: Date.now() - startedAt, changed: true })
    ports.log.outro('Done')
  } catch (err) {
    ports.telemetry.capture('switch:failed', { ...errorDetails(err), duration_ms: Date.now() - startedAt })
    throw err
  } finally {
    await ports.telemetry.flush()
  }
}
