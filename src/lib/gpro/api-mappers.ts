import type {
  GproCarResponse,
  GproTrackProfileResponse,
  GproDriverResponse,
  GproTDProfileResponse,
  GproPracticeLap,
  GproPracticeLapComment,
  GproPracticeResponse,
  GproPracticeSetupValue,
  GproRaceSetupResponse,
  GproTestingResponse,
  GproTestingStint,
  GproTestingStintComment,
  GproWeather
} from './api'
import { decodeHtmlEntities } from '@/lib/utils'

type Weather = 'seco' | 'chuva'

function toNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const normalized = String(value).replace(',', '.').trim()
  if (!normalized) return null
  const n = Number(normalized)
  return Number.isFinite(n) ? n : null
}

function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value !== null && value !== undefined) out[key] = value
  }
  return out as Partial<T>
}

export function normalizeWeather(value: unknown): Weather | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim().toLowerCase()
  if (!text) return null
  return /rain|chuva|storm|thunder|drizzle|shower/.test(text) ? 'chuva' : 'seco'
}

const CAR_FIELD_MAP = {
  chassis: ['lvlChassis', 'usaChassis'],
  engine: ['lvlEngine', 'usaEngine'],
  front_wing: ['lvlFWing', 'usaFWing'],
  rear_wing: ['lvlRWing', 'usaRWing'],
  underbody: ['lvlUnderbody', 'usaUnderbody'],
  sidepods: ['lvlSidepods', 'usaSidepods'],
  radiator: ['lvlCooling', 'usaCooling'],
  gearbox: ['lvlGear', 'usaGear'],
  brakes: ['lvlBrakes', 'usaBrakes'],
  suspension: ['lvlSusp', 'usaSusp'],
  electronics: ['lvlElectronics', 'usaElectronics']
} as const

export function mapGproCar(car: GproCarResponse): {
  car: Record<string, unknown>
  pha: { p: number | null; h: number | null; a: number | null }
} {
  const mapped: Record<string, unknown> = {}

  for (const [part, [lvlKey, wearKey]] of Object.entries(CAR_FIELD_MAP)) {
    const lvl = toNum(car[lvlKey as keyof GproCarResponse])
    const wear = toNum(car[wearKey as keyof GproCarResponse])
    if (lvl !== null) mapped[`${part}_lvl`] = lvl
    if (wear !== null) mapped[`${part}_wear`] = wear
  }

  return {
    car: compact(mapped),
    // PHA dos testes = pontos ganhos em testes (testXPoints).
    // NÃO usar carPower/carHandl/carAccel: é o PHA total do carro e a página
    // de Desgaste já soma calculatePHA(níveis) + estes pontos (dupla contagem).
    pha: {
      p: toNum(car.testPowerPoints),
      h: toNum(car.testHandlPoints),
      a: toNum(car.testAccelPoints)
    }
  }
}

export function isGproDriverUnemployed(dri: GproDriverResponse): boolean {
  const name = String(dri.driName ?? '').trim()
  if (!name) return true
  return /unemploy/i.test(name)
}

export function mapGproDriver(dri: GproDriverResponse): Record<string, unknown> {
  const fullName = String(dri.driName ?? '').trim()
  const nameParts = fullName.split(/\s+/).filter(Boolean)
  const firstName = nameParts[0] ?? null
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : null

  const mapped = {
    first_name: firstName,
    last_name: lastName,
    country: dri.natCode ? String(dri.natCode).toUpperCase() : null,
    concentration: toNum(dri.concentration),
    talent: toNum(dri.talent),
    aggression: toNum(dri.aggressiveness),
    experience: toNum(dri.experience),
    technical_knowledge: toNum(dri.techInsight),
    endurance: toNum(dri.stamina),
    charisma: toNum(dri.charisma),
    motivation: toNum(dri.motivation),
    reputation: toNum(dri.reputation),
    weight_kg: toNum(dri.weight),
    age: toNum(dri.age),
    total: toNum(dri.overall)
  }

  return compact(mapped)
}

/** DT não contratado: API devolve `tdName` vazio ou "Unknown technical director". */
export function isGproTDUnemployed(td: GproTDProfileResponse): boolean {
  const name = String(td.tdName ?? '').trim()
  if (!name) return true
  return /unknown technical director/i.test(name)
}

