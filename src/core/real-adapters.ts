import * as p from '@clack/prompts'
import { randomBytes as nodeRandomBytes } from 'node:crypto'
import { existsSync, promises as fsp } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execa } from 'execa'
import { downloadTemplate } from 'giget'
import postgres from 'postgres'
import type {
  ExecPort,
  FsPort,
  LoggerPort,
  NetPort,
  Ports,
  PromptsPort,
  TemplatePort,
} from './adapters.js'

function createPrompts(): PromptsPort {
  return {
    async text(opts) {
      const result = await p.text({
        message: opts.message,
        placeholder: opts.placeholder,
        defaultValue: opts.defaultValue,
        validate: opts.validate,
      })
      return result as string
    },
    async password(opts) {
      const result = await p.password({
        message: opts.message,
        validate: opts.validate,
      })
      return result as string
    },
    async select(opts) {
      const result = await p.select({
        message: opts.message,
        options: opts.options,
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
        const result = await execa(windowsCmd(cmd), args, {
          cwd: opts?.cwd,
          env: opts?.env ? { ...process.env, ...opts.env } : process.env,
          timeout: opts?.timeout,
          reject: false,
        })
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

function createNet(): NetPort {
  return {
    async checkPostgres(url, timeoutMs = 5000) {
      const sql = postgres(url, {
        max: 1,
        connect_timeout: Math.ceil(timeoutMs / 1000),
      })
      try {
        await sql`select 1`
      } finally {
        await sql.end({ timeout: 1 })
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

function createLog(): LoggerPort {
  return {
    intro: (msg) => p.intro(msg),
    outro: (msg) => p.outro(msg),
    info: (msg) => p.log.info(msg),
    success: (msg) => p.log.success(msg),
    warn: (msg) => p.log.warn(msg),
    error: (msg) => p.log.error(msg),
    spinner: () => {
      const s = p.spinner()
      return {
        start: (msg) => s.start(msg),
        stop: (msg) => s.stop(msg),
        error: (msg) => s.stop(msg),
      }
    },
  }
}

function findAssetsRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url))
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, 'assets')
    if (existsSync(candidate)) return candidate
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return path.join(dir, 'assets')
}

export function createRealPorts(): Ports {
  return {
    prompts: createPrompts(),
    fs: createFs(),
    exec: createExec(),
    net: createNet(),
    template: createTemplate(),
    log: createLog(),
    randomBytes: (size) => nodeRandomBytes(size),
    assetsRoot: findAssetsRoot(),
  }
}
