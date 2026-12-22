import { z } from 'zod'
import { gproSchemas, raceSetupResponseSchema } from './schemas'

const DEFAULT_BASE = 'https://gpro.net'
const REQUEST_TIMEOUT_MS = 25_000

export class GproAuthError extends Error {
  constructor(message = 'Token do GPRO inválido ou expirado.') {
    super(message)
    this.name = 'GproAuthError'
  }
}

export class GproApiError extends Error {
  status: number
  body: unknown

  constructor(message: string, status: number, body?: unknown) {
    super(message)
    this.name = 'GproApiError'
    this.status = status
    this.body = body
  }
}

export type GproRequestResult<T> = {
  data: T
  quotaRemaining: number | null
}

export type GproMenuResponse = {
  IDM?: number | string
  fName?: string
  lName?: string
  group?: string
  groupShort?: string
  class?: string
  cash?: number
  apiRequestsRemaining?: number | string
}

export type GproOfficeResponse = {
  seasonNb?: string | number
  raceNb?: string | number
  trackId?: string | number
  trackName?: string
  endOfSeason?: number | string
  raceInProgress?: number | string
  updateInProgress?: number | string
  /** Quantidade de voltas de treino concluídas (NÃO é flag 0/1). */
  donePractice?: string | number
  doneQ1?: string | number
  doneQ2?: string | number
  doneRaceSetup?: string | number
  doneDriTrain?: string | number
  doneStaffTrain?: string | number
  doneCarRepair?: string | number
  doneFacilitiesUpdate?: string | number
  doneTesting?: string | number
  testingStints?: string | number
  nextSeasonResetDate?: string
  secondsLeft?: string | number
  secondsLeftQual?: string | number
  progress?: string | number
  tyreSupplierId?: number | string
  cash?: number
  driName?: string
  driId?: string | number
  driOA?: string | number
  driSalary?: string | number
  driRacesLeft?: string | number
  driEnergy?: string | number
  tdName?: string
  tdId?: string | number
  tdOA?: string | number
  tdSalary?: string | number
  tdRacesLeft?: string | number
  apiRequestsRemaining?: number | string
}

export type GproTrackRow = {
  id?: number | string
  name?: string
  natCode?: string
  kms?: string
  laps?: number | string
  lapDistance?: string
  power?: number | string
  handl?: number | string
  accel?: number | string
  category?: string
}

export type GproTracksResponse = {
  tracks?: GproTrackRow[]
  nextSeasonPublished?: number | string | boolean
  apiRequestsRemaining?: number | string
}

/** Fornecedor de pneus da temporada (endpoint TyreSuppliers). */
export type GproTyreSupplier = {
  id?: number | string
  name?: string
  logo?: string
  cost?: number | string
  peakTemperature?: number | string
  dryPerformance?: number | string
  rainPerformance?: number | string
  durability?: number | string
  warmupDistance?: number | string
}

/** Fornecedores de pneus da temporada (endpoint TyreSuppliers). */
export type GproTyreSuppliersResponse = {
  curSupplierId?: number | string
  suppliers?: GproTyreSupplier[]
  apiRequestsRemaining?: number | string
}

export type GproCalendarEvent = {
  eventType?: string
  idx?: string | number
  trackName?: string
  trackNatCode?: string
  dateEvent?: string
  trackId?: string | number
  isCurrentRace?: number | string
  winner?: { IDM?: number | string; name?: string }
}

export type GproCalendarResponse = {
  group?: string
  nextCalendar?: string | number
  testTrackName?: string
  testTrackId?: string | number
  testTrackNatCode?: string
  events?: GproCalendarEvent[]
  nextSeasonEvents?: GproCalendarEvent[]
  apiRequestsRemaining?: number | string
}