/** Mapeia a resposta do TDProfile para as colunas da tabela technical_directors. */
export function mapGproTD(td: GproTDProfileResponse): Record<string, unknown> {
  const fullName = String(td.tdName ?? '').trim()
  const nameParts = fullName.split(/\s+/).filter(Boolean)
  const firstName = nameParts[0] ?? null
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : null

  const mapped = {
    first_name: firstName,
    last_name: lastName,
    country: td.natCode ? String(td.natCode).toUpperCase() : null,
    overall: toNum(td.overall),
    leadership: toNum(td.leadership),
    mechanics: toNum(td.mechanics),
    electronics: toNum(td.electronics),
    aerodynamics: toNum(td.aerodynamics),
    experience: toNum(td.experience),
    pit_coord: toNum(td.pitCoord),
    motivation: toNum(td.motivation),
    age: toNum(td.age),
    salary: toNum(td.salary),
    races_left: toNum(td.racesLeft)
  }

  return compact(mapped)
}

const RACE_SLOTS = [
  ['raceQ1', '00_30'],
  ['raceQ2', '30_60'],
  ['raceQ3', '60_90'],
  ['raceQ4', '90_120']
] as const

function hasAnyRainProbability(weather: GproWeather): boolean {
  for (const [prefix] of RACE_SLOTS) {
    const low = toNum(weather[`${prefix}RainPLow` as keyof GproWeather])
    const high = toNum(weather[`${prefix}RainPHigh` as keyof GproWeather])
    if ((low ?? 0) > 0 || (high ?? 0) > 0) return true
  }
  return false
}

export function mapGproWeather(source: GproPracticeResponse | null | undefined): Record<string, unknown> {
  const weather = source?.weather
  if (!weather) return {}

  const out: Record<string, unknown> = {}

  const q1Temp = toNum(weather.q1Temp)
  if (q1Temp !== null) out.q1_temp = q1Temp

  const q2Temp = toNum(weather.q2Temp)
  if (q2Temp !== null) out.q2_temp = q2Temp

  const q1Weather = normalizeWeather(weather.q1Weather)
  if (q1Weather) out.q1_weather = q1Weather

  const q2Weather = normalizeWeather(weather.q2Weather)
  if (q2Weather) out.q2_weather = q2Weather

  for (const [prefix, slot] of RACE_SLOTS) {
    const low = toNum(weather[`${prefix}TempLow` as keyof GproWeather])
    const high = toNum(weather[`${prefix}TempHigh` as keyof GproWeather])
    if (low !== null) out[`race_temp_${slot}_min`] = low
    if (high !== null) out[`race_temp_${slot}_max`] = high
  }

  const firstLow = toNum(weather.raceQ1TempLow)
  const firstHigh = toNum(weather.raceQ1TempHigh)
  if (firstLow !== null && firstHigh !== null) {
    out.race_temp = (firstLow + firstHigh) / 2
  } else if (firstLow !== null) {
    out.race_temp = firstLow
  } else if (firstHigh !== null) {
    out.race_temp = firstHigh
  }

  for (const [q, prefix] of [
    ['q1', 'raceQ1RainP'],
    ['q2', 'raceQ2RainP'],
    ['q3', 'raceQ3RainP'],
    ['q4', 'raceQ4RainP']
  ] as const) {
    const low = toNum(weather[`${prefix}Low` as keyof GproWeather])
    const high = toNum(weather[`${prefix}High` as keyof GproWeather])
    if (low !== null) out[`race_rain_${q}_low`] = low
    if (high !== null) out[`race_rain_${q}_high`] = high
  }

  const raceRain = hasAnyRainProbability(weather)
  if (raceRain) {
    out.race_weather = 'chuva'
  } else {
    const firstHasRainData =
      toNum(weather.raceQ1RainPLow) !== null || toNum(weather.raceQ1RainPHigh) !== null
    if (firstHasRainData) out.race_weather = 'seco'
  }

  // Médias acumuladas de temperatura da corrida. Cada janela de 30 min vale a
  // média da sua faixa (min+max)/2; a acumulada até 90 min usa as três primeiras
  // janelas (00–30, 30–60, 60–90) e a até 120 min usa as quatro.
  const slotTemps: (number | null)[] = RACE_SLOTS.map(([prefix]) => {
    const low = toNum(weather[`${prefix}TempLow` as keyof GproWeather])
    const high = toNum(weather[`${prefix}TempHigh` as keyof GproWeather])
    if (low !== null && high !== null) return (low + high) / 2
    return low ?? high
  })

  const firstThree = slotTemps.slice(0, 3).filter((v): v is number => v !== null)
  if (firstThree.length > 0) {
    out.avg_temp_until_90 =
      firstThree.reduce((sum, v) => sum + v, 0) / firstThree.length
  }

  const allFour = slotTemps.filter((v): v is number => v !== null)
  if (allFour.length > 0) {
    out.avg_temp_until_120 =
      allFour.reduce((sum, v) => sum + v, 0) / allFour.length
  }

  return compact(out)
}

