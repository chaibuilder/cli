export function parseEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (key) result[key] = value
  }
  return result
}

export function upsertEnv(content: string, updates: Record<string, string>): string {
  const lines = content.length ? content.split(/\r?\n/) : []
  const remaining = { ...updates }
  const out: string[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      out.push(line)
      continue
    }
    const eq = trimmed.indexOf('=')
    if (eq === -1) {
      out.push(line)
      continue
    }
    const key = trimmed.slice(0, eq).trim()
    if (key in remaining) {
      out.push(`${key}=${remaining[key]}`)
      delete remaining[key]
    } else {
      out.push(line)
    }
  }

  const keys = Object.keys(remaining)
  if (keys.length > 0) {
    if (out.length > 0 && out[out.length - 1] !== '') {
      // keep trailing newline style
    }
    for (const key of keys) {
      out.push(`${key}=${remaining[key]}`)
    }
  }

  let result = out.join('\n')
  if (content.endsWith('\n') && !result.endsWith('\n')) {
    result += '\n'
  } else if (!content && keys.length > 0 && !result.endsWith('\n')) {
    result += '\n'
  }
  return result
}
