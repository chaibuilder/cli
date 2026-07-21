import { createRequire } from 'node:module'
import { defineCommand, runMain } from 'citty'
import { checkEnvCommand } from './commands/check-env.js'
import { createAppCommand } from './commands/create-app.js'
import { newCommand } from './commands/new-app.js'
import { switchCommand } from './commands/switch-app.js'

const require = createRequire(import.meta.url)
const pkg = require('../package.json')

const main = defineCommand({
  meta: {
    name: 'chaibuilder-app',
    version: pkg.version,
    description: 'Scaffold a ChaiBuilder app',
  },
  subCommands: {
    create: createAppCommand,
    new: newCommand,
    switch: switchCommand,
    'check-env': checkEnvCommand,
  },
})

runMain(main)
