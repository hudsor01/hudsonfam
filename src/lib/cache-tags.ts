// DATA-08: one coarse tag for every cached public photo reader in
// photo-queries.ts. Server actions invalidate it with updateTag; route
// handlers (upload, cron purge) with revalidateTag(tag, { expire: 0 }).
// Plain constant (no directive, no server-only) so any module can import it.
export const PUBLIC_PHOTOS_TAG = "public-photos";

/** The public family tree; the owner's editor invalidates it on every save. */
export const FAMILY_TREE_TAG = "family-tree";
