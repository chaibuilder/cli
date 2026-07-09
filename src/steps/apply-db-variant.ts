import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'
import { parseManifest, planVariant } from '../lib/variants.js'

export const applyDbVariant: Step = async (ctx, ports) => {
  const manifestPath = ports.fs.join(ctx.appDir, 'cli-templates', 'manifest.json')
  if (!(await ports.fs.exists(manifestPath))) {
    throw new CliError(`Missing variant manifest: ${manifestPath}`)
  }

  const raw = await ports.fs.readFile(manifestPath)
  let plan
  try {
    const manifest = parseManifest(raw)
    plan = planVariant(manifest, ctx.dbChoice)
  } catch (err) {
    throw new CliError('Invalid variant manifest', undefined, err)
  }

  for (const file of plan.copies) {
    const from = ports.fs.join(ctx.appDir, 'cli-templates', file.from)
    const to = ports.fs.join(ctx.appDir, file.to)
    const parent = ports.fs.join(to, '..')
    await ports.fs.mkdir(parent, { recursive: true })
    await ports.fs.copyFile(from, to)
  }

  for (const target of plan.cleanup) {
    await ports.fs.rm(ports.fs.join(ctx.appDir, target), { recursive: true, force: true })
  }

  return {}
}
