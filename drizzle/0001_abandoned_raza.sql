PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`business_name` text DEFAULT 'My Company' NOT NULL,
	`currency` text DEFAULT 'BDT' NOT NULL,
	`rate_mode` text DEFAULT 'direct' NOT NULL,
	`overhead_basis` text DEFAULT 'labor_hours' NOT NULL,
	`direct_rate` real DEFAULT 0 NOT NULL,
	`estimated_overhead` real DEFAULT 0 NOT NULL,
	`estimated_activity` real DEFAULT 1 NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_settings`("id", "business_name", "currency", "rate_mode", "overhead_basis", "direct_rate", "estimated_overhead", "estimated_activity", "updated_at") SELECT "id", "business_name", "currency", "rate_mode", "overhead_basis", "direct_rate", "estimated_overhead", "estimated_activity", "updated_at" FROM `settings`;--> statement-breakpoint
DROP TABLE `settings`;--> statement-breakpoint
ALTER TABLE `__new_settings` RENAME TO `settings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;