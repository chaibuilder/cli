import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { dequoteUrl, validateLibsqlUrlShape } from '../lib/sqlite-url.js'

const LOCAL_DB_URL = 'file:./local.db'

export const chooseDatabase: Step = async (ctx, ports) => {
  const mode = await ports.prompts.select({
    message: 'SQLite database',
    options: [
      { value: 'local' as const, label: 'Local file', hint: `${LOCAL_DB_URL}, zero config` },
      { value: 'remote' as const, label: 'Remote (libSQL/Turso)', hint: 'url + auth token' },
    ],
    initialValue: 'local',
  })
  if (ports.prompts.isCancel(mode)) throw new CliError('Cancelled')

  if (mode === 'local') {
    return { dbChoice: 'sqlite', databaseUrl: LOCAL_DB_URL, databaseAuthToken: undefined }
  }

  const previous =
    ctx.databaseUrl && ctx.databaseUrl !== LOCAL_DB_URL ? ctx.databaseUrl : undefined
  const raw = await ports.prompts.text({
    message: 'libSQL database URL',
    placeholder: 'libsql://your-db.turso.io',
    defaultValue: previous,
    validate: (v) => validateLibsqlUrlShape(v),
  })
  if (ports.prompts.isCancel(raw)) throw new CliError('Cancelled')
  const url = dequoteUrl(String(raw))

  const token = await ports.prompts.password({
    message: 'Auth token (leave blank if none)',
  })
  if (ports.prompts.isCancel(token)) throw new CliError('Cancelled')
  const authToken = String(token).trim() || undefined

  return { dbChoice: 'sqlite', databaseUrl: url, databaseAuthToken: authToken }
}
