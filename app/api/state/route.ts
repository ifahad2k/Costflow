import { ensureDatabase, getD1 } from "../../../db";

async function snapshot() {
  const d1 = getD1();
  const [settings, jobs, costs, overhead] = await Promise.all([
    d1.prepare("SELECT id, business_name AS businessName, currency, rate_mode AS rateMode, overhead_basis AS overheadBasis, direct_rate AS directRate, estimated_overhead AS estimatedOverhead, estimated_activity AS estimatedActivity, updated_at AS updatedAt FROM settings WHERE id = 1").first(),
    d1.prepare("SELECT id, code, title, customer, description, units, start_date AS startDate, due_date AS dueDate, completed_date AS completedDate, status, overhead_basis AS overheadBasis, overhead_rate AS overheadRate, created_at AS createdAt FROM jobs ORDER BY id DESC").all(),
    d1.prepare("SELECT id, job_id AS jobId, kind, entry_date AS entryDate, description, quantity, unit_cost AS unitCost, hours, hourly_rate AS hourlyRate, amount, created_at AS createdAt FROM cost_entries ORDER BY entry_date DESC, id DESC").all(),
    d1.prepare("SELECT id, entry_date AS entryDate, category, description, amount, created_at AS createdAt FROM overhead_entries ORDER BY entry_date DESC, id DESC").all(),
  ]);
  return { settings, jobs: jobs.results, costEntries: costs.results, overheadEntries: overhead.results };
}

