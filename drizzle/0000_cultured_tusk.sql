CREATE TABLE `api_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` text NOT NULL,
	`last_used_at` text,
	`revoked_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_tokens_token_hash_unique` ON `api_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `api_tokens_user_id_idx` ON `api_tokens` (`user_id`);--> statement-breakpoint
CREATE TABLE `cars` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`chassis_lvl` integer,
	`engine_lvl` integer,
	`front_wing_lvl` integer,
	`rear_wing_lvl` integer,
	`underbody_lvl` integer,
	`sidepods_lvl` integer,
	`radiator_lvl` integer,
	`gearbox_lvl` integer,
	`brakes_lvl` integer,
	`suspension_lvl` integer,
	`electronics_lvl` integer,
	`chassis_wear` real,
	`engine_wear` real,
	`front_wing_wear` real,
	`rear_wing_wear` real,
	`underbody_wear` real,
	`sidepods_wear` real,
	`radiator_wear` real,
	`gearbox_wear` real,
	`brakes_wear` real,
	`suspension_wear` real,
	`electronics_wear` real,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cars_user_id_unique` ON `cars` (`user_id`);--> statement-breakpoint
CREATE TABLE `drivers` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`first_name` text,
	`last_name` text,
	`country` text,
	`concentration` integer,
	`talent` integer,
	`aggression` integer,
	`experience` integer,
	`technical_knowledge` integer,
	`endurance` integer,
	`charisma` integer,
	`motivation` integer,
	`reputation` integer,
	`weight_kg` real,
	`age` integer,
	`total` real,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drivers_user_id_unique` ON `drivers` (`user_id`);--> statement-breakpoint
CREATE TABLE `password_reset_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `password_reset_tokens_user_id_idx` ON `password_reset_tokens` (`user_id`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text DEFAULT '' NOT NULL,
	`full_name` text,
	`gpro_manager_id` text,
	`role` text DEFAULT 'user' NOT NULL,
	`created_at` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_email_unique` ON `profiles` (`email`);--> statement-breakpoint
CREATE TABLE `race_data` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`track_id` text,
	`tire_id` text,
	`air_temp` real,
	`ct_risk` real,
	`pit_time` real,
	`q1_temp` real,
	`q1_weather` text,
	`q2_temp` real,
	`q2_weather` text,
	`race_temp` real,
	`race_weather` text,
	`pha_p` real,
	`pha_h` real,
	`pha_a` real,
	`race_temp_00_30_min` real,
	`race_temp_00_30_max` real,
	`race_temp_30_60_min` real,
	`race_temp_30_60_max` real,
	`race_temp_60_90_min` real,
	`race_temp_60_90_max` real,
	`race_temp_90_120_min` real,
	`race_temp_90_120_max` real,
	`avg_temp_until_90` real,
	`avg_temp_until_120` real,
	`updated_at` text NOT NULL,
	`test_temp` integer,
	`test_weather` text,
	`practice_laps` text,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`tire_id`) REFERENCES `tires`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `race_data_user_id_unique` ON `race_data` (`user_id`);--> statement-breakpoint
CREATE TABLE `race_telemetry` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`season` integer NOT NULL,
	`race_number` integer NOT NULL,
	`track_id` integer,
	`gpro_track_id` integer,
	`track_name` text,
	`group_name` text,
	`data` text NOT NULL,
	`collected_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `race_telemetry_user_id_idx` ON `race_telemetry` (`user_id`);--> statement-breakpoint
CREATE INDEX `race_telemetry_collected_at_idx` ON `race_telemetry` (`collected_at`);--> statement-breakpoint
CREATE TABLE `season_plan_races` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`season_id` text NOT NULL,
	`race_number` integer NOT NULL,
	`risk` integer DEFAULT 0 NOT NULL,
	`test_laps` integer DEFAULT 0 NOT NULL,
	`actions` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `season_plan_races_user_season_race_unique` ON `season_plan_races` (`user_id`,`season_id`,`race_number`);--> statement-breakpoint
CREATE TABLE `season_races` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`track_id` text,
	`race_number` integer NOT NULL,
	`race_date` text,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `season_races_season_race_unique` ON `season_races` (`season_id`,`race_number`);--> statement-breakpoint
CREATE TABLE `seasons` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`test_track_id` text,
	`is_active` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`start_date` text,
	`end_date` text,
	`number` integer,
	FOREIGN KEY (`test_track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `seasons_number_unique` ON `seasons` (`number`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `tires` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`dry_grip` integer NOT NULL,
	`wet_grip` integer NOT NULL,
	`ideal_temp` integer NOT NULL,
	`durability` integer NOT NULL,
	`warmup` integer NOT NULL,
	`price` integer NOT NULL,
	`durability_coef` real NOT NULL,
	`temp_coef` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tracks` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`country` text,
	`distance_km` real,
	`laps` integer,
	`lap_length_km` real,
	`power_req` integer,
	`handling_req` integer,
	`acceleration_req` integer,
	`downforce` text,
	`overtaking` text,
	`suspension_req` text,
	`grip` text,
	`fuel_consumption` text,
	`tire_wear` text,
	`pit_lane_time` real,
	`corners` integer,
	`rain_coef` real,
	`durability_coef` real,
	`tire_coef` real,
	`setup_wing` integer,
	`setup_engine` integer,
	`setup_brakes` integer,
	`setup_gear` integer,
	`setup_suspension` integer,
	`setup_split` integer,
	`base_wing` real,
	`total_wear` real,
	`wear_chassis` real,
	`wear_engine` real,
	`wear_front_wing` real,
	`wear_rear_wing` real,
	`wear_underbody` real,
	`wear_sidepods` real,
	`wear_radiator` real,
	`wear_gearbox` real,
	`wear_brakes` real,
	`wear_suspension` real,
	`wear_electronics` real
);
