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
    try {
      const patch = await step(state, ports)
      if (ports.prompts.isCancel(patch)) {
        console.error(pc.red('Cancelled'))
        process.exit(1)
      }
      state = { ...state, ...patch }
    } catch (err: any) {
      if (ports.prompts.isCancel(err)) {
        console.error(pc.red('Cancelled'))
        process.exit(1)
      }
      console.error(pc.red(err.message || String(err)))
      process.exit(1)
    }
  }

  return state
}
