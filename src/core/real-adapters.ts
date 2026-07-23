import * as p from '@clack/prompts'
import pc from 'picocolors'


import { randomBytes as nodeRandomBytes } from 'node:crypto'
import { promises as fsp } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { execa } from 'execa'
import { downloadTemplate } from 'giget'
import { createTelemetry, resolveDistinctId, telemetryDisabled } from '../lib/telemetry.js'
import { telemetryQueuePath } from '../lib/telemetry-queue.js'
import type {
  ExecPort,
  FsPort,
  LoggerPort,
  Ports,
  PromptsPort,
  TemplatePort,
} from './adapters.js'

const require = createRequire(import.meta.url)

/** CLI version from package.json — '../package.json' when bundled in dist/, else dev path. */
function cliVersion(): string {
  try {
    return require('../package.json').version
  } catch {
    try {
      return require('../../package.json').version
    } catch {
      return '0.0.0'
    }
  }
}

function createPrompts(): PromptsPort {
  return {
    async text(opts) {
      const result = await p.text({
        message: opts.message,
        placeholder: opts.placeholder,
        defaultValue: opts.defaultValue,
        validate: opts.validate ? (v) => opts.validate!(v as string) : undefined,
      })
      return result as string
    },
    async password(opts) {
      const result = await p.password({
        message: opts.message,
        validate: opts.validate ? (v) => opts.validate!(v as string) : undefined,
      })
      return result as string
    },
    async select(opts) {
      const result = await p.select({
        message: opts.message,
        options: opts.options as any,
        initialValue: opts.initialValue,
      })
      return result as never
    },
    async confirm(opts) {
      const result = await p.confirm({
        message: opts.message,
        initialValue: opts.initialValue,
      })
      return result as boolean
    },
    isCancel: p.isCancel,
  }
}

function createFs(): FsPort {
  return {
    async exists(filePath) {
      try {
        await fsp.access(filePath)
        return true
      } catch {
        return false
      }
    },
    async isEmptyDir(dirPath) {
      try {
        const entries = await fsp.readdir(dirPath)
        return entries.length === 0
      } catch {
        return true
      }
    },
    readFile: (filePath) => fsp.readFile(filePath, 'utf8'),
    writeFile: (filePath, content) => fsp.writeFile(filePath, content, 'utf8'),
    mkdir: (dirPath, opts) => fsp.mkdir(dirPath, opts).then(() => undefined),
    readdir: (dirPath) => fsp.readdir(dirPath),
    rm: (filePath, opts) => fsp.rm(filePath, opts),
    copyFile: (src, dest) => fsp.copyFile(src, dest),
    cp: (src, dest, opts) => fsp.cp(src, dest, { recursive: opts?.recursive }),
    cwd: () => process.cwd(),
    join: (...parts) => path.join(...parts),
    resolve: (...parts) => path.resolve(...parts),
  }
}

function windowsCmd(cmd: string): string {
  if (process.platform !== 'win32') return cmd
  if (cmd === 'pnpm' || cmd === 'npm' || cmd === 'yarn' || cmd === 'bun') {
    return `${cmd}.cmd`
  }
  return cmd
}

function createExec(): ExecPort {
  return {
    async run(cmd, args, opts) {
      try {
        const child = execa(windowsCmd(cmd), args, {
          cwd: opts?.cwd,
          env: opts?.env ? { ...process.env, ...opts.env } : process.env,
          timeout: opts?.timeout,
          reject: false,
          stdio: opts?.stdio ?? 'pipe',
        })
        if (opts?.onProgress) {
          child.stdout?.on('data', (chunk) => opts.onProgress!(chunk.toString()))
          child.stderr?.on('data', (chunk) => opts.onProgress!(chunk.toString()))
        }
        const result = await child
        return {
          stdout: result.stdout ?? '',
          stderr: result.stderr ?? '',
          exitCode: result.exitCode ?? 1,
        }
      } catch (err) {
        const e = err as { stdout?: string; stderr?: string; exitCode?: number }
        return {
          stdout: e.stdout ?? '',
          stderr: e.stderr ?? String(err),
          exitCode: e.exitCode ?? 1,
        }
      }
    },
  }
}

function createTemplate(): TemplatePort {
  return {
    async download(source, dest) {
      await downloadTemplate(source, { dir: dest, force: true })
    },
  }
}

const SPINNER_FRAMES = ['◒', '◐', '◓', '◑']

/**
 * A single-line task spinner whose completed row is rendered as a packed
 * `│  ✔ msg` checklist entry (matching clack's gray gutter), instead of
 * clack's `◇ msg` + blank line. Rows stack tightly with no gaps between them.
 */
function createTaskSpinner(opts?: { leadingBlank?: boolean }) {
  const bar = pc.gray('│')
  const isTTY = Boolean(process.stdout.isTTY)
  let timer: ReturnType<typeof setInterval> | null = null
  let label = ''
  let frame = 0

  const clearLine = () => process.stdout.write('\r\x1b[K')
  const draw = () => {
    clearLine()
    // Keep the animated line to a single terminal row (label is plain text).
    const room = (process.stdout.columns || 80) - 6
    const text = label.length > room ? label.slice(0, Math.max(1, room - 1)) + '…' : label
    process.stdout.write(`${bar}  ${pc.magenta(SPINNER_FRAMES[frame])}  ${text}`)
    frame = (frame + 1) % SPINNER_FRAMES.length
  }
  const finish = (symbol: string, msg?: string) => {
    if (msg !== undefined) label = msg
    if (timer) { clearInterval(timer); timer = null }
    if (isTTY) { clearLine(); process.stdout.write('\x1b[?25h') }
    process.stdout.write(`${bar}  ${symbol} ${label}\n`)
  }

  return {
    start(msg: string) {
      label = msg
      if (opts?.leadingBlank) process.stdout.write(`${bar}\n`)
      if (isTTY) {
        process.stdout.write('\x1b[?25l')
        draw()
        timer = setInterval(draw, 120)
      }
    },
    message(msg: string) {
      label = msg
      if (isTTY && timer) draw()
    },
    stop(msg: string) {
      finish(pc.green('✔'), msg)
    },
    error(msg: string) {
      finish(pc.red('✗'), msg)
    },
  }
}

function createLog(): LoggerPort {
  return {
    intro: (msg) => p.intro(msg),
    outro: (msg) => p.outro(msg),
    info: (msg) => p.log.info(msg),
    success: (msg) => p.log.success(msg),
    warn: (msg) => p.log.warn(msg),
    error: (msg) => p.log.error(msg),
    message: (msg) => p.log.message(msg),
    note: (msg) => process.stdout.write(`${pc.gray('│')}  ${msg}\n`),
    spinner: () => {
      const s = p.spinner()
      return {
        start: (msg) => s.start(msg),
        stop: (msg) => s.stop(msg),
        error: (msg) => s.stop(msg),
        message: (msg) => s.message(msg),
      }
    },
    taskSpinner: (opts) => createTaskSpinner(opts),
  }
}

export function createRealPorts(): Ports {
  const optedOut = telemetryDisabled()
  return {
    prompts: createPrompts(),
    fs: createFs(),
    exec: createExec(),
    template: createTemplate(),
    log: createLog(),
    telemetry: createTelemetry({
      cliVersion: cliVersion(),
      disabled: optedOut,
      distinctId: optedOut ? undefined : resolveDistinctId(),
      queueFile: telemetryQueuePath(),
    }),
    randomBytes: (size) => nodeRandomBytes(size),
  }
}
