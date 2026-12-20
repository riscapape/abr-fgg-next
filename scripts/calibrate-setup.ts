// Calibração dos coeficientes de setup de uma pista (tracks.setup_wing/engine/
// brakes/gear/suspension) a partir dos posts de setup do fórum coletados pela
// extensão Forum Telemetry Collector (bundle `forum-setups.json`).
//
// Uso:
//   npx tsx scripts/calibrate-setup.ts --input /caminho/forum-setups.json --track hanoi
//   npx tsx scripts/calibrate-setup.ts --input forum-setups.json --track hanoi --temp hanoi=7
//
// Opções:
//   --input <arquivo>   bundle forum-setups.json da extensão (obrigatório)
//   --track <pista>     filtra as pistas pelo nome do post (substring, case-insensitive)
//   --temp <pista>=<°C> temperatura do ar dos TREINOS (padrão 20, marcada como assumida)
//   --with-dt           inclui posts com diretor técnico contratado (por padrão saem)
//   --out <caminho>     base do relatório (padrão dumps/CALIBRACAO-SETUP-<PISTA>)
//
// Como funciona:
// 1. Cada post traz, das VOLTAS DE TREINO, o ajuste que o piloto/ferramenta
//    considerou ideal ("Ajuste calculado e margem de erro"; na falta, a volta
//    de treino mais rápida) junto do piloto e do carro (níveis + desgaste)
//    daquela sessão. O setup de corrida/Q1/Q2 é ignorado: foi escolhido para
//    outra temperatura/estratégia.
// 2. As fórmulas de setup (src/lib/gpro/formulas/setup.ts) são monotônicas em
//    cada coeficiente de pista, então o coeficiente implícito de cada peça é
//    recuperado por bissecção usando as PRÓPRIAS fórmulas do app — sem
//    duplicar a álgebra em um segundo lugar.
// 3. Por peça/pista agregamos a mediana dos coeficientes implícitos, com
//    leave-one-post-out e comparação com data/pistas.json.
//
// LIMITAÇÃO IMPORTANTE — temperatura: os posts do fórum NÃO informam a
// temperatura do ar da sessão. Sem ela o coeficiente de pista não é
// identificável (um erro de 1 °C desloca ~5,75 pontos nas asas, ~3 no motor,
// ~6 em freios/suspensão e ~4 no câmbio). Use --temp <pista>=<°C> com a
// temperatura da sessão (previsão do GPRO ou telemetria da mesma corrida);
// sem isso o script assume 20 °C e marca a saída como assumida.
//
// Saída: <out>.json e <out>.md (relatório apenas — nada é gravado no banco).

import fs from 'node:fs'
import path from 'node:path'
import {
  calculateBrakes,
  calculateEngine,
  calculateGearbox,
  calculateSuspension,
  calculateWings,
  type CarFormula,
  type DriverFormula,
  type SetupParams,
  type TrackFormula,
  type Weather
} from '../src/lib/gpro/formulas'

// ===== Tipos do bundle exportado pela extensão =====

type SetupParts = {
  front_wing?: number | null
  rear_wing?: number | null
  engine?: number | null
  brakes?: number | null
  gearbox?: number | null
  suspension?: number | null
}

type SetupLap = SetupParts & {
  lap?: number | null
  net_time_seconds?: number | null
  total_time_seconds?: number | null
  tyre?: string | null
  comment?: string | null
}

type SetupCarPart = { level?: number | null; wear_percent?: number | null }

type SetupScrape = {
  format?: 'toolkit' | 'table'
  metadata?: {
    season?: number | null
    race_number?: number | null
    track_name?: string | null
    group_name?: string | null
    gpro_track_id?: number | null
  }
  practice_laps?: SetupLap[]
  calculated?: { parts?: SetupParts; margins?: SetupParts } | null
  qualification?: unknown[]
  race_setup?: SetupParts | null
  session_setups?: Array<{ session?: string; parts?: SetupParts }>
  tyres?: { supplier?: string | null; durability?: number | null } | null
  car?: { parts?: Record<string, SetupCarPart | undefined> } | null
  driver?: Record<string, unknown> | null
  technical_director?: unknown
  practice_temp_c?: number | null
  race_temp_c?: number | null
}

type RawSetup = {
  source_post_id?: string | null
  source_author?: string | null
  season?: number | null
  race_number?: number | null
  track_name?: string | null
  group_name?: string | null
  collected_at?: string | null
  data?: SetupScrape
  raw_text?: string | null
}

