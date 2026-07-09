import { describe, expect, it } from 'vitest'
import { runCheckEnv } from '../../src/commands/check-env-run.js'
import { createFakeFs, createFakeLogger, createFakePorts } from '../fakes.js'

describe('runCheckEnv', () => {
  it('happy path', async () => {
    const fs = createFakeFs('/work')
    await fs.writeFile(
      '/work/.env',
      [
        'DATABASE_URL=x',
        'PAYLOAD_SECRET=y',
        'CHAIBUILDER_APP_KEY=z',
        'NEXT_PUBLIC_SERVER_URL=http://localhost:3000',
        'NEXT_PUBLIC_SUBDOMAIN=localhost',
      ].join('\n'),
    )
    const log = createFakeLogger()
    const ports = createFakePorts({ fs, log })
    const result = await runCheckEnv(ports)
    expect(result.ok).toBe(true)
    expect(result.exitCode).toBe(0)
  })

  it('missing required → exit 1', async () => {
    const fs = createFakeFs('/work')
    await fs.writeFile('/work/.env', 'DATABASE_URL=x\n')
    const log = createFakeLogger()
    const ports = createFakePorts({ fs, log })
    const result = await runCheckEnv(ports)
    expect(result.ok).toBe(false)
    expect(result.exitCode).toBe(1)
    expect(log.messages.some((m) => m.level === 'error')).toBe(true)
  })

  it('warns on incomplete s3/smtp', async () => {
    const fs = createFakeFs('/work')
    await fs.writeFile(
      '/work/.env',
      [
        'DATABASE_URL=x',
        'PAYLOAD_SECRET=y',
        'CHAIBUILDER_APP_KEY=z',
        'NEXT_PUBLIC_SERVER_URL=http://localhost:3000',
        'NEXT_PUBLIC_SUBDOMAIN=localhost',
        'SMTP_HOST=mail',
      ].join('\n'),
    )
    const log = createFakeLogger()
    const ports = createFakePorts({ fs, log })
    await runCheckEnv(ports)
    expect(log.messages.some((m) => m.level === 'warn' && m.msg.includes('s3'))).toBe(true)
    expect(log.messages.some((m) => m.level === 'warn' && m.msg.includes('smtp'))).toBe(true)
  })
})
