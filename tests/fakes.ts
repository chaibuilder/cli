import path from 'node:path'
import type {
  ExecPort,
  ExecResult,
  FsPort,
  LoggerPort,
  Ports,
  PromptsPort,
  TelemetryEvent,
  TelemetryPort,
  TemplatePort,
} from '../src/core/adapters.js'

export type FakeFs = FsPort & {
  files: Map<string, string>
  dirs: Set<string>
}

function norm(p: string): string {
  return path.normalize(p)
}

export function createFakeFs(cwd = '/tmp/chai-cwd'): FakeFs {
  const files = new Map<string, string>()
  const dirs = new Set<string>([norm(cwd)])

  const ensureParent = (filePath: string) => {
    let dir = path.dirname(filePath)
    while (dir && dir !== path.dirname(dir)) {
      dirs.add(norm(dir))
      dir = path.dirname(dir)
    }
  }

  const api: FakeFs = {
    files,
    dirs,
    async exists(p) {
      const n = norm(p)
      return files.has(n) || dirs.has(n)
    },
    async isEmptyDir(p) {
      const n = norm(p)
      if (!dirs.has(n) && !files.has(n)) return true
      const prefix = n.endsWith(path.sep) ? n : n + path.sep
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) return false
      }
      for (const d of dirs) {
        if (d !== n && d.startsWith(prefix)) return false
      }
      return true
    },
    async readFile(p) {
      const n = norm(p)
      if (!files.has(n)) throw new Error(`ENOENT: ${n}`)
      return files.get(n)!
    },
    async writeFile(p, content) {
      const n = norm(p)
      ensureParent(n)
      files.set(n, content)
    },
    async mkdir(p, opts) {
      const n = norm(p)
      if (opts?.recursive) {
        ensureParent(n)
        dirs.add(n)
      } else {
        dirs.add(n)
      }
    },
    async readdir(p) {
      const n = norm(p)
      const prefix = n.endsWith(path.sep) ? n : n + path.sep
      const names = new Set<string>()
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) {
          const rest = f.slice(prefix.length)
          const name = rest.split(path.sep)[0]
          if (name) names.add(name)
        }
      }
      for (const d of dirs) {
        if (d.startsWith(prefix) && d !== n) {
          const rest = d.slice(prefix.length)
          const name = rest.split(path.sep)[0]
          if (name) names.add(name)
        }
      }
      return [...names]
    },
    async rm(p, opts) {
      const n = norm(p)
      files.delete(n)
      dirs.delete(n)
      if (opts?.recursive) {
        const prefix = n.endsWith(path.sep) ? n : n + path.sep
        for (const f of [...files.keys()]) {
          if (f.startsWith(prefix) || f === n) files.delete(f)
        }
        for (const d of [...dirs]) {
          if (d.startsWith(prefix) || d === n) dirs.delete(d)
        }
      }
    },
    async copyFile(src, dest) {
      const s = norm(src)
      const d = norm(dest)
      if (!files.has(s)) throw new Error(`ENOENT: ${s}`)
      ensureParent(d)
      files.set(d, files.get(s)!)
    },
    async cp(src, dest, opts) {
      const s = norm(src)
      const d = norm(dest)
      if (files.has(s)) {
        ensureParent(d)
        files.set(d, files.get(s)!)
        return
      }
      if (dirs.has(s)) {
        if (!opts?.recursive) throw new Error(`EISDIR: ${s}`)
        ensureParent(d)
        dirs.add(d)
        const prefix = s.endsWith(path.sep) ? s : s + path.sep
        for (const f of [...files.keys()]) {
          if (f.startsWith(prefix)) {
            const target = norm(path.join(d, f.slice(prefix.length)))
            ensureParent(target)
            files.set(target, files.get(f)!)
          }
        }
        for (const dir of [...dirs]) {
          if (dir.startsWith(prefix)) {
            dirs.add(norm(path.join(d, dir.slice(prefix.length))))
          }
        }
        return
      }
      throw new Error(`ENOENT: ${s}`)
    },
    cwd: () => cwd,
    join: (...parts) => path.join(...parts),
    resolve: (...parts) => path.resolve(...parts),
  }

  return api
}

