import { describe, expect, it } from 'vitest'
import { parseEnv, upsertEnv } from '../../src/lib/env-file.js'

describe('parseEnv', () => {
  it('parses keys ignores comments blanks', () => {
    const parsed = parseEnv('# c\n\nFOO=bar\nBAZ="qux"\n')
    expect(parsed).toEqual({ FOO: 'bar', BAZ: 'qux' })
  })

  it('handles single quotes', () => {
    expect(parseEnv("A='1'")).toEqual({ A: '1' })
  })
})

describe('upsertEnv', () => {
  it('updates in place preserves comments order', () => {
    const input = '# header\nFOO=1\n# mid\nBAR=2\n'
    const out = upsertEnv(input, { FOO: '9', BAZ: '3' })
    expect(out).toContain('# header')
    expect(out).toContain('FOO=9')
    expect(out).toContain('# mid')
    expect(out).toContain('BAR=2')
    expect(out).toContain('BAZ=3')
    expect(out.indexOf('FOO=9')).toBeLessThan(out.indexOf('BAR=2'))
  })

  it('appends when empty', () => {
    expect(upsertEnv('', { A: '1' })).toContain('A=1')
  })
})
