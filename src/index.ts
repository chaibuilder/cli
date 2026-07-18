import { createRequire } from 'node:module'
import { defineCommand, runMain, showUsage } from 'citty'
import { checkEnvCommand } from './commands/check-env.js'
import { createAppCommand } from './commands/create-app.js'

const require = createRequire(import.meta.url)
const pkg = require('../package.json')

const helpCommand = defineCommand({
  meta: {
    name: 'help',
    description: 'Show all available commands',
  },
  async run() {
    await showUsage(main)
  },
})

const main = defineCommand({
  meta: {
    name: 'chaibuilder-app',
    version: pkg.version,
    description: 'Scaffold a ChaiBuilder app',
  },
  subCommands: {
    create: createAppCommand,
    'check-env': checkEnvCommand,
    help: helpCommand,
  },
})

runMain(main)
