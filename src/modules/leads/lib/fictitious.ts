// demo places carry ids no source ever gives: an Overture id under our own prefix, a negative OSM id
export const FICTITIOUS_OVERTURE_PREFIX = "demo_";

export const isFictitiousPlace = ({ overtureId, osmId }: { overtureId: string | null; osmId: number | null }) =>
  (overtureId?.startsWith(FICTITIOUS_OVERTURE_PREFIX) ?? false) || (osmId !== null && osmId < 0);
