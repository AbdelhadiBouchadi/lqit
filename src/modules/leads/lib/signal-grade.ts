import { EXCLUSIVE_SIGNALS, type NeedSignalKey, SLOW_GRADES, SOCIAL_GRADES } from "@/modules/icps/constants";
import { maxSignalPoints } from "@/modules/icps/lib/need-score";

import type { SignalParams } from "../schemas";

export interface StoredSignal {
  kind: NeedSignalKey;
  // what the signal adds to this lead's need score, as the search saved it
  points: number;
  params: SignalParams;
}

// the grade the signal reached on this lead, whether or not the profile wanted it
export const signalGrade = ({ kind, params }: Pick<StoredSignal, "kind" | "params">): number => {
  if (kind === "website_slow") {
    if (params.band === "poor") return SLOW_GRADES.poor;
    if (params.band === "fair") return SLOW_GRADES.fair;
    return maxSignalPoints(kind);
  }
  if (kind === "social_only") {
    if (params.linkInBio === true || params.siteOnly === true) return SOCIAL_GRADES.linkInBio;
    if (typeof params.networks === "number" && params.networks >= 2) return SOCIAL_GRADES.several;
    return SOCIAL_GRADES.one;
  }
  return maxSignalPoints(kind);
};

export type SignalPointsState = { kind: "points"; points: number } | { kind: "counted" } | { kind: "unwanted" };

// a zero is either the smaller half of «Sans site» / «Site en panne», or a signal the profile doesn't look for
export const signalPointsState = (signal: StoredSignal, all: readonly StoredSignal[]): SignalPointsState => {
  if (signal.points > 0) return { kind: "points", points: signal.points };
  const exclusive = EXCLUSIVE_SIGNALS.includes(signal.kind);
  const partnerCounts = all.some((other) => other.kind !== signal.kind && EXCLUSIVE_SIGNALS.includes(other.kind) && other.points > 0);
  return exclusive && partnerCounts ? { kind: "counted" } : { kind: "unwanted" };
};

// by points, then by grade, so a signal the profile doesn't want comes last
export const compareSignals = (a: StoredSignal, b: StoredSignal) => b.points - a.points || signalGrade(b) - signalGrade(a);

// LCP or fetch time in seconds, one decimal, for «LCP mobile 3,1 s»
export const slowSeconds = (params: SignalParams): number | null =>
  typeof params.ms === "number" ? Math.round(params.ms / 100) / 10 : null;
