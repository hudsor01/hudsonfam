---
phase: 47-correctness-data-integrity
reviewed: 2026-12-18T02:57:02Z
depth: standard
files_reviewed: 54
files_reviewed_list:
  - docs/recovery-runbook.md
  - package.json
  - prisma/migrations/20261214120000_photo_soft_delete/migration.sql
  - prisma/migrations/20261214120100_enums_drop_redundant_indexes/migration.sql
  - prisma/migrations/20261214120200_user_fks_data_fixes/migration.sql
  - prisma/migrations/20261214120300_seed_surface_collections/migration.sql
  - prisma/schema.prisma
  - scripts/regen-thumbnails.ts
  - scripts/scaffold-recipe.ts
  - src/app/(dashboard)/dashboard/memorial/media/page.tsx
  - src/app/(dashboard)/dashboard/memorial/page.tsx
  - src/app/(dashboard)/dashboard/page.tsx
  - src/app/(dashboard)/dashboard/photos/albums/[id]/page.tsx
  - src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx
  - src/app/(dashboard)/dashboard/photos/albums/page.tsx
  - src/app/(dashboard)/dashboard/photos/featured/page.tsx
  - src/app/(dashboard)/dashboard/photos/page.tsx
  - src/app/(dashboard)/dashboard/photos/photo-actions.tsx
  - src/app/(dashboard)/dashboard/photos/trash/page.tsx
  - src/app/(dashboard)/dashboard/photos/trash/trash-grid.tsx
  - src/app/(public)/richard-hudson-sr/page.tsx
  - src/app/api/cron/purge-trash/route.ts
  - src/app/api/images/[...path]/route.ts
  - src/app/api/photos/route.ts
  - src/app/layout.tsx
  - src/app/robots.ts
  - src/app/sitemap.ts
  - src/components/dashboard/dashboard-pagination.tsx
  - src/components/dashboard/sortable-photo-grid.tsx
  - src/components/ui/badge.tsx
  - src/components/ui/input.tsx
  - src/components/ui/pagination.tsx
  - src/components/ui/sortable.tsx
  - src/lib/action-result.ts
  - src/lib/auth-hooks.ts
  - src/lib/auth.ts
  - src/lib/cache-tags.ts
  - src/lib/collection-actions.ts
  - src/lib/dashboard-actions.ts
  - src/lib/env.ts
  - src/lib/form-utils.tsx
  - src/lib/invite.ts
  - src/lib/pagination.ts
  - src/lib/photo-queries.ts
  - src/lib/prisma.ts
  - src/lib/site.ts
  - src/lib/slug.ts
  - src/lib/soft-delete.ts
  - src/lib/sort-order.ts
  - src/lib/trash-actions.ts
  - src/lib/trash-copy.ts
  - src/lib/trash.ts
  - src/lib/utils.ts
  - vercel.json
findings:
  critical: 0
  warning: 2
  info: 3
  total: 5
status: issues_found
---

# Phase 47: Code Review Report

**Reviewed:** 2026-12-18T02:57:02Z
**Depth:** standard
**Files Reviewed:** 54
**Status:** issues_found

## Summary

Reviewed the Phase 47 change set (`4217b38..0c8f3fd`): soft delete and Trash (actions, purge core, cron, image proxy gate), sortOrder allocation and slot-preserving reorder, dashboard pagination, collection form and slug rules, the four migrations and schema, the `use cache` tag wiring, the pg Pool / `attachDatabasePool` change, the canonical origin and the Sortable keyboard fix.

The core data-integrity work holds up when traced through:
- Collection row locks (`FOR UPDATE`) serialise add, upload and reorder.
- `mergeOrder` keeps trashed slots in place.
- Purge is guarded on `deletedAt IS NOT NULL`, so a restore that races a purge wins.
- The cron compares hashes in constant time and rejects every call when `CRON_SECRET` is unset.
- The proxy returns a no-store 404 for trashed photos to everyone but the owner.
- Every mutation of photo, collection or membership rows invalidates `PUBLIC_PHOTOS_TAG`.
- Better Auth queues `after` hooks until the transaction commits (`queueAfterTransactionHook`), so the new `InviteToken_usedById_fkey` cannot break invite finalize.

There are no blockers. Two warnings: the rewritten collection form still cannot clear a description, and the new public album slug guard can 404 album URLs created before this phase.

## Warnings

### WR-01: Editing a collection cannot clear its description

