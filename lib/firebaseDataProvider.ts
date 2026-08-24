import { initializeApp } from "firebase/app";
import { doc, getDoc, getFirestore, onSnapshot, runTransaction, setDoc } from "firebase/firestore";
import { applyOverheadRuleToActiveJobs, effectiveRate, roundMoney, type AppSettings, type AppState, type Job, type OverheadBasis } from "./accounting";
import type { DataProvider } from "./dataProvider";
import { mergeWorkspaceStates } from "./workspaceMigration";

const firebaseConfig = {
  projectId: "costflow-job-costing-0822",
  appId: "1:301316865967:web:bd7a13aa60b83f4535f95a",
  storageBucket: "costflow-job-costing-0822.firebasestorage.app",
  apiKey: "AIzaSyAkDOXczuDw4zfYPFBbZTN_w1VIwyo-0v0",
  authDomain: "costflow-job-costing-0822.firebaseapp.com",
  messagingSenderId: "301316865967",
};

const app = initializeApp(firebaseConfig);
const database = getFirestore(app);
const SHARED_WORKSPACE_ID = "company-main";
const LEGACY_WORKSPACE_KEY = "costflow-firebase-workspace";

type FirestoreWorkspace = AppState & {
  migrationSources?: string[];
  updatedAt?: string;
};

const emptyState = (): AppState => ({
  settings: {
    id: 1,
    businessName: "My Company",
    currency: "BDT",
    rateMode: "direct",
    overheadBasis: "labor_hours",
    directRate: 0,
    estimatedOverhead: 0,
    estimatedActivity: 1,
    updatedAt: new Date().toISOString(),
  },
  jobs: [],
  costEntries: [],
  overheadEntries: [],
});

function workspaceReference() {
  return doc(database, "workspaces", SHARED_WORKSPACE_ID);
}

function stateFromDocument(value: FirestoreWorkspace): AppState {
  return {
    settings: value.settings,
    jobs: value.jobs,
    costEntries: value.costEntries,
    overheadEntries: value.overheadEntries,
  };
}

async function loadSharedWorkspace() {
  const reference = workspaceReference();
  const legacyWorkspaceId = window.localStorage.getItem(LEGACY_WORKSPACE_KEY);

  if (!legacyWorkspaceId) {
    const snapshot = await getDoc(reference);
    if (snapshot.exists()) return stateFromDocument(snapshot.data() as FirestoreWorkspace);
    const initial = emptyState();
    await setDoc(reference, { ...initial, migrationSources: [], updatedAt: new Date().toISOString() });
    return initial;
  }

  const legacyReference = doc(database, "workspaces", legacyWorkspaceId);
  const migrated = await runTransaction(database, async (transaction) => {
    const sharedSnapshot = await transaction.get(reference);
    const legacySnapshot = await transaction.get(legacyReference);
    const sharedDocument = sharedSnapshot.exists()
      ? sharedSnapshot.data() as FirestoreWorkspace
      : { ...emptyState(), migrationSources: [] };
    const migrationSources = sharedDocument.migrationSources ?? [];

    if (!legacySnapshot.exists() || migrationSources.includes(legacyWorkspaceId)) {
      if (!sharedSnapshot.exists()) {
        transaction.set(reference, { ...sharedDocument, migrationSources, updatedAt: new Date().toISOString() });
      }
      return stateFromDocument(sharedDocument);
    }

    const next = mergeWorkspaceStates(
      stateFromDocument(sharedDocument),
      stateFromDocument(legacySnapshot.data() as FirestoreWorkspace),
    );
    transaction.set(reference, {
      ...next,
      migrationSources: [...migrationSources, legacyWorkspaceId],
      updatedAt: new Date().toISOString(),
    });
    return next;
  });

  window.localStorage.removeItem(LEGACY_WORKSPACE_KEY);
  return migrated;
}

function nextId(records: { id: number }[]) {
  return records.reduce((largest, record) => Math.max(largest, record.id), 0) + 1;
}

function asRecord(value: unknown) {
  if (!value || typeof value !== "object") throw new Error("The submitted information is incomplete.");
  return value as Record<string, unknown>;
}

