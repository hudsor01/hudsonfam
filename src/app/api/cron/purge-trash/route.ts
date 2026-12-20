import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { purgeExpiredTrash } from "@/lib/trash";
import { NO_STORE_HEADERS } from "@/lib/image-cache";
import { sweepOrphans, createR2SweepIO, type SweepResult } from "@/lib/r2-sweep";
import { errorCode } from "@/lib/error-summary";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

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
 * implausible orphan ratio (wrong database). The route passes no options. A
 * sweep failure never fails the purge: the purge counts are still returned with
 * `sweep: null` and only a sanitized error code is logged.
 *
 * The cutoff and batch size are server-side; no query parameter is read. The
 * response is counts only (no R2 keys) and never cached. Reading request headers keeps this
 * handler dynamic under Cache Components (no `dynamic` export).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const ok = !!secret && timingSafeEqual(sha256(given), sha256(`Bearer ${secret}`));

  if (!ok) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const { purged, failed, remaining } = await purgeExpiredTrash();

  // DATA-08: route handlers cannot use updateTag; expire immediately.
  if (purged > 0) revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 });

  // D-07: the sweep deletes R2 objects only (no rows, no public cache change).
  let sweep: {
    scanned: number;
    candidates: number;
    deleted: number;
    failed: number;
    complete: boolean;
    aborted: SweepResult["aborted"];
  } | null = null;
  try {
    const r = await sweepOrphans(createR2SweepIO());
    sweep = {
      scanned: r.scanned,
      candidates: r.candidates,
      deleted: r.deleted,
      failed: r.failed,
      complete: r.complete,
      aborted: r.aborted,
    };
  } catch (err) {
    console.error("purge-trash: orphan sweep failed", { code: errorCode(err) });
  }

  console.info("purge-trash", { purged, failed, remaining, sweep });

  return NextResponse.json({ purged, failed, remaining, sweep }, { headers: NO_STORE_HEADERS });
}
