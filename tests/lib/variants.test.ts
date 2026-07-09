import { describe, expect, it } from 'vitest'
import { parseManifest, planVariant } from '../../src/lib/variants.js'

const sample = JSON.stringify({
  variants: {
    sqlite: {
      files: [{ from: 'db/sqlite/payload-db.ts', to: 'src/db/payload-db.ts' }],
    },
    postgres: {
      files: [{ from: 'db/postgres/payload-db.ts', to: 'src/db/payload-db.ts' }],
    },
  },
  cleanup: ['cli-templates'],
})

describe('parseManifest / planVariant', () => {
  it('parses and plans sqlite', () => {
    const m = parseManifest(sample)
    expect(planVariant(m, 'sqlite')).toEqual({
      copies: [{ from: 'db/sqlite/payload-db.ts', to: 'src/db/payload-db.ts' }],
      cleanup: ['cli-templates'],
    })
  })

  it('plans postgres', () => {
    const m = parseManifest(sample)
    expect(planVariant(m, 'postgres').copies[0]?.from).toContain('postgres')
  })

  it('throws on unknown variant', () => {
    const m = parseManifest(sample)
    expect(() => planVariant(m, 'mysql')).toThrow(/Unknown variant/)
  })

  it('throws on invalid json shape', () => {
    expect(() => parseManifest('{}')).toThrow()
  })
})
