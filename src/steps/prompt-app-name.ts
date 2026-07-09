import { DEFAULT_APP_NAME } from '../constants.js'
import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { normalizeAppName, validateAppName } from '../lib/app-name.js'

export const promptAppName: Step = async (ctx, ports) => {
  const cwd = ctx.cwd ?? ports.fs.cwd()
  const raw = await ports.prompts.text({
    message: 'App name',
    placeholder: DEFAULT_APP_NAME,
    defaultValue: DEFAULT_APP_NAME,
    validate: (v) => validateAppName(normalizeAppName(v)),
  })
  if (ports.prompts.isCancel(raw)) throw new CliError('Cancelled')

  const appName = normalizeAppName(String(raw))
  const err = validateAppName(appName)
  if (err) throw new CliError(err)

  const appDir = ports.fs.join(cwd, appName)
  if (await ports.fs.exists(appDir)) {
    const empty = await ports.fs.isEmptyDir(appDir)
    if (!empty) {
      throw new CliError(`Directory already exists and is not empty: ${appDir}`)
    }
  }

  return { appName, appDir, cwd }
}
