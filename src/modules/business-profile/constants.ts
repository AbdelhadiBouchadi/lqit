import type { Route } from 'next';

// each draft spends one request of Gemini Flash's ~20 a day, shared by every user
export const DAILY_DRAFT_CAP_PER_USER = 3;

// a claim still without a run id after this never reached Trigger.dev, so it must not lock the row
export const STALE_CLAIM_MS = 2 * 60_000;

export const PROFILE_FIELDS = [
  'companyName',
  'offer',
  'currentCustomers',
  'strengths',
  'serviceArea',
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export const PROFILE_LIMITS = {
  websiteUrl: 255,
  companyName: 120,
  offer: 600,
  currentCustomers: 400,
  strength: 80,
  strengths: 8,
  draftStrengths: 6,
  serviceArea: 13,
  excerpt: 300,
  evidence: 12,
} as const;

export const DRAFT_STATUSES = ['idle', 'drafting', 'ready', 'failed'] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

// stored in draft_error; a blocked internal address shows as unreachable on purpose
export const DRAFT_ERROR_KEYS = {
  unreachable: 'errors.profile.unreachable',
  timeout: 'errors.profile.timeout',
  robotsBlocked: 'errors.profile.robotsBlocked',
  noText: 'errors.profile.noText',
  notHtml: 'errors.profile.notHtml',
  tooLarge: 'errors.profile.tooLarge',
  aiQuota: 'errors.profile.aiQuota',
  failed: 'errors.profile.draftFailed',
} as const;
export type DraftErrorKey =
  (typeof DRAFT_ERROR_KEYS)[keyof typeof DRAFT_ERROR_KEYS];

export const DRAFT_TASK_ID = 'draft-business-profile';
export const PROFILE_DRAFT_MAX_DURATION_S = 120;
export const MAX_DRAFT_PAGES = 5;

export const ONBOARDING_PATH: Route = '/bienvenue';
export const COMPANY_PATH: Route = '/entreprise';
export const ONBOARDING_STEPS = ['site', 'profil', 'cible'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

// a saved profile goes on to its first target profile; skipping or finishing lands on the searches
export const ONBOARDING_TARGET_PATH: Route = '/bienvenue?etape=cible';
export const AFTER_ONBOARDING_PATH: Route = '/recherches';
