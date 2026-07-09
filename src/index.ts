import { defineCommand, runMain } from 'citty'
import { checkEnvCommand } from './commands/check-env.js'
import { createAppCommand } from './commands/create-app.js'
import { setPasswordCommand } from './commands/set-password.js'

const main = defineCommand({
  meta: {
    name: 'chaibuilder-app',
    version: '0.1.0',
    description: 'Scaffold a ChaiBuilder app',
  },
  subCommands: {
    'create-app': createAppCommand,
    'set-password': setPasswordCommand,
    'check-env': checkEnvCommand,
  },
})

runMain(main)
