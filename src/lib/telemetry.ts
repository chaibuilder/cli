import { randomUUID } from 'node:crypto'
import type { TelemetryPort } from '../core/adapters.js'

const DEFAULT_ENDPOINT = 'https://chaibuilder.com/in/cli/track'
const SEND_TIMEOUT_MS = 2000

export type TelemetryOptions = {
  cliVersion: string
  /** Override the ingestion endpoint (also honors CHAIBUILDER_TELEMETRY_URL). */
  endpoint?: string
  /** Force-disable regardless of env (mainly for tests). */
  disabled?: boolean
  /** Injectable fetch for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch
}

export type StepAction = 'start' | 'finish'
export type StepResult = 'success' | 'error'

/** Telemetry is off when the user opts out via DO_NOT_TRACK or CHAIBUILDER_TELEMETRY_DISABLED. */
export function telemetryDisabled(): boolean {
  return Boolean(process.env.CHAIBUILDER_TELEMETRY_DISABLED || process.env.DO_NOT_TRACK)
}

/** `cmd:step:start` for a start, `cmd:step:finish:result` for a finish. */
export function stepEvent(cmd: string, step: string, action: StepAction, result?: StepResult): string {
  return result ? `${cmd}:${step}:${action}:${result}` : `${cmd}:${step}:${action}`
}

/** Emit start then finish:success|error around an async operation. */
export async function trackStep<T>(
  telemetry: TelemetryPort,
  cmd: string,
  step: string,
  fn: () => Promise<T>,
  props?: Record<string, unknown>,
): Promise<T> {
  telemetry.capture(stepEvent(cmd, step, 'start'), props)
  try {
    const result = await fn()
    telemetry.capture(stepEvent(cmd, step, 'finish', 'success'), props)
    return result
  } catch (err) {
    telemetry.capture(stepEvent(cmd, step, 'finish', 'error'), { ...props, ...errorDetails(err) })
    throw err
  }
}

export function createTelemetry(opts: TelemetryOptions): TelemetryPort {
  const disabled = opts.disabled ?? telemetryDisabled()
  const endpoint = opts.endpoint ?? process.env.CHAIBUILDER_TELEMETRY_URL ?? DEFAULT_ENDPOINT
  const doFetch = opts.fetchImpl ?? (globalThis.fetch as typeof fetch | undefined)
  const id = safeUUID()
  const base = {
    distinct_id: id,
    run_id: id,
    cli_version: opts.cliVersion,
    os: process.platform,
  }
  const inflight = new Set<Promise<void>>()

  function capture(event: string, properties: Record<string, unknown> = {}): void {
    if (disabled || typeof doFetch !== 'function') return
    let body: string
    try {
      body = JSON.stringify({ event, ...base, timestamp: new Date().toISOString(), properties })
    } catch {
      return
    }
    const promise = send(doFetch, endpoint, body)
    inflight.add(promise)
    void promise.finally(() => inflight.delete(promise))
  }

  async function flush(timeoutMs = SEND_TIMEOUT_MS): Promise<void> {
    if (inflight.size === 0) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeoutMs)
      timer.unref?.()
    })
    try {
      await Promise.race([Promise.allSettled([...inflight]).then(() => undefined), timeout])
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  return { capture, flush }
}

/** Sanitized error details for a `finish/error` event: class + a redacted message. */
export function errorDetails(err: unknown): Record<string, unknown> {
  const e = err as { name?: string; message?: unknown; constructor?: { name?: string } }
  return {
    error_type: e?.name || e?.constructor?.name || 'Error',
    error: redact(String(e?.message ?? err)).slice(0, 300),
  }
}

/** Strip anything potentially identifying/secret from a free-text error message. */
export function redact(s: string): string {
  return s
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '<email>')
    .replace(/\b(?:libsql|https?|wss?|postgres(?:ql)?|file):\/\/\S+/gi, '<url>')
    .replace(/[A-Za-z]:\\[^\s"']+/g, '<path>')
    .replace(/(?:\/[^\s/:"']+){2,}/g, '<path>')
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '<token>')
}

/** POST one event; never throws, and always settles within SEND_TIMEOUT_MS. */
async function send(doFetch: typeof fetch, endpoint: string, body: string): Promise<void> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve()
    }, SEND_TIMEOUT_MS)
    timer.unref?.()
  })
  const attempt = doFetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    signal: controller.signal,
  }).then(() => undefined, () => undefined)
  try {
    await Promise.race([attempt, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function safeUUID(): string {
  try {
    return randomUUID()
  } catch {
    return `run_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  }
}
