import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core'

export const profiles = sqliteTable('profiles', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  password_hash: text('password_hash').notNull().default(''),
  full_name: text('full_name'),
  gpro_manager_id: text('gpro_manager_id'),
  role: text('role').$type<'owner' | 'user'>().notNull().default('user'),
  created_at: text('created_at').notNull(),
  is_active: integer('is_active', { mode: 'boolean' }).notNull().default(true)
}, table => [
  uniqueIndex('profiles_email_unique').on(table.email)
])

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  expires_at: text('expires_at').notNull(),
  created_at: text('created_at').notNull()
}, table => [
  index('sessions_user_id_idx').on(table.user_id)
])

export const passwordResetTokens = sqliteTable('password_reset_tokens', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  expires_at: text('expires_at').notNull(),
  used_at: text('used_at'),
  created_at: text('created_at').notNull()
}, table => [
  index('password_reset_tokens_user_id_idx').on(table.user_id)
])

export const apiTokens = sqliteTable('api_tokens', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  token_hash: text('token_hash').notNull(),
  created_at: text('created_at').notNull(),
  last_used_at: text('last_used_at'),
  revoked_at: text('revoked_at')
}, table => [
  uniqueIndex('api_tokens_token_hash_unique').on(table.token_hash),
  index('api_tokens_user_id_idx').on(table.user_id)
])

export const tracks = sqliteTable('tracks', {
  id: text('id').primaryKey(),
  gpro_id: integer('gpro_id'),
  name: text('name').notNull(),
  country: text('country'),
  distance_km: real('distance_km'),
  laps: integer('laps'),
  lap_length_km: real('lap_length_km'),
  power_req: integer('power_req'),
  handling_req: integer('handling_req'),
  acceleration_req: integer('acceleration_req'),
  downforce: text('downforce'),
  overtaking: text('overtaking'),
  suspension_req: text('suspension_req'),
  grip: text('grip'),
  fuel_consumption: text('fuel_consumption'),
  tire_wear: text('tire_wear'),
  pit_lane_time: real('pit_lane_time'),
  corners: integer('corners'),
  rain_coef: real('rain_coef'),
  durability_coef: real('durability_coef'),
  tire_coef: real('tire_coef'),
  setup_wing: integer('setup_wing'),
  setup_engine: integer('setup_engine'),
  setup_brakes: integer('setup_brakes'),
  setup_gear: integer('setup_gear'),
  setup_suspension: integer('setup_suspension'),
  setup_split: integer('setup_split'),
  base_wing: real('base_wing'),
  total_wear: real('total_wear'),
  wear_chassis: real('wear_chassis'),
  wear_engine: real('wear_engine'),
  wear_front_wing: real('wear_front_wing'),
  wear_rear_wing: real('wear_rear_wing'),
  wear_underbody: real('wear_underbody'),
  wear_sidepods: real('wear_sidepods'),
  wear_radiator: real('wear_radiator'),
  wear_gearbox: real('wear_gearbox'),
  wear_brakes: real('wear_brakes'),
  wear_suspension: real('wear_suspension'),
  wear_electronics: real('wear_electronics')
}, table => [
  uniqueIndex('tracks_gpro_id_unique').on(table.gpro_id)
])

export const tires = sqliteTable('tires', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  dry_grip: integer('dry_grip').notNull(),
  wet_grip: integer('wet_grip').notNull(),
  ideal_temp: integer('ideal_temp').notNull(),
  durability: integer('durability').notNull(),
  warmup: integer('warmup').notNull(),
  price: integer('price').notNull(),
  durability_coef: real('durability_coef').notNull(),
  temp_coef: real('temp_coef').notNull()
})

export const seasons = sqliteTable('seasons', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  test_track_id: text('test_track_id').references(() => tracks.id, { onDelete: 'set null' }),
  is_active: integer('is_active', { mode: 'boolean' }).notNull().default(false),
  created_at: text('created_at').notNull(),
  start_date: text('start_date'),
  end_date: text('end_date'),
  number: integer('number')
}, table => [
  uniqueIndex('seasons_number_unique').on(table.number)
])

