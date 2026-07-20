import { defineCommand } from 'citty'
import { CliError } from '../core/errors.js'
import { createRealPorts } from '../core/real-adapters.js'
import { runNewApp } from './new-app-run.js'

export { runNewApp } from './new-app-run.js'

export const newCommand = defineCommand({
  meta: {
    name: 'new',
    description: 'Create a new app in the current ChaiBuilder database and switch to it',
  },
  async run() {
    const ports = createRealPorts()
    try {
      await runNewApp(ports)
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
