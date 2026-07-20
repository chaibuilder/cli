import pc from 'picocolors'
import type { Ports } from '../core/adapters.js'
import type { Step, WizardState } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { runSteps } from '../core/run-steps.js'
import { TEMPLATE_SOURCE } from '../constants.js'
import { errorDetails, stepEvent } from '../lib/telemetry.js'
import { showTelemetryNoticeOnce } from '../lib/telemetry-notice.js'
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

const CMD = 'create'
type PropsFn = (state: WizardState) => Record<string, unknown>

/** A user Ctrl-C is not a failure — steps surface it as CliError('Cancelled'). */
function isCancellation(ports: Ports, err: unknown): boolean {
  return ports.prompts.isCancel(err) || (err instanceof CliError && err.message === 'Cancelled')
}

/** Wrap a step so it emits `create:<step>/start/success` then finish/success|error. */
function tracked(step: string, fn: Step, propsFn?: PropsFn): Step {
  return async (ctx, ports) => {
    ports.telemetry.capture(stepEvent(CMD, step, 'start'), propsFn?.(ctx))
    try {
      const patch = await fn(ctx, ports)
      if (ports.prompts.isCancel(patch)) return patch // cancel: no finish event
      ports.telemetry.capture(stepEvent(CMD, step, 'finish', 'success'), propsFn?.({ ...ctx, ...patch }))
      return patch
    } catch (err) {
      // On cancel, emit no finish event (the step just shows start).
      if (isCancellation(ports, err)) throw err
      ports.telemetry.capture(stepEvent(CMD, step, 'finish', 'error'), { ...propsFn?.(ctx), ...errorDetails(err) })
      throw err
    }
  }
}

/** Same as tracked(), but for a group of steps run as one logical step. */
function trackedSequence(step: string, fns: Step[], propsFn?: PropsFn): Step {
  return async (ctx, ports) => {
    ports.telemetry.capture(stepEvent(CMD, step, 'start'), propsFn?.(ctx))
    let state = ctx
    try {
      for (const fn of fns) {
        const patch = await fn(state, ports)
        if (ports.prompts.isCancel(patch)) return patch // cancel: no finish event
        state = { ...state, ...patch }
      }
      ports.telemetry.capture(stepEvent(CMD, step, 'finish', 'success'), propsFn?.(state))
      return state
    } catch (err) {
      if (isCancellation(ports, err)) throw err
      ports.telemetry.capture(stepEvent(CMD, step, 'finish', 'error'), { ...propsFn?.(ctx), ...errorDetails(err) })
      throw err
    }
  }
}

/** Prints a labeled phase header (e.g. "[1/3] Database setup") between steps. */
const phaseHeader = (title: string): Step => async (_ctx, ports) => {
  ports.log.message(pc.bold(title))
  return {}
}

const templateProps: PropsFn = () => ({ template: TEMPLATE_SOURCE })

export const createAppSteps = [
  checkUpdate,
  trackedSequence('setup', [promptAppName, phaseHeader('[1/3] Database setup'), chooseDatabase]),
  tracked('template_clone', downloadTemplate, templateProps),
  detectPm,
  writeEnv,
  tracked('install_deps', installDeps),
  tracked('db_migration', runMigrations),
  trackedSequence('create_admin_user', [phaseHeader('[2/3] Create admin user'), setupAppAndUser, seedDb]),
  finalizeLocalDb,
  outro,
]

export async function runCreateApp(
  ports: Ports,
  initial?: Partial<WizardState>,
): Promise<WizardState> {
  ports.log.intro(introMessage())
  await showTelemetryNoticeOnce(ports)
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
  await ports.telemetry.flush()
  return final
}
