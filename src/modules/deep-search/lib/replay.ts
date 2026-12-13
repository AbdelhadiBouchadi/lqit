import type { ReplayChapter } from "../constants";
import type { DeepFinding, DeepStep, ReplayChapterMark } from "../schemas";
import { journalLine } from "./journal";

// the first step of each phase of the plan marks a chapter on the player's track
const CHAPTER_STEPS: Record<ReplayChapter, readonly string[]> = {
  site: ["openSite"],
  contact: ["contactPaths", "contactListing"],
  social: ["searchSocial", "openSocial", "socialRead", "socialNotFound"],
  summary: ["summary"],
};

export const replayChapters = (steps: readonly DeepStep[]): ReplayChapterMark[] =>
  (Object.entries(CHAPTER_STEPS) as [ReplayChapter, readonly string[]][])
    .flatMap(([key, messageKeys]) => {
      const first = steps.find((step) => messageKeys.includes(step.messageKey));
      return first ? [{ key, at: first.at }] : [];
    })
    .toSorted((a, b) => a.at - b.at);

// the journal row the video is on: the last one whose time has come, -1 before the first
export const stepIndexAt = (steps: readonly DeepStep[], seconds: number) => {
  let index = -1;
  for (const [at, step] of steps.entries()) {
    if (step.at <= seconds) index = at;
    else break;
  }
  return index;
};

export const findingsAt = (analysisId: string, steps: readonly DeepStep[], seconds: number): DeepFinding[] =>
  steps.slice(0, stepIndexAt(steps, seconds) + 1).flatMap((step) => {
    const line = journalLine(step);
    return line.kind === "finding" ? [{ analysisId, key: line.finding, points: line.points, counted: line.counted }] : [];
  });

// the score as the live page showed it at that moment: provisional points, then the bilan's own number
export const scoreAt = (steps: readonly DeepStep[], seconds: number, scoreBefore: number, scoreAfter: number) => {
  const seen = steps.slice(0, stepIndexAt(steps, seconds) + 1);
  if (seen.some((step) => step.messageKey === "summary")) return scoreAfter;
  const points = findingsAt("", seen, seconds).reduce((sum, finding) => sum + (finding.counted ? 0 : finding.points), 0);
  return Math.min(Math.max(scoreBefore, scoreAfter), scoreBefore + points);
};
