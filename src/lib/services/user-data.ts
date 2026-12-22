import crypto from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import {
  cars,
  drivers,
  qualyResults,
  raceData,
  raceReplays,
  raceSetups,
  raceTelemetry,
  seasonPlanRaces,
  seasons,
  standingsSnapshots,
  technicalDirectors,
  trackRecords,
  tracks,
  type QualyResultRow,
  type RaceReplayLap,
  type StandingRow
} from '@/db/schema'
import type { RaceAnalysisTelemetry } from '@/lib/gpro/race-analysis'

const CAR_FIELDS = [
  'chassis_lvl', 'engine_lvl', 'front_wing_lvl', 'rear_wing_lvl', 'underbody_lvl',
  'sidepods_lvl', 'radiator_lvl', 'gearbox_lvl', 'brakes_lvl', 'suspension_lvl',
  'electronics_lvl', 'chassis_wear', 'engine_wear', 'front_wing_wear', 'rear_wing_wear',
  'underbody_wear', 'sidepods_wear', 'radiator_wear', 'gearbox_wear', 'brakes_wear',
  'suspension_wear', 'electronics_wear'
] as const

const DRIVER_FIELDS = [
  'first_name', 'last_name', 'country', 'concentration', 'talent', 'aggression',
  'experience', 'technical_knowledge', 'endurance', 'charisma', 'motivation',
  'reputation', 'weight_kg', 'age', 'total'
] as const

const TD_FIELDS = [
  'first_name', 'last_name', 'country', 'overall', 'leadership', 'mechanics',
  'electronics', 'aerodynamics', 'experience', 'pit_coord', 'motivation',
  'age', 'salary', 'races_left'
] as const

const RACE_FIELDS = [
  'track_id', 'tire_id', 'air_temp', 'ct_risk', 'pit_time', 'q1_temp', 'q1_weather',
  'q2_temp', 'q2_weather', 'race_temp', 'race_weather', 'pha_p', 'pha_h', 'pha_a',
  'race_temp_00_30_min', 'race_temp_00_30_max', 'race_temp_30_60_min',
  'race_temp_30_60_max', 'race_temp_60_90_min', 'race_temp_60_90_max',
  'race_temp_90_120_min', 'race_temp_90_120_max', 'avg_temp_until_90',
  'avg_temp_until_120', 'test_temp', 'test_weather', 'practice_laps', 'q1_setup',
  'race_rain_q1_low', 'race_rain_q1_high', 'race_rain_q2_low', 'race_rain_q2_high',
  'race_rain_q3_low', 'race_rain_q3_high', 'race_rain_q4_low', 'race_rain_q4_high'
] as const

const RACE_SETUP_FIELDS = [
  'set_fw_wing', 'set_rw_wing', 'set_engine', 'set_brakes', 'set_gear', 'set_susp',
  'start_fuel', 'fuel_stop_1', 'fuel_stop_2', 'fuel_stop_3', 'fuel_stop_4', 'fuel_stop_5',
  'start_tyres', 'dry_tyres', 'dry_tyre_choice', 'wet_tyres',
  'wait_pit_start_rain', 'wait_pit_stop_rain', 'dri_energy',
  'risk_overtake', 'risk_block', 'risk_clear_dry', 'risk_clear_wet', 'risk_tech_prob', 'start_risk',
  'boost_lap_1', 'boost_lap_2', 'boost_lap_3', 'team_mate_to_let', 'pit_on_tech_prob'
] as const

function pick(source: Record<string, unknown>, fields: readonly string[]) {
  const result: Record<string, unknown> = {}
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(source, field)) {
      result[field] = source[field]
    }
  }
  return result
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

async function upsertCar(userId: string, input: Record<string, unknown>, now: string) {
  const values = pick(input, CAR_FIELDS)
  if (Object.keys(values).length === 0) return

  await db
    .insert(cars)
    .values({ id: crypto.randomUUID(), user_id: userId, updated_at: now, ...values } as typeof cars.$inferInsert)
    .onConflictDoUpdate({
      target: cars.user_id,
      set: { ...values, updated_at: now } as Partial<typeof cars.$inferInsert>
    })
}