export type GproCarResponse = {
  lvlChassis?: number | string
  lvlBrakes?: number | string
  lvlCooling?: number | string
  lvlElectronics?: number | string
  lvlEngine?: number | string
  lvlFWing?: number | string
  lvlRWing?: number | string
  lvlGear?: number | string
  lvlSidepods?: number | string
  lvlSusp?: number | string
  lvlUnderbody?: number | string
  usaChassis?: number | string
  usaBrakes?: number | string
  usaCooling?: number | string
  usaElectronics?: number | string
  usaEngine?: number | string
  usaFWing?: number | string
  usaRWing?: number | string
  usaGear?: number | string
  usaSidepods?: number | string
  usaSusp?: number | string
  usaUnderbody?: number | string
  carPower?: number | string
  carHandl?: number | string
  carAccel?: number | string
  testPowerPoints?: number | string
  testHandlPoints?: number | string
  testAccelPoints?: number | string
  RDPowerPoints?: number | string
  RDHandlPoints?: number | string
  RDAccelPoints?: number | string
  engPowerPoints?: number | string
  engHandlPoints?: number | string
  engAccelPoints?: number | string
  endOfSeason?: number | string
  raceInProgress?: number | string
  cash?: number
  apiRequestsRemaining?: number | string
}

export type GproDriverResponse = {
  driName?: string
  natCode?: string
  natName?: string
  overall?: number | string
  energy?: number | string
  concentration?: number | string
  talent?: number | string
  aggressiveness?: number | string
  experience?: number | string
  techInsight?: number | string
  stamina?: number | string
  charisma?: number | string
  motivation?: number | string
  reputation?: number | string
  weight?: number | string
  age?: number | string
  salary?: string | number
  racesLeft?: string | number
  ownDriver?: number | string
  driverNotFoundNote?: boolean
  apiRequestsRemaining?: number | string
}

/**
 * Perfil do diretor técnico sob contrato (endpoint TDProfile). Sem parâmetros,
 * devolve o DT da conta; se não houver DT, `tdName` vem "Unknown technical
 * director". Só os campos usados pelo app estão tipados (o resto é ignorado).
 */
export type GproTDProfileResponse = {
  tdName?: string
  natCode?: string
  natName?: string
  overall?: number | string
  leadership?: number | string
  mechanics?: number | string
  electronics?: number | string
  experience?: number | string
  aerodynamics?: number | string
  pitCoord?: number | string
  motivation?: number | string
  age?: number | string
  salary?: string | number
  racesLeft?: string | number
  ownTD?: number | string
  errorMsg?: string
  apiRequestsRemaining?: number | string
}

export type GproWeather = {
  q1Weather?: string
  q1Temp?: number | string
  q1Hum?: number | string
  q2Weather?: string
  q2Temp?: number | string
  q2Hum?: number | string
  raceQ1TempLow?: number | string
  raceQ1TempHigh?: number | string
  raceQ1RainPLow?: number | string
  raceQ1RainPHigh?: number | string
  raceQ2TempLow?: number | string
  raceQ2TempHigh?: number | string
  raceQ2RainPLow?: number | string
  raceQ2RainPHigh?: number | string
  raceQ3TempLow?: number | string
  raceQ3TempHigh?: number | string
  raceQ3RainPLow?: number | string
  raceQ3RainPHigh?: number | string
  raceQ4TempLow?: number | string
  raceQ4TempHigh?: number | string
  raceQ4RainPLow?: number | string
  raceQ4RainPHigh?: number | string
}

/** Comentário do piloto sobre uma volta de treino (endpoint Practice). */
export type GproPracticeLapComment = {
  part?: string
  text?: string
}

/** Valor de setup de uma volta (objeto {value,color,comment} ou primitivo). */
export type GproPracticeSetupValue = {
  value?: number | string
  color?: string
  comment?: string
}

/** Volta de treino concluída (endpoint Practice, array `lapsDone`). */
export type GproPracticeLap = {
  idx?: number | string
  lapTime?: string
  netTime?: string
  misTime?: string
  driComments?: GproPracticeLapComment[]
  setFWing?: GproPracticeSetupValue | string | number
  setRWing?: GproPracticeSetupValue | string | number
  setEngine?: GproPracticeSetupValue | string | number
  setBrakes?: GproPracticeSetupValue | string | number
  setGear?: GproPracticeSetupValue | string | number
  setSusp?: GproPracticeSetupValue | string | number
  setTyres?: string
}

export type GproPracticeResponse = {
  trackId?: number | string
  trackName?: string
  endOfSeason?: number | string
  raceInProgress?: number | string
  weather?: GproWeather
  lapsDone?: GproPracticeLap[]
  q1LapData?: unknown
  apiRequestsRemaining?: number | string
}

/** Comentário do piloto sobre um stint de teste (endpoint Testing). */
export type GproTestingStintComment = {
  part?: string
  text?: string
}

