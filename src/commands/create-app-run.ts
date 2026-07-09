import type { Ports } from '../core/adapters.js'
import type { WizardState } from '../core/context.js'
import { runSteps } from '../core/run-steps.js'
import { applyDbVariant } from '../steps/apply-db-variant.js'
import { chooseDatabase } from '../steps/choose-database.js'
import { detectPm } from '../steps/detect-package-manager.js'
import { downloadTemplate } from '../steps/download-template.js'
import { ensureAdmin } from '../steps/ensure-admin.js'
import { installDeps } from '../steps/install-deps.js'
import { outro } from '../steps/outro.js'
import { promptAppName } from '../steps/prompt-app-name.js'
import { runMigrations } from '../steps/run-migrations.js'
import { seedApp } from '../steps/seed-app.js'
import { writeCliAssets } from '../steps/write-cli-assets.js'
import { writeEnv } from '../steps/write-env.js'
import { bannerMessage, introMessage } from '../ui/messages.js'

export const createAppSteps = [
  promptAppName,
  downloadTemplate,
  writeCliAssets,
  detectPm,
  chooseDatabase,
  applyDbVariant,
  writeEnv,
  installDeps,
  runMigrations,
  ensureAdmin,
  seedApp,
  outro,
]

export async function runCreateApp(
  ports: Ports,
  initial?: Partial<WizardState>,
): Promise<WizardState> {
  ports.log.banner(bannerMessage())
  ports.log.intro(introMessage())
  const state: WizardState = {
    appName: '',
    appDir: '',
    packageManager: 'pnpm',
    dbChoice: 'sqlite',
    databaseUrl: '',
    cwd: ports.fs.cwd(),
    ...initial,
  }
  return runSteps(createAppSteps, state, ports)
}
