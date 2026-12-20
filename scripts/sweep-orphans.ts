/**
 * Phase 50 (D-09) — Orphan sweep dry run
 *
 * Runs the real orphan-sweep core against R2 and the database in dry-run mode
 * and prints counts only. Read-only: it lists objects and queries Photo, and
 * never deletes. Real deletes happen only in the daily cron
 * (/api/cron/purge-trash).
 *
 * Requires DATABASE_URL and R2_* in .env.local (bun loads it automatically);
 * run from the main working tree only, never a worktree.
 *
 * Usage: bun run scripts/sweep-orphans.ts
 *
 * There are deliberately no options: any argument exits 1.
 */

import prisma from "../src/lib/prisma";
import {
  SWEEP_MIN_AGE_MS,
  createR2SweepIO,
  missingSweepEnv,
  sweepOrphans,
} from "../src/lib/r2-sweep";
import { errorCode } from "../src/lib/error-summary";

const USAGE = "Usage: bun run scripts/sweep-orphans.ts";

async function main() {
  if (process.argv.slice(2).length > 0) {
    console.error(USAGE);
    process.exit(1);
  }
  const missing = missingSweepEnv(process.env);
  if (missing.length > 0) {
    // Names only, never values.
    console.error(
      `Missing required env: ${missing.join(", ")}. Run from the main working tree with .env.local present.`
    );
    process.exit(1);
  }
  console.log("Mode: dry run (counts only, deletes nothing)");

  try {
    const r = await sweepOrphans(createR2SweepIO(), { dryRun: true });
    const hours = SWEEP_MIN_AGE_MS / (60 * 60 * 1000);
    console.log(`scanned: ${r.scanned}`);
    console.log(
      `kept: unparsed=${r.unparsed} younger_than_${hours}h=${r.young} live_photo_row=${r.live} referenced_key=${r.referenced}`
    );
    console.log(`orphan candidates: ${r.candidates}`);
    console.log(
      `by prefix: originals=${r.byPrefix.originals} derived=${r.byPrefix.derived}`
    );
    console.log(
      `by age: 2d-7d=${r.byAge["2d-7d"]} 7d-30d=${r.byAge["7d-30d"]} 30d+=${r.byAge["30d+"]}`
    );
    console.log(`complete: ${r.complete ? "yes" : "no"}`);
    console.log(`aborted: ${r.aborted ?? "none"}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  // Code only: Prisma and SDK messages can embed the Neon or R2 host.
  console.error(`sweep-orphans failed: ${errorCode(err)}`);
  process.exit(1);
});