/** Stint de teste concluído (endpoint Testing, array `stintsDone`). */
export type GproTestingStint = {
  idx?: number | string
  lapsDone?: string
  bestLapTime?: string
  meanLapTime?: string
  driComments?: GproTestingStintComment[]
  driCommentsCount?: number | string
  setFWing?: GproPracticeSetupValue | string | number
  setRWing?: GproPracticeSetupValue | string | number
  setEngine?: GproPracticeSetupValue | string | number
  setBrakes?: GproPracticeSetupValue | string | number
  setGear?: GproPracticeSetupValue | string | number
  setSusp?: GproPracticeSetupValue | string | number
  setTyres?: string
  setFuel?: string | number
  tyreCond?: string | number
  fuelLeft?: string | number
  stintPriority?: string
}

export type GproTestingResponse = {
  trackId?: number | string
  trackName?: string
  endOfSeason?: number | string
  raceInProgress?: number | string
  temp?: number | string
  weather?: string
  hum?: number | string
  stintsDone?: GproTestingStint[]
  // Estado atual do carro (mesmas chaves do UpdateCar) — permite atualizar desgaste.
  carPower?: string | number
  carHandl?: string | number
  carAccel?: string | number
  lvlChassis?: string | number
  lvlEngine?: string | number
  lvlFWing?: string | number
  lvlRWing?: string | number
  lvlUnderbody?: string | number
  lvlSidepods?: string | number
  lvlCooling?: string | number
  lvlGear?: string | number
  lvlBrakes?: string | number
  lvlSusp?: string | number
  lvlElectronics?: string | number
  usaChassis?: string | number
  usaEngine?: string | number
  usaFWing?: string | number
  usaRWing?: string | number
  usaUnderbody?: string | number
  usaSidepods?: string | number
  usaCooling?: string | number
  usaGear?: string | number
  usaBrakes?: string | number
  usaSusp?: string | number
  usaElectronics?: string | number
  setTyres?: string
  setFuel?: string | number
  setStintLaps?: string | number
  apiRequestsRemaining?: number | string
}

export type GproTrackRecordValue = {
  allGroupsSR?: string
  allGroupsDate?: string
  allGroupsCountry?: string
  allGroupsLapTime?: string
  allGroupsName?: string
  masSR?: string
  masDate?: string
  masCountry?: string
  masLapTime?: string
  masName?: string
  proSR?: string
  proDate?: string
  proCountry?: string
  proLapTime?: string
  proName?: string
  amaSR?: string
  amaDate?: string
  amaCountry?: string
  amaLapTime?: string
  amaName?: string
  rooSR?: string
  rooDate?: string
  rooCountry?: string
  rooLapTime?: string
  rooName?: string
}

/** Perfil da pista (endpoint TrackProfile). */
export type GproTrackProfileResponse = {
  loadingDataState?: string
  trackNotFoundNote?: number
  location?: string
  trackName?: string
  trackImage?: string
  date?: string
  power?: number
  accel?: number
  handl?: number
  raceDistance?: string
  laps?: number
  downforce?: string
  lapDistance?: string
  overtaking?: string
  avgSpeed?: string
  suspRigidity?: string
  gpsHeld?: number
  fuelConsumption?: string
  nbTurns?: number
  tyreWear?: string
  timeInOutPits?: string
  gripLevel?: string
  category?: string
  qualRecord?: GproTrackRecordValue
  raceRecord?: GproTrackRecordValue
  apiRequestsRemaining?: number | string
}

/** Resposta do endpoint RaceSummary (resumo da corrida). */
export type GproRaceSummaryManagers = {
  name?: string
  idx?: string
  pos?: string
  progress?: number
  tyre?: string
  natCode?: string
  IDM?: number
  raceTime?: string
  lapsCompleted?: string
  pitStops?: string
  bestLapTime?: string
  bestLapTimeRaw?: number
  bestLapColor?: string
  avgSpeed?: string
  bestPitTime?: string
  bestPitColor?: string
  champs?: string
  classified?: number
  firstNotClassified?: number
}

export type GproRaceSummaryResponse = {
  loadingDataState?: string
  segmentSelected?: string
  loadingData?: number
  group?: string
  class?: string
  nation?: string
  team?: number
  season?: string
  race?: string
  trackName?: string
  trackId?: string
  managers?: GproRaceSummaryManagers[]
  apiRequestsRemaining?: number | string
}

