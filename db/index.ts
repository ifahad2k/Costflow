import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

let initialized = false;

const databaseStatements = [
  `CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY,
    business_name TEXT NOT NULL DEFAULT 'My Company',
    currency TEXT NOT NULL DEFAULT 'BDT',
    rate_mode TEXT NOT NULL DEFAULT 'direct',
    overhead_basis TEXT NOT NULL DEFAULT 'labor_hours',
    direct_rate REAL NOT NULL DEFAULT 0,
    estimated_overhead REAL NOT NULL DEFAULT 0,
    estimated_activity REAL NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    title TEXT NOT NULL,
    customer TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    units INTEGER NOT NULL DEFAULT 1,
    start_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    completed_date TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress',
    overhead_basis TEXT NOT NULL,
    overhead_rate REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS cost_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    entry_date TEXT NOT NULL,
    description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    unit_cost REAL NOT NULL DEFAULT 0,
    hours REAL NOT NULL DEFAULT 0,
    hourly_rate REAL NOT NULL DEFAULT 0,
    amount REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS overhead_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_date TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    amount REAL NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_code ON jobs(code)",
  "CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status)",
  "CREATE INDEX IF NOT EXISTS idx_cost_entries_job_date ON cost_entries(job_id, entry_date)",
  "CREATE INDEX IF NOT EXISTS idx_overhead_entries_date ON overhead_entries(entry_date)",
];

export function getD1() {
  const workerEnv = env as unknown as { DB?: D1Database };
  if (!workerEnv.DB) throw new Error("The local database is unavailable.");
  return workerEnv.DB;
}

export async function ensureDatabase() {
  if (initialized) return;
  const d1 = getD1();
  await d1.batch(databaseStatements.map((statement) => d1.prepare(statement)));
  await d1.prepare("INSERT OR IGNORE INTO settings (id) VALUES (1)").run();
  await d1.prepare("PRAGMA optimize").run();
  initialized = true;
}

export function getDb() {
  return drizzle(getD1(), { schema });
}
