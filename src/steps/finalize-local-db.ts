import type { Step } from '../core/context.js'
import { createClient } from '@libsql/client'
import { localDbPath } from '../lib/sqlite-url.js'

/**
 * Makes a locally-created SQLite file importable by Turso.
 *
 * `turso db import` (and the dashboard upload) require the SQLite file to be in
 * WAL journal mode — it errors out and tells you to run `PRAGMA journal_mode =
 * WAL` otherwise. But `@libsql/client`'s local driver creates the file in the
 * default rollback (`DELETE`) journal mode, so the `local.db` this CLI produces
 * is rejected by Turso as-is.
 *
 * We switch the file's header to WAL mode and checkpoint so every committed row
 * lives in the main `.db` file (nothing stranded in a `-wal` sidecar), leaving a
 * single self-contained `local.db` that uploads to Turso directly.
 *
 * Only runs for local `file:` databases — remote libSQL/Turso databases are
 * managed by the service and need no finalization.
 */
export const finalizeLocalDb: Step = async (ctx, ports) => {
  const dbPath = localDbPath(ctx.appDir, ctx.databaseUrl, ports.fs.join)
  if (!dbPath) return {}
  if (!(await ports.fs.exists(dbPath))) return {}

  const spinner = ports.log.spinner()
  spinner.start('Making database Turso-compatible')

  let checkpointBusy = false
  try {
    const client = createClient({ url: `file:${dbPath}` })
    try {
      // Stamp the file header as WAL (what Turso's import check requires).
      await client.execute('PRAGMA journal_mode=WAL')
      // Fold every committed frame into the main file and truncate the WAL, so
      // uploading local.db on its own carries all the data.
      const res = await client.execute('PRAGMA wal_checkpoint(TRUNCATE)')
      checkpointBusy = Number(res.rows?.[0]?.busy ?? 0) !== 0
    } finally {
      try {
        client.close?.()
      } catch {}
    }
  } catch (err: any) {
    // Non-fatal: the app still works locally. Only a Turso upload needs this.
    spinner.error('Could not finalize local database')
    ports.log.warn(
      'Database created, but it could not be made Turso-compatible automatically: ' +
        String(err?.message || err),
    )
    return {}
  }

  if (checkpointBusy) {
    // A stray reader blocked a full checkpoint — some rows may still sit in the
    // WAL sidecar. Leave the sidecars in place so no data is lost, and warn.
    spinner.error('Could not fully finalize local database')
    ports.log.warn(
      'Database is in WAL mode but could not be fully checkpointed. Run ' +
        '"PRAGMA wal_checkpoint(TRUNCATE);" against local.db before uploading to Turso.',
    )
    return {}
  }

  // Checkpoint succeeded (WAL is empty) — drop the now-empty sidecars so only
  // local.db remains to upload.
  for (const suffix of ['-wal', '-shm']) {
    try {
      await ports.fs.rm(dbPath + suffix, { force: true })
    } catch {}
  }

  spinner.stop('Database is Turso-compatible')
  return {}
}