/** Resposta do endpoint QStandings (classificação de qualy do grupo). */
export type GproQualyLeaderRow = {
  name?: string
  pos?: string
  newQualifier?: number
  tyre?: string
  natCode?: string
  IDM?: number
  champs?: string
  lapTime?: string
  separator?: number
  gap?: string
  teamName?: string
  points?: string
  liveryId?: string
}

export type GproQStandingsResponse = {
  loadingDataState?: string
  segmentSelected?: string
  group?: string
  curPage?: number
  totPages?: number
  managers?: GproQualyLeaderRow[]
  managersQ2?: GproQualyLeaderRow[]
  managersSG?: GproQualyLeaderRow[]
  groups?: Array<{ name?: string }>
  apiRequestsRemaining?: number | string
}

/** Linha de qualy stats (classN/group/qualified). */
export type GproQualyStatsRow = {
  classN?: string
  group?: string
  groupShort?: string
  qualified?: number
}

export type GproQualyStatsResponse = {
  loadingDataState?: number
  segmentSelected?: string
  data?: GproQualyStatsRow[]
  qualifiedQ1Elite?: number
  qualifiedQ1Master?: number
  qualifiedQ1Pro?: number
  qualifiedQ1Amateur?: number
  qualifiedQ1Rookie?: number
  qualifiedQ1Total?: number
  qualifiedQ2Elite?: number
  qualifiedQ2Master?: number
  qualifiedQ2Pro?: number
  qualifiedQ2Amateur?: number
  qualifiedQ2Rookie?: number
  qualifiedQ2Total?: number
  totalElite?: number
  totalMaster?: number
  totalPro?: number
  totalAmateur?: number
  totalRookie?: number
  totalManagers?: number
  apiRequestsRemaining?: number | string
}

/** Linha de transação do histórico econômico (endpoint EconomyHistory). */
export type GproEconomyHistoryRow = {
  type?: string
  desc?: string
  datetime?: string
  balanceBefore?: number
  amount?: number
  balanceAfter?: number
}

export type GproEconomyHistoryResponse = {
  loadingDataState?: number
  curPage?: number
  totPages?: number
  data?: GproEconomyHistoryRow[]
  apiRequestsRemaining?: number | string
}

/** Resposta do endpoint ManSponsors (patrocinadores de managers do grupo). */
export type GproManSponsorsRow = {
  idx?: number
  manName?: string
  natCode?: string
  IDM?: number
  champs?: number
  sponsorName?: string
  sponsorGroup?: string
  sponsorGroupShort?: string
  sponsorId?: number
  duration?: number
  finances?: number
  expectations?: number
  patience?: number
  reputation?: number
  image?: number
  negotiation?: number
}

export type GproManSponsorsResponse = {
  loadingDataState?: string
  group?: string
  data?: GproManSponsorsRow[]
  groups?: Array<{ name?: string }>
  apiRequestsRemaining?: number | string
}

/** Resposta do endpoint NegotiateSponsor (perfil de patrocinador individual). */
export type GproSponsorProfileResponse = {
  loadingDataState?: string
  sponsorId?: number
  canNegotiate?: number
  groupsMatch?: number
  originGroup?: string
  maxNegotiations?: number
  name?: string
  webSite?: string
  logoImg?: string
  country?: string
  countryCode?: string
  category?: string
  finances?: number
  expectations?: number
  patience?: number
  reputation?: number
  image?: number
  negotiation?: number
  negStatus?: string
  inNegotiation?: number
  contractActive?: number
  canAcceptContract?: number
  negProgress?: number
  carSpot?: string
  amount?: number
  duration?: number
  conHolderDuration?: number
  negPriority?: string
  satisfaction?: number
  showQuestion?: string
  negLog?: Array<{ date?: string; season?: string; race?: string; text?: string }>
  estAvgProgress?: string
  statusUpdate?: string
  statusUpdateColor?: string
  showConfirmCancel?: number
  showAnswerConf?: number
  updateInProgress?: number
  raceInProgress?: number
  errorMsg?: string
  apiRequestsRemaining?: number | string
}

/** Linha de piloto disponível (endpoint AvailDrivers). */
export type GproAvailableDriver = {
  idx?: number
  driId?: number
  name?: string
  natCode?: string
  retiring?: string
  OA?: string
  age?: string
  salary?: string
  signFee?: string
  offers?: number
  inShortlist?: number
}