export function createScriptedPrompts(answers: unknown[]): PromptsPort & { remaining: unknown[] } {
  const queue = [...answers]
  const next = () => {
    if (queue.length === 0) throw new Error('No more scripted prompt answers')
    return queue.shift()
  }
  return {
    remaining: queue,
    async text(opts) {
      const v = next()
      if (typeof v === 'string' && opts.validate) {
        const err = opts.validate(v)
        if (err) throw new Error(err)
      }
      return v as string
    },
    async password(opts) {
      const v = next()
      if (typeof v === 'string' && opts.validate) {
        const err = opts.validate(v)
        if (err) throw new Error(err)
      }
      return v as string
    },
    async select() {
      return next() as never
    },
    async confirm() {
      return next() as boolean
    },
    isCancel(value) {
      return value === Symbol.for('clack.cancelled') || value === 'CANCEL'
    },
  }
}

export type ExecCall = { cmd: string; args: string[]; opts?: { cwd?: string } }

export function createRecordingExec(
  script: Record<string, ExecResult | ((call: ExecCall) => ExecResult)>,
): ExecPort & { calls: ExecCall[] } {
  const calls: ExecCall[] = []
  return {
    calls,
    async run(cmd, args, opts) {
      const call: ExecCall = { cmd, args, opts: opts ? { cwd: opts.cwd } : undefined }
      calls.push(call)
      const key = [cmd, ...args].join(' ')
      const softKey = [cmd, args[0], args[1]].filter(Boolean).join(' ')
      const handler = script[key] ?? script[softKey] ?? script[cmd]
      if (!handler) {
        return { stdout: '', stderr: `no script for: ${key}`, exitCode: 1 }
      }
      return typeof handler === 'function' ? handler(call) : handler
    },
  }
}

export function createFakeTemplate(): TemplatePort & { downloads: { source: string; dest: string }[] } {
  const downloads: { source: string; dest: string }[] = []
  return {
    downloads,
    async download(source, dest) {
      downloads.push({ source, dest })
    },
  }
}

export function createFakeLogger(): LoggerPort & {
  messages: { level: string; msg: string }[]
} {
  const messages: { level: string; msg: string }[] = []
  const push = (level: string) => (msg: string) => {
    messages.push({ level, msg })
  }
  return {
    messages,
    intro: push('intro'),
    outro: push('outro'),
    info: push('info'),
    success: push('success'),
    warn: push('warn'),
    error: push('error'),
    message: push('message'),
    note: push('note'),
    spinner: () => ({
      start: push('spinner:start'),
      stop: push('spinner:stop'),
      error: push('spinner:error'),
      message: push('spinner:message'),
    }),
    taskSpinner: () => ({
      start: push('task:start'),
      stop: push('task:stop'),
      error: push('task:error'),
      message: push('task:message'),
    }),
  }
}

export function fixedRandomBytes(fill = 0xab): (size: number) => Buffer {
  return (size) => Buffer.alloc(size, fill)
}

export type FakeTelemetry = TelemetryPort & {
  events: { event: TelemetryEvent; properties: Record<string, unknown> }[]
  flushed: number
}

export function createFakeTelemetry(): FakeTelemetry {
  const events: FakeTelemetry['events'] = []
  const api: FakeTelemetry = {
    events,
    flushed: 0,
    capture(event, properties = {}) {
      events.push({ event, properties })
    },
    async flush() {
      api.flushed += 1
    },
  }
  return api
}

export function createFakePorts(partial: Partial<Ports> & { fs?: FakeFs } = {}): Ports & {
  fs: FakeFs
  log: ReturnType<typeof createFakeLogger>
  telemetry: FakeTelemetry
} {
  const fs = partial.fs ?? createFakeFs()
  const log = (partial.log as ReturnType<typeof createFakeLogger>) ?? createFakeLogger()
  const telemetry = (partial.telemetry as FakeTelemetry) ?? createFakeTelemetry()
  return {
    prompts: partial.prompts ?? createScriptedPrompts([]),
    fs,
    exec: partial.exec ?? createRecordingExec({}),
    template: partial.template ?? createFakeTemplate(),
    log,
    telemetry,
    randomBytes: partial.randomBytes ?? fixedRandomBytes(),
  }
}
