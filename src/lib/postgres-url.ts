/** Trim + strip surrounding quotes (same as seed/db.ts). */
export function dequoteUrl(url: string): string {
  return url.trim().replace(/^["']|["']$/g, '')
}

export function validatePostgresUrlShape(url: string): string | undefined {
  const cleaned = dequoteUrl(url)
  if (!cleaned.startsWith('postgres://') && !cleaned.startsWith('postgresql://')) {
    return 'URL must start with postgres:// or postgresql://'
  }
  try {
    const parsed = new URL(cleaned)
    if (!parsed.hostname) {
      return 'URL must include a hostname'
    }
  } catch {
    return 'Invalid postgres URL'
  }
  return undefined
}