export type GproAvailDriversResponse = {
  loadingDataState?: string
  drivers?: GproAvailableDriver[]
  OA?: { lower?: number; upper?: number }
  filter1?: string
  filter2?: string
  filter3?: string
  sortParam?: string
  Ranges?: string[]
  apiRequestsRemaining?: number | string
}

/** Linha de DT disponível (endpoint AvailTDs). */
export type GproAvailableTD = {
  idx?: number
  tdId?: number
  name?: string
  natCode?: string
  retiring?: string
  OA?: string
  age?: string
  salary?: string
  signFee?: string
  offers?: number
  inShortlist?: number
}

export type GproAvailTDsResponse = {
  loadingDataState?: string
  tds?: GproAvailableTD[]
  OA?: { lower?: number; upper?: number }
  filter1?: string
  filter2?: string
  filter3?: string
  sortParam?: string
  Ranges?: string[]
  apiRequestsRemaining?: number | string
}

export type GproRequestOptions = {
  params?: Record<string, string | number | undefined | null>
  timeoutMs?: number
}

/** Setup real da corrida (endpoint RaceSetup). Tipo derivado do schema Zod. */
export type GproRaceSetupResponse = z.infer<typeof raceSetupResponseSchema>

/**
 * Replay volta a volta da última corrida (endpoint RaceReplay).
 * `replayData` é um array de voltas; cada volta traz `managers`, um array de
 * objetos de uma única chave (o ID do manager) → array posicional. O decoding
 * dos índices posicionais fica em `replay.ts`.
 */
export type GproRaceReplayLap = {
  lapNb?: number | string
  managers?: Array<Record<string, Array<string | number>>>
}

export type GproRaceReplayResponse = {
  loadingDataState?: number | string
  live?: number | string
  loadingData?: number | string
  group?: string
  ignoreRefCheck?: number | string
  seasonNb?: number | string
  raceNb?: number | string
  gpName?: string
  trackPath?: string
  grass?: number | string
  nbLaps?: number | string
  hasAccess?: number | string
  replayData?: GproRaceReplayLap[]
  weather?: unknown
  blockingData?: unknown
  trackSections?: unknown
  groups?: unknown
  racesToSelect?: unknown
  apiRequestsRemaining?: number | string
}

/** Classificação de um manager no grupo (endpoint Standings). */
export type GproStandingManager = {
  name?: string
  pos?: string | number
  tyre?: string
  natCode?: string
  IDM?: number | string
  cash?: number | string
  retires?: number | string
  goesRookie?: number | string
  champs?: string | number
  pts?: string | number
  results?: Array<Record<string, string | number>>
}

/** Classificação da temporada do grupo (endpoint Standings). */
export type GproStandingsResponse = {
  loadingDataState?: number | string
  segmentSelected?: string
  group?: string
  managers?: GproStandingManager[]
  groups?: Array<{ name?: string }>
  apiRequestsRemaining?: number | string
}

/** Espaço de patrocínio do carro (endpoint NegOverview). */
export type GproCarSpot = {
  name?: string
  sponsorId?: number | string
  carSpotName?: string
  amount?: string | number
  contractStatus?: number | string
  racesLeft?: string | number
  satisfaction?: string | number
}

/** Negociação em andamento (endpoint NegOverview). */
export type GproOngoingNegotiation = {
  name?: string
  sponsorId?: number | string
  carSpotName?: string
  amount?: number | string
  duration?: number | string
  textColor?: string
  progress?: string | number
  priority?: string | number
  contested?: string
  avgProgress?: string | number
  attention?: number | string
}

/** Mensagem/comunicado (endpoint NegOverview). */
export type GproSponsorComm = {
  msg?: string
  dt?: string
  season?: number | string
  race?: number | string
}

/** Visão geral de patrocínios e negociações (endpoint NegOverview). */
export type GproNegOverviewResponse = {
  loadingDataState?: string | number
  carSpots?: GproCarSpot[]
  carSpotsTaken?: number | string
  ongNegs?: GproOngoingNegotiation[]
  comms?: GproSponsorComm[]
  negPrioUpdated?: number | string
  updateInProgress?: number | string
  raceInProgress?: number | string
  errorMsg?: string
  apiRequestsRemaining?: number | string
}

