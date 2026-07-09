import { getSharedPgPool } from '@/db/shared-postgres'
import { createNodePgDB } from '~/db/node-pg'

export const chaiBuilderDb = createNodePgDB({ pool: getSharedPgPool() })
