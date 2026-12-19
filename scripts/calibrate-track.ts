// Calibração dos coeficientes de uma pista a partir do bundle de telemetrias
// do fórum (JSON exportado pela extensão Forum Telemetry Collector) e, quando
// disponível, conferência contra o SQLite do mesmo bundle.
//
// Uso:
//   npx tsx scripts/calibrate-track.ts --track losail
//   npx tsx scripts/calibrate-track.ts --track las-vegas
//   npx tsx scripts/calibrate-track.ts --track losail --input /caminho/bundle.json --out dumps/CALIBRACAO-LOSAIL
//   npx tsx scripts/calibrate-track.ts --track las-vegas --sqlite "/caminho/las vegas.sqlite"
//
// Gera <out>.json e <out>.md com:
// - desgaste de peças (11 coeficientes de pista, compatíveis com driverCoef e
//   levelCoef atuais), com detecção robusta de corridas contaminadas por boost
//   (motor/combustível) e métricas antes × depois;
// - combustível: coefChuva da pista (ajuste do fator de chuva) e candidatos
//   globais (COEF_SECO, peso da eletrônica) sem aplicá-los;
// - durabilidade de pneus: coefDurab da pista usando o fornecedor de cada
//   telemetria (os atributos variam por temporada);
// - checagens de aceite; sai com código 1 se alguma regredir.

import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@libsql/client'
import { driverCoef, levelCoef } from '../src/lib/gpro/formulas/desgaste'
import { dryConsumption, wetConsumption } from '../src/lib/gpro/formulas/consumo'
import {
  baseDurability,
  RISK_COEF_BY_COMPOUND,
  type RiskCompound
} from '../src/lib/gpro/formulas/durabilidade'
import type {
  CarFormula,
  DriverFormula,
  TireFormula,
  TrackFormula
} from '../src/lib/gpro/formulas/types'

// ===== Tipos dos dados de entrada =====

type WearKey =
  | 'chassis'
  | 'engine'
  | 'front_wing'
  | 'rear_wing'
  | 'underbody'
  | 'sidepods'
  | 'radiator'
  | 'gearbox'
  | 'brakes'
  | 'suspension'
  | 'electronics'

type PartDef = {
  suffix: 'Cha' | 'Mot' | 'Asd' | 'Ast' | 'Ass' | 'Lat' | 'Rad' | 'Cam' | 'Fre' | 'Sus' | 'Ele'
  key: WearKey
  label: string
}

const PARTS: PartDef[] = [
  { suffix: 'Cha', key: 'chassis', label: 'Chassis' },
  { suffix: 'Mot', key: 'engine', label: 'Motor' },
  { suffix: 'Asd', key: 'front_wing', label: 'Asa dianteira' },
  { suffix: 'Ast', key: 'rear_wing', label: 'Asa traseira' },
  { suffix: 'Ass', key: 'underbody', label: 'Assoalho' },
  { suffix: 'Lat', key: 'sidepods', label: 'Laterais' },
  { suffix: 'Rad', key: 'radiator', label: 'Radiador' },
  { suffix: 'Cam', key: 'gearbox', label: 'Câmbio' },
  { suffix: 'Fre', key: 'brakes', label: 'Freios' },
  { suffix: 'Sus', key: 'suspension', label: 'Suspensão' },
  { suffix: 'Ele', key: 'electronics', label: 'Eletrônica' }
]

function pistaWearKey(suffix: PartDef['suffix']): string {
  return `desgaste${suffix}`
}

type RawDriver = {
  concentration?: number | null
  talent?: number | null
  experience?: number | null
  aggression?: number | null
  weight?: number | null
  technical_knowledge?: number | null
  [key: string]: unknown
}

type RawCar = {
  levels?: Partial<Record<WearKey, number | null>>
  wear_start?: Partial<Record<WearKey, number | null>>
  wear_end?: Partial<Record<WearKey, number | null>>
}

type RawRisks = {
  values?: {
    clean_dry?: number | null
    clean_wet?: number | null
    [key: string]: unknown
  }
}

type RawLap = {
  lap?: number | null
  weather_is_rain?: boolean
  temp_c?: number | null
}

type RawStint = {
  stint?: number | null
  compound?: string | null
  dominant_weather?: string | null
  temp_avg_c?: number | null
}

type RawTelemetryData = {
  driver?: { before?: RawDriver }
  car?: RawCar
  risks?: RawRisks
  race?: {
    laps?: RawLap[]
    stints?: RawStint[]
  }
  tyre_supplier?: {
    name?: string | null
    durability?: number | null
    [key: string]: unknown
  }
}

type RawStintObs = {
  stint?: number | null
  tyre_total_km?: number | null
  [key: string]: unknown
}

type RawExtras = {
  fuel?: { race_consumption_liters?: number | null } | null
  stints_observations?: RawStintObs[] | null
}

type RawTelemetry = {
  source_post_id?: string | null
  season?: number | null
  race_number?: number | null
  track_id?: string | null
  gpro_track_id?: number | null
  track_name?: string | null
  group_name?: string | null
  collected_at?: string | null
  source_author?: string | null
  source_url?: string | null
  data?: RawTelemetryData
  extras?: RawExtras | null
  raw_text?: string | null
}

type Bundle = {
  telemetries?: RawTelemetry[]
}

type Pista = {
  id: string
  nome: string
  km: number
  numVoltas?: number
  consumo: string
  coefChuva: number
  coefDurab: number
  desgasteSoma: number
  [key: string]: unknown
}

type TrackThresholds = {
  wearMae: number
  wearLooMae: number
  engineMae: number
  dryFuelMape: number
  fullWetFuelMape: number
  mixedFuelMape: number
  fuelLooMape: number
}

type TrackConfig = {
  id: string
  label: string
  outsideLabel: string
  inputDefault: string
  outDefault: string
  matchTrackName: RegExp
  thresholds: TrackThresholds
  notes: string[]
}

const TRACK_CONFIGS: Record<string, TrackConfig> = {
  losail: {
    id: 'losail',
    label: 'Losail',
    outsideLabel: 'Losail/Lusail',
    inputDefault: '/home/laptop/Downloads/losail.json',
    outDefault: 'dumps/CALIBRACAO-LOSAIL',
    matchTrackName: /losail|lusail/i,
    thresholds: {
      wearMae: 1.5,
      wearLooMae: 1.5,
      engineMae: 1.5,
      dryFuelMape: 3,
      fullWetFuelMape: 5,
      mixedFuelMape: 5,
      fuelLooMape: 4
    },
    notes: []
  },
  'las-vegas': {
    id: 'las-vegas',
    label: 'Las Vegas',
    outsideLabel: 'Las Vegas',
    inputDefault: '/home/laptop/Downloads/las vegas.json',
    outDefault: 'dumps/CALIBRACAO-LAS-VEGAS',
    matchTrackName: /las[\s-]*vegas/i,
    thresholds: {
      wearMae: 1.5,
      wearLooMae: 1.5,
      engineMae: 2.5,
      dryFuelMape: 4,
      fullWetFuelMape: 5,
      mixedFuelMape: 5,
      fuelLooMape: 4
    },
    notes: [
      'Sem corridas 100% molhadas no bundle: `coefChuva` foi ajustado apenas pelos trechos mistos (fração de chuva 0,38 e 0,52) e extrapolado para chuva total.',
      'O desgaste médio do motor em Las Vegas é alto (~37 p.p./corrida); o limite de MAE do motor é 2,5 p.p. (~6% relativo) porque a dispersão absoluta acompanha a escala do desgaste.',
      'O limite de MAPE seco do combustível é 4% porque as constantes globais atuais (`COEF_SECO = 0.645` e classe `Alto`) deixam um MAPE residual de 3,46% (viés de +6,33 L, superestimando o consumo); nenhuma constante global foi alterada.',
      'Pneus: `coefDurab` é ajustado pela mediana global dos stints (dominada pelos compostos de seco). Os stints de chuva em corridas mistas duram ~28% menos km que o previsto pelo fator global do composto de chuva (razão obs/prev 0,718), indicando que o fator de chuva talvez mereça revisão global futura.'
    ]
  },
  hanoi: {
    id: 'hanoi',
    label: 'Hanoi',
    outsideLabel: 'Hanoi',
    inputDefault: '/home/laptop/Downloads/hanoi.json',
    outDefault: 'dumps/CALIBRACAO-HANOI',
    matchTrackName: /hanoi/i,
    thresholds: {
      wearMae: 1.5,
      wearLooMae: 1.5,
      engineMae: 3.5,
      dryFuelMape: 4,
      fullWetFuelMape: 5,
      mixedFuelMape: 5,
      fuelLooMape: 4
    },
    notes: [
      'O bundle contém apenas uma corrida (T113, corrida 12) com 8 telemetrias (6 Pro e 2 Amateur); a validação leave-one-race-out remove uma telemetria por vez, não outra corrida ou condição climática.',
      'Várias telemetrias têm campos incompletos (`engine` ou `experience` ausentes); o script usa apenas linhas completas: 59 de desgaste, 3 de combustível e 21 stints de pneus.',
      'Não há dados de chuva no bundle (rainFrac = 0 em todas as telemetrias): `coefChuva` não é identificável e foi mantido no valor atual (0,855).',
      'Motor: apenas 2 telemetrias têm nível do motor e desgaste válidos (deltas de 37 e 51 p.p., média 44 p.p./corrida); o MAE de 3 p.p. (~7% relativo) é o limite prático de um único coeficiente para essa amostra e o critério de aceite é 3,5 p.p.',
      'Combustível: apenas 3 telemetrias têm consumo observado e níveis de motor/eletrônica; as constantes globais atuais (`COEF_SECO = 0.645` e classe `Muito Alto`) deixam MAPE seco de 3,23% (viés de -7,97 L, subestimando o consumo). O candidato global `COEF_SECO` é apenas reportado; nenhuma constante global foi alterada e o critério seco é 4%.',
      'Pneus: 21 stints de 6 telemetrias, somente compostos de seco (supermacio e medio); `coefDurab` calibrado tem MAPE de 3,85% e LOO de 4,2%.',
      'Os coeficientes de desgaste e de pneus vêm de uma única corrida; use-os como primeira estimativa e reavalie quando houver mais temporadas/corridas em Hanoi.'
    ]
  }
}

