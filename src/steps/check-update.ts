import type { Step } from '../core/context.js'
import { detectPackageManager } from '../lib/package-manager.js'

export const checkUpdate: Step = async (ctx, ports) => {
  const spinner = ports.log.spinner()
  spinner.start('Checking for CLI updates...')
  try {
    const { stdout } = await ports.exec.run('npm', ['view', 'chaibuilder-app', 'version'])
    const latestVersion = stdout.trim()
    
    // We can assume the CLI version is what's in package.json (e.g. 0.1.0)
    const currentVersion = '0.1.0'
    
    if (latestVersion && latestVersion !== currentVersion && !latestVersion.includes('\n')) {
      spinner.message(`Installing latest version (${latestVersion})...`)
      
      const pm = detectPackageManager(process.env.npm_config_user_agent, {})
      let installCmd = 'npm'
      let installArgs = ['install', '-g', 'chaibuilder-app@latest']
      
      if (pm === 'pnpm') {
        installCmd = 'pnpm'
        installArgs = ['add', '-g', 'chaibuilder-app@latest']
      } else if (pm === 'yarn') {
        installCmd = 'yarn'
        installArgs = ['global', 'add', 'chaibuilder-app@latest']
      } else if (pm === 'bun') {
        installCmd = 'bun'
        installArgs = ['add', '-g', 'chaibuilder-app@latest']
      }
      
      await ports.exec.run(installCmd, installArgs)
      spinner.stop(`CLI updated to ${latestVersion}.`)
    } else {
      spinner.stop('CLI is up to date.')
    }
  } catch (err) {
    // If npm view fails, just skip silently
    spinner.stop('Skipped update check.')
  }
  return {}
}
