"use client";

import {
  Activity, AlertCircle, ArrowRight, BarChart3, BookOpenCheck, BriefcaseBusiness,
  Archive, Calculator, CalendarDays, Check, CheckCircle2, ChevronRight, CircleHelp,
  Clock3, FileChartColumn, FileText, Layers3, LayoutDashboard, Menu, Moon, PackageCheck,
  PencilLine, Plus, Printer, ReceiptText, RefreshCcw, Search, Settings2, Sparkles, Sun, TrendingUp,
  WalletCards, X, Zap,
} from "lucide-react";
import { CSSProperties, ReactNode, useEffect, useMemo, useState } from "react";
import {
  AppSettings, AppState, basisLabel, cogmSchedule, CostEntry, effectiveRate,
  Job, jobTotals, overheadVariance, OverheadBasis,
} from "../lib/accounting";
import { apiDataProvider, type DataProvider } from "../lib/dataProvider";
import { dateInputValue, monthPeriod } from "../lib/dateUtils";

type View = "overview" | "jobs" | "costs" | "overhead" | "reports" | "help" | "settings";
type Modal = "job" | "editJob" | "cost" | "overhead" | "detail" | null;
type ReportView = "all" | "cogm" | "variance" | "jobs";
type TourStep = { view: View; target: string; eyebrow: string; title: string; copy: string; hint: string };

const now = new Date();
const today = dateInputValue(now);
const currentMonth = monthPeriod(now);
const appOpenedAt = now.getTime();

const navigation = [
  { id: "overview" as View, label: "Overview", icon: LayoutDashboard },
  { id: "jobs" as View, label: "Jobs", icon: BriefcaseBusiness },
  { id: "costs" as View, label: "Cost entries", icon: WalletCards },
  { id: "overhead" as View, label: "Overhead", icon: Calculator },
  { id: "reports" as View, label: "Reports", icon: FileChartColumn },
];

const tourSteps: TourStep[] = [
  { view: "help", target: "tour-introduction", eyebrow: "Welcome", title: "Learn CostFlow by walking through it", copy: "This guided tour moves through every important workspace without changing any accounting data.", hint: "Use Next and Back at your own pace. You can exit at any time." },
  { view: "overview", target: "global-actions", eyebrow: "Workspace controls", title: "Search, change the theme, or create a job", copy: "Search can find jobs from a code, customer, job description, or even a cost-entry description. The theme button switches between light and dark mode.", hint: "New job is always available in the top-right corner." },
  { view: "overview", target: "overview-metrics", eyebrow: "Step 1 · Monitor", title: "Start with the live costing overview", copy: "These cards summarize active jobs, work in process, overhead variance, and cost of goods manufactured from the records stored in Firestore.", hint: "Nothing here is manually entered—the values recalculate automatically." },
  { view: "jobs", target: "jobs-workspace", eyebrow: "Step 2 · Create", title: "Create and manage production jobs", copy: "Every job keeps its customer, dates, quantity, status, direct costs, applied overhead, and unit cost together.", hint: "Open any row for its full cost sheet, editing, completion, and archive controls." },
  { view: "costs", target: "cost-workspace", eyebrow: "Step 3 · Record", title: "Record materials, labor, and machine activity", copy: "Choose an active job and enter the source details. CostFlow calculates direct cost and applies the job’s saved overhead rule.", hint: "Completed jobs stay read-only until you intentionally reopen them." },
  { view: "overhead", target: "overhead-workspace", eyebrow: "Step 4 · Allocate", title: "Configure and monitor manufacturing overhead", copy: "Set a direct or estimated overhead rate, select the allocation base, and record actual factory overhead for variance analysis.", hint: "New jobs remember the rate in effect when they are created." },
  { view: "reports", target: "reports-workspace", eyebrow: "Step 5 · Report", title: "Generate COGM and overhead reports", copy: "Choose the reporting period to produce a Cost of Goods Manufactured schedule and compare actual overhead with applied overhead.", hint: "Finished job cost sheets remain available to open and print." },
  { view: "settings", target: "settings-workspace", eyebrow: "Step 6 · Personalize", title: "Set your business name and report currency", copy: "Workspace settings control the company name and currency displayed throughout the app and on reports.", hint: "The data-management action is intentionally separated and requires confirmation." },
  { view: "help", target: "tour-introduction", eyebrow: "Tour complete", title: "You are ready to use CostFlow", copy: "The normal workflow is: configure overhead, create a job, record costs, complete the job, then review the reports.", hint: "You can restart this tour from the How to use page whenever you need it." },
];

const blankState: AppState = {
  settings: { id: 1, businessName: "My Company", currency: "BDT", rateMode: "direct", overheadBasis: "labor_hours", directRate: 0, estimatedOverhead: 0, estimatedActivity: 1 },
  jobs: [], costEntries: [], overheadEntries: [],
};

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

function statusLabel(status: Job["status"]) {
  return status === "in_progress" ? "In progress" : status === "closed" ? "Archived" : status.charAt(0).toUpperCase() + status.slice(1);
}

function pluralize(count: number, singular: string, plural = `${singular}s`) {
  return count === 1 ? singular : plural;
}

