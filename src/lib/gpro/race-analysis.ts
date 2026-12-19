// ===== Telemetria da corrida (endpoint RaceAnalysis) =====
//
// Converte a resposta do endpoint `RaceAnalysis` da API do GPRO no MESMO formato
// `race_analysis` que a antiga extensão coletora produzia (e que a tela
// /telemetrias + computeTelemetry já consomem). Antes esses dados vinham de
// raspagem do HTML RaceAnalysis.asp; agora vêm da API, sem raspar nada.
//
// Estrutura de destino (compatível com a extensão antiga):
//   meta, track, qualifying, setups, risks, energy, tyre_supplier,
//   car_characteristic, car, driver, race.{positions,fuel,overtakes,laps,
//   pit_stops,stints}
//
// A API devolve textos com entidades HTML (ex.: "Sem combust&#237;vel", mesmo
// com lang=br) e o clima da volta em inglês (o site traduz na renderização; a
// extensão antiga capturava o HTML já traduzido). Este mapper decodifica as
// entidades e traduz o clima para o português, mantendo o formato antigo.

import { decodeHtmlEntities } from '@/lib/utils'

/** Peça do carro no RaceAnalysis: nível + desgaste início/fim. */
export type GproRacePart = {
  lvl?: number | string
  startWear?: number | string
  finishWear?: number | string
}

export type GproRaceAnalysisLap = {
  idx?: number | string
  lapTime?: string
  boostLap?: number | string
  pos?: number | string
  tyres?: string
  weather?: string
  temp?: number | string
  hum?: number | string
  events?: Array<{ event?: string; eventColor?: string }>
  eventsCount?: number | string
}

export type GproRaceAnalysisPit = {
  idx?: number | string
  lap?: number | string
  reason?: string
  tyreCond?: number | string
  fuelLeft?: number | string
  refilledTo?: number | string
  pitTime?: string
}

/** Resposta do endpoint RaceAnalysis (só os campos que usamos). */
export type GproRaceAnalysisResponse = {
  selSeasonNb?: string | number
  selRaceNb?: string | number
  group?: string
  trackName?: string
  trackId?: string | number
  trackNatCode?: string
  trackCountry?: string
  q1Time?: string
  q1Pos?: string | number
  q2Time?: string
  q2Pos?: string | number
  setupsUsed?: Array<{
    session?: string
    setFWing?: string
    setRWing?: string
    setEng?: string
    setBra?: string
    setGear?: string
    setSusp?: string
    setTyres?: string
  }>
  q1Risk?: string
  q2Risk?: string
  startRisk?: string
  overtakeRisk?: string | number
  defendRisk?: string | number
  clearDryRisk?: string | number
  clearWetRisk?: string | number
  problemRisk?: string | number
  driver?: Record<string, string | number>
  driverChanges?: Record<string, string | number>
  q1Energy?: { from?: number; to?: number }
  q2Energy?: { from?: number; to?: number }
  raceEnergy?: { from?: number; to?: number }
  carPower?: number
  carHandl?: number
  carAccel?: number
  tyreSupplier?: {
    name?: string
    peakTemp?: number
    dryPerf?: number
    wetPerf?: number
    durability?: number
    warmup?: number
  }
  startFuel?: number
  finishTyres?: number
  finishFuel?: number
  otAttempts?: string | number
  overtakes?: string | number
  otAttemptsOnYou?: string | number
  overtakesOnYou?: string | number
  chassis?: GproRacePart
  engine?: GproRacePart
  FWing?: GproRacePart
  RWing?: GproRacePart
  underbody?: GproRacePart
  sidepods?: GproRacePart
  cooling?: GproRacePart
  gear?: GproRacePart
  brakes?: GproRacePart
  susp?: GproRacePart
  electronics?: GproRacePart
  laps?: GproRaceAnalysisLap[]
  pits?: GproRaceAnalysisPit[]
  problems?: Array<{ idx?: number | string; lap?: number | string; reason?: string }>
}

// ---------- Utilitários ----------

/** Converte "1:16.294" / "23.462s" / "1.389" para segundos (ou null). */
export function parseLapTimeToSeconds(text: unknown): number | null {
  if (text == null) return null
  const clean = String(text).replace(/[^\d:.]/g, '').trim()
  if (!clean) return null
  if (clean.includes(':')) {
    const [m, s] = clean.split(':')
    const minutes = Number.parseFloat(m)
    const seconds = Number.parseFloat(s)
    if (Number.isNaN(minutes) || Number.isNaN(seconds)) return null
    return Number((minutes * 60 + seconds).toFixed(3))
  }
  const value = Number.parseFloat(clean)
  return Number.isNaN(value) ? null : Number(value.toFixed(3))
}

