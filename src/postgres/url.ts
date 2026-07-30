import { dequoteUrl } from '../lib/sqlite-url.js'

export { dequoteUrl }

/** Loose shape check for a Postgres connection string (`postgres://` / `postgresql://`). */
export function validatePostgresUrlShape(url: string): string | undefined {
  const cleaned = dequoteUrl(url)
  if (!cleaned) return 'Database URL is required'
  if (!/^postgres(ql)?:\/\//i.test(cleaned)) {
    return 'URL must start with postgres:// or postgresql://'
  }
  try {
    const parsed = new URL(cleaned)
    if (!parsed.hostname) return 'URL must include a hostname'
  } catch {
    return 'Invalid database URL'
  }
  return undefined
}

/** True when a database URL points at Postgres rather than SQLite/libSQL. */
export function isPostgresUrl(databaseUrl: string): boolean {
  return /^postgres(ql)?:\/\//i.test(databaseUrl)
}
