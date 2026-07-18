import { dequoteUrl } from './sqlite-url.js'

/**
 * Loose shape check for a PostgreSQL connection URL.
 * Accepts postgres:// and postgresql:// URLs with a hostname.
 */
export function validatePostgresUrlShape(url: string): string | undefined {
  const cleaned = dequoteUrl(url)
  if (!cleaned) return 'URL is required'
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