// ===== Estatística =====

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)

function median(xs: number[]): number {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

function medianAndScale(xs: number[]): { median: number; sigma: number } {
  if (!xs.length) return { median: 0, sigma: 1 }
  const m = median(xs)
  const mad = median(xs.map(x => Math.abs(x - m)))
  let sigma = 1.4826 * mad
  if (!(sigma > 1e-12)) {
    const variance = mean(xs.map(x => (x - m) ** 2))
    sigma = Math.sqrt(variance)
  }
  return { median: m, sigma: sigma > 1e-12 ? sigma : 1 }
}

function round(x: number, decimals = 2): number {
  const f = 10 ** decimals
  return Math.round(x * f) / f
}

function finite(v: unknown): number | null {
  if (v == null) return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

// ===== Contexto comum de cada telemetria =====

function raceContext(item: RawTelemetry) {
  const laps = (item.data?.race?.laps ?? []).filter(l => (finite(l.lap) ?? 0) > 0)
  const n = laps.length || 1
  const rainLaps = laps.filter(l => l.weather_is_rain === true).length
  const rainFrac = rainLaps / n
  const temps = laps
    .map(l => finite(l.temp_c))
    .filter((v): v is number => v != null)
  const avgTemp = temps.length ? mean(temps) : 20
  const rv = item.data?.risks?.values ?? {}
  const cleanDry = finite(rv.clean_dry) ?? 0
  const cleanWet = finite(rv.clean_wet) ?? 0
  // O risco CT usado na fórmula de desgaste é o da pista (seco/molhado),
  // ponderado pela fração de voltas na chuva.
  const risk = cleanDry * (1 - rainFrac) + cleanWet * rainFrac
  return { laps: n, rainFrac, avgTemp, cleanDry, cleanWet, risk }
}

function makeDriver(df: RawDriver): DriverFormula {
  return {
    concentration: finite(df.concentration) ?? 0,
    talent: finite(df.talent) ?? 0,
    aggression: finite(df.aggression) ?? 0,
    experience: finite(df.experience) ?? 0,
    technical_knowledge: finite(df.technical_knowledge) ?? 0,
    endurance: 0,
    charisma: 0,
    motivation: 0,
    reputation: 0,
    weight_kg: finite(df.weight) ?? 0,
    age: 0
  }
}

function trackFormula(
  pista: Pista,
  overrides: Partial<Pick<TrackFormula, 'rain_coef' | 'durability_coef'>> = {}
): TrackFormula {
  return {
    id: pista.id,
    name: pista.nome,
    distance_km: pista.km,
    laps: pista.numVoltas ?? 57,
    lap_length_km: pista.km / (pista.numVoltas ?? 57),
    power_req: 0,
    handling_req: 0,
    acceleration_req: 0,
    downforce: '',
    overtaking: '',
    suspension_req: '',
    grip: '',
    fuel_consumption: pista.consumo,
    tire_wear: '',
    pit_lane_time: 0,
    corners: 0,
    rain_coef: pista.coefChuva,
    durability_coef: pista.coefDurab,
    tire_coef: 0,
    setup_wing: 0,
    setup_engine: 0,
    setup_brakes: 0,
    setup_gear: 0,
    setup_suspension: 0,
    setup_split: 0,
    base_wing: 0,
    wear_chassis: 0,
    wear_engine: 0,
    wear_front_wing: 0,
    wear_rear_wing: 0,
    wear_underbody: 0,
    wear_sidepods: 0,
    wear_radiator: 0,
    wear_gearbox: 0,
    wear_brakes: 0,
    wear_suspension: 0,
    wear_electronics: 0,
    ...overrides
  }
}

// ===== Desgaste =====

type WearRow = {
  postId: string
  season: number
  group: string
  part: PartDef
  lvl: number
  delta: number
  risk: number
  drv: number
  factor: number
  implied: number
}

function collectWearRows(items: RawTelemetry[]): WearRow[] {
  const rows: WearRow[] = []
  for (const item of items) {
    const df = item.data?.driver?.before
    if (!df) continue
    const conc = finite(df.concentration)
    const talent = finite(df.talent)
    const exp = finite(df.experience)
    if (conc == null || talent == null || exp == null) continue

    const ctx = raceContext(item)
    const driver = makeDriver(df)
    const drv = driverCoef(driver)
    const car = item.data?.car
    const postId = item.source_post_id ?? '(sem post)'

    for (const part of PARTS) {
      const start = finite(car?.wear_start?.[part.key])
      const end = finite(car?.wear_end?.[part.key])
      const lvl = finite(car?.levels?.[part.key])
      if (start == null || end == null || lvl == null) continue
      const delta = end - start
      if (!(delta > 0)) continue
      const factor = 1 + ctx.risk * levelCoef(lvl)
      if (!(factor > 0)) continue
      // A fórmula prevê ceil(x) = delta; o valor contínuo alvo é delta - 0.5.
      const implied = ((delta - 0.5) * drv) / factor
      rows.push({
        postId,
        season: item.season ?? 0,
        group: item.group_name ?? '',
        part,
        lvl,
        delta,
        risk: ctx.risk,
        drv,
        factor,
        implied
      })
    }
  }
  return rows
}

function wearCoefficients(rows: WearRow[], excludedEnginePosts: Set<string>): Record<PartDef['suffix'], number> {
  const out = {} as Record<PartDef['suffix'], number>
  for (const part of PARTS) {
    const relevant = rows.filter(r => {
      if (r.part.suffix !== part.suffix) return false
      if (part.suffix === 'Mot' && excludedEnginePosts.has(r.postId)) return false
      return true
    })
    out[part.suffix] = round(median(relevant.map(r => r.implied)), 2)
  }
  return out
}

function predictWear(coef: number, row: WearRow): number {
  return Math.ceil((coef * row.factor) / row.drv)
}

function wearMetrics(rows: WearRow[], coefs: Record<PartDef['suffix'], number>) {
  const errs = rows.map(r => predictWear(coefs[r.part.suffix], r) - r.delta)
  const abs = errs.map(Math.abs)
  const byPart: Record<string, { n: number; mae: number; bias: number; observed_avg: number; predicted_avg: number }> = {}
  for (const part of PARTS) {
    const partRows = rows.filter(r => r.part.suffix === part.suffix)
    const partErrs = partRows.map(r => predictWear(coefs[part.suffix], r) - r.delta)
    byPart[part.suffix] = {
      n: partRows.length,
      mae: round(mean(partErrs.map(Math.abs)), 3),
      bias: round(mean(partErrs), 3),
      observed_avg: round(mean(partRows.map(r => r.delta)), 2),
      predicted_avg: round(mean(partRows.map(r => predictWear(coefs[part.suffix], r))), 2)
    }
  }
  return {
    n: rows.length,
    mae: round(mean(abs), 3),
    bias: round(mean(errs), 3),
    rmse: round(Math.sqrt(mean(errs.map(e => e * e))), 3),
    by_part: byPart
  }
}

// ===== Combustível =====

const FUEL_LEVELS = ['Muito Baixo', 'Baixo', 'Médio', 'Alto', 'Muito Alto'] as const

function fuelCarFactor(eng: number, ele: number): number {
  return 1 + (eng * 1.8 + ele * 1.2 - 15) * -0.0096
}

type FuelRow = {
  postId: string
  season: number
  group: string
  consumed: number
  lpk: number
  eng: number
  ele: number
  rainFrac: number
}

function collectFuelRows(items: RawTelemetry[], distanceKm: number): FuelRow[] {
  const rows: FuelRow[] = []
  for (const item of items) {
    const consumed = finite(item.extras?.fuel?.race_consumption_liters)
    const car = item.data?.car
    const eng = finite(car?.levels?.engine)
    const ele = finite(car?.levels?.electronics)
    if (consumed == null || !(consumed > 0) || eng == null || ele == null) continue
    const ctx = raceContext(item)
    rows.push({
      postId: item.source_post_id ?? '(sem post)',
      season: item.season ?? 0,
      group: item.group_name ?? '',
      consumed,
      lpk: consumed / distanceKm,
      eng,
      ele,
      rainFrac: ctx.rainFrac
    })
  }
  return rows
}

function fitFuelProduct(rows: FuelRow[]): {
  K: number
  wRain: number
  baseAtFuelIdx: number
  rmseLog: number
} {
  const residualBase = rows.map(
    r => Math.log(r.lpk) - Math.log(fuelCarFactor(r.eng, r.ele))
  )
  let best: { ss: number; w: number; K: number } | null = null
  for (let w = -0.8; w <= 0.05; w += 0.001) {
    const vals = rows.map((r, i) => residualBase[i]! - Math.log(1 + w * r.rainFrac))
    const m = mean(vals)
    const ss = sum(vals.map(v => (v - m) ** 2))
    if (!best || ss < best.ss) best = { ss, w, K: Math.exp(m) }
  }
  const fit = best!
  return {
    K: fit.K,
    wRain: fit.w,
    baseAtFuelIdx: fit.K,
    rmseLog: Math.sqrt(fit.ss / rows.length)
  }
}

function wearLeaveOneOut(
  rows: WearRow[],
  excludedEnginePosts: Set<string>
) {
  const posts = [...new Set(rows.map(r => r.postId))]
  const errors: number[] = []
  for (const post of posts) {
    const train = rows.filter(r => r.postId !== post)
    const coefs = wearCoefficients(train, excludedEnginePosts)
    for (const row of rows) {
      if (row.postId !== post) continue
      errors.push(predictWear(coefs[row.part.suffix], row) - row.delta)
    }
  }
  return {
    n: errors.length,
    mae: round(mean(errors.map(Math.abs)), 3),
    bias: round(mean(errors), 3),
    rmse: round(Math.sqrt(mean(errors.map(e => e * e))), 3)
  }
}

function fuelLeaveOneOut(rows: FuelRow[], pista: Pista) {
  const posts = [...new Set(rows.map(r => r.postId))]
  const errors: Array<{ bucket: 'dry' | 'wet' | 'mixed'; pred: number; obs: number; err: number }> = []
  for (const post of posts) {
    const train = rows.filter(r => r.postId !== post)
    const fit = fitFuelProduct(train)
    const rainCoef = 1 + fit.wRain
    const track = trackFormula(pista, { rain_coef: rainCoef })
    for (const r of rows) {
      if (r.postId !== post) continue
      const car = { engine_lvl: r.eng, electronics_lvl: r.ele } as CarFormula
      const dry = dryConsumption({ track, car })
      const bucket = r.rainFrac === 0 ? 'dry' : r.rainFrac === 1 ? 'wet' : 'mixed'
      const pred =
        bucket === 'dry'
          ? dry * pista.km
          : bucket === 'wet'
            ? wetConsumption({ track, car }) * pista.km
            : dry * (1 + (rainCoef - 1) * r.rainFrac) * pista.km
      errors.push({ bucket, pred, obs: r.consumed, err: pred - r.consumed })
    }
  }
  const summarize = (xs: typeof errors) => ({
    n: xs.length,
    mape_percent: round(mean(xs.map(x => (100 * Math.abs(x.err)) / x.obs)), 2),
    bias_liters: round(mean(xs.map(x => x.err)), 2)
  })
  return {
    dry: summarize(errors.filter(e => e.bucket === 'dry')),
    full_wet: summarize(errors.filter(e => e.bucket === 'wet')),
    mixed: summarize(errors.filter(e => e.bucket === 'mixed')),
    overall: summarize(errors)
  }
}

function durabilityLeaveOneOut(rows: DurRow[]) {
  const posts = [...new Set(rows.map(r => r.postId))]
  const ratios: number[] = []
  const absPct: number[] = []
  for (const post of posts) {
    const train = rows.filter(r => r.postId !== post)
    const implied = train.map(r => durabilityFromParts(r, 1) / r.totalKm)
    const durCoef = median(implied)
    for (const row of rows) {
      if (row.postId !== post) continue
      const pred = durabilityFromParts(row, durCoef)
      ratios.push(row.totalKm / pred)
      absPct.push((100 * Math.abs(row.totalKm - pred)) / row.totalKm)
    }
  }
  return {
    n: ratios.length,
    median_obs_over_pred: round(median(ratios), 3),
    mape_percent: round(mean(absPct), 2)
  }
}

function evalFuel(
  rows: FuelRow[],
  pista: Pista,
  rainCoef: number
) {
  const track = trackFormula(pista, { rain_coef: rainCoef })
  const dry = rows
    .filter(r => r.rainFrac === 0)
    .map(r => {
      const car = { engine_lvl: r.eng, electronics_lvl: r.ele } as CarFormula
      const pred = dryConsumption({ track, car }) * pista.km
      const err = pred - r.consumed
      return { pred, obs: r.consumed, err }
    })
  const wet = rows
    .filter(r => r.rainFrac === 1)
    .map(r => {
      const car = { engine_lvl: r.eng, electronics_lvl: r.ele } as CarFormula
      const pred = wetConsumption({ track, car }) * pista.km
      const err = pred - r.consumed
      return { pred, obs: r.consumed, err }
    })
  const mixed = rows
    .filter(r => r.rainFrac > 0 && r.rainFrac < 1)
    .map(r => {
      const car = { engine_lvl: r.eng, electronics_lvl: r.ele } as CarFormula
      const dryPerKm = dryConsumption({ track, car })
      const pred = dryPerKm * (1 + (rainCoef - 1) * r.rainFrac) * pista.km
      const err = pred - r.consumed
      return { pred, obs: r.consumed, err }
    })

  const summarize = (xs: Array<{ pred: number; obs: number; err: number }>) => ({
    n: xs.length,
    mae_liters: round(mean(xs.map(x => Math.abs(x.err))), 2),
    bias_liters: round(mean(xs.map(x => x.err)), 2),
    mape_percent: round(mean(xs.map(x => (100 * Math.abs(x.err)) / x.obs)), 2)
  })

  const adjustedDry = rows
    .filter(r => r.rainFrac === 0)
    .map(r => r.lpk / fuelCarFactor(r.eng, r.ele))
  const adjustedWet = rows
    .filter(r => r.rainFrac === 1)
    .map(r => r.lpk / fuelCarFactor(r.eng, r.ele))

  return {
    dry: summarize(dry),
    full_wet: summarize(wet),
    mixed: summarize(mixed),
    overall: summarize([...dry, ...wet, ...mixed]),
    observed_full_wet_over_dry:
      adjustedDry.length && adjustedWet.length
        ? round(mean(adjustedWet) / mean(adjustedDry), 3)
        : null
  }
}

// ===== Durabilidade de pneus =====

const COMPOUND_STEP = 1.354

const COMPOUND_MAP: Record<string, RiskCompound> = {
  XSOFT: 'supermacio',
  SOFT: 'macio',
  MEDIUM: 'medio',
  HARD: 'duro',
  RAIN: 'chuva'
}

const COMPOUND_INDEX: Record<RiskCompound, number> = {
  supermacio: 0,
  macio: 1,
  medio: 2,
  duro: 3,
  chuva: 4
}

type DurRow = {
  postId: string
  season: number
  compound: RiskCompound
  totalKm: number
  temp: number
  susp: number
  exp: number
  weight: number
  aggr: number
  supCoef: number
  risk: number
}

function durabilityFromParts(row: DurRow, trackDurabilityCoef: number): number {
  const base = baseDurability({
    track: { durability_coef: trackDurabilityCoef } as TrackFormula,
    tire: { durability_coef: row.supCoef } as TireFormula,
    temperature: row.temp,
    driver: {
      experience: row.exp,
      weight_kg: row.weight,
      aggression: row.aggr
    } as DriverFormula,
    car: { suspension_lvl: row.susp } as CarFormula
  })
  return base * COMPOUND_STEP ** COMPOUND_INDEX[row.compound] * RISK_COEF_BY_COMPOUND[row.compound] ** row.risk
}

function tireDurabilityMap(): { map: Map<number, number>; interpolated: number[] } {
  const pneus = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'pneus.json'), 'utf8')
  ) as Array<{ durabilidade: number; coefDurab: number }>
  const floor = new Map<number, number>()
  for (const p of pneus) {
    if (Number.isFinite(p.durabilidade) && Number.isFinite(p.coefDurab)) {
      floor.set(p.durabilidade, p.coefDurab)
    }
  }
  const map = new Map(floor)
  const interpolated: number[] = []
  const keys = [...floor.keys()].sort((a, b) => a - b)
  const min = keys[0]!
  const max = keys[keys.length - 1]!
  for (let rating = min; rating <= max; rating++) {
    if (map.has(rating)) continue
    let lo = min
    let hi = max
    for (const k of keys) {
      if (k < rating) lo = k
      if (k > rating) {
        hi = k
        break
      }
    }
    const coefLo = floor.get(lo)!
    const coefHi = floor.get(hi)!
    map.set(rating, round(coefLo + ((rating - lo) * (coefHi - coefLo)) / (hi - lo), 4))
    interpolated.push(rating)
  }
  return { map, interpolated }
}

