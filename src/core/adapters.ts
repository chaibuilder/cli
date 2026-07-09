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
    opts?: { cwd?: string; env?: Record<string, string>; timeout?: number },
  ): Promise<ExecResult>
}

export type NetPort = {
  /** Live postgres connectivity check: SELECT 1. Throws on failure. */
  checkPostgres(url: string, timeoutMs?: number): Promise<void>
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
  spinner(): { start(msg: string): void; stop(msg: string): void; error(msg: string): void }
}

export type Ports = {
  prompts: PromptsPort
  fs: FsPort
  exec: ExecPort
  net: NetPort
  template: TemplatePort
  log: LoggerPort
  randomBytes: (size: number) => Buffer
  /** Absolute path to bundled CLI assets (cli-templates/, scripts/cli/). */
  assetsRoot: string
}
