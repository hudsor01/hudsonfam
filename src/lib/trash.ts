import "server-only";
import prisma from "@/lib/prisma";
import { deleteImageFiles } from "@/lib/images";
import { errorSummary } from "@/lib/error-summary";
import { trashCutoff } from "@/lib/soft-delete";

/**
 * DATA-06 / D-09: permanent purge of trashed photos, shared by the daily cron
 * (src/app/api/cron/purge-trash/route.ts) and the owner's Trash actions
 * (src/lib/trash-actions.ts).
 *
 * Order per photo (D-09, RESEARCH "Safe purge core"):
 * 1. delete the DB row, guarded on `deletedAt IS NOT NULL`, so a concurrent
 *    Restore wins (count 0 -> skip, R2 untouched). CollectionPhoto rows cascade
 *    and Collection.coverPhotoId is nulled by the existing FKs.
 * 2. only after a guarded delete of exactly one row, delete the stored 2400px
 *    WebP and its derived sizes through deleteImageFiles (D-10: there are no
 *    other originals). A failed cleanup is retried once in the same run (D-08);
 *    if the retry also fails it is counted and logged by id, never thrown and
 *    never logged with object keys. Objects left behind are collected later by
 *    the orphan sweep (src/lib/r2-sweep.ts, run from the daily cron), so a purge
 *    no longer leaves objects for good.
 *
 * Work is bounded to PURGE_BATCH rows per call; `remaining` tells the caller
 * whether another run is needed. Every step is idempotent.
 */

export const PURGE_BATCH = 100;

/** D-08: one immediate retry; the SDK already backs off on transport errors. */
const R2_CLEANUP_ATTEMPTS = 2;

export type PurgeResult = { purged: number; failed: number; remaining: number };

export async function purgePhotos(opts: {
  ids?: string[];
  olderThan?: Date;
}): Promise<PurgeResult> {
  const where = {
    deletedAt: opts.olderThan ? { not: null, lt: opts.olderThan } : { not: null },
    ...(opts.ids ? { id: { in: opts.ids } } : {}),
  };

  const candidates = await prisma.photo.findMany({
    where,
    select: { id: true, originalPath: true },
    orderBy: [{ deletedAt: "asc" }, { id: "asc" }],
    take: PURGE_BATCH,
  });

  let purged = 0;
  let failed = 0;

  for (const { id, originalPath } of candidates) {
    const { count } = await prisma.photo.deleteMany({
      where: { id, deletedAt: { not: null } },
    });
    // Restored (or already purged) between the select and the delete.
    if (count !== 1) continue;
    purged++;

    for (let attempt = 1; attempt <= R2_CLEANUP_ATTEMPTS; attempt++) {
      try {
        await deleteImageFiles(id, originalPath);
        break;
      } catch (err) {
        if (attempt < R2_CLEANUP_ATTEMPTS) continue;
        failed++;
        console.error("purge: R2 cleanup failed", { id }, errorSummary(err));
      }
    }
  }

  const remaining = await prisma.photo.count({ where });
  return { purged, failed, remaining };
}

/** D-07: purge photos trashed more than TRASH_RETENTION_DAYS (30) days ago. */
export function purgeExpiredTrash(now: Date = new Date()): Promise<PurgeResult> {
  return purgePhotos({ olderThan: trashCutoff(now) });
}
