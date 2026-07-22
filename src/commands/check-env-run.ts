import { REQUIRED_ENV_VARS, WARN_ENV_GROUPS } from '../constants.js'
import type { Ports } from '../core/adapters.js'
import { evaluateEnv } from '../lib/check-env.js'
import { parseEnv } from '../lib/env-file.js'
import { errorDetails, stepEvent } from '../lib/telemetry.js'

const CMD = 'check_env'

export async function runCheckEnv(ports: Ports): Promise<{ ok: boolean; exitCode: number }> {
  const startedAt = Date.now()
  const dur = () => ({ duration_ms: Date.now() - startedAt })
  ports.telemetry.capture(stepEvent(CMD, 'run', 'start'))
  try {
    const envPath = ports.fs.join(ports.fs.cwd(), '.env')
    if (!(await ports.fs.exists(envPath))) {
      ports.log.error('Missing .env file')
      ports.telemetry.capture(stepEvent(CMD, 'run', 'finish', 'error'), { code: 'MISSING_ENV_FILE', ...dur() })
      ports.telemetry.capture(`${CMD}:failed`, { code: 'MISSING_ENV_FILE', ...dur() })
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
      ports.telemetry.capture(stepEvent(CMD, 'run', 'finish', 'success'), dur())
      ports.telemetry.capture(`${CMD}:done`, dur())
    } else {
      const props = { code: 'INVALID_ENV', missing_count: result.missing.length, empty_count: result.empty.length }
      ports.telemetry.capture(stepEvent(CMD, 'run', 'finish', 'error'), { ...props, ...dur() })
      ports.telemetry.capture(`${CMD}:failed`, { ...props, ...dur() })
    }

    return { ok: result.ok, exitCode: result.ok ? 0 : 1 }
  } catch (err) {
    ports.telemetry.capture(stepEvent(CMD, 'run', 'finish', 'error'), { ...errorDetails(err), ...dur() })
    ports.telemetry.capture(`${CMD}:failed`, { ...errorDetails(err), ...dur() })
    throw err
  } finally {
    await ports.telemetry.flush()
  }
}
