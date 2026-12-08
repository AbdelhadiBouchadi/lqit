import "server-only";

import { type CityKey, getCity } from "@/lib/morocco-cities";
import { ICP_LIMITS, RADIUS_STEPS, type RadiusKm, type SectorKey, type SignalKey, type TargetSize } from "@/modules/icps/constants";
import { pruneSignals } from "@/modules/icps/lib/describe-icp-query";
import { type IcpSuggestion, icpSuggestionsSchema } from "@/modules/icps/schemas";

import { generateStructured } from "./generate";
import { cleanText } from "./lib/clean-text";
import { getModelChain, type ModelEntry } from "./models";
import { buildSuggestIcpsPrompt, SUGGEST_ICPS_SYSTEM, type SuggestIcpsProfile } from "./prompts/suggest-icps";

export interface SuggestedIcp {
  name: string;
  sectors: SectorKey[];
  cities: CityKey[];
  radiusKm: RadiusKm;
  targetSize: TargetSize;
  signals: SignalKey[];
  excludes: string | null;
  rationale: string | null;
}

export const snapRadius = (km: number): RadiusKm =>
  RADIUS_STEPS.reduce((best, step) => (Math.abs(step - km) < Math.abs(best - km) ? step : best));

const unique = <T>(values: readonly T[]) => [...new Set(values)];

// a suggestion the user can't save as is (no sector, no city to centre on) is dropped, not repaired by guesswork
export const sanitizeSuggestions = (
  suggestions: readonly IcpSuggestion[],
  serviceArea: readonly CityKey[],
): SuggestedIcp[] => {
  const fallbackCities = serviceArea.filter((key) => getCity(key)).slice(0, ICP_LIMITS.citiesMax);
  const seenNames = new Set<string>();
  const kept: SuggestedIcp[] = [];

  for (const suggestion of suggestions) {
    const name = cleanText(suggestion.name).slice(0, ICP_LIMITS.name);
    const sectors = unique(suggestion.sectors).slice(0, ICP_LIMITS.sectorsMax);
    const suggestedCities = unique(suggestion.cities).slice(0, ICP_LIMITS.citiesMax);
    const cities = suggestedCities.length > 0 ? suggestedCities : fallbackCities;
    const key = name.toLowerCase();
    if (!name || sectors.length === 0 || cities.length === 0 || seenNames.has(key)) continue;
    seenNames.add(key);
    kept.push({
      name,
      sectors,
      cities,
      radiusKm: snapRadius(suggestion.radiusKm),
      targetSize: suggestion.targetSize,
      signals: pruneSignals(unique(suggestion.signals), sectors),
      excludes: cleanText(suggestion.excludes) || null,
      rationale: cleanText(suggestion.rationale) || null,
    });
  }
  return kept.slice(0, ICP_LIMITS.suggestions);
};

export const suggestIcps = async ({
  profile,
  serviceArea,
  chain = getModelChain("draft"),
}: {
  profile: SuggestIcpsProfile;
  serviceArea: readonly CityKey[];
  chain?: ModelEntry[];
}) => {
  const result = await generateStructured({
    chain,
    schema: icpSuggestionsSchema,
    system: SUGGEST_ICPS_SYSTEM,
    prompt: buildSuggestIcpsPrompt(profile),
    maxOutputTokens: 1500,
  });
  return { ...result, suggestions: sanitizeSuggestions(result.output.suggestions, serviceArea) };
};
