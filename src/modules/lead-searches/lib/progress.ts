import { STEP_KEYS, type StepKey, type StepStatus } from "../constants";
import type { SearchEvent, SearchProgress, SearchStep, StepParams } from "../schemas";

export const initialProgress = (): SearchProgress => ({
  steps: STEP_KEYS.map((key) => ({ key, status: "pending", params: {} })),
  events: [],
});

const mapStep = (progress: SearchProgress, key: StepKey, change: (step: SearchStep) => SearchStep): SearchProgress => ({
  ...progress,
  steps: progress.steps.map((step) => (step.key === key ? change(step) : step)),
});

export const startStep = (progress: SearchProgress, key: StepKey, now: Date) =>
  mapStep(progress, key, (step) => ({ ...step, status: "running", startedAt: now.toISOString() }));

export const updateStep = (progress: SearchProgress, key: StepKey, params: StepParams) =>
  mapStep(progress, key, (step) => ({ ...step, params: { ...step.params, ...params } }));

export const finishStep = (progress: SearchProgress, key: StepKey, now: Date, params: StepParams = {}, status: StepStatus = "done") =>
  mapStep(progress, key, (step) => ({ ...step, status, endedAt: now.toISOString(), params: { ...step.params, ...params } }));

// a failed or canceled run: the step that was running failed, the ones never reached are skipped
export const closeProgress = (progress: SearchProgress, now: Date, runningBecomes: "failed" | "skipped"): SearchProgress => ({
  ...progress,
  steps: progress.steps.map((step) => {
    if (step.status === "running") return { ...step, status: runningBecomes, endedAt: now.toISOString() };
    if (step.status === "pending") return { ...step, status: "skipped" };
    return step;
  }),
});

export const addEvent = (progress: SearchProgress, event: Omit<SearchEvent, "at">, now: Date): SearchProgress => ({
  ...progress,
  events: [...progress.events, { ...event, at: now.toISOString() }],
});

export const doneStepCount = (progress: SearchProgress) => progress.steps.filter((step) => step.status === "done").length;

export const currentStep = (progress: SearchProgress) => progress.steps.find((step) => step.status === "running") ?? null;

const num = (params: StepParams, key: string) => {
  const value = params[key];
  return typeof value === "number" ? value : 0;
};

export type StepMessage = { key: string; values: Record<string, string | number> } | null;

// the line under each step title, as a message key and its numbers; the page translates it
export const stepMessage = (step: SearchStep): StepMessage => {
  const p = step.params;
  if (step.status === "pending" || step.status === "skipped") return null;
  switch (step.key) {
    case "prepare":
      return { key: "searches.run.messages.prepare", values: { categories: num(p, "categories"), radius: num(p, "radiusKm") } };
    case "query_places":
      if (step.status === "running") return { key: "searches.run.messages.queryPlacesRunning", values: {} };
      // the error under the step says what happened; «0 lieu trouvé» above it would only blur it
      if (step.status === "failed") return null;
      return {
        key: "searches.run.messages.queryPlaces",
        values: { found: num(p, "placesFound"), withWebsite: num(p, "placesWithWebsite"), withSocial: num(p, "placesWithSocial") },
      };
    case "check_sites":
      return {
        key: step.status === "running" ? "searches.run.messages.checkSitesRunning" : "searches.run.messages.checkSites",
        values: { checked: num(p, "sitesChecked"), broken: num(p, "broken"), slow: num(p, "slow"), noHttps: num(p, "noHttps") },
      };
    case "read_sites":
      return { key: "searches.run.messages.readSites", values: { read: num(p, "pagesRead"), planned: num(p, "pagesPlanned") } };
    case "score":
      return step.status === "running"
        ? { key: "searches.run.messages.scoreRunning", values: {} }
        : { key: "searches.run.messages.score", values: { scored: num(p, "scored") } };
    case "save":
      return { key: "searches.run.messages.save", values: { existing: num(p, "existingLeads") } };
  }
};

// «Peu de lieux dans cette zone : 9 trouvés pour 20 visés. OpenStreetMap en a ajouté 6.»
export const topUpMessage = (event: SearchEvent): StepMessage => {
  if (event.type !== "source_topup") return null;
  const params = event.params ?? {};
  if (event.reason === "placesError") return { key: "searches.run.messages.placesError", values: { added: num(params, "added") } };
  return {
    key: "searches.run.messages.topUp",
    values: { found: num(params, "found"), target: num(params, "target"), added: num(params, "added") },
  };
};