export function mapGproTesting(testing: GproTestingResponse | null | undefined): Record<string, unknown> {
  if (!testing) return {}
  const temp = toNum(testing.temp)
  const weather = normalizeWeather(testing.weather)
  return compact({
    test_temp: temp,
    test_weather: weather
  })
}

/**
 * Formata um comentário do piloto (`driComments`, presente em Practice e Testing):
 *  - decodifica entidades HTML (`ader&#234;ncia` → `aderência`);
 *  - prefixa o nome da peça (`"Asas: Estou perdendo..."`), o mesmo formato das
 *    frases de referência do planner de treinos (COMMENT_TEXTS) — sem o prefixo
 *    o casamento texto→peça/satisfação não funciona;
 *  - não duplica o prefixo quando o texto já o contém;
 *  - devolve "" quando não há texto (comentário vazio é descartado).
 */
function formatDriComment(
  comment: GproPracticeLapComment | GproTestingStintComment | null | undefined
): string {
  if (!comment || typeof comment !== 'object') return ''
  const text = decodeHtmlEntities(comment.text).trim()
  if (!text) return ''
  const part = decodeHtmlEntities(comment.part).trim()
  if (!part) return text
  if (text.toLowerCase().startsWith(part.toLowerCase())) return text
  return `${part}: ${text}`
}

/** Linha de stint de teste pronta para exibição na tabela. */
export type TestingStintRow = {
  idx: number
  lapsDone: string
  bestLapTime: string
  meanLapTime: string
  tyre: string
  fw: number | null
  rw: number | null
  engine: number | null
  brakes: number | null
  gear: number | null
  susp: number | null
  fuel: string
  fuelLeft: string
  tyreCond: string
  feedback: string[]
}

/**
 * Converte os stints de teste do endpoint Testing (`stintsDone`) para linhas
 * exibíveis. Os tempos já vêm como string no formato GPRO ("1:36.005") e são
 * mantidos como estão (apenas exibição). O feedback (driComments) é decodificado
 * e prefixado com o nome da peça (`formatDriComment`).
 */
export function mapGproTestingStints(
  stintsDone: GproTestingStint[] | null | undefined
): TestingStintRow[] {
  if (!Array.isArray(stintsDone)) return []

  return stintsDone.map((stint, index) => {
    const idx = toNum(stint.idx)
    const feedback = Array.isArray(stint.driComments)
      ? stint.driComments.map(c => formatDriComment(c)).filter(Boolean)
      : []

    return {
      idx: idx !== null ? Math.trunc(idx) : index + 1,
      lapsDone: typeof stint.lapsDone === 'string' ? stint.lapsDone : '',
      bestLapTime: typeof stint.bestLapTime === 'string' ? stint.bestLapTime : '',
      meanLapTime: typeof stint.meanLapTime === 'string' ? stint.meanLapTime : '',
      tyre: typeof stint.setTyres === 'string' ? stint.setTyres : '',
      fw: setupValue(stint.setFWing),
      rw: setupValue(stint.setRWing),
      engine: setupValue(stint.setEngine),
      brakes: setupValue(stint.setBrakes),
      gear: setupValue(stint.setGear),
      susp: setupValue(stint.setSusp),
      fuel: stint.setFuel != null ? String(stint.setFuel) : '',
      fuelLeft: stint.fuelLeft != null ? String(stint.fuelLeft) : '',
      tyreCond: stint.tyreCond != null ? String(stint.tyreCond) : '',
      feedback
    }
  })
}

/**
 * Extrai níveis e desgaste das peças do carro a partir da resposta do Testing
 * (mesmas chaves `lvl`/`usa` do UpdateCar). Retorna o record no formato da
 * tabela `cars` (ex.: `chassis_lvl`, `chassis_wear`).
 */
