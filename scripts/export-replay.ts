// pnpm replay:export <analysisId> [--offset <seconds>] [--duration <seconds>]
// --offset is the video time of the session start: 0 when the video is trimmed to it, 3 if it starts at 0:03
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { eq } from "drizzle-orm";

import { db } from "@/database";
import { deepAnalyses } from "@/database/schema";
import { replayChapters } from "@/modules/deep-search/lib/replay";
import { type ReplayFile, replayFileSchema } from "@/modules/deep-search/schemas";

const OUT = fileURLToPath(new URL("../src/modules/deep-search/demo/replay.json", import.meta.url));
// the replay is public: only Abdelhadi's own fictitious site on a free vercel.app address may be in it
const ALLOWED_HOST = /\.vercel\.app$/;

const argValue = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};

const main = async () => {
  const analysisId = process.argv[2];
  if (!analysisId || analysisId.startsWith("--")) throw new Error("usage: pnpm replay:export <analysisId> [--offset <seconds>] [--duration <seconds>]");
  const offset = Number(argValue("--offset") ?? 0);
  if (!Number.isFinite(offset)) throw new Error("--offset must be a number of seconds");

  const row = await db.query.deepAnalyses.findFirst({
    where: eq(deepAnalyses.id, analysisId),
    columns: { steps: true, startedAt: true, endedAt: true, status: true },
    with: { lead: { columns: { companyName: true, domain: true } } },
  });
  if (!row) throw new Error(`no analysis ${analysisId}`);
  if (row.status !== "done") throw new Error(`analysis ${analysisId} is ${row.status}, not done`);
  if (!row.startedAt || !row.endedAt) throw new Error("the analysis has no start or end time");
  const domain = row.lead.domain;
  if (!domain || !ALLOWED_HOST.test(domain)) throw new Error(`refused: ${domain ?? "no domain"} is not a *.vercel.app site`);

  // timed from the video's first frame; urls dropped, the journal never needs them and the file is public
  const steps = row.steps
    .map((step) => {
      const timed = { ...step, at: Math.round((step.at + offset) * 10) / 10 };
      delete timed.url;
      return timed;
    })
    .filter((step) => step.at >= 0)
    // the player walks the journal in order and stops at the first row still to come
    .toSorted((a, b) => a.at - b.at);
  const sessionSeconds = (row.endedAt.getTime() - row.startedAt.getTime()) / 1000;
  const durationSeconds = Number(argValue("--duration") ?? Math.ceil(sessionSeconds + offset));
  const lastAt = steps.at(-1)?.at ?? 0;
  if (!Number.isFinite(durationSeconds) || durationSeconds < lastAt) throw new Error(`--duration must reach the last journal row, at ${lastAt} s`);

  const file: ReplayFile = replayFileSchema.parse({
    real: true,
    recordedAt: row.startedAt.toISOString(),
    domain,
    companyName: row.lead.companyName,
    durationSeconds,
    steps,
    chapters: replayChapters(steps),
  });
  writeFileSync(OUT, `${JSON.stringify(file, null, 2)}\n`);
  console.info(`Replay: ${file.steps.length} journal rows, ${file.chapters.length} chapters, ${file.durationSeconds} s, written to ${OUT}.`);
  console.info("Next: pnpm demo:reset, so the demo's seeded analysis takes the new journal.");
};

main().catch((error: unknown) => {
  console.error("Replay export failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