function applyAction(current: AppState, payload: Record<string, unknown>): AppState {
  const state = structuredClone(current);
  const action = String(payload.action ?? "");

  if (action === "createJob") {
    const value = asRecord(payload.job);
    const code = String(value.code ?? "").trim().toUpperCase();
    const title = String(value.title ?? "").trim();
    const customer = String(value.customer ?? "").trim();
    const units = Number(value.units);
    const startDate = String(value.startDate ?? "");
    const dueDate = String(value.dueDate ?? "");
    if (!code || !title || !customer || !Number.isFinite(units) || units <= 0 || !startDate || dueDate < startDate) throw new Error("Enter a job code, job name, customer, valid quantity, and a due date after the start date.");
    if (state.jobs.some((job) => job.code.toLowerCase() === code.toLowerCase())) throw new Error("That job code already exists. Use a unique code.");
    const job: Job = {
      id: nextId(state.jobs), code, title, customer,
      description: String(value.description ?? "").trim(),
      units: Math.round(units), startDate, dueDate, completedDate: null,
      status: "in_progress",
      overheadBasis: state.settings.overheadBasis,
      overheadRate: effectiveRate(state.settings),
      createdAt: new Date().toISOString(),
    };
    state.jobs.unshift(job);
  } else if (action === "updateJob") {
    const value = asRecord(payload.job);
    const job = state.jobs.find((item) => item.id === Number(value.id));
    const code = String(value.code ?? "").trim().toUpperCase();
    const title = String(value.title ?? "").trim();
    const customer = String(value.customer ?? "").trim();
    const units = Number(value.units);
    const startDate = String(value.startDate ?? "");
    const dueDate = String(value.dueDate ?? "");
    if (!job || !code || !title || !customer || !Number.isFinite(units) || units <= 0 || !startDate || dueDate < startDate) throw new Error("Enter a job code, job name, customer, valid quantity, and a due date after the start date.");
    if (state.jobs.some((item) => item.id !== job.id && item.code.toLowerCase() === code.toLowerCase())) throw new Error("That job code already exists. Use a unique code.");
    Object.assign(job, {
      code, title, customer,
      description: String(value.description ?? "").trim(),
      units: Math.round(units), startDate, dueDate,
    });
  } else if (action === "addCost") {
    const value = asRecord(payload.entry);
    const jobId = Number(value.jobId);
    const kind = String(value.kind);
    const quantity = Number(value.quantity ?? 0);
    const unitCost = Number(value.unitCost ?? 0);
    const hours = Number(value.hours ?? 0);
    const hourlyRate = Number(value.hourlyRate ?? 0);
    const description = String(value.description ?? "").trim();
    const job = state.jobs.find((item) => item.id === jobId);
    if (!job || !["draft", "in_progress"].includes(job.status)) throw new Error("Select an active job for this cost entry. Reopen a completed job before adding costs.");
    if (kind === "machine" && job.overheadBasis !== "machine_hours") throw new Error(`Machine hours do not drive overhead for ${job.code}. This job uses ${job.overheadBasis === "labor_cost" ? "direct labor cost" : "direct labor hours"}.`);
    const invalid = kind === "material" ? quantity <= 0 || unitCost < 0 : kind === "labor" ? hours <= 0 || hourlyRate < 0 : kind === "machine" ? hours <= 0 : true;
    if (!description || invalid) throw new Error("Complete all required cost-entry fields with valid positive values.");
    state.costEntries.unshift({
      id: nextId(state.costEntries), jobId, kind: kind as "material" | "labor" | "machine",
      entryDate: String(value.entryDate), description, quantity, unitCost, hours, hourlyRate,
      amount: roundMoney(kind === "material" ? quantity * unitCost : kind === "labor" ? hours * hourlyRate : 0),
      createdAt: new Date().toISOString(),
    });
  } else if (action === "addOverhead") {
    const value = asRecord(payload.entry);
    const category = String(value.category ?? "").trim();
    const amount = Number(value.amount);
    if (!category || amount <= 0) throw new Error("Choose a category and enter an overhead amount greater than zero.");
    state.overheadEntries.unshift({
      id: nextId(state.overheadEntries), entryDate: String(value.entryDate), category,
      description: String(value.description ?? "").trim(), amount: roundMoney(amount),
      createdAt: new Date().toISOString(),
    });
  } else if (action === "updateSettings") {
    const value = asRecord(payload.settings);
    const directRate = Number(value.directRate);
    const estimatedOverhead = Number(value.estimatedOverhead);
    const estimatedActivity = Number(value.estimatedActivity);
    if (directRate < 0 || estimatedOverhead < 0 || estimatedActivity <= 0) throw new Error("Overhead inputs must be valid positive numbers.");
    state.settings = {
      ...state.settings,
      businessName: String(value.businessName ?? "My Company").trim(),
      currency: String(value.currency ?? "BDT"),
      rateMode: value.rateMode === "derived" ? "derived" : "direct",
      overheadBasis: String(value.overheadBasis) as OverheadBasis,
      directRate, estimatedOverhead, estimatedActivity,
      updatedAt: new Date().toISOString(),
    } satisfies AppSettings;
    if (payload.applyToActiveJobs === true) state.jobs = applyOverheadRuleToActiveJobs(state.jobs, state.settings);
  } else if (action === "updateStatus") {
    const job = state.jobs.find((item) => item.id === Number(payload.jobId));
    const status = String(payload.status);
    if (!job || !["draft", "in_progress", "completed", "closed"].includes(status)) throw new Error("Invalid job status.");
    const previousStatus = job.status;
    const previousCompletedDate = job.completedDate;
    job.status = status as Job["status"];
    job.completedDate = status === "closed" || (status === "completed" && previousStatus === "closed")
      ? previousCompletedDate ?? String(payload.completedDate ?? new Date().toISOString().slice(0, 10))
      : status === "completed"
        ? String(payload.completedDate ?? new Date().toISOString().slice(0, 10))
        : null;
  } else if (action === "clearData") {
    state.jobs = [];
    state.costEntries = [];
    state.overheadEntries = [];
  } else {
    throw new Error("Unknown action.");
  }

  return state;
}

export const firebaseDataProvider: DataProvider = {
  async load() {
    return loadSharedWorkspace();
  },
  async post(payload) {
    const reference = workspaceReference();
    return runTransaction(database, async (transaction) => {
      const snapshot = await transaction.get(reference);
      const currentDocument = snapshot.exists()
        ? snapshot.data() as FirestoreWorkspace
        : { ...emptyState(), migrationSources: [] };
      const current = stateFromDocument(currentDocument);
      const next = applyAction(current, payload);
      transaction.set(reference, {
        ...next,
        migrationSources: currentDocument.migrationSources ?? [],
        updatedAt: new Date().toISOString(),
      });
      return next;
    });
  },
  subscribe(onData, onError) {
    return onSnapshot(workspaceReference(), (snapshot) => {
      if (snapshot.exists()) onData(stateFromDocument(snapshot.data() as FirestoreWorkspace));
    }, (error) => onError(error));
  },
};
