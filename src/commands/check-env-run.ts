import { REQUIRED_ENV_VARS, WARN_ENV_GROUPS } from '../constants.js'
import type { Ports } from '../core/adapters.js'
import { evaluateEnv } from '../lib/check-env.js'
import { parseEnv } from '../lib/env-file.js'

export async function runCheckEnv(ports: Ports): Promise<{ ok: boolean; exitCode: number }> {
  const envPath = ports.fs.join(ports.fs.cwd(), '.env')
  if (!(await ports.fs.exists(envPath))) {
    ports.log.error('Missing .env file')
    return { ok: false, exitCode: 1 }
  }

  const content = await ports.fs.readFile(envPath)
  const parsed = parseEnv(content)
  const result = evaluateEnv(parsed, REQUIRED_ENV_VARS, WARN_ENV_GROUPS)

  if (result.missing.length) {
    ports.log.error(`Missing required env: ${result.missing.join(', ')}`)
  }
  if (result.empty.length) {
    ports.log.error(`Empty required env: ${result.empty.join(', ')}`)
  }
  for (const w of result.warnings) {
    ports.log.warn(`Optional ${w.group} incomplete: ${w.missing.join(', ')}`)
  }

  if (result.ok) {
    ports.log.success('Required env vars look good')
  }

  return { ok: result.ok, exitCode: result.ok ? 0 : 1 }
}
