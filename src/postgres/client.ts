import { Pool } from "pg";

// Suppress noisy security warnings from pg-connection-string regarding upcoming
// changes to standard sslmode/libpq SSL behavior. We do this by safely wrapping
// process.emitWarning to intercept and discard that specific message.
const originalEmitWarning = process.emitWarning;
process.emitWarning = function (warning, ...args) {
  const isSslWarning = (msg: string) =>
    msg.includes("SECURITY WARNING: The SSL modes");
  if (typeof warning === "string" && isSslWarning(warning)) return;
  if (
    warning instanceof Error &&
    warning.message &&
    isSslWarning(warning.message)
  )
    return;
  return originalEmitWarning.apply(this, [warning, ...args] as any);
};

/**
 * Minimal client shape shared with the libSQL client (`execute` + `close`) so
 * `lib/app-record.ts` can run the exact same SQL against either engine.
 */
export type PgDbClient = {
  execute(
    query: string | { sql: string; args?: unknown[] },
  ): Promise<{ rows: Record<string, unknown>[] }>;
  close(): Promise<void>;
};

/**
 * The CLI's shared SQL (in `lib/app-record.ts`) is written with libSQL/SQLite's
 * `?` positional placeholders. Postgres uses `$1, $2, ...` instead — this
 * rewrites them 1:1, in order, with no other changes to the query text.
 */
function toPgPlaceholders(sql: string): string {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

/** Opens a Postgres connection pool wrapped in the shared `{ execute, close }` client shape. */
export function openPostgresDb(databaseUrl: string): PgDbClient {
  const pool = new Pool({ connectionString: databaseUrl });
  return {
    async execute(query) {
      const { sql, args } =
        typeof query === "string"
          ? { sql: query, args: [] as unknown[] }
          : { args: [], ...query };
      const res = await pool.query(toPgPlaceholders(sql), args);
      return { rows: res.rows };
    },
    async close() {
      await pool.end();
    },
  };
}

/** Verifies a Postgres database is reachable with the given connection string. */
export async function verifyPostgresConnection(
  databaseUrl: string,
): Promise<void> {
  const pool = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 10_000,
  });
  try {
    await pool.query("SELECT 1");
  } finally {
    await pool.end();
  }
}
