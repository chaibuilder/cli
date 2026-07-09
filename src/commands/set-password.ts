import { defineCommand } from 'citty'
import { CliError } from '../core/errors.js'
import { createRealPorts } from '../core/real-adapters.js'
import { runSetPassword } from './set-password-run.js'

export { runSetPassword } from './set-password-run.js'

export const setPasswordCommand = defineCommand({
  meta: {
    name: 'set-password',
    description: 'Set an admin user password',
  },
  args: {
    email: { type: 'string', description: 'Admin email' },
    password: { type: 'string', description: 'New password' },
  },
  async run({ args }) {
    const ports = createRealPorts()
    try {
      await runSetPassword(ports, {
        email: args.email,
        password: args.password,
      })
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
