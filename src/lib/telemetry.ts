import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { TelemetryPort } from '../core/adapters.js'
import { drainQueue, enqueueFailed } from './telemetry-queue.js'

const DEFAULT_ENDPOINT = 'https://www.chaibuilder.com/in/cli/track'
const SEND_TIMEOUT_MS = 2000

export type TelemetryOptions = {
  cliVersion: string
  /** Override the ingestion endpoint (also honors CHAIBUILDER_TELEMETRY_URL). */
  endpoint?: string
  /** Force-disable regardless of env (mainly for tests). */
  disabled?: boolean
  /** Injectable fetch for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch
  /** Persistent anonymous id (per machine). Falls back to a per-run id if omitted. */
  distinctId?: string
  /** File for the failed-send retry queue. When set, failed sends are queued and drained on init. */
  queueFile?: string
}

export type StepAction = 'start' | 'finish'
export type StepResult = 'success' | 'error'

/** Telemetry is off when the user opts out via DO_NOT_TRACK or CHAIBUILDER_TELEMETRY_DISABLED. */
export function telemetryDisabled(): boolean {
  return Boolean(process.env.CHAIBUILDER_TELEMETRY_DISABLED || process.env.DO_NOT_TRACK)
}

/** Debug mode: echo each event to stderr instead of/alongside sending. */
export function telemetryDebug(): boolean {
  return Boolean(process.env.CHAIBUILDER_TELEMETRY_DEBUG)
}

/** `cmd:step:start` for a start, `cmd:step:finish:result` for a finish. */
export function stepEvent(cmd: string, step: string, action: StepAction, result?: StepResult): string {
  return result ? `${cmd}:${step}:${action}:${result}` : `${cmd}:${step}:${action}`
}

/** True when running under a known CI provider (segments automated runs). */
export function isCI(): boolean {
  const e = process.env
  return Boolean(
    e.CI ||
      e.CONTINUOUS_INTEGRATION ||
      e.GITHUB_ACTIONS ||
      e.GITLAB_CI ||
      e.CIRCLECI ||
      e.TRAVIS ||
      e.BUILDKITE ||
      e.TF_BUILD ||
      e.JENKINS_URL,
  )
}

const ERROR_CODE_ALIASES: Record<string, string> = {
  template_clone: 'TEMPLATE_DOWNLOAD_FAILED',
  db_migration: 'MIGRATION_FAILED',
}

/** Stable failure enum for a step, e.g. `MIGRATION_FAILED`, `INSTALL_DEPS_FAILED`. */
export function errorCode(step: string): string {
  return ERROR_CODE_ALIASES[step] ?? `${step.toUpperCase()}_FAILED`
}

const CODE_TAG = Symbol.for('chaibuilder.telemetryCode')

/** Attach a failure `code` to an error so a later outcome event can reuse it. */
export function tagCode(err: unknown, code: string): void {
  if (err && typeof err === 'object') (err as Record<symbol, unknown>)[CODE_TAG] = code
}

/** Read a `code` attached by {@link tagCode}, if any. */
export function readCode(err: unknown): string | undefined {
  return err && typeof err === 'object' ? ((err as Record<symbol, unknown>)[CODE_TAG] as string | undefined) : undefined
}

/** Emit start then finish:success|error (with `duration_ms`, and `code` on error). */
export async function trackStep<T>(
  telemetry: TelemetryPort,
  cmd: string,
  step: string,
  fn: () => Promise<T>,
  props?: Record<string, unknown>,
): Promise<T> {
  const startedAt = Date.now()
  telemetry.capture(stepEvent(cmd, step, 'start'), props)
  try {
    const result = await fn()
    telemetry.capture(stepEvent(cmd, step, 'finish', 'success'), { ...props, duration_ms: Date.now() - startedAt })
    return result
  } catch (err) {
    telemetry.capture(stepEvent(cmd, step, 'finish', 'error'), {
      ...props,
      ...errorDetails(err),
      code: errorCode(step),
      duration_ms: Date.now() - startedAt,
    })
    throw err
  }
}