async function upsertDriver(userId: string, input: Record<string, unknown>, now: string) {
  const values = pick(input, DRIVER_FIELDS)
  if (Object.keys(values).length === 0) return

  await db
    .insert(drivers)
    .values({
      id: crypto.randomUUID(),
      user_id: userId,
      created_at: now,
      updated_at: now,
      ...values
    } as typeof drivers.$inferInsert)
    .onConflictDoUpdate({
      target: drivers.user_id,
      set: { ...values, updated_at: now } as Partial<typeof drivers.$inferInsert>
    })
}

async function upsertTD(userId: string, input: Record<string, unknown>, now: string) {
  const values = pick(input, TD_FIELDS)
  if (Object.keys(values).length === 0) return

  await db
    .insert(technicalDirectors)
    .values({
      id: crypto.randomUUID(),
      user_id: userId,
      created_at: now,
      updated_at: now,
      ...values
    } as typeof technicalDirectors.$inferInsert)
    .onConflictDoUpdate({
      target: technicalDirectors.user_id,
      set: { ...values, updated_at: now } as Partial<typeof technicalDirectors.$inferInsert>
    })
}

/** Remove o DT do usuário (quando sai de contrato / não há DT no office). */
export async function deleteTDForUser(userId: string) {
  await db.delete(technicalDirectors).where(eq(technicalDirectors.user_id, userId))
}

async function upsertRace(userId: string, input: Record<string, unknown>, now: string) {
  const values = pick(input, RACE_FIELDS)
  if (Object.keys(values).length === 0) return

  await db
    .insert(raceData)
    .values({ id: crypto.randomUUID(), user_id: userId, updated_at: now, ...values } as typeof raceData.$inferInsert)
    .onConflictDoUpdate({
      target: raceData.user_id,
      set: { ...values, updated_at: now } as Partial<typeof raceData.$inferInsert>
    })
}

export async function saveGameData(
  userId: string,
  payload: { car?: unknown; driver?: unknown; race?: unknown }
) {
  const now = new Date().toISOString()
  await db.transaction(async tx => {
    const car = asRecord(payload.car)
    const carValues = pick(car, CAR_FIELDS)
    if (Object.keys(carValues).length > 0) {
      await tx
        .insert(cars)
        .values({ id: crypto.randomUUID(), user_id: userId, updated_at: now, ...carValues } as typeof cars.$inferInsert)
        .onConflictDoUpdate({
          target: cars.user_id,
          set: { ...carValues, updated_at: now } as Partial<typeof cars.$inferInsert>
        })
    }

    const driver = asRecord(payload.driver)
    const driverValues = pick(driver, DRIVER_FIELDS)
    if (Object.keys(driverValues).length > 0) {
      await tx
        .insert(drivers)
        .values({
          id: crypto.randomUUID(),
          user_id: userId,
          created_at: now,
          updated_at: now,
          ...driverValues
        } as typeof drivers.$inferInsert)
        .onConflictDoUpdate({
          target: drivers.user_id,
          set: { ...driverValues, updated_at: now } as Partial<typeof drivers.$inferInsert>
        })
    }

    const race = asRecord(payload.race)
    const raceValues = pick(race, RACE_FIELDS)
    if (Object.keys(raceValues).length > 0) {
      await tx
        .insert(raceData)
        .values({ id: crypto.randomUUID(), user_id: userId, updated_at: now, ...raceValues } as typeof raceData.$inferInsert)
        .onConflictDoUpdate({
          target: raceData.user_id,
          set: { ...raceValues, updated_at: now } as Partial<typeof raceData.$inferInsert>
        })
    }
  })
}

/**
 * Salva um recorte do Practice (clima + voltas de treino) no race_data.
 * Usado pela sincronização dedicada da página de Qualys.
 */
export async function savePracticeSnapshotForUser(
  userId: string,
  input: Record<string, unknown>
) {
  const now = new Date().toISOString()
  await upsertRace(userId, input, now)
}

export async function saveTestDataForUser(userId: string, testTemp: number, testWeather: string) {
  const now = new Date().toISOString()
  await db
    .insert(raceData)
    .values({
      id: crypto.randomUUID(),
      user_id: userId,
      test_temp: testTemp,
      test_weather: testWeather,
      updated_at: now
    })
    .onConflictDoUpdate({
      target: raceData.user_id,
      set: { test_temp: testTemp, test_weather: testWeather, updated_at: now }
    })
}

