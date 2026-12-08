// control chars (tab and newline included), zero-width chars, bidi overrides and the bom
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁯﻿]/g;

// website and model text before storage: one line, nothing invisible that could hide or reorder words
export const cleanText = (value: string): string =>
  value
    .replace(/[\t\n\r\f\v]+/g, " ")
    .replace(INVISIBLE, "")
    .replace(/\s+/g, " ")
    .trim();
