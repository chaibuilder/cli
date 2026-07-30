export type DbChoice = "sqlite" | "postgres";
export type PackageManager = "pnpm" | "npm" | "yarn" | "bun";

export type WizardState = {
  appName: string;
  appDir: string;
  packageManager: PackageManager;
  /** Whether the package manager runs directly or is shimmed through corepack. */
  packageManagerVia?: "direct" | "corepack";
  dbChoice: DbChoice;
  databaseUrl: string;
  /** libSQL/Turso auth token for a remote SQLite database (optional; unused for Postgres). */
  databaseAuthToken?: string;
  adminEmail?: string;
  adminPassword?: string;
  payloadToken?: string;
  cwd?: string;
  /** Injected npm_config_user_agent for detect step (tests). */
  userAgent?: string;
};

export type Step = (
  ctx: WizardState,
  ports: import("./adapters.js").Ports,
) => Promise<Partial<WizardState>>;
