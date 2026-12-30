"use server";

import { revalidatePath, updateTag } from "next/cache";
import { actionError, actionOk, type ActionErrorCode, type ActionResult } from "@/lib/action-result";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { writeDetails } from "@/lib/photo-details-write";
import prisma from "@/lib/prisma";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { idSchema } from "@/lib/schemas";
import { requireRole } from "@/lib/session";
import {
  approvedPhotosSchema,
  reviewSchema,
  shownSchema,
  type ApprovedPhoto,
  type ReviewValues,
} from "@/lib/shared-item";
import { purgeShared } from "@/lib/shared-items";
import { WAITING_PHOTO } from "@/lib/soft-delete";
import { nextSortOrder } from "@/lib/sort-order";
import type { Prisma } from "../../generated/prisma/client";

// What the owner does with things sent in from /share. Owner only, every one.

class PersonGoneError extends Error {}

function refresh() {
  updateTag(PUBLIC_PHOTOS_TAG);
  for (const path of ["/", "/photos", "/richard-hudson-sr", "/family-tree"]) revalidatePath(path);
  revalidatePath("/dashboard", "layout");
}

/** Where approved photos go: null = the Photos page, otherwise the collection and its next free place. */
async function openTarget(
  tx: Prisma.TransactionClient,
  goesTo: string,
): Promise<{ id: string; next: number } | null | "gone"> {
  if (goesTo === "photos") return null;
  const collection = await tx.collection.findFirst({
    where: goesTo === "memorial" ? { slug: "memorial" } : { id: goesTo, kind: "album" },
    select: { id: true },
  });
  if (!collection) return "gone";
  await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collection.id} FOR UPDATE`;
  const { _max } = await tx.collectionPhoto.aggregate({
    where: { collectionId: collection.id },
    _max: { sortOrder: true },
  });
  return { id: collection.id, next: nextSortOrder(_max.sortOrder) };
}

/**
 * Puts photos from signed-in relatives on the site, all or none. Each comes with
 * the details the owner was looking at, and those are what is published: the
 * sender can still be writing.
 */
export async function approvePhotos(photos: ApprovedPhoto[], goesTo: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  const parsed = approvedPhotosSchema.safeParse(photos);
  if (!parsed.success || !idSchema.safeParse(goesTo).success) return actionError("INVALID_INPUT");

  try {
    const refused = await prisma.$transaction(
      async (tx): Promise<ActionErrorCode | null> => {
        const rows = await tx.photo.findMany({
          where: { id: { in: parsed.data.map((p) => p.id) }, ...WAITING_PHOTO },
          select: { id: true, people: { select: { personId: true, name: true } } },
        });
        const waiting = new Map(rows.map((row) => [row.id, row]));
        if (waiting.size !== parsed.data.length) return "CONCURRENT_CHANGE";
        const target = await openTarget(tx, goesTo);
        if (target === "gone") return "NOT_FOUND";

        for (const [i, { id, details }] of parsed.data.entries()) {
          // Thrown, so the photos before this one are not published either.
          if (!(await writeDetails(tx, waiting.get(id)!, details))) throw new PersonGoneError();
          await tx.photo.update({
            where: { id },
            data: {
              published: true,
              ...(target && { collections: { create: { collectionId: target.id, sortOrder: target.next + i } } }),
            },
          });
        }
        return null;
      },
      { isolationLevel: "Serializable", timeout: 15_000 },
    );
    if (refused) return actionError(refused);
  } catch (err) {
    if (err instanceof PersonGoneError) return actionError("NOT_FOUND");
    if (isTransactionConflict(err)) return actionError("CONCURRENT_CHANGE");
    throw err;
  }
  refresh();
  return actionOk();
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

        const target = kept.length > 0 ? await openTarget(tx, goesTo) : null;
        if (target === "gone") return "NOT_FOUND";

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
