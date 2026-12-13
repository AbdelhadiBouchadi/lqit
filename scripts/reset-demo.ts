// the nightly reset by hand; `--dry-run` only counts what it would delete
import { resetDemo } from "@/database/seed-demo";

const dryRun = process.argv.includes("--dry-run");

resetDemo({ dryRun })
  .then((result) => {
    if (result.skipped) {
      console.info("Demo reset: skipped, DEMO_ACCOUNT_EMAIL is not set.");
      return;
    }
    console.info(dryRun ? "Demo reset (dry run): rows that would be deleted, then seeded again" : "Demo reset: rows before");
    console.table(result.before);
    if ("after" in result) {
      console.info("Rows after");
      console.table(result.after);
    }
  })
  .catch((error: unknown) => {
    console.error("Demo reset failed:", error);
    process.exitCode = 1;
  });
