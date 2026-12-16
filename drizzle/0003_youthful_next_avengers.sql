CREATE TABLE `qualy_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`season` integer NOT NULL,
	`race_number` integer NOT NULL,
	`group_name` text,
	`track_id` text,
	`q1` text,
	`q2` text,
	`sg` text,
	`collected_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `qualy_results_user_season_race_unique` ON `qualy_results` (`user_id`,`season`,`race_number`);--> statement-breakpoint
CREATE TABLE `race_replays` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`season` integer NOT NULL,
	`race_number` integer NOT NULL,
	`track_id` text,
	`group_name` text,
	`is_live` integer DEFAULT false NOT NULL,
	`laps` text NOT NULL,
	`weather` text,
	`blocking` text,
	`collected_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `race_replays_user_season_race_unique` ON `race_replays` (`user_id`,`season`,`race_number`);--> statement-breakpoint
CREATE INDEX `race_replays_collected_at_idx` ON `race_replays` (`collected_at`);--> statement-breakpoint
CREATE TABLE `race_setups` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`season` integer NOT NULL,
	`race_number` integer NOT NULL,
	`track_id` text,
	`set_fw_wing` integer,
	`set_rw_wing` integer,
	`set_engine` integer,
	`set_brakes` integer,
	`set_gear` integer,
	`set_susp` integer,
	`start_fuel` integer,
	`fuel_stop_1` integer,
	`fuel_stop_2` integer,
	`fuel_stop_3` integer,
	`fuel_stop_4` integer,
	`fuel_stop_5` integer,
	`start_tyres` text,
	`dry_tyres` text,
	`dry_tyre_choice` text,
	`wet_tyres` text,
	`wait_pit_start_rain` integer,
	`wait_pit_stop_rain` integer,
	`dri_energy` integer,
	`risk_overtake` integer,
	`risk_block` integer,
	`risk_clear_dry` integer,
	`risk_clear_wet` integer,
	`risk_tech_prob` integer,
	`start_risk` text,
	`boost_lap_1` integer,
	`boost_lap_2` integer,
	`boost_lap_3` integer,
	`team_mate_to_let` text,
	`pit_on_tech_prob` text,
	`raw` text,
	`synced_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `race_setups_user_season_race_unique` ON `race_setups` (`user_id`,`season`,`race_number`);--> statement-breakpoint
CREATE TABLE `standings_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`season` integer NOT NULL,
	`group_name` text NOT NULL,
	`entries` text NOT NULL,
	`collected_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `standings_user_season_group_unique` ON `standings_snapshots` (`user_id`,`season`,`group_name`);--> statement-breakpoint
CREATE TABLE `track_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`track_id` text NOT NULL,
	`kind` text NOT NULL,
	`division` text NOT NULL,
	`lap_time` text,
	`record_holder` text,
	`country` text,
	`season_race` text,
	`date` text,
	`fetched_at` text NOT NULL,
	FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `track_records_track_kind_division_unique` ON `track_records` (`track_id`,`kind`,`division`);--> statement-breakpoint
DROP INDEX `gpro_api_cache_user_endpoint_unique`;--> statement-breakpoint
ALTER TABLE `gpro_api_cache` ADD `season` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `gpro_api_cache` ADD `race_number` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `gpro_api_cache_user_endpoint_unique` ON `gpro_api_cache` (`user_id`,`endpoint_key`,`season`,`race_number`);