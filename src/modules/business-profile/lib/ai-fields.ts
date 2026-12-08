import type { CityKey } from "@/lib/morocco-cities";

import { PROFILE_FIELDS, type ProfileField } from "../constants";

export interface ProfileFieldValues {
  companyName: string | null;
  offer: string | null;
  currentCustomers: string | null;
  strengths: readonly string[];
  serviceArea: readonly CityKey[];
}

const sameValue = (a: string | null | readonly string[], b: string | null | readonly string[]) => {
  if (Array.isArray(a) && Array.isArray(b)) {
    const left = [...a].sort();
    const right = [...b].sort();
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }
  return (typeof a === "string" ? a.trim() : a) === (typeof b === "string" ? b.trim() : b);
};

// a field keeps «Proposé par l'IA» only while its saved value is still the drafted one; compared here, never trusted
// from the client
export const recomputeAiFields = (
  aiFields: readonly ProfileField[],
  stored: ProfileFieldValues,
  next: ProfileFieldValues,
): ProfileField[] => aiFields.filter((field) => sameValue(stored[field], next[field]));

const isEmpty = (value: string | null | readonly string[]) =>
  value === null || (typeof value === "string" ? value.trim() === "" : value.length === 0);

// a re-draft overwrites fields still marked as drafted and empty ones; anything the user wrote stays
export const mergeDraft = (
  current: ProfileFieldValues,
  currentAiFields: readonly ProfileField[],
  draft: ProfileFieldValues,
): { values: ProfileFieldValues; aiFields: ProfileField[] } => {
  const values = { ...current };
  const aiFields: ProfileField[] = [];
  for (const field of PROFILE_FIELDS) {
    const wasDrafted = currentAiFields.includes(field);
    if (isEmpty(draft[field])) {
      // the new draft has nothing to say: the old drafted value stays, and so does its badge
      if (wasDrafted) aiFields.push(field);
    } else if (wasDrafted || isEmpty(current[field])) {
      Object.assign(values, { [field]: draft[field] });
      aiFields.push(field);
    }
  }
  return { values, aiFields };
};
