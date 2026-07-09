export type VariantFile = { from: string; to: string }

export type Manifest = {
  variants: Record<string, { files: VariantFile[] }>
  cleanup: string[]
}

export function parseManifest(json: string): Manifest {
  const data = JSON.parse(json) as Manifest
  if (!data || typeof data !== 'object' || !data.variants) {
    throw new Error('Invalid manifest: missing variants')
  }
  if (!Array.isArray(data.cleanup)) {
    data.cleanup = []
  }
  return data
}

export function planVariant(
  manifest: Manifest,
  choice: string,
): { copies: VariantFile[]; cleanup: string[] } {
  const variant = manifest.variants[choice]
  if (!variant) {
    throw new Error(`Unknown variant: ${choice}`)
  }
  return {
    copies: variant.files ?? [],
    cleanup: manifest.cleanup ?? [],
  }
}
