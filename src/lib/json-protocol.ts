import { JSON_PROTOCOL_PREFIX } from '../constants.js'

export type JsonProtocolResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string; code?: string }

export function extractJsonProtocol(
  stdout: string,
  prefix = JSON_PROTOCOL_PREFIX,
): JsonProtocolResult {
  const lines = stdout.split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]?.trim() ?? ''
    if (!line.startsWith(prefix)) continue
    const raw = line.slice(prefix.length)
    try {
      const parsed = JSON.parse(raw) as { ok?: unknown; data?: unknown; error?: string; code?: string }
      if (parsed && typeof parsed === 'object' && 'ok' in parsed) {
        if (parsed.ok === true) {
          return { ok: true, data: parsed.data }
        }
        if (parsed.ok === false) {
          return {
            ok: false,
            error: typeof parsed.error === 'string' ? parsed.error : 'Unknown error',
            code: parsed.code,
          }
        }
      }
      return { ok: false, error: 'CHAI_JSON payload missing ok field' }
    } catch {
      return { ok: false, error: 'Malformed CHAI_JSON payload' }
    }
  }
  return { ok: false, error: 'Missing CHAI_JSON output' }
}