function Card({ children, className = "", tour }: { children: ReactNode; className?: string; tour?: string }) {
  return <section className={`card ${className}`} data-tour={tour}>{children}</section>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function EmptyState({ icon, title, copy, action }: { icon: ReactNode; title: string; copy: string; action?: ReactNode }) {
  return <div className="empty-state"><span>{icon}</span><h3>{title}</h3><p>{copy}</p>{action}</div>;
}

function TourOverlay({ step, index, total, previous, next, close }: { step: TourStep; index: number; total: number; previous: () => void; next: () => void; close: () => void }) {
  const [spotlight, setSpotlight] = useState<CSSProperties | null>(null);

  useEffect(() => {
    let settleTimer = 0;
    const update = () => {
      const element = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (!element) { setSpotlight(null); return; }
      const bounds = element.getBoundingClientRect();
      const padding = 8;
      const left = Math.max(padding, bounds.left - padding);
      const top = Math.max(padding, bounds.top - padding);
      const right = Math.min(window.innerWidth - padding, bounds.right + padding);
      const bottom = Math.min(window.innerHeight - padding, bounds.bottom + padding);
      setSpotlight({ left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) });
    };
    const revealTimer = window.setTimeout(() => {
      const element = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
      settleTimer = window.setTimeout(update, 260);
    }, 80);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step.target]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft" && index > 0) previous();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [close, index, next, previous]);

  const last = index === total - 1;
  return <div className="tour-layer"><div className="tour-blocker" aria-hidden="true" />{spotlight && <div className="tour-spotlight" style={spotlight} aria-hidden="true" />}<section className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-copy"><div className="tour-card-head"><span>{step.eyebrow}</span><button onClick={close} aria-label="Exit guided tour"><X size={19} /></button></div><div className="tour-progress" aria-label={`Tour step ${index + 1} of ${total}`}><i style={{ width: `${(index + 1) / total * 100}%` }} /></div><p className="tour-count">{index + 1} of {total}</p><h2 id="tour-title">{step.title}</h2><p id="tour-copy">{step.copy}</p><div className="tour-hint"><Sparkles size={17} /><span>{step.hint}</span></div><div className="tour-actions"><button className="text-button" onClick={close}>Skip tour</button><span>{index > 0 && <button className="secondary-button" onClick={previous}>Back</button>}<button className="primary-button" onClick={next}>{last ? "Finish tour" : "Next"}<ArrowRight size={17} /></button></span></div></section></div>;
}

export default function AccountingApp({ provider = apiDataProvider }: { provider?: DataProvider }) {
  const [view, setView] = useState<View>("overview");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [state, setState] = useState<AppState>(blankState);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [period, setPeriod] = useState(currentMonth);
  const [tourStep, setTourStep] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const stored = window.localStorage.getItem("costflow-theme") as "light" | "dark" | null;
    const initial = stored ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.dataset.theme = initial;
    window.queueMicrotask(() => { if (!cancelled) setTheme(initial); });
    provider.load().then((data) => {
      if (cancelled) return;
      setState(data);
      unsubscribe = provider.subscribe?.(
        (next) => { if (!cancelled) setState(next); },
        (error) => { if (!cancelled) setToast({ message: error.message || "Live updates were interrupted.", error: true }); },
      );
    }).catch((error) => {
      if (!cancelled) setToast({ message: error instanceof Error ? error.message : "Could not load your workspace.", error: true });
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; unsubscribe?.(); };
  }, [provider]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next); document.documentElement.dataset.theme = next;
    window.localStorage.setItem("costflow-theme", next);
  };

  const money = (amount: number) => new Intl.NumberFormat("en-BD", { style: "currency", currency: state.settings.currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(amount);
  const post = async (payload: Record<string, unknown>, success: string) => {
    setSaving(true);
    try {
      const data = await provider.post(payload);
      setState(data); setModal(null); setToast({ message: success });
      return true;
    } catch (error) {
      setToast({ message: error instanceof Error ? error.message : "The change could not be saved.", error: true });
      return false;
    } finally { setSaving(false); }
  };

  const allTotals = useMemo(() => state.jobs.map((job) => ({ job, totals: jobTotals(job, state.costEntries) })), [state]);
  const activeJobs = allTotals.filter(({ job }) => job.status === "in_progress" || job.status === "draft");
  const currentWip = activeJobs.reduce((sum, item) => sum + item.totals.total, 0);
  const variance = overheadVariance(state.jobs, state.costEntries, state.overheadEntries, period.start, period.end);
  const cogm = cogmSchedule(state.jobs, state.costEntries, period.start, period.end);
  const selectedJob = state.jobs.find((job) => job.id === selectedJobId) ?? null;
  const normalizedQuery = query.trim().toLowerCase();
  const filteredJobs = allTotals.filter(({ job }) => {
    const costText = state.costEntries.filter((entry) => entry.jobId === job.id).map((entry) => entry.description).join(" ");
    return `${job.code} ${job.title} ${job.customer} ${job.description} ${costText}`.toLowerCase().includes(normalizedQuery);
  });
  const matchingCostEntries = state.costEntries.filter((entry) => {
    const job = state.jobs.find((item) => item.id === entry.jobId);
    return `${entry.description} ${entry.kind} ${job?.code ?? ""} ${job?.title ?? ""} ${job?.customer ?? ""}`.toLowerCase().includes(normalizedQuery);
  });
  const searchResultCount = view === "costs" ? matchingCostEntries.length : filteredJobs.length;

  const go = (next: View) => { setView(next); setMobileNav(false); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const showTourStep = (index: number) => {
    if (index >= tourSteps.length) {
      window.localStorage.setItem("costflow-guided-tour-completed", "true");
      setTourStep(null); setView("help"); setToast({ message: "Guided tour completed. You can restart it here any time." });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const step = tourSteps[Math.max(0, index)];
    setModal(null); setMobileNav(false); setView(step.view); setTourStep(Math.max(0, index));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const openJob = (id: number) => { setSelectedJobId(id); setModal("detail"); };
  const openCost = (id?: number) => { setSelectedJobId(id ?? state.jobs.find((job) => job.status === "in_progress" || job.status === "draft")?.id ?? null); setModal("cost"); };

  if (loading) return <div className="loading-screen"><div className="brand-mark"><Calculator size={21} /></div><span className="loader" /><p>Preparing your costing workspace…</p></div>;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "mobile-open" : ""}`}>
        <div className="brand"><span className="brand-mark"><Calculator size={20} /></span><span><strong>CostFlow</strong><small>Job costing, made clear</small></span><button className="sidebar-close" aria-label="Close menu" onClick={() => setMobileNav(false)}><X size={19} /></button></div>
        <nav aria-label="Primary navigation"><p className="nav-label">Workspace</p>{navigation.map(({ id, label, icon: Icon }) => <button className={`nav-item ${view === id ? "active" : ""}`} key={id} onClick={() => go(id)}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{view === id && <i />}</button>)}</nav>
        <div className="sidebar-bottom">
          <button className={`nav-item ${view === "help" ? "active" : ""}`} onClick={() => go("help")}><CircleHelp size={18} />How to use</button>
          <button className={`nav-item ${view === "settings" ? "active" : ""}`} onClick={() => go("settings")}><Settings2 size={18} />Settings</button>
          <div className="profile"><span className="avatar">{state.settings.businessName.split(" ").map((word) => word[0]).slice(0, 2).join("")}</span><span><strong title={state.settings.businessName}>{state.settings.businessName}</strong><small>Cloud workspace</small></span><span className="online-dot" title="Firestore connected" /></div>
        </div>
      </aside>
      {mobileNav && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

      <main className="main">
        <header className="topbar" data-tour="global-actions">
          <button className="menu-button" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="search"><Search size={17} /><input aria-label="Search jobs and cost entries" value={query} onChange={(event) => { setQuery(event.target.value); if (event.target.value && view !== "jobs" && view !== "costs") setView("jobs"); }} placeholder="Search jobs, customers, and cost entries…" />{query && <><span className="search-count" aria-live="polite">{searchResultCount} {pluralize(searchResultCount, view === "costs" ? "entry" : "job", view === "costs" ? "entries" : "jobs")}</span><button className="search-clear" aria-label="Clear search" onClick={() => setQuery("")}><X size={15} /></button></>}</div>
          <div className="top-actions"><span className="sync-state"><i />{saving ? "Saving…" : "All changes saved"}</span><button className="icon-button" aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`} onClick={toggleTheme}>{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button><button className="primary-button" onClick={() => setModal("job")}><Plus size={17} />New job</button></div>
        </header>

        <div className="content">
          {view === "overview" && <Overview activeJobs={activeJobs} currentWip={currentWip} variance={variance} cogm={cogm} money={money} openJob={openJob} openCost={openCost} go={go} />}
          {view === "jobs" && <JobsView jobs={filteredJobs} money={money} openJob={openJob} createJob={() => setModal("job")} />}
          {view === "costs" && <CostsView state={state} rows={matchingCostEntries} money={money} openCost={openCost} openJob={openJob} />}
          {view === "overhead" && <OverheadView key={state.settings.updatedAt ?? `${state.settings.businessName}-${state.settings.directRate}`} state={state} variance={variance} period={period} setPeriod={setPeriod} money={money} addActual={() => setModal("overhead")} save={(settings, applyToActiveJobs) => post({ action: "updateSettings", settings, applyToActiveJobs }, applyToActiveJobs ? "Overhead rule updated on all active jobs. Completed jobs were preserved." : "Overhead settings updated. New jobs will use the new rate.")} saving={saving} />}
          {view === "reports" && <ReportsView state={state} cogm={cogm} variance={variance} period={period} setPeriod={setPeriod} money={money} openJob={openJob} />}
          {view === "help" && <HelpView go={go} openJob={() => setModal("job")} openCost={() => openCost()} startTour={() => showTourStep(0)} />}
          {view === "settings" && <SettingsView key={state.settings.updatedAt ?? state.settings.businessName} settings={state.settings} save={(settings) => post({ action: "updateSettings", settings }, "Workspace settings saved.")} clearData={() => { if (window.confirm("Delete every job, cost entry, and actual-overhead entry? This cannot be undone.")) post({ action: "clearData" }, "All accounting records cleared."); }} saving={saving} />}
        </div>
      </main>

      {modal === "job" && <JobModal close={() => setModal(null)} saving={saving} submit={(job) => post({ action: "createJob", job }, `${String(job.code).toUpperCase()} created and ready for costs.`)} />}
      {modal === "editJob" && selectedJob && <EditJobModal job={selectedJob} close={() => setModal("detail")} saving={saving} submit={(job) => post({ action: "updateJob", job }, `${String(job.code).toUpperCase()} details updated.`)} />}
      {modal === "cost" && <CostModal jobs={state.jobs} defaultJobId={selectedJobId} money={money} close={() => setModal(null)} saving={saving} submit={(entry) => post({ action: "addCost", entry }, "Cost recorded and job totals recalculated.")} />}
      {modal === "overhead" && <ActualOverheadModal close={() => setModal(null)} saving={saving} submit={(entry) => post({ action: "addOverhead", entry }, "Actual overhead recorded and variance updated.")} />}
      {modal === "detail" && selectedJob && <JobDetailModal job={selectedJob} entries={state.costEntries.filter((entry) => entry.jobId === selectedJob.id)} money={money} close={() => setModal(null)} editJob={() => setModal("editJob")} addCost={() => openCost(selectedJob.id)} updateStatus={(status) => post({ action: "updateStatus", jobId: selectedJob.id, status, completedDate: today }, `Job ${selectedJob.code} marked ${statusLabel(status).toLowerCase()}.`)} saving={saving} />}
      {toast && <div className={`toast ${toast.error ? "error" : ""}`} role="status">{toast.error ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}<span>{toast.message}</span><button aria-label="Dismiss message" onClick={() => setToast(null)}><X size={15} /></button></div>}
      {tourStep !== null && <TourOverlay key={tourSteps[tourStep].target} step={tourSteps[tourStep]} index={tourStep} total={tourSteps.length} previous={() => showTourStep(tourStep - 1)} next={() => showTourStep(tourStep + 1)} close={() => setTourStep(null)} />}
    </div>
  );
}

function Overview({ activeJobs, currentWip, variance, cogm, money, openJob, openCost, go }: { activeJobs: { job: Job; totals: ReturnType<typeof jobTotals> }[]; currentWip: number; variance: ReturnType<typeof overheadVariance>; cogm: ReturnType<typeof cogmSchedule>; money: (n: number) => string; openJob: (id: number) => void; openCost: (id?: number) => void; go: (v: View) => void }) {
  const top = activeJobs.slice(0, 4);
  return <>
    <PageHeader eyebrow={new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(new Date())} title="Your costing overview" description="Every figure below is calculated from the job records you enter." action={<button className="text-button" onClick={() => go("reports")}>Open reports <ArrowRight size={16} /></button>} />
    <div className="metric-grid" data-tour="overview-metrics">
      <Metric icon={<BriefcaseBusiness size={18} />} label="Active jobs" value={String(activeJobs.length)} note={`${activeJobs.filter(({ totals }) => totals.total > 0).length} with recorded costs`} tone="indigo" />
      <Metric icon={<Layers3 size={18} />} label="Work in process" value={money(currentWip)} note="Materials + labor + applied overhead" tone="violet" />
      <Metric icon={<TrendingUp size={18} />} label="Overhead variance" value={money(Math.abs(variance.difference))} note={variance.status === "balanced" ? "Actual equals applied" : `${variance.status === "over" ? "Over" : "Under"}-applied this period`} tone={variance.status === "under" ? "amber" : "green"} />
      <Metric icon={<PackageCheck size={18} />} label="Cost of goods manufactured" value={money(Math.max(0, cogm.cogm))} note="For the selected month" tone="green" />
    </div>
    <div className="dashboard-grid">
      <Card className="jobs-panel"><div className="panel-heading"><div><h2>Jobs in progress</h2><p>Open a job to see its complete, traceable cost sheet.</p></div><button className="text-button" onClick={() => go("jobs")}>View all <ChevronRight size={16} /></button></div>{top.length ? <div className="job-list">{top.map(({ job, totals }) => <JobRow key={job.id} job={job} total={totals.total} money={money} open={() => openJob(job.id)} />)}</div> : <EmptyState icon={<BriefcaseBusiness />} title="No active jobs yet" copy="Create your first job, then add materials and labor." />}<button className="add-row" onClick={() => openCost()}><Plus size={16} />Record a material or labor cost</button></Card>
      <Card className="next-step"><span className="step-kicker"><Sparkles size={13} /> Suggested next step</span><div className="step-icon"><ReceiptText size={22} /></div><h2>{top.length ? "Keep job costs current" : "Create your first job"}</h2><p>{top.length ? `Add today’s material or labor entry to ${top[0].job.code}. Applied overhead will update immediately.` : "Start with a job code, customer, due date, and output quantity."}</p><button className="primary-button full" onClick={() => top.length ? openCost(top[0].job.id) : go("jobs")}>{top.length ? "Add a cost entry" : "Go to jobs"}<ArrowRight size={16} /></button><button className="quiet-link" onClick={() => go("help")}><CircleHelp size={14} />See the 60-second workflow</button></Card>
    </div>
    <Card className="flow-card"><div><span className="section-icon"><Zap size={18} /></span><div><h2>How costs flow</h2><p>The app handles the accounting sequence for you.</p></div></div><div className="flow-steps"><span>1 <strong>Record costs</strong></span><ChevronRight /><span>2 <strong>Apply overhead</strong></span><ChevronRight /><span>3 <strong>Complete job</strong></span><ChevronRight /><span>4 <strong>Generate COGM</strong></span></div></Card>
  </>;
}

function Metric({ icon, label, value, note, tone }: { icon: ReactNode; label: string; value: string; note: string; tone: string }) {
  return <Card className="metric-card"><div className="metric-top"><span className={`metric-icon ${tone}`}>{icon}</span><span className="metric-tag">Live</span></div><p>{label}</p><strong>{value}</strong><small>{note}</small></Card>;
}

function JobRow({ job, total, money, open }: { job: Job; total: number; money: (n: number) => string; open: () => void }) {
  const start = new Date(`${job.startDate}T00:00:00`).getTime(), due = new Date(`${job.dueDate}T00:00:00`).getTime();
  const progress = job.status === "completed" || job.status === "closed" ? 100 : Math.max(8, Math.min(94, Math.round((appOpenedAt - start) / Math.max(1, due - start) * 100)));
  return <button className="job-row" onClick={open}><span className="job-code">{job.code.replace(/\D/g, "").slice(-2) || "JB"}</span><span className="job-copy"><span><strong>{job.title}</strong><small>{job.code} · {job.customer}</small></span><span className="progress"><i style={{ width: `${progress}%` }} /></span></span><span className="job-cost"><strong>{money(total)}</strong><small>Due {formatDate(job.dueDate)}</small></span><span className={`status ${job.status}`}>{statusLabel(job.status)}</span><ChevronRight className="row-chevron" size={17} /></button>;
}

function JobsView({ jobs, money, openJob, createJob }: { jobs: { job: Job; totals: ReturnType<typeof jobTotals> }[]; money: (n: number) => string; openJob: (id: number) => void; createJob: () => void }) {
  return <><PageHeader eyebrow="Production control" title="Jobs" description="Each job keeps its own materials, labor, overhead rate, and total cost." action={<button className="primary-button" onClick={createJob}><Plus size={17} />New job</button>} />
    <Card tour="jobs-workspace"><div className="table-toolbar"><div><strong>{jobs.length} {pluralize(jobs.length, "job")}</strong><span>Open a row to view its job cost sheet.</span></div><div className="legend"><span><i className="dot in-progress" />Active</span><span><i className="dot completed" />Completed</span></div></div>{jobs.length ? <div className="data-table job-table"><div className="table-head"><span>Job</span><span>Status</span><span>Materials</span><span>Labor</span><span>Applied OH</span><span>Total cost</span><span /></div>{jobs.map(({ job, totals }) => <button className="table-row" key={job.id} onClick={() => openJob(job.id)}><span className="primary-cell"><i className="job-code">{job.code.replace(/\D/g, "").slice(-2)}</i><span><strong>{job.code} · {job.title}</strong><small>{job.customer} · {job.units} {pluralize(job.units, "unit")}</small></span></span><span><i className={`status ${job.status}`}>{statusLabel(job.status)}</i></span><span data-label="Materials">{money(totals.materials)}</span><span data-label="Labor">{money(totals.labor)}</span><span data-label="Applied OH">{money(totals.overhead)}</span><span data-label="Total"><strong>{money(totals.total)}</strong></span><ChevronRight size={17} /></button>)}</div> : <EmptyState icon={<BriefcaseBusiness />} title="No matching jobs" copy="Try a different search or create a new production job." action={<button className="primary-button" onClick={createJob}>Create job</button>} />}</Card></>;
}

function CostsView({ state, rows, money, openCost, openJob }: { state: AppState; rows: CostEntry[]; money: (n: number) => string; openCost: (id?: number) => void; openJob: (id: number) => void }) {
  const materialTotal = state.costEntries.filter((entry) => entry.kind === "material").reduce((sum, entry) => sum + entry.amount, 0);
  const laborTotal = state.costEntries.filter((entry) => entry.kind === "labor").reduce((sum, entry) => sum + entry.amount, 0);
  return <><PageHeader eyebrow="Source documents" title="Cost entries" description="Record the raw job data once; totals and overhead recalculate automatically." action={<button className="primary-button" onClick={() => openCost()}><Plus size={17} />Add cost entry</button>} />
    <div className="summary-strip"><div><span className="summary-icon material"><Layers3 size={18} /></span><span><small>Direct materials</small><strong>{money(materialTotal)}</strong></span></div><div><span className="summary-icon labor"><Clock3 size={18} /></span><span><small>Direct labor</small><strong>{money(laborTotal)}</strong></span></div><div><span className="summary-icon activity"><Activity size={18} /></span><span><small>Recorded entries</small><strong>{state.costEntries.length}</strong></span></div></div>
    <Card tour="cost-workspace"><div className="panel-heading"><div><h2>Entry history</h2><p>Amounts are computed from quantity × cost or hours × rate.</p></div></div>{rows.length ? <div className="data-table cost-table"><div className="table-head"><span>Date</span><span>Job</span><span>Type</span><span>Description</span><span>Calculation</span><span>Amount</span></div>{rows.map((entry) => { const job = state.jobs.find((item) => item.id === entry.jobId); return <button className="table-row" key={entry.id} onClick={() => job && openJob(job.id)}><span>{formatDate(entry.entryDate)}</span><span><strong>{job?.code ?? "—"}</strong></span><span><i className={`type-pill ${entry.kind}`}>{entry.kind === "machine" ? "Machine hrs" : entry.kind}</i></span><span className="description-cell">{entry.description}</span><span>{entry.kind === "material" ? `${entry.quantity} × ${money(entry.unitCost)}` : `${entry.hours} hrs${entry.kind === "labor" ? ` × ${money(entry.hourlyRate)}` : ""}`}</span><span><strong>{entry.kind === "machine" ? "Activity only" : money(entry.amount)}</strong></span></button>; })}</div> : <EmptyState icon={<ReceiptText />} title="No cost entries found" copy="Add materials, labor, or machine hours to a job." />}</Card></>;
}

function OverheadView({ state, variance, period, setPeriod, money, addActual, save, saving }: { state: AppState; variance: ReturnType<typeof overheadVariance>; period: { start: string; end: string }; setPeriod: (p: { start: string; end: string }) => void; money: (n: number) => string; addActual: () => void; save: (s: AppSettings, applyToActiveJobs: boolean) => Promise<boolean>; saving: boolean }) {
  const [form, setForm] = useState(state.settings);
  const [applyToActiveJobs, setApplyToActiveJobs] = useState(false);
  const rate = effectiveRate(form);
  const activeJobCount = state.jobs.filter((job) => job.status === "draft" || job.status === "in_progress").length;
  const entriesInPeriod = state.overheadEntries.filter((entry) => entry.entryDate >= period.start && entry.entryDate <= period.end);
  const rateUnit = form.overheadBasis === "labor_cost" ? "% of direct labor cost" : `per ${form.overheadBasis === "machine_hours" ? "machine" : "labor"} hour`;
  const activityLabel = form.overheadBasis === "labor_cost" ? "Estimated direct labor cost" : `Estimated ${form.overheadBasis === "machine_hours" ? "machine" : "labor"} hours`;
  const activityUnit = form.overheadBasis === "labor_cost" ? state.settings.currency : "HRS";
  const saveRule = () => {
    if (applyToActiveJobs && !window.confirm(`Update the saved overhead basis and rate on ${activeJobCount} active ${pluralize(activeJobCount, "job")}? Completed and archived jobs will not change.`)) return;
    save(form, applyToActiveJobs);
  };

  return <><PageHeader eyebrow="Manufacturing overhead" title="Overhead control" description="Set the allocation rule, decide which jobs receive it, record actual factory overhead, and review the variance." action={<button className="primary-button" onClick={addActual}><Plus size={17} />Record actual overhead</button>} />
    <div className="overhead-grid" data-tour="overhead-workspace"><Card className="rate-card"><div className="panel-heading"><div><h2>Predetermined overhead rate</h2><p>Build the rate, then choose whether it applies only to future jobs or also to active work.</p></div><span className="formula-badge"><Calculator size={15} />Live preview</span></div><div className="rate-display"><small>Calculated rate</small><strong>{form.overheadBasis === "labor_cost" ? `${rate.toFixed(1)}%` : money(rate)}</strong><span>{rateUnit}</span></div><div className="segmented"><button className={form.rateMode === "direct" ? "selected" : ""} onClick={() => setForm({ ...form, rateMode: "direct" })}>Enter rate directly</button><button className={form.rateMode === "derived" ? "selected" : ""} onClick={() => setForm({ ...form, rateMode: "derived" })}>Calculate from estimates</button></div><label className="field"><span>Allocation base <em title="The activity that drives manufacturing overhead."><CircleHelp size={14} /></em></span><select value={form.overheadBasis} onChange={(event) => setForm({ ...form, overheadBasis: event.target.value as OverheadBasis })}><option value="labor_hours">Direct labor hours</option><option value="labor_cost">Direct labor cost</option><option value="machine_hours">Machine hours</option></select><small>Only this activity will increase applied overhead on jobs using this rule.</small></label>{form.rateMode === "direct" ? <label className="field"><span>{form.overheadBasis === "labor_cost" ? "Overhead percentage" : "Rate per activity hour"}</span><div className="input-prefix"><i>{form.overheadBasis === "labor_cost" ? "%" : state.settings.currency}</i><input type="number" min="0" step="0.01" value={form.directRate} onChange={(event) => setForm({ ...form, directRate: Number(event.target.value) })} /></div></label> : <div className="field-grid"><label className="field"><span>Estimated manufacturing overhead</span><div className="input-prefix"><i>{state.settings.currency}</i><input type="number" min="0" value={form.estimatedOverhead} onChange={(event) => setForm({ ...form, estimatedOverhead: Number(event.target.value) })} /></div></label><label className="field"><span>{activityLabel}</span><div className="input-prefix"><i>{activityUnit}</i><input type="number" min="0.01" value={form.estimatedActivity} onChange={(event) => setForm({ ...form, estimatedActivity: Number(event.target.value) })} /></div></label><div className="formula-line"><span>Estimated overhead</span><i>÷</i><span>{activityLabel.toLowerCase()}</span><i>=</i><strong>{form.overheadBasis === "labor_cost" ? `${rate.toFixed(1)}%` : money(rate)}</strong></div></div>}<div className="scope-heading"><strong>Apply this rule to</strong><span>Completed jobs are always preserved</span></div><div className="scope-cards"><button className={!applyToActiveJobs ? "selected" : ""} onClick={() => setApplyToActiveJobs(false)}><span className="scope-radio" /><span><strong>New jobs only</strong><small>Keep every existing job’s saved rate unchanged.</small></span></button><button className={applyToActiveJobs ? "selected" : ""} disabled={!activeJobCount} onClick={() => setApplyToActiveJobs(true)}><span className="scope-radio" /><span><strong>New and active jobs</strong><small>Replace the rule on {activeJobCount} active {pluralize(activeJobCount, "job")}.</small></span></button></div><div className={`rule-impact ${applyToActiveJobs ? "warning" : ""}`}><CircleHelp size={17} /><span>{applyToActiveJobs ? `Saving will recalculate applied overhead on ${activeJobCount} active ${pluralize(activeJobCount, "job")} from their recorded activity using this basis and rate.` : "Existing jobs keep their saved overhead basis and rate. Only jobs created after saving will use this rule."}</span></div><button className="primary-button full" disabled={saving} onClick={saveRule}>{saving ? "Saving…" : applyToActiveJobs ? "Save and update active jobs" : "Save for new jobs"}</button></Card>
      <div className="stack"><Card className={`variance-card ${variance.status}`}><div className="variance-top"><span className="section-icon"><BarChart3 size={19} /></span><span className={`status ${variance.status}`}>{variance.status === "balanced" ? "Balanced" : `${variance.status}-applied`}</span></div><p>Overhead variance</p><strong>{money(Math.abs(variance.difference))}</strong><small>{variance.status === "under" ? "Actual overhead is higher than applied overhead." : variance.status === "over" ? "Applied overhead is higher than actual overhead." : "Actual and applied overhead are equal."}</small><div className="variance-bars"><div><span>Actual</span><strong>{money(variance.actual)}</strong></div><div><span>Applied</span><strong>{money(variance.applied)}</strong></div></div></Card><PeriodControl period={period} setPeriod={setPeriod} /><Card><div className="panel-heading compact"><div><h2>Actual overhead in period</h2><p>{entriesInPeriod.length} {pluralize(entriesInPeriod.length, "entry", "entries")} from {formatDate(period.start)} to {formatDate(period.end)}</p></div></div>{entriesInPeriod.length ? <div className="mini-list">{entriesInPeriod.slice(0, 4).map((entry) => <div key={entry.id}><span className="mini-icon"><ReceiptText size={15} /></span><span><strong>{entry.category}</strong><small>{formatDate(entry.entryDate)} · {entry.description || "Factory overhead"}</small></span><strong>{money(entry.amount)}</strong></div>)}</div> : <EmptyState icon={<ReceiptText />} title="No actual overhead in this period" copy="Change the period or record an actual factory-overhead entry." />}</Card></div></div>
  </>;
}

function PeriodControl({ period, setPeriod }: { period: { start: string; end: string }; setPeriod: (p: { start: string; end: string }) => void }) {
  return <Card className="period-card"><div><CalendarDays size={18} /><span><strong>Reporting period</strong><small>Controls variance and COGM</small></span></div><label><span>From</span><input type="date" value={period.start} onChange={(event) => setPeriod({ ...period, start: event.target.value })} /></label><label><span>To</span><input type="date" value={period.end} onChange={(event) => setPeriod({ ...period, end: event.target.value })} /></label></Card>;
}

function ReportsView({ state, cogm, variance, period, setPeriod, money, openJob }: { state: AppState; cogm: ReturnType<typeof cogmSchedule>; variance: ReturnType<typeof overheadVariance>; period: { start: string; end: string }; setPeriod: (p: { start: string; end: string }) => void; money: (n: number) => string; openJob: (id: number) => void }) {
  const [reportView, setReportView] = useState<ReportView>("all");
  const completed = state.jobs.filter((job) => job.status === "completed" || job.status === "closed");
  const lines = [["Beginning work in process", cogm.beginningWip], ["Direct materials used", cogm.materials], ["Direct labor", cogm.labor], ["Applied manufacturing overhead", cogm.appliedOverhead], ["Total manufacturing costs added", cogm.manufacturingCosts], ["Total cost of work in process", cogm.totalWip], ["Less: ending work in process", -cogm.endingWip], ["Cost of goods manufactured", cogm.cogm]] as const;
  const reportTabs: { id: ReportView; label: string; description: string }[] = [
    { id: "all", label: "All reports", description: "Combined overview" },
    { id: "cogm", label: "COGM schedule", description: "Manufacturing cost flow" },
    { id: "variance", label: "Overhead variance", description: "Actual versus applied" },
    { id: "jobs", label: "Job cost sheets", description: "Finished jobs" },
  ];
  const varianceLabel = variance.status === "balanced" ? "Balanced" : `${variance.status === "under" ? "Under" : "Over"}-applied`;
  const printLabel = reportView === "all" ? "Print all reports" : "Print current report";

  const cogmReport = <Card className="report-sheet"><div className="report-title"><span className="section-icon"><FileChartColumn size={20} /></span><div><small>{state.settings.businessName}</small><h2>Cost of Goods Manufactured</h2><p>{formatDate(period.start)} – {formatDate(period.end)}</p></div><span className="verified"><CheckCircle2 size={15} />Auto-calculated</span></div><div className="schedule">{lines.map(([label, value], index) => <div className={`${index === 4 || index === 5 ? "subtotal" : ""} ${index === 7 ? "grand-total" : ""}`} key={label}><span>{label}</span><strong>{money(value)}</strong></div>)}</div><div className="report-note"><CircleHelp size={16} /><span>COGM equals beginning WIP plus manufacturing costs added, less ending WIP.</span></div></Card>;

  const varianceReport = <Card className={`variance-card ${reportView === "all" ? "compact-card" : "variance-report"} ${variance.status}`}><div className="variance-top"><span className="section-icon"><Calculator size={19} /></span><span className={`status ${variance.status}`}>{varianceLabel}</span></div>{reportView !== "all" && <div className="individual-report-title"><small>{state.settings.businessName}</small><h2>Manufacturing Overhead Variance</h2><p>{formatDate(period.start)} – {formatDate(period.end)}</p></div>}<p>{reportView === "all" ? "Overhead variance" : "Variance amount"}</p><strong>{money(Math.abs(variance.difference))}</strong><div className="variance-bars"><div><span>Actual overhead</span><strong>{money(variance.actual)}</strong></div><div><span>Applied overhead</span><strong>{money(variance.applied)}</strong></div></div>{reportView !== "all" && <div className="variance-formula"><div><span>Actual manufacturing overhead</span><strong>{money(variance.actual)}</strong></div><div><span>Less: overhead applied to jobs</span><strong>− {money(variance.applied)}</strong></div><div className="variance-result"><span>{varianceLabel} overhead</span><strong>{money(Math.abs(variance.difference))}</strong></div><small>Actual overhead minus applied overhead. A positive difference is under-applied; a negative difference is over-applied.</small></div>}</Card>;

  const jobsReport = <Card className={reportView === "jobs" ? "finished-jobs-report" : ""}><div className="panel-heading compact"><div><h2>Finished job cost sheets</h2><p>{reportView === "jobs" ? "Open an individual job to review and print its complete cost sheet." : "Completed and archived jobs, ready to print"}</p></div>{reportView === "jobs" && <span className="formula-badge"><FileText size={15} />{completed.length} {pluralize(completed.length, "job")}</span>}</div>{completed.length ? <div className="mini-list clickable">{completed.map((job) => { const total = jobTotals(job, state.costEntries); return <button key={job.id} onClick={() => openJob(job.id)}><span className="mini-icon"><FileText size={15} /></span><span><strong>{job.code} · {job.title}</strong><small>{job.status === "closed" ? "Archived" : "Completed"} {formatDate(job.completedDate)} · {job.customer}</small></span><strong>{money(total.total)}</strong><ChevronRight size={15} /></button>; })}</div> : <EmptyState icon={<PackageCheck />} title="No completed jobs" copy="Complete a job to include its cost sheet here." />}</Card>;

  return <><PageHeader eyebrow="Accounting output" title="Reports" description="Choose one report for focused review and printing, or keep the combined overview." action={<button className="secondary-button" onClick={() => window.print()}><Printer size={17} />{printLabel}</button>} />
    <div className="report-tabs" role="tablist" aria-label="Choose a report">{reportTabs.map((tab) => <button type="button" role="tab" aria-selected={reportView === tab.id} className={reportView === tab.id ? "selected" : ""} onClick={() => setReportView(tab.id)} key={tab.id}><span>{tab.label}</span><small>{tab.description}</small></button>)}</div>
    {reportView !== "jobs" && <PeriodControl period={period} setPeriod={setPeriod} />}
    <div data-tour="reports-workspace">{reportView === "all" ? <div className="reports-grid"><>{cogmReport}</><div className="stack">{varianceReport}{jobsReport}</div></div> : <div className="reports-grid single-report">{reportView === "cogm" ? cogmReport : reportView === "variance" ? varianceReport : jobsReport}</div>}</div>
  </>;
}

function HelpView({ go, openJob, openCost, startTour }: { go: (v: View) => void; openJob: () => void; openCost: () => void; startTour: () => void }) {
  const steps = [
    [Settings2, "Set your overhead rule", "Choose the allocation base and rate. New jobs remember the rate used.", () => go("overhead")],
    [BriefcaseBusiness, "Create a production job", "Add a unique job code, customer, output quantity, and dates.", openJob],
    [ReceiptText, "Record materials and labor", "Enter source data only. The app calculates each amount and applied overhead.", openCost],
    [PackageCheck, "Complete the job", "Open its cost sheet, confirm the totals, then mark it completed.", () => go("jobs")],
    [FileChartColumn, "Review COGM and variance", "Select a reporting period and print the finished schedules.", () => go("reports")],
  ] as const;
  return <><PageHeader eyebrow="Interactive help" title="Learn CostFlow step by step" description="Take the guided tour for a complete walkthrough, or use the shortcuts below to revisit one part of the workflow." /><Card className="help-hero" tour="tour-introduction"><span className="hero-icon"><BookOpenCheck size={27} /></span><div><span className="tour-ready"><Sparkles size={15} /> Interactive guided tour</span><h2>See every important feature in about two minutes</h2><p>The tour moves through each workspace, highlights the controls you need, and explains what every accounting stage does. It never changes your data.</p></div><button className="primary-button" onClick={startTour}><Sparkles size={17} />Start guided tour <ArrowRight size={16} /></button></Card><div className="step-list">{steps.map(([Icon, title, copy, action], index) => <Card className="guide-step" key={title}><span className="step-number">{index + 1}</span><span className="guide-icon"><Icon size={21} /></span><div><h3>{title}</h3><p>{copy}</p></div><button onClick={action}>Open <ChevronRight size={16} /></button></Card>)}</div><div className="help-grid"><Card><span className="section-icon"><Calculator size={19} /></span><h2>Formula reference</h2><dl className="formula-list"><div><dt>Direct materials</dt><dd>Quantity × unit cost</dd></div><div><dt>Direct labor</dt><dd>Hours × hourly rate</dd></div><div><dt>Applied overhead</dt><dd>Actual activity × predetermined rate</dd></div><div><dt>Total job cost</dt><dd>Materials + labor + applied overhead</dd></div><div><dt>Overhead variance</dt><dd>Actual overhead − applied overhead</dd></div></dl></Card><Card><span className="section-icon green"><CheckCircle2 size={19} /></span><h2>Before your demonstration</h2><ul className="check-list"><li><Check />Create or open a job</li><li><Check />Add one material and one labor entry</li><li><Check />Show the overhead calculation</li><li><Check />Open the job cost sheet</li><li><Check />Show the COGM schedule and variance</li></ul></Card></div></>;
}

function SettingsView({ settings, save, clearData, saving }: { settings: AppSettings; save: (s: AppSettings) => Promise<boolean>; clearData: () => void; saving: boolean }) {
  const [form, setForm] = useState(settings);
  return <><PageHeader eyebrow="Workspace preferences" title="Settings" description="Use labels and currency that match your business." /><div className="settings-grid" data-tour="settings-workspace"><Card><div className="panel-heading"><div><h2>Business details</h2><p>These details appear on your reports.</p></div></div><form className="settings-form" onSubmit={(event) => { event.preventDefault(); save(form); }}><label className="field"><span>Business name</span><input value={form.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} required /></label><label className="field"><span>Report currency</span><select value={form.currency} onChange={(event) => setForm({ ...form, currency: event.target.value })}><option value="BDT">Bangladeshi taka (BDT)</option><option value="USD">US dollar (USD)</option><option value="EUR">Euro (EUR)</option><option value="GBP">British pound (GBP)</option></select></label><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save settings"}</button></form></Card><Card className="data-card"><span className="section-icon"><RefreshCcw size={19} /></span><h2>Data management</h2><p>Remove every job, cost entry, and actual-overhead entry to start a completely new accounting workspace.</p><button className="secondary-button danger" onClick={clearData}><RefreshCcw size={16} />Clear all accounting records</button><small>This action is permanent. Business and overhead settings are preserved.</small></Card></div></>;
}

function ModalShell({ title, copy, close, children, wide = false }: { title: string; copy: string; close: () => void; children: ReactNode; wide?: boolean }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><div><h2 id="modal-title">{title}</h2><p>{copy}</p></div><button aria-label="Close" onClick={close}><X size={19} /></button></div>{children}</section></div>;
}

function JobModal({ close, submit, saving }: { close: () => void; submit: (job: Record<string, unknown>) => Promise<boolean>; saving: boolean }) {
  const [form, setForm] = useState({ code: "", title: "", customer: "", description: "", units: 1, startDate: today, dueDate: today });
  return <ModalShell title="Create a production job" copy="The overhead rule currently configured will be saved with this job." close={close}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); submit(form); }}><div className="field-grid"><label className="field"><span>Job code</span><input placeholder="e.g. J-1045" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} required /></label><label className="field"><span>Output quantity</span><input type="number" min="1" value={form.units} onChange={(event) => setForm({ ...form, units: Number(event.target.value) })} required /></label></div><label className="field"><span>Job name</span><input placeholder="What are you producing?" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label><label className="field"><span>Customer</span><input placeholder="Customer or department" value={form.customer} onChange={(event) => setForm({ ...form, customer: event.target.value })} required /></label><label className="field"><span>Description <small>Optional</small></span><textarea placeholder="Scope, specifications, or useful notes" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><div className="field-grid"><label className="field"><span>Start date</span><input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} required /></label><label className="field"><span>Due date</span><input type="date" min={form.startDate} value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} required /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={close}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Creating…" : "Create job"}</button></div></form></ModalShell>;
}