type Bundle = { setups?: RawSetup[] }

type Pista = {
  id: string
  nome: string
  setupAsa?: number
  setupMot?: number
  setupFre?: number
  setupCam?: number
  setupSus?: number
  setupSplit?: number
  [key: string]: unknown
}

/** Fornecedor de pneu (data/pneus.json) — usado para o temp_coef do coefPneu. */
type Tire = {
  id: string
  nome: string
  coefTemp?: number
  [key: string]: unknown
}

// ===== Peças =====

type PartKey = 'wing' | 'engine' | 'brakes' | 'gear' | 'suspension'

const PARTS: Array<{
  key: PartKey
  label: string
  pistaKey: keyof Pista
  coefKey: 'setup_wing' | 'setup_engine' | 'setup_brakes' | 'setup_gear' | 'setup_suspension'
  scrapeKey: keyof SetupParts
  climaCoefSeco: number
  predict: (params: SetupParams) => number
}> = [
  {
    key: 'wing',
    label: 'Asas',
    pistaKey: 'setupAsa',
    coefKey: 'setup_wing',
    scrapeKey: 'front_wing',
    climaCoefSeco: 5.75,
    predict: calculateWings
  },
  {
    key: 'engine',
    label: 'Motor',
    pistaKey: 'setupMot',
    coefKey: 'setup_engine',
    scrapeKey: 'engine',
    climaCoefSeco: -3,
    predict: calculateEngine
  },
  {
    key: 'brakes',
    label: 'Freios',
    pistaKey: 'setupFre',
    coefKey: 'setup_brakes',
    scrapeKey: 'brakes',
    climaCoefSeco: 6,
    predict: calculateBrakes
  },
  {
    key: 'gear',
    label: 'Câmbio',
    pistaKey: 'setupCam',
    coefKey: 'setup_gear',
    scrapeKey: 'gearbox',
    climaCoefSeco: -4,
    predict: calculateGearbox
  },
  {
    key: 'suspension',
    label: 'Suspensão',
    pistaKey: 'setupSus',
    coefKey: 'setup_suspension',
    scrapeKey: 'suspension',
    climaCoefSeco: -6,
    predict: calculateSuspension
  }
]

// ===== Estatística =====

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)

