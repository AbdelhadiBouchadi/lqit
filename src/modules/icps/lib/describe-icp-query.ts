import type { CityKey } from "@/lib/morocco-cities";

import { ICP_SECTORS, NEED_SIGNALS, type NeedSignal, type OsmTag, type SectorKey } from "../constants";

export const formatTag = ({ key, value }: OsmTag) => (value === null ? key : `${key}=${value}`);

const SECTOR_BY_KEY = new Map<string, (typeof ICP_SECTORS)[number]>(ICP_SECTORS.map((sector) => [sector.key, sector]));
const SIGNAL_BY_KEY = new Map<string, NeedSignal>(NEED_SIGNALS.map((signal) => [signal.key, signal]));

export const getSector = (key: string) => SECTOR_BY_KEY.get(key);
export const getNeedSignal = (key: string) => SIGNAL_BY_KEY.get(key);

export interface IcpQueryInput {
  sectors: readonly SectorKey[];
  cities: readonly CityKey[];
  radiusKm: number;
  // known places for these exact sectors and zone; null while the form differs from what was counted
  placesCount: number | null;
}

export type IcpQueryLine =
  | { kind: "sectors"; sectors: SectorKey[] }
  | { kind: "area"; radiusKm: number; cities: CityKey[]; placesCount: number | null }
  | { kind: "sites" };

const unique = <T>(values: readonly T[]) => [...new Set(values)];

export const describeIcpQuery = ({ sectors, cities, radiusKm, placesCount }: IcpQueryInput): IcpQueryLine[] => [
  { kind: "sectors", sectors: unique(sectors) },
  { kind: "area", radiusKm, cities: unique(cities), placesCount },
  { kind: "sites" },
];

const sameSet = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((value) => b.includes(value));

// the count was made for the saved profile: any change to what selects places makes it stale
export const sameSearchArea = (
  a: Pick<IcpQueryInput, "sectors" | "cities" | "radiusKm">,
  b: Pick<IcpQueryInput, "sectors" | "cities" | "radiusKm">,
) => a.radiusKm === b.radiusKm && sameSet(unique(a.sectors), unique(b.sectors)) && sameSet(unique(a.cities), unique(b.cities));
