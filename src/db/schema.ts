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
})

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
  avg_temp_until_90: real('avg_temp_until_90'),
  avg_temp_until_120: real('avg_temp_until_120'),
  updated_at: text('updated_at').notNull(),
  test_temp: integer('test_temp'),
  test_weather: text('test_weather'),
  practice_laps: text('practice_laps', { mode: 'json' }).$type<Record<string, unknown> | null>()
}, table => [
  uniqueIndex('race_data_user_id_unique').on(table.user_id)
])

export const raceTelemetry = sqliteTable('race_telemetry', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  user_id: text('user_id').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
  season: integer('season').notNull(),
  race_number: integer('race_number').notNull(),
  track_id: integer('track_id'),
  gpro_track_id: integer('gpro_track_id'),
  track_name: text('track_name'),
  group_name: text('group_name'),
  data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  collected_at: text('collected_at').notNull()
}, table => [
  index('race_telemetry_user_id_idx').on(table.user_id),
  index('race_telemetry_collected_at_idx').on(table.collected_at)
])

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
