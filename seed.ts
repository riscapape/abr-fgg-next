import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { eq, ne } from 'drizzle-orm'
import { seasonRaces, seasons, tires, tracks } from './src/db/schema'
import { computeRaceDates, toISODate } from './src/lib/gpro/season'

dotenv.config({ path: '.env.local', quiet: true })

type Db = (typeof import('./src/db/client'))['db']

function cleanObject(obj: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    const cleanKey = key.trim()
    cleaned[cleanKey] = typeof value === 'string' ? value.trim() : value
  }
  return cleaned
}

const toNumber = (val: unknown) => {
  if (val === null || val === undefined) return null
  if (typeof val === 'number') return val
  const n = parseFloat(String(val).trim())
  return Number.isNaN(n) ? null : n
}

const asStr = (v: unknown): string => (v == null ? '' : String(v))

function nameToId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

async function seedTires(db: Db) {
  console.log('\nInserindo pneus...')
  const pneus = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'pneus.json'), 'utf-8'))
  const rows = pneus.map(cleanObject).map((p: Record<string, unknown>) => ({
    id: nameToId(asStr(p.nome)),
    name: asStr(p.nome),
    dry_grip: Number(p.seco),
    wet_grip: Number(p.molhado),
    ideal_temp: Number(p.temperatura),
    durability: Number(p.durabilidade),
    warmup: Number(p.aquecimento),
    price: Number(p.preco),
    durability_coef: Number(toNumber(p.coefDurab)),
    temp_coef: Number(toNumber(p.coefTemp))
  }))

  for (const row of rows) {
    const values = { ...row }
    delete (values as Partial<typeof row>).id
    await db
      .insert(tires)
      .values(row)
      .onConflictDoUpdate({ target: tires.id, set: values })
  }
  console.log(`${rows.length} pneus inseridos`)
}

async function seedTracks(db: Db) {
  console.log('\nInserindo pistas...')
  const pistas = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'pistas.json'), 'utf-8'))
  const rows = pistas.map(cleanObject).map((p: Record<string, unknown>) => ({
    id: nameToId(asStr(p.nome)),
    name: asStr(p.nome),
    country: asStr(p.pais),
    distance_km: toNumber(p.km),
    laps: Number(p.numVoltas),
    lap_length_km: toNumber(p.volta),
    power_req: Number(p.potencia),
    handling_req: Number(p.dirigibilidade),
    acceleration_req: Number(p.aceleracao),
    downforce: asStr(p.downforce),
    overtaking: asStr(p.ultrapassagem),
    suspension_req: asStr(p.suspensao),
    grip: asStr(p.aderencia),
    fuel_consumption: asStr(p.consumo),
    tire_wear: asStr(p.desgaste),
    pit_lane_time: toNumber(p.pits),
    corners: Number(p.curvas),
    rain_coef: toNumber(p.coefChuva),
    durability_coef: toNumber(p.coefDurab),
    tire_coef: toNumber(p.coefPneu),
    setup_wing: Number(p.setupAsa),
    setup_engine: Number(p.setupMot),
    setup_brakes: Number(p.setupFre),
    setup_gear: Number(p.setupCam),
    setup_suspension: Number(p.setupSus),
    setup_split: Number(p.setupSplit),
    base_wing: toNumber(p.wingBase),
    total_wear: toNumber(p.desgasteSoma),
    wear_chassis: toNumber(p.desgasteCha),
    wear_engine: toNumber(p.desgasteMot),
    wear_front_wing: toNumber(p.desgasteAsd),
    wear_rear_wing: toNumber(p.desgasteAst),
    wear_underbody: toNumber(p.desgasteAss),
    wear_sidepods: toNumber(p.desgasteLat),
    wear_radiator: toNumber(p.desgasteRad),
    wear_gearbox: toNumber(p.desgasteCam),
    wear_brakes: toNumber(p.desgasteFre),
    wear_suspension: toNumber(p.desgasteSus),
    wear_electronics: toNumber(p.desgasteEle)
  }))

  for (const row of rows) {
    const values = { ...row }
    delete (values as Partial<typeof row>).id
    await db
      .insert(tracks)
      .values(row)
      .onConflictDoUpdate({ target: tracks.id, set: values })
  }
  console.log(`${rows.length} pistas inseridas`)
}

async function seedSeason112(db: Db) {
  console.log('\nInserindo Temporada 112...')
  const temporadaNomes = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'temporada.json'), 'utf-8')
  ).map((n: string) => n.trim())
  const pistaTesteNome = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'pistaTestes.json'), 'utf-8')
  ).trim()

  const testTrackId = nameToId(pistaTesteNome)
  const dates = computeRaceDates('2026-08-14', temporadaNomes.length)
  const now = new Date().toISOString()

  const existing = await db.select().from(seasons).where(eq(seasons.number, 112)).limit(1)
  let seasonId: string

  await db.transaction(async tx => {
    await tx.update(seasons).set({ is_active: false }).where(ne(seasons.number, 112))

    if (existing[0]) {
      seasonId = existing[0].id
      await tx
        .update(seasons)
        .set({
          name: 'Temporada 112',
          test_track_id: testTrackId,
          is_active: true,
          start_date: toISODate(dates[0]),
          end_date: toISODate(dates[dates.length - 1])
        })
        .where(eq(seasons.id, seasonId))
    } else {
      seasonId = crypto.randomUUID()
      await tx.insert(seasons).values({
        id: seasonId,
        name: 'Temporada 112',
        test_track_id: testTrackId,
        is_active: true,
        created_at: now,
        start_date: toISODate(dates[0]),
        end_date: toISODate(dates[dates.length - 1]),
        number: 112
      })
    }

    await tx.delete(seasonRaces).where(eq(seasonRaces.season_id, seasonId))
    await tx.insert(seasonRaces).values(
      temporadaNomes.map((trackName: string, index: number) => ({
        id: crypto.randomUUID(),
        season_id: seasonId,
        track_id: nameToId(trackName),
        race_number: index + 1,
        race_date: toISODate(dates[index])
      }))
    )
  })

  console.log(`Temporada 112 e ${temporadaNomes.length} corridas inseridas`)
}

async function main() {
  const { client, db } = await import('./src/db/client')
  try {
    await seedTires(db)
    await seedTracks(db)
    await seedSeason112(db)
    console.log('\nSeed concluído com sucesso.')
  } finally {
    client.close()
  }
}

main().catch(error => {
  console.error('\nSeed concluído com erros:', error)
  process.exitCode = 1
})
