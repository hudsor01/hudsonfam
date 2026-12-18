"use server";

import { requireRole } from "@/lib/session";
import prisma from "@/lib/prisma";
import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { actionOk, actionError } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/schemas";
import { purgePhotos } from "@/lib/trash";

// DATA-06 / D-08, D-09: the Trash is owner-only. Every action runs the owner
// requireRole gate first (admins and members never reach the body), then parses
// its arguments with zod and returns a fixed ActionResult code.

function revalidateTrash(): void {
  revalidatePath("/dashboard/photos");
  revalidatePath("/dashboard/photos/trash");
}

/**
 * Bring a trashed photo back. Only `deletedAt`/`deletedById` change: its album
 * memberships (sortOrder, caption, layout) and cover pointers were never
 * touched by the soft delete, so it returns to the same albums and positions.
 * The guard on `deletedAt` makes a repeat restore (or a restore after a purge)
 * return NOT_FOUND.
 */
export async function restorePhoto(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");

  const { count } = await prisma.photo.updateMany({
    where: { id, deletedAt: { not: null } },
    data: { deletedAt: null, deletedById: null },
  });
  if (count === 0) return actionError("NOT_FOUND");

  updateTag(PUBLIC_PHOTOS_TAG); // DATA-08: restored photo is public again
  revalidateTrash();
  return actionOk();
}

/**
 * Permanently delete one trashed photo (DB row first, then R2). A photo that is
 * missing or not in the Trash is NOT_FOUND. An R2 cleanup failure is logged by
 * the helper; the row is already gone, so the result is still ok.
 */
export async function purgePhoto(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");

  const { purged, failed } = await purgePhotos({ ids: [id] });
  if (purged === 0 && failed === 0) return actionError("NOT_FOUND");

  updateTag(PUBLIC_PHOTOS_TAG); // DATA-08
  revalidateTrash();
  return actionOk();
}

/**
 * Empty the Trash, one batch per call. `remaining` > 0 tells the UI to ask the
 * owner to run it again (UI-SPEC partial copy).
 */
export async function emptyTrash(): Promise<ActionResult<{ purged: number; remaining: number }>> {
  await requireRole(["owner"]);

  const { purged, remaining } = await purgePhotos({});

  updateTag(PUBLIC_PHOTOS_TAG); // DATA-08
  revalidateTrash();
  return actionOk({ purged, remaining });
}
