export function normalizeAppName(input: string): string {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
}

export function validateAppName(name: string): string | undefined {
  if (!name || !name.trim()) {
    return 'App name is required'
  }
  if (name.includes('/') || name.includes('\\') || name.includes('..')) {
    return 'App name must not contain path separators'
  }
  if (!/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$|^[a-z0-9]$/.test(name)) {
    return 'Use lowercase letters, numbers, hyphens, dots, or underscores'
  }
  return undefined
}
