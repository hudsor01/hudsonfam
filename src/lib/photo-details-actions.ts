"use server";

import { revalidatePath, updateTag } from "next/cache";
import { actionError, actionOk, type ActionErrorCode, type ActionResult } from "@/lib/action-result";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { photoDetailsSchema, type PhotoDetailsValues } from "@/lib/photo-details";
import { writeDetails } from "@/lib/photo-details-write";
import { actorFromSession, canWriteDetails } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import { isTransactionConflict } from "@/lib/prisma-errors";
import { idSchema } from "@/lib/schemas";
import { requireRole } from "@/lib/session";
import { NOT_DELETED } from "@/lib/soft-delete";

/**
 * The owner writes these for any photo, and they are public with it at once. The
 * person who sent a photo writes them until it is approved. Serializable, so a
 * rename in the tree at the same moment can't leave the old name behind, and
 * nothing can be added to a photo while the owner approves it.
 */
export async function savePhotoDetails(
  photoId: string,
  input: PhotoDetailsValues,
): Promise<ActionResult> {
  const actor = actorFromSession(await requireRole(["owner", "admin", "member"]));
  const id = idSchema.safeParse(photoId);
  const parsed = photoDetailsSchema.safeParse(input);
  if (!id.success || !parsed.success) return actionError("INVALID_INPUT");

  try {
    const refused = await prisma.$transaction(
      async (tx): Promise<ActionErrorCode | null> => {
        const photo = await tx.photo.findFirst({
          where: { id: photoId, ...NOT_DELETED },
          select: {
            id: true,
            published: true,
            uploadedById: true,
            people: { select: { personId: true, name: true } },
          },
        });
        if (!photo) return "NOT_FOUND";
        if (!canWriteDetails(actor, photo)) return "PERMISSION_DENIED";
        return (await writeDetails(tx, photo, parsed.data)) ? null : "NOT_FOUND";
      },
      { isolationLevel: "Serializable" },
    );
    if (refused) return actionError(refused);
  } catch (err) {
    if (isTransactionConflict(err)) return actionError("CONCURRENT_CHANGE");
    throw err;
  }

  updateTag(PUBLIC_PHOTOS_TAG);
  for (const path of ["/photos", "/richard-hudson-sr", "/family-tree"]) {
    revalidatePath(path);
  }
  revalidatePath("/dashboard", "layout");
  return actionOk();
}
