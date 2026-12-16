CREATE TABLE `gpro_market_cache` (
	`kind` text PRIMARY KEY NOT NULL,
	`source_updated_at` text,
	`payload` text NOT NULL,
	`fetched_at` text NOT NULL
);
