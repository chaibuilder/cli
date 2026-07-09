import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { dequoteUrl, validatePostgresUrlShape } from '../lib/postgres-url.js'

const MAX_RETRIES = 5

export const chooseDatabase: Step = async (ctx, ports) => {
  const dbChoice = await ports.prompts.select({
    message: 'Database',
    options: [
      { value: 'sqlite' as const, label: 'SQLite', hint: 'local file, zero config' },
      { value: 'postgres' as const, label: 'Postgres', hint: 'production-ready' },
    ],
    initialValue: 'sqlite',
  })
  if (ports.prompts.isCancel(dbChoice)) throw new CliError('Cancelled')

  if (dbChoice === 'sqlite') {
    return { dbChoice: 'sqlite', databaseUrl: 'file:./local.db' }
  }

  let previous = ctx.databaseUrl || ''
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const raw = await ports.prompts.text({
      message: 'Postgres connection URL',
      placeholder: 'postgresql://user:pass@localhost:5432/db',
      defaultValue: previous || undefined,
      validate: (v) => validatePostgresUrlShape(v),
    })
    if (ports.prompts.isCancel(raw)) throw new CliError('Cancelled')

    const url = dequoteUrl(String(raw))
    const shapeErr = validatePostgresUrlShape(url)
    if (shapeErr) {
      ports.log.warn(shapeErr)
      previous = url
      continue
    }

    try {
      await ports.net.checkPostgres(url, 5000)
      return { dbChoice: 'postgres', databaseUrl: url }
    } catch (err) {
      ports.log.warn(`Could not connect to Postgres: ${err instanceof Error ? err.message : String(err)}`)
      previous = url
    }
  }

  throw new CliError('Could not connect to Postgres after multiple attempts')
}
