import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  businessName: text("business_name").notNull().default("My Company"),
  currency: text("currency").notNull().default("BDT"),
  rateMode: text("rate_mode").notNull().default("direct"),
  overheadBasis: text("overhead_basis").notNull().default("labor_hours"),
  directRate: real("direct_rate").notNull().default(0),
  estimatedOverhead: real("estimated_overhead").notNull().default(0),
  estimatedActivity: real("estimated_activity").notNull().default(1),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const jobs = sqliteTable("jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull(),
  title: text("title").notNull(),
  customer: text("customer").notNull(),
  description: text("description").notNull().default(""),
  units: integer("units").notNull().default(1),
  startDate: text("start_date").notNull(),
  dueDate: text("due_date").notNull(),
  completedDate: text("completed_date"),
  status: text("status").notNull().default("in_progress"),
  overheadBasis: text("overhead_basis").notNull(),
  overheadRate: real("overhead_rate").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  uniqueIndex("idx_jobs_code").on(table.code),
  index("idx_jobs_status").on(table.status),
]);

export const costEntries = sqliteTable("cost_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  jobId: integer("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  entryDate: text("entry_date").notNull(),
  description: text("description").notNull(),
  quantity: real("quantity").notNull().default(0),
  unitCost: real("unit_cost").notNull().default(0),
  hours: real("hours").notNull().default(0),
  hourlyRate: real("hourly_rate").notNull().default(0),
  amount: real("amount").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("idx_cost_entries_job_date").on(table.jobId, table.entryDate),
]);

export const overheadEntries = sqliteTable("overhead_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entryDate: text("entry_date").notNull(),
  category: text("category").notNull(),
  description: text("description").notNull().default(""),
  amount: real("amount").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("idx_overhead_entries_date").on(table.entryDate),
]);
