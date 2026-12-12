// control chars (tab and newline included), zero-width chars, bidi overrides and the bom
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁯﻿]/g;

// website and model text before storage: one line, nothing invisible that could hide or reorder words
export const cleanText = (value: string): string =>
  value
    .replace(/[\t\n\r\f\v]+/g, " ")
    .replace(INVISIBLE, "")
    .replace(/\s+/g, " ")
    .trim();

// message bodies keep their paragraphs: each line is cleaned, runs of blank lines become one
export const cleanParagraphs = (value: string): string =>
  value
    .split(/\r\n?|\n/)
    .map(cleanText)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// loose enough for a model that swaps ’ for ' or changes case, strict on the words themselves; `<` and `>` become
// spaces as they did in the prompt, so a quote of «Commandes < 100 unités» still matches
export const comparableText = (value: string) =>
  cleanText(value.replace(/[<>]/g, " "))
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»„]/g, '"')
    .replace(/\s*"\s*/g, '"')
    .replace(/[.…]+$/, "");

// the evidence rule: a quote of at least 8 characters found in the text the browser or the fetch actually read
export const quoteAppearsIn = (excerpt: string, text: string) => {
  const needle = comparableText(excerpt);
  return needle.length >= 8 && comparableText(text).includes(needle);
};
