// Importa o bundle exportado pela extensão Forum Telemetry Collector (v2)
// para o banco do app.
//
// Uso:
//   tsx scripts/import-forum-telemetry.ts <export.json> --user <userId>
//   (ou variável de ambiente FORUM_IMPORT_USER_ID)
//
// - Resolve track_id via gpro_track_id → tracks.gpro_id, fallback pelo nome
//   (mesma lógica de saveRaceTelemetry em src/lib/services/user-data.ts).
// - Upsert idempotente por source_post_id (índice único da migração 0006):
//   recolher o mesmo post atualiza em vez de duplicar. Se o post existir
//   para outro usuário, a linha passa para o usuário de destino (um post =
//   uma linha).
// - Grava os dados forum-only (staff, DT, pontos de teste, Comb%/Pneu%
//   observados, km de pneu por stint, texto bruto) em forum_telemetry_extras.

import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { eq, sql } from 'drizzle-orm'
import * as schema from '../src/db/schema'

dotenv.config({ path: '.env.local', quiet: true })

const url = process.env.TURSO_DATABASE_URL
const authToken = process.env.TURSO_AUTH_TOKEN
if (!url) throw new Error('TURSO_DATABASE_URL não configurada no .env.local')

// ===== Argumentos =====

const args = process.argv.slice(2)
const filePathArg = args.find(arg => !arg.startsWith('--'))
if (!filePathArg) {
  console.error('Uso: tsx scripts/import-forum-telemetry.ts <export.json> --user <userId>')
  process.exit(1)
}
const filePath: string = filePathArg
const userIndex = args.indexOf('--user')
const userIdArg =
  (userIndex >= 0 ? args[userIndex + 1] : undefined) ?? process.env.FORUM_IMPORT_USER_ID
if (!userIdArg) {
  console.error('Informe o usuário destino: --user <userId> ou FORUM_IMPORT_USER_ID.')
  process.exit(1)
}
const userId: string = userIdArg

// ===== Tipos do bundle exportado pela extensão =====

type ExportTelemetry = {
  source_post_id: string | null
  source_author: string | null
  source_url: string | null
  season: number
  race_number: number
  track_id: null
  gpro_track_id: number | null
  track_name: string | null
  group_name: string | null
  collected_at: string
  data: Record<string, unknown>
  extras: {
    header_identifier?: number | null
    staff_facilities?: Record<string, unknown> | null
    technical_director?: Record<string, unknown> | null
    test_points?: Record<string, unknown> | null
    observed_laps?: schema.ObservedTelemetryLap[] | null
    stints_observations?: schema.StintObservationRow[] | null
    fuel?: { race_consumption_liters: number | null; efficiency_km_per_liter: number | null } | null
    driver_extra?: Record<string, unknown> | null
  } | null
  raw_text: string | null
}

type ExportBundle = {
  schema_version?: string
  exported_at?: string
  count?: number
  telemetries?: ExportTelemetry[]
}

const client = createClient({ url, authToken })
const db = drizzle(client, { schema })

// ===== Resolução de pista (cache para não repetir queries) =====

const trackCache = new Map<string, string | null>()

// Nomes alternativos usados nos posts do fórum para pistas do app.
const TRACK_ID_ALIASES: Record<string, string> = {
  lusail: 'losail'
}

async function resolveTrackId(
  gproTrackId: number | null,
  trackName: string | null
): Promise<string | null> {
  const cacheKey = `${gproTrackId ?? ''}|${trackName?.toLowerCase() ?? ''}`
  const cached = trackCache.get(cacheKey)
  if (cached !== undefined) return cached

  let resolved: string | null = null
  if (gproTrackId != null) {
    const byGpro = await db
      .select({ id: schema.tracks.id })
      .from(schema.tracks)
      .where(eq(schema.tracks.gpro_id, gproTrackId))
      .limit(1)
    if (byGpro[0]) resolved = byGpro[0].id
  }
  if (!resolved && trackName) {
    const normalized = trackName.trim().toLowerCase()
    const aliasId = TRACK_ID_ALIASES[normalized]
    if (aliasId) {
      const byAlias = await db
        .select({ id: schema.tracks.id })
        .from(schema.tracks)
        .where(eq(schema.tracks.id, aliasId))
        .limit(1)
      if (byAlias[0]) resolved = byAlias[0].id
    }
    if (!resolved) {
      const byName = await db
        .select({ id: schema.tracks.id })
        .from(schema.tracks)
        .where(sql`lower(${schema.tracks.name}) = lower(${trackName})`)
        .limit(1)
      if (byName[0]) resolved = byName[0].id
    }
  }
  trackCache.set(cacheKey, resolved)
  return resolved
}