/** Patrocinador disponível no grupo (endpoint AvailSponsors). */
export type GproAvailableSponsor = {
  name?: string
  idx?: string | number
  sponsorId?: string | number
  natCode?: string
  finances?: number | string
  expectations?: number | string
  patience?: number | string
  reputation?: number | string
  image?: number | string
  negotiation?: number | string
  estAvgProgress?: number | string
  progressColor?: string
}

/** Patrocinadores disponíveis para negociação (endpoint AvailSponsors). */
export type GproAvailableSponsorsResponse = {
  loadingDataState?: string | number
  group?: string
  sponsors?: GproAvailableSponsor[]
  totalPages?: string | number
  curPage?: string | number
  apiRequestsRemaining?: number | string
}

/** Linha de resultado de classificatório (endpoint QualifyResults). */
export type GproQualyRow = {
  name?: string
  pos?: string | number
  tyre?: string
  natCode?: string
  IDM?: number | string
  champs?: string | number
  lapTime?: string | number
  gap?: string | number
}

/** Resultados de classificatório da última corrida (endpoint QualifyResults). */
export type GproQualyResultsResponse = {
  loadingDataState?: string | number
  group?: string
  trackName?: string
  trackId?: string | number
  season?: string | number
  race?: string | number
  q1Data?: GproQualyRow[]
  q2Data?: GproQualyRow[]
  sgData?: GproQualyRow[]
  apiRequestsRemaining?: number | string
}

function getBaseUrl(): string {
  const configured = process.env.GPRO_API_BASE_URL?.trim()
  return (configured || DEFAULT_BASE).replace(/\/+$/, '')
}

function getLang(): string {
  return process.env.GPRO_API_LANG?.trim() || 'br'
}

function toQuota(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export async function gproRequest<T>(
  token: string,
  path: string,
  options: GproRequestOptions = {}
): Promise<GproRequestResult<T>> {
  const cleanPath = path.replace(/^\/+/, '')
  const url = new URL(`/${getLang()}/backend/api/v2/${cleanPath}`, getBaseUrl())

  if (options.params) {
    for (const [key, value] of Object.entries(options.params)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value))
      }
    }
  }

  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json'
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS)
    })
  } catch (error) {
    throw new GproApiError(
      `Não foi possível falar com a API do GPRO: ${error instanceof Error ? error.message : 'erro desconhecido'}`,
      0
    )
  }

  const text = await response.text()
  let body: unknown = null
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
  }

  if (response.status === 401) {
    throw new GproAuthError()
  }

  if (body && typeof body === 'object' && 'loggedOut' in body) {
    const loggedOut = (body as { loggedOut?: unknown }).loggedOut
    if (loggedOut && loggedOut !== 0 && loggedOut !== '0') {
      throw new GproAuthError()
    }
  }

  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'message' in body && typeof (body as { message?: unknown }).message === 'string'
        ? (body as { message: string }).message
        : `API do GPRO retornou HTTP ${response.status}.`
    throw new GproApiError(message, response.status, body)
  }

  if (!body || typeof body !== 'object') {
    throw new GproApiError('Resposta inválida da API do GPRO.', response.status, body)
  }

  const quotaSource = body as { apiRequestsRemaining?: unknown }
  return {
    data: body as T,
    quotaRemaining: toQuota(quotaSource.apiRequestsRemaining)
  }
}

/**
 * Como `gproRequest`, mas valida a resposta contra o schema Zod do endpoint
 * (quando existe em `gproSchemas`). Se a resposta não corresponder, loga um aviso
 * e devolve os dados brutos — a validação nunca quebra o sync, só sinaliza drift
 * da API do GPRO. Endpoints sem schema conhecido passam direto sem validação.
 */
export async function gproRequestValidated<T>(
  token: string,
  path: string,
  options: GproRequestOptions = {}
): Promise<GproRequestResult<T>> {
  const result = await gproRequest<T>(token, path, options)

  const key = path.replace(/^\/+/, '')
  const schema = (gproSchemas as Record<string, z.ZodTypeAny | undefined>)[key]
  if (schema) {
    const parsed = schema.safeParse(result.data)
    if (!parsed.success) {
      console.warn(
        `[gpro] Resposta de "${key}" não corresponde ao schema; usando dados brutos.`,
        parsed.error.issues.slice(0, 3)
      )
    }
  }

  return result
}
