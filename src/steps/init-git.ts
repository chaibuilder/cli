import type { Ports } from '../core/adapters.js'
import type { Step } from '../core/context.js'
import { errorDetails } from '../lib/telemetry.js'

const CMD = 'create'
const STEP = 'git_init'
const COMMIT_MESSAGE = 'feat: chaibuilder starter setup'

async function gitAvailable(ports: Ports, cwd: string): Promise<boolean> {
  try {
    return (await ports.exec.run('git', ['--version'], { cwd })).exitCode === 0
  } catch {
    return false
  }
}

/**
 * Offer to initialize a git repository and make the first commit. Best-effort:
 * only prompts when git is installed, treats decline/cancel as a skip, and never
 * fails the create flow.
 */
export const initGit: Step = async (ctx, ports) => {
  const cwd = ctx.appDir
  if (!(await gitAvailable(ports, cwd))) return {}
  if (await ports.fs.exists(ports.fs.join(cwd, '.git'))) return {}

  const startedAt = Date.now()
  ports.telemetry.capture(`${CMD}:${STEP}:start`)

  let confirmed: boolean
  try {
    confirmed = await ports.prompts.confirm({
      message: 'Initialize a git repository and make the first commit?',
      initialValue: true,
    })
  } catch {
    confirmed = false
  }
  if (ports.prompts.isCancel(confirmed) || !confirmed) {
    ports.telemetry.capture(`${CMD}:${STEP}:finish:success`, { committed: false, declined: true, duration_ms: Date.now() - startedAt })
    return {}
  }

  const spinner = ports.log.spinner()
  spinner.start('Initializing git repository')
  try {
    const run = (args: string[]) => ports.exec.run('git', args, { cwd })
    const init = await run(['init'])
    if (init.exitCode !== 0) throw new Error(init.stderr || 'git init failed')
    const add = await run(['add', '-A'])
    if (add.exitCode !== 0) throw new Error(add.stderr || 'git add failed')
    // never stage env secrets, regardless of the template's .gitignore
    await run(['reset', '-q', '--', '.env', '.env.local'])

    // supply a fallback identity only for the field(s) git has none configured for
    const identity: string[] = []
    if ((await run(['config', 'user.name'])).exitCode !== 0) identity.push('-c', 'user.name=ChaiBuilder')
    if ((await run(['config', 'user.email'])).exitCode !== 0) identity.push('-c', 'user.email=noreply@chaibuilder.com')
    const commit = await run([...identity, 'commit', '-m', COMMIT_MESSAGE])
    if (commit.exitCode !== 0) throw new Error(commit.stderr || 'git commit failed')

    spinner.stop('Initialized a git repository with the first commit')
    ports.telemetry.capture(`${CMD}:${STEP}:finish:success`, { committed: true, duration_ms: Date.now() - startedAt })
  } catch (err) {
    spinner.error('Skipped git setup')
    ports.log.warn('Could not initialize git — continuing without it.')
    try {
      await ports.fs.rm(ports.fs.join(cwd, '.git'), { recursive: true, force: true })
    } catch {}
    ports.telemetry.capture(`${CMD}:${STEP}:finish:error`, { ...errorDetails(err), code: 'GIT_INIT_FAILED', duration_ms: Date.now() - startedAt })
  }
  return {}
}
