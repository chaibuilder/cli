import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { createClient } from '@libsql/client'
import crypto from 'crypto'

export const setupAppAndUser: Step = async (ctx, ports) => {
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
  const isLocalDb = ctx.databaseUrl.startsWith('file:')
  
  let url = ctx.databaseUrl
  if (isLocalDb) {
    const dbPath = ports.fs.join(ctx.appDir, ctx.databaseUrl.replace('file:', '').replace('./', ''))
    url = `file:${dbPath}`
    // Since migrations ran, the db file should exist, but check just in case
    if (!await ports.fs.exists(dbPath)) {
      url = '' // skip checking
    }
  }

  if (url) {
    try {
      const client = createClient({ url, authToken: ctx.databaseAuthToken })
      
      const user = await client.execute({
        sql: `SELECT id FROM users WHERE email = ?`,
        args: [String(email)]
      })
      if (user.rows.length > 0) {
        userExists = true
      }
    } catch (err) {
      // ignore connection or query errors for this pre-check
    }
  }

  const message = userExists
    ? 'User exists. Please enter your password to connect'
    : 'Please enter a password to create a new admin user'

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
