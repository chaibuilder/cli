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
    ...(ctx.payloadToken ? { PAYLOAD_API_TOKEN: ctx.payloadToken } : {}),
  })

  await ports.fs.writeFile(ports.fs.join(ctx.appDir, '.env'), content)
  return {}
}