function median(xs: number[]): number {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

const round = (x: number, decimals = 2) => {
  const f = 10 ** decimals
  return Math.round(x * f) / f
}

function finite(v: unknown): number | null {
  if (v == null) return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

// ===== Fórmulas: inversion por bissecção =====

const COEF_RANGE = 6000

/**
 * Recupera o coeficiente de pista que faz a fórmula do app produzir `observed`.
 * As fórmulas são lineares/monotônicas no coeficiente, então a bissecção é
 * estável; valores nas bordas do clamp (0/999) são censurados e descartados.
 */
function invertCoefficient(
  part: (typeof PARTS)[number],
  base: SetupParams,
  observed: number
): number | null {
  const predict = (coef: number) =>
    part.predict({ ...base, track: { ...base.track, [part.coefKey]: coef } })

  const lo = predict(-COEF_RANGE)
  const hi = predict(COEF_RANGE)
  if (!(lo <= observed && observed <= hi)) return null

  let a = -COEF_RANGE
  let b = COEF_RANGE
  for (let i = 0; i < 200; i++) {
    const mid = (a + b) / 2
    const fm = predict(mid)
    if (Math.abs(fm - observed) < 1e-6) return mid
    if (fm < observed) a = mid
    else b = mid
  }
  return (a + b) / 2
}

// ===== Entrada: piloto e carro =====

const CAR_PART_MAP: Array<[string, keyof CarFormula]> = [
  ['chassis', 'chassis_lvl'],
  ['engine', 'engine_lvl'],
  ['front_wing', 'front_wing_lvl'],
  ['rear_wing', 'rear_wing_lvl'],
  ['underbody', 'underbody_lvl'],
  ['sidepods', 'sidepods_lvl'],
  ['radiator', 'radiator_lvl'],
  ['gearbox', 'gearbox_lvl'],
  ['brakes', 'brakes_lvl'],
  ['suspension', 'suspension_lvl']
]

function makeCar(parts: Record<string, SetupCarPart | undefined> | undefined): CarFormula | null {
  if (!parts) return null
  const car = {} as CarFormula
  for (const [key, field] of CAR_PART_MAP) {
    const level = finite(parts[key]?.level)
    const wear = finite(parts[key]?.wear_percent)
    if (level == null || wear == null) return null
    ;(car[field] as number) = level
    const wearField = field.replace(/_lvl$/, '_wear') as keyof CarFormula
    ;(car[wearField] as number) = wear
  }
  // Eletrônica (usada em motor/freios/câmbio).
  const eleLevel = finite(parts.electronics?.level)
  const eleWear = finite(parts.electronics?.wear_percent)
  if (eleLevel == null || eleWear == null) return null
  car.electronics_lvl = eleLevel
  car.electronics_wear = eleWear
  return car
}

function makeDriver(driver: Record<string, unknown> | undefined | null): DriverFormula | null {
  if (!driver) return null
  const num = (key: string) => finite(driver[key])
  const required = ['talent', 'experience', 'aggression', 'concentration', 'weight_kg'] as const
  for (const key of required) if (num(key) == null) return null
  return {
    concentration: num('concentration') ?? 0,
    talent: num('talent') ?? 0,
    aggression: num('aggression') ?? 0,
    experience: num('experience') ?? 0,
    technical_knowledge: num('technical_knowledge') ?? 0,
    endurance: num('endurance') ?? 0,
    charisma: num('charisma') ?? 0,
    motivation: num('motivation') ?? 0,
    reputation: num('reputation') ?? 0,
    weight_kg: num('weight_kg') ?? 0,
    age: num('age') ?? 0
  }
}

function baseTrack(): TrackFormula {
  return {
    id: 'calibracao',
    name: 'Calibração',
    distance_km: 0,
    laps: 0,
    lap_length_km: 0,
    power_req: 0,
    handling_req: 0,
    acceleration_req: 0,
    downforce: '',
    overtaking: '',
    suspension_req: '',
    grip: '',
    fuel_consumption: '',
    tire_wear: '',
    pit_lane_time: 0,
    corners: 0,
    rain_coef: 0,
    durability_coef: 0,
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
    wear_electronics: 0
  }
}

// ===== Observações =====

type Observation = {
  postId: string
  season: number | null
  raceNumber: number | null
  trackName: string
  group: string
  driver: string | null
  source: 'calculated' | 'fastest-lap'
  parts: SetupParts
  temperature: number
  driverFormula: DriverFormula
  carFormula: CarFormula
  implied: Partial<Record<PartKey, number>>
  censored: PartKey[]
  split: number | null
  /**
   * DT contratado no post. O ajuste calculado da ferramenta do post embute o
   * ZS do DT por peça, e a fórmula de setup do app NÃO tem termo de DT —
   * esses posts são descartados por padrão (use --with-dt para incluí-los).
   */
  hasTechnicalDirector: boolean
}

/**
 * Valor observado de uma peça. Para as asas o app usa um único valor
 * (`calculateWings` vale para as duas), então usamos a média de FWg/RWg —
 * alguns posts testam split (FWg ≠ RWg) e a média representa o nível de asa.
 */
function observedValue(part: (typeof PARTS)[number], parts: SetupParts): number | null {
  if (part.key !== 'wing') return finite(parts[part.scrapeKey])
  const fw = finite(parts.front_wing)
  const rw = finite(parts.rear_wing)
  if (fw != null && rw != null) return (fw + rw) / 2
  return fw ?? rw
}

function hasAllParts(parts: SetupParts): boolean {
  return PARTS.every(p => observedValue(p, parts) != null)
}

/**
 * Ajuste observado — SEMPRE a partir das voltas de treino:
 * 1. "Ajuste calculado e margem de erro" (resumo das voltas de treino pela
 *    ferramenta do post);
 * 2. na falta, a volta de treino mais rápida (menor tempo líquido).
 *
 * O setup de corrida/Q1/Q2 é ignorado de propósito: foi escolhido para a
 * corrida (outra temperatura/estratégia) e misturá-lo contaminaria o
 * coeficiente de pista.
 */
function observedParts(scrape: SetupScrape): { parts: SetupParts; source: Observation['source'] } | null {
  const calculated = scrape.calculated?.parts
  if (calculated && hasAllParts(calculated)) {
    return { parts: calculated, source: 'calculated' }
  }
  const laps = (scrape.practice_laps ?? []).filter(l => finite(l.net_time_seconds) != null)
  if (laps.length) {
    const best = laps.reduce((a, b) =>
      (finite(b.net_time_seconds) ?? Infinity) < (finite(a.net_time_seconds) ?? Infinity) ? b : a
    )
    const parts = PARTS.reduce((acc, p) => {
      acc[p.scrapeKey] = finite(best[p.scrapeKey])
      return acc
    }, {} as SetupParts)
    if (hasAllParts(parts)) return { parts, source: 'fastest-lap' }
  }
  return null
}

/** Split de asas da volta mais rápida (diagnóstico; não entra na calibração). */
function fastestLapSplit(laps: SetupLap[] | undefined): number | null {
  const valid = (laps ?? []).filter(
    l =>
      finite(l.net_time_seconds) != null &&
      finite(l.front_wing) != null &&
      finite(l.rear_wing) != null
  )
  if (!valid.length) return null
  const best = valid.reduce((a, b) =>
    (finite(b.net_time_seconds) ?? Infinity) < (finite(a.net_time_seconds) ?? Infinity) ? b : a
  )
  return Math.round(((finite(best.front_wing) ?? 0) - (finite(best.rear_wing) ?? 0)) / 2)
}

function hasTechnicalDirector(scrape: SetupScrape): boolean {
  const td = scrape.technical_director as { hired?: boolean } | null | undefined
  return td?.hired === true
}

function collectObservations(
  items: RawSetup[],
  temperature: number,
  includeDt: boolean
): { observations: Observation[]; skipped: Array<{ postId: string; reason: string }> } {
  const observations: Observation[] = []
  const skipped: Array<{ postId: string; reason: string }> = []

  for (const item of items) {
    const scrape = item.data
    const postId = item.source_post_id ?? 'sem-id'
    if (!scrape) {
      skipped.push({ postId, reason: 'sem data' })
      continue
    }
    const driver = makeDriver(scrape.driver)
    if (!driver) {
      skipped.push({ postId, reason: 'piloto incompleto' })
      continue
    }
    const car = makeCar(scrape.car?.parts)
    if (!car) {
      skipped.push({ postId, reason: 'carro incompleto' })
      continue
    }
    const observed = observedParts(scrape)
    if (!observed) {
      skipped.push({ postId, reason: 'sem ajuste observado' })
      continue
    }
    if (!includeDt && hasTechnicalDirector(scrape)) {
      skipped.push({ postId, reason: 'DT contratado' })
      continue
    }

    const base: SetupParams = {
      track: baseTrack(),
      temperature,
      weather: 'seco' as Weather,
      driver,
      car
    }

    const implied: Partial<Record<PartKey, number>> = {}
    const censored: PartKey[] = []
    for (const part of PARTS) {
      const value = observedValue(part, observed.parts)
      if (value == null) continue
      // Clamp 0..999: valor na borda não tem solução interior → censurado.
      if (value <= 0 || value >= 999) {
        censored.push(part.key)
        continue
      }
      const coef = invertCoefficient(part, base, value)
      if (coef == null) censored.push(part.key)
      else implied[part.key] = coef
    }

    observations.push({
      postId,
      season: scrape.metadata?.season ?? item.season ?? null,
      raceNumber: scrape.metadata?.race_number ?? item.race_number ?? null,
      trackName: scrape.metadata?.track_name ?? item.track_name ?? '',
      group: scrape.metadata?.group_name ?? item.group_name ?? '',
      driver: (scrape.driver?.name as string | undefined) ?? null,
      source: observed.source,
      parts: observed.parts,
      temperature,
      driverFormula: driver,
      carFormula: car,
      implied,
      censored,
      split: fastestLapSplit(scrape.practice_laps),
      hasTechnicalDirector: hasTechnicalDirector(scrape)
    })
  }

  return { observations, skipped }
}

// ===== Agregação =====

type PartReport = {
  part: string
  n: number
  median: number
  min: number
  max: number
  mean: number
  current: number | null
  delta: number | null
  looMedianSpread: number
  observations: Array<{ postId: string; driver: string | null; value: number; source: string }>
}

function aggregate(observations: Observation[], pista: Pista | null): PartReport[] {
  return PARTS.map(part => {
    const rows: Array<{ postId: string; driver: string | null; value: number; source: string }> = []
    for (const o of observations) {
      const value = o.implied[part.key]
      if (value == null) continue
      rows.push({ postId: o.postId, driver: o.driver, value, source: o.source })
    }
    const values = rows.map(r => r.value)
    const med = median(values)
    const current = finite(pista?.[part.pistaKey])
    // Leave-one-out: dispersão da mediana ao remover cada observação.
    const loo = values.length > 1
      ? values.map((_, i) => median(values.filter((_, j) => j !== i)))
      : []
    return {
      part: part.label,
      n: values.length,
      median: round(med),
      min: values.length ? round(Math.min(...values)) : 0,
      max: values.length ? round(Math.max(...values)) : 0,
      mean: round(mean(values)),
      current,
      delta: current != null ? round(med - current) : null,
      looMedianSpread: loo.length ? round(Math.max(...loo) - Math.min(...loo)) : 0,
      observations: rows.map(r => ({ ...r, value: round(r.value) }))
    }
  })
}

// ===== coefPneu (tracks.tire_coef) a partir das voltas de treino =====
//
// `calculateCompound` = track.tire_coef * (50 - T) + pneu.temp_coef, e esse
// valor é a diferença de tempo POR VOLA entre compostos (macio 1×, médio 2×,
// duro 3× em relação ao supermacio). Se um post tiver duas voltas com o MESMO
// setup e compostos diferentes, a diferença dos tempos líquidos isola esse
// efeito e permite recuperar o coeficiente da pista:
//
//   compoundDiff_obs = (t_B - t_A) / (passo_B - passo_A)
//   tire_coef = (compoundDiff_obs - pneu.temp_coef) / (50 - T)
//
// Passos seguem os multiplicadores de src/lib/gpro/formulas/consumo.ts.

const COMPOUND_STEPS: Array<[RegExp, number]> = [
  [/^(xsoft|x-?soft|super\s*soft|supermacio|super\s*macio|supersoft)$/, 0],
  [/^(soft|macio)$/, 1],
  [/^(medium|medio|m[eé]dio|mid)$/, 2],
  [/^(hard|duro)$/, 3]
]

function compoundStep(label: string | null | undefined): number | null {
  const t = String(label ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, '')
    .trim()
  if (!t) return null
  for (const [re, step] of COMPOUND_STEPS) if (re.test(t)) return step
  return null
}

function supplierTempCoef(supplier: string | null | undefined, tires: Tire[]): number | null {
  const name = String(supplier ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '')
  if (!name) return null
  const tire = tires.find(
    t =>
      t.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '') ===
      name
  )
  return tire ? finite(tire.coefTemp) : null
}

type TireCoefCandidate = {
  postId: string
  driver: string | null
  supplier: string | null
  supplierTempCoef: number | null
  temperature: number
  setup: string
  compoundA: string
  compoundB: string
  stepA: number
  stepB: number
  netTimeA: number
  netTimeB: number
  deltaPerLap: number
  compoundDiffObs: number
  tireCoef: number | null
}

function collectTireCoefCandidates(
  items: RawSetup[],
  temperature: number,
  tires: Tire[]
): TireCoefCandidate[] {
  const out: TireCoefCandidate[] = []
  for (const item of items) {
    const scrape = item.data
    if (!scrape) continue
    const laps = (scrape.practice_laps ?? []).filter(
      l => finite(l.net_time_seconds) != null && compoundStep(l.tyre) != null
    )
    if (!laps.length) continue

    // Agrupa por setup: só comparamos voltas com o MESMO ajuste.
    const groups = new Map<string, SetupLap[]>()
    for (const l of laps) {
      const key = [l.front_wing, l.rear_wing, l.engine, l.brakes, l.gearbox, l.suspension].join('|')
      groups.set(key, [...(groups.get(key) ?? []), l])
    }

    for (const [key, group] of groups) {
      // Melhor volta por composto dentro do grupo.
      const byCompound = new Map<number, SetupLap>()
      for (const l of group) {
        const step = compoundStep(l.tyre)!
        const current = byCompound.get(step)
        if (!current || (finite(l.net_time_seconds) ?? Infinity) < (finite(current.net_time_seconds) ?? Infinity)) {
          byCompound.set(step, l)
        }
      }
      if (byCompound.size < 2) continue

      const supplier = scrape.tyres?.supplier ?? null
      const tempCoef = supplierTempCoef(supplier, tires)
      const entries = [...byCompound.entries()].sort((a, b) => a[0] - b[0])

      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const [stepA, lapA] = entries[i]!
          const [stepB, lapB] = entries[j]!
          const tA = finite(lapA.net_time_seconds)!
          const tB = finite(lapB.net_time_seconds)!
          const stepDiff = stepB - stepA
          if (!stepDiff) continue
          const compoundDiffObs = (tB - tA) / stepDiff
          out.push({
            postId: item.source_post_id ?? '?',
            driver: (scrape.driver?.name as string | undefined) ?? null,
            supplier,
            supplierTempCoef: tempCoef,
            temperature,
            setup: key,
            compoundA: lapA.tyre ?? '?',
            compoundB: lapB.tyre ?? '?',
            stepA,
            stepB,
            netTimeA: tA,
            netTimeB: tB,
            deltaPerLap: round(tB - tA, 3),
            compoundDiffObs: round(compoundDiffObs, 4),
            tireCoef:
              tempCoef == null ? null : round((compoundDiffObs - tempCoef) / (50 - temperature), 6)
          })
        }
      }
    }
  }
  return out
}

