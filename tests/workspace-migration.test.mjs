import assert from "node:assert/strict";
import test from "node:test";
import { mergeWorkspaceStates } from "../lib/workspaceMigration.ts";

const settings = (businessName, updatedAt) => ({
  id: 1,
  businessName,
  currency: "BDT",
  rateMode: "direct",
  overheadBasis: "labor_hours",
  directRate: 100,
  estimatedOverhead: 0,
  estimatedActivity: 1,
  updatedAt,
});

const job = (id, code) => ({
  id,
  code,
  title: code,
  customer: "Customer",
  description: "",
  units: 1,
  startDate: "2026-08-22",
  dueDate: "2026-08-22",
  completedDate: null,
  status: "in_progress",
  overheadBasis: "labor_hours",
  overheadRate: 100,
  createdAt: `2026-08-22T00:00:0${id}.000Z`,
});

test("merges browser workspaces and remaps job cost references", () => {
  const target = {
    settings: settings("Older", "2026-08-22T00:00:00.000Z"),
    jobs: [job(1, "J-1")],
    costEntries: [],
    overheadEntries: [],
  };
  const source = {
    settings: settings("Newer", "2026-08-22T01:00:00.000Z"),
    jobs: [job(1, "J-2")],
    costEntries: [{
      id: 1,
      jobId: 1,
      kind: "material",
      entryDate: "2026-08-22",
      description: "Timber",
      quantity: 2,
      unitCost: 50,
      hours: 0,
      hourlyRate: 0,
      amount: 100,
      createdAt: "2026-08-22T01:00:01.000Z",
    }],
    overheadEntries: [],
  };

  const merged = mergeWorkspaceStates(target, source);
  const migratedJob = merged.jobs.find((item) => item.code === "J-2");

  assert.equal(merged.settings.businessName, "Newer");
  assert.equal(merged.jobs.length, 2);
  assert.ok(migratedJob);
  assert.equal(merged.costEntries[0].jobId, migratedJob.id);
});

test("does not duplicate jobs with the same code", () => {
  const target = { settings: settings("A", "2026-08-22"), jobs: [job(1, "J-1")], costEntries: [], overheadEntries: [] };
  const source = { settings: settings("A", "2026-08-22"), jobs: [job(9, "j-1")], costEntries: [], overheadEntries: [] };
  assert.equal(mergeWorkspaceStates(target, source).jobs.length, 1);
});

test("does not replace configured workspace settings with a late browser's defaults", () => {
  const target = { settings: settings("Bengal Manufacturing", "2026-08-22T01:00:00.000Z"), jobs: [job(1, "J-1")], costEntries: [], overheadEntries: [] };
  const source = {
    settings: { ...settings("My Company", "2026-08-22T02:00:00.000Z"), directRate: 0 },
    jobs: [job(2, "J-2")],
    costEntries: [],
    overheadEntries: [],
  };

  assert.equal(mergeWorkspaceStates(target, source).settings.businessName, "Bengal Manufacturing");
});
