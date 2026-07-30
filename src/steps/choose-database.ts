import type { Step } from "../core/context.js";
import { CliError } from "../core/errors.js";
import { dequoteUrl, validateLibsqlUrlShape } from "../lib/sqlite-url.js";
import { verifyPostgresConnection } from "../postgres/client.js";
import { validatePostgresUrlShape } from "../postgres/url.js";
import { createClient } from "@libsql/client";

const LOCAL_DB_URL = "file:./local.db";

export const chooseDatabase: Step = async (ctx, ports) => {
  const dbChoice = await ports.prompts.select({
    message: "Choose database",
    options: [
      {
        value: "sqlite" as const,
        label: "SQLite",
        hint: "Local file or Remote libSQL/Turso",
      },
      { value: "postgres" as const, label: "Postgres", hint: "Remote (Neon, supabase etc)" },
    ],
    initialValue: "sqlite",
  });
  if (ports.prompts.isCancel(dbChoice)) throw new CliError("Cancelled");

  if (dbChoice === "postgres") return choosePostgres(ctx, ports);
  return chooseSqlite(ctx, ports);
};

async function chooseSqlite(
  ctx: Parameters<Step>[0],
  ports: Parameters<Step>[1],
) {
  const mode = await ports.prompts.select({
    message: "SQLite database",
    options: [
      {
        value: "local" as const,
        label: "Local file",
        hint: `${LOCAL_DB_URL}, zero config`,
      },
      {
        value: "remote" as const,
        label: "Remote (libSQL/Turso)",
        hint: "url + auth token",
      },
    ],
    initialValue: "local",
  });
  if (ports.prompts.isCancel(mode)) throw new CliError("Cancelled");

  if (mode === "local") {
    return {
      dbChoice: "sqlite" as const,
      databaseUrl: LOCAL_DB_URL,
      databaseAuthToken: undefined,
    };
  }

  const previous =
    ctx.databaseUrl && ctx.databaseUrl !== LOCAL_DB_URL
      ? ctx.databaseUrl
      : undefined;
  const raw = await ports.prompts.text({
    message: "libSQL database URL",
    placeholder: "libsql://your-db.turso.io",
    defaultValue: previous,
    validate: (v) => validateLibsqlUrlShape(v),
  });
  if (ports.prompts.isCancel(raw)) throw new CliError("Cancelled");
  const url = dequoteUrl(String(raw));

  const token = await ports.prompts.password({
    message: "Auth token (leave blank if none)",
  });
  if (ports.prompts.isCancel(token)) throw new CliError("Cancelled");
  const authToken = String(token).trim() || undefined;

  const spinner = ports.log.spinner();
  spinner.start("Verifying database connection");
  try {
    const client = createClient({ url, authToken });
    await client.execute("SELECT 1");
    spinner.stop("Database connection verified");
  } catch (err: any) {
    spinner.error("Failed to connect to database");
    throw new CliError("Could not verify database connection: " + err.message);
  }

  return {
    dbChoice: "sqlite" as const,
    databaseUrl: url,
    databaseAuthToken: authToken,
  };
}

async function choosePostgres(
  ctx: Parameters<Step>[0],
  ports: Parameters<Step>[1],
) {
  const previous = ctx.dbChoice === "postgres" ? ctx.databaseUrl : undefined;
  const raw = await ports.prompts.text({
    message: "Postgres database URL",
    placeholder: "postgres://user:password@host:5432/db",
    defaultValue: previous,
    validate: (v) => validatePostgresUrlShape(v),
  });
  if (ports.prompts.isCancel(raw)) throw new CliError("Cancelled");
  const url = dequoteUrl(String(raw));

  const spinner = ports.log.spinner();
  spinner.start("Verifying database connection");
  try {
    await verifyPostgresConnection(url);
    spinner.stop("Database connection verified");
  } catch (err: any) {
    spinner.error("Failed to connect to database");
    throw new CliError("Could not verify database connection: " + err.message);
  }

  return {
    dbChoice: "postgres" as const,
    databaseUrl: url,
    databaseAuthToken: undefined,
  };
}