export function createTelemetry(opts: TelemetryOptions): TelemetryPort {
  const disabled = opts.disabled ?? telemetryDisabled()
  const endpoint = opts.endpoint ?? process.env.CHAIBUILDER_TELEMETRY_URL ?? DEFAULT_ENDPOINT
  const doFetch = opts.fetchImpl ?? (globalThis.fetch as typeof fetch | undefined)
  const base = {
    distinct_id: opts.distinctId ?? safeUUID(),
    run_id: safeUUID(),
    cli_version: opts.cliVersion,
    os: process.platform,
  }
  const baseProps = { is_ci: isCI() }
  const debug = telemetryDebug()
  const queueFile = opts.queueFile
  const inflight = new Set<Promise<void>>()

  function post(body: string): void {
    if (typeof doFetch !== 'function') return
    const promise = send(doFetch, endpoint, body).then((result) => {
      if (result === 'retry' && queueFile) enqueueFailed(body, queueFile)
    })
    inflight.add(promise)
    void promise.finally(() => inflight.delete(promise))
  }

  function capture(event: string, properties: Record<string, unknown> = {}): void {
    if (disabled) return
    let body: string
    try {
      body = JSON.stringify({
        event,
        ...base,
        timestamp: new Date().toISOString(),
        properties: { ...baseProps, ...properties },
      })
    } catch {
      return
    }
    if (debug) process.stderr.write(`[telemetry] ${body}\n`)
    post(body)
  }

  // Retry events that failed to send on a previous run.
  if (!disabled && queueFile && typeof doFetch === 'function') {
    for (const body of drainQueue(queueFile)) post(body)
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
    error: redact(String(e?.message ?? err).slice(0, 2000)).slice(0, 300),
  }
}

/** Strip anything potentially identifying/secret from a free-text error message. */
export function redact(s: string): string {
  return s
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '<email>')
    .replace(/\b(?:libsql|https?|wss?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqps?|file):\/\/\S+/gi, '<url>')
    .replace(/\bbearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer <token>')
    .replace(
      /\b(\w*(?:password|passwd|pwd|secret|token|api[_-]?key|auth[_-]?token|access[_-]?key|client[_-]?secret))(["']?\s*[:=]\s*["']?)([^\s"'&,;]+)/gi,
      '$1$2<redacted>',
    )
    .replace(/\b(?:ghp|gho|ghs|ghr|ghu|xox[baprs])[_-][A-Za-z0-9_-]{6,}/g, '<token>')
    .replace(/\b(?:sk|pk|rk)[_-][A-Za-z0-9_-]{10,}/g, '<token>')
    .replace(/\b(?:AKIA|ASIA)[A-Z0-9]{12,}\b/g, '<token>')
    .replace(/[A-Za-z]:\\[^\s"']+/g, '<path>')
    .replace(/(?:\/[^\s/:"']+){2,}/g, '<path>')
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '<token>')
}

type SendResult = 'ok' | 'retry' | 'drop'

/**
 * POST one event; never throws, settles within SEND_TIMEOUT_MS.
 * `ok` = delivered, `retry` = transient (network/timeout/5xx) so re-queue,
 * `drop` = permanent (4xx) so don't re-queue.
 */
async function send(doFetch: typeof fetch, endpoint: string, body: string): Promise<SendResult> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<SendResult>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve('retry')
    }, SEND_TIMEOUT_MS)
    timer.unref?.()
  })
  const attempt = doFetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    signal: controller.signal,
  }).then(
    (res): SendResult => {
      if (!res || typeof res.status !== 'number') return 'ok'
      if (res.ok) return 'ok'
      return res.status >= 500 ? 'retry' : 'drop'
    },
    (): SendResult => 'retry',
  )
  try {
    return await Promise.race([attempt, timeout])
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

/**
 * Persistent anonymous machine id: read (or create once) a UUID at
 * `~/.config/chaibuilder/id`. Best-effort — never throws; falls back to a
 * per-run id if the file can't be read or written.
 */
export function resolveDistinctId(idFile?: string): string {
  try {
    const file = idFile ?? join(homedir(), '.config', 'chaibuilder', 'id')
    try {
      const existing = readFileSync(file, 'utf8').trim()
      if (existing) return existing
    } catch {}
    const id = safeUUID()
    try {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, id + '\n')
    } catch {}
    return id
  } catch {
    return safeUUID()
  }
}
