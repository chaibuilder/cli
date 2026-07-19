import type { Ports } from './adapters.js'
import type { Step, WizardState } from './context.js'
import { CliError } from './errors.js'
import pc from 'picocolors'

export async function runSteps(
  steps: Step[],
  initial: WizardState,
  ports: Ports,
): Promise<WizardState> {
  let state = { ...initial }

  for (const step of steps) {
    const startedAt = Date.now()
    try {
      const patch = await step(state, ports)
      if (ports.prompts.isCancel(patch)) {
        await ports.telemetry.flush()
        console.error(pc.red('Cancelled'))
        process.exit(1)
      }
      // Skip anonymous phase-header steps; only real steps carry a name.
      if (step.name) {
        ports.telemetry.capture('cli_step', {
          step: step.name,
          duration_ms: Date.now() - startedAt,
          ok: true,
        })
      }
      state = { ...state, ...patch }
    } catch (err: any) {
      if (ports.prompts.isCancel(err)) {
        await ports.telemetry.flush()
        console.error(pc.red('Cancelled'))
        process.exit(1)
      }
      ports.telemetry.capture('cli_failed', {
        failed_step: step.name || 'unknown',
        duration_ms: Date.now() - startedAt,
        // Only the error class — never the message. Messages can contain the
        // app path, db URL, or auth token (e.g. libSQL connection failures).
        error_type: err?.name || err?.constructor?.name || 'Error',
      })
      await ports.telemetry.flush()
      console.error(pc.red(err.message || String(err)))
      process.exit(1)
    }
  }

  return state
}
