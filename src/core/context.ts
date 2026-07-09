export type DbChoice = 'sqlite' | 'postgres'
export type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun'

export type WizardState = {
  appName: string
  appDir: string
  packageManager: PackageManager
  dbChoice: DbChoice
  databaseUrl: string
  adminUserId?: string
  adminEmail?: string
  appId?: string
  cwd?: string
  /** Injected npm_config_user_agent for detect step (tests). */
  userAgent?: string
}

export type Step = (
  ctx: WizardState,
  ports: import('./adapters.js').Ports,
) => Promise<Partial<WizardState>>
