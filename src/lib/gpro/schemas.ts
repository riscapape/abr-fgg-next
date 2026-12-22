import { z } from 'zod'

/**
 * Schemas de validação (runtime) para as respostas da API pública do GPRO.
 *
 * A API do GPRO é "frouxa": devolve muitos números como string ("80", "184519"),
 * campos variam entre endpoints e podem aparecer/desaparecer. Por isso os schemas
 * são **lenientes**:
 *  - todos os campos são opcionais;
 *  - campos numéricos aceitam `number | string` (o `toNum` dos mappers normaliza);
 *  - o objetivo é detectar *drift* relevante (campo que virou objeto/array), não
 *    rejeitar respostas válidas.
 *
 * O uso é via `gproRequestValidated` (em `api.ts`): faz `safeParse` e, se não
 * corresponder, loga um aviso e usa os dados brutos — o sync nunca quebra por causa
 * de um schema.
 */

const num = z.union([z.number(), z.string()]).optional()
const str = z.string().optional()
const bool = z.union([z.number(), z.string(), z.boolean()]).optional()

/** Cota restante, presente (quase) em todas as respostas. */
const quota = z.union([z.number(), z.string()]).optional()

export const loggedOutSchema = z.object({ loggedOut: num })

// ===== Menu =====
export const menuResponseSchema = z.object({
  IDM: num,
  fName: str,
  lName: str,
  natCode: str,
  group: str,
  groupShort: str,
  class: str,
  accStatus: str,
  accStatusId: num,
  cash: num,
  champs: num,
  teamId: num,
  driverId: num,
  apiRequestsRemaining: quota
})

// ===== Office =====
export const officeResponseSchema = z.object({
  seasonNb: num,
  raceNb: num,
  trackId: num,
  trackName: str,
  trackNatCode: str,
  endOfSeason: num,
  raceInProgress: num,
  updateInProgress: num,
  progress: num,
  secondsLeft: num,
  secondsLeftQual: num,
  nextSeasonResetDate: str,
  donePractice: num,
  doneQ1: num,
  doneQ2: num,
  doneRaceSetup: num,
  doneDriTrain: num,
  doneStaffTrain: num,
  doneCarRepair: num,
  doneFacilitiesUpdate: num,
  doneTesting: num,
  testingStints: num,
  tyreSupplierId: num,
  cash: num,
  driName: str,
  driId: num,
  driOA: num,
  driSalary: num,
  driRacesLeft: num,
  driEnergy: num,
  tdName: str,
  tdId: num,
  tdOA: num,
  tdSalary: num,
  tdRacesLeft: num,
  pts: num,
  pos: num,
  apiRequestsRemaining: quota
})

// ===== UpdateCar =====
export const carResponseSchema = z.object({
  carPower: num,
  carHandl: num,
  carAccel: num,
  lvlChassis: num,
  lvlEngine: num,
  lvlFWing: num,
  lvlRWing: num,
  lvlUnderbody: num,
  lvlSidepods: num,
  lvlCooling: num,
  lvlGear: num,
  lvlBrakes: num,
  lvlSusp: num,
  lvlElectronics: num,
  usaChassis: num,
  usaEngine: num,
  usaFWing: num,
  usaRWing: num,
  usaUnderbody: num,
  usaSidepods: num,
  usaCooling: num,
  usaGear: num,
  usaBrakes: num,
  usaSusp: num,
  usaElectronics: num,
  testPowerPoints: num,
  testHandlPoints: num,
  testAccelPoints: num,
  endOfSeason: num,
  raceInProgress: num,
  updateInProgress: num,
  cash: num,
  apiRequestsRemaining: quota
})

// ===== DriProfile =====
export const driverResponseSchema = z.object({
  driName: str,
  natCode: str,
  natName: str,
  overall: num,
  energy: num,
  concentration: num,
  talent: num,
  aggressiveness: num,
  experience: num,
  techInsight: num,
  stamina: num,
  charisma: num,
  motivation: num,
  reputation: num,
  weight: num,
  age: num,
  salary: num,
  racesLeft: num,
  ownDriver: num,
  driverNotFoundNote: bool,
  apiRequestsRemaining: quota
})

// ===== TDProfile =====
export const tdProfileResponseSchema = z.object({
  tdName: str,
  natCode: str,
  natName: str,
  overall: num,
  leadership: num,
  mechanics: num,
  electronics: num,
  experience: num,
  aerodynamics: num,
  pitCoord: num,
  motivation: num,
  age: num,
  salary: num,
  racesLeft: num,
  ownTD: num,
  errorMsg: str,
  apiRequestsRemaining: quota
})