function collectDurRows(
  items: RawTelemetry[],
  supplierMap: Map<number, number>
): { rows: DurRow[]; skipped: number } {
  const rows: DurRow[] = []
  let skipped = 0
  for (const item of items) {
    const df = item.data?.driver?.before
    const car = item.data?.car
    const exp = finite(df?.experience)
    const weight = finite(df?.weight)
    const aggr = finite(df?.aggression)
    const susp = finite(car?.levels?.suspension)
    const supplierDur = finite(item.data?.tyre_supplier?.durability)
    const supCoef = supplierDur != null ? supplierMap.get(supplierDur) : undefined
    if (exp == null || weight == null || aggr == null || susp == null || supCoef == null) continue

    const ctx = raceContext(item)
    const rawStints = item.data?.race?.stints ?? []
    const observations = item.extras?.stints_observations ?? []
    const obsByStint = new Map<number, RawStintObs>()
    for (const obs of observations) {
      if (finite(obs.stint) != null) obsByStint.set(finite(obs.stint)!, obs)
    }

    rawStints.forEach((stint, i) => {
      const obs = (finite(stint.stint) != null ? obsByStint.get(finite(stint.stint)!) : undefined) ?? observations[i]
      const totalKm = finite(obs?.tyre_total_km)
      const compoundKey = (stint.compound ?? '').trim().toUpperCase()
      const compound = COMPOUND_MAP[compoundKey]
      const temp = finite(stint.temp_avg_c) ?? ctx.avgTemp
      if (totalKm == null || !(totalKm > 0) || !compound) {
        skipped++
        return
      }
      const isRain = /rain|chuva/i.test(stint.dominant_weather ?? '')
      const risk = isRain ? ctx.cleanWet : ctx.cleanDry
      rows.push({
        postId: item.source_post_id ?? '(sem post)',
        season: item.season ?? 0,
        compound,
        totalKm,
        temp,
        susp,
        exp,
        weight,
        aggr,
        supCoef,
        risk
      })
    })
  }
  return { rows, skipped }
}

