CREATE TABLE `forum_telemetry_extras` (
	`telemetry_id` integer PRIMARY KEY NOT NULL,
	`header_identifier` integer,
	`staff_facilities` text,
	`technical_director` text,
	`test_points` text,
	`observed_laps` text,
	`stints_observations` text,
	`fuel_observations` text,
	`driver_extra` text,
	`raw_text` text,
	FOREIGN KEY (`telemetry_id`) REFERENCES `race_telemetry`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `race_telemetry` ADD `source_post_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `race_telemetry_source_post_id_unique` ON `race_telemetry` (`source_post_id`);