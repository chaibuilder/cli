import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import os from 'node:os'
import { showTelemetryNoticeOnce } from '../../src/lib/telemetry-notice.js'
import { createFakePorts } from '../fakes.js'

describe('showTelemetryNoticeOnce', () => {
  const saved = { ...process.env }
  beforeEach(() => {
    delete process.env.DO_NOT_TRACK
    delete process.env.CHAIBUILDER_TELEMETRY_DISABLED
  })
  afterEach(() => {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]
    Object.assign(process.env, saved)
  })

  it('shows the notice on first run and writes a marker', async () => {
    const ports = createFakePorts()
    await showTelemetryNoticeOnce(ports)
    const text = ports.log.messages.map((m) => m.msg).join('\n')
    expect(text).toMatch(/telemetry/i)
    expect(text).toMatch(/opt out/i)
    expect(text).toMatch(/DO_NOT_TRACK/)
    const marker = ports.fs.join(os.homedir(), '.config', 'chaibuilder', 'telemetry.json')
    expect(await ports.fs.exists(marker)).toBe(true)
  })

  it('does not show it again once the marker exists', async () => {
    const ports = createFakePorts()
    await showTelemetryNoticeOnce(ports)
    const afterFirst = ports.log.messages.length
    await showTelemetryNoticeOnce(ports)
    expect(ports.log.messages.length).toBe(afterFirst)
  })

  it('shows nothing when telemetry is disabled', async () => {
    process.env.DO_NOT_TRACK = '1'
    const ports = createFakePorts()
    await showTelemetryNoticeOnce(ports)
    expect(ports.log.messages.length).toBe(0)
  })
})