export const seasonRaces = sqliteTable('season_races', {
  id: text('id').primaryKey(),
  season_id: text('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  race_number: integer('race_number').notNull(),
  race_date: text('race_date')
}, table => [
  uniqueIndex('season_races_season_race_unique').on(table.season_id, table.race_number)
])

export const cars = sqliteTable('cars', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  chassis_lvl: integer('chassis_lvl'),
  engine_lvl: integer('engine_lvl'),
  front_wing_lvl: integer('front_wing_lvl'),
  rear_wing_lvl: integer('rear_wing_lvl'),
  underbody_lvl: integer('underbody_lvl'),
  sidepods_lvl: integer('sidepods_lvl'),
  radiator_lvl: integer('radiator_lvl'),
  gearbox_lvl: integer('gearbox_lvl'),
  brakes_lvl: integer('brakes_lvl'),
  suspension_lvl: integer('suspension_lvl'),
  electronics_lvl: integer('electronics_lvl'),
  chassis_wear: real('chassis_wear'),
  engine_wear: real('engine_wear'),
  front_wing_wear: real('front_wing_wear'),
  rear_wing_wear: real('rear_wing_wear'),
  underbody_wear: real('underbody_wear'),
  sidepods_wear: real('sidepods_wear'),
  radiator_wear: real('radiator_wear'),
  gearbox_wear: real('gearbox_wear'),
  brakes_wear: real('brakes_wear'),
  suspension_wear: real('suspension_wear'),
  electronics_wear: real('electronics_wear'),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('cars_user_id_unique').on(table.user_id)
])

export const drivers = sqliteTable('drivers', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  first_name: text('first_name'),
  last_name: text('last_name'),
  country: text('country'),
  concentration: integer('concentration'),
  talent: integer('talent'),
  aggression: integer('aggression'),
  experience: integer('experience'),
  technical_knowledge: integer('technical_knowledge'),
  endurance: integer('endurance'),
  charisma: integer('charisma'),
  motivation: integer('motivation'),
  reputation: integer('reputation'),
  weight_kg: real('weight_kg'),
  age: integer('age'),
  total: real('total'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('drivers_user_id_unique').on(table.user_id)
])

/**
 * Diretor técnico (DT) sob contrato do usuário, coletado do endpoint TDProfile
 * do GPRO. Espelha a tabela `drivers` (1 linha por usuário). As colunas
 * `mechanics`/`electronics`/`aerodynamics`/`experience` alimentam o cálculo do
 * ZS por peça (ver `formulas/dt.ts`); as demais são informativas.
 */
export const technicalDirectors = sqliteTable('technical_directors', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  first_name: text('first_name'),
  last_name: text('last_name'),
  country: text('country'),
  overall: integer('overall'),
  leadership: integer('leadership'),
  mechanics: integer('mechanics'),
  electronics: integer('electronics'),
  aerodynamics: integer('aerodynamics'),
  experience: integer('experience'),
  pit_coord: integer('pit_coord'),
  motivation: integer('motivation'),
  age: integer('age'),
  salary: integer('salary'),
  races_left: integer('races_left'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('technical_directors_user_id_unique').on(table.user_id)
])

export const raceData = sqliteTable('race_data', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  tire_id: text('tire_id').references(() => tires.id, { onDelete: 'set null' }),
  air_temp: real('air_temp'),
  ct_risk: real('ct_risk'),
  pit_time: real('pit_time'),
  q1_temp: real('q1_temp'),
  q1_weather: text('q1_weather'),
  q2_temp: real('q2_temp'),
  q2_weather: text('q2_weather'),
  race_temp: real('race_temp'),
  race_weather: text('race_weather'),
  pha_p: real('pha_p'),
  pha_h: real('pha_h'),
  pha_a: real('pha_a'),
  race_temp_00_30_min: real('race_temp_00_30_min'),
  race_temp_00_30_max: real('race_temp_00_30_max'),
  race_temp_30_60_min: real('race_temp_30_60_min'),
  race_temp_30_60_max: real('race_temp_30_60_max'),
  race_temp_60_90_min: real('race_temp_60_90_min'),
  race_temp_60_90_max: real('race_temp_60_90_max'),
  race_temp_90_120_min: real('race_temp_90_120_min'),
  race_temp_90_120_max: real('race_temp_90_120_max'),
  race_rain_q1_low: real('race_rain_q1_low'),
  race_rain_q1_high: real('race_rain_q1_high'),
  race_rain_q2_low: real('race_rain_q2_low'),
  race_rain_q2_high: real('race_rain_q2_high'),
  race_rain_q3_low: real('race_rain_q3_low'),
  race_rain_q3_high: real('race_rain_q3_high'),
  race_rain_q4_low: real('race_rain_q4_low'),
  race_rain_q4_high: real('race_rain_q4_high'),
  avg_temp_until_90: real('avg_temp_until_90'),
  avg_temp_until_120: real('avg_temp_until_120'),
  updated_at: text('updated_at').notNull(),
  test_temp: integer('test_temp'),
  test_weather: text('test_weather'),
  practice_laps: text('practice_laps', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  // Setup realmente usado na volta do Q1 (endpoint Practice → q1LapData).
  // Quando presente, vira a âncora para converter os setups de Q2/corrida.
  q1_setup: text('q1_setup', { mode: 'json' }).$type<{
    fw: number
    rw: number
    engine: number
    brakes: number
    gear: number
    susp: number
  } | null>()
}, table => [
  uniqueIndex('race_data_user_id_unique').on(table.user_id)
])

