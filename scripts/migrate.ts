import 'dotenv/config'
import dotenv from 'dotenv'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'

dotenv.config({ path: '.env.local', quiet: true })

const url = process.env.TURSO_DATABASE_URL
const authToken = process.env.TURSO_AUTH_TOKEN

if (!url) {
  console.error('TURSO_DATABASE_URL não configurada no .env.local')
  process.exit(1)
}

const client = createClient({ url, authToken })
const db = drizzle(client)

async function main() {
  await client.execute('PRAGMA foreign_keys = ON')
  await migrate(db, { migrationsFolder: './drizzle' })
  console.log('Migrações aplicadas com sucesso.')
}

main()
  .catch(error => {
    console.error('Falha ao aplicar migrações:', error)
    process.exit(1)
  })
  .finally(() => client.close())
