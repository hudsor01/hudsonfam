"use server";

import prisma from "@/lib/prisma";
import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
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
  PHOTO_ID_LIST_MAX,
  photoIdListSchema,
  photoLayoutSchema,
  collectionInputSchema,
  collectionUpdateSchema,
} from "@/lib/schemas";
import { prismaErrorCode, isTransactionConflict } from "@/lib/prisma-errors";
import { NOT_DELETED } from "@/lib/soft-delete";
import { nextSortOrder, mergeOrder } from "@/lib/sort-order";
import { slugify, isReservedSlug, pickSlug } from "@/lib/slug";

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

// DATA-03: bounded retry for a slug lost to a concurrent create (P2002).
const SLUG_ATTEMPTS = 10;

// DATA-08: every caller is a server action, so updateTag expires the cached
// public photo readers with read-your-own-writes semantics.
async function revalidateSurfaces() {
  updateTag(PUBLIC_PHOTOS_TAG);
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

// D-06: a trashed photo is treated as missing by every action below.
function loadPhoto(id: string) {
  return prisma.photo.findUnique({
    where: { id },
    select: { uploadedById: true, deletedAt: true },
  });
}

type MemberPosition = { photoId: string; sortOrder: number };

// DATA-01 slot-preserving reorder: every member (trashed included) in its
// present order, merged with the supplied visible order, then only the rows
// whose position changes. Positions become 0..n-1, which also clears legacy
// ties. Returns null when a supplied id is no longer a member.
function reorderWrites(members: MemberPosition[], supplied: string[]): MemberPosition[] | null {
  const current = members.map((m) => m.photoId);
  const present = new Set(current);
  if (!supplied.every((id) => present.has(id))) return null;
  const merged = mergeOrder(current, supplied);
  const before = new Map(members.map((m) => [m.photoId, m.sortOrder]));
  return merged
    .map((photoId, sortOrder) => ({ photoId, sortOrder }))
    .filter(({ photoId, sortOrder }) => before.get(photoId) !== sortOrder);
}

// DATA-01/D-06: thrown inside the membership transaction when the guarded
// publish matches no live photo, so the whole transaction rolls back. Not
// exported: this is a "use server" module.
class PhotoUnavailableError extends Error {}

// DATA-01/D-06: the publish runs inside the membership transaction, guarded on
// deletedAt null, so a membership never exists without its publish and a
// trashed photo is never published. WR-02/D-01: a membership that ends in this
// action clears any album cover pointing at the photo in the same transaction.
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

  // D-06: a missing or trashed photo cannot be filed, for every role.
  const photo = await loadPhoto(photoId);
  if (!photo || photo.deletedAt !== null) return actionError("NOT_FOUND");
  // A member may only file photos they uploaded, so the exclusivity
  // deleteMany below never touches another user's photo memberships.
  if (target.kind === "album" && !isAdminish(actor) && !canEditPhoto(actor, photo)) {
    return actionError("PERMISSION_DENIED");
  }

  // FEAT-04: the featured surface collection cannot exceed FEATURED_MAX photos.
  // Reject before any row is created; duplicates remain blocked by the existing
  // @@unique([collectionId, photoId]) index (no new constraint needed). D-21:
  // only members that are not in the Trash count toward the cap.
  if (target.kind === "surface" && target.slug === FEATURED_SLUG) {
    const live = await prisma.collectionPhoto.count({
      where: { collectionId, photo: NOT_DELETED },
    });
    if (live >= FEATURED_MAX) return actionError("FEATURED_FULL");
  }

  try {
    await prisma.$transaction(async (tx) => {
      // DATA-01 / 50 WR-01: every Collection row this transaction writes, or
      // whose memberships it deletes, is locked up front in one statement,
      // sorted by id, before the Photo row. Remove and reorder lock their
      // Collection row first too, so no two of these actions can wait on each
      // other in opposite orders (deadlock). For an album target that is the
      // target plus every other album holding the photo as a member or cover.
      // Then max(sortOrder)+1 runs over ALL members (trashed included) so
      // neither a removal nor a later restore can produce a duplicate position.
      if (target.kind === "album") {
        await tx.$queryRaw`
          SELECT 1 FROM "Collection"
          WHERE "id" = ${collectionId}
             OR ("kind" = 'album' AND ("coverPhotoId" = ${photoId}
                 OR "id" IN (SELECT "collectionId" FROM "CollectionPhoto" WHERE "photoId" = ${photoId})))
          ORDER BY "id" FOR UPDATE`;
      } else {
        await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collectionId} FOR UPDATE`;
      }
      // D-06: publish first so the Photo row lock is taken early; a concurrent
      // Move to Trash either commits first (count 0, rollback) or waits.
      const published = await tx.photo.updateMany({
        where: { id: photoId, deletedAt: null },
        data: { published: true },
      });
      if (published.count !== 1) throw new PhotoUnavailableError();
      const { _max } = await tx.collectionPhoto.aggregate({
        where: { collectionId },
        _max: { sortOrder: true },
      });
      if (target.kind === "album") {
        // D-01: the photo leaves its other albums, so none may keep it as cover.
        await tx.collection.updateMany({
          where: { kind: "album", id: { not: collectionId }, coverPhotoId: photoId },
          data: { coverPhotoId: null },
        });
        // COLL-01 album exclusivity: a photo's "home" is at most ONE album-kind
        // collection. Atomically remove the photo from every OTHER album-kind
        // collection, then create the new membership. Surface memberships
        // (memorial/featured) are references, never touched by exclusivity.
        await tx.collectionPhoto.deleteMany({
          where: {
            photoId,
            collectionId: { not: collectionId },
            collection: { is: { kind: "album" } },
          },
        });
      }
      await tx.collectionPhoto.create({
        data: { collectionId, photoId, sortOrder: nextSortOrder(_max.sortOrder) },
      });
    });
  } catch (err) {
    if (err instanceof PhotoUnavailableError) return actionError("NOT_FOUND");
    // 50 WR-01: a deadlock or write conflict rolled back; nothing was written.
    if (isTransactionConflict(err)) return actionError("CONCURRENT_CHANGE");
    const code = prismaErrorCode(err);
    // P2002: already a member. P2003/P2025: the photo or collection vanished.
    if (code === "P2002") return actionError("INVALID_INPUT");
    if (code === "P2003" || code === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  await revalidateSurfaces();
  return actionOk();
}

// WR-02/D-01: removing the photo clears this album's cover when the cover is
// that photo, in the same transaction as the delete. 50 WR-01: the Collection
// row is locked first, the same protocol as add and reorder.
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
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collectionId} FOR UPDATE`;
      await tx.collectionPhoto.delete({
        where: { collectionId_photoId: { collectionId, photoId } },
      });
      await tx.collection.updateMany({
        where: { id: collectionId, coverPhotoId: photoId },
        data: { coverPhotoId: null },
      });
    });
  } catch (err) {
    if (isTransactionConflict(err)) return actionError("CONCURRENT_CHANGE");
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
  // 44 IN-06 / D-16: an oversized list gets honest copy, not "Refresh the page".
  // Runs after requireRole and before any DB read; the bound itself is unchanged.
  if (Array.isArray(photoIds) && photoIds.length > PHOTO_ID_LIST_MAX) {
    return actionError("TOO_MANY_TO_REORDER");
  }
  const cid = idSchema.safeParse(collectionId);
  const ids = photoIdListSchema.safeParse(photoIds);
  if (!cid.success || !ids.success) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);

  const collection = await loadCollection(collectionId);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  // Every supplied id must be distinct and a non-trashed member of THIS
  // collection (trashed members are hidden from the grid, so never supplied).
  const supplied = ids.data;
  if (new Set(supplied).size !== supplied.length) return actionError("INVALID_INPUT");
  const visible = await prisma.collectionPhoto.count({
    where: { collectionId, photoId: { in: supplied }, photo: NOT_DELETED },
  });
  if (visible !== supplied.length) return actionError("INVALID_INPUT");

  const members = await prisma.collectionPhoto.findMany({
    where: { collectionId },
    select: { photoId: true, sortOrder: true },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  if (!reorderWrites(members, supplied)) return actionError("INVALID_INPUT");

  let applied: boolean;
  try {
    applied = await prisma.$transaction(async (tx) => {
      // DATA-01: lock the Collection row, then recompute from the members as
      // they are under the lock, so a concurrent add or reorder cannot
      // interleave. Trashed members keep their slot (RESEARCH Pitfall 5).
      await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collectionId} FOR UPDATE`;
      const locked = await tx.collectionPhoto.findMany({
        where: { collectionId },
        select: { photoId: true, sortOrder: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      });
      const writes = reorderWrites(locked, supplied);
      if (!writes) return false;
      for (const { photoId, sortOrder } of writes) {
        await tx.collectionPhoto.update({
          where: { collectionId_photoId: { collectionId, photoId } },
          data: { sortOrder },
        });
      }
      return true;
    });
  } catch (err) {
    if (isTransactionConflict(err)) return actionError("CONCURRENT_CHANGE");
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  // A supplied member was removed between the checks and the lock.
  if (!applied) return actionError("NOT_FOUND");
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
  // Separate codes so the form shows the error under the field that caused it.
  if (title.length > TEXT_LIMITS.title) return actionError("FIELD_TOO_LONG");
  if ((description?.length ?? 0) > TEXT_LIMITS.description) {
    return actionError("DESCRIPTION_TOO_LONG");
  }
  // DATA-03: the slug is derived here, never supplied by the client. A surface
  // slug is a clear error; a collision silently becomes base-2, base-3, ...
  const base = slugify(title);
  if (isReservedSlug(base)) return actionError("SLUG_RESERVED");

  // Slugs this call lost to a concurrent create, kept across re-reads so a
  // stale read can never hand back the same candidate.
  const lost = new Set<string>();
  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    const existing = await prisma.collection.findMany({
      where: { slug: { startsWith: base } },
      select: { slug: true },
    });
    const taken = new Set([...existing.map((c) => c.slug), ...lost]);
    const slug = pickSlug(base, taken);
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
      await revalidateSurfaces();
      return actionOk();
    } catch (err) {
      if (prismaErrorCode(err) !== "P2002") throw err;
      // Lost a race for this slug: re-read and try the next free suffix.
      lost.add(slug);
    }
  }
  return actionError("SLUG_TAKEN");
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
  if ((title?.length ?? 0) > TEXT_LIMITS.title) return actionError("FIELD_TOO_LONG");
  if ((data.description?.trim().length ?? 0) > TEXT_LIMITS.description) {
    return actionError("DESCRIPTION_TOO_LONG");
  }

  const actor = actorFromSession(session);
  const collection = await loadCollection(id);
  if (!collection) return actionError("NOT_FOUND");
  if (!canMutateCollection(actor, collection)) return actionError("PERMISSION_DENIED");

  if (typeof data.coverPhotoId === "string") {
    // D-06: a trashed member is not a valid cover.
    const membership = await prisma.collectionPhoto.findUnique({
      where: {
        collectionId_photoId: { collectionId: id, photoId: data.coverPhotoId },
        photo: NOT_DELETED,
      },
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
