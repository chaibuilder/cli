/** Trim + strip surrounding quotes. */
export function dequoteUrl(url: string): string {
  return String(url || '').trim().replace(/^["']|["']$/g, '')
}

/**
 * Resolve the absolute filesystem path of a local `file:` SQLite database.
 * Returns undefined for remote (libsql://, https://, …) URLs.
 */
export function localDbPath(
  appDir: string,
  databaseUrl: string,
  join: (...parts: string[]) => string,
): string | undefined {
  if (!databaseUrl.startsWith('file:')) return undefined
  const rel = databaseUrl.replace(/^file:/, '').replace(/^\.\//, '')
  return join(appDir, rel)
}

/**
 * Loose shape check for a remote SQLite (libSQL/Turso) URL.
 * Accepts libsql://, https://, http://, wss://, ws:// and file: URLs.
 */
export function validateLibsqlUrlShape(url: string): string | undefined {
  const cleaned = dequoteUrl(url)
  if (!cleaned) return 'URL is required'
  if (!/^(libsql|https?|wss?|file):/.test(cleaned)) {
    return 'URL must start with libsql://, https://, or file:'
  }
  if (cleaned.startsWith('file:')) return undefined
  try {
    const parsed = new URL(cleaned)
    if (!parsed.hostname) return 'URL must include a hostname'
  } catch {
    return 'Invalid database URL'
  }
  return undefined
}