/** Nome do pneu → código numérico (mesma regra da extensão antiga).
 *  Minúsculas primeiro: senão a caixa alta inicial era removida pelo regex
 *  abaixo e rótulos como "Chuva"/"Médio" nunca casavam ("huva", "edio"). */
export function tyreLabelToCode(label: unknown): number {
  const t = String(label ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  if (t.includes('super macio')) return 1
  if (t.includes('macio')) return 2
  if (t.includes('medio')) return 3
  if (t.includes('duro')) return 4
  if (t.includes('chuva')) return 6
  return 0
}

/** Valor mais frequente de uma lista (ignora null/''). */
function mostCommonValue<T>(values: Array<T | null | undefined>): T | null {
  const filtered = values.filter((v): v is T => v != null && v !== '')
  if (!filtered.length) return null
  const counts = new Map<string, { value: T; count: number }>()
  let best: { value: T; count: number } | null = null
  for (const value of filtered) {
    const key = String(value)
    const entry = counts.get(key) ?? { value, count: 0 }
    entry.count += 1
    counts.set(key, entry)
    if (!best || entry.count > best.count) best = entry
  }
  return best?.value ?? null
}

function average(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => v != null && Number.isFinite(v))
  if (!valid.length) return null
  return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(3))
}

function toInt(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(String(value).replace(/[^\d-]/g, ''))
  return Number.isFinite(n) ? n : null
}

/** "Kyalami (South Africa)" → "Kyalami" (casa com tracks.name do app). */
function cleanTrackName(value: unknown): string {
  return decodeHtmlEntities(value).split('(')[0].trim()
}

/** Texto da API com entidades HTML decodificadas; ausente/vazio → null. */
function decodeText(value: unknown): string | null {
  if (value == null) return null
  const text = decodeHtmlEntities(value).trim()
  return text || null
}

// ---------- Clima ----------

// O clima da volta vem em inglês da API ("Sunny", "Rain", ...); o site do GPRO
// traduz só na renderização e a extensão antiga capturava o HTML já traduzido.
// Mapa fechado com as condições do jogo — valor desconhecido passa direto.
const WEATHER_PT: Record<string, string> = {
  sunny: 'Ensolarado',
  'partly cloudy': 'Parcialmente nublado',
  cloudy: 'Nublado',
  overcast: 'Muito nublado',
  rain: 'Chuva'
}

function normalizeWeatherText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Clima da volta em português: "Rain" → "Chuva", "Overcast" → "Muito nublado".
 *  Já em português (ou valor fora do mapa) permanece como está. */
function translateWeather(value: unknown): string {
  const text = decodeHtmlEntities(value).trim()
  if (!text) return ''
  return WEATHER_PT[normalizeWeatherText(text)] ?? text
}

// ---------- Tipos do objeto de telemetria (formato da extensão antiga) ----------

export type TelemetryLap = {
  lap: number
  time_text: string | null
  time_seconds: number | null
  position: number | null
  tyre: string
  tyre_code: number
  tyre_worn: boolean
  weather: string
  weather_is_rain: boolean
  temp_c: number | null
  humidity_percent: number | null
  event: string | null
  event_pit: boolean
  // 0 = volta normal; 1/2/3 = qual das voltas de boost da corrida (API v2).
  boost_lap: number | null
}

export type TelemetryPitStop = {
  stop: number | null
  lap: number | null
  reason: string
  tyre_condition_percent: number | null
  fuel_remaining_percent: number | null
  refueled_to_liters: number | null
  pit_time_text: string
  pit_time_seconds: number | null
}

export type TelemetryStint = {
  stint: number
  laps_start: number
  laps_end: number
  lap_count: number
  compound: string | null
  compound_code: number | null
  dominant_weather: string | null
  temp_avg_c: number | null
  humidity_avg_percent: number | null
  end_reason: string
  pit_lap: number | null
  pit_time_seconds: number | null
  tyre_condition_start_percent: number
  tyre_condition_end_percent: number | null
  tyre_wear_percent: number | null
  fuel_remaining_percent_at_end: number | null
  refuel_to_liters: number | null
  final_fuel_liters: number | null
  final_tyre_condition_percent: number | null
}

export type RaceAnalysisFuel = {
  initial_fuel_liters: number | null
  final_fuel_liters: number | null
  final_tyre_condition_percent: number | null
}

