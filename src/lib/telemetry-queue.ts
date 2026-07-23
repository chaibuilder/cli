import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const MAX_QUEUED = 50

export function telemetryQueuePath(): string {
  return join(homedir(), '.config', 'chaibuilder', 'telemetry-queue.jsonl')
}

function readQueue(file: string): string[] {
  try {
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter((l) => l.trim())
  } catch {
    return []
  }
}

/** Append a failed event body, keeping only the most recent MAX_QUEUED. Best-effort. */
export function enqueueFailed(body: string, file: string = telemetryQueuePath()): void {
  try {
    const next = [...readQueue(file), body].slice(-MAX_QUEUED)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, next.join('\n') + '\n')
  } catch {}
}

/** Read and remove all queued bodies. Best-effort; returns [] when empty. */
export function drainQueue(file: string = telemetryQueuePath()): string[] {
  const items = readQueue(file)
  if (items.length) {
    try {
      rmSync(file, { force: true })
    } catch {}
  }
  return items
}
