import type { Step } from '../core/context.js'
import { upsertEnv } from '../lib/env-file.js'
import { generatePayloadSecret } from '../lib/secrets.js'

export const writeEnv: Step = async (ctx, ports) => {
  const examplePath = ports.fs.join(ctx.appDir, '.env.example')
  let base = ''
  if (await ports.fs.exists(examplePath)) {
    base = await ports.fs.readFile(examplePath)
  }

  const secret = generatePayloadSecret(ports.randomBytes)
  const content = upsertEnv(base, {
    DATABASE_URL: ctx.databaseUrl,
    ...(ctx.databaseAuthToken ? { DATABASE_AUTH_TOKEN: ctx.databaseAuthToken } : {}),
    PAYLOAD_SECRET: secret,
    NEXT_PUBLIC_SERVER_URL: 'http://localhost:3000',
    NEXT_PUBLIC_SUBDOMAIN: 'localhost',
  })

  await ports.fs.writeFile(ports.fs.join(ctx.appDir, '.env'), content)
  return {}
}
