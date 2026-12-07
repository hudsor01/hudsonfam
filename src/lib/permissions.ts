// Phase 41 (D-06..D-09): pure, client-safe permission predicates.
// No imports, no prisma, no directives — shared by server actions, the upload
// route, and client components (to hide controls; the server always re-checks).
// Copy strings live in src/lib/action-result.ts, not here.

export type Role = "owner" | "admin" | "member";

export type Actor = { id: string; role: Role };

/** Normalize a raw role value; anything unknown or missing is a member (same as requireRole). */
export function toRole(raw: unknown): Role {
  return raw === "owner" || raw === "admin" ? raw : "member";
}

export function actorFromSession(session: { user: { id: string } }): Actor {
  const role = (session.user as { role?: string | null }).role;
  return { id: session.user.id, role: toRole(role) };
}

export function isAdminish(actor: Actor): boolean {
  return actor.role === "owner" || actor.role === "admin";
}

/**
 * Surface collections (memorial, featured) are owner-only (D-06).
 * Admins and the owner can mutate any album (D-09).
 * Members can mutate only albums they created (D-07); a null createdById is
 * treated as owner-created (D-08), so members are denied.
 */
export function canMutateCollection(
  actor: Actor,
  collection: { kind: string; createdById: string | null }
): boolean {
  if (collection.kind === "surface") return actor.role === "owner";
  if (isAdminish(actor)) return true;
  return collection.createdById !== null && collection.createdById === actor.id;
}

/** Admins and the owner can edit any photo; members only photos they uploaded (D-07, D-09). */
export function canEditPhoto(actor: Actor, photo: { uploadedById: string }): boolean {
  return isAdminish(actor) || photo.uploadedById === actor.id;
}

export function canAddPhotoToCollection(
  actor: Actor,
  collection: { kind: string; createdById: string | null },
  photo: { uploadedById: string }
): boolean {
  return canMutateCollection(actor, collection) && canEditPhoto(actor, photo);
}

/** Photo deletion stays owner/admin only. */
export function canDeletePhoto(actor: Actor): boolean {
  return isAdminish(actor);
}