// ===== Relatório =====

function writeMarkdown(outPath: string, report: Record<string, unknown>) {
  const lines: string[] = []
  const r = report as {
    generated_at: string
    input: string
    track: { id: string; name: string }
    temperature: {
      value: number
      assumed: boolean
      sensitivity_per_5c: Record<string, number>
    }
    dataset: Record<string, unknown>
    parts: PartReport[]
    splits: number[]
    tire_coef: {
      candidatos: number
      valores: number[]
      observacoes: TireCoefCandidate[]
    }
    notes: string[]
  }

  lines.push(`# Calibração de setup — ${r.track.name}`)
  lines.push('')
  lines.push('Gerado por `scripts/calibrate-setup.ts`.')
  lines.push('')
  lines.push('## Base de dados')
  lines.push('')
  lines.push(`- Bundle: \`${r.input}\``)
  for (const [key, value] of Object.entries(r.dataset)) {
    lines.push(`- ${key}: ${String(value)}`)
  }
  lines.push('')
  lines.push('## Temperatura')
  lines.push('')
  lines.push(
    `- Treino: **${r.temperature.value} °C** (${r.temperature.assumed ? 'ASSUMIDA — o post do fórum não informa' : 'informada via --temp'})`
  )
  lines.push('- Clima: **seco** (os posts não informam chuva).')
  lines.push('')
  lines.push('Sensibilidade do coeficiente por erro de temperatura (±5 °C):')
  lines.push('')
  lines.push('| Peça | Deslocamento por ±5 °C |')
  lines.push('|---|---:|')
  for (const [part, value] of Object.entries(r.temperature.sensitivity_per_5c)) {
    lines.push(`| ${part} | ${value > 0 ? '+' : ''}${round(value)} |`)
  }
  lines.push('')
  lines.push('## Coeficientes por peça')
  lines.push('')
  lines.push('| Peça | n | Mediana calibrada | Mín–Máx | pistas.json atual | Δ | Dispersão LOO |')
  lines.push('|---|---:|---:|---:|---:|---:|---:|')
  for (const p of r.parts) {
    lines.push(
      `| ${p.part} | ${p.n} | ${p.n ? p.median : '—'} | ${p.n ? `${p.min} – ${p.max}` : '—'} | ` +
        `${p.current ?? '—'} | ${p.delta != null ? (p.delta > 0 ? '+' : '') + p.delta : '—'} | ${p.looMedianSpread} |`
    )
  }
  lines.push('')
  if (r.splits.length) {
    lines.push('## Split de asas (diagnóstico)')
    lines.push('')
    lines.push(
      `- Mediana do split (FWg − RWg)/2 da volta mais rápida: **${round(median(r.splits))}** ` +
        `(n=${r.splits.length}). Comparar com \`setupSplit\` da pista.`
    )
    lines.push('')
  }
  lines.push('## coefPneu (tracks.tire_coef)')
  lines.push('')
  const tire = r.tire_coef
  if (!tire.candidatos) {
    lines.push(
      'Nenhum par de voltas com o mesmo setup e compostos diferentes nas voltas de treino — ' +
        'não há como estimar o coeficiente a partir deste bundle.'
    )
  } else {
    const values = tire.valores
    lines.push(
      `${tire.candidatos} candidato(s); mediana **${values.length ? round(median(values), 6) : '—'}** ` +
        `(mín ${values.length ? round(Math.min(...values), 6) : '—'} / máx ${values.length ? round(Math.max(...values), 6) : '—'}).`
    )
    lines.push('')
    lines.push('| Post | Piloto | Fornecedor | temp_coef | Setup | Composto A | Composto B | Δ volta (s) | diff/volta/passo | tire_coef |')
    lines.push('|---|---|---|---:|---|---|---|---:|---:|---:|')
    for (const c of tire.observacoes) {
      lines.push(
        `| ${c.postId} | ${c.driver ?? '—'} | ${c.supplier ?? '—'} | ${c.supplierTempCoef ?? '—'} | ` +
          `${c.setup} | ${c.compoundA} | ${c.compoundB} | ${c.deltaPerLap} | ${c.compoundDiffObs} | ${c.tireCoef ?? '—'} |`
      )
    }
    lines.push('')
    lines.push(
      'Atenção: compara tempos líquidos da mesma sessão, mas voltas em momentos diferentes têm ' +
        'combustível e desgaste de pneu diferentes — use como estimativa, não como valor final.'
    )
  }
  lines.push('')
  lines.push('## Observações')
  lines.push('')
  for (const note of r.notes) lines.push(`- ${note}`)
  lines.push('')
  lines.push('## Observações por post')
  lines.push('')
  lines.push('| Post | Piloto | Origem | T (°C) | DT | Asas | Motor | Freios | Câmbio | Suspensão |')
  lines.push('|---|---|---|---:|---|---:|---:|---:|---:|---:|')
  for (const o of report.observations as Array<Record<string, unknown>>) {
    const implied = o.implied as Partial<Record<PartKey, number>>
    const cell = (k: PartKey) => (implied[k] != null ? round(implied[k]!) : '—')
    lines.push(
      `| ${String(o.postId)} | ${String(o.driver ?? '—')} | ${String(o.source)} | ` +
        `${String(o.temperature ?? '—')} | ${o.technical_director ? 'sim' : '—'} | ` +
        `${cell('wing')} | ${cell('engine')} | ${cell('brakes')} | ${cell('gear')} | ${cell('suspension')} |`
    )
  }
  lines.push('')

  fs.writeFileSync(outPath, lines.join('\n'), 'utf8')
}

