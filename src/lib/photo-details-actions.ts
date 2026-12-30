"use server";

import { revalidatePath, updateTag } from "next/cache";
import { actionError, actionOk, type ActionResult } from "@/lib/action-result";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { photoDetailsSchema, type PhotoDetailsValues } from "@/lib/photo-details";
import prisma from "@/lib/prisma";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { idSchema } from "@/lib/schemas";
import { requireRole } from "@/lib/session";
import { NOT_DELETED } from "@/lib/soft-delete";

/**
 * Everything saved here is public, so only the owner can. People in the family
 * tree get their name from the tree, not from the form. Serializable, so a
 * rename in the tree at the same moment can't leave the old name behind.
 */
export async function savePhotoDetails(
  photoId: string,
  input: PhotoDetailsValues,
): Promise<ActionResult> {
  await requireRole(["owner"]);
  const id = idSchema.safeParse(photoId);
  const parsed = photoDetailsSchema.safeParse(input);
  if (!id.success || !parsed.success) return actionError("INVALID_INPUT");
  const { caption, date, place, people } = parsed.data;

  try {
    const saved = await prisma.$transaction(
      async (tx) => {
        const photo = await tx.photo.findFirst({
          where: { id: photoId, ...NOT_DELETED },
          select: { people: { select: { personId: true, name: true } } },
        });
        if (!photo) return false;

        const ids = people.flatMap((p) => p.personId ?? []);
        const inTree = await tx.familyPerson.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        });
        // Someone deleted from the tree since keeps the name the photo already has.
        const names = new Map([
          ...photo.people.map((p) => [p.personId, p.name] as const),
          ...inTree.map((p) => [p.id, p.name] as const),
        ]);
        if (!ids.every((personId) => names.has(personId))) return false;

        await tx.photo.update({
          where: { id: photoId },
          data: { storyCaption: caption || null, storyDate: date || null, storyPlace: place || null },
        });
        await tx.photoPerson.deleteMany({ where: { photoId } });
        await tx.photoPerson.createMany({
          data: people.map(({ personId, name }, position) => ({
            photoId,
            personId,
            name: personId ? names.get(personId)! : name,
            position,
          })),
        });
        return true;
      },
      { isolationLevel: "Serializable" },
    );
    if (!saved) return actionError("NOT_FOUND");
  } catch (err) {
    if (isTransactionConflict(err)) return actionError("CONCURRENT_CHANGE");
    throw err;
  }

  updateTag(PUBLIC_PHOTOS_TAG);
  for (const path of ["/photos", "/richard-hudson-sr", "/family-tree", "/dashboard/photos"]) {
    revalidatePath(path);
  }
  return actionOk();
}
