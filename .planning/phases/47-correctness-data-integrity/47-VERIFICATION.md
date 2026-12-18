---
phase: 47-correctness-data-integrity
verified: 2026-12-18T03:20:18Z
status: passed
score: 5/5 roadmap success criteria verified; 9/9 requirements satisfied (DATA-01..DATA-09); plan must-haves verified except the 47-13/47-18 backup truths, superseded by owner decision D-22
overrides_applied: 0
re_verification: null
---

# Phase 47: Correctness & Data Integrity Verification Report

**Phase Goal:** Photo and collection data behaves correctly, the schema enforces integrity, and deleted photos are recoverable
**Verified:** 2026-12-18T03:20:18Z
**Status:** passed
**Re-verification:** No (initial verification)
**Tree verified:** `phase/48-tests-ci-automation` at b2dd522 (= merge 0c8f3fd + docs fdb2826, 8aaea5e + review-fix code 48482a9 + b2dd522)

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Adding photos after removals never produces duplicate `sortOrder`, the sortable grid reflects server order after refresh, and the owner can page through every photo with no 60-photo cap | VERIFIED | `src/lib/sort-order.ts` `nextSortOrder` = `(max ?? -1) + 1`. Both write sites (`collection-actions.ts:122-147` addPhotoToCollection; `api/photos/route.ts:255-285` upload) take `SELECT ... FOR UPDATE` on the Collection row, then `aggregate _max.sortOrder` over all members (trashed included) inside one interactive transaction. No other `collectionPhoto.create`/nested create exists in `src/`. Reorder (`collection-actions.ts:190-245`) locks, recomputes under the lock via `mergeOrder`, rewrites to 0..n-1 (clears legacy ties). Every read orders `[sortOrder asc, id asc]`. `sortable-photo-grid.tsx:55-62` syncs from server props during render (`prevKey`/`serverKey`), with no key remount. Pagination: `src/lib/pagination.ts` (48/page, `parsePageParam`, `pageHref`); `dashboard/photos/page.tsx` uses `skip (page-1)*48, take 48`, `[createdAt desc, id desc]`, redirects past-end pages, renders `DashboardPagination`. `grep "take: 60"` returns nothing. Production: D-20 renumber applied (47-16), 0 duplicate groups after merge (47-21); preview UAT steps 7-8 PASS |
| 2 | The collection form shows readable validation messages and empty, duplicate or reserved slugs give a clear error or a unique slug | VERIFIED | `form-utils.tsx` `fieldErrorMessage` maps zod issue objects to deduplicated strings (no `[object Object]`). `collection-form.tsx` uses `useZodForm({ onSubmit })`, gates submit on `form.Subscribe [canSubmit, isSubmitting]`, focuses the first invalid field, maps SLUG_RESERVED/SLUG_TAKEN/TITLE_REQUIRED/FIELD_TOO_LONG inline under Title and DESCRIPTION_TOO_LONG under Description (48482a9). `src/lib/slug.ts`: `slugify` (NFKD fold, 60-char cap, `album` fallback), `RESERVED_SLUGS = [featured, memorial]`, `pickSlug` `-2, -3...`. `createCollection` derives the slug server-side, returns SLUG_RESERVED for a reserved base, retries P2002 up to 10 times with a `lost` set, then SLUG_TAKEN. Preview UAT step 1 PASS (reserved inline, empty title, `uat-47` / `uat-47-2`) |
| 3 | The schema enforces user-reference FKs and enums for role, collection kind and invite role, and a fresh Neon branch has `memorial` and `featured` via an idempotent migration | VERIFIED | `schema.prisma`: enums `UserRole`, `CollectionKind`, `InviteRole`; relations `Photo.uploadedBy` (Restrict), `Photo.deletedBy`, `Collection.createdBy`, `InviteToken.creator`, `InviteToken.usedBy` (SetNull); `InviteToken.createdBy` nullable; redundant `Photo_uploadedById_idx`/`InviteToken_token_idx` gone. Migrations `20261214120100` (guards, then `ALTER COLUMN ... TYPE ... USING`, never DROP COLUMN; DROP INDEX x2) and `20261214120200` (consumedAt backfill, D-20 orphan/renumber fixes, guards, five FKs). `20261214120300` inserts both surfaces with `'surface'::"CollectionKind"` and `ON CONFLICT ("slug") DO NOTHING`, sorted after the enum migration. Production: all four applied on per-migration owner go; `migrate diff` exit 0 "No difference detected" (47-17) |
| 4 | A deleted photo can be recovered within a defined window, and a recovery runbook (Trash plus Neon PITR) is documented (external backup copy dropped by owner decision 2026-12-15) | VERIFIED | `deletePhoto` (`dashboard-actions.ts:121-136`) is a guarded `updateMany where { id, deletedAt: null }` that sets `deletedAt`/`deletedById` and makes no R2 call. Owner-only `restorePhoto`/`purgePhoto`/`emptyTrash` (`trash-actions.ts`, `requireRole(["owner"])` first). `trash.ts` purge deletes the row guarded on `deletedAt IS NOT NULL`, and only after count 1 calls `deleteImageFiles` (a concurrent restore wins). 30-day window: `TRASH_RETENTION_DAYS = 30`, `trashCutoff`, `daysLeft`. Cron: `vercel.json` `17 6 * * *` -> `/api/cron/purge-trash`, SHA-256 + `timingSafeEqual` bearer check, fails closed when CRON_SECRET is unset, no-store, counts only; `env.ts` CRON_SECRET `min(32)`. Image proxy: trashed photo -> 404 no-store unless owner session, owner gets `AUTH_IMAGE_HEADERS`. Trash UI: `dashboard/photos/trash/page.tsx` (owner gate, TRASHED, 48/page, days-left) + `trash-grid.tsx` (AlertDialog confirms, imports the trash actions). `docs/recovery-runbook.md` covers what is protected where, Trash restore, Neon PITR (6 h), the purge-after-restore-point case, and CRON_SECRET setup/rotation. No `backup.yml` or backup test left in the tree (D-22). Production: anonymous cron 401; real Vercel Cron run 200 `{purged:0, failed:0, remaining:0}` (47-21); preview UAT steps 3-6 and 9 PASS |
| 5 | Metadata, sitemap, robots and canonical URLs use one canonical host; public photo data uses `'use cache'` with tags invalidated by every mutation; the pg pool uses `attachDatabasePool`; hard-coded prod-ID scripts are deleted or guarded | VERIFIED | `src/lib/site.ts` `SITE_URL = "https://www.thehudsonfam.com"`, imported by `layout.tsx` (metadataBase, og url), `sitemap.ts`, `robots.ts`, `richard-hudson-sr/page.tsx` (canonical, OG, JSON-LD). The only apex literals left under `src/` are `auth-origins.ts` (the OAuth origin, intentionally apex) and email sender/footer text. All five public readers in `photo-queries.ts` have `"use cache: remote"` + `cacheTag(PUBLIC_PHOTOS_TAG)` + `cacheLife("hours")`, and every public page reads through them. Invalidation: `updateTag` in every collection action (via `revalidateSurfaces`), deletePhoto, restore, purge, emptyTrash; `revalidateTag(tag, { expire: 0 })` in the upload route and the cron. No single-arg `revalidateTag`, and no other photo/collection mutation site in `src/`. `prisma.ts`: own `Pool` (min 0, idle 5 s, max 10) -> `attachDatabasePool(pool)` -> `PrismaPg(pool)`; `@vercel/functions` pinned `3.13.0`. Scripts: `fix-photo-data.ts`, `verify-db-state.ts`, `prisma/seed-content.ts` deleted; no `verify:db`/`seed:content` in package.json; remaining scripts contain no UUID/cuid literals, and `regen-thumbnails.ts` is dry-run unless `--apply`. Production: robots/sitemap www only (1006 www, 0 apex), apex 308 -> www (47-21) |