**File:** `src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx:57-60` (with `src/lib/collection-actions.ts:399-401`)
**Issue:** The form sends `description: value.description || undefined`. When the user empties the description on the edit page, `""` becomes `undefined`. `updateCollection` treats `undefined` as "leave unchanged" (`data.description !== undefined ? {...} : {}`), so the old description stays in the database. Meanwhile the UI shows "Collection updated" and the refreshed page puts the old text back. This bug predates Phase 47, but DATA-03 rewrote this submit path (moving it to `onSubmit`) and copied the same mapping.
**Fix:** Send the string as typed on edit; the server already trims it and stores `""` as `null`:
```tsx
const result = await action({
  title: value.title,
  description: initial ? value.description : value.description || undefined,
});
```
Or always pass `value.description`, since `createCollection` also turns `""` into `null`.

### WR-02: Public album slug guard 404s legacy albums with slugs over 80 characters

**File:** `src/lib/photo-queries.ts:141-160`
**Issue:** `getPublicAlbumBySlug` now rejects any slug that fails `/^[a-z0-9-]{1,80}$/`. The comment says 80 "leaves room for legacy slugs", but slugs created before this phase had no length cap: the old `slugify` in `collection-actions.ts` did not truncate, and `TEXT_LIMITS.title` is 255. So a legacy album with a long title has a slug of up to about 255 characters. Its `/photos/<slug>` page now returns 404 for everyone. `/photos` and `sitemap.ts:50-56` still list it, so the site links to, and submits to search engines, a URL that 404s. The old `slugify` only ever produced `[a-z0-9-]`, so length is the only rule a legacy slug can break.
**Fix:** Check production first: `SELECT slug, length(slug) FROM "Collection" WHERE length(slug) > 80;`. If any rows come back, raise the cap to cover the real maximum (for example `{1,255}`, which still bounds cache keys). Otherwise, if 80 is kept on purpose, rename those slugs in a data migration and record the fact in the comment.

## Info

### IN-01: A description that is too long reports its error under Title

**File:** `src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx:36-41,62-65`
**Issue:** `FIELD_TOO_LONG` is in `TITLE_ERROR_CODES`, but `createCollection` (`collection-actions.ts:319-321`) and `updateCollection` (`:371-376`) return that same code when the description is too long. In that case the error shows under Title and focus moves to Title. The client schema normally catches an over-long description first (it checks the untrimmed length), so this only happens if the client and server limits drift apart.
**Fix:** Return separate codes (or a field hint) for title and description length, or drop `FIELD_TOO_LONG` from `TITLE_ERROR_CODES` so it falls back to a toast.

### IN-02: CRON_SECRET minimum length differs between env schema and runbook

**File:** `src/lib/env.ts:46` vs `docs/recovery-runbook.md` ("Trash purge cron", step 1)
**Issue:** The schema accepts 16 characters (`min(16)`); the runbook tells the owner to use at least 32. A 20-character secret passes boot validation even though the runbook says it is too short.
**Fix:** Change the schema to `.min(32)`, or change the runbook to match 16.

### IN-03: Runbook does not cover a PITR restore across a purge

**File:** `docs/recovery-runbook.md` ("Neon point-in-time restore")
**Issue:** The runbook mentions orphaned bucket objects for uploads made after the restore point. It does not cover the reverse case: photos purged after the restore point come back as database rows whose three R2 objects no longer exist. They render as the SVG placeholder, and published ones show up publicly as broken tiles.
**Fix:** Add a line: after an in-place restore, Trash or purge any restored photo whose images no longer exist (they render as the placeholder). A purge of a missing object is harmless, because `deleteImageFiles` ignores `NoSuchKey`.

---

_Reviewed: 2026-12-18T02:57:02Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

## Orchestrator verification (2026-12-18)

- **WR-01: confirmed.** `collection-form.tsx:59` sends `value.description || undefined`, and `updateCollection` (`collection-actions.ts:399-401`) skips `description` when it is `undefined`, so clearing the field is a silent no-op.
- **WR-02: not reachable; no action.**
  - Production (Neon, SELECT only): 5 collections, 0 slugs fail `^[a-z0-9-]{1,80}$`, longest 31 characters.
  - New slugs are capped at 60 (`SLUG_MAX_LENGTH`, `src/lib/slug.ts:7`), so no album can fall outside the guard.
- **IN-01, IN-02, IN-03: confirmed as described.**

## Fixes (48482a9, local on phase/48-tests-ci-automation)

| Finding | Outcome |
|---|---|
| WR-01 | Fixed: the edit form sends an emptied description as ""; the server stores null. Form and action tests added |
| WR-02 | No change: not reachable (see verification above) |
| IN-01 | Fixed: new DESCRIPTION_TOO_LONG code, shown inline under Description with focus there |
| IN-02 | Fixed: CRON_SECRET minimum raised to 32, matching the runbook; the production secret is 64 hex characters |
| IN-03 | Fixed: the runbook covers photos purged after a restore point |

Gate: typecheck, lint and 1791 tests in 101 files pass. The hermetic build generates 1033/1033 pages; its only messages are the known env-less Better Auth notices.
