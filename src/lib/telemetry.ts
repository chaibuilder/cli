import { randomUUID } from 'node:crypto'
import type { TelemetryEvent, TelemetryPort } from '../core/adapters.js'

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

/** Telemetry is off when the user opts out via DO_NOT_TRACK or CHAIBUILDER_TELEMETRY_DISABLED. */
export function telemetryDisabled(): boolean {
  return Boolean(process.env.CHAIBUILDER_TELEMETRY_DISABLED || process.env.DO_NOT_TRACK)
}

/**
 * Anonymous, best-effort telemetry. Every path is wrapped so it can never throw
 * or block the CLI: sends are fire-and-forget, bounded by a short timeout, and
 * awaited only at process-exit boundaries via flush().
 */
export function createTelemetry(opts: TelemetryOptions): TelemetryPort {
  const disabled = opts.disabled ?? telemetryDisabled()
  const endpoint = opts.endpoint ?? process.env.CHAIBUILDER_TELEMETRY_URL ?? DEFAULT_ENDPOINT
  const doFetch = opts.fetchImpl ?? (globalThis.fetch as typeof fetch | undefined)
  // Per-run anonymous id — nothing is written to the user's machine.
  const id = safeUUID()
  const base = {
    distinct_id: id,
    run_id: id,
    cli_version: opts.cliVersion,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
  }
  const inflight = new Set<Promise<void>>()

  function capture(event: TelemetryEvent, properties: Record<string, unknown> = {}): void {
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
      // Don't let a pending flush timer keep the CLI process alive after it's done.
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

/** POST one event; swallows every error so telemetry can never crash the CLI. */
async function send(doFetch: typeof fetch, endpoint: string, body: string): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS)
  timer.unref?.()
  try {
    await doFetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: controller.signal,
    })
  } catch {
    // best-effort — never throw
  } finally {
    clearTimeout(timer)
  }
}

function safeUUID(): string {
  try {
    return randomUUID()
  } catch {
    return `run_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  }
}
