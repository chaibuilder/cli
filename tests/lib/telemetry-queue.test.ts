import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { drainQueue, enqueueFailed } from '../../src/lib/telemetry-queue.js'

const tmpQueue = () => join(mkdtempSync(join(tmpdir(), 'chai-q-')), 'queue.jsonl')

describe('telemetry-queue', () => {
  it('enqueue then drain returns items and clears the file', () => {
    const f = tmpQueue()
    enqueueFailed('{"a":1}', f)
    enqueueFailed('{"b":2}', f)
    expect(drainQueue(f)).toEqual(['{"a":1}', '{"b":2}'])
    expect(drainQueue(f)).toEqual([]) // cleared after drain
  })

  it('caps the queue at 50, keeping the most recent', () => {
    const f = tmpQueue()
    for (let i = 0; i < 60; i++) enqueueFailed(`{"i":${i}}`, f)
    const items = drainQueue(f)
    expect(items).toHaveLength(50)
    expect(items[0]).toBe('{"i":10}') // oldest 10 dropped
    expect(items[49]).toBe('{"i":59}')
  })

  it('draining a missing file is empty', () => {
    expect(drainQueue(join(tmpdir(), 'chai-nope-xyz.jsonl'))).toEqual([])
  })
})