export const raceTelemetry = sqliteTable('race_telemetry', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: text('track_id'),
  gpro_track_id: integer('gpro_track_id'),
  track_name: text('track_name'),
  group_name: text('group_name'),
  data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  collected_at: text('collected_at').notNull(),
  // Post de origem quando a telemetria vem do fórum (extensão coletora).
  // NULL nas telemetrias sincronizadas via API do GPRO; único quando presente
  // (importação idempotente — vários NULLs são permitidos pelo SQLite).
  source_post_id: text('source_post_id')
}, table => [
  index('race_telemetry_user_id_idx').on(table.user_id),
  index('race_telemetry_collected_at_idx').on(table.collected_at),
  uniqueIndex('race_telemetry_source_post_id_unique').on(table.source_post_id)
])

/** Volta com valores observados no post do fórum (Comb%/Pneu% reais). */
export type ObservedTelemetryLap = {
  lap: number
  marked?: boolean
  fuel_percent?: number | null
  tyre_percent?: number | null
}

/** Observações por stint do fórum (km de pneu, eficiência, reabastecimento). */
export type StintObservationRow = {
  stint?: number | null
  tyre_used_km?: number | null
  tyre_no_bad_km?: number | null
  tyre_total_km?: number | null
  fuel_remaining_liters?: number | null
  fuel_efficiency_km_per_liter?: number | null
  refuel_liters?: number | null
}

/**
 * Dados que existem no post do fórum mas não no formato RaceAnalysisTelemetry:
 * staff/instalações, diretor técnico, pontos de teste, Comb%/Pneu% observados
 * por volta e km de pneu/eficiência por stint. Alimentam a calibração dos
 * cálculos de desgaste/combustível/energia (scripts/calibrate-telemetry.ts).
 */
