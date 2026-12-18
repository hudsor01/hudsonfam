import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { purgeExpiredTrash } from "@/lib/trash";
import { NO_STORE_HEADERS } from "@/lib/image-cache";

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
 * The cutoff and batch size are server-side; no query parameter is read. The
 * response is counts only and never cached. Reading request headers keeps this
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
  console.info("purge-trash", { purged, failed, remaining });

  // DATA-08: route handlers cannot use updateTag; expire immediately.
  if (purged > 0) revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 });

  return NextResponse.json({ purged, failed, remaining }, { headers: NO_STORE_HEADERS });
}
