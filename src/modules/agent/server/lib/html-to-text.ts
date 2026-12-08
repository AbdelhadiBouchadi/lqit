// enough for the model to read five pages inside the free tier's tokens-per-minute
export const MAX_PAGE_CHARS = 6000;

const DROPPED_BLOCKS = ["script", "style", "noscript", "template", "svg", "iframe", "nav", "footer", "form", "select"];
const BLOCK_TAGS =
  /<\/?(?:p|div|section|article|main|aside|header|h[1-6]|li|ul|ol|dl|dt|dd|tr|td|th|table|blockquote|figcaption|br|hr)\b[^<>]*>/gi;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  laquo: "«",
  raquo: "»",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  agrave: "à",
  acirc: "â",
  ccedil: "ç",
  ocirc: "ô",
  icirc: "î",
  iuml: "ï",
  ucirc: "û",
  ugrave: "ù",
  Eacute: "É",
  euro: "€",
  copy: "©",
  reg: "®",
  deg: "°",
};

export const decodeEntities = (value: string): string =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#")) {
      const code = entity[1]?.toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity] ?? match;
  });

export const extractTitle = (html: string): string | null => {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = match?.[1] ? decodeEntities(match[1]).replace(/\s+/g, " ").trim() : "";
  return title || null;
};

const isNameChar = (char: string | undefined) => char !== undefined && /\w/.test(char);

// index just past `</tag` + optional spaces + `>`, searching from `from`, or -1
const findClose = (lower: string, tag: string, from: number): number => {
  const close = `</${tag}`;
  for (let at = lower.indexOf(close, from); at >= 0; at = lower.indexOf(close, at + 1)) {
    let end = at + close.length;
    while (end < lower.length && /\s/.test(lower[end] ?? "")) end++;
    if (lower[end] === ">") return end + 1;
  }
  return -1;
};

// one forward pass per tag, so 1 MB of unclosed openings stays linear; an unclosed block runs to the end
const dropBlock = (html: string, tag: string): string => {
  const lower = html.toLowerCase();
  const open = `<${tag}`;
  let kept = "";
  let from = 0;
  for (;;) {
    let start = lower.indexOf(open, from);
    while (start >= 0 && isNameChar(lower[start + open.length])) start = lower.indexOf(open, start + 1);
    if (start < 0) return kept + html.slice(from);
    kept += `${html.slice(from, start)} `;
    const end = findClose(lower, tag, start + open.length);
    if (end < 0) return kept;
    from = end;
  }
};

const dropComments = (html: string): string => {
  let kept = "";
  let from = 0;
  for (;;) {
    const start = html.indexOf("<!--", from);
    if (start < 0) return kept + html.slice(from);
    kept += `${html.slice(from, start)} `;
    const end = html.indexOf("-->", start + 4);
    if (end < 0) return kept;
    from = end + 3;
  }
};

// visible prose only, one block per line; the result is text for a model, never rendered as html
export const htmlToText = (html: string, maxChars = MAX_PAGE_CHARS): string => {
  let text = dropComments(html);
  for (const tag of ["head", ...DROPPED_BLOCKS]) text = dropBlock(text, tag);
  // [^<>] keeps each tag match from scanning past the next `<`, so a page of bare `<` stays linear
  text = text
    .replace(BLOCK_TAGS, "\n")
    .replace(/<[^<>]+>/g, " ")
    .replace(/[<>]/g, " ");
  text = decodeEntities(text);

  const lines = text
    .split("\n")
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .filter((line) => line.length > 1);
  const joined = lines.join("\n");
  if (joined.length <= maxChars) return joined;

  // cut on a word boundary so the last quote the model sees is whole
  const cut = joined.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.8 ? cut.slice(0, lastSpace) : cut).trimEnd();
};