// ===== Practice (com clima) =====
export const weatherSchema = z.object({
  q1Weather: str,
  q1Temp: num,
  q1Hum: num,
  q2Weather: str,
  q2Temp: num,
  q2Hum: num,
  raceQ1TempLow: num,
  raceQ1TempHigh: num,
  raceQ1HumLow: num,
  raceQ1HumHigh: num,
  raceQ1RainPLow: num,
  raceQ1RainPHigh: num,
  raceQ2TempLow: num,
  raceQ2TempHigh: num,
  raceQ2RainPLow: num,
  raceQ2RainPHigh: num,
  raceQ3TempLow: num,
  raceQ3TempHigh: num,
  raceQ3RainPLow: num,
  raceQ3RainPHigh: num,
  raceQ4TempLow: num,
  raceQ4TempHigh: num,
  raceQ4RainPLow: num,
  raceQ4RainPHigh: num
})

export const practiceResponseSchema = z.object({
  trackId: num,
  trackName: str,
  endOfSeason: num,
  raceInProgress: num,
  weather: weatherSchema.optional(),
  lapsDone: z.array(z.unknown()).optional(),
  q1LapData: z.unknown().optional(),
  apiRequestsRemaining: quota
})

// ===== Testing =====
export const testingStintSchema = z.object({
  idx: num,
  lapsDone: str,
  bestLapTime: str,
  meanLapTime: str,
  driComments: z
    .array(z.object({ part: str, text: str }))
    .optional(),
  driCommentsCount: num,
  setFWing: z.unknown().optional(),
  setRWing: z.unknown().optional(),
  setEngine: z.unknown().optional(),
  setBrakes: z.unknown().optional(),
  setGear: z.unknown().optional(),
  setSusp: z.unknown().optional(),
  setTyres: str,
  setFuel: num,
  tyreCond: num,
  fuelLeft: num,
  stintPriority: str
})

export const testingResponseSchema = z.object({
  trackId: num,
  trackName: str,
  endOfSeason: num,
  temp: num,
  weather: str,
  hum: num,
  stintsDone: z.array(testingStintSchema).optional(),
  apiRequestsRemaining: quota
})

// ===== Tracks =====
export const trackRowSchema = z.object({
  id: num,
  name: str,
  natCode: str,
  kms: str,
  laps: num,
  lapDistance: str,
  power: num,
  handl: num,
  accel: num,
  category: str
})

export const tracksResponseSchema = z.object({
  tracks: z.array(trackRowSchema).optional(),
  nextSeasonPublished: bool,
  apiRequestsRemaining: quota
})

// ===== TyreSuppliers =====
export const tyreSupplierRowSchema = z.object({
  id: num,
  name: str,
  logo: str,
  cost: num,
  peakTemperature: num,
  dryPerformance: num,
  rainPerformance: num,
  durability: num,
  warmupDistance: num
})

export const tyreSuppliersResponseSchema = z.object({
  curSupplierId: num,
  suppliers: z.array(tyreSupplierRowSchema).optional(),
  apiRequestsRemaining: quota
})

// ===== Calendar =====
export const calendarEventSchema = z.object({
  eventType: str,
  idx: num,
  trackName: str,
  trackNatCode: str,
  dateEvent: str,
  trackId: num,
  isCurrentRace: num,
  winner: z
    .object({ IDM: num, name: str })
    .optional()
})

export const calendarResponseSchema = z.object({
  group: str,
  nextCalendar: num,
  testTrackName: str,
  testTrackId: num,
  testTrackNatCode: str,
  events: z.array(calendarEventSchema).optional(),
  nextSeasonEvents: z.array(calendarEventSchema).optional(),
  apiRequestsRemaining: quota
})

// ===== RaceSetup (Fase 2) =====
export const raceSetupResponseSchema = z.object({
  loadingDataState: num,
  segmentSelected: str,
  trackName: str,
  trackId: num,
  trackImg: str,
  trackNat: str,
  trackPower: str,
  trackAccel: str,
  trackHandl: str,
  laps: num,
  lapsSelect: z.array(z.unknown()).optional(),
  setFWing: num,
  setRWing: num,
  setEngine: num,
  setBrakes: num,
  setGear: num,
  setSusp: num,
  startFuel: num,
  fuelStop1: num,
  fuelStop2: num,
  fuelStop3: num,
  fuelStop4: num,
  fuelStop5: num,
  startTyres: str,
  dryTyres: str,
  dryTyreChoice: str,
  wetTyres: str,
  waitPitStartRain: num,
  waitPitStopRain: num,
  driEnergy: num,
  riskOvertake: num,
  riskBlock: num,
  riskClearDry: num,
  riskClearWet: num,
  riskTechProb: num,
  startRisk: str,
  boostLap1: num,
  boostLap2: num,
  boostLap3: num,
  teamMateToLet: str,
  teamMatesInGroup: z.array(z.unknown()).optional(),
  pitOnTechProb: str,
  pitOnTechProbLapsRemain: num,
  dontRefuelTechPit: str,
  weather: weatherSchema.optional(),
  apiRequestsRemaining: quota
})

