import os from 'node:os'
import pc from 'picocolors'
import type { Ports } from '../core/adapters.js'
import { telemetryDisabled } from './telemetry.js'

/** Show the telemetry notice once per machine (marker in ~/.config/chaibuilder). */
export async function showTelemetryNoticeOnce(ports: Ports): Promise<void> {
  if (telemetryDisabled()) return

  const dir = ports.fs.join(os.homedir(), '.config', 'chaibuilder')
  const marker = ports.fs.join(dir, 'telemetry.json')

  try {
    if (await ports.fs.exists(marker)) return
  } catch {}

  ports.log.message(pc.bold('Anonymous usage telemetry'))
  ports.log.note(pc.dim('ChaiBuilder collects anonymous telemetry to improve this CLI.'))
  ports.log.note(pc.dim('Collected: your OS, CLI version, which step ran and its result,'))
  ports.log.note(pc.dim('the template used, and redacted error details — nothing else.'))
  ports.log.note(pc.dim('Opt out: set DO_NOT_TRACK=1 or CHAIBUILDER_TELEMETRY_DISABLED=1'))

  try {
    await ports.fs.mkdir(dir, { recursive: true })
    await ports.fs.writeFile(marker, JSON.stringify({ noticeShownAt: new Date().toISOString() }))
  } catch {}
}