export async function saveSeasonPlanForUser(
  userId: string,
  seasonId: string,
  rows: { race_number: number; risk: number; test_laps: number; actions: Record<string, unknown> }[]
) {
  const season = await db.select({ id: seasons.id }).from(seasons).where(eq(seasons.id, seasonId)).limit(1)
  if (!season[0]) throw new Error('Temporada não encontrada.')

  const now = new Date().toISOString()
  await db.transaction(async tx => {
    for (const row of rows) {
      if (!Number.isInteger(row.race_number) || row.race_number < 1 || row.race_number > 17) continue
      await tx
        .insert(seasonPlanRaces)
        .values({
          id: crypto.randomUUID(),
          user_id: userId,
          season_id: seasonId,
          race_number: row.race_number,
          risk: Number(row.risk) || 0,
          test_laps: Number(row.test_laps) || 0,
          actions: asRecord(row.actions),
          updated_at: now
        })
        .onConflictDoUpdate({
          target: [seasonPlanRaces.user_id, seasonPlanRaces.season_id, seasonPlanRaces.race_number],
          set: {
            risk: Number(row.risk) || 0,
            test_laps: Number(row.test_laps) || 0,
            actions: asRecord(row.actions),
            updated_at: now
          }
        })
    }
  })
}

export async function saveCollectorData(userId: string, data: unknown) {
  const root = asRecord(data)
  const now = new Date().toISOString()
  const saved: string[] = []

  const driver = asRecord(root.driver)
  if (Object.keys(driver).length > 0) {
    await upsertDriver(userId, driver, now)
    saved.push('piloto')
  }

  const car = asRecord(root.car)
  if (Object.keys(car).length > 0) {
    await upsertCar(userId, car, now)
    saved.push('carro')
  }

  const raceInput: Record<string, unknown> = {}
  let shouldSaveRace = false

  const race = asRecord(root.race)
  if (Object.keys(race).length > 0) {
    if (race.air_temp != null) raceInput.q1_temp = race.air_temp
    if (race.q2_temp != null) raceInput.q2_temp = race.q2_temp
    if (race.race_temp != null) raceInput.race_temp = race.race_temp
    if (race.q1_weather) raceInput.q1_weather = race.q1_weather
    if (race.q2_weather) raceInput.q2_weather = race.q2_weather

    if (Array.isArray(race.race_temps) && race.race_temps.length === 4) {
      const slots = ['00_30', '30_60', '60_90', '90_120']
      race.race_temps.forEach((temp, index) => {
        const slot = asRecord(temp)
        if (slot.min != null) raceInput[`race_temp_${slots[index]}_min`] = slot.min
        if (slot.max != null) raceInput[`race_temp_${slots[index]}_max`] = slot.max
      })
    }

    if (typeof race.track_name === 'string' && race.track_name.trim()) {
      const rows = await db
        .select({ id: tracks.id })
        .from(tracks)
        .where(sql`lower(${tracks.name}) = lower(${race.track_name.trim()})`)
        .limit(1)
      if (rows[0]) raceInput.track_id = rows[0].id
    }

    shouldSaveRace = true
  }

  const pha = asRecord(root.pha)
  if (root.pha) {
    if (pha.p != null) raceInput.pha_p = pha.p
    if (pha.h != null) raceInput.pha_h = pha.h
    if (pha.a != null) raceInput.pha_a = pha.a
    shouldSaveRace = true
  }

  const test = asRecord(root.test)
  if (test.temp != null || test.weather) {
    if (test.temp != null) raceInput.test_temp = test.temp
    if (test.weather) {
      raceInput.test_weather = /chuva/i.test(String(test.weather)) ? 'chuva' : 'seco'
    }
    shouldSaveRace = true
  }

  if (shouldSaveRace) {
    await upsertRace(userId, raceInput, now)
    const parts: string[] = []
    if (Object.keys(race).length > 0) parts.push('corrida')
    if (root.pha) parts.push('PHA')
    if (test.temp != null || test.weather) parts.push('teste')
    saved.push(parts.length ? parts.join('+') : 'race_data')
  }

  return { saved }
}