// ===== Importação =====

async function main() {
  await client.execute('PRAGMA foreign_keys = ON')

  const profile = await db
    .select({ id: schema.profiles.id })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, userId))
    .limit(1)
  if (!profile[0]) throw new Error(`Usuário ${userId} não encontrado em profiles.`)

  const bundlePath = path.resolve(filePath!)
  const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8')) as ExportBundle
  const items = bundle.telemetries
  if (!items?.length) throw new Error('Bundle sem telemetrias.')

  let inserted = 0
  let updated = 0
  let skipped = 0
  let extrasWritten = 0
  const unresolvedTracks = new Set<string>()

  for (const item of items) {
    if (
      typeof item.season !== 'number' ||
      typeof item.race_number !== 'number' ||
      item.data == null ||
      typeof item.data !== 'object'
    ) {
      skipped++
      continue
    }

    const resolvedTrackId = await resolveTrackId(item.gpro_track_id ?? null, item.track_name ?? null)
    if (!resolvedTrackId) unresolvedTracks.add(item.track_name ?? '(sem nome)')

    const collectedAt = item.collected_at || new Date().toISOString()

    // Upsert por source_post_id (quando ausente, insere sem dedupe).
    let telemetryId: number | null = null
    if (item.source_post_id) {
      const existing = await db
        .select({ id: schema.raceTelemetry.id })
        .from(schema.raceTelemetry)
        .where(eq(schema.raceTelemetry.source_post_id, item.source_post_id))
        .limit(1)
      if (existing[0]) telemetryId = existing[0].id
    }

    const row = {
      user_id: userId,
      season: item.season,
      race_number: item.race_number,
      track_id: resolvedTrackId,
      gpro_track_id: item.gpro_track_id ?? null,
      track_name: item.track_name ?? null,
      group_name: item.group_name ?? null,
      data: item.data,
      collected_at: collectedAt,
      source_post_id: item.source_post_id ?? null
    }

    if (telemetryId != null) {
      await db
        .update(schema.raceTelemetry)
        .set(row)
        .where(eq(schema.raceTelemetry.id, telemetryId))
      updated++
    } else {
      const insertedRows = await db
        .insert(schema.raceTelemetry)
        .values(row)
        .returning({ id: schema.raceTelemetry.id })
      telemetryId = insertedRows[0]?.id ?? null
      inserted++
    }

    // Extras forum-only (uma linha por telemetria).
    if (telemetryId != null && item.extras) {
      const extras = item.extras
      await db
        .insert(schema.forumTelemetryExtras)
        .values({
          telemetry_id: telemetryId,
          header_identifier: extras.header_identifier ?? null,
          staff_facilities: extras.staff_facilities ?? null,
          technical_director: extras.technical_director ?? null,
          test_points: extras.test_points ?? null,
          observed_laps: extras.observed_laps ?? null,
          stints_observations: extras.stints_observations ?? null,
          fuel_observations: extras.fuel ?? null,
          driver_extra: extras.driver_extra ?? null,
          raw_text: item.raw_text ?? null
        })
        .onConflictDoUpdate({
          target: schema.forumTelemetryExtras.telemetry_id,
          set: {
            header_identifier: extras.header_identifier ?? null,
            staff_facilities: extras.staff_facilities ?? null,
            technical_director: extras.technical_director ?? null,
            test_points: extras.test_points ?? null,
            observed_laps: extras.observed_laps ?? null,
            stints_observations: extras.stints_observations ?? null,
            fuel_observations: extras.fuel ?? null,
            driver_extra: extras.driver_extra ?? null,
            raw_text: item.raw_text ?? null
          }
        })
      extrasWritten++
    }
  }

  console.log(`Importação concluída (${bundlePath}):`)
  console.log(`  inseridas:  ${inserted}`)
  console.log(`  atualizadas: ${updated}`)
  console.log(`  ignoradas:  ${skipped}`)
  console.log(`  extras:     ${extrasWritten}`)
  if (unresolvedTracks.size) {
    console.log(
      `  pistas não resolvidas (track_id nulo): ${[...unresolvedTracks].join(', ')}`
    )
  }
}

main()
  .catch(error => {
    console.error('Falha na importação:', error)
    process.exitCode = 1
  })
  .finally(() => client.close())