export type RaceAnalysisTelemetry = {
  meta: {
    season: number | null
    race_number: number | null
    track_name: string | null
    gpro_track_id: number | null
    group_name: string | null
  }
  track: { name: string | null; gpro_track_id: number | null; length_km: number | null }
  qualifying: {
    q1_time_text: string | null
    q1_seconds: number | null
    q1_position: number | null
    q2_time_text: string | null
    q2_seconds: number | null
    q2_position: number | null
  }
  setups: Record<string, unknown> | null
  risks: {
    q1_risk: string | null
    q2_risk: string | null
    start_risk: string | null
    values: {
      overtake: string | number | null
      defend: string | number | null
      clean_dry: string | number | null
      clean_wet: string | number | null
      failure: string | number | null
    }
  }
  energy: {
    q1: { before_percent: number | null; after_percent: number | null }
    q2: { before_percent: number | null; after_percent: number | null }
    race: { before_percent: number | null; after_percent: number | null }
  }
  tyre_supplier: {
    name: string | null
    peak_temp_c: number | null
    dry_performance: number | null
    wet_performance: number | null
    durability: number | null
    warmup_distance: number | null
  }
  car_characteristic: { power: number | null; handling: number | null; acceleration: number | null }
  car: {
    levels: Record<string, number | null>
    wear_start: Record<string, number | null>
    wear_end: Record<string, number | null>
  }
  driver: {
    name: string | null
    before: Record<string, number | null> | null
    delta: Record<string, number | null> | null
  }
  race: {
    positions: { start_position: number | null; finish_position: number | null }
    fuel: RaceAnalysisFuel
    overtakes: Record<string, unknown> | null
    laps: TelemetryLap[]
    pit_stops: TelemetryPitStop[]
    stints: TelemetryStint[]
  }
}

// ---------- Mapeamento de voltas e pits ----------

function mapLaps(laps: GproRaceAnalysisLap[] | undefined): TelemetryLap[] {
  return (laps ?? [])
    .map(lap => {
      const idx = toInt(lap.idx)
      if (idx == null) return null
      const timeText = lap.lapTime && lap.lapTime !== '-' ? lap.lapTime : null
      const tyre = decodeHtmlEntities(lap.tyres).trim()
      const eventNames = (lap.events ?? [])
        .map(e => decodeHtmlEntities(e.event).trim())
        .filter(Boolean)
      const event = eventNames.length ? eventNames.join(', ') : null
      const weather = translateWeather(lap.weather)
      return {
        lap: idx,
        time_text: timeText,
        time_seconds: parseLapTimeToSeconds(timeText),
        position: toInt(lap.pos),
        tyre,
        tyre_code: tyreLabelToCode(tyre),
        tyre_worn: /\(w\)/i.test(tyre),
        weather,
        weather_is_rain: /chuva|rain/i.test(weather),
        temp_c: toInt(lap.temp),
        humidity_percent: toInt(lap.hum),
        event,
        event_pit: /pit/i.test(event ?? ''),
        boost_lap: toInt(lap.boostLap)
      } satisfies TelemetryLap
    })
    .filter((lap): lap is TelemetryLap => lap != null)
}

function mapPitStops(pits: GproRaceAnalysisPit[] | undefined): TelemetryPitStop[] {
  return (pits ?? []).map((pit, i) => ({
    stop: toInt(pit.idx) ?? i + 1,
    lap: toInt(pit.lap),
    reason: decodeHtmlEntities(pit.reason).trim(),
    tyre_condition_percent: toInt(pit.tyreCond),
    fuel_remaining_percent: toInt(pit.fuelLeft),
    refueled_to_liters: toInt(pit.refilledTo),
    pit_time_text: String(pit.pitTime ?? '').trim(),
    pit_time_seconds: parseLapTimeToSeconds(pit.pitTime)
  }))
}

// ---------- Cálculo de stints (portado da extensão antiga) ----------

