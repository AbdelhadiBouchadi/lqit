// a link built from a website, OSM or a model: http(s) only, no credentials, else null and the caller renders text
export const safeExternalUrl = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  return url.href;
};

// «atlas-emballage.ma/produits» for display: no scheme, no www, no trailing slash
export const displayUrl = (href: string): string => {
  try {
    const url = new URL(href);
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
    return `${host}${path}`;
  } catch {
    return href;
  }
};
