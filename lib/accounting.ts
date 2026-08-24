export type OverheadBasis = "labor_hours" | "labor_cost" | "machine_hours";
export type JobStatus = "draft" | "in_progress" | "completed" | "closed";
export type CostKind = "material" | "labor" | "machine";

export interface AppSettings {
  id: number;
  businessName: string;
  currency: string;
  rateMode: "direct" | "derived";
  overheadBasis: OverheadBasis;
  directRate: number;
  estimatedOverhead: number;
  estimatedActivity: number;
  updatedAt?: string;
}

export interface Job {
  id: number;
  code: string;
  title: string;
  customer: string;
  description: string;
  units: number;
  startDate: string;
  dueDate: string;
  completedDate: string | null;
  status: JobStatus;
  overheadBasis: OverheadBasis;
  overheadRate: number;
  createdAt?: string;
}

export interface CostEntry {
  id: number;
  jobId: number;
  kind: CostKind;
  entryDate: string;
  description: string;
  quantity: number;
  unitCost: number;
  hours: number;
  hourlyRate: number;
  amount: number;
  createdAt?: string;
}

export interface OverheadEntry {
  id: number;
  entryDate: string;
  category: string;
  description: string;
  amount: number;
  createdAt?: string;
}

export interface AppState {
  settings: AppSettings;
  jobs: Job[];
  costEntries: CostEntry[];
  overheadEntries: OverheadEntry[];
}

export const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function effectiveRate(settings: AppSettings) {
  if (settings.rateMode === "direct") return Math.max(0, settings.directRate);
  if (settings.estimatedActivity <= 0) return 0;
  const ratio = settings.estimatedOverhead / settings.estimatedActivity;
  return settings.overheadBasis === "labor_cost" ? ratio * 100 : ratio;
}

export function applyOverheadRuleToActiveJobs(jobs: Job[], settings: AppSettings) {
  const overheadRate = effectiveRate(settings);
  return jobs.map((job) => job.status === "draft" || job.status === "in_progress"
    ? { ...job, overheadBasis: settings.overheadBasis, overheadRate }
    : job);
}

export function entryDirectCost(entry: CostEntry) {
  if (entry.kind === "machine") return 0;
  return roundMoney(entry.amount);
}

export function jobTotals(job: Job, entries: CostEntry[]) {
  const relevant = entries.filter((entry) => entry.jobId === job.id);
  const materials = roundMoney(relevant.filter((entry) => entry.kind === "material").reduce((sum, entry) => sum + entry.amount, 0));
  const labor = roundMoney(relevant.filter((entry) => entry.kind === "labor").reduce((sum, entry) => sum + entry.amount, 0));
  const laborHours = relevant.filter((entry) => entry.kind === "labor").reduce((sum, entry) => sum + entry.hours, 0);
  const machineHours = relevant.filter((entry) => entry.kind === "machine").reduce((sum, entry) => sum + entry.hours, 0);
  const activity = job.overheadBasis === "labor_hours" ? laborHours : job.overheadBasis === "machine_hours" ? machineHours : labor;
  const overhead = roundMoney(job.overheadBasis === "labor_cost" ? activity * job.overheadRate / 100 : activity * job.overheadRate);
  const total = roundMoney(materials + labor + overhead);
  return { materials, labor, laborHours, machineHours, activity, overhead, total, unitCost: job.units > 0 ? roundMoney(total / job.units) : 0 };
}

export function overheadVariance(jobs: Job[], entries: CostEntry[], actualEntries: OverheadEntry[], start?: string, end?: string) {
  const inPeriod = (date: string) => (!start || date >= start) && (!end || date <= end);
  const filteredCosts = entries.filter((entry) => inPeriod(entry.entryDate));
  const applied = roundMoney(jobs.reduce((sum, job) => sum + jobTotals(job, filteredCosts).overhead, 0));
  const actual = roundMoney(actualEntries.filter((entry) => inPeriod(entry.entryDate)).reduce((sum, entry) => sum + entry.amount, 0));
  const difference = roundMoney(actual - applied);
  return { actual, applied, difference, status: difference > 0 ? "under" as const : difference < 0 ? "over" as const : "balanced" as const };
}

export function cogmSchedule(jobs: Job[], entries: CostEntry[], start: string, end: string) {
  const beforeStart = entries.filter((entry) => entry.entryDate < start);
  const inPeriod = entries.filter((entry) => entry.entryDate >= start && entry.entryDate <= end);
  const openAtStart = jobs.filter((job) => job.startDate < start && (!job.completedDate || job.completedDate >= start));
  const beginningWip = roundMoney(openAtStart.reduce((sum, job) => sum + jobTotals(job, beforeStart).total, 0));
  const materials = roundMoney(inPeriod.filter((entry) => entry.kind === "material").reduce((sum, entry) => sum + entry.amount, 0));
  const labor = roundMoney(inPeriod.filter((entry) => entry.kind === "labor").reduce((sum, entry) => sum + entry.amount, 0));
  const appliedOverhead = roundMoney(jobs.reduce((sum, job) => sum + jobTotals(job, inPeriod).overhead, 0));
  const manufacturingCosts = roundMoney(materials + labor + appliedOverhead);
  const totalWip = roundMoney(beginningWip + manufacturingCosts);
  const openAtEnd = jobs.filter((job) => job.startDate <= end && (!job.completedDate || job.completedDate > end));
  const throughEnd = entries.filter((entry) => entry.entryDate <= end);
  const endingWip = roundMoney(openAtEnd.reduce((sum, job) => sum + jobTotals(job, throughEnd).total, 0));
  const cogm = roundMoney(totalWip - endingWip);
  return { beginningWip, materials, labor, appliedOverhead, manufacturingCosts, totalWip, endingWip, cogm };
}

export const basisLabel = (basis: OverheadBasis) => basis === "labor_hours" ? "Direct labor hours" : basis === "labor_cost" ? "Direct labor cost" : "Machine hours";
