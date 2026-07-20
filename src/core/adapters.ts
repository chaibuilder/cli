export type PromptsPort = {
  text(opts: {
    message: string
    placeholder?: string
    defaultValue?: string
    validate?: (v: string) => string | undefined
  }): Promise<string>
  password(opts: {
    message: string
    validate?: (v: string) => string | undefined
  }): Promise<string>
  select<T extends string>(opts: {
    message: string
    options: { value: T; label: string; hint?: string }[]
    initialValue?: T
  }): Promise<T>
  confirm(opts: { message: string; initialValue?: boolean }): Promise<boolean>
  isCancel(value: unknown): boolean
}

export type FsPort = {
  exists(path: string): Promise<boolean>
  isEmptyDir(path: string): Promise<boolean>
  readFile(path: string): Promise<string>
  writeFile(path: string, content: string): Promise<void>
  mkdir(path: string, opts?: { recursive?: boolean }): Promise<void>
  readdir(path: string): Promise<string[]>
  rm(path: string, opts?: { recursive?: boolean; force?: boolean }): Promise<void>
  copyFile(src: string, dest: string): Promise<void>
  cp(src: string, dest: string, opts?: { recursive?: boolean }): Promise<void>
  cwd(): string
  join(...parts: string[]): string
  resolve(...parts: string[]): string
}

export type ExecResult = { stdout: string; stderr: string; exitCode: number }
export type ExecPort = {
  run(
    cmd: string,
    args: string[],
    opts?: { cwd?: string; env?: Record<string, string>; timeout?: number; stdio?: 'pipe' | 'inherit' | 'ignore'; onProgress?: (data: string) => void },
  ): Promise<ExecResult>
}

export type TemplatePort = {
  download(source: string, dest: string): Promise<void>
}

export type LoggerPort = {
  intro(msg: string): void
  outro(msg: string): void
  info(msg: string): void
  success(msg: string): void
  warn(msg: string): void
  error(msg: string): void
  /** Prints a gutter line preceded by a blank `│` — used for phase headers. */
  message(msg: string): void
  /** Prints a tight `│  msg` line with no blank line above it. */
  note(msg: string): void
  spinner(): { start(msg: string): void; stop(msg: string): void; error(msg: string): void; message(msg: string): void }
  /**
   * Like spinner(), but completed tasks render as a packed `│  ✔ msg` checklist
   * row (no blank line between rows) instead of clack's `◇ msg`. Used only for
   * the Database-setup steps (template / deps / migrations).
   */
  taskSpinner(opts?: { leadingBlank?: boolean }): { start(msg: string): void; stop(msg: string): void; error(msg: string): void; message(msg: string): void }
}

/** Event name in `cmd:step/action/result` form, e.g. `create:template_clone/finish/success`. */
export type TelemetryEvent = string

export type TelemetryPort = {
  /** Fire-and-forget: records an event. Never throws, never blocks. */
  capture(event: TelemetryEvent, properties?: Record<string, unknown>): void
  /** Await in-flight sends (bounded by timeout) before the process exits. */
  flush(timeoutMs?: number): Promise<void>
}

export type Ports = {
  prompts: PromptsPort
  fs: FsPort
  exec: ExecPort
  template: TemplatePort
  log: LoggerPort
  telemetry: TelemetryPort
  randomBytes: (size: number) => Buffer
}
