import type { Step } from '../core/context.js'
import { CliError } from '../core/errors.js'

/**
 * Copies the CLI's bundled assets into the freshly downloaded app so the
 * scaffolding steps can consume them from the app dir:
 *   - cli-templates/  DB variant files (removed later by applyDbVariant cleanup)
 *   - scripts/cli/     admin scripts (kept; used by ensureAdmin + set-password)
 */
export const writeCliAssets: Step = async (ctx, ports) => {
  const assets = [
    { from: ['cli-templates'], to: ['cli-templates'] },
    { from: ['scripts', 'cli'], to: ['scripts', 'cli'] },
  ]

  for (const asset of assets) {
    const src = ports.fs.join(ports.assetsRoot, ...asset.from)
    if (!(await ports.fs.exists(src))) {
      throw new CliError(`Missing bundled CLI asset: ${src}`)
    }
    const dest = ports.fs.join(ctx.appDir, ...asset.to)
    await ports.fs.cp(src, dest, { recursive: true })
  }

  return {}
}
