"use server";

import { revalidatePath, updateTag } from "next/cache";
import { actionError, actionOk, type ActionErrorCode, type ActionResult } from "@/lib/action-result";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import prisma from "@/lib/prisma";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { idSchema } from "@/lib/schemas";
import { requireRole } from "@/lib/session";
import { reviewSchema, shownSchema, type ReviewValues } from "@/lib/shared-item";
import { purgeShared } from "@/lib/shared-items";
import { nextSortOrder } from "@/lib/sort-order";

// What the owner does with things sent in from /share. Owner only, every one.

function refresh() {
  updateTag(PUBLIC_PHOTOS_TAG);
  for (const path of ["/", "/photos", "/richard-hudson-sr", "/family-tree"]) revalidatePath(path);
  revalidatePath("/dashboard", "layout");
}

/**
 * Approves a waiting item, or saves changes to a memory already on the site.
 * Its photos become the site's photos, and a memory is shown with its sender's name.
 * `shown` is the photos the owner was looking at: the sender can still add to an
 * item for a while, and nothing goes on the site unseen.
 */
export async function approveShared(id: string, input: ReviewValues, shown: string[]): Promise<ActionResult> {
  const session = await requireRole(["owner"]);
  const parsed = reviewSchema.safeParse(input);
  const seen = shownSchema.safeParse(shown);
  if (!idSchema.safeParse(id).success || !parsed.success || !seen.success) return actionError("INVALID_INPUT");
  const { name, memory, caption, date, place, people, goesTo, leftOut } = parsed.data;

  try {
    const refused = await prisma.$transaction(
      async (tx): Promise<ActionErrorCode | null> => {
        // A photo may still be arriving for it.
        await tx.$queryRaw`SELECT 1 FROM "SharedItem" WHERE "id" = ${id} FOR UPDATE`;
        const item = await tx.sharedItem.findFirst({
          where: { id, deletedAt: null },
          select: { approvedAt: true, photos: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
        });
        if (!item) return "NOT_FOUND";
        if (!item.photos.every((p) => seen.data.includes(p.id))) return "CONCURRENT_CHANGE";
        const kept = item.photos.filter((p) => !leftOut.includes(p.id));
        if (!memory && kept.length === 0) return "INVALID_INPUT";

        const ids = people.flatMap((p) => p.personId ?? []);
        const inTree = await tx.familyPerson.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
        const names = new Map(inTree.map((p) => [p.id, p.name]));
        if (kept.length > 0 && !ids.every((personId) => names.has(personId))) return "NOT_FOUND";

        let target: { id: string; next: number } | null = null;
        if (kept.length > 0 && goesTo !== "photos") {
          const collection = await tx.collection.findFirst({
            where: goesTo === "memorial" ? { slug: "memorial" } : { id: goesTo, kind: "album" },
            select: { id: true },
          });
          if (!collection) return "NOT_FOUND";
          await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collection.id} FOR UPDATE`;
          const { _max } = await tx.collectionPhoto.aggregate({
            where: { collectionId: collection.id },
            _max: { sortOrder: true },
          });
          target = { id: collection.id, next: nextSortOrder(_max.sortOrder) };
        }

        const now = new Date();
        for (const photo of item.photos) {
          const at = kept.indexOf(photo);
          const { id: photoId, originalPath, thumbnailPath, width, height, takenAt } = photo;
          await tx.photo.create({
            data: {
              id: photoId,
              originalPath,
              thumbnailPath,
              width,
              height,
              takenAt,
              uploadedById: session.user.id,
              sharedBy: name,
              ...(at < 0
                ? { published: false, deletedAt: now, deletedById: session.user.id }
                : {
                    published: true,
                    storyCaption: caption || null,
                    storyDate: date || null,
                    storyPlace: place || null,
                    people: {
                      create: people.map((p, position) => ({
                        personId: p.personId,
                        name: p.personId ? names.get(p.personId)! : p.name,
                        position,
                      })),
                    },
                    ...(target && {
                      collections: { create: { collectionId: target.id, sortOrder: target.next + at } },
                    }),
                  }),
            },
          });
        }

        if (!memory) {
          await tx.sharedItem.delete({ where: { id } });
          return null;
        }
        await tx.sharedPhoto.deleteMany({ where: { itemId: id } });
        await tx.sharedItem.update({
          where: { id },
          data: {
            name,
            memory,
            date: date || null,
            place: place || null,
            who: null,
            about: goesTo === "memorial" ? "memorial" : "family",
            approvedAt: item.approvedAt ?? now,
          },
        });
        return null;
      },
      { isolationLevel: "Serializable", timeout: 15_000 },
    );
    if (refused) return actionError(refused);
  } catch (err) {
    if (isTransactionConflict(err)) return actionError("CONCURRENT_CHANGE");
    throw err;
  }
  refresh();
  return actionOk();
}

/** Declines a waiting item or takes a memory down. Either way it goes to the Trash for 30 days. */
export async function removeShared(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  return change(id, { deletedAt: null }, { deletedAt: new Date(), approvedAt: null });
}

/** Out of the Trash and back to waiting, so nothing returns to the site unseen. */
export async function restoreShared(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  return change(id, { deletedAt: { not: null } }, { deletedAt: null });
}

async function change(
  id: string,
  where: { deletedAt: null | { not: null } },
  data: { deletedAt: Date | null; approvedAt?: null },
): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");
  const { count } = await prisma.sharedItem.updateMany({ where: { id, ...where }, data });
  if (count === 0) return actionError("NOT_FOUND");
  refresh();
  return actionOk();
}

export async function eraseShared(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");
  const { purged } = await purgeShared({ id });
  if (purged === 0) return actionError("NOT_FOUND");
  refresh();
  return actionOk();
}
