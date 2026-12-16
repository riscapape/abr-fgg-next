import type {
  GproCarResponse,
  GproDriverResponse,
  GproPracticeResponse,
  GproTestingResponse,
  GproWeather
} from './api'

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
    pha: {
      p: toNum(car.carPower),
      h: toNum(car.carHandl),
      a: toNum(car.carAccel)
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

  const raceRain = hasAnyRainProbability(weather)
  if (raceRain) {
    out.race_weather = 'chuva'
  } else {
    const firstHasRainData =
      toNum(weather.raceQ1RainPLow) !== null || toNum(weather.raceQ1RainPHigh) !== null
    if (firstHasRainData) out.race_weather = 'seco'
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