export async function GET() {
  try {
    await ensureDatabase();
    return Response.json(await snapshot());
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not load the workspace." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureDatabase();
    const d1 = getD1();
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action ?? "");

    if (action === "createJob") {
      const job = body.job as Record<string, unknown>;
      const code = String(job.code ?? "").trim().toUpperCase();
      const title = String(job.title ?? "").trim();
      const customer = String(job.customer ?? "").trim();
      const units = Number(job.units);
      if (!code || !title || !customer || !Number.isFinite(units) || units <= 0 || String(job.dueDate) < String(job.startDate)) {
        return Response.json({ error: "Enter a job code, job name, customer, valid quantity, and a due date after the start date." }, { status: 400 });
      }
      const settings = await d1.prepare("SELECT rate_mode AS rateMode, overhead_basis AS overheadBasis, direct_rate AS directRate, estimated_overhead AS estimatedOverhead, estimated_activity AS estimatedActivity FROM settings WHERE id = 1").first<Record<string, number | string>>();
      const basis = String(settings?.overheadBasis ?? "labor_hours");
      const derived = Number(settings?.estimatedActivity) > 0 ? Number(settings?.estimatedOverhead) / Number(settings?.estimatedActivity) : 0;
      const rate = settings?.rateMode === "derived" ? (basis === "labor_cost" ? derived * 100 : derived) : Number(settings?.directRate ?? 0);
      await d1.prepare("INSERT INTO jobs (code,title,customer,description,units,start_date,due_date,status,overhead_basis,overhead_rate) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .bind(code, title, customer, String(job.description ?? "").trim(), Math.round(units), String(job.startDate), String(job.dueDate), "in_progress", basis, rate).run();
    } else if (action === "updateJob") {
      const job = body.job as Record<string, unknown>;
      const id = Number(job.id);
      const code = String(job.code ?? "").trim().toUpperCase();
      const title = String(job.title ?? "").trim();
      const customer = String(job.customer ?? "").trim();
      const units = Number(job.units);
      if (!id || !code || !title || !customer || !Number.isFinite(units) || units <= 0 || String(job.dueDate) < String(job.startDate)) {
        return Response.json({ error: "Enter a job code, job name, customer, valid quantity, and a due date after the start date." }, { status: 400 });
      }
      await d1.prepare("UPDATE jobs SET code=?, title=?, customer=?, description=?, units=?, start_date=?, due_date=? WHERE id=?")
        .bind(code, title, customer, String(job.description ?? "").trim(), Math.round(units), String(job.startDate), String(job.dueDate), id).run();
    } else if (action === "addCost") {
      const entry = body.entry as Record<string, unknown>;
      const kind = String(entry.kind);
      const quantity = Number(entry.quantity ?? 0);
      const unitCost = Number(entry.unitCost ?? 0);
      const hours = Number(entry.hours ?? 0);
      const hourlyRate = Number(entry.hourlyRate ?? 0);
      const amount = kind === "material" ? quantity * unitCost : kind === "labor" ? hours * hourlyRate : 0;
      const invalidInputs = kind === "material" ? quantity <= 0 || unitCost < 0 : kind === "labor" ? hours <= 0 || hourlyRate < 0 : hours <= 0;
      if (!Number(entry.jobId) || !["material", "labor", "machine"].includes(kind) || !String(entry.description ?? "").trim() || invalidInputs) {
        return Response.json({ error: "Complete all required cost-entry fields with valid positive values." }, { status: 400 });
      }
      const job = await d1.prepare("SELECT status, overhead_basis AS overheadBasis FROM jobs WHERE id = ?").bind(Number(entry.jobId)).first<{ status: string; overheadBasis: string }>();
      if (!job || !["draft", "in_progress"].includes(job.status)) {
        return Response.json({ error: "Select an active job for this cost entry. Reopen a completed job before adding costs." }, { status: 400 });
      }
      if (kind === "machine" && job.overheadBasis !== "machine_hours") {
        return Response.json({ error: `Machine hours do not drive overhead for this job. It uses ${job.overheadBasis === "labor_cost" ? "direct labor cost" : "direct labor hours"}.` }, { status: 400 });
      }
      await d1.prepare("INSERT INTO cost_entries (job_id,kind,entry_date,description,quantity,unit_cost,hours,hourly_rate,amount) VALUES (?,?,?,?,?,?,?,?,?)")
        .bind(Number(entry.jobId), kind, String(entry.entryDate), String(entry.description).trim(), quantity, unitCost, hours, hourlyRate, amount).run();
    } else if (action === "addOverhead") {
      const entry = body.entry as Record<string, unknown>;
      if (!String(entry.category ?? "").trim() || Number(entry.amount) <= 0) {
        return Response.json({ error: "Choose a category and enter an overhead amount greater than zero." }, { status: 400 });
      }
      await d1.prepare("INSERT INTO overhead_entries (entry_date,category,description,amount) VALUES (?,?,?,?)")
        .bind(String(entry.entryDate), String(entry.category).trim(), String(entry.description ?? "").trim(), Number(entry.amount)).run();
    } else if (action === "updateSettings") {
      const value = body.settings as Record<string, unknown>;
      const directRate = Number(value.directRate);
      const estimatedOverhead = Number(value.estimatedOverhead);
      const estimatedActivity = Number(value.estimatedActivity);
      if (directRate < 0 || estimatedOverhead < 0 || estimatedActivity <= 0) {
        return Response.json({ error: "Overhead inputs must be valid positive numbers." }, { status: 400 });
      }
      await d1.prepare("UPDATE settings SET business_name=?, currency=?, rate_mode=?, overhead_basis=?, direct_rate=?, estimated_overhead=?, estimated_activity=?, updated_at=CURRENT_TIMESTAMP WHERE id=1")
        .bind(String(value.businessName ?? "My Company").trim(), String(value.currency ?? "BDT"), String(value.rateMode), String(value.overheadBasis), directRate, estimatedOverhead, estimatedActivity).run();
      if (body.applyToActiveJobs === true) {
        const effectiveRate = value.rateMode === "derived"
          ? (String(value.overheadBasis) === "labor_cost" ? estimatedOverhead / estimatedActivity * 100 : estimatedOverhead / estimatedActivity)
          : directRate;
        await d1.prepare("UPDATE jobs SET overhead_basis=?, overhead_rate=? WHERE status IN ('draft','in_progress')")
          .bind(String(value.overheadBasis), effectiveRate).run();
      }
    } else if (action === "updateStatus") {
      const status = String(body.status);
      if (!["draft", "in_progress", "completed", "closed"].includes(status)) return Response.json({ error: "Invalid job status." }, { status: 400 });
      const existing = await d1.prepare("SELECT status, completed_date AS completedDate FROM jobs WHERE id = ?").bind(Number(body.jobId)).first<{ status: string; completedDate: string | null }>();
      const requestedDate = String(body.completedDate ?? new Date().toISOString().slice(0, 10));
      const completedDate = status === "closed" || (status === "completed" && existing?.status === "closed")
        ? existing?.completedDate ?? requestedDate
        : status === "completed" ? requestedDate : null;
      await d1.prepare("UPDATE jobs SET status=?, completed_date=? WHERE id=?").bind(status, completedDate, Number(body.jobId)).run();
    } else if (action === "clearData") {
      await d1.batch([
        d1.prepare("DELETE FROM cost_entries"),
        d1.prepare("DELETE FROM overhead_entries"),
        d1.prepare("DELETE FROM jobs"),
        d1.prepare("DELETE FROM sqlite_sequence WHERE name IN ('jobs','cost_entries','overhead_entries')"),
      ]);
    } else {
      return Response.json({ error: "Unknown action." }, { status: 400 });
    }

    return Response.json(await snapshot());
  } catch (error) {
    const message = error instanceof Error ? error.message : "The change could not be saved.";
    const userMessage = message.includes("UNIQUE") ? "That job code already exists. Use a unique code." : message;
    return Response.json({ error: userMessage }, { status: 500 });
  }
}