function EditJobModal({ job, close, submit, saving }: { job: Job; close: () => void; submit: (job: Record<string, unknown>) => Promise<boolean>; saving: boolean }) {
  const [form, setForm] = useState({ id: job.id, code: job.code, title: job.title, customer: job.customer, description: job.description, units: job.units, startDate: job.startDate, dueDate: job.dueDate });
  return <ModalShell title={`Edit ${job.code}`} copy="Update the job details without changing its recorded costs or overhead rate." close={close}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); submit(form); }}><div className="field-grid"><label className="field"><span>Job code</span><input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} required /></label><label className="field"><span>Output quantity</span><input type="number" min="1" value={form.units} onChange={(event) => setForm({ ...form, units: Number(event.target.value) })} required /></label></div><label className="field"><span>Job name</span><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label><label className="field"><span>Customer</span><input value={form.customer} onChange={(event) => setForm({ ...form, customer: event.target.value })} required /></label><label className="field"><span>Description <small>Optional</small></span><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><div className="field-grid"><label className="field"><span>Start date</span><input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} required /></label><label className="field"><span>Due date</span><input type="date" min={form.startDate} value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} required /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={close}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div></form></ModalShell>;
}

function CostModal({ jobs, defaultJobId, money, close, submit, saving }: { jobs: Job[]; defaultJobId: number | null; money: (n: number) => string; close: () => void; submit: (entry: Record<string, unknown>) => Promise<boolean>; saving: boolean }) {
  const available = jobs.filter((job) => job.status === "draft" || job.status === "in_progress");
  const [form, setForm] = useState({ jobId: defaultJobId ?? available[0]?.id ?? 0, kind: "material", entryDate: today, description: "", quantity: 1, unitCost: 0, hours: 1, hourlyRate: 0 });
  const selectedJob = available.find((job) => job.id === form.jobId) ?? available[0];
  const machineAllowed = selectedJob?.overheadBasis === "machine_hours";
  const amount = form.kind === "material" ? form.quantity * form.unitCost : form.kind === "labor" ? form.hours * form.hourlyRate : 0;
  const overheadImpact = !selectedJob || form.kind === "material" ? 0
    : form.kind === "machine" ? form.hours * selectedJob.overheadRate
      : selectedJob.overheadBasis === "labor_hours" ? form.hours * selectedJob.overheadRate
        : selectedJob.overheadBasis === "labor_cost" ? amount * selectedJob.overheadRate / 100 : 0;
  const ruleRate = selectedJob?.overheadBasis === "labor_cost" ? `${selectedJob.overheadRate}%` : selectedJob ? money(selectedJob.overheadRate) : "—";
  const ruleCopy = selectedJob?.overheadBasis === "machine_hours"
    ? "Machine-hour entries increase applied overhead. Labor entries still record direct labor cost."
    : selectedJob?.overheadBasis === "labor_cost"
      ? "Direct labor cost increases applied overhead. Machine-hour entries are unavailable for this job."
      : "Labor hours increase applied overhead. Machine-hour entries are unavailable for this job.";
  const choices = [
    { value: "material", Icon: Layers3, label: "Direct materials", note: "Quantity × unit cost", disabled: false },
    { value: "labor", Icon: Clock3, label: "Direct labor", note: "Hours × hourly rate", disabled: false },
    { value: "machine", Icon: Activity, label: "Machine hours", note: machineAllowed ? "Drives applied overhead" : `Unavailable—job uses ${selectedJob ? basisLabel(selectedJob.overheadBasis).toLowerCase() : "another basis"}`, disabled: !machineAllowed },
  ];

  return <ModalShell title="Record a job cost" copy="Choose a job first. Its saved overhead rule determines which activity affects applied overhead." close={close}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); submit(form); }}>{available.length ? <><div className="field-grid"><label className="field"><span>Charge to job</span><select value={form.jobId} onChange={(event) => { const jobId = Number(event.target.value); const job = available.find((item) => item.id === jobId); setForm({ ...form, jobId, kind: form.kind === "machine" && job?.overheadBasis !== "machine_hours" ? "material" : form.kind }); }} required>{available.map((job) => <option key={job.id} value={job.id}>{job.code} — {job.title}</option>)}</select></label><label className="field"><span>Entry date</span><input type="date" value={form.entryDate} onChange={(event) => setForm({ ...form, entryDate: event.target.value })} required /></label></div>{selectedJob && <div className="info-box cost-rule-summary"><Calculator size={17} /><span><strong>{selectedJob.code}&apos;s saved overhead rule: {basisLabel(selectedJob.overheadBasis)} × {ruleRate}</strong><small>{ruleCopy}</small></span></div>}<div className="choice-cards">{choices.map(({ value, Icon, label, note, disabled }) => <button type="button" disabled={disabled} className={form.kind === value ? "selected" : ""} onClick={() => setForm({ ...form, kind: value })} key={value}><Icon size={18} /><span><strong>{label}</strong><small>{note}</small></span>{form.kind === value && <Check size={15} />}</button>)}</div><label className="field"><span>Description</span><input placeholder={form.kind === "material" ? "e.g. Oak lumber" : form.kind === "labor" ? "e.g. Assembly work" : "e.g. CNC machine time"} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required /></label>{form.kind === "material" ? <div className="field-grid"><label className="field"><span>Quantity</span><input type="number" min="0.01" step="0.01" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: Number(event.target.value) })} required /></label><label className="field"><span>Cost per unit</span><input type="number" min="0" step="0.01" value={form.unitCost} onChange={(event) => setForm({ ...form, unitCost: Number(event.target.value) })} required /></label></div> : <div className="field-grid"><label className="field"><span>{form.kind === "machine" ? "Machine hours" : "Labor hours"}</span><input type="number" min="0.01" step="0.01" value={form.hours} onChange={(event) => setForm({ ...form, hours: Number(event.target.value) })} required /></label>{form.kind === "labor" && <label className="field"><span>Hourly wage rate</span><input type="number" min="0" step="0.01" value={form.hourlyRate} onChange={(event) => setForm({ ...form, hourlyRate: Number(event.target.value) })} required /></label>}</div>}<div className="calculation-preview"><Calculator size={18} /><span><small>{form.kind === "machine" ? "Recorded overhead activity" : "Calculated direct cost"}</small><strong>{form.kind === "machine" ? `${form.hours || 0} machine ${pluralize(form.hours || 0, "hour")}` : money(amount)}</strong></span><i>{overheadImpact > 0 ? `Applied overhead impact: +${money(overheadImpact)}` : "No applied-overhead impact for this entry"}</i></div></> : <div className="info-box"><CircleHelp size={17} /><span><strong>No active job is available</strong><small>Create a new job or reopen a completed job before recording costs.</small></span></div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={close}>Cancel</button><button className="primary-button" disabled={saving || !available.length}>{saving ? "Saving…" : "Record cost"}</button></div></form></ModalShell>;
}

