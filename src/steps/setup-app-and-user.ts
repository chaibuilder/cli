import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { createClient } from '@libsql/client'
import crypto from 'crypto'
import pc from 'picocolors'
import { localDbPath } from '../lib/sqlite-url.js'

export const setupAppAndUser: Step = async (ctx, ports) => {
  ports.log.message(pc.dim('This account lets you log in and manage your site.'))
  const email = await ports.prompts.text({
    message: 'Admin email',
    placeholder: 'admin@example.com',
    validate: (v) => {
      const s = String(v || '').trim();
      if (!s) return 'Email is required';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return 'Please enter a valid email address';
      return undefined;
    },
  })
  if (ports.prompts.isCancel(email)) throw new CliError('Cancelled')

  let userExists = false

  let url = ctx.databaseUrl
  const localPath = localDbPath(ctx.appDir, ctx.databaseUrl, ports.fs.join)
  if (localPath) {
    url = `file:${localPath}`
    // Since migrations ran, the db file should exist, but check just in case
    if (!await ports.fs.exists(localPath)) {
      url = '' // skip checking
    }
  }

  if (url) {
    let client: ReturnType<typeof createClient> | undefined
    try {
      client = createClient({ url, authToken: ctx.databaseAuthToken })

      const user = await client.execute({
        sql: `SELECT id FROM users WHERE email = ?`,
        args: [String(email)]
      })
      if (user.rows.length > 0) {
        userExists = true
      }
    } catch (err) {
      // ignore connection or query errors for this pre-check
    } finally {
      // Don't leave a WAL-holding handle open on the local file.
      try {
        client?.close?.()
      } catch {}
    }
  }

  const message = userExists
    ? 'Password (this account already exists — enter it to continue)'
    : 'Password'

  const password = await ports.prompts.password({
    message,
    validate: (v) => {
      const s = String(v || '').trim();
      if (!s) return 'Password is required';
      if (s.length < 4) return 'Password must be at least 4 characters';
      return undefined;
    },
  })
  if (ports.prompts.isCancel(password)) throw new CliError('Cancelled')

  // Generate a random payload API token
  const payloadToken = crypto.randomBytes(24).toString('hex')

  return {
    adminEmail: String(email).trim(),
    adminPassword: String(password).trim(),
    payloadToken,
  }
}
