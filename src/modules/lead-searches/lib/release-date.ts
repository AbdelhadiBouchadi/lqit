// an Overture release is named by its date («2026-11-18.0»); the seed fixture's isn't, so the import time stands in
export const releaseDate = (release: string | null, importedAt?: Date | null): Date | null => {
  if (release && /^\d{4}-\d{2}-\d{2}/.test(release)) return new Date(`${release.slice(0, 10)}T00:00:00Z`);
  return importedAt ?? null;
};
