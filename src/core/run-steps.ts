import type { Ports } from './adapters.js'
import type { Step, WizardState } from './context.js'
import { CliError } from './errors.js'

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
        throw new CliError('Cancelled')
      }
      state = { ...state, ...patch }
    } catch (err) {
      if (ports.prompts.isCancel(err)) {
        throw new CliError('Cancelled')
      }
      throw err
    }
  }

  return state
}