**Score:** 5/5 roadmap truths verified

### Plan must-haves superseded by owner decision (not gaps)

| Plan | Truths | Disposition |
|------|--------|-------------|
| 47-13 | Nightly pg_dump + rclone backup workflow, `docs/backup-restore-runbook.md` | Superseded by D-22 (owner, 2026-12-15). Removed in 00847f3; the runbook became `docs/recovery-runbook.md`. REQUIREMENTS DATA-06 and ROADMAP SC4 were rewritten to match, so the contract no longer requires them |
| 47-18 | Backup bucket, scoped tokens, `backup_ro`, eight GitHub secrets, restore rehearsal | Closed without execution under D-22. Its remaining live item (CRON_SECRET in Vercel Production) is proven by the 47-21 authenticated cron run |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `prisma/schema.prisma` | enums, FK relations, `deletedAt`/`deletedById` | VERIFIED | All present, see truth 3 |
| `prisma/migrations/20261214120000_photo_soft_delete` | soft-delete columns + index | VERIFIED | Additive only |
| `prisma/migrations/20261214120100_enums_drop_redundant_indexes` | in-place enum conversion, index drops | VERIFIED | Guards, then USING casts |
| `prisma/migrations/20261214120200_user_fks_data_fixes` | D-20 fixes + five FKs | VERIFIED | `Photo_uploadedById_fkey` RESTRICT; the others SET NULL |
| `prisma/migrations/20261214120300_seed_surface_collections` | idempotent seed | VERIFIED | `ON CONFLICT ("slug") DO NOTHING` |
| `src/lib/soft-delete.ts` | NOT_DELETED, PUBLIC_PHOTO, TRASHED, retention helpers | VERIFIED | Imported by queries, pages and actions |
| `src/lib/sort-order.ts` | nextSortOrder, mergeOrder | VERIFIED | Used by collection-actions and the upload route |
| `src/lib/slug.ts` | slugify, RESERVED_SLUGS, isReservedSlug, pickSlug | VERIFIED | Used by createCollection |
| `src/lib/pagination.ts` + `components/dashboard/dashboard-pagination.tsx` | 48/page helpers, nav bar | VERIFIED | Used by the Photos and Trash pages |
| `src/lib/trash.ts`, `src/lib/trash-actions.ts` | purge core, owner actions | VERIFIED | server-only core; owner gate first |
| `src/app/api/cron/purge-trash/route.ts`, `vercel.json` | authenticated daily purge | VERIFIED | `timingSafeEqual`, `17 6 * * *` |
| `src/app/(dashboard)/dashboard/photos/trash/{page,trash-grid}.tsx` | owner Trash UI | VERIFIED | Restore / Delete permanently / Empty Trash |
| `src/lib/cache-tags.ts` | PUBLIC_PHOTOS_TAG | VERIFIED | Used by readers and all mutations |
| `src/lib/prisma.ts` | Pool + attachDatabasePool | VERIFIED | See truth 5 |
| `src/lib/site.ts` | SITE_URL | VERIFIED | Four consumers |
| `docs/recovery-runbook.md` | Trash + PITR + CRON_SECRET runbook | VERIFIED | 61 lines, four sections, placeholders only |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `collection-actions.ts addPhotoToCollection` | `tx.collectionPhoto.aggregate` | `$transaction` + `FOR UPDATE` + `nextSortOrder` | WIRED |
| `api/photos/route.ts` | collection sortOrder | same lock + aggregate inside the create transaction | WIRED |
| `sortable-photo-grid.tsx` | server props | render-time `prevKey` sync | WIRED |
| `dashboard/photos/page.tsx` | `prisma.photo.findMany skip/take` | `parsePageParam` -> `DASHBOARD_PAGE_SIZE` | WIRED |
| `collection-form.tsx` | `form-utils.tsx` | `useZodForm({ onSubmit })`, `fieldErrorMessage`, `canSubmit` | WIRED |
| `createCollection` | `slug.ts` | `slugify` + `isReservedSlug` + `pickSlug` with P2002 retry | WIRED |
| `photo-actions.tsx` / `photos/page.tsx` | `deletePhoto` | `deleteAction` prop when `canDeletePhoto` | WIRED |
| `trash-grid.tsx` | `trash-actions.ts` | direct import, then `router.refresh()` | WIRED |
| `trash.ts` | `images.ts deleteImageFiles` | only after a guarded `deleteMany` count of 1 | WIRED |
| `vercel.json crons` | `/api/cron/purge-trash` | Vercel Cron bearer | WIRED (real run in 47-21) |
| `api/images/[...path]` | owner session | `deletedAt` -> `getActiveSession` + `actorFromSession().role === "owner"` | WIRED |
| public pages | cached readers | `getFeaturedPhotos`, `getPublicAlbumCards`, `getPublicUncollectedPhotos`, `getPublicAlbumBySlug`, `getPublicMemorialPhotos` | WIRED |
| every photo/collection mutation | `PUBLIC_PHOTOS_TAG` | `updateTag` (actions) / `revalidateTag(tag, { expire: 0 })` (routes) | WIRED |
| `prisma.ts` | `@vercel/functions` | `attachDatabasePool(pool)` | WIRED |
| `layout.tsx`, `sitemap.ts`, `robots.ts`, `richard-hudson-sr/page.tsx` | `site.ts` | `SITE_URL` import | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| Trash page | `photos`, `total` | `prisma.photo.findMany/count({ where: TRASHED })` | Yes | FLOWING |
| Photos page | `photos`, `totalPhotos`, `trashCount` | Prisma with NOT_DELETED / TRASHED, skip/take | Yes | FLOWING |
| Public pages | featured / albums / uncollected / album / memorial | cached Prisma readers filtered by PUBLIC_PHOTO | Yes | FLOWING |
| Album/memorial/featured managers | members + library | Prisma `where: { photo: NOT_DELETED }` / `NOT_DELETED` | Yes | FLOWING |
| Sortable grid | `items` | server props -> state, re-synced on prop change | Yes | FLOWING |

