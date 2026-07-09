import { defineCommand } from 'citty'
import { CliError } from '../core/errors.js'
import { createRealPorts } from '../core/real-adapters.js'
import { runCreateApp } from './create-app-run.js'

export { createAppSteps, runCreateApp } from './create-app-run.js'

export const createAppCommand = defineCommand({
  meta: {
    name: 'create-app',
    description: 'Scaffold a new ChaiBuilder app',
  },
  async run() {
    const ports = createRealPorts()
    try {
      await runCreateApp(ports)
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