// ===== Main =====

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name)
  return i >= 0 ? process.argv[i + 1] : undefined
}

function temps(flag: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] !== flag) continue
    const raw = process.argv[i + 1]
    if (!raw) continue
    const [track, value] = raw.split('=')
    const n = Number(value)
    if (track && Number.isFinite(n)) out[track.trim().toLowerCase()] = n
  }
  return out
}

function main() {
  const inputPath = arg('--input')
  if (!inputPath) {
    console.error('Uso: tsx scripts/calibrate-setup.ts --input <forum-setups.json> --track <pista> [--temp <pista>=<°C>] [--out <caminho>]')
    process.exit(1)
  }
  const trackFilter = (arg('--track') ?? '').toLowerCase()
  const outArg = arg('--out')
  const trackTemps = temps('--temp')
  const includeDt = process.argv.includes('--with-dt')

  const bundle = JSON.parse(fs.readFileSync(inputPath, 'utf8')) as Bundle
  const items = (bundle.setups ?? []).filter(item => item.data)

  // Agrupa por pista (nome do post, normalizado).
  const byTrack = new Map<string, RawSetup[]>()
  for (const item of items) {
    const name = (item.data?.metadata?.track_name ?? item.track_name ?? '').trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (trackFilter && !key.includes(trackFilter)) continue
    byTrack.set(key, [...(byTrack.get(key) ?? []), item])
  }
  if (!byTrack.size) {
    console.error('Nenhum post de setup encontrado para o filtro informado.')
    process.exit(1)
  }

  const pistas = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'pistas.json'), 'utf8')
  ) as Pista[]
  const tires = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'data', 'pneus.json'), 'utf8')
  ) as Tire[]

  const stamp = new Date().toISOString()
  const summary: Array<Record<string, unknown>> = []

  for (const [key, trackItems] of byTrack) {
    const pista = pistas.find(p => p.id === key || p.nome.toLowerCase() === key) ?? null
    const trackName = pista?.nome ?? trackItems[0]?.data?.metadata?.track_name ?? key
    const tempValue = trackTemps[key] ?? 20
    const assumed = trackTemps[key] == null

    const { observations, skipped } = collectObservations(trackItems, tempValue, includeDt)
    const parts = aggregate(observations, pista)
    const splits = observations.map(o => o.split).filter((v): v is number => v != null)
    const tireCandidates = collectTireCoefCandidates(trackItems, tempValue, tires)

    const deduped = new Map<string, RawSetup>()
    for (const item of trackItems) deduped.set(item.source_post_id ?? Math.random().toString(), item)

    const notes: string[] = []
    if (assumed) {
      notes.push(
        `Temperatura assumida em ${tempValue} °C: os posts do fórum não informam a temperatura do ar. ` +
          'Rode com --temp <pista>=<°C> usando a temperatura da sessão para um coeficiente confiável.'
      )
    }
    const otherSkipped = skipped.filter(s => s.reason !== 'DT contratado')
    if (otherSkipped.length) {
      notes.push(
        `${otherSkipped.length} post(s) sem uso: ` +
          otherSkipped.map(s => `${s.postId} (${s.reason})`).join(', ') + '.'
      )
    }
    const censoredCount = observations.reduce((acc, o) => acc + o.censored.length, 0)
    if (censoredCount) {
      notes.push(
        `${censoredCount} valor(es) de peça censurado(s) pelo clamp 0–999 e descartados da calibração.`
      )
    }
    notes.push(
      'Clima tratado como seco; posts com chuva contaminariam os coeficientes (não são identificados no post).'
    )
    const dtSkipped = skipped.filter(s => s.reason === 'DT contratado').length
    if (dtSkipped) {
      notes.push(
        `${dtSkipped} post(s) descartados por terem diretor técnico contratado: o ajuste calculado da ferramenta do post embute o ZS do DT por peça e a fórmula de setup do app não tem termo de DT (--with-dt os inclui).`
      )
    }
    notes.push(
      'Ajuste observado sempre das voltas de treino (ajuste calculado da ferramenta do post; na falta, a volta mais rápida). O setup de corrida/Q1/Q2 é ignorado.'
    )
    notes.push(
      'Origem do ajuste: "calculated" = ajuste calculado da ferramenta do post (resumo das voltas de treino); "fastest-lap" = volta de treino mais rápida (posts sem ajuste calculado).'
    )

    const outBase = outArg ?? `dumps/CALIBRACAO-SETUP-${trackName.replace(/\s+/g, '-').toUpperCase()}`
    const jsonPath = `${outBase}.json`
    const mdPath = `${outBase}.md`

    const report = {
      generated_at: stamp,
      input: inputPath,
      track: { id: pista?.id ?? key, name: trackName },
      temperature: {
        value: tempValue,
        assumed,
        sensitivity_per_5c: Object.fromEntries(
          PARTS.map(p => [p.label, round(p.climaCoefSeco * 5)])
        )
      },
      dataset: {
        posts: deduped.size,
        observacoes: observations.length,
        posts_com_dt: observations.filter(o => o.hasTechnicalDirector).length,
        seasons: [...new Set(observations.map(o => o.season).filter(v => v != null))].join(', ') || '—',
        grupos: [...new Set(observations.map(o => o.group).filter(Boolean))].join(', ') || '—',
        formatos: [...new Set(trackItems.map(i => i.data?.format).filter(Boolean))].join(', ') || '—'
      },
      parts,
      splits,
      tire_coef: {
        candidatos: tireCandidates.length,
        valores: tireCandidates.map(c => c.tireCoef).filter((v): v is number => v != null),
        observacoes: tireCandidates
      },
      notes,
      observations: observations.map(o => ({
        postId: o.postId,
        driver: o.driver,
        season: o.season,
        race_number: o.raceNumber,
        source: o.source,
        temperature: o.temperature,
        technical_director: o.hasTechnicalDirector,
        observed: o.parts,
        implied: Object.fromEntries(
          Object.entries(o.implied).map(([k, v]) => [k, round(v as number)])
        ),
        censored: o.censored,
        split: o.split
      }))
    }

    fs.mkdirSync(path.dirname(jsonPath), { recursive: true })
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8')
    writeMarkdown(mdPath, report)

    console.log(`\n=== ${trackName} ===`)
    console.log(
      `posts: ${deduped.size} · observações: ${observations.length} · ` +
        `treino: ${tempValue} °C${assumed ? ' (assumida)' : ''}`
    )
    for (const p of parts) {
      console.log(
        `  ${p.part.padEnd(10)} n=${String(p.n).padStart(2)} mediana=${String(p.median).padStart(7)} atual=${String(p.current ?? '—').padStart(7)} Δ=${String(p.delta ?? '—').padStart(7)}`
      )
    }
    console.log(`relatório: ${mdPath}`)
    console.log(`json:      ${jsonPath}`)

    summary.push({ track: trackName, parts, temperature: tempValue })
  }

  console.log(`\nConcluído (${summary.length} pista(s)).`)
}

main()