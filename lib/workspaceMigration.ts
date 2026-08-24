import type { AppState, CostEntry, Job, OverheadEntry } from "./accounting";

function nextId(records: { id: number }[]) {
  return records.reduce((largest, record) => Math.max(largest, record.id), 0) + 1;
}

function costFingerprint(entry: CostEntry) {
  return JSON.stringify([
    entry.jobId,
    entry.kind,
    entry.entryDate,
    entry.description,
    entry.quantity,
    entry.unitCost,
    entry.hours,
    entry.hourlyRate,
    entry.amount,
    entry.createdAt ?? "",
  ]);
}

function overheadFingerprint(entry: OverheadEntry) {
  return JSON.stringify([
    entry.entryDate,
    entry.category,
    entry.description,
    entry.amount,
    entry.createdAt ?? "",
  ]);
}

function hasAccountingRecords(state: AppState) {
  return state.jobs.length > 0 || state.costEntries.length > 0 || state.overheadEntries.length > 0;
}

function hasMeaningfulSettings(state: AppState) {
  const settings = state.settings;
  return settings.businessName.trim().toLowerCase() !== "my company"
    || settings.currency !== "BDT"
    || settings.rateMode !== "direct"
    || settings.overheadBasis !== "labor_hours"
    || settings.directRate !== 0
    || settings.estimatedOverhead !== 0
    || settings.estimatedActivity !== 1;
}

export function mergeWorkspaceStates(target: AppState, source: AppState): AppState {
  const merged = structuredClone(target);
  const sourceUsesNewerSettings = !hasAccountingRecords(target)
    || (hasMeaningfulSettings(source)
      && String(source.settings.updatedAt ?? "") > String(target.settings.updatedAt ?? ""));

  if (sourceUsesNewerSettings) merged.settings = structuredClone(source.settings);

  const mappedJobIds = new Map<number, number>();
  for (const sourceJob of [...source.jobs].reverse()) {
    const existing = merged.jobs.find((job) => job.code.toLowerCase() === sourceJob.code.toLowerCase());
    if (existing) {
      mappedJobIds.set(sourceJob.id, existing.id);
      continue;
    }

    const job: Job = { ...structuredClone(sourceJob), id: nextId(merged.jobs) };
    mappedJobIds.set(sourceJob.id, job.id);
    merged.jobs.unshift(job);
  }

  const costFingerprints = new Set(merged.costEntries.map(costFingerprint));
  for (const sourceEntry of [...source.costEntries].reverse()) {
    const jobId = mappedJobIds.get(sourceEntry.jobId);
    if (!jobId) continue;
    const entry = { ...structuredClone(sourceEntry), jobId };
    const fingerprint = costFingerprint(entry);
    if (costFingerprints.has(fingerprint)) continue;
    entry.id = nextId(merged.costEntries);
    merged.costEntries.unshift(entry);
    costFingerprints.add(fingerprint);
  }

  const overheadFingerprints = new Set(merged.overheadEntries.map(overheadFingerprint));
  for (const sourceEntry of [...source.overheadEntries].reverse()) {
    const entry = structuredClone(sourceEntry);
    const fingerprint = overheadFingerprint(entry);
    if (overheadFingerprints.has(fingerprint)) continue;
    entry.id = nextId(merged.overheadEntries);
    merged.overheadEntries.unshift(entry);
    overheadFingerprints.add(fingerprint);
  }

  return merged;
}
