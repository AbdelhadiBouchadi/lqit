// Excel in a French locale splits on «;», and the BOM tells it the file is UTF-8
export const CSV_SEPARATOR = ";";
export const CSV_BOM = "﻿";
const LINE_END = "\r\n";

// a cell a website planted as «=HYPERLINK(…)» must stay text: a leading quote stops Excel and Sheets running it
const FORMULA_START = /^[=+\-@\t\r]/;

export const escapeCsvCell = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  const needsQuotes = text.includes(CSV_SEPARATOR) || text.includes('"') || text.includes("\n") || text.includes("\r");
  return needsQuotes ? `"${text.replace(/"/g, '""')}"` : text;
};

const line = (cells: readonly (string | number | null | undefined)[]) => cells.map(escapeCsvCell).join(CSV_SEPARATOR);

// the attribution lines come after a blank line, one cell each, so a sort in Excel leaves them alone
export const toCsv = (header: readonly string[], rows: readonly (readonly (string | number | null | undefined)[])[], footer: readonly string[] = []): string => {
  const lines = [line(header), ...rows.map(line)];
  if (footer.length > 0) lines.push("", ...footer.map((text) => line([text])));
  return CSV_BOM + lines.join(LINE_END) + LINE_END;
};