The source-scan guard `src/__tests__/lib/soft-delete-filters.test.ts` fails if any `src/app` or `src/lib` photo read path lacks a soft-delete filter. Its allowlist has three entries with reasons: two files with no DB access and the upload quota.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase 47 test files (schema-integrity, scripts-guard, site-url, robots-sitemap, soft-delete(+filters), sort-order, slug, pagination, trash(+actions, copy, page), cache-tags, prisma-pool, collection/dashboard actions, photo-queries, dashboard-photos-page, cron-purge-trash, images-auth, photos-upload-atomic, sortable-photo-grid, collection-form, trash-grid, dashboard-pagination, photo-actions) | `env -u DATABASE_URL bunx vitest run <27 files>` | 27 files, 653 tests passed | PASS |
| Typecheck | `bun run typecheck` | `tsc --noEmit`, no output | PASS |
| Lint | `bun run lint` | `eslint`, no output | PASS |
| No 60 cap | `grep -rn "take: 60" src` (non-test) | none | PASS |
| No single-arg revalidateTag | `grep revalidateTag src` | 2 calls, both `{ expire: 0 }` | PASS |
| Prod-ID scripts gone | `ls scripts/fix-photo-data.ts scripts/verify-db-state.ts prisma/seed-content.ts` | No such file (all three) | PASS |
| Backup workflow gone (D-22) | `ls .github/workflows; git ls-files \| grep -i backup` | `ci.yml` only; no backup files | PASS |

