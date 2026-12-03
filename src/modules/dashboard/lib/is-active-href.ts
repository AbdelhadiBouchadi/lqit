/**
 * Whether a nav entry is the current section: the exact path, or any path under it (`/recherches/nouvelle` and
 * `/recherches/r_8kq2m` highlight Recherches). A shared prefix alone doesn't count: `/leadsx` is not under `/leads`.
 */
export const isActiveHref = (pathname: string | null, href: string): boolean => {
  if (!pathname) return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (href === "/") return path === "/";
  return path === href || path.startsWith(`${href}/`);
};
