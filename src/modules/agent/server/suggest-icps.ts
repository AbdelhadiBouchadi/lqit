import "server-only";

import { type CityKey, getCity } from "@/lib/morocco-cities";
import { ICP_LIMITS, RADIUS_STEPS, type RadiusKm, type NeedSignalKey, NEED_SIGNAL_KEYS, type SectorKey, SUGGEST_MAX_DURATION_S, type TargetSize, DEFAULT_WANTED_SIGNALS } from "@/modules/icps/constants";
import { type IcpSuggestion, icpSuggestionsSchema } from "@/modules/icps/schemas";

import { generateStructured, modelBudgetMs } from "./generate";
import { cleanText } from "./lib/clean-text";
import { getModelChain, type ModelEntry } from "./models";
import { buildSuggestIcpsPrompt, SUGGEST_ICPS_SYSTEM, type SuggestIcpsProfile } from "./prompts/suggest-icps";

export interface SuggestedIcp {
  name: string;
  sectors: SectorKey[];
  cities: CityKey[];
  radiusKm: RadiusKm;
  targetSize: TargetSize;
  wantedSignals: NeedSignalKey[];
  aiSignals: boolean;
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
    const wanted = NEED_SIGNAL_KEYS.filter((signal) => suggestion.wantedSignals.includes(signal));
    const key = name.toLowerCase();
    if (!name || sectors.length === 0 || cities.length === 0 || seenNames.has(key)) continue;
    seenNames.add(key);
    kept.push({
      name,
      sectors,
      cities,
      radiusKm: snapRadius(suggestion.radiusKm),
      targetSize: suggestion.targetSize,
      // list order, and never empty: a profile must want at least one signal to score need
      wantedSignals: wanted.length > 0 ? wanted : [...DEFAULT_WANTED_SIGNALS],
      aiSignals: true,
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
  budgetMs = modelBudgetMs(SUGGEST_MAX_DURATION_S),
}: {
  profile: SuggestIcpsProfile;
  serviceArea: readonly CityKey[];
  chain?: ModelEntry[];
  budgetMs?: number;
}) => {
  const result = await generateStructured({
    chain,
    schema: icpSuggestionsSchema,
    instructions: SUGGEST_ICPS_SYSTEM,
    prompt: buildSuggestIcpsPrompt(profile),
    maxOutputTokens: 1500,
    budgetMs,
  });
  return { ...result, suggestions: sanitizeSuggestions(result.output.suggestions, serviceArea) };
};