export function mapGproTestingCarWear(
  testing: GproTestingResponse | null | undefined
): Record<string, unknown> {
  if (!testing) return {}
  const mapped: Record<string, unknown> = {}
  for (const [part, [lvlKey, wearKey]] of Object.entries(CAR_FIELD_MAP)) {
    const lvl = toNum((testing as Record<string, unknown>)[lvlKey])
    const wear = toNum((testing as Record<string, unknown>)[wearKey])
    if (lvl !== null) mapped[`${part}_lvl`] = lvl
    if (wear !== null) mapped[`${part}_wear`] = wear
  }
  return compact(mapped)
}

/** Extrai o valor numérico de um campo de setup da volta (objeto {value} ou primitivo). */
function setupValue(value: GproPracticeSetupValue | string | number | undefined): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'object') return toNum(value.value)
  return toNum(value)
}

/**
 * Converte tempo de volta da API para segundos decimais.
 * A API devolve "M:SS.mmm" (ex.: "1:58.794"); o planner trabalha em segundos
 * (ex.: 118.794). Aceita também número/decimal simples como fallback.
 */
function parseLapTime(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const text = String(value).trim()
  const match = text.match(/^(\d+):(\d{1,2}(?:[.,]\d+)?)$/)
  if (match) {
    const minutes = Number(match[1])
    const seconds = Number(match[2].replace(',', '.'))
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return null
    return minutes * 60 + seconds
  }
  return toNum(text)
}

/** Setup usado na volta do Q1 (endpoint Practice → q1LapData). */
export type GproQ1Setup = {
  fw: number
  rw: number
  engine: number
  brakes: number
  gear: number
  susp: number
}

/**
 * Extrai o setup usado na volta do Q1 de `Practice.q1LapData`. Retorna null
 * enquanto o Q1 não foi feito (ou se algum valor estiver ausente). A API usa
 * `setEng`/`setBra` (e não setEngine/setBrakes) nesse objeto.
 */
export function mapGproQ1Setup(q1LapData: unknown): GproQ1Setup | null {
  if (!q1LapData || typeof q1LapData !== 'object') return null
  const d = q1LapData as Record<string, unknown>
  const fw = toNum(d.setFWing)
  const rw = toNum(d.setRWing)
  const engine = toNum(d.setEng ?? d.setEngine)
  const brakes = toNum(d.setBra ?? d.setBrakes)
  const gear = toNum(d.setGear)
  const susp = toNum(d.setSusp)
  if (
    fw === null ||
    rw === null ||
    engine === null ||
    brakes === null ||
    gear === null ||
    susp === null
  ) {
    return null
  }
  return { fw, rw, engine, brakes, gear, susp }
}

/**
 * Converte as voltas de treino do endpoint Practice (`lapsDone`) para o formato
 * que a página de Qualys lê de `race_data.practice_laps` (`lap_1`..`lap_N`).
 *
 * Colunas: Tempo (lap_time), Erro (driver_error/misTime), Líquido (net_time),
 * AsD/AsT/Mot/Fre/Câm/Sus (fw/rw/engine/brakes/gear/susp), Pneus (tyre_name)
 * e Feedback (comment/comments a partir de driComments — com entidades HTML
 * decodificadas e o nome da peça prefixado, ver `formatDriComment`).
 */
export function mapGproPracticeLaps(
  lapsDone: GproPracticeLap[] | null | undefined
): Record<string, unknown> {
  if (!Array.isArray(lapsDone) || lapsDone.length === 0) return {}

  const out: Record<string, unknown> = {}
  lapsDone.forEach((lap, index) => {
    const idx = toNum(lap.idx)
    const lapNumber = idx !== null && idx > 0 ? Math.trunc(idx) : index + 1

    const comments = Array.isArray(lap.driComments)
      ? lap.driComments.map(c => formatDriComment(c)).filter(Boolean)
      : []

    out[`lap_${lapNumber}`] = {
      lap_time: parseLapTime(lap.lapTime) ?? 0,
      driver_error: parseLapTime(lap.misTime) ?? 0,
      net_time: parseLapTime(lap.netTime) ?? 0,
      fw: setupValue(lap.setFWing) ?? 0,
      rw: setupValue(lap.setRWing) ?? 0,
      engine: setupValue(lap.setEngine) ?? 0,
      brakes: setupValue(lap.setBrakes) ?? 0,
      gear: setupValue(lap.setGear) ?? 0,
      susp: setupValue(lap.setSusp) ?? 0,
      tyre_name: typeof lap.setTyres === 'string' ? lap.setTyres : '',
      comment: comments[0] ?? '',
      comments
    }
  })

  return out
}