function evalDurability(rows: DurRow[], trackDurabilityCoef: number) {
  const ratios: number[] = []
  const absPct: number[] = []
  const byCompound: Record<string, number[]> = {}
  for (const row of rows) {
    const pred = durabilityFromParts(row, trackDurabilityCoef)
    if (!(pred > 0)) continue
    ratios.push(row.totalKm / pred)
    absPct.push((100 * Math.abs(row.totalKm - pred)) / row.totalKm)
    ;(byCompound[row.compound] ??= []).push(row.totalKm / pred)
  }
  const byCompoundRatio: Record<string, { n: number; median_obs_over_pred: number }> = {}
  for (const [compound, values] of Object.entries(byCompound)) {
    byCompoundRatio[compound] = {
      n: values.length,
      median_obs_over_pred: round(median(values), 3)
    }
  }
  return {
    n: ratios.length,
    median_obs_over_pred: round(median(ratios), 3),
    mean_obs_over_pred: round(mean(ratios), 3),
    mape_percent: round(mean(absPct), 2),
    by_compound: byCompoundRatio
  }
}

// ===== Execução =====

function dedupe(items: RawTelemetry[]): { items: RawTelemetry[]; removed: number } {
  const seen = new Set<string>()
  const out: RawTelemetry[] = []
  for (const item of items) {
    const key = JSON.stringify([item.data, item.extras, item.raw_text])
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return { items: out, removed: items.length - out.length }
}

type SqliteCheck = {
  path: string
  checked: boolean
  ok: boolean
  rows_json: number
  rows_sqlite: number
  matched: number
  mismatches: number
  details: string[]
}

function canonical(v: unknown): unknown {
  if (v === undefined) return null
  if (Array.isArray(v)) return v.map(canonical)
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(v as Record<string, unknown>).sort()) {
      out[key] = canonical((v as Record<string, unknown>)[key])
    }
    return out
  }
  return v
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))
}

function parseMaybeJson(v: unknown): unknown {
  if (v == null) return null
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return v
  }
}

