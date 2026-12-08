// enough for the model to read five pages inside the free tier's tokens-per-minute
export const MAX_PAGE_CHARS = 6000;

const DROPPED_BLOCKS = ["script", "style", "noscript", "template", "svg", "iframe", "nav", "footer", "form", "select"];
const BLOCK_TAGS =
  /<\/?(?:p|div|section|article|main|aside|header|h[1-6]|li|ul|ol|dl|dt|dd|tr|td|th|table|blockquote|figcaption|br|hr)\b[^>]*>/gi;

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

// visible prose only, one block per line; the result is text for a model, never rendered as html
export const htmlToText = (html: string, maxChars = MAX_PAGE_CHARS): string => {
  let text = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<head\b[\s\S]*?<\/head>/gi, " ");
  for (const tag of DROPPED_BLOCKS) {
    text = text.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, "gi"), " ");
  }
  text = text
    .replace(BLOCK_TAGS, "\n")
    .replace(/<[^>]+>/g, " ")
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
