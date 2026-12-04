export const SCORE_BANDS = ["high", "medium", "low"] as const;
export type ScoreBand = (typeof SCORE_BANDS)[number];

export const HIGH_SCORE_MIN = 75;
export const MEDIUM_SCORE_MIN = 50;

/** The band of a 0–100 score. Out-of-range input is clamped first, so a bad value can't pick the wrong colour. */
export const getScoreBand = (score: number): ScoreBand => {
  const clamped = Math.min(100, Math.max(0, score));
  if (clamped >= HIGH_SCORE_MIN) return "high";
  if (clamped >= MEDIUM_SCORE_MIN) return "medium";
  return "low";
};