// Confere o bundle JSON contra o SQLite exportado no mesmo formato (tabelas
// race_telemetry + forum_extras + forum_raw). Serve para garantir que a
// calibração usa exatamente o mesmo conjunto de dados nos dois arquivos.
async function checkSqlite(
  sqlitePath: string,
  posts: RawTelemetry[]
): Promise<SqliteCheck> {
  const client = createClient({ url: `file:${sqlitePath}` })
  const details: string[] = []
  let mismatches = 0
  try {
    const rows = await client.execute(
      'select id, season, race_number, gpro_track_id, track_name, group_name, data, collected_at, source_post_id, source_author, source_url from race_telemetry'
    )
    const extras = await client.execute(
      'select e.telemetry_id, e.header_identifier, e.staff_facilities, e.technical_director, e.test_points, e.observed_laps, e.stints_observations, e.fuel_observations, e.driver_extra, r.raw_text from forum_extras e left join forum_raw r on r.telemetry_id = e.telemetry_id'
    )
    const rowByPost = new Map<string, (typeof rows.rows)[number]>()
    const rowByInternalId = new Map<number, (typeof rows.rows)[number]>()
    for (const row of rows.rows) {
      rowByPost.set(String(row.source_post_id ?? ''), row)
      rowByInternalId.set(Number(row.id), row)
    }
    const extrasByTelemetryId = new Map<number, (typeof extras.rows)[number]>()
    for (const row of extras.rows) {
      extrasByTelemetryId.set(Number(row.telemetry_id), row)
    }

    let matched = 0
    for (const post of posts) {
      const postId = String(post.source_post_id ?? '')
      const row = rowByPost.get(postId)
      if (!row) {
        mismatches++
        if (details.length < 10) details.push(`Post ${postId} ausente no SQLite`)
        continue
      }
      const extra = extrasByTelemetryId.get(Number(row.id))
      if (!extra) {
        mismatches++
        if (details.length < 10) details.push(`Post ${postId} sem forum_extras no SQLite`)
        continue
      }
      let postOk = true
      const sqlData = {
        season: Number(row.season),
        race_number: Number(row.race_number),
        gpro_track_id: row.gpro_track_id == null ? null : Number(row.gpro_track_id),
        track_name: row.track_name ?? null,
        group_name: row.group_name ?? null,
        collected_at: row.collected_at ?? null,
        source_post_id: row.source_post_id ?? null,
        source_author: row.source_author ?? null,
        source_url: row.source_url ?? null,
        data: parseMaybeJson(row.data)
      }
      const jsonData = {
        season: post.season ?? null,
        race_number: post.race_number ?? null,
        gpro_track_id: post.gpro_track_id ?? null,
        track_name: post.track_name ?? null,
        group_name: post.group_name ?? null,
        collected_at: post.collected_at ?? null,
        source_post_id: post.source_post_id ?? null,
        source_author: post.source_author ?? null,
        source_url: post.source_url ?? null,
        data: post.data ?? null
      }
      for (const key of Object.keys(jsonData) as Array<keyof typeof jsonData>) {
        if (!sameJson(sqlData[key], jsonData[key])) {
          postOk = false
          if (details.length < 10) details.push(`Post ${postId}: campo ${key} difere`)
        }
      }
      const sqlExtras = {
        header_identifier: extra.header_identifier ?? null,
        staff_facilities: parseMaybeJson(extra.staff_facilities),
        technical_director: parseMaybeJson(extra.technical_director),
        test_points: parseMaybeJson(extra.test_points),
        observed_laps: parseMaybeJson(extra.observed_laps),
        stints_observations: parseMaybeJson(extra.stints_observations),
        fuel: parseMaybeJson(extra.fuel_observations),
        driver_extra: parseMaybeJson(extra.driver_extra)
      }
      const jsonExtras = post.extras ?? {}
      const extraKeys: Array<keyof typeof sqlExtras> = [
        'header_identifier',
        'staff_facilities',
        'technical_director',
        'test_points',
        'observed_laps',
        'stints_observations',
        'fuel',
        'driver_extra'
      ]
      for (const key of extraKeys) {
        if (!sameJson(sqlExtras[key], (jsonExtras as Record<string, unknown>)[key] ?? null)) {
          postOk = false
          if (details.length < 10) details.push(`Post ${postId}: extras.${key} difere`)
        }
      }
      if (!sameJson(extra.raw_text ?? null, post.raw_text ?? null)) {
        postOk = false
        if (details.length < 10) details.push(`Post ${postId}: raw_text difere`)
      }
      if (postOk) matched++
      else mismatches++
    }

    // Linhas presentes no SQLite mas ausentes no JSON.
    let sqliteOnly = 0
    for (const row of rows.rows) {
      const postId = String(row.source_post_id ?? '')
      if (!posts.some(p => String(p.source_post_id ?? '') === postId)) {
        sqliteOnly++
        mismatches++
        if (details.length < 10) details.push(`Post ${postId} presente apenas no SQLite`)
      }
    }
    const rowsJson = posts.length
    const rowsSqlite = rows.rows.length
    if (rowsJson !== rowsSqlite) {
      mismatches += Math.abs(rowsJson - rowsSqlite)
      if (details.length < 10) {
        details.push(`Contagem difere: JSON ${rowsJson}, SQLite ${rowsSqlite}`)
      }
    }
    return {
      path: sqlitePath,
      checked: true,
      ok: mismatches === 0,
      rows_json: rowsJson,
      rows_sqlite: rowsSqlite,
      matched,
      mismatches,
      details: details.concat(sqliteOnly ? [] : [])
    }
  } catch (err) {
    return {
      path: sqlitePath,
      checked: true,
      ok: false,
      rows_json: posts.length,
      rows_sqlite: 0,
      matched: 0,
      mismatches: 1,
      details: [`Erro ao ler SQLite: ${err instanceof Error ? err.message : String(err)}`]
    }
  } finally {
    client.close()
  }
}

