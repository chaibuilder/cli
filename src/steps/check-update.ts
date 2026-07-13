import { createRequire } from 'node:module'
import type { Step } from '../core/context.js'

const require = createRequire(import.meta.url)
const pkg = require('../../package.json')

export const checkUpdate: Step = async (_ctx, ports) => {
  const spinner = ports.log.spinner()
  spinner.start('Checking for update...')
  try {
    const { stdout } = await ports.exec.run('npm', ['view', 'chaibuilder-app', 'version'])
    const latestVersion = stdout.trim()
    const currentVersion = pkg.version

    if (latestVersion && latestVersion !== currentVersion && !latestVersion.includes('\n')) {
      spinner.stop(`Update available: ${currentVersion} → ${latestVersion}. Run: npx chaibuilder-app@latest create`)
    } else {
      spinner.stop(`CLI v${currentVersion} is up to date.`)
    }
  } catch {
    spinner.stop('Skipped update check.')
  }
  return {}
}

