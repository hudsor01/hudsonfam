"use server";

import prisma from "@/lib/prisma";
import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { requireRole } from "@/lib/session";
import { actorFromSession, isAdminish, canEditPhoto } from "@/lib/permissions";
import { actionOk, actionError } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";
import { altTextReviewSchema, idSchema } from "@/lib/schemas";
import { NOT_DELETED } from "@/lib/soft-delete";
import { altFilterWhere } from "@/lib/alt-text-state";

// QUAL-09 (D-04..D-07, D-09, D-17): the dashboard's alt-text review actions.
// Whoever can edit a photo can review it: the uploader, admins and the owner
// (D-07). requireRole always runs first, then zod parses the arguments, and
// expected failures are RETURNED as ActionResult codes. Reviewing writes the
// public alt text and caption, so it expires the public photo cache. Retry and
// queue-missing change only dashboard state and never touch public fields.
// Input is never logged.

const EDIT_ROLES = ["owner", "admin", "member"];

type Session = Awaited<ReturnType<typeof requireRole>>;

// D-06: a trashed photo is treated as missing.
function loadPhoto(id: string) {
  return prisma.photo.findUnique({
    where: { id },
    select: { uploadedById: true, deletedAt: true },
  });
}

// Returns an error result when the actor may not edit the photo, else null.
// Admins and the owner skip the lookup; the guarded write still returns
// NOT_FOUND for a trashed or missing photo.
async function authorizePhotoEdit(session: Session, photoId: string): Promise<ActionResult | null> {
  const actor = actorFromSession(session);
  if (isAdminish(actor)) return null;
  const photo = await loadPhoto(photoId);
  if (!photo || photo.deletedAt !== null) return actionError("NOT_FOUND");
  if (!canEditPhoto(actor, photo)) return actionError("PERMISSION_DENIED");
  return null;
}

// The review changes public alt text and caption: expire the cached public
// photo readers (read-your-own-writes) and the pages that render them.
function revalidateReviewed() {
  updateTag(PUBLIC_PHOTOS_TAG);
  revalidatePath("/photos");
  revalidatePath("/richard-hudson-sr");
  revalidatePath("/");
  revalidatePath("/dashboard/photos");
}

export async function reviewAltText(input: {
  photoId: string;
  altText: string;
  caption: string;
}): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const parsed = altTextReviewSchema.safeParse(input);
  if (!parsed.success) return actionError("INVALID_INPUT");
  const { photoId, altText, caption } = parsed.data;

  const denied = await authorizePhotoEdit(session, photoId);
  if (denied) return denied;

  const { count } = await prisma.photo.updateMany({
    where: { id: photoId, ...NOT_DELETED },
    data: {
      altText,
      caption,
      captionSuggestion: null,
      altReviewedAt: new Date(),
      altRequestedAt: null,
    },
  });
  if (count === 0) return actionError("NOT_FOUND");

  revalidateReviewed();
  return actionOk();
}

export async function retryAltText(photoId: string): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const pid = idSchema.safeParse(photoId);
  if (!pid.success) return actionError("INVALID_INPUT");

  const denied = await authorizePhotoEdit(session, photoId);
  if (denied) return denied;

  // D-05/D-06: altText stays as it is, so the current suggestion remains
  // public until the worker replaces it. D-17 (IN-B02): a reviewed photo is
  // never re-queued, because clearing altReviewedAt would let the worker
  // replace the reviewer's public alt text. Reviewed text is corrected with
  // reviewAltText instead.
  const { count } = await prisma.photo.updateMany({
    where: { id: photoId, ...NOT_DELETED, altReviewedAt: null },
    data: { altRequestedAt: new Date() },
  });
  if (count === 0) {
    const photo = await prisma.photo.findUnique({
      where: { id: photoId },
      select: { deletedAt: true, altReviewedAt: true },
    });
    const reviewed = photo !== null && photo.deletedAt === null && photo.altReviewedAt !== null;
    return actionError(reviewed ? "INVALID_INPUT" : "NOT_FOUND");
  }

  revalidatePath("/dashboard/photos");
  return actionOk();
}

export async function queueMissingAltText(): Promise<ActionResult<{ queued: number }>> {
  const session = await requireRole(EDIT_ROLES);
  if (!isAdminish(actorFromSession(session))) return actionError("PERMISSION_DENIED");

  const { count } = await prisma.photo.updateMany({
    where: { ...NOT_DELETED, ...altFilterWhere("missing") },
    data: { altRequestedAt: new Date() },
  });

  revalidatePath("/dashboard/photos");
  return actionOk({ queued: count });
}
