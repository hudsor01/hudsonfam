"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/session";
import { FEATURED_SLUG, FEATURED_MAX } from "@/lib/featured";
import {
  actorFromSession,
  isAdminish,
  canMutateCollection,
  canEditPhoto,
} from "@/lib/permissions";
import { actionOk, actionError } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";
import {
  TEXT_LIMITS,
  idSchema,
  photoIdListSchema,
  photoLayoutSchema,
  publishedFlagSchema,
  collectionInputSchema,
  collectionUpdateSchema,
} from "@/lib/schemas";
import { prismaErrorCode } from "@/lib/prisma-errors";

// Phase 41: every action below re-checks authorization server-side.
// - Surface collections (memorial, featured) are owner-only (D-06).
// - Members mutate only albums they created and photos they uploaded (D-07).
// - Admins and the owner mutate any album and photo outside surfaces (D-09).
// Expected failures, including bad input and stale ids, are RETURNED as
// ActionResult codes (D-19, AUTHZ-07) because Next.js redacts thrown
// server-action messages in production. requireRole always runs first, then zod
// parses the arguments. Unexpected failures (unmapped Prisma errors, requireRole
// redirects) are left to throw.

const EDIT_ROLES = ["owner", "admin", "member"];

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function revalidateSurfaces() {
  revalidatePath("/photos");
  revalidatePath("/richard-hudson-sr");
  revalidatePath("/");
  revalidatePath("/dashboard/photos");
}

function loadCollection(id: string) {
  return prisma.collection.findUnique({
    where: { id },
    select: { kind: true, slug: true, createdById: true },
  });
}

function loadPhotoOwner(id: string) {
  return prisma.photo.findUnique({
    where: { id },
    select: { uploadedById: true },
  });
}