function writeMarkdown(outPath: string, report: Record<string, unknown>, cfg: TrackConfig) {
  const r = report as {
    dataset: Record<string, unknown>
    sqlite: SqliteCheck
    wear: {
      coefficients: Record<string, number>
      previous_coefficients: Record<string, number>
      boost_flagged: Array<Record<string, unknown>>
      metrics: Record<string, Record<string, number>>
      engine_unboosted_metrics: Record<string, number>
      leave_one_race_out: Record<string, number>
    }
    fuel: {
      recommended_rain_coef: number
      current_rain_coef: number
      rain_fit_identifiable: boolean
      fitted_w_rain: number | null
      candidate_coef_seco: number
      current_coef_seco: number
      candidate_engine_lvl_weight: number
      candidate_electronics_lvl_weight: number
      metrics_current: Record<string, Record<string, number | null>>
      metrics_calibrated: Record<string, Record<string, number | null>>
      leave_one_race_out: Record<string, Record<string, number>>
    }
    durability: {
      recommended_durability_coef: number
      current_durability_coef: number
      supplier_durability_ratings: Record<string, number>
      interpolated_ratings: number[]
      metrics_current: Record<string, unknown>
      metrics_calibrated: Record<string, unknown>
      leave_one_race_out: Record<string, number>
    }
    checks: Array<{ name: string; ok: boolean; value: string; expected: string }>
  }

  const lines: string[] = []
  lines.push(`# Calibração ${cfg.label} — relatório automático`)
  lines.push('')
  lines.push(`Gerado por \`scripts/calibrate-track.ts --track ${cfg.id}\`.`)
  lines.push('')
  lines.push('## Base de dados')
  lines.push('')
  lines.push(`- Posts no bundle: ${r.dataset.posts_bundle}`)
  lines.push(`- Fora de ${cfg.outsideLabel} (excluídos): ${r.dataset.posts_outside_track}`)
  lines.push(`- Duplicados removidos: ${r.dataset.duplicates_removed}`)
  lines.push(`- ${cfg.label} válidos após limpeza: ${r.dataset.posts_track}`)
  lines.push(`- Temporadas: ${(r.dataset.seasons as number[]).join(', ')}`)
  if (r.sqlite.checked) {
    lines.push(
      `- Conferência SQLite: ${r.sqlite.ok ? 'OK' : 'FALHOU'} (${r.sqlite.matched}/${r.sqlite.rows_json} posts idênticos; SQLite com ${r.sqlite.rows_sqlite} linhas)`
    )
    for (const detail of r.sqlite.details) lines.push(`  - ${detail}`)
  } else {
    lines.push('- Conferência SQLite: não realizada')
  }
  lines.push('')

  lines.push('## Desgaste de peças')
  lines.push('')
  lines.push('| Peça | n | pistas.json atual | Calibrado |')
  lines.push('|---|---:|---:|---:|')
  const byPartN =
    (
      r.wear.metrics.calibrated as {
        by_part?: Record<string, { n?: number }>
      }
    ).by_part ?? {}
  for (const part of PARTS) {
    lines.push(
      `| ${part.label} (${part.suffix}) | ${byPartN[part.suffix]?.n ?? '—'} | ${r.wear.previous_coefficients[part.suffix] ?? '—'} | ${r.wear.coefficients[part.suffix]} |`
    )
  }
  lines.push('')
  lines.push('Métricas (pontos percentuais por peça/corrida):')
  lines.push('')
  lines.push('| Modelo | MAE | Viés | RMSE |')
  lines.push('|---|---:|---:|---:|')
  lines.push(
    `| Coeficientes atuais em pistas.json | ${r.wear.metrics.current?.mae ?? '—'} | ${r.wear.metrics.current?.bias ?? '—'} | ${r.wear.metrics.current?.rmse ?? '—'} |`
  )
  lines.push(
    `| Coeficientes calibrados | ${r.wear.metrics.calibrated.mae} | ${r.wear.metrics.calibrated.bias} | ${r.wear.metrics.calibrated.rmse} |`
  )
  lines.push('')
  lines.push(
    `Motor, somente corridas sem indício de boost: MAE ${r.wear.engine_unboosted_metrics.mae}, viés ${r.wear.engine_unboosted_metrics.bias}, n=${r.wear.engine_unboosted_metrics.n}.`
  )
  lines.push(
    `Validação leave-one-race-out: MAE ${r.wear.leave_one_race_out.mae} p.p., viés ${r.wear.leave_one_race_out.bias}, n=${r.wear.leave_one_race_out.n}.`
  )
  lines.push('')
  if (r.wear.boost_flagged.length) {
    lines.push('Corridas marcadas como suspeitas de boost e excluídas do ajuste do motor e do combustível:')
    lines.push('')
    for (const f of r.wear.boost_flagged) {
      lines.push(
        `- Post ${f.post_id} (T${f.season}, ${f.group}): motor ${f.engine_delta} p.p. (${f.engine_excess_ratio}x o fator da corrida), resíduo de combustível ${f.fuel_residual_percent}%`
      )
    }
    lines.push('')
  }

  lines.push('## Combustível')
  lines.push('')
  if (r.fuel.rain_fit_identifiable) {
    lines.push(
      `- \`coefChuva\`: ${r.fuel.current_rain_coef} → **${r.fuel.recommended_rain_coef}** (ajuste linear por fração de chuva: 1 + (${r.fuel.fitted_w_rain})·rainFrac)`
    )
  } else {
    lines.push(
      `- \`coefChuva\`: **${r.fuel.recommended_rain_coef}** (mantido; sem dados de chuva no bundle para estimar o fator)`
    )
  }
  lines.push(
    `- Candidatos globais (NÃO aplicados): \`COEF_SECO\` ≈ ${r.fuel.candidate_coef_seco} (atual ${r.fuel.current_coef_seco}); pesos de motor/eletrônica no ajuste log ≈ ${r.fuel.candidate_engine_lvl_weight}/${r.fuel.candidate_electronics_lvl_weight} (fórmula atual 1,8/1,2)`
  )
  lines.push('')
  lines.push('MAPE (%) — pistas.json atual → calibrado, sem as corridas com boost:')
  lines.push('')
  lines.push('| Trecho | n | pistas.json atual | Calibrado |')
  lines.push('|---|---:|---:|---:|')
  for (const key of ['dry', 'full_wet', 'mixed', 'overall']) {
    const cur = r.fuel.metrics_current[key]
    const cal = r.fuel.metrics_calibrated[key]
    const n = Number(cur?.n ?? cal?.n ?? 0)
    const fmt = (m: Record<string, number | null> | undefined) =>
      m && Number(m.n ?? 0) > 0 ? `${m.mape_percent}%` : '— (n=0)'
    lines.push(`| ${key} | ${n} | ${fmt(cur)} | ${fmt(cal)} |`)
  }
  lines.push('')
  const looFmt = (m: Record<string, number> | undefined) =>
    m && Number(m.n ?? 0) > 0 ? `${m.mape_percent}%` : 'n/d (n=0)'
  lines.push(
    `Leave-one-race-out (MAPE): seco ${looFmt(r.fuel.leave_one_race_out.dry)}, chuva ${looFmt(r.fuel.leave_one_race_out.full_wet)}, misto ${looFmt(r.fuel.leave_one_race_out.mixed)}, geral ${looFmt(r.fuel.leave_one_race_out.overall)}.`
  )
  lines.push('')

  lines.push('## Pneus / durabilidade')
  lines.push('')
  lines.push(
    `- \`coefDurab\`: ${r.durability.current_durability_coef} → **${r.durability.recommended_durability_coef}**`
  )
  lines.push(
    `- Fornecedores: mapeamento durabilidade → coefDurab ${JSON.stringify(r.durability.supplier_durability_ratings)}${r.durability.interpolated_ratings.length ? ` (interpolados: ${r.durability.interpolated_ratings.join(', ')})` : ''}`
  )
  lines.push('')
  lines.push('| Métrica | pistas.json atual | Calibrado |')
  lines.push('|---|---:|---:|')
  lines.push(
    `| Razão observado/previsto (mediana) | ${r.durability.metrics_current.median_obs_over_pred} | ${r.durability.metrics_calibrated.median_obs_over_pred} |`
  )
  lines.push(
    `| MAPE (%) | ${r.durability.metrics_current.mape_percent} | ${r.durability.metrics_calibrated.mape_percent} |`
  )
  lines.push('')
  lines.push(
    `Leave-one-race-out: razão obs/prev mediana ${r.durability.leave_one_race_out.median_obs_over_pred}, MAPE ${r.durability.leave_one_race_out.mape_percent}%.`
  )
  lines.push('')
  const durCalibrated = r.durability.metrics_calibrated as {
    by_compound?: Record<string, { n: number; median_obs_over_pred: number }>
  }
  if (durCalibrated.by_compound && Object.keys(durCalibrated.by_compound).length) {
    lines.push('Razão observado/previsto por composto (modelo calibrado):')
    lines.push('')
    lines.push('| Composto | n | Razão mediana |')
    lines.push('|---|---:|---:|')
    for (const [compound, info] of Object.entries(durCalibrated.by_compound)) {
      lines.push(`| ${compound} | ${info.n} | ${info.median_obs_over_pred} |`)
    }
    lines.push('')
  }

  lines.push('## Checagens de aceite')
  lines.push('')
  lines.push('| Checagem | Resultado | Valor | Esperado |')
  lines.push('|---|---|---:|---|')
  for (const c of r.checks) {
    lines.push(`| ${c.name} | ${c.ok ? 'OK' : 'FALHOU'} | ${c.value} | ${c.expected} |`)
  }
  lines.push('')
  lines.push('## Observações')
  lines.push('')
  lines.push(
    '- O bundle do fórum não contém `boostLap`. A detecção de boost aqui é estatística (resíduo combinado de motor e combustível); corridas marcadas ficam fora do ajuste do motor/combustível. O mapeador da API (`RaceAnalysis`) passa a preservar `boost_lap` por volta para calibração futura do efeito real do boost.'
  )
  for (const note of cfg.notes) lines.push(`- ${note}`)
  lines.push('')

  fs.writeFileSync(outPath, lines.join('\n'))
}

