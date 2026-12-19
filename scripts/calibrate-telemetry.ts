// Calibração dos cálculos de telemetria: compara as ESTIMATIVAS do
// computeTelemetry (tanque 180 L, noBad = 82%, desgaste linear, interpolação
// volta a volta) com os valores OBSERVADOS nos posts do fórum
// (forum_telemetry_extras, importados pela extensão coletora).
//
// Uso:
//   tsx scripts/calibrate-telemetry.ts [--out data/calibration-report.json]
//
// Métricas:
// - eficiência km/l por stint (estimada × observada)
// - km de pneu total/noBad/usado por stint
// - razão noBad = noBad/total observada (vs. constante 0.82 do código)
// - combustível usado por stint sob as DUAS interpretações da coluna "Reab"
//   (litros repostos × nível do tanque após reabastecer) — a interpretação
//   com menor erro indica o significado real da coluna no fórum
// - Comb%/Pneu% por volta (interpolação × observado)

import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import { computeTelemetry, type TelemetryInput } from '../src/lib/gpro/telemetry'

dotenv.config({ path: '.env.local', quiet: true })

const url = process.env.TURSO_DATABASE_URL
const authToken = process.env.TURSO_AUTH_TOKEN
if (!url) throw new Error('TURSO_DATABASE_URL não configurada no .env.local')

const client = createClient({ url, authToken })
const db = drizzle(client, { schema })

// ===== Estatística =====

type Pair = { estimated: number; observed: number }

type MetricStats = {
  n: number
  mae: number
  mean_signed: number
  estimated_avg: number
  observed_avg: number
}

function stats(pairs: Pair[]): MetricStats | null {
  if (!pairs.length) return null
  const n = pairs.length
  const abs = pairs.map(p => Math.abs(p.estimated - p.observed))
  const signed = pairs.map(p => p.estimated - p.observed)
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  return {
    n,
    mae: round(sum(abs) / n),
    mean_signed: round(sum(signed) / n),
    estimated_avg: round(sum(pairs.map(p => p.estimated)) / n),
    observed_avg: round(sum(pairs.map(p => p.observed)) / n)
  }
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000
}

function median(xs: number[]): number | null {
  if (!xs.length) return null
  const sorted = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : round(((sorted[mid - 1]! + sorted[mid]!) / 2))
}

// ===== Coleta =====