export const forumTelemetryExtras = sqliteTable('forum_telemetry_extras', {
  telemetry_id: integer('telemetry_id')
    .primaryKey()
    .references(() => raceTelemetry.id, { onDelete: 'cascade' }),
  header_identifier: integer('header_identifier'),
  staff_facilities: text('staff_facilities', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  technical_director: text('technical_director', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  test_points: text('test_points', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  observed_laps: text('observed_laps', { mode: 'json' }).$type<ObservedTelemetryLap[] | null>(),
  stints_observations: text('stints_observations', { mode: 'json' }).$type<StintObservationRow[] | null>(),
  fuel_observations: text('fuel_observations', {
    mode: 'json'
  }).$type<{ race_consumption_liters: number | null; efficiency_km_per_liter: number | null } | null>(),
  driver_extra: text('driver_extra', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  raw_text: text('raw_text')
})

export const seasonPlanRaces = sqliteTable('season_plan_races', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season_id: text('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  race_number: integer('race_number').notNull(),
  risk: integer('risk').notNull().default(0),
  test_laps: integer('test_laps').notNull().default(0),
  actions: text('actions', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('season_plan_races_user_season_race_unique').on(
    table.user_id,
    table.season_id,
    table.race_number
  )
])

export const gproConnections = sqliteTable('gpro_connections', {
  user_id: text('user_id').primaryKey().references(() => profiles.id, { onDelete: 'cascade' }),
  token_cipher: text('token_cipher').notNull(),
  gpro_manager_id: text('gpro_manager_id'),
  gpro_name: text('gpro_name'),
  gpro_group: text('gpro_group'),
  status: text('status').$type<'ok' | 'token_invalid' | 'error'>().notNull().default('ok'),
  last_sync_at: text('last_sync_at'),
  last_quota_remaining: integer('last_quota_remaining'),
  last_error: text('last_error'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
})

export const gproSyncLogs = sqliteTable('gpro_sync_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull(),
  http_status: integer('http_status'),
  quota_remaining: integer('quota_remaining'),
  duration_ms: integer('duration_ms'),
  ok: integer('ok', { mode: 'boolean' }).notNull().default(true),
  error: text('error'),
  created_at: text('created_at').notNull()
}, table => [
  index('gpro_sync_logs_user_id_idx').on(table.user_id, table.created_at)
])

export const gproApiCache = sqliteTable('gpro_api_cache', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  endpoint_key: text('endpoint_key').notNull(),
  // Versionamento por corrida: 0 = "sem dimensão de corrida" (office, tracks, calendar etc.).
  season: integer('season').notNull().default(0),
  race_number: integer('race_number').notNull().default(0),
  payload: text('payload', { mode: 'json' }).$type<unknown>().notNull(),
  fetched_at: text('fetched_at').notNull()
}, table => [
  uniqueIndex('gpro_api_cache_user_endpoint_unique').on(
    table.user_id,
    table.endpoint_key,
    table.season,
    table.race_number
  )
])

export const gproMarketCache = sqliteTable('gpro_market_cache', {
  kind: text('kind').$type<'drivers' | 'tds'>().primaryKey(),
  source_updated_at: text('source_updated_at'),
  payload: text('payload', { mode: 'json' }).$type<unknown>().notNull(),
  fetched_at: text('fetched_at').notNull()
})

// ===== Tipos auxiliares para colunas JSON =====

export type QualyResultRow = {
  name?: string
  pos?: string
  tyre?: string
  natCode?: string
  IDM?: number
  champs?: string
  lapTime?: string
  gap?: string
  [key: string]: unknown
}

export type RaceReplayLap = {
  lapNb?: number
  managers?: Record<string, unknown[]>
  [key: string]: unknown
}

export type StandingRow = Record<string, unknown>

// ===== Fase 1: tabelas para as próximas fases (RaceSetup, RaceReplay, qualy, recordes, classificação) =====

export const raceSetups = sqliteTable('race_setups', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  set_fw_wing: integer('set_fw_wing'),
  set_rw_wing: integer('set_rw_wing'),
  set_engine: integer('set_engine'),
  set_brakes: integer('set_brakes'),
  set_gear: integer('set_gear'),
  set_susp: integer('set_susp'),
  start_fuel: integer('start_fuel'),
  fuel_stop_1: integer('fuel_stop_1'),
  fuel_stop_2: integer('fuel_stop_2'),
  fuel_stop_3: integer('fuel_stop_3'),
  fuel_stop_4: integer('fuel_stop_4'),
  fuel_stop_5: integer('fuel_stop_5'),
  start_tyres: text('start_tyres'),
  dry_tyres: text('dry_tyres'),
  dry_tyre_choice: text('dry_tyre_choice'),
  wet_tyres: text('wet_tyres'),
  wait_pit_start_rain: integer('wait_pit_start_rain'),
  wait_pit_stop_rain: integer('wait_pit_stop_rain'),
  dri_energy: integer('dri_energy'),
  risk_overtake: integer('risk_overtake'),
  risk_block: integer('risk_block'),
  risk_clear_dry: integer('risk_clear_dry'),
  risk_clear_wet: integer('risk_clear_wet'),
  risk_tech_prob: integer('risk_tech_prob'),
  start_risk: text('start_risk'),
  boost_lap_1: integer('boost_lap_1'),
  boost_lap_2: integer('boost_lap_2'),
  boost_lap_3: integer('boost_lap_3'),
  team_mate_to_let: text('team_mate_to_let'),
  pit_on_tech_prob: text('pit_on_tech_prob'),
  // Payload bruto completo do endpoint RaceSetup (campos não mapeados acima).
  raw: text('raw', { mode: 'json' }).$type<Record<string, unknown>>(),
  synced_at: text('synced_at').notNull(),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('race_setups_user_season_race_unique').on(
    table.user_id,
    table.season,
    table.race_number
  )
])

export const raceReplays = sqliteTable('race_replays', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  group_name: text('group_name'),
  is_live: integer('is_live', { mode: 'boolean' }).notNull().default(false),
  // replayData: Array<{ lapNb, managers: Record<managerId, (string|number)[]> }>
  laps: text('laps', { mode: 'json' }).$type<RaceReplayLap[]>().notNull(),
  weather: text('weather', { mode: 'json' }).$type<Record<string, unknown>[]>(),
  blocking: text('blocking', { mode: 'json' }).$type<unknown[]>(),
  collected_at: text('collected_at').notNull()
}, table => [
  uniqueIndex('race_replays_user_season_race_unique').on(
    table.user_id,
    table.season,
    table.race_number
  ),
  index('race_replays_collected_at_idx').on(table.collected_at)
])

export const qualyResults = sqliteTable('qualy_results', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  group_name: text('group_name'),
  track_id: text('track_id').references(() => tracks.id, { onDelete: 'set null' }),
  q1: text('q1', { mode: 'json' }).$type<QualyResultRow[]>(),
  q2: text('q2', { mode: 'json' }).$type<QualyResultRow[]>(),
  sg: text('sg', { mode: 'json' }).$type<QualyResultRow[]>(),
  collected_at: text('collected_at').notNull()
}, table => [
  uniqueIndex('qualy_results_user_season_race_unique').on(
    table.user_id,
    table.season,
    table.race_number
  )
])

export const trackRecords = sqliteTable('track_records', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  track_id: text('track_id').notNull().references(() => tracks.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'qualy' | 'race'>().notNull(),
  division: text('division')
    .$type<'allGroups' | 'mas' | 'pro' | 'ama' | 'roo'>()
    .notNull(),
  lap_time: text('lap_time'),
  record_holder: text('record_holder'),
  country: text('country'),
  season_race: text('season_race'),
  date: text('date'),
  fetched_at: text('fetched_at').notNull()
}, table => [
  uniqueIndex('track_records_track_kind_division_unique').on(
    table.track_id,
    table.kind,
    table.division
  )
])

export const standingsSnapshots = sqliteTable('standings_snapshots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  group_name: text('group_name').notNull(),
  entries: text('entries', { mode: 'json' }).$type<StandingRow[]>().notNull(),
  collected_at: text('collected_at').notNull()
}, table => [
  uniqueIndex('standings_user_season_group_unique').on(
    table.user_id,
    table.season,
    table.group_name
  )
])