// ===== TrackProfile =====
export const trackRecordSchema = z.object({
  allGroupsSR: str,
  allGroupsDate: str,
  allGroupsCountry: str,
  allGroupsLapTime: str,
  allGroupsName: str,
  masSR: str,
  masDate: str,
  masCountry: str,
  masLapTime: str,
  masName: str,
  proSR: str,
  proDate: str,
  proCountry: str,
  proLapTime: str,
  proName: str,
  amaSR: str,
  amaDate: str,
  amaCountry: str,
  amaLapTime: str,
  amaName: str,
  rooSR: str,
  rooDate: str,
  rooCountry: str,
  rooLapTime: str,
  rooName: str
})

export const trackProfileResponseSchema = z.object({
  loadingDataState: str,
  trackNotFoundNote: num,
  location: str,
  trackName: str,
  trackImage: str,
  date: str,
  power: num,
  accel: num,
  handl: num,
  raceDistance: str,
  laps: num,
  downforce: str,
  lapDistance: str,
  overtaking: str,
  avgSpeed: str,
  suspRigidity: str,
  gpsHeld: num,
  fuelConsumption: str,
  nbTurns: num,
  tyreWear: str,
  timeInOutPits: str,
  gripLevel: str,
  category: str,
  qualRecord: trackRecordSchema.optional(),
  raceRecord: trackRecordSchema.optional(),
  apiRequestsRemaining: quota
})

// ===== RaceSummary =====
export const raceSummaryManagerSchema = z.object({
  name: str,
  idx: str,
  pos: str,
  progress: num,
  tyre: str,
  natCode: str,
  IDM: num,
  raceTime: str,
  lapsCompleted: str,
  pitStops: str,
  bestLapTime: str,
  bestLapTimeRaw: num,
  bestLapColor: str,
  avgSpeed: str,
  bestPitTime: str,
  bestPitColor: str,
  champs: str,
  classified: num,
  firstNotClassified: num
})

export const raceSummaryResponseSchema = z.object({
  loadingDataState: str,
  segmentSelected: str,
  loadingData: num,
  group: str,
  class: str,
  nation: str,
  team: num,
  season: str,
  race: str,
  trackName: str,
  trackId: str,
  managers: z.array(raceSummaryManagerSchema).optional(),
  apiRequestsRemaining: quota
})

// ===== QStandings =====
export const qualyLeaderSchema = z.object({
  name: str,
  pos: str,
  newQualifier: num,
  tyre: str,
  natCode: str,
  IDM: num,
  champs: str,
  lapTime: str,
  separator: num,
  gap: str,
  teamName: str,
  points: str,
  liveryId: str
})

export const qStandingsResponseSchema = z.object({
  loadingDataState: str,
  segmentSelected: str,
  group: str,
  curPage: num,
  totPages: num,
  managers: z.array(qualyLeaderSchema).optional(),
  managersQ2: z.array(qualyLeaderSchema).optional(),
  managersSG: z.array(qualyLeaderSchema).optional(),
  groups: z.array(z.object({ name: str })).optional(),
  apiRequestsRemaining: quota
})

// ===== QualifyStats =====
export const qualyStatsRowSchema = z.object({
  classN: str,
  group: str,
  groupShort: str,
  qualified: num
})

export const qualifyStatsResponseSchema = z.object({
  loadingDataState: num,
  segmentSelected: str,
  data: z.array(qualyStatsRowSchema).optional(),
  qualifiedQ1Elite: num,
  qualifiedQ1Master: num,
  qualifiedQ1Pro: num,
  qualifiedQ1Amateur: num,
  qualifiedQ1Rookie: num,
  qualifiedQ1Total: num,
  qualifiedQ2Elite: num,
  qualifiedQ2Master: num,
  qualifiedQ2Pro: num,
  qualifiedQ2Amateur: num,
  qualifiedQ2Rookie: num,
  qualifiedQ2Total: num,
  totalElite: num,
  totalMaster: num,
  totalPro: num,
  totalAmateur: num,
  totalRookie: num,
  totalManagers: num,
  apiRequestsRemaining: quota
})

// ===== EconomyHistory =====
export const economyHistoryRowSchema = z.object({
  type: str,
  desc: str,
  datetime: str,
  balanceBefore: num,
  amount: num,
  balanceAfter: num
})

