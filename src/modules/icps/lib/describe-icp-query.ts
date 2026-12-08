import type { CityKey } from "@/lib/morocco-cities";

import { ICP_SECTORS, ICP_SIGNALS, type IcpSignal, type OsmTag, type SectorKey, type SignalKey } from "../constants";

export const formatTag = ({ key, value }: OsmTag) => (value === null ? key : `${key}=${value}`);

// alternatives on one key read as stars=3|4, on different keys as «website ou contact:website» in the ui
export const formatSignalTags = (tags: readonly OsmTag[]): string[] => {
  const [first] = tags;
  if (first && tags.length > 1 && tags.every((tag) => tag.key === first.key && tag.value !== null)) {
    return [`${first.key}=${tags.map((tag) => tag.value).join("|")}`];
  }
  return tags.map(formatTag);
};

const SECTOR_BY_KEY = new Map<string, (typeof ICP_SECTORS)[number]>(ICP_SECTORS.map((sector) => [sector.key, sector]));
const SIGNAL_BY_KEY = new Map<string, IcpSignal>(ICP_SIGNALS.map((signal) => [signal.key, signal]));

export const getSector = (key: string) => SECTOR_BY_KEY.get(key);
export const getSignal = (key: string) => SIGNAL_BY_KEY.get(key);

// a signal with appliesTo shows only when one of its sectors is picked (stars only make sense on hotels)
export const signalApplies = (signal: IcpSignal, sectors: readonly SectorKey[]) =>
  !("appliesTo" in signal) || signal.appliesTo.some((sector) => sectors.includes(sector));

export const applicableSignals = (sectors: readonly SectorKey[]): IcpSignal[] =>
  ICP_SIGNALS.filter((signal) => signalApplies(signal, sectors));

// a hidden signal must not stay checked and narrow the search without the user seeing it; the list's order wins
export const pruneSignals = (signals: readonly SignalKey[], sectors: readonly SectorKey[]): SignalKey[] => {
  const picked = new Set(signals);
  return applicableSignals(sectors)
    .map((signal) => signal.key)
    .filter((key) => picked.has(key));
};

export interface IcpQueryInput {
  sectors: readonly SectorKey[];
  cities: readonly CityKey[];
  radiusKm: number;
  signals: readonly SignalKey[];
}

export type IcpQueryLine =
  | { kind: "sectors"; tags: string[] }
  | { kind: "signals"; signals: { key: SignalKey; tags: string[] }[] }
  | { kind: "area"; radiusKm: number; cities: CityKey[] };

const unique = <T>(values: readonly T[]) => [...new Set(values)];

export const describeIcpQuery = ({ sectors, cities, radiusKm, signals }: IcpQueryInput): IcpQueryLine[] => {
  const sectorTags = unique(sectors.flatMap((key) => getSector(key)?.tags.map(formatTag) ?? []));
  const signalLines = pruneSignals(signals, sectors).flatMap((key) => {
    const signal = getSignal(key);
    return signal ? [{ key, tags: formatSignalTags(signal.tags) }] : [];
  });

  return [
    { kind: "sectors", tags: sectorTags },
    ...(signalLines.length > 0 ? [{ kind: "signals" as const, signals: signalLines }] : []),
    { kind: "area", radiusKm, cities: unique(cities) },
  ];
};
