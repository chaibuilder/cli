import { defineCommand } from 'citty'
import { CliError } from '../core/errors.js'
import { createRealPorts } from '../core/real-adapters.js'
import { runSwitchApp } from './switch-app-run.js'

export { runSwitchApp } from './switch-app-run.js'

export const switchCommand = defineCommand({
  meta: {
    name: 'switch',
    description: 'Switch the active app by updating .env in the current ChaiBuilder app',
  },
  async run() {
    const ports = createRealPorts()
    try {
      await runSwitchApp(ports)
    } catch (err) {
      if (err instanceof CliError) {
        ports.log.error(err.message)
        if (err.hint) ports.log.info(err.hint)
        process.exitCode = 1
        return
      }
      throw err
    }
  },
})
