import pc from 'picocolors'
import type { Ports } from '../core/adapters.js'
import type { Step, WizardState } from '../core/context.js'
import { runSteps } from '../core/run-steps.js'
import { checkUpdate } from '../steps/check-update.js'
import { chooseDatabase } from '../steps/choose-database.js'
import { detectPm } from '../steps/detect-package-manager.js'
import { downloadTemplate } from '../steps/download-template.js'
import { finalizeLocalDb } from '../steps/finalize-local-db.js'
import { installDeps } from '../steps/install-deps.js'
import { outro } from '../steps/outro.js'
import { promptAppName } from '../steps/prompt-app-name.js'
import { runMigrations } from '../steps/run-migrations.js'
import { seedDb } from '../steps/seed-db.js'
import { setupAppAndUser } from '../steps/setup-app-and-user.js'
import { writeEnv } from '../steps/write-env.js'
import { introMessage } from '../ui/messages.js'

/** Prints a labeled phase header (e.g. "[1/3] Database setup") between steps. */
const phaseHeader = (title: string): Step => async (_ctx, ports) => {
  ports.log.message(pc.bold(title))
  return {}
}

export const createAppSteps = [
  checkUpdate,
  promptAppName,
  phaseHeader('[1/3] Database setup'),
  chooseDatabase,
  downloadTemplate,
  detectPm,
  writeEnv,
  installDeps,
  runMigrations,
  phaseHeader('[2/3] Create admin user'),
  setupAppAndUser,
  seedDb,
  finalizeLocalDb,
  outro,
]

/** Sanitized run summary — never includes URLs, tokens, emails, or the app name. */
function runSummary(state: WizardState): Record<string, unknown> {
  return {
    db: state.databaseUrl.startsWith('file:') ? 'local' : 'remote',
    packageManager: state.packageManager,
    packageManagerVia: state.packageManagerVia,
  }
}

export async function runCreateApp(
  ports: Ports,
  initial?: Partial<WizardState>,
): Promise<WizardState> {
  ports.log.intro(introMessage())
  ports.telemetry.capture('cli_started')
  const state: WizardState = {
    appName: '',
    appDir: '',
    packageManager: 'pnpm',
    dbChoice: 'sqlite',
    databaseUrl: '',
    cwd: ports.fs.cwd(),
    ...initial,
  }
  const final = await runSteps(createAppSteps, state, ports)
  ports.telemetry.capture('cli_completed', runSummary(final))
  await ports.telemetry.flush()
  return final
}