// ===== PWA: push notifications =====

/** Assinatura de push de um dispositivo/navegador de um usuário. */
export const pushSubscriptions = sqliteTable('push_subscriptions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  // Endpoint único do push service (URL do FCM/Mozilla/Apple).
  endpoint: text('endpoint').notNull(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  user_agent: text('user_agent'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull()
}, table => [
  uniqueIndex('push_subscriptions_endpoint_unique').on(table.endpoint),
  index('push_subscriptions_user_id_idx').on(table.user_id)
])

/** Log/auditoria de notificações (também faz dedupe por user+kind+corrida+slot). */
export const notificationLogs = sqliteTable('notification_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'qualify_reminder'>().notNull(),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  // Slot do dia em que o aviso foi planejado: '08' | '12' (horário de Brasília).
  slot: text('slot').notNull(),
  status: text('status')
    .$type<'sent' | 'skipped_qualified' | 'skipped_unverified' | 'failed'>()
    .notNull(),
  // Fonte da decisão de qualificação: 'local' | 'cache' | 'api' | 'none' | 'cap' etc.
  source: text('source'),
  error: text('error'),
  sent_at: text('sent_at').notNull()
}, table => [
  uniqueIndex('notification_logs_user_kind_race_slot_unique').on(
    table.user_id,
    table.kind,
    table.season,
    table.race_number,
    table.slot
  ),
  index('notification_logs_sent_at_idx').on(table.sent_at)
])

/** Formato aceito pelo web-push para enviar a uma assinatura. */
export type PushSubscriptionRow = {
  endpoint: string
  keys: { p256dh: string; auth: string }
}
