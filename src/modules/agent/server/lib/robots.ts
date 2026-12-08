interface Rule {
  allow: boolean;
  path: string;
}

const UNRESERVED = /^[A-Za-z0-9\-._~]$/;
const utf8 = new TextEncoder();

// rule and path compared in one form: non-ascii as utf-8 %XX, hex upper-cased, unreserved octets decoded, %2F never
export const normalizeRobotsPath = (value: string): string =>
  value.replace(/%([0-9a-fA-F]{2})|[^\x00-\x7F]+/g, (match, hex: string | undefined) => {
    if (hex === undefined) {
      return Array.from(utf8.encode(match), (byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`).join("");
    }
    const char = String.fromCharCode(Number.parseInt(hex, 16));
    return UNRESERVED.test(char) ? char : `%${hex.toUpperCase()}`;
  });

// the glob loop with one backtrack point: a hostile pattern costs rule length times path length, never more
const matchesPath = (pattern: string, path: string): boolean => {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  let p = 0;
  let s = 0;
  let star = -1;
  let resume = 0;
  while (s < path.length) {
    if (body[p] === "*") {
      star = p++;
      resume = s;
    } else if (p === body.length && !anchored) {
      return true;
    } else if (p < body.length && body[p] === path[s]) {
      p++;
      s++;
    } else if (star >= 0) {
      p = star + 1;
      s = ++resume;
    } else {
      return false;
    }
  }
  while (body[p] === "*") p++;
  return p === body.length;
};

// the groups for our agent, or `*` when none names us; empty disallow lines mean "allow all"
const rulesFor = (robotsTxt: string, agent: string): Rule[] => {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;

  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current || (field !== "allow" && field !== "disallow")) continue;
    if (value) current.rules.push({ allow: field === "allow", path: normalizeRobotsPath(value) });
  }

  const name = agent.toLowerCase();
  const named = groups.filter((group) => group.agents.some((value) => value !== "*" && name.includes(value)));
  const chosen = named.length > 0 ? named : groups.filter((group) => group.agents.includes("*"));
  return chosen.flatMap((group) => group.rules);
};

// longest match wins, allow wins a tie (RFC 9309)
export const isAllowedByRobots = (robotsTxt: string, agent: string, rawPath: string): boolean => {
  const path = normalizeRobotsPath(rawPath);
  let best: Rule | null = null;
  for (const rule of rulesFor(robotsTxt, agent)) {
    if (!matchesPath(rule.path, path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) {
      best = rule;
    }
  }
  return best?.allow ?? true;
};
