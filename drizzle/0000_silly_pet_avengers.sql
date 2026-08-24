CREATE TABLE `cost_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` integer NOT NULL,
	`kind` text NOT NULL,
	`entry_date` text NOT NULL,
	`description` text NOT NULL,
	`quantity` real DEFAULT 0 NOT NULL,
	`unit_cost` real DEFAULT 0 NOT NULL,
	`hours` real DEFAULT 0 NOT NULL,
	`hourly_rate` real DEFAULT 0 NOT NULL,
	`amount` real DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_cost_entries_job_date` ON `cost_entries` (`job_id`,`entry_date`);--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`title` text NOT NULL,
	`customer` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`units` integer DEFAULT 1 NOT NULL,
	`start_date` text NOT NULL,
	`due_date` text NOT NULL,
	`completed_date` text,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`overhead_basis` text NOT NULL,
	`overhead_rate` real NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_jobs_code` ON `jobs` (`code`);--> statement-breakpoint
CREATE INDEX `idx_jobs_status` ON `jobs` (`status`);--> statement-breakpoint
CREATE TABLE `overhead_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entry_date` text NOT NULL,
	`category` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`amount` real NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_overhead_entries_date` ON `overhead_entries` (`entry_date`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`business_name` text DEFAULT 'Accounting Co.' NOT NULL,
	`currency` text DEFAULT 'BDT' NOT NULL,
	`rate_mode` text DEFAULT 'direct' NOT NULL,
	`overhead_basis` text DEFAULT 'labor_hours' NOT NULL,
	`direct_rate` real DEFAULT 650 NOT NULL,
	`estimated_overhead` real DEFAULT 390000 NOT NULL,
	`estimated_activity` real DEFAULT 600 NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
