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
 * Albums and their titles are public at once, so members can't change them:
 * what a member sends waits for the owner (INVITE-01). Surface collections
 * (memorial, featured) are owner-only (D-06).
 */
export function canMutateCollection(actor: Actor, collection: { kind: string }): boolean {
  return collection.kind === "surface" ? actor.role === "owner" : isAdminish(actor);
}

/** Only the owner puts a photo on the site. Everyone else's waits for the owner. */
export const canPublish = (actor: Actor): boolean => actor.role === "owner";

/** Caption, date, place and people: the sender's to write until the owner has approved the photo. */
export function canWriteDetails(
  actor: Actor,
  photo: { uploadedById: string; published: boolean },
): boolean {
  return actor.role === "owner" || (photo.uploadedById === actor.id && !photo.published);
}

/** Photo deletion stays owner/admin only. */
export function canDeletePhoto(actor: Actor): boolean {
  return isAdminish(actor);
}
