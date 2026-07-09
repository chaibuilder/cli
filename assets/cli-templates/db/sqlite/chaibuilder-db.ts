import { createLibsqlDB } from '~/db/libsql'

export const chaiBuilderDb = createLibsqlDB({
  url: process.env.DATABASE_URL || 'file:./local.db',
})