export function calculateStints(
  laps: TelemetryLap[],
  pitStops: TelemetryPitStop[],
  fuel: RaceAnalysisFuel
): TelemetryStint[] {
  const raceLaps = laps.filter(lap => lap.lap > 0)
  if (!raceLaps.length) return []

  const maxLap = Math.max(...raceLaps.map(lap => lap.lap))
  const sortedPits = (pitStops ?? [])
    .filter(pit => pit.lap != null && pit.lap > 0)
    .sort((a, b) => (a.lap as number) - (b.lap as number))

  const stints: TelemetryStint[] = []

  const buildStint = (
    startLap: number,
    endLap: number,
    pit: TelemetryPitStop | null,
    isFinal: boolean
  ): TelemetryStint => {
    const stintLaps = raceLaps.filter(lap => lap.lap >= startLap && lap.lap <= endLap)
    const tyreConditionEnd = pit
      ? pit.tyre_condition_percent
      : (fuel.final_tyre_condition_percent ?? null)

    return {
      stint: stints.length + 1,
      laps_start: startLap,
      laps_end: endLap,
      lap_count: endLap - startLap + 1,
      compound: mostCommonValue(stintLaps.map(lap => lap.tyre)),
      compound_code: mostCommonValue(stintLaps.map(lap => lap.tyre_code)),
      dominant_weather: mostCommonValue(stintLaps.map(lap => lap.weather)),
      temp_avg_c: average(stintLaps.map(lap => lap.temp_c)),
      humidity_avg_percent: average(stintLaps.map(lap => lap.humidity_percent)),
      end_reason: pit ? pit.reason : 'Fim da corrida',
      pit_lap: pit ? pit.lap : null,
      pit_time_seconds: pit ? pit.pit_time_seconds : null,
      tyre_condition_start_percent: 100,
      tyre_condition_end_percent: tyreConditionEnd,
      tyre_wear_percent: tyreConditionEnd != null ? 100 - tyreConditionEnd : null,
      fuel_remaining_percent_at_end: pit ? pit.fuel_remaining_percent : null,
      refuel_to_liters: pit ? pit.refueled_to_liters : null,
      final_fuel_liters: isFinal ? (fuel.final_fuel_liters ?? null) : null,
      final_tyre_condition_percent: isFinal ? (fuel.final_tyre_condition_percent ?? null) : null
    }
  }

  let currentStart = 1
  for (const pit of sortedPits) {
    const end = Math.min(pit.lap as number, maxLap)
    if (end >= currentStart) {
      stints.push(buildStint(currentStart, end, pit, false))
      currentStart = end + 1
    }
  }
  if (currentStart <= maxLap) {
    stints.push(buildStint(currentStart, maxLap, null, true))
  }
  return stints
}

// ---------- Atributos do piloto e desgaste do carro ----------

const DRIVER_ATTR_FIELDS: Array<[string, string]> = [
  ['total', 'OA'],
  ['concentration', 'con'],
  ['talent', 'tal'],
  ['aggression', 'agr'],
  ['experience', 'exp'],
  ['technical_knowledge', 'tei'],
  ['endurance', 'sta'],
  ['charisma', 'cha'],
  ['motivation', 'mot'],
  ['reputation', 'rep'],
  ['weight', 'wei']
]

function mapDriverAttrs(attrs: Record<string, string | number> | undefined) {
  if (!attrs) return null
  const out: Record<string, number | null> = {}
  for (const [field, api] of DRIVER_ATTR_FIELDS) out[field] = toInt(attrs[api])
  return out
}

/** [chave no app, campo na resposta da API] — mesma ordem do cadastro de peças. */
const CAR_PART_FIELDS: Array<[string, keyof GproRaceAnalysisResponse]> = [
  ['chassis', 'chassis'],
  ['engine', 'engine'],
  ['front_wing', 'FWing'],
  ['rear_wing', 'RWing'],
  ['underbody', 'underbody'],
  ['sidepods', 'sidepods'],
  ['radiator', 'cooling'],
  ['gearbox', 'gear'],
  ['brakes', 'brakes'],
  ['suspension', 'susp'],
  ['electronics', 'electronics']
]

function mapSetups(
  setupsUsed: GproRaceAnalysisResponse['setupsUsed']
): Record<string, unknown> | null {
  if (!setupsUsed?.length) return null
  const setups: Record<string, unknown> = {}
  for (const s of setupsUsed) {
    const session = String(s.session ?? '').toLowerCase()
    let key = session || 'race'
    if (session.includes('q1')) key = 'q1'
    else if (session.includes('q2')) key = 'q2'
    else if (session.includes('race') || session.includes('corrida')) key = 'race'
    const tyre = decodeHtmlEntities(s.setTyres).trim()
    setups[key] = {
      front_wing: toInt(s.setFWing),
      rear_wing: toInt(s.setRWing),
      engine: toInt(s.setEng),
      brakes: toInt(s.setBra),
      gearbox: toInt(s.setGear),
      suspension: toInt(s.setSusp),
      tyre,
      tyre_code: tyreLabelToCode(tyre)
    }
  }
  return Object.keys(setups).length ? setups : null
}

