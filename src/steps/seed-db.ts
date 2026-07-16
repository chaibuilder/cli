import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { createClient } from '@libsql/client'
import { randomUUID } from 'node:crypto'
import { upsertEnv } from '../lib/env-file.js'
import pc from 'picocolors'
import { DEFAULT_APP_THEME, DEFAULT_BLOCKS, getDefaultHomeSeo } from '../constants.js'

export const seedDb: Step = async (ctx, ports) => {
  if (!ctx.adminEmail || !ctx.adminPassword) return {}

  const spinner = ports.log.spinner()
  spinner.start('Creating admin user')

  let configImportPath = './src/payload.config.ts'
  if (!await ports.fs.exists(ports.fs.join(ctx.appDir, 'src', 'payload.config.ts'))) {
    configImportPath = './payload.config.ts'
  }

  const resultPath = ports.fs.join(ctx.appDir, 'seed-result.json')

  const scriptContent = `
import 'dotenv/config'
import { writeFileSync } from 'node:fs'
import { getPayload } from 'payload'
import config from '${configImportPath}'

async function seed() {
  const payload = await getPayload({ config })
  
  // 1. Authenticate or Create User
  let userId;
  
  const existingUsers = await payload.find({
    collection: 'users',
    where: { email: { equals: process.env.ADMIN_EMAIL } }
  })
  
  if (existingUsers.totalDocs > 0) {
    try {
      const { user } = await payload.login({
        collection: 'users',
        data: {
          email: process.env.ADMIN_EMAIL,
          password: process.env.ADMIN_PASSWORD
        }
      })
      userId = user.id
    } catch (err) {
      throw new Error('Invalid password for existing user')
    }
  } else {
    const user = await payload.create({
      collection: 'users',
      data: {
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
        apiKey: process.env.PAYLOAD_API_TOKEN,
      }
    })
    userId = user.id
  }
  const resultPath = process.env.SEED_RESULT_PATH
  if (!resultPath) throw new Error('SEED_RESULT_PATH not set')
  writeFileSync(resultPath, JSON.stringify({ userId }))
}

seed().then(() => {
  process.exit(0)
}).catch((err) => {
  console.error(err.message)
  process.exit(1)
})
  `

  const tempScriptPath = ports.fs.join(ctx.appDir, 'seed-temp.ts')
  await ports.fs.writeFile(tempScriptPath, scriptContent)

  // Clear any stale result file from a prior run so exists() is meaningful.
  await ports.fs.rm(resultPath, { force: true })

  let userId: number | string | undefined = undefined

  try {
    const { cmd, args } = await import('../lib/package-manager.js').then(m =>
      m.viaCorepack(m.execArgs(ctx.packageManager, ['payload', 'run', 'seed-temp.ts']), ctx.packageManagerVia))

    const result = await ports.exec.run(cmd, args, {
      cwd: ctx.appDir,
      env: {
        ...process.env,
        ADMIN_EMAIL: ctx.adminEmail,
        ADMIN_PASSWORD: ctx.adminPassword,
        APP_NAME: ctx.appName,
        PAYLOAD_API_TOKEN: ctx.payloadToken || '',
        SEED_RESULT_PATH: resultPath,
      }
    })

    if (result.exitCode !== 0) {
      throw new Error(result.stderr || result.stdout)
    }

    if (!await ports.fs.exists(resultPath)) {
      const detail = (result.stderr || result.stdout || '').trim()
      throw new Error('Failed to extract user ID from payload script' + (detail ? `\n${detail}` : ''))
    }
    const parsed = JSON.parse(await ports.fs.readFile(resultPath))
    userId = parsed.userId
    if (userId === undefined || userId === null) {
      throw new Error('Failed to extract user ID from payload script')
    }
  } catch (err: any) {
    spinner.error('Failed to configure payload user')
    throw new CliError(String(err.message))
  } finally {
    try {
      await ports.fs.rm(tempScriptPath, { force: true })
      await ports.fs.rm(resultPath, { force: true })
    } catch(e) {}
  }

  spinner.stop('Admin user created')

  // 2. Finalize: native sqlite inserts for apps, apps_online, app_users, pages
  ports.log.message(pc.bold('[3/3] Finalizing'))
  const finalizeSpinner = ports.log.spinner()
  finalizeSpinner.start('Setting up your app')

  if (userId) {
    let url = ctx.databaseUrl
    const isLocalDb = ctx.databaseUrl.startsWith('file:')
    if (isLocalDb) {
      const dbPath = ports.fs.join(ctx.appDir, ctx.databaseUrl.replace('file:', '').replace('./', ''))
      url = `file:${dbPath}`
    }

    try {
      const client = createClient({ url, authToken: ctx.databaseAuthToken })

      finalizeSpinner.message('Creating your app')
      // Insert into apps
      const newAppId = randomUUID()
      const appsResult = await client.execute({
        sql: `INSERT INTO apps (id, name, user, theme, fallbackLang) VALUES (?, ?, ?, ?, ?) RETURNING id`,
        args: [newAppId, ctx.appName, userId, JSON.stringify(DEFAULT_APP_THEME), 'en']
      })
      const appId = appsResult.rows[0]?.id as string;
      if (!appId) {
        throw new Error('Failed to retrieve appId after insert');
      }

      const envPath = ports.fs.join(ctx.appDir, '.env')
      if (await ports.fs.exists(envPath)) {
        const envContent = await ports.fs.readFile(envPath)
        await ports.fs.writeFile(envPath, upsertEnv(envContent, { CHAIBUILDER_APP_KEY: appId }))
      }

      // Insert into apps_online
      await client.execute({
        sql: `INSERT INTO apps_online (id, name, user, theme, fallbackLang) VALUES (?, ?, ?, ?, ?)`,
        args: [appId, ctx.appName, userId, JSON.stringify(DEFAULT_APP_THEME), 'en']
      })

      // Insert into app_users
      const appUserId = randomUUID()
      await client.execute({
        sql: `INSERT INTO app_users (id, user, app, role, permissions) VALUES (?, ?, ?, ?, ?)`,
        args: [appUserId, userId, appId, 'admin', JSON.stringify(["*"])]
      })

      finalizeSpinner.message('Adding home page')
      // Insert into app_pages
      const pageId = randomUUID()
      const homeSeo = getDefaultHomeSeo(ctx.appName)
      await client.execute({
        sql: `INSERT INTO app_pages (id, app, slug, name, pageType, seo, blocks) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [pageId, appId, '/', 'Home', 'page', JSON.stringify(homeSeo), JSON.stringify(DEFAULT_BLOCKS)]
      })

      // Insert into app_pages_online
      await client.execute({
        sql: `INSERT INTO app_pages_online (id, app, slug, name, pageType, seo, blocks) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [pageId, appId, '/', 'Home', 'page', JSON.stringify(homeSeo), JSON.stringify(DEFAULT_BLOCKS)]
      })

      finalizeSpinner.message('Final setup')
    } catch (err: any) {
      finalizeSpinner.error('Failed to configure database tables')
      throw new CliError('SQL Error: ' + String(err.message))
    }
  }

  finalizeSpinner.stop('Database entries configured')
  return {}
}
