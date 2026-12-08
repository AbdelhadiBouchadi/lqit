interface Rule {
  allow: boolean;
  path: string;
}

const matchesPath = (pattern: string, path: string): boolean => {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const regex = body
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${regex}${anchored ? "$" : ""}`).test(path);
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
    if (value) current.rules.push({ allow: field === "allow", path: value });
  }

  const name = agent.toLowerCase();
  const named = groups.filter((group) => group.agents.some((value) => value !== "*" && name.includes(value)));
  const chosen = named.length > 0 ? named : groups.filter((group) => group.agents.includes("*"));
  return chosen.flatMap((group) => group.rules);
};

// longest match wins, allow wins a tie (RFC 9309)
export const isAllowedByRobots = (robotsTxt: string, agent: string, path: string): boolean => {
  let best: Rule | null = null;
  for (const rule of rulesFor(robotsTxt, agent)) {
    if (!matchesPath(rule.path, path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) {
      best = rule;
    }
  }
  return best?.allow ?? true;
};