// ---------- Mapper principal ----------

/**
 * Converte a resposta do endpoint RaceAnalysis no objeto `race_analysis` que a
 * tela /telemetrias consome. Retorna null quando não dá pra identificar
 * temporada/corrida (ex.: resposta "não disponível" / RaceAnalysisNAResponse).
 */
export function mapRaceAnalysisTelemetry(
  response: GproRaceAnalysisResponse | null | undefined
): RaceAnalysisTelemetry | null {
  if (!response) return null

  const season = toInt(response.selSeasonNb)
  const raceNumber = toInt(response.selRaceNb)
  if (season == null || raceNumber == null) return null

  const trackName = cleanTrackName(response.trackName) || null
  const gproTrackId = toInt(response.trackId)

  const laps = mapLaps(response.laps)
  const pitStops = mapPitStops(response.pits)
  const fuel: RaceAnalysisFuel = {
    initial_fuel_liters: toInt(response.startFuel),
    final_fuel_liters: toInt(response.finishFuel),
    final_tyre_condition_percent: toInt(response.finishTyres)
  }
  const stints = calculateStints(laps, pitStops, fuel)

  const sortedLaps = [...laps].sort((a, b) => a.lap - b.lap)
  const car = {
    levels: {} as Record<string, number | null>,
    wear_start: {} as Record<string, number | null>,
    wear_end: {} as Record<string, number | null>
  }
  for (const [key, field] of CAR_PART_FIELDS) {
    const part = response[field] as GproRacePart | undefined
    car.levels[key] = part ? toInt(part.lvl) : null
    car.wear_start[key] = part ? toInt(part.startWear) : null
    car.wear_end[key] = part ? toInt(part.finishWear) : null
  }

  const energy = (e?: { from?: number; to?: number }) => ({
    before_percent: e?.from ?? null,
    after_percent: e?.to ?? null
  })

  return {
    meta: {
      season,
      race_number: raceNumber,
      track_name: trackName,
      gpro_track_id: gproTrackId,
      group_name: decodeText(response.group)
    },
    track: { name: trackName, gpro_track_id: gproTrackId, length_km: null },
    qualifying: {
      q1_time_text: response.q1Time ?? null,
      q1_seconds: parseLapTimeToSeconds(response.q1Time),
      q1_position: toInt(response.q1Pos),
      q2_time_text: response.q2Time ?? null,
      q2_seconds: parseLapTimeToSeconds(response.q2Time),
      q2_position: toInt(response.q2Pos)
    },
    setups: mapSetups(response.setupsUsed),
    risks: {
      q1_risk: decodeText(response.q1Risk),
      q2_risk: decodeText(response.q2Risk),
      start_risk: decodeText(response.startRisk),
      values: {
        overtake: response.overtakeRisk ?? null,
        defend: response.defendRisk ?? null,
        clean_dry: response.clearDryRisk ?? null,
        clean_wet: response.clearWetRisk ?? null,
        failure: response.problemRisk ?? null
      }
    },
    energy: {
      q1: energy(response.q1Energy),
      q2: energy(response.q2Energy),
      race: energy(response.raceEnergy)
    },
    tyre_supplier: {
      name: decodeText(response.tyreSupplier?.name),
      peak_temp_c: response.tyreSupplier?.peakTemp ?? null,
      dry_performance: response.tyreSupplier?.dryPerf ?? null,
      wet_performance: response.tyreSupplier?.wetPerf ?? null,
      durability: response.tyreSupplier?.durability ?? null,
      warmup_distance: response.tyreSupplier?.warmup ?? null
    },
    car_characteristic: {
      power: response.carPower ?? null,
      handling: response.carHandl ?? null,
      acceleration: response.carAccel ?? null
    },
    car,
    driver: {
      name: decodeText(response.driver?.name),
      before: mapDriverAttrs(response.driver),
      delta: mapDriverAttrs(response.driverChanges)
    },
    race: {
      positions: {
        start_position: sortedLaps.length ? sortedLaps[0].position : null,
        finish_position: sortedLaps.length
          ? sortedLaps[sortedLaps.length - 1].position
          : null
      },
      fuel,
      overtakes: {
        initiated: {
          blocked: toInt(response.otAttempts),
          success: toInt(response.overtakes)
        },
        received: {
          blocked: toInt(response.otAttemptsOnYou),
          success: toInt(response.overtakesOnYou)
        }
      },
      laps,
      pit_stops: pitStops,
      stints
    }
  }
}