function toStr(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text ? text : null
}

/**
 * Mapeia a resposta do endpoint RaceSetup para as colunas da tabela race_setups.
 * Retorna todas as colunas (null quando ausente) para que o upsert reflita o
 * estado atual do setup no GPRO.
 */
export function mapGproSetup(setup: GproRaceSetupResponse): Record<string, unknown> {
  return {
    set_fw_wing: toNum(setup.setFWing),
    set_rw_wing: toNum(setup.setRWing),
    set_engine: toNum(setup.setEngine),
    set_brakes: toNum(setup.setBrakes),
    set_gear: toNum(setup.setGear),
    set_susp: toNum(setup.setSusp),
    start_fuel: toNum(setup.startFuel),
    fuel_stop_1: toNum(setup.fuelStop1),
    fuel_stop_2: toNum(setup.fuelStop2),
    fuel_stop_3: toNum(setup.fuelStop3),
    fuel_stop_4: toNum(setup.fuelStop4),
    fuel_stop_5: toNum(setup.fuelStop5),
    start_tyres: toStr(setup.startTyres),
    dry_tyres: toStr(setup.dryTyres),
    dry_tyre_choice: toStr(setup.dryTyreChoice),
    wet_tyres: toStr(setup.wetTyres),
    wait_pit_start_rain: toNum(setup.waitPitStartRain),
    wait_pit_stop_rain: toNum(setup.waitPitStopRain),
    dri_energy: toNum(setup.driEnergy),
    risk_overtake: toNum(setup.riskOvertake),
    risk_block: toNum(setup.riskBlock),
    risk_clear_dry: toNum(setup.riskClearDry),
    risk_clear_wet: toNum(setup.riskClearWet),
    risk_tech_prob: toNum(setup.riskTechProb),
    start_risk: toStr(setup.startRisk),
    boost_lap_1: toNum(setup.boostLap1),
    boost_lap_2: toNum(setup.boostLap2),
    boost_lap_3: toNum(setup.boostLap3),
    team_mate_to_let: toStr(setup.teamMateToLet),
    pit_on_tech_prob: toStr(setup.pitOnTechProb)
  }
}


const TRACK_REC_DIVISIONS = [
  { division: 'allGroups', prefix: 'allGroups' },
  { division: 'mas', prefix: 'mas' },
  { division: 'pro', prefix: 'pro' },
  { division: 'ama', prefix: 'ama' },
  { division: 'roo', prefix: 'roo' }
] as const

function pickDiv(
  obj: Record<string, unknown> | undefined | null,
  prefix: string,
  field: string
): string | null {
  if (!obj) return null
  const v = obj[`${prefix}${field}`]
  if (v === null || v === undefined) return null
  const text = String(v).trim()
  return text || null
}

/** Converte qualRecord/raceRecord do TrackProfile em linhas para track_records. */
export function mapGproTrackRecords(track: GproTrackProfileResponse): Array<{
  kind: 'qualy' | 'race'
  division: string
  lapTime: string | null
  recordHolder: string | null
  country: string | null
  seasonRace: string | null
  date: string | null
}> {
  const rows: ReturnType<typeof mapGproTrackRecords> = []
  const sources: Array<{ kind: 'qualy' | 'race'; record: typeof track.qualRecord }> = [
    { kind: 'qualy', record: track.qualRecord },
    { kind: 'race', record: track.raceRecord }
  ]
  for (const { kind, record } of sources) {
    if (!record) continue
    const obj = record as unknown as Record<string, unknown>
    for (const { division, prefix } of TRACK_REC_DIVISIONS) {
      const lapTime = pickDiv(obj, prefix, 'LapTime')
      const holder = pickDiv(obj, prefix, 'Name')
      if (!lapTime && !holder) continue
      rows.push({
        kind,
        division,
        lapTime,
        recordHolder: holder,
        country: pickDiv(obj, prefix, 'Country'),
        seasonRace: pickDiv(obj, prefix, 'SR'),
        date: pickDiv(obj, prefix, 'Date')
      })
    }
  }
  return rows
}
