import "server-only";
import { capSourceFromRequest } from "@/lib/email";
import { errorSummary } from "@/lib/error-summary";
import { deleteImageFiles } from "@/lib/images";
import prisma from "@/lib/prisma";
import { trashCutoff, WAITING_PHOTO } from "@/lib/soft-delete";
import { nextChicagoDayStart } from "@/lib/upload-limits";
import { bumpWindowCounter } from "@/lib/window-counter";

/** Waiting for the owner. Someone whose photos all failed, and who wrote nothing, left an empty item. */
export const WAITING = {
  approvedAt: null,
  deletedAt: null,
  OR: [{ memory: { not: null } }, { photos: { some: {} } }],
};

/** Everything the owner has to look at: items from /share, and photos from signed-in relatives. */
export async function waitingCount(): Promise<number> {
  const [items, photos] = await Promise.all([
    prisma.sharedItem.count({ where: WAITING }),
    prisma.photo.count({ where: WAITING_PHOTO }),
  ]);
  return items + photos;
}

const HOUR_MS = 3_600_000;

/** An item takes photos and corrections from its sender for an hour, until the owner has decided. */
export const stillOpen = (id: string, now = Date.now()) => ({
  id,
  approvedAt: null,
  deletedAt: null,
  createdAt: { gt: new Date(now - HOUR_MS) },
});

// A day's sends without an account. Signed-in uploads are counted elsewhere, so a
// flood here can't block them. One address can't use up the whole site's day.
export const SHARE_LIMITS = {
  words: { sender: 30, site: 150 },
  photo: { sender: 60, site: 300 },
} as const;
/** Photos kept at once for items that are waiting or in the Trash (under 1 GB). */
export const SHARED_STORE_MAX = 600;

export const SHARE_COPY = {
  limit: "We can't take any more today. Please try again tomorrow.",
  full: "There are a lot of photos waiting to be looked at. Please try again in a few days.",
  closed: "What you sent earlier can't be changed any more. Choose Send again to send the rest.",
} as const;

/** Counts one send, before any work is done on it. False when the day's limit is reached. */
export async function allowShare(
  kind: keyof typeof SHARE_LIMITS,
  request: Request,
  now = new Date(),
): Promise<boolean> {
  const end = nextChicagoDayStart(now).getTime();
  const bump = (who: string) => bumpWindowCounter(prisma, `share|${who}|${kind}`, end, now.getTime());
  if ((await bump(capSourceFromRequest(request))) > SHARE_LIMITS[kind].sender) return false;
  return (await bump("all")) <= SHARE_LIMITS[kind].site;
}

/**
 * Erases items in the Trash, files included. As with photos: the row goes first,
 * only if it is still in the Trash, and the daily sweep collects any file left behind.
 */
export async function purgeShared(
  where: { id?: string; deletedAt?: { lt: Date } },
): Promise<{ purged: number; failed: number }> {
  const items = await prisma.sharedItem.findMany({
    where: { AND: [where, { deletedAt: { not: null } }] },
    select: { id: true, photos: { select: { id: true, originalPath: true } } },
    take: 100,
  });
  let purged = 0;
  let failed = 0;
  for (const { id, photos } of items) {
    const { count } = await prisma.sharedItem.deleteMany({ where: { id, deletedAt: { not: null } } });
    if (count !== 1) continue; // put back meanwhile
    purged++;
    for (const photo of photos) {
      try {
        await deleteImageFiles(photo.id, photo.originalPath);
      } catch (err) {
        failed++;
        console.error("purge: shared photo cleanup failed", { id: photo.id }, errorSummary(err));
      }
    }
  }
  return { purged, failed };
}

/** For the daily cleanup: 30 days in the Trash, and empty items a day old. */
export async function purgeExpiredShared(now = new Date()) {
  await prisma.sharedItem.deleteMany({
    where: {
      approvedAt: null,
      memory: null,
      photos: { none: {} },
      createdAt: { lt: new Date(now.getTime() - 24 * HOUR_MS) },
    },
  });
  return purgeShared({ deletedAt: { lt: trashCutoff(now) } });
}
