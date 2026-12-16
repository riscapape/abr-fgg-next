CREATE TABLE `gpro_api_cache` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`endpoint_key` text NOT NULL,
	`payload` text NOT NULL,
	`fetched_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gpro_api_cache_user_endpoint_unique` ON `gpro_api_cache` (`user_id`,`endpoint_key`);--> statement-breakpoint
CREATE TABLE `gpro_connections` (
	`user_id` text PRIMARY KEY NOT NULL,
	`token_cipher` text NOT NULL,
	`gpro_manager_id` text,
	`gpro_name` text,
	`gpro_group` text,
	`status` text DEFAULT 'ok' NOT NULL,
	`last_sync_at` text,
	`last_quota_remaining` integer,
	`last_error` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `gpro_sync_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`http_status` integer,
	`quota_remaining` integer,
	`duration_ms` integer,
	`ok` integer DEFAULT true NOT NULL,
	`error` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `gpro_sync_logs_user_id_idx` ON `gpro_sync_logs` (`user_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `tracks` ADD `gpro_id` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `tracks_gpro_id_unique` ON `tracks` (`gpro_id`);