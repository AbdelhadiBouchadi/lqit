export const DRAFT_CHANNELS = ["email", "whatsapp", "call"] as const;
export type DraftChannel = (typeof DRAFT_CHANNELS)[number];

export const DRAFT_LANGUAGES = ["fr", "darija_latin"] as const;
export type DraftLanguage = (typeof DRAFT_LANGUAGES)[number];

export const DRAFT_STATUSES = ["drafting", "ready", "failed"] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

// the order the call script is read in, and the order the sheet numbers it
export const CALL_STEP_KINDS = ["opening", "finding", "question", "offer", "objection"] as const;
export type CallStepKind = (typeof CALL_STEP_KINDS)[number];

// the user sees French words in the url (`?brouillon=appel&langue=darija`); the code keeps the enums
export const CHANNEL_URL_VALUES = { email: "email", whatsapp: "whatsapp", call: "appel" } as const satisfies Record<DraftChannel, string>;
export const LANGUAGE_URL_VALUES = { fr: "fr", darija_latin: "darija" } as const satisfies Record<DraftLanguage, string>;

export const CHANNEL_LABEL_KEYS = {
  email: "outreach.channels.email",
  whatsapp: "outreach.channels.whatsapp",
  call: "outreach.channels.call",
} as const satisfies Record<DraftChannel, string>;

export const CHANNEL_ROW_KEYS = {
  email: "outreach.rows.email",
  whatsapp: "outreach.rows.whatsapp",
  call: "outreach.rows.call",
} as const satisfies Record<DraftChannel, string>;

export const CALL_STEP_LABEL_KEYS = {
  opening: "outreach.callSteps.opening",
  finding: "outreach.callSteps.finding",
  question: "outreach.callSteps.question",
  offer: "outreach.callSteps.offer",
  objection: "outreach.callSteps.objection",
} as const satisfies Record<CallStepKind, string>;

export const DRAFT_LIMITS = { subject: 120, body: 2000, stepLine: 400, signalIds: 5 } as const;

export const DRAFT_OUTREACH_TASK_ID = "draft-outreach";
export const DRAFT_RUN_TTL_S = 15 * 60;
// three models at 30 s each fit inside the run, so the last fallback always gets its turn
export const DRAFT_MODEL_TIMEOUT_MS = 30_000;
export const DRAFT_MAX_DURATION_S = 120;
// queued for the whole ttl, then executing for maxDuration: a row still drafting after that has lost its run
export const DRAFT_DEADLINE_MS = (DRAFT_RUN_TTL_S + DRAFT_MAX_DURATION_S) * 1000;
// no realtime here: the three realtime slots stay for the progress screens
export const DRAFT_POLL_MS = 2000;

export const OUTREACH_ERROR_KEYS = {
  dailyLimit: "errors.outreach.dailyLimit",
  drafting: "errors.outreach.drafting",
  startFailed: "errors.outreach.startFailed",
  notFound: "errors.outreach.notFound",
} as const;
