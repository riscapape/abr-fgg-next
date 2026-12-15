import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import * as schema from './schema'

const url = process.env.TURSO_DATABASE_URL
const authToken = process.env.TURSO_AUTH_TOKEN

if (!url) {
  throw new Error('TURSO_DATABASE_URL não configurada')
}

const globalForDb = globalThis as unknown as {
  libsqlClient?: ReturnType<typeof createClient>
}

const client = globalForDb.libsqlClient ?? createClient({ url, authToken })
if (process.env.NODE_ENV !== 'production') {
  globalForDb.libsqlClient = client
}

export const db = drizzle(client, { schema })
export { client }