async function main() {
  const outIndex = process.argv.indexOf('--out')
  const outPath = outIndex >= 0 ? process.argv[outIndex + 1] : null

  const joined = await db
    .select({
      telemetry: schema.raceTelemetry,
      extras: schema.forumTelemetryExtras
    })
    .from(schema.raceTelemetry)
    .innerJoin(
      schema.forumTelemetryExtras,
      eq(schema.raceTelemetry.id, schema.forumTelemetryExtras.telemetry_id)
    )

  if (!joined.length) {
    console.log('Nenhuma telemetria com extras do fórum. Importe primeiro:')
    console.log('  tsx scripts/import-forum-telemetry.ts <export.json> --user <userId>')
    return
  }

  const trackRows = await db
    .select({ id: schema.tracks.id, name: schema.tracks.name, lap_length_km: schema.tracks.lap_length_km })
    .from(schema.tracks)
  const trackById = new Map(trackRows.map(t => [t.id, t]))
  const trackByName = new Map(trackRows.map(t => [t.name.toLowerCase(), t]))

  // Métricas acumuladas
  const effPairs: Pair[] = []
  const tyreTotalPairs: Pair[] = []
  const tyreNoBadPairs: Pair[] = []
  const tyreUsedPairs: Pair[] = []
  const fuelUsedAsAmountPairs: Pair[] = []
  const fuelUsedAsLevelPairs: Pair[] = []
  const lapFuelPairs: Pair[] = []
  const lapTyrePairs: Pair[] = []
  const noBadRatios: number[] = []

  let racesCompared = 0
  let racesSemVolta = 0

  const perRace: Array<Record<string, unknown>> = []

  for (const { telemetry, extras } of joined) {
    const data = telemetry.data as TelemetryInput | null
    if (!data?.race) continue

    const track =
      (telemetry.track_id ? trackById.get(telemetry.track_id) : undefined) ??
      (telemetry.track_name ? trackByName.get(telemetry.track_name.toLowerCase()) : undefined)
    const lapLength = Number(track?.lap_length_km ?? 0)
    if (!lapLength) {
      racesSemVolta++
      continue
    }

    // Estimativas SEM observado (é o modelo atual que queremos calibrar).
    const est = computeTelemetry(data, lapLength)

    const obsStints = extras.stints_observations ?? []
    const obsLaps = new Map((extras.observed_laps ?? []).map(o => [o.lap, o]))

    // ----- stints -----
    let fuelAsAmount = Number(data.race.fuel?.initial_fuel_liters ?? 0)
    let fuelAsLevel = fuelAsAmount

    obsStints.forEach((obs, i) => {
      const st = est.stints[i]
      if (!st) return

      if (obs.fuel_efficiency_km_per_liter != null && st.fuel_efficiency_km_per_liter > 0) {
        effPairs.push({
          estimated: st.fuel_efficiency_km_per_liter,
          observed: Number(obs.fuel_efficiency_km_per_liter)
        })
      }
      if (obs.tyre_total_km != null && st.tyre_total_km > 0) {
        tyreTotalPairs.push({ estimated: st.tyre_total_km, observed: Number(obs.tyre_total_km) })
        if (obs.tyre_no_bad_km != null && Number(obs.tyre_total_km) > 0) {
          noBadRatios.push(Number(obs.tyre_no_bad_km) / Number(obs.tyre_total_km))
        }
      }
      if (obs.tyre_no_bad_km != null && st.tyre_no_bad_km > 0) {
        tyreNoBadPairs.push({ estimated: st.tyre_no_bad_km, observed: Number(obs.tyre_no_bad_km) })
      }
      if (obs.tyre_used_km != null && st.tyre_used_km > 0) {
        tyreUsedPairs.push({ estimated: st.tyre_used_km, observed: Number(obs.tyre_used_km) })
      }

      // Combustível usado: estimado × observado sob as duas interpretações de "Reab".
      if (obs.fuel_remaining_liters != null) {
        const observedUsed = fuelAsAmount - Number(obs.fuel_remaining_liters)
        const observedUsedLevel = fuelAsLevel - Number(obs.fuel_remaining_liters)
        if (Number.isFinite(observedUsed) && observedUsed > 0) {
          fuelUsedAsAmountPairs.push({ estimated: st.fuel_used_liters, observed: round(observedUsed) })
        }
        if (Number.isFinite(observedUsedLevel) && observedUsedLevel > 0) {
          fuelUsedAsLevelPairs.push({ estimated: st.fuel_used_liters, observed: round(observedUsedLevel) })
        }
        const refuel = obs.refuel_liters != null ? Number(obs.refuel_liters) : null
        fuelAsAmount = Number(obs.fuel_remaining_liters) + (refuel ?? 0)
        fuelAsLevel = refuel ?? Number(obs.fuel_remaining_liters)
      }
    })

    // ----- voltas -----
    for (const lap of est.laps) {
      const obs = obsLaps.get(lap.lap)
      if (!obs) continue
      if (obs.fuel_percent != null && lap.fuel_percent != null) {
        lapFuelPairs.push({ estimated: Number(lap.fuel_percent), observed: Number(obs.fuel_percent) })
      }
      if (obs.tyre_percent != null && lap.tyre_percent != null) {
        lapTyrePairs.push({ estimated: Number(lap.tyre_percent), observed: Number(obs.tyre_percent) })
      }
    }

    racesCompared++
    perRace.push({
      telemetry_id: telemetry.id,
      season: telemetry.season,
      race_number: telemetry.race_number,
      track_name: telemetry.track_name,
      source_post_id: telemetry.source_post_id,
      stints_comparados: obsStints.length,
      voltas_observadas: (extras.observed_laps ?? []).length
    })
  }

  // ===== Relatório =====

  const report = {
    generated_at: new Date().toISOString(),
    telemetrias_com_extras: joined.length,
    corridas_comparadas: racesCompared,
    corridas_sem_comprimento_de_volta: racesSemVolta,
    metricas: {
      fuel_efficiency_km_per_liter: stats(effPairs),
      tyre_total_km: stats(tyreTotalPairs),
      tyre_no_bad_km: stats(tyreNoBadPairs),
      tyre_used_km: stats(tyreUsedPairs),
      fuel_used_liters_refuel_como_quantidade: stats(fuelUsedAsAmountPairs),
      fuel_used_liters_refuel_como_nivel: stats(fuelUsedAsLevelPairs),
      lap_fuel_percent: stats(lapFuelPairs),
      lap_tyre_percent: stats(lapTyrePairs)
    },
    no_bad_ratio: {
      n: noBadRatios.length,
      median: median(noBadRatios),
      mean: noBadRatios.length ? round(noBadRatios.reduce((a, b) => a + b, 0) / noBadRatios.length) : null,
      constante_atual_no_codigo: 0.82
    },
    interpretacao_reab:
      fuelUsedAsAmountPairs.length && fuelUsedAsLevelPairs.length
        ? (stats(fuelUsedAsAmountPairs)!.mae <= stats(fuelUsedAsLevelPairs)!.mae
            ? 'refuel_liters = QUANTIDADE reposta (tanque = restante + repostos)'
            : 'refuel_liters = NÍVEL após reabastecer (tanque = refuel)')
        : 'sem dados suficientes',
    por_corrida: perRace
  }

  console.log('=== Calibração de telemetria (estimado × observado do fórum) ===')
  console.log(`Telemetrias com extras: ${joined.length}`)
  console.log(`Corridas comparadas:    ${racesCompared}`)
  if (racesSemVolta) console.log(`Sem comprimento de volta (puladas): ${racesSemVolta}`)
  console.log('')

  const line = (name: string, s: MetricStats | null) => {
    if (!s) {
      console.log(`${name.padEnd(38)} — sem dados`)
      return
    }
    console.log(
      `${name.padEnd(38)} n=${String(s.n).padEnd(5)} MAE=${String(s.mae).padEnd(8)} ` +
        `viés=${String(s.mean_signed).padEnd(8)} est.média=${String(s.estimated_avg).padEnd(9)} obs.média=${s.observed_avg}`
    )
  }

  line('Eficiência km/l por stint', report.metricas.fuel_efficiency_km_per_liter)
  line('Pneu total km por stint', report.metricas.tyre_total_km)
  line('Pneu noBad km por stint', report.metricas.tyre_no_bad_km)
  line('Pneu usado km por stint', report.metricas.tyre_used_km)
  line('Comb. usado (Reab = quantidade)', report.metricas.fuel_used_liters_refuel_como_quantidade)
  line('Comb. usado (Reab = nível)', report.metricas.fuel_used_liters_refuel_como_nivel)
  line('Comb% por volta (interpolação)', report.metricas.lap_fuel_percent)
  line('Pneu% por volta (interpolação)', report.metricas.lap_tyre_percent)
  console.log('')
  console.log(
    `Razão noBad/total observada: mediana ${report.no_bad_ratio.median} (n=${report.no_bad_ratio.n}) ` +
      `— constante atual no código: ${report.no_bad_ratio.constante_atual_no_codigo}`
  )
  console.log(`Interpretação da coluna "Reab": ${report.interpretacao_reab}`)

  if (outPath) {
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true })
    fs.writeFileSync(path.resolve(outPath), JSON.stringify(report, null, 2))
    console.log(`\nRelatório escrito em ${path.resolve(outPath)}`)
  }
}

main()
  .catch(error => {
    console.error('Falha na calibração:', error)
    process.exitCode = 1
  })
  .finally(() => client.close())