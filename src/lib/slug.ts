// DATA-03: album slug rules. Pure (no directive, no server-only) so the server
// action and the unit tests share one implementation. The slug is derived on
// the server from the zod-validated title; the client never supplies one.

import { FEATURED_SLUG } from "@/lib/featured";

const SLUG_MAX_LENGTH = 60;
const FALLBACK_SLUG = "album";

/**
 * Title -> URL segment: fold diacritics (NFKD + strip combining marks),
 * lowercase, collapse every run of non `[a-z0-9]` to "-", trim edge dashes,
 * cap at 60 characters (re-trimming a dash the cut exposes). A title with no
 * usable characters (emoji only, punctuation only) becomes "album".
 */
export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, "");
  return slug || FALLBACK_SLUG;
}

/**
 * Slugs owned by site surfaces. `/photos` has only the dynamic `[album]`
 * segment, so no other route words need reserving; the surface collections
 * hold these slugs and an album must never claim (or shadow) them.
 */
export const RESERVED_SLUGS = [FEATURED_SLUG, "memorial"] as const;

const RESERVED = new Set<string>(RESERVED_SLUGS);

/** Exact match against an already-slugified value (`featured-2` is not reserved). */
export function isReservedSlug(slug: string): boolean {
  return RESERVED.has(slug);
}

/**
 * `base` when it is free, otherwise the lowest `base-N` (N >= 2) not in
 * `taken`. `taken` may hold unrelated slugs that merely share the prefix.
 */
export function pickSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