export async function saveGproSnapshot(
  userId: string,
  snapshot: {
    car?: Record<string, unknown> | null
    driver?: Record<string, unknown> | null
    td?: Record<string, unknown> | null
    race?: Record<string, unknown> | null
  }
) {
  const now = new Date().toISOString()
  const saved: string[] = []

  const car = asRecord(snapshot.car)
  if (Object.keys(car).length > 0) {
    await upsertCar(userId, car, now)
    saved.push('carro')
  }

  const driver = asRecord(snapshot.driver)
  if (Object.keys(driver).length > 0) {
    await upsertDriver(userId, driver, now)
    saved.push('piloto')
  }

  const td = asRecord(snapshot.td)
  if (Object.keys(td).length > 0) {
    await upsertTD(userId, td, now)
    saved.push('diretor técnico')
  }

  const race = asRecord(snapshot.race)
  if (Object.keys(race).length > 0) {
    await upsertRace(userId, race, now)
    saved.push('corrida')
  }

  return { saved }
}

export async function saveRaceSetup(
  userId: string,
  season: number,
  raceNumber: number,
  setup: Record<string, unknown>,
  trackId: string | null,
  raw: Record<string, unknown> | null
) {
  const now = new Date().toISOString()
  const values = pick(setup, RACE_SETUP_FIELDS)

  await db
    .insert(raceSetups)
    .values({
      id: crypto.randomUUID(),
      user_id: userId,
      season,
      race_number: raceNumber,
      track_id: trackId,
      raw: raw ?? undefined,
      synced_at: now,
      updated_at: now,
      ...values
    } as typeof raceSetups.$inferInsert)
    .onConflictDoUpdate({
      target: [raceSetups.user_id, raceSetups.season, raceSetups.race_number],
      set: {
        track_id: trackId,
        raw: raw ?? undefined,
        synced_at: now,
        updated_at: now,
        ...values
      } as Partial<typeof raceSetups.$inferInsert>
    })
}

export async function saveRaceReplay(
  userId: string,
  season: number,
  raceNumber: number,
  replay: {
    laps: unknown[]
    weather?: unknown
    blocking?: unknown
    isLive?: boolean
    groupName?: string | null
    trackId?: string | null
  }
) {
  const now = new Date().toISOString()

  const row = {
    user_id: userId,
    season,
    race_number: raceNumber,
    track_id: replay.trackId ?? null,
    group_name: replay.groupName ?? null,
    is_live: replay.isLive ?? false,
    laps: replay.laps as RaceReplayLap[],
    weather: (replay.weather as Record<string, unknown>[] | undefined) ?? null,
    blocking: (replay.blocking as unknown[] | undefined) ?? null,
    collected_at: now
  }

  await db
    .insert(raceReplays)
    .values(row as typeof raceReplays.$inferInsert)
    .onConflictDoUpdate({
      target: [raceReplays.user_id, raceReplays.season, raceReplays.race_number],
      set: row as Partial<typeof raceReplays.$inferInsert>
    })
}

/**
 * Grava a telemetria de uma corrida (objeto `race_analysis` mapeado do endpoint
 * RaceAnalysis) em race_telemetry. A tabela não tem índice único
 * (user_id, season, race_number), então o upsert é manual: select → update/insert.
 * `track_id` aponta pro tracks.id do app (resolvido via gpro_track_id →
 * tracks.gpro_id, com fallback pelo nome); fica nulo só se a pista não existir.
 */
export async function saveRaceTelemetry(
  userId: string,
  telemetry: RaceAnalysisTelemetry
) {
  const { season, race_number, track_name, gpro_track_id, group_name } = telemetry.meta
  if (season == null || race_number == null) return

  // Resolve o tracks.id do app: gpro_track_id → tracks.gpro_id, fallback nome.
  let resolvedTrackId: string | null = null
  if (gpro_track_id != null) {
    const byGpro = await db
      .select({ id: tracks.id })
      .from(tracks)
      .where(eq(tracks.gpro_id, gpro_track_id))
      .limit(1)
    if (byGpro[0]) resolvedTrackId = byGpro[0].id
  }
  if (!resolvedTrackId && track_name) {
    const byName = await db
      .select({ id: tracks.id })
      .from(tracks)
      .where(sql`lower(${tracks.name}) = lower(${track_name})`)
      .limit(1)
    if (byName[0]) resolvedTrackId = byName[0].id
  }

  const now = new Date().toISOString()
  const row = {
    user_id: userId,
    season,
    race_number,
    track_id: resolvedTrackId,
    gpro_track_id: gpro_track_id ?? null,
    track_name: track_name ?? null,
    group_name: group_name ?? null,
    data: telemetry as unknown as Record<string, unknown>,
    collected_at: now
  }

  const existing = await db
    .select({ id: raceTelemetry.id })
    .from(raceTelemetry)
    .where(
      and(
        eq(raceTelemetry.user_id, userId),
        eq(raceTelemetry.season, season),
        eq(raceTelemetry.race_number, race_number)
      )
    )
    .limit(1)

  if (existing[0]) {
    await db.update(raceTelemetry).set(row).where(eq(raceTelemetry.id, existing[0].id))
  } else {
    await db.insert(raceTelemetry).values(row)
  }
}

