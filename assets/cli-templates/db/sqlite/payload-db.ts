// Requires `@payloadcms/db-sqlite` — add to package.json when using the sqlite variant.
import { sqliteAdapter } from '@payloadcms/db-sqlite'

export const payloadDb = sqliteAdapter({
  client: {
    url: process.env.DATABASE_URL || 'file:./local.db',
  },
  push: false,
  idType: 'uuid',
  // SQLite migrations not shipped yet — leave migrationDir unset.
})
