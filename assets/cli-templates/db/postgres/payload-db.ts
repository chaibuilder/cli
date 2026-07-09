import path from 'path'
import { fileURLToPath } from 'url'
import { sharedPoolPostgresAdapter } from '@/db/shared-postgres'
import { migrations } from '@/migrations'
import { chaiBuilderSchemaHook } from '@/chai-db'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export const payloadDb = sharedPoolPostgresAdapter({
  push: false,
  beforeSchemaInit: [chaiBuilderSchemaHook],
  idType: 'uuid',
  migrationDir: path.resolve(dirname, '../migrations'),
  prodMigrations: migrations,
  ...(process.env.CHAIBUILDER_POSTGRESS_SCHEMA
    ? { schemaName: process.env.CHAIBUILDER_POSTGRESS_SCHEMA }
    : {}),
})