function ActualOverheadModal({ close, submit, saving }: { close: () => void; submit: (entry: Record<string, unknown>) => Promise<boolean>; saving: boolean }) {
  const [form, setForm] = useState({ entryDate: today, category: "Indirect labor", description: "", amount: 0 });
  return <ModalShell title="Record actual overhead" copy="Actual factory overhead is compared with overhead applied to jobs." close={close}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); submit(form); }}><div className="field-grid"><label className="field"><span>Category</span><select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}><option>Indirect labor</option><option>Indirect materials</option><option>Factory rent</option><option>Utilities</option><option>Depreciation</option><option>Maintenance</option><option>Other manufacturing overhead</option></select></label><label className="field"><span>Date</span><input type="date" value={form.entryDate} onChange={(event) => setForm({ ...form, entryDate: event.target.value })} required /></label></div><label className="field"><span>Description <small>Optional</small></span><input placeholder="What was this expense for?" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label className="field"><span>Actual amount</span><input type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: Number(event.target.value) })} required /></label><div className="info-box"><CircleHelp size={17} /><span><strong>How variance works</strong><small>Actual overhead − applied overhead. A positive result is under-applied; a negative result is over-applied.</small></span></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={close}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Record overhead"}</button></div></form></ModalShell>;
}

function JobDetailModal({ job, entries, money, close, editJob, addCost, updateStatus, saving }: { job: Job; entries: CostEntry[]; money: (n: number) => string; close: () => void; editJob: () => void; addCost: () => void; updateStatus: (status: Job["status"]) => Promise<boolean>; saving: boolean }) {
  const totals = jobTotals(job, entries);
  const active = job.status === "draft" || job.status === "in_progress";
  const lifecycleCopy = active
    ? "Mark completed when production is finished so the cost flows into COGM."
    : job.status === "completed"
      ? `Completed ${formatDate(job.completedDate)}. Reopen it to add costs, or archive it when no more changes are expected.`
      : `Archived ${formatDate(job.completedDate)}. Its cost sheet remains available in reports.`;
  return <ModalShell title={`${job.code} · ${job.title}`} copy={`${job.customer} · ${job.units} ${pluralize(job.units, "unit")} · Started ${formatDate(job.startDate)}`} close={close} wide><div className="cost-sheet-head"><div><span className={`status ${job.status}`}>{statusLabel(job.status)}</span><small>Due {formatDate(job.dueDate)}</small></div><div className="detail-actions">{job.status !== "closed" && <button className="secondary-button" onClick={editJob}><PencilLine size={16} />Edit details</button>}<button className="secondary-button" onClick={() => window.print()}><Printer size={16} />Print cost sheet</button>{active && <button className="primary-button" onClick={addCost}><Plus size={16} />Add cost</button>}</div></div><div className="cost-breakdown"><div><span className="summary-icon material"><Layers3 size={18} /></span><small>Direct materials</small><strong>{money(totals.materials)}</strong></div><div><span className="summary-icon labor"><Clock3 size={18} /></span><small>Direct labor</small><strong>{money(totals.labor)}</strong></div><div><span className="summary-icon activity"><Calculator size={18} /></span><small>Applied overhead</small><strong>{money(totals.overhead)}</strong></div><div className="total-block"><small>Total job cost</small><strong>{money(totals.total)}</strong><span>{money(totals.unitCost)} per unit</span></div></div><div className="overhead-explain"><Calculator size={17} /><span><strong>{basisLabel(job.overheadBasis)} × {job.overheadBasis === "labor_cost" ? `${job.overheadRate}%` : money(job.overheadRate)}</strong><small>{job.overheadBasis === "labor_cost" ? `${money(totals.labor)} × ${job.overheadRate}%` : `${totals.activity.toFixed(2)} activity ${pluralize(totals.activity, "hour")} × ${money(job.overheadRate)}`} = {money(totals.overhead)} applied overhead</small></span></div><div className="detail-table"><div className="table-head"><span>Date</span><span>Type</span><span>Description</span><span>Input</span><span>Direct cost</span></div>{entries.length ? entries.map((entry) => <div className="table-row" key={entry.id}><span>{formatDate(entry.entryDate)}</span><span><i className={`type-pill ${entry.kind}`}>{entry.kind}</i></span><span>{entry.description}</span><span>{entry.kind === "material" ? `${entry.quantity} × ${money(entry.unitCost)}` : `${entry.hours} ${pluralize(entry.hours, "hour")}${entry.kind === "labor" ? ` × ${money(entry.hourlyRate)}` : ""}`}</span><span><strong>{entry.kind === "machine" ? "—" : money(entry.amount)}</strong></span></div>) : <EmptyState icon={<ReceiptText />} title="No costs yet" copy="Record materials and labor to build this cost sheet." />}</div><div className="job-lifecycle"><div><strong>Job status</strong><small>{lifecycleCopy}</small></div><div className="lifecycle-actions">{active ? <button className="success-button" disabled={saving || totals.total <= 0} onClick={() => updateStatus("completed")}><CheckCircle2 size={17} />Mark completed</button> : job.status === "completed" ? <><button className="secondary-button" disabled={saving} onClick={() => updateStatus("in_progress")}><RefreshCcw size={16} />Reopen job</button><button className="secondary-button" disabled={saving} onClick={() => updateStatus("closed")}><Archive size={16} />Archive</button></> : <button className="secondary-button" disabled={saving} onClick={() => updateStatus("completed")}><RefreshCcw size={16} />Restore job</button>}</div></div></ModalShell>;
}