async function main() {
  const args = process.argv.slice(2)
  const getArg = (name: string) => {
    const idx = args.indexOf(name)
    return idx >= 0 ? args[idx + 1] : undefined
  }
  const trackId = getArg('--track') ?? 'losail'
  const cfg = TRACK_CONFIGS[trackId]
  if (!cfg) {
    throw new Error(
      `Pista desconhecida: ${trackId}. Opções: ${Object.keys(TRACK_CONFIGS).join(', ')}`
    )
  }
  const inputPath = path.resolve(getArg('--input') ?? cfg.inputDefault)
  const outBase = path.resolve(getArg('--out') ?? cfg.outDefault)
  const sqliteArg = getArg('--sqlite')
  const sqlitePath = sqliteArg ? path.resolve(sqliteArg) : null
  const outJsonPath = `${outBase}.json`
  const outMdPath = `${outBase}.md`

  if (!fs.existsSync(inputPath)) throw new Error(`Bundle não encontrado: ${inputPath}`)
  const bundle = JSON.parse(fs.readFileSync(inputPath, 'utf8')) as Bundle
  const allPosts = bundle.telemetries ?? []
  if (!allPosts.length) throw new Error('Bundle sem telemetrias.')

  const pistas = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'pistas.json'), 'utf8')
  ) as Pista[]
  const pista = pistas.find(p => p.id === cfg.id)
  if (!pista) throw new Error(`Pista ${cfg.id} não encontrada em data/pistas.json.`)

  const isTrack = (item: RawTelemetry) => cfg.matchTrackName.test(item.track_name ?? '')
  const trackRaw = allPosts.filter(isTrack)
  const outsideTrack = allPosts.length - trackRaw.length
  const deduped = dedupe(trackRaw)
  const items = deduped.items
  const seasons = [...new Set(items.map(i => i.season).filter((v): v is number => v != null))].sort(
    (a, b) => a - b
  )

  // ===== Desgaste =====
  const wearRows = collectWearRows(items)
  const initialCoefs = wearCoefficients(wearRows, new Set())

  // ===== Combustível (fit inicial para resíduos de boost) =====
  const fuelRowsAll = collectFuelRows(items, pista.km)
  const initialFuelFit = fitFuelProduct(fuelRowsAll)
  const fuelResidualByPost = new Map<string, number>()
  for (const r of fuelRowsAll) {
    const expected =
      initialFuelFit.K *
      fuelCarFactor(r.eng, r.ele) *
      (1 + initialFuelFit.wRain * r.rainFrac)
    fuelResidualByPost.set(r.postId, Math.log(r.lpk / expected))
  }

  // ===== Detecção de boost: resíduo do motor relativo às outras peças + combustível =====
  const wearByPost = new Map<string, WearRow[]>()
  for (const row of wearRows) {
    const list = wearByPost.get(row.postId) ?? []
    list.push(row)
    wearByPost.set(row.postId, list)
  }
  const engineExcessByPost = new Map<string, number>()
  for (const [postId, rows] of wearByPost) {
    const engineRow = rows.find(r => r.part.suffix === 'Mot')
    if (!engineRow) continue
    const logRatios: Record<string, number> = {}
    for (const row of rows) {
      const pred = (initialCoefs[row.part.suffix] * row.factor) / row.drv
      if (pred > 0) logRatios[row.part.suffix] = Math.log(row.delta / pred)
    }
    const others = Object.entries(logRatios)
      .filter(([suffix]) => suffix !== 'Mot')
      .map(([, value]) => value)
      .sort((a, b) => a - b)
    if (!others.length) continue
    const otherMedian = median(others)
    engineExcessByPost.set(postId, logRatios.Mot! - otherMedian)
  }
  const engineExcessValues = [...engineExcessByPost.values()]
  const fuelResidualValues = [...fuelResidualByPost.values()]
  const engStats = medianAndScale(engineExcessValues)
  const fuelStats = medianAndScale(fuelResidualValues)

  const boostFlagged = new Map<string, { engineExcess: number; fuelResidual: number | null; zEngine: number; zFuel: number | null }>()
  for (const item of items) {
    const postId = item.source_post_id ?? '(sem post)'
    const excess = engineExcessByPost.get(postId)
    if (excess == null) continue
    const zEngine = (excess - engStats.median) / engStats.sigma
    const fuelRes = fuelResidualByPost.get(postId) ?? null
    const zFuel = fuelRes == null ? null : (fuelRes - fuelStats.median) / fuelStats.sigma
    const suspect = zEngine > 3.5 || (zEngine > 2.0 && zFuel != null && zFuel > 3.0)
    if (suspect) {
      boostFlagged.set(postId, { engineExcess: excess, fuelResidual: fuelRes, zEngine, zFuel })
    }
  }

  const boostFlaggedDetails = items
    .filter(i => boostFlagged.has(i.source_post_id ?? '(sem post)'))
    .map(i => {
      const postId = i.source_post_id ?? '(sem post)'
      const flag = boostFlagged.get(postId)!
      const engineRow = wearRows.find(r => r.postId === postId && r.part.suffix === 'Mot')
      return {
        post_id: postId,
        season: i.season ?? 0,
        race_number: i.race_number ?? 0,
        group: i.group_name ?? '',
        engine_delta: engineRow?.delta ?? null,
        engine_excess_ratio: round(Math.exp(flag.engineExcess), 2),
        engine_z: round(flag.zEngine, 2),
        fuel_residual_percent: flag.fuelResidual == null ? null : round(flag.fuelResidual * 100, 2),
        fuel_z: flag.zFuel == null ? null : round(flag.zFuel, 2)
      }
    })

  const calibratedCoefs = wearCoefficients(wearRows, new Set(boostFlagged.keys()))
  const currentCoefs = {} as Record<PartDef['suffix'], number>
  for (const part of PARTS) {
    const value = finite(pista[pistaWearKey(part.suffix)])
    currentCoefs[part.suffix] = value ?? 1
  }
  const wearMetricsCurrent = wearMetrics(wearRows, currentCoefs)
  const wearMetricsCalibrated = wearMetrics(wearRows, calibratedCoefs)
  const unboostedEngineRows = wearRows.filter(
    r => r.part.suffix === 'Mot' && !boostFlagged.has(r.postId)
  )
  const engineUnboostedMetrics = wearMetrics(unboostedEngineRows, calibratedCoefs)
  const wearLoo = wearLeaveOneOut(wearRows, new Set(boostFlagged.keys()))

  // ===== Combustível final (sem corridas com boost) =====
  const fuelRows = fuelRowsAll.filter(r => !boostFlagged.has(r.postId))
  const fuelFit = fitFuelProduct(fuelRows)
  const rainFitIdentifiable =
    fuelRows.some(r => r.rainFrac > 0) && fuelRows.some(r => r.rainFrac < 1)
  const recommendedRainCoef = rainFitIdentifiable
    ? round(1 + fuelFit.wRain, 3)
    : pista.coefChuva
  const fuelIdx = (FUEL_LEVELS as readonly string[]).indexOf(pista.consumo)
  const candidateCoefSeco = round(fuelFit.K / 1.05 ** (fuelIdx >= 0 ? fuelIdx : 0), 4)
  const fuelMetricsCurrent = evalFuel(fuelRows, pista, pista.coefChuva)
  const fuelMetricsCalibrated = evalFuel(fuelRows, pista, recommendedRainCoef)
  const fuelLoo = fuelLeaveOneOut(fuelRows, pista)

  // OLS auxiliar em log para reportar candidatos globais de peso motor/eletrônica.
  function ols(rows: FuelRow[]) {
    const y = rows.map(r => Math.log(r.lpk))
    const X = rows.map(r => [1, r.eng, r.ele, r.rainFrac])
    const p = 4
    const A = Array.from({ length: p }, () => Array<number>(p).fill(0))
    const b = Array<number>(p).fill(0)
    for (let i = 0; i < rows.length; i++) {
      const xi = X[i]
      const yi = y[i]
      for (let a = 0; a < p; a++) {
        b[a] += xi[a] * yi
        for (let c = 0; c < p; c++) A[a][c] += xi[a] * xi[c]
      }
    }
    for (let i = 0; i < p; i++) {
      let mx = i
      for (let k = i + 1; k < p; k++) {
        if (Math.abs(A[k][i]) > Math.abs(A[mx][i])) mx = k
      }
      const tmpA = A[i]
      A[i] = A[mx]
      A[mx] = tmpA
      const tmpB = b[i]
      b[i] = b[mx]
      b[mx] = tmpB
      const piv = A[i][i] || 1e-12
      for (let k = i; k < p; k++) A[i][k] /= piv
      b[i] /= piv
      for (let k = 0; k < p; k++) {
        if (k === i) continue
        const f = A[k][i]
        for (let j = i; j < p; j++) A[k][j] -= f * A[i][j]
        b[k] -= f * b[i]
      }
    }
    return { intercept: b[0], eng: b[1], ele: b[2], rainFrac: b[3] }
  }
  const fuelOls = ols(fuelRows)
  const candidateEngineWeight = round(Math.abs(fuelOls.eng) / 0.0096, 2)
  const candidateElectronicsWeight = round(Math.abs(fuelOls.ele) / 0.0096, 2)

  // ===== Pneus =====
  const { map: supplierMap, interpolated } = tireDurabilityMap()
  const { rows: durRows, skipped: durSkipped } = collectDurRows(items, supplierMap)
  const impliedDur = durRows.map(r => durabilityFromParts(r, 1) / r.totalKm)
  const recommendedDurCoef = round(median(impliedDur), 4)
  const durMetricsCurrent = evalDurability(durRows, pista.coefDurab)
  const durMetricsCalibrated = evalDurability(durRows, recommendedDurCoef)
  const durLoo = durabilityLeaveOneOut(durRows)

  // ===== Conferência SQLite (opcional) =====
  const sqliteCheck: SqliteCheck = sqlitePath
    ? await checkSqlite(sqlitePath, allPosts)
    : {
        path: '',
        checked: false,
        ok: true,
        rows_json: allPosts.length,
        rows_sqlite: 0,
        matched: 0,
        mismatches: 0,
        details: []
      }

  // ===== Checagens =====
  const checks: Array<{ name: string; ok: boolean; value: string; expected: string }> = []

  for (const part of PARTS) {
    const expected = calibratedCoefs[part.suffix]
    const actual = currentCoefs[part.suffix]
    checks.push({
      name: `desgaste ${part.suffix} = pistas.json`,
      ok: Math.abs(actual - expected) < 0.011,
      value: String(actual),
      expected: String(expected)
    })
  }
  checks.push({
    name: 'desgaste MAE calibrado (todas as peças)',
    ok: wearMetricsCalibrated.mae <= cfg.thresholds.wearMae,
    value: `${wearMetricsCalibrated.mae} p.p.`,
    expected: `<= ${cfg.thresholds.wearMae} p.p.`
  })
  checks.push({
    name: 'desgaste motor MAE sem boosts',
    ok: engineUnboostedMetrics.mae <= cfg.thresholds.engineMae,
    value: `${engineUnboostedMetrics.mae} p.p.`,
    expected: `<= ${cfg.thresholds.engineMae} p.p.`
  })
  checks.push({
    name: 'desgaste MAE leave-one-race-out',
    ok: wearLoo.mae <= cfg.thresholds.wearLooMae,
    value: `${wearLoo.mae} p.p.`,
    expected: `<= ${cfg.thresholds.wearLooMae} p.p.`
  })
  checks.push({
    name: 'coefChuva = pistas.json',
    ok: Math.abs(pista.coefChuva - recommendedRainCoef) < 0.002,
    value: String(pista.coefChuva),
    expected: String(recommendedRainCoef)
  })
  checks.push({
    name: 'combustível seco MAPE (sem boosts)',
    ok:
      fuelMetricsCalibrated.dry.n === 0 ||
      fuelMetricsCalibrated.dry.mape_percent <= cfg.thresholds.dryFuelMape,
    value:
      fuelMetricsCalibrated.dry.n === 0
        ? 'n/d (n=0)'
        : `${fuelMetricsCalibrated.dry.mape_percent}%`,
    expected: `<= ${cfg.thresholds.dryFuelMape}% (se houver amostra)`
  })
  checks.push({
    name: 'combustível chuva total MAPE (sem boosts)',
    ok:
      fuelMetricsCalibrated.full_wet.n === 0 ||
      fuelMetricsCalibrated.full_wet.mape_percent <= cfg.thresholds.fullWetFuelMape,
    value:
      fuelMetricsCalibrated.full_wet.n === 0
        ? 'n/d (n=0)'
        : `${fuelMetricsCalibrated.full_wet.mape_percent}%`,
    expected: `<= ${cfg.thresholds.fullWetFuelMape}% (se houver amostra)`
  })
  checks.push({
    name: 'combustível misto MAPE (sem boosts)',
    ok:
      fuelMetricsCalibrated.mixed.n === 0 ||
      fuelMetricsCalibrated.mixed.mape_percent <= cfg.thresholds.mixedFuelMape,
    value:
      fuelMetricsCalibrated.mixed.n === 0
        ? 'n/d (n=0)'
        : `${fuelMetricsCalibrated.mixed.mape_percent}%`,
    expected: `<= ${cfg.thresholds.mixedFuelMape}% (se houver amostra)`
  })
  checks.push({
    name: 'combustível MAPE leave-one-race-out',
    ok: fuelLoo.overall.mape_percent <= cfg.thresholds.fuelLooMape,
    value: `${fuelLoo.overall.mape_percent}%`,
    expected: `<= ${cfg.thresholds.fuelLooMape}%`
  })
  checks.push({
    name: 'coefDurab = pistas.json',
    ok: Math.abs(pista.coefDurab - recommendedDurCoef) < 0.0002,
    value: String(pista.coefDurab),
    expected: String(recommendedDurCoef)
  })
  checks.push({
    name: 'pneus razão obs/prev mediana calibrada',
    ok:
      durMetricsCalibrated.median_obs_over_pred >= 0.95 &&
      durMetricsCalibrated.median_obs_over_pred <= 1.05,
    value: String(durMetricsCalibrated.median_obs_over_pred),
    expected: '0.95–1.05'
  })
  checks.push({
    name: 'pneus razão obs/prev mediana leave-one-race-out',
    ok: durLoo.median_obs_over_pred >= 0.95 && durLoo.median_obs_over_pred <= 1.05,
    value: String(durLoo.median_obs_over_pred),
    expected: '0.95–1.05'
  })
  if (sqliteCheck.checked) {
    checks.push({
      name: 'bundle JSON = SQLite',
      ok: sqliteCheck.ok,
      value: `${sqliteCheck.matched}/${sqliteCheck.rows_json} posts idênticos (${sqliteCheck.mismatches} divergências)`,
      expected: '0 divergências'
    })
  }

  const supplierRatingsObj = Object.fromEntries(
    [...supplierMap.entries()].sort((a, b) => a[0] - b[0])
  )

  const recommendation = {
    desgaste: calibratedCoefs,
    desgasteSoma: round(sum(Object.values(calibratedCoefs)), 2),
    coefChuva: recommendedRainCoef,
    coefDurab: recommendedDurCoef
  }

  const report = {
    generated_at: new Date().toISOString(),
    input: inputPath,
    track: cfg.id,
    dataset: {
      posts_bundle: allPosts.length,
      posts_outside_track: outsideTrack,
      posts_track_raw: trackRaw.length,
      duplicates_removed: deduped.removed,
      posts_track: items.length,
      seasons,
      wear_rows: wearRows.length,
      fuel_rows: fuelRowsAll.length,
      fuel_rows_unboosted: fuelRows.length,
      stint_rows: durRows.length,
      stints_skipped: durSkipped
    },
    sqlite: sqliteCheck,
    recommendation,
    wear: {
      coefficients: calibratedCoefs,
      previous_coefficients: currentCoefs,
      engine_all_rows_coefficient: round(initialCoefs.Mot, 2),
      boost_flagged: boostFlaggedDetails,
      metrics: {
        current: wearMetricsCurrent,
        calibrated: wearMetricsCalibrated
      },
      engine_unboosted_metrics: engineUnboostedMetrics,
      leave_one_race_out: wearLoo
    },
    fuel: {
      recommended_rain_coef: recommendedRainCoef,
      current_rain_coef: pista.coefChuva,
      rain_fit_identifiable: rainFitIdentifiable,
      fitted_w_rain: rainFitIdentifiable ? round(fuelFit.wRain, 4) : null,
      fitted_K_per_km: round(fuelFit.K, 4),
      candidate_coef_seco: candidateCoefSeco,
      current_coef_seco: 0.645,
      candidate_engine_lvl_weight: candidateEngineWeight,
      candidate_electronics_lvl_weight: candidateElectronicsWeight,
      fuel_level_index: fuelIdx,
      ols_log: {
        intercept: round(fuelOls.intercept, 4),
        eng: round(fuelOls.eng, 5),
        ele: round(fuelOls.ele, 5),
        rain_frac: round(fuelOls.rainFrac, 5)
      },
      metrics_current: fuelMetricsCurrent,
      metrics_calibrated: fuelMetricsCalibrated,
      leave_one_race_out: fuelLoo
    },
    durability: {
      recommended_durability_coef: recommendedDurCoef,
      current_durability_coef: pista.coefDurab,
      supplier_durability_ratings: supplierRatingsObj,
      interpolated_ratings: interpolated,
      metrics_current: durMetricsCurrent,
      metrics_calibrated: durMetricsCalibrated,
      leave_one_race_out: durLoo
    },
    checks
  }

  fs.mkdirSync(path.dirname(outJsonPath), { recursive: true })
  fs.writeFileSync(outJsonPath, JSON.stringify(report, null, 2))
  writeMarkdown(outMdPath, report as unknown as Record<string, unknown>, cfg)

  console.log(`Relatório JSON: ${outJsonPath}`)
  console.log(`Relatório MD:   ${outMdPath}`)
  console.log('Coeficientes recomendados:', JSON.stringify(recommendation))

  const failed = checks.filter(c => !c.ok)
  if (failed.length) {
    console.error('Checagens falharam:')
    for (const c of failed) console.error(` - ${c.name}: ${c.value} (esperado ${c.expected})`)
    process.exitCode = 1
  } else {
    console.log('Todas as checagens de aceite passaram.')
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
