// DATA-06 / D-06: deleting a photo is a soft delete. It sets `deletedAt` (and
// `deletedById`) and hides the photo everywhere; the row, its album memberships
// and its R2 objects stay until the Trash purge (D-07: 30-day window).
//
// The filters are applied explicitly on every read path. There is deliberately
// no Prisma client extension: nested relation filters (`include`, `some`,
// `_count`) bypass query extensions, so an extension would give a false sense
// of coverage. Client-safe plain constants with no Prisma import, so server
// queries, actions, pages and client components can all share them.

/** Rows that are not in the Trash. */
export const NOT_DELETED = { deletedAt: null } as const;

/** Photos visible to the public: published and not in the Trash. */
export const PUBLIC_PHOTO = { published: true, deletedAt: null } as const;

/** Sent by someone other than the owner, and not approved yet: only the two of them can see it. */
export const WAITING_PHOTO = { published: false, deletedAt: null } as const;

/** Rows that are in the Trash. */
export const TRASHED = { deletedAt: { not: null } } as const;

/** How long a trashed photo can be restored before it is purged (D-07). */
export const TRASH_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = TRASH_RETENTION_DAYS * DAY_MS;

/** Photos deleted at or before this instant are past the recovery window. */
export function trashCutoff(now: Date): Date {
  return new Date(now.getTime() - RETENTION_MS);
}

/** Whole days left before a trashed photo is purged; never negative. */
export function daysLeft(deletedAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((deletedAt.getTime() + RETENTION_MS - now.getTime()) / DAY_MS));
}
