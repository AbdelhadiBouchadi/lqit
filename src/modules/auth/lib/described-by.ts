/** Joins the ids an input's `aria-describedby` should list, skipping the absent ones. No id at all gives `undefined`. */
export const describedBy = (...ids: (string | false | null | undefined)[]) =>
  ids.filter(Boolean).join(" ") || undefined;
