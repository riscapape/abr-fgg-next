import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { count } from 'drizzle-orm'
import * as schema from '../src/db/schema'

dotenv.config({ path: '.env.local', quiet: true })

const url = process.env.TURSO_DATABASE_URL
const authToken = process.env.TURSO_AUTH_TOKEN
if (!url) throw new Error('TURSO_DATABASE_URL não configurada no .env.local')

const dumpDir = findDumpDir(process.argv[2])
const client = createClient({ url, authToken })
const db = drizzle(client, { schema })

function findDumpDir(arg?: string) {
  if (arg) return path.resolve(arg)
  const base = path.resolve('dumps')
  const latest = fs
    .readdirSync(base, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name.startsWith('supabase-'))
    .map(entry => entry.name)
    .sort()
    .pop()
  if (!latest) throw new Error('Nenhum dump encontrado em ./dumps')
  return path.join(base, latest)
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(path.join(dumpDir, file), 'utf8')) as T
}

async function insertChunks<T extends Record<string, unknown>>(
  rows: T[],
  insert: (chunk: T[]) => Promise<unknown>,
  size = 20
) {
  for (let i = 0; i < rows.length; i += size) {
    await insert(rows.slice(i, i + size))
  }
}

async function main() {
  await client.execute('PRAGMA foreign_keys = ON')

  const existing = await db.select({ total: count() }).from(schema.profiles)
  if ((existing[0]?.total ?? 0) > 0) {
    throw new Error('O banco destino já possui perfis. Importação cancelada para evitar sobrescrita.')
  }

  const authUsers = readJson<{ id: string; email?: string; created_at?: string }[]>('auth-users.json')
  const emailById = new Map(authUsers.map(user => [user.id, user.email?.toLowerCase()]))

  const profiles = readJson<Record<string, unknown>[]>('data/profiles.json').map(row => {
    const email = emailById.get(String(row.id))
    if (!email) throw new Error(`Usuário auth não encontrado para o perfil ${row.id}`)
    return {
      ...row,
      email,
      password_hash: '!reset-required',
      role: row.role === 'owner' ? ('owner' as const) : ('user' as const),
      is_active: Boolean(row.is_active)
    }
  }) as (typeof schema.profiles.$inferInsert)[]

  const tracks = readJson<Record<string, unknown>[]>('data/tracks.json') as (typeof schema.tracks.$inferInsert)[]
  const tires = readJson<Record<string, unknown>[]>('data/tires.json') as (typeof schema.tires.$inferInsert)[]
  const seasons = readJson<Record<string, unknown>[]>('data/seasons.json').map(row => ({
    ...row,
    is_active: Boolean(row.is_active)
  })) as (typeof schema.seasons.$inferInsert)[]
  const seasonRaces = readJson<Record<string, unknown>[]>('data/season_races.json') as (typeof schema.seasonRaces.$inferInsert)[]
  const cars = readJson<Record<string, unknown>[]>('data/cars.json').map(row => ({
    ...row,
    updated_at: row.updated_at ?? new Date().toISOString()
  })) as (typeof schema.cars.$inferInsert)[]
  const drivers = readJson<Record<string, unknown>[]>('data/drivers.json').map(row => ({
    ...row,
    created_at: row.created_at ?? new Date().toISOString(),
    updated_at: row.updated_at ?? new Date().toISOString()
  })) as (typeof schema.drivers.$inferInsert)[]
  const raceData = readJson<Record<string, unknown>[]>('data/race_data.json').map(row => ({
    ...row,
    updated_at: row.updated_at ?? new Date().toISOString()
  })) as (typeof schema.raceData.$inferInsert)[]
  const telemetry = readJson<Record<string, unknown>[]>('data/race_telemetry.json') as (typeof schema.raceTelemetry.$inferInsert)[]
  const plans = readJson<Record<string, unknown>[]>('data/season_plan_races.json') as (typeof schema.seasonPlanRaces.$inferInsert)[]

  await db.transaction(async tx => {
    await insertChunks(profiles, chunk => tx.insert(schema.profiles).values(chunk))
    await insertChunks(tracks, chunk => tx.insert(schema.tracks).values(chunk))
    await insertChunks(tires, chunk => tx.insert(schema.tires).values(chunk))
    await insertChunks(seasons, chunk => tx.insert(schema.seasons).values(chunk))
    await insertChunks(seasonRaces, chunk => tx.insert(schema.seasonRaces).values(chunk))
    await insertChunks(cars, chunk => tx.insert(schema.cars).values(chunk))
    await insertChunks(drivers, chunk => tx.insert(schema.drivers).values(chunk))
    await insertChunks(raceData, chunk => tx.insert(schema.raceData).values(chunk))
    await insertChunks(telemetry, chunk => tx.insert(schema.raceTelemetry).values(chunk))
    await insertChunks(plans, chunk => tx.insert(schema.seasonPlanRaces).values(chunk))
  })

  const tables = [
    ['profiles', schema.profiles],
    ['tracks', schema.tracks],
    ['tires', schema.tires],
    ['seasons', schema.seasons],
    ['season_races', schema.seasonRaces],
    ['cars', schema.cars],
    ['drivers', schema.drivers],
    ['race_data', schema.raceData],
    ['race_telemetry', schema.raceTelemetry],
    ['season_plan_races', schema.seasonPlanRaces]
  ] as const

  for (const [name, table] of tables) {
    const [{ total }] = await db.select({ total: count() }).from(table)
    console.log(`${name}: ${total}`)
  }
  console.log(`Origem: ${dumpDir}`)
  console.log('Senhas marcadas para redefinição (!reset-required).')
}

main()
  .catch(error => {
    console.error('Falha na importação:', error)
    process.exitCode = 1
  })
  .finally(() => client.close())
