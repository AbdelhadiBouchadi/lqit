import { EXCLUSIVE_SIGNALS, NEED_SCORE_MAX, NEED_SIGNALS, type NeedSignalKey } from "../constants";

const MAX_POINTS = new Map<NeedSignalKey, number>(NEED_SIGNALS.map((signal) => [signal.key, signal.points]));

export const maxSignalPoints = (key: NeedSignalKey) => MAX_POINTS.get(key) ?? 0;

export interface FoundSignal {
  kind: NeedSignalKey;
  // the grade the signal reached, never above its maximum
  points: number;
}

export interface NeedScore {
  total: number;
  // what each found signal adds: 0 when the profile doesn't want it or a larger exclusive signal already counts
  points: Partial<Record<NeedSignalKey, number>>;
}

// the model never adds need points: they come from the signals found and the profile's wanted list only
export const needScore = (found: readonly FoundSignal[], wanted: readonly NeedSignalKey[]): NeedScore => {
  const wantedSet = new Set(wanted);
  const reached = new Map<NeedSignalKey, number>();
  for (const { kind, points } of found) {
    reached.set(kind, Math.max(reached.get(kind) ?? 0, Math.min(Math.max(0, points), maxSignalPoints(kind))));
  }
  const exclusiveWinner = [...reached]
    .filter(([kind]) => EXCLUSIVE_SIGNALS.includes(kind) && wantedSet.has(kind))
    .sort(([, a], [, b]) => b - a)[0]?.[0];

  const points: Partial<Record<NeedSignalKey, number>> = {};
  let total = 0;
  for (const [kind, value] of reached) {
    const counts = wantedSet.has(kind) && (!EXCLUSIVE_SIGNALS.includes(kind) || kind === exclusiveWinner);
    points[kind] = counts ? value : 0;
    total += points[kind] ?? 0;
  }
  return { total: Math.min(total, NEED_SCORE_MAX), points };
};

// the scoring panel's «Besoin» column: the most a lead can get from what the profile wants
export const maxNeedScore = (wanted: readonly NeedSignalKey[]) =>
  needScore(
    wanted.map((kind) => ({ kind, points: maxSignalPoints(kind) })),
    wanted,
  ).total;