export async function saveStandingsSnapshot(
  userId: string,
  season: number,
  groupName: string,
  entries: unknown[]
) {
  const now = new Date().toISOString()

  const row = {
    user_id: userId,
    season,
    group_name: groupName,
    entries: entries as StandingRow[],
    collected_at: now
  }

  await db
    .insert(standingsSnapshots)
    .values(row as typeof standingsSnapshots.$inferInsert)
    .onConflictDoUpdate({
      target: [
        standingsSnapshots.user_id,
        standingsSnapshots.season,
        standingsSnapshots.group_name
      ],
      set: row as Partial<typeof standingsSnapshots.$inferInsert>
    })
}

export async function saveQualyResults(
  userId: string,
  season: number,
  raceNumber: number,
  groupName: string | null,
  trackId: string | null,
  data: { q1?: unknown[]; q2?: unknown[]; sg?: unknown[] }
) {
  const now = new Date().toISOString()

  const row = {
    user_id: userId,
    season,
    race_number: raceNumber,
    group_name: groupName,
    track_id: trackId,
    q1: data.q1 as QualyResultRow[] | undefined,
    q2: data.q2 as QualyResultRow[] | undefined,
    sg: data.sg as QualyResultRow[] | undefined,
    collected_at: now
  }

  await db
    .insert(qualyResults)
    .values(row as typeof qualyResults.$inferInsert)
    .onConflictDoUpdate({
      target: [qualyResults.user_id, qualyResults.season, qualyResults.race_number],
      set: row as Partial<typeof qualyResults.$inferInsert>
    })
}

export async function trackExists(id: string) {
  const rows = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.id, id)).limit(1)
  return Boolean(rows[0])
}

export async function userOwnsSeason(userId: string, seasonId: string, raceNumber: number) {
  const rows = await db
    .select({ id: seasonPlanRaces.id })
    .from(seasonPlanRaces)
    .where(
      and(
        eq(seasonPlanRaces.user_id, userId),
        eq(seasonPlanRaces.season_id, seasonId),
        eq(seasonPlanRaces.race_number, raceNumber)
      )
    )
    .limit(1)
  return Boolean(rows[0])
}


/** Salva recordes de pista (quali/corrida) gravados a partir de TrackProfile. */
export async function saveTrackRecords(
  trackId: string,
  records: Array<{
    kind: 'qualy' | 'race'
    division: string
    lapTime: string | null
    recordHolder: string | null
    country: string | null
    seasonRace: string | null
    date: string | null
  }>
) {
  if (records.length === 0) return
  const now = new Date().toISOString()
  // Remove recordes antigos da pista (kinds/divisões) e regrava.
  await db.delete(trackRecords).where(eq(trackRecords.track_id, trackId))
  for (const r of records) {
    await db
      .insert(trackRecords)
      .values({
        track_id: trackId,
        kind: r.kind,
        division: r.division as 'allGroups' | 'mas' | 'pro' | 'ama' | 'roo',
        lap_time: r.lapTime,
        record_holder: r.recordHolder,
        country: r.country,
        season_race: r.seasonRace,
        date: r.date,
        fetched_at: now
      })
      .onConflictDoUpdate({
        target: [trackRecords.track_id, trackRecords.kind, trackRecords.division],
        set: {
          lap_time: r.lapTime,
          record_holder: r.recordHolder,
          country: r.country,
          season_race: r.seasonRace,
          date: r.date,
          fetched_at: now
        }
      })
  }
}