export const economyHistoryResponseSchema = z.object({
  loadingDataState: num,
  curPage: num,
  totPages: num,
  data: z.array(economyHistoryRowSchema).optional(),
  apiRequestsRemaining: quota
})

// ===== ManSponsors =====
export const manSponsorsRowSchema = z.object({
  idx: num,
  manName: str,
  natCode: str,
  IDM: num,
  champs: num,
  sponsorName: str,
  sponsorGroup: str,
  sponsorGroupShort: str,
  sponsorId: num,
  duration: num,
  finances: num,
  expectations: num,
  patience: num,
  reputation: num,
  image: num,
  negotiation: num
})

export const manSponsorsResponseSchema = z.object({
  loadingDataState: str,
  group: str,
  data: z.array(manSponsorsRowSchema).optional(),
  groups: z.array(z.object({ name: str })).optional(),
  apiRequestsRemaining: quota
})

// ===== NegotiateSponsor =====
export const sponsorProfileResponseSchema = z.object({
  loadingDataState: str,
  sponsorId: num,
  canNegotiate: num,
  groupsMatch: num,
  originGroup: str,
  maxNegotiations: num,
  name: str,
  webSite: str,
  logoImg: str,
  country: str,
  countryCode: str,
  category: str,
  finances: num,
  expectations: num,
  patience: num,
  reputation: num,
  image: num,
  negotiation: num,
  negStatus: str,
  inNegotiation: num,
  contractActive: num,
  canAcceptContract: num,
  negProgress: num,
  carSpot: str,
  amount: num,
  duration: num,
  conHolderDuration: num,
  negPriority: str,
  satisfaction: num,
  showQuestion: str,
  negLog: z
    .array(
      z.object({ date: str, season: str, race: str, text: str })
    )
    .optional(),
  estAvgProgress: str,
  statusUpdate: str,
  statusUpdateColor: str,
  showConfirmCancel: num,
  showAnswerConf: num,
  updateInProgress: num,
  raceInProgress: num,
  errorMsg: str,
  apiRequestsRemaining: quota
})

// ===== AvailDrivers / AvailTDs =====
export const availableDriverRowSchema = z.object({
  idx: num,
  driId: num,
  name: str,
  natCode: str,
  retiring: str,
  OA: str,
  age: str,
  salary: str,
  signFee: str,
  offers: num,
  inShortlist: num
})

export const availDriversResponseSchema = z.object({
  loadingDataState: str,
  drivers: z.array(availableDriverRowSchema).optional(),
  OA: z.object({ lower: num, upper: num }).optional(),
  filter1: str,
  filter2: str,
  filter3: str,
  filter1Range: str,
  filter2Range: str,
  filter3Range: str,
  sortParam: str,
  Ranges: z.array(str).optional(),
  apiRequestsRemaining: quota
})

export const availableTDRowSchema = z.object({
  idx: num,
  tdId: num,
  name: str,
  natCode: str,
  retiring: str,
  OA: str,
  age: str,
  salary: str,
  signFee: str,
  offers: num,
  inShortlist: num
})

export const availTDsResponseSchema = z.object({
  loadingDataState: str,
  tds: z.array(availableTDRowSchema).optional(),
  OA: z.object({ lower: num, upper: num }).optional(),
  filter1: str,
  filter2: str,
  filter3: str,
  filter1Range: str,
  filter2Range: str,
  filter3Range: str,
  sortParam: str,
  Ranges: z.array(str).optional(),
  apiRequestsRemaining: quota
})

/** Mapa endpoint → schema, para uso genérico. */
export const gproSchemas = {
  Menu: menuResponseSchema,
  office: officeResponseSchema,
  UpdateCar: carResponseSchema,
  DriProfile: driverResponseSchema,
  TDProfile: tdProfileResponseSchema,
  Practice: practiceResponseSchema,
  Testing: testingResponseSchema,
  Tracks: tracksResponseSchema,
  TyreSuppliers: tyreSuppliersResponseSchema,
  Calendar: calendarResponseSchema,
  RaceSetup: raceSetupResponseSchema,
  TrackProfile: trackProfileResponseSchema,
  RaceSummary: raceSummaryResponseSchema,
  QStandings: qStandingsResponseSchema,
  QualifyStats: qualifyStatsResponseSchema,
  EconomyHistory: economyHistoryResponseSchema,
  ManSponsors: manSponsorsResponseSchema,
  NegotiateSponsor: sponsorProfileResponseSchema,
  AvailDrivers: availDriversResponseSchema,
  AvailTDs: availTDsResponseSchema
} as const

export type GproEndpointKey = keyof typeof gproSchemas