No command touched production or the database.

### Probe Execution

Step 7c: SKIPPED. The phase declares no `scripts/*/tests/probe-*.sh` probes and the repo has none.

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|--------------|-------------|--------|----------|
| DATA-01 | 47-04, 47-06, 47-16, 47-19, 47-20, 47-21 | No duplicate sortOrder; grid shows server order after refresh | SATISFIED | Truth 1; lock + max+1 at both write sites; prevKey sync; 0 duplicate groups in production |
| DATA-02 | 47-08, 47-19, 47-20 | Owner can page through every photo; no 60 cap | SATISFIED | Truth 1; pagination module + page; tests for page 2 of 100 and "never uses the old 60-photo cap" |
| DATA-03 | 47-07, 47-19, 47-20 | Readable form errors; empty/duplicate/reserved slugs handled | SATISFIED | Truth 2; UAT step 1 PASS |
| DATA-04 | 47-01, 47-14..47-17, 47-20 | FKs, redundant index dropped, enums | SATISFIED | Truth 3; production drift check exit 0 |
| DATA-05 | 47-01, 47-05, 47-17, 47-20 | Idempotent surface seed migration | SATISFIED | Truth 3; seed was a no-op on production, inserts both on a fresh DB (47-01 rehearsal) |
| DATA-06 | 47-01, 47-03..47-06, 47-09, 47-10, 47-13, 47-14, 47-17, 47-18, 47-19..47-21 | Recoverable within a defined window; Trash + PITR runbook | SATISFIED | Truth 4; requirement text already narrowed by D-22 |
| DATA-07 | 47-02, 47-19..47-21 | One canonical host matching the production redirect | SATISFIED | Truth 5; production robots/sitemap/og:url www, apex 308 -> www |
| DATA-08 | 47-11, 47-12, 47-19..47-21 | `'use cache'` + tags invalidated by every mutation; attachDatabasePool | SATISFIED | Truth 5 |
| DATA-09 | 47-02, 47-20 | Prod-ID scripts deleted or guarded | SATISFIED | Truth 5; `scripts-guard.test.ts` forbids UUID/cuid literals |

