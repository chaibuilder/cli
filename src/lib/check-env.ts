export type EnvEvaluation = {
  missing: string[]
  empty: string[]
  ok: boolean
  warnings: { group: string; missing: string[] }[]
}

export function evaluateEnv(
  parsed: Record<string, string>,
  required: readonly string[],
  warnGroups?: Record<string, readonly string[]>,
): EnvEvaluation {
  const missing: string[] = []
  const empty: string[] = []

  for (const key of required) {
    if (!(key in parsed)) {
      missing.push(key)
    } else if (!parsed[key]?.trim()) {
      empty.push(key)
    }
  }

  const warnings: { group: string; missing: string[] }[] = []
  if (warnGroups) {
    for (const [group, keys] of Object.entries(warnGroups)) {
      const groupMissing = keys.filter((k) => !(k in parsed) || !parsed[k]?.trim())
      if (groupMissing.length > 0) {
        warnings.push({ group, missing: groupMissing })
      }
    }
  }

  return {
    missing,
    empty,
    ok: missing.length === 0 && empty.length === 0,
    warnings,
  }
}
