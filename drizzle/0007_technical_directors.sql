CREATE TABLE `technical_directors` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`first_name` text,
	`last_name` text,
	`country` text,
	`overall` integer,
	`leadership` integer,
	`mechanics` integer,
	`electronics` integer,
	`aerodynamics` integer,
	`experience` integer,
	`pit_coord` integer,
	`motivation` integer,
	`age` integer,
	`salary` integer,
	`races_left` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `technical_directors_user_id_unique` ON `technical_directors` (`user_id`);