export async function addPhotoToCollection(
  collectionId: string,
  photoId: string
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const cid = idSchema.safeParse(collectionId);
  const pid = idSchema.safeParse(photoId);
  if (!cid.success || !pid.success) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);

  const target = await loadCollection(collectionId);
  if (!target) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, target)) return actionError("PERMISSION_DENIED");

  if (target.kind === "album" && !isAdminish(actor)) {
    // A member may only file photos they uploaded, so the exclusivity
    // deleteMany below never touches another user's photo memberships.
    const photo = await loadPhotoOwner(photoId);
    if (!photo) return actionError("NOT_FOUND");
    if (!canEditPhoto(actor, photo)) return actionError("PERMISSION_DENIED");
  }

  const sortOrder = await prisma.collectionPhoto.count({ where: { collectionId } });

  // FEAT-04: the featured surface collection cannot exceed FEATURED_MAX photos.
  // Reject before any row is created; duplicates remain blocked by the existing
  // @@unique([collectionId, photoId]) index (no new constraint needed).
  if (target.kind === "surface" && target.slug === FEATURED_SLUG && sortOrder >= FEATURED_MAX) {
    return actionError("FEATURED_FULL");
  }

  try {
    if (target.kind === "album") {
      // COLL-01 album exclusivity: a photo's "home" is at most ONE album-kind
      // collection. Atomically remove the photo from every OTHER album-kind
      // collection, then create the new membership. Surface memberships
      // (memorial/featured) are references, never touched by exclusivity.
      await prisma.$transaction(async (tx) => {
        await tx.collectionPhoto.deleteMany({
          where: {
            photoId,
            collectionId: { not: collectionId },
            collection: { is: { kind: "album" } },
          },
        });
        await tx.collectionPhoto.create({ data: { collectionId, photoId, sortOrder } });
      });
    } else {
      // Surface target (memorial/featured): add as a reference only — no removal.
      await prisma.collectionPhoto.create({ data: { collectionId, photoId, sortOrder } });
    }

    await prisma.photo.update({ where: { id: photoId }, data: { published: true } });
  } catch (err) {
    const code = prismaErrorCode(err);
    // P2002: already a member. P2003/P2025: the photo or collection vanished.
    if (code === "P2002") return actionError("INVALID_INPUT");
    if (code === "P2003" || code === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function removePhotoFromCollection(
  collectionId: string,
  photoId: string
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const cid = idSchema.safeParse(collectionId);
  const pid = idSchema.safeParse(photoId);
  if (!cid.success || !pid.success) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);

  const collection = await loadCollection(collectionId);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  try {
    await prisma.collectionPhoto.delete({
      where: { collectionId_photoId: { collectionId, photoId } },
    });
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function reorderCollectionPhoto(
  collectionId: string,
  photoIds: string[]
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const cid = idSchema.safeParse(collectionId);
  const ids = photoIdListSchema.safeParse(photoIds);
  if (!cid.success || !ids.success) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);

  const collection = await loadCollection(collectionId);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  // Every supplied id must already be a member of THIS collection.
  const members = await prisma.collectionPhoto.count({
    where: { collectionId, photoId: { in: ids.data } },
  });
  if (members !== new Set(ids.data).size) return actionError("INVALID_INPUT");

  try {
    await prisma.$transaction(
      ids.data.map((photoId, sortOrder) =>
        prisma.collectionPhoto.update({
          where: { collectionId_photoId: { collectionId, photoId } },
          data: { sortOrder },
        })
      )
    );
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function setPhotoLayout(
  collectionId: string,
  photoId: string,
  layout: string
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const cid = idSchema.safeParse(collectionId);
  const pid = idSchema.safeParse(photoId);
  const lay = photoLayoutSchema.safeParse(layout);
  if (!cid.success || !pid.success || !lay.success) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);

  const collection = await loadCollection(collectionId);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  try {
    await prisma.collectionPhoto.update({
      where: { collectionId_photoId: { collectionId, photoId } },
      data: { layout: lay.data },
    });
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function setPhotoPublished(
  photoId: string,
  published: boolean
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const pid = idSchema.safeParse(photoId);
  const flag = publishedFlagSchema.safeParse(published);
  if (!pid.success || !flag.success) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);

  if (!isAdminish(actor)) {
    // Pitfall 10: a member may unpublish their own photo even when the owner
    // has placed it on a surface (memorial/featured). Allowed by D-07 — the
    // photo is theirs; the surface simply stops showing it.
    const photo = await loadPhotoOwner(photoId);
    if (!photo) return actionError("NOT_FOUND");
    if (!canEditPhoto(actor, photo)) return actionError("PERMISSION_DENIED");
  }

  try {
    await prisma.photo.update({ where: { id: photoId }, data: { published: flag.data } });
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function createCollection(input: {
  title: string;
  description?: string;
}): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const parsed = collectionInputSchema.safeParse(input);
  if (!parsed.success) return actionError("INVALID_INPUT");

  const title = parsed.data.title.trim();
  if (!title) return actionError("TITLE_REQUIRED");
  const description = parsed.data.description?.trim();
  if (title.length > TEXT_LIMITS.title || (description?.length ?? 0) > TEXT_LIMITS.description) {
    return actionError("FIELD_TOO_LONG");
  }
  const slug = slugify(title);
  if (!slug) return actionError("TITLE_REQUIRED");

  try {
    await prisma.collection.create({
      data: {
        title,
        slug,
        description: description || null,
        kind: "album",
        createdById: session.user.id,
      },
    });
  } catch (err) {
    if (prismaErrorCode(err) === "P2002") return actionError("SLUG_TAKEN");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function updateCollection(
  id: string,
  input: { title?: string; description?: string; coverPhotoId?: string | null }
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const cid = idSchema.safeParse(id);
  const parsed = collectionUpdateSchema.safeParse(input);
  if (!cid.success || !parsed.success) return actionError("INVALID_INPUT");
  const data = parsed.data;

  // A supplied title must survive trimming, matching createCollection.
  const title = data.title?.trim();
  if (data.title !== undefined && !title) return actionError("TITLE_REQUIRED");
  if (
    (title?.length ?? 0) > TEXT_LIMITS.title ||
    (data.description?.trim().length ?? 0) > TEXT_LIMITS.description
  ) {
    return actionError("FIELD_TOO_LONG");
  }

  const actor = actorFromSession(session);
  const collection = await loadCollection(id);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  if (typeof data.coverPhotoId === "string") {
    const membership = await prisma.collectionPhoto.findUnique({
      where: { collectionId_photoId: { collectionId: id, photoId: data.coverPhotoId } },
    });
    if (!membership) return actionError("COVER_NOT_IN_COLLECTION");
  }

  try {
    await prisma.collection.update({
      where: { id },
      data: {
        ...(title ? { title } : {}),
        ...(data.description !== undefined
          ? { description: data.description?.trim() || null }
          : {}),
        ...(data.coverPhotoId !== undefined ? { coverPhotoId: data.coverPhotoId } : {}),
      },
    });
  } catch (err) {
    const code = prismaErrorCode(err);
    // After the Phase 43 FK, a cover photo deleted between the membership check and this write raises P2003.
    if (code === "P2003") return actionError("COVER_NOT_IN_COLLECTION");
    if (code === "P2025") return actionError("NOT_FOUND");
    // Defensive: updateCollection never writes slug today.
    if (code === "P2002") return actionError("SLUG_TAKEN");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");
  const c = await prisma.collection.findUnique({ where: { id } });
  if (!c) return actionError("NOT_FOUND");
  // Reserved surface collections (memorial, featured) cannot be deleted.
  if (c.kind === "surface") return actionError("INVALID_INPUT");
  try {
    await prisma.collection.delete({ where: { id } }); // CollectionPhoto rows cascade
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}
