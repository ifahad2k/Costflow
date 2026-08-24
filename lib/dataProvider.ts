import type { AppState } from "./accounting";

export interface DataProvider {
  load(): Promise<AppState>;
  post(payload: Record<string, unknown>): Promise<AppState>;
  subscribe?(onData: (state: AppState) => void, onError: (error: Error) => void): () => void;
}

export const apiDataProvider: DataProvider = {
  async load() {
    const response = await fetch("/api/state");
    const data = await response.json() as AppState & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load your workspace.");
    return data;
  },
  async post(payload) {
    const response = await fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json() as AppState & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "The change could not be saved.");
    return data;
  },
};
