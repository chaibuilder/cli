import { defineCommand } from 'citty'
import { createRealPorts } from '../core/real-adapters.js'
import { runCheckEnv } from './check-env-run.js'

export { runCheckEnv } from './check-env-run.js'

export const checkEnvCommand = defineCommand({
  meta: {
    name: 'check-env',
    description: 'Validate .env required variables',
  },
  async run() {
    const ports = createRealPorts()
    const { exitCode } = await runCheckEnv(ports)
    process.exitCode = exitCode
  },
})
