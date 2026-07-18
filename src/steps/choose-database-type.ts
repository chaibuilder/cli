import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { validatePostgresUrlShape } from '../lib/postgres-url.js'
import { dequoteUrl } from '../lib/sqlite-url.js'

export const chooseDatabaseType: Step = async (ctx, ports) => {
  const type = await ports.prompts.select({
    message: 'Database type',
    options: [
      { value: 'sqlite' as const, label: 'SQLite', hint: 'local file or libSQL/Turso' },
      { value: 'postgres' as const, label: 'PostgreSQL', hint: 'connection url' },
    ],
    initialValue: 'sqlite',
  })
  if (ports.prompts.isCancel(type)) throw new CliError('Cancelled')

  if (type === 'sqlite') {
    return { dbChoice: 'sqlite' }
  }

  const previous =
    ctx.dbChoice === 'postgres' && ctx.databaseUrl ? ctx.databaseUrl : undefined
  const raw = await ports.prompts.text({
    message: 'PostgreSQL database URL',
    placeholder: 'postgres://user:password@host:5432/dbname',
    defaultValue: previous,
    validate: (v) => validatePostgresUrlShape(v),
  })
  if (ports.prompts.isCancel(raw)) throw new CliError('Cancelled')
  const url = dequoteUrl(String(raw))

  return { dbChoice: 'postgres', databaseUrl: url, databaseAuthToken: undefined }
}
