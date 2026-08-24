import assert from "node:assert/strict";
import test from "node:test";
import { applyOverheadRuleToActiveJobs, cogmSchedule, effectiveRate, jobTotals, overheadVariance } from "../lib/accounting.ts";

const job = { id: 1, code: "J-1", title: "Test", customer: "Client", description: "", units: 10, startDate: "2026-01-01", dueDate: "2026-01-31", completedDate: "2026-01-20", status: "completed", overheadBasis: "labor_hours", overheadRate: 50 };
const entries = [
  { id: 1, jobId: 1, kind: "material", entryDate: "2026-01-05", description: "Material", quantity: 4, unitCost: 100, hours: 0, hourlyRate: 0, amount: 400 },
  { id: 2, jobId: 1, kind: "labor", entryDate: "2026-01-06", description: "Labor", quantity: 0, unitCost: 0, hours: 5, hourlyRate: 20, amount: 100 },
];

test("calculates a complete job cost sheet", () => {
  assert.deepEqual(jobTotals(job, entries), { materials: 400, labor: 100, laborHours: 5, machineHours: 0, activity: 5, overhead: 250, total: 750, unitCost: 75 });
});

test("supports derived labor-cost overhead percentages", () => {
  assert.equal(effectiveRate({ id: 1, businessName: "A", currency: "USD", rateMode: "derived", overheadBasis: "labor_cost", directRate: 0, estimatedOverhead: 8000, estimatedActivity: 10000 }), 80);
});

test("labels actual overhead above applied overhead as under-applied", () => {
  const result = overheadVariance([job], entries, [{ id: 1, entryDate: "2026-01-10", category: "Rent", description: "", amount: 300 }], "2026-01-01", "2026-01-31");
  assert.deepEqual(result, { actual: 300, applied: 250, difference: 50, status: "under" });
});

test("produces COGM for a job completed inside the period", () => {
  const result = cogmSchedule([job], entries, "2026-01-01", "2026-01-31");
  assert.equal(result.endingWip, 0);
  assert.equal(result.cogm, 750);
});

test("applies a new overhead rule only to active jobs when requested", () => {
  const active = { ...job, id: 2, status: "in_progress", completedDate: null, overheadRate: 50 };
  const settings = { id: 1, businessName: "A", currency: "BDT", rateMode: "derived", overheadBasis: "machine_hours", directRate: 0, estimatedOverhead: 1200, estimatedActivity: 40 };
  const result = applyOverheadRuleToActiveJobs([job, active], settings);

  assert.equal(result[0].overheadBasis, "labor_hours");
  assert.equal(result[0].overheadRate, 50);
  assert.equal(result[1].overheadBasis, "machine_hours");
  assert.equal(result[1].overheadRate, 30);
});
