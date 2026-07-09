import dotenv from 'dotenv'

dotenv.config({ path: '.env', override: true })
dotenv.config({ path: '.env.local', override: true })

export type CliResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string; code?: string }

export function printResult(result: CliResult): void {
  console.log(`CHAI_JSON:${JSON.stringify(result)}`)
}

export function parseArgv(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (!token?.startsWith('--')) continue
    const key = token.slice(2)
    const next = argv[i + 1]
    if (next && !next.startsWith('--')) {
      args[key] = next
      i++
    } else {
      args[key] = 'true'
    }
  }
  return args
}

export function requireArg(args: Record<string, string>, key: string): string {
  const value = args[key]
  if (!value) {
    throw new Error(`Missing required --${key}`)
  }
  return value
}

export async function getPayloadLocal() {
  const [{ getPayload }, { default: config }] = await Promise.all([
    import('payload'),
    import('@payload-config'),
  ])
  return getPayload({ config })
}
