import type { Ports } from './adapters.js'
import type { Step, WizardState } from './context.js'
import { CliError } from './errors.js'
import { errorDetails, readCode } from '../lib/telemetry.js'
import pc from 'picocolors'

export async function runSteps(
  steps: Step[],
  initial: WizardState,
  ports: Ports,
  opts?: { cmd?: string; startedAt?: number },
): Promise<WizardState> {
  let state = { ...initial }

  for (const step of steps) {
    try {
      const patch = await step(state, ports)
      if (ports.prompts.isCancel(patch)) {
        await ports.telemetry.flush()
        console.error(pc.red('Cancelled'))
        process.exit(1)
      }
      state = { ...state, ...patch }
    } catch (err: any) {
      const cancelled = ports.prompts.isCancel(err) || (err instanceof CliError && err.message === 'Cancelled')
      if (cancelled) {
        await ports.telemetry.flush()
        console.error(pc.red('Cancelled'))
        process.exit(1)
      }
      // terminal command-outcome event (step-level finish/error already emitted upstream)
      if (opts?.cmd) {
        ports.telemetry.capture(`${opts.cmd}:failed`, {
          ...errorDetails(err),
          code: readCode(err) ?? `${opts.cmd.toUpperCase()}_FAILED`,
          ...(opts.startedAt != null ? { duration_ms: Date.now() - opts.startedAt } : {}),
        })
      }
      await ports.telemetry.flush()
      console.error(pc.red(err.message || String(err)))
      process.exit(1)
    }
  }

  return state
}
