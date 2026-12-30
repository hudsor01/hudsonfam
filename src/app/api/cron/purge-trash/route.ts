import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { isCronRequest } from "@/lib/cron-auth";
import { purgeExpiredShared } from "@/lib/shared-items";
import { purgeExpiredTrash } from "@/lib/trash";
import { NO_STORE_HEADERS } from "@/lib/image-cache";
import { sweepOrphans, createR2SweepIO, type SweepResult } from "@/lib/r2-sweep";
import { errorCode } from "@/lib/error-summary";
import { recordCleanupSuccess } from "@/lib/cleanup-heartbeat";

/**
 * GET /api/cron/purge-trash
 *
 * DATA-06 / D-07, D-09: daily Vercel Cron (vercel.json, 06:17 UTC, production
 * deployments only) that permanently deletes photos trashed more than 30 days
 * ago, one batch per run (src/lib/trash.ts). Idempotent: whatever a run leaves
 * is picked up by the next one.
 *
 * Auth: Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Both sides are
 * hashed to equal-length SHA-256 digests and compared with timingSafeEqual, so
 * neither the content nor the length of the secret leaks through timing. An
 * unset CRON_SECRET rejects every request (fail closed).
 *
 * After the purge, the R2 orphan sweep runs (D-07, src/lib/r2-sweep.ts). It
 * deletes only objects that parse as photo keys, are older than 48 h, and have
 * no Photo row (trashed rows included) by id or key; it is bounded per run and
 * aborts with zero deletions on a database error, an empty Photo table or an
 * implausible orphan ratio (wrong database). 50 WR-02: real deletes happen only
 * when VERCEL_ENV is "production". Anywhere else (preview, `next dev`,
 * `next start`) the same sweep runs with dryRun: true and the response reports
 * `dryRun: true`, so a non-production database paired with the production
 * bucket can never delete objects. A sweep failure never fails the purge: the
 * purge counts are still returned with `sweep: null` and only a sanitized error
 * code is logged. 50 WR-04: a sweep abort and any failed delete are logged at
 * error level with counts and error codes, and errorCodes is in the response.
 *
 * 50 IN-08: a purge failure (for example a database error) is caught: it is
 * logged as a sanitized code, the sweep still runs, and the route answers 500
 * `{ error, code, sweep }` with the no-store headers. Running the sweep then is
 * safe because it re-reads the database itself and deletes nothing unless
 * every one of its own reads succeeds; rows the purge removed before failing
 * leave objects that are the orphans the sweep exists to remove.
 *
 * After a clean production run (no failed deletes, sweep not aborted) a
 * heartbeat is saved; the daily check alerts when it gets old
 * (src/lib/cleanup-heartbeat.ts).
 *
 * The cutoff and batch size are server-side; no query parameter is read. The
 * response is counts only (no R2 keys) and never cached. Reading request headers keeps this
 * handler dynamic under Cache Components (no `dynamic` export).
 */
export async function GET(request: NextRequest) {
  if (!isCronRequest(request)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  // 50 IN-08: a purge failure still runs the sweep and still answers no-store.
  let purge: Awaited<ReturnType<typeof purgeExpiredTrash>> | null = null;
  let purgeErrorCode: string | null = null;
  try {
    purge = await purgeExpiredTrash();
  } catch (err) {
    purgeErrorCode = errorCode(err);
    console.error("purge-trash: purge failed", { code: purgeErrorCode });
  }

  // Declined and taken-down shared items, which were never public or no longer are.
  let shared: Awaited<ReturnType<typeof purgeExpiredShared>> | null = null;
  try {
    shared = await purgeExpiredShared();
  } catch (err) {
    console.error("purge-trash: shared items failed", { code: errorCode(err) });
  }

  // DATA-08: route handlers cannot use updateTag; expire immediately. After a
  // failed purge the number of rows already deleted is unknown, so expire too.
  if (purge === null || purge.purged > 0) revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 });

  // D-07: the sweep deletes R2 objects only (no rows, no public cache change).
  // 50 IN-03: the summary is a subset of SweepResult, never a hand-kept copy.
  let sweep: Pick<
    SweepResult,
    "dryRun" | "scanned" | "candidates" | "deleted" | "failed" | "errorCodes" | "complete" | "aborted"
  > | null = null;
  try {
    // 50 WR-02: only the production deployment deletes; everything else counts.
    const live = process.env.VERCEL_ENV === "production";
    const r = await sweepOrphans(createR2SweepIO(), { dryRun: !live });
    sweep = {
      dryRun: r.dryRun,
      scanned: r.scanned,
      candidates: r.candidates,
      deleted: r.deleted,
      failed: r.failed,
      errorCodes: r.errorCodes,
      complete: r.complete,
      aborted: r.aborted,
    };
    // 50 WR-04: an abort or a failed delete is an error, not a routine count.
    // Counts and sanitized codes only, never keys.
    if (r.aborted) {
      console.error("purge-trash: orphan sweep aborted", {
        reason: r.aborted,
        candidates: r.candidates,
        scanned: r.scanned,
        dryRun: r.dryRun,
      });
    }
    if (r.failed > 0) {
      console.error("purge-trash: orphan sweep delete failures", {
        failed: r.failed,
        deleted: r.deleted,
        errorCodes: r.errorCodes,
      });
    }
  } catch (err) {
    console.error("purge-trash: orphan sweep failed", { code: errorCode(err) });
  }

  const clean = purge?.failed === 0 && shared?.failed === 0 && sweep?.failed === 0 && !sweep.aborted;
  if (clean && process.env.VERCEL_ENV === "production") {
    try {
      await recordCleanupSuccess();
    } catch (err) {
      console.error("purge-trash: heartbeat failed", { code: errorCode(err) });
    }
  }

  if (purge === null) {
    console.info("purge-trash", { purge: null, sweep });
    return NextResponse.json(
      { error: "Purge failed", code: purgeErrorCode, sweep },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const { purged, failed, remaining } = purge;
  console.info("purge-trash", { purged, failed, remaining, sweep });

  return NextResponse.json({ purged, failed, remaining, sweep }, { headers: NO_STORE_HEADERS });
}
