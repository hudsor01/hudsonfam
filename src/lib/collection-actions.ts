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

// Phase 41: every action below re-checks authorization server-side.
// - Surface collections (memorial, featured) are owner-only (D-06).
// - Members mutate only albums they created and photos they uploaded (D-07).
// - Admins and the owner mutate any album and photo outside surfaces (D-09).
// Expected failures are RETURNED as ActionResult codes (D-19) because Next.js
// redacts thrown server-action messages in production. Unexpected failures
// (Prisma errors, requireRole redirects) are left to throw.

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
  await revalidateSurfaces();
  return actionOk();
}

export async function removePhotoFromCollection(
  collectionId: string,
  photoId: string
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const actor = actorFromSession(session);

  const collection = await loadCollection(collectionId);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  await prisma.collectionPhoto.delete({
    where: { collectionId_photoId: { collectionId, photoId } },
  });
  await revalidateSurfaces();
  return actionOk();
}

export async function reorderCollectionPhoto(
  collectionId: string,
  photoIds: string[]
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const actor = actorFromSession(session);

  const collection = await loadCollection(collectionId);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  // Every supplied id must already be a member of THIS collection.
  const members = await prisma.collectionPhoto.count({
    where: { collectionId, photoId: { in: photoIds } },
  });
  if (members !== new Set(photoIds).size) return actionError("INVALID_INPUT");

  await prisma.$transaction(
    photoIds.map((photoId, sortOrder) =>
      prisma.collectionPhoto.update({
        where: { collectionId_photoId: { collectionId, photoId } },
        data: { sortOrder },
      })
    )
  );
  await revalidateSurfaces();
  return actionOk();
}

const LAYOUTS = ["auto", "wide", "tall", "feature"];
export async function setPhotoLayout(
  collectionId: string,
  photoId: string,
  layout: string
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  if (!LAYOUTS.includes(layout)) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);

  const collection = await loadCollection(collectionId);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  await prisma.collectionPhoto.update({
    where: { collectionId_photoId: { collectionId, photoId } },
    data: { layout },
  });
  await revalidateSurfaces();
  return actionOk();
}

export async function setPhotoPublished(
  photoId: string,
  published: boolean
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const actor = actorFromSession(session);

  if (!isAdminish(actor)) {
    // Pitfall 10: a member may unpublish their own photo even when the owner
    // has placed it on a surface (memorial/featured). Allowed by D-07 — the
    // photo is theirs; the surface simply stops showing it.
    const photo = await loadPhotoOwner(photoId);
    if (!photo) return actionError("NOT_FOUND");
    if (!canEditPhoto(actor, photo)) return actionError("PERMISSION_DENIED");
  }

  await prisma.photo.update({ where: { id: photoId }, data: { published } });
  await revalidateSurfaces();
  return actionOk();
}

export async function createCollection(input: {
  title: string;
  description?: string;
}): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const title = input.title.trim();
  if (!title) return actionError("TITLE_REQUIRED");
  await prisma.collection.create({
    data: {
      title,
      slug: slugify(title),
      description: input.description?.trim() || null,
      kind: "album",
      createdById: session.user.id,
    },
  });
  await revalidateSurfaces();
  return actionOk();
}

function isForeignKeyViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2003";
}

export async function updateCollection(
  id: string,
  input: { title?: string; description?: string; coverPhotoId?: string | null }
): Promise<ActionResult> {
  const session = await requireRole(EDIT_ROLES);
  const actor = actorFromSession(session);

  const collection = await loadCollection(id);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  // A supplied title must survive trimming, matching createCollection.
  const title = input.title?.trim();
  if (input.title !== undefined && !title) return actionError("TITLE_REQUIRED");

  if (typeof input.coverPhotoId === "string") {
    const membership = await prisma.collectionPhoto.findUnique({
      where: { collectionId_photoId: { collectionId: id, photoId: input.coverPhotoId } },
    });
    if (!membership) return actionError("COVER_NOT_IN_COLLECTION");
  }

  try {
    await prisma.collection.update({
      where: { id },
      data: {
        ...(title ? { title } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim() || null }
          : {}),
        ...(input.coverPhotoId !== undefined ? { coverPhotoId: input.coverPhotoId } : {}),
      },
    });
  } catch (err) {
    // After the Phase 43 FK, a cover photo deleted between the membership check and this write raises P2003.
    if (isForeignKeyViolation(err)) return actionError("COVER_NOT_IN_COLLECTION");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  await requireRole(["owner"]);
  const c = await prisma.collection.findUnique({ where: { id } });
  if (!c) return actionError("NOT_FOUND");
  // Reserved surface collections (memorial, featured) cannot be deleted.
  if (c.kind === "surface") return actionError("INVALID_INPUT");
  await prisma.collection.delete({ where: { id } }); // CollectionPhoto rows cascade
  await revalidateSurfaces();
  return actionOk();
}