Every requirement ID mapped to Phase 47 in REQUIREMENTS.md (DATA-01..DATA-09) is claimed by at least one plan. No orphaned requirements.

Bookkeeping: REQUIREMENTS.md still shows DATA-01..DATA-07 as `[ ]` / Pending (DATA-08 and DATA-09 are marked Complete). The orchestrator should flip them when it closes the phase.

### Anti-Patterns Found

Scanned the 57 non-test files changed in `4217b38..HEAD` (src, prisma, scripts, docs, vercel.json, package.json) for TBD/FIXME/XXX/TODO/HACK/PLACEHOLDER/"not yet implemented"/"coming soon": **0 matches**. No stubs found on any traced path.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/lib/collection-actions.ts` | 114-119 | Featured cap `count` runs before the locked transaction (same in `api/photos/route.ts:183-190`) | Info | Two concurrent adds to Featured at 8 members could reach 10. The homepage reader takes at most `FEATURED_MAX` and the manager shows the D-21 "Over the limit" copy, so nothing user-visible breaks. Outside DATA-01..09 |
| `docs/recovery-runbook.md` | 49 | "delete each such photo permanently from the dashboard" | Info | The UI path is Move to Trash, then Delete permanently in the Trash. Wording only |
| `src/lib/photo-queries.ts` | 141 | 80-char album slug guard (review WR-02) | Info | Not reachable: new slugs cap at 60 (+ suffix), and the orchestrator's read-only production check found a longest slug of 31 |

### Human Verification Required

None outstanding. The owner-run preview UAT (11/11), the keyboard reorder re-check (5/5) and the production checks in 47-21 already cover the visual and live behaviors. Two notes for the Phase 48 preview, informational only:

- Review-fix commit 48482a9 (emptied description clears on edit; DESCRIPTION_TOO_LONG under Description; CRON_SECRET `min(32)`) is local only and not yet on any remote branch or in production. Component and action tests cover it. It ships with the next PR. Production's CRON_SECRET is reported as 64 hex characters, so the stricter `min(32)` will not fail boot.
- Multi-page pagination was never exercised live, because the library has 23 photos (< 48). Component and page tests cover page 2 of 3, boundary links and redirects.

### Gaps Summary

No gaps. Every roadmap success criterion is backed by substantive, wired code on the verified tree, by passing phase tests, and (for the live parts) by recorded production evidence: four migrations applied with no drift, cron 401/200, www-only robots/sitemap, 0 duplicate positions. The backup-workflow truths in plans 47-13 and 47-18 were withdrawn by owner decision D-22, and the requirement and roadmap text already reflect that. They are not counted as failures.

---

_Verified: 2026-12-18T03:20:18Z_
_Verifier: Claude (gsd-verifier)_
