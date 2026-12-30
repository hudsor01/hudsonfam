---
phase: 47-correctness-data-integrity
plan: 11
subsystem: caching
tags: [cache-components, use-cache, cacheTag, updateTag, revalidateTag]
requires:
  - "47-03 (soft delete in deletePhoto; next/cache spies in the action suites)"
  - "47-04 (PUBLIC_PHOTO filters inside the public readers)"
  - "47-06 (upload create transaction), 47-07 (collection create/update), 47-09 (trash actions, purge cron), 47-10 (Trash UI)"
provides:
  - "src/lib/cache-tags.ts: PUBLIC_PHOTOS_TAG = \"public-photos\" (plain module, no directive)"
  - "Five public readers under 'use cache: remote' + cacheTag(PUBLIC_PHOTOS_TAG) + cacheLife(\"hours\"); getUncollectedPhotos uncached"
  - "getPublicAlbumBySlug: /^[a-z0-9-]{1,80}$/ check before the internal cached readPublicAlbumBySlug"
  - "updateTag(PUBLIC_PHOTOS_TAG) in revalidateSurfaces, deletePhoto, restorePhoto, purgePhoto, emptyTrash"
  - "revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 }) in POST /api/photos (after create) and the purge cron (purged > 0)"
  - "src/__tests__/lib/cache-tags.test.ts: DATA-08 static guard"
affects: [47-12, 47-19, 47-21]
tech-stack:
  added: []
  patterns:
    - "Cached reader: first three statements are `\"use cache: remote\"; cacheTag(PUBLIC_PHOTOS_TAG); cacheLife(\"hours\");`; filters live inside the cached function, no session/request data"
    - "Invalidation: updateTag only in \"use server\" modules; route handlers use revalidateTag(tag, { expire: 0 }); never the single-argument form"
    - "A generateMetadata that reads a cached reader on an otherwise dynamic page awaits connection() first, so prerendering does not fill the cache with a build-time DB read"
key-files:
  created:
    - src/lib/cache-tags.ts
    - src/__tests__/lib/cache-tags.test.ts
  modified:
    - src/lib/photo-queries.ts
    - src/app/(public)/richard-hudson-sr/page.tsx
    - src/lib/collection-actions.ts
    - src/lib/dashboard-actions.ts
    - src/lib/trash-actions.ts
    - src/app/api/photos/route.ts
    - src/app/api/cron/purge-trash/route.ts
    - src/__tests__/setup.ts
    - src/__tests__/lib/photo-queries.test.ts
    - src/__tests__/lib/collection-actions.test.ts
    - src/__tests__/lib/dashboard-actions.test.ts
    - src/__tests__/lib/trash-actions.test.ts
    - src/__tests__/api/photos-upload-atomic.test.ts
    - src/__tests__/api/cron-purge-trash.test.ts
decisions:
  - "'use cache: remote' is accepted by next build 16.5.1 with no cacheHandlers config (RESEARCH A2 holds at build time); the plan's STOP branch did not trigger. Cross-instance invalidation on Vercel is still confirmed on the 47-19 preview"
  - "Memorial generateMetadata awaits connection() before the cached reader: without it next build prerenders the metadata and runs the memorial query at build time (ECONNREFUSED with no database). Metadata stays request-time, as before this plan"
  - "The vitest setup stubs revalidateTag as well as updateTag: the real functions throw 'static generation store missing' outside a Next request, which broke the three other POST /api/photos suites once the route invalidated. Suites that assert invalidation mock next/cache locally"
  - "The static guard fixes the writer set: any new module that writes Photo, Collection or CollectionPhoto rows, a new collection or trash action, or a new caller of purgePhotos fails cache-tags.test.ts until it is enumerated with its invalidation"
  - "DATA-08 stays Pending in REQUIREMENTS.md: the attachDatabasePool half lands in 47-12"
metrics:
  duration: 12min
  completed: 2026-12-14
  tasks: 3
  files: 16
---

# Phase 47 Plan 11: Public photo cache and invalidation Summary

The five public photo readers are now cached in the shared runtime cache (`'use cache: remote'`, `cacheLife("hours")`) under one tag, `public-photos`. Every photo or collection mutation expires that tag. Server actions use `updateTag` and the upload and purge routes use `revalidateTag(tag, { expire: 0 })`. A static test enumerates every mutation and every writer module (DATA-08 first half, audit BUG-06).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 87d5222 | `feat(47-11): cache public photo readers with a shared tag` |
| 2 | a64099c | `feat(47-11): server actions invalidate the public photo cache` |
| 3 | 213b2b7 | `feat(47-11): upload and purge routes invalidate the public photo cache` |

## What changed

**Cached readers (photo-queries.ts)**
- `getFeaturedPhotos`, `getPublicUncollectedPhotos`, `getPublicAlbumCards`, `getPublicMemorialPhotos` and the new internal `readPublicAlbumBySlug` start with `"use cache: remote"; cacheTag(PUBLIC_PHOTOS_TAG); cacheLife("hours");`.
- The exported `getPublicAlbumBySlug` returns null for any slug failing `/^[a-z0-9-]{1,80}$/` before the cached reader runs, so a bot-supplied slug never creates a cache entry (T-47-44).
- `getUncollectedPhotos` (dashboard picker, returns `uploadedById`) is not cached.
- Pages keep `await connection()`.

**Invalidation sites**

| Mutation | Site | Call |
|----------|------|------|
| add / remove / reorder / layout / publish / create / update / delete collection | `revalidateSurfaces()` in collection-actions.ts | `updateTag(PUBLIC_PHOTOS_TAG)` |
| Move to Trash | `deletePhoto` (after the soft delete, not on INVALID_INPUT / NOT_FOUND) | `updateTag` |
| Restore, Delete permanently, Empty Trash | `restorePhoto`, `purgePhoto`, `emptyTrash` (on success) | `updateTag` |
| Upload | `POST /api/photos`, after the create transaction commits | `revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 })` |
| Cron purge | `GET /api/cron/purge-trash`, when `purged > 0` | `revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 })` |

The existing `revalidatePath` calls are unchanged.

**Static guard (cache-tags.test.ts)**
- The five cached bodies open with the directive trio, and no other function or module in src has a cache directive.
- The dashboard reader carries no cache directive, and no cached body touches cookies, headers or the session.
- The slug guard runs before the cached album reader.
- collection-actions exports exactly the eight enumerated mutations, each calls `revalidateSurfaces`, and `revalidateSurfaces` calls `updateTag`. Move to Trash, Restore, Delete permanently and Empty Trash each call `updateTag`.
- The upload route expires the tag after `tx.photo.create`, and the cron expires it under `if (purged > 0)`.
- The only modules that write Photo, Collection or CollectionPhoto rows are the three action modules, the upload route and `trash.ts`. `purgePhotos` / `purgeExpiredTrash` are called only from trash-actions and the cron route.
- Every `revalidateTag(` call in src passes two arguments.
- `updateTag(` appears only in files whose first line is `"use server";`, and never in a route handler.
- Mutation checks:
  - Removing `updateTag` from `revalidateSurfaces` fails 8 collection-action tests.
  - Making the cron call single-argument fails 2 static tests.

## Gate

| Step | Result |
|------|--------|
| `bun run typecheck` | exit 0 |
| `bun run lint` | exit 0 |
| `bun run test` | 99 files, 1777 tests passed (after Task 1: 98 / 1718; after Task 2: 98 / 1736) |
| `bun run build` (hermetic, see below) | exit 0 after each of Task 1 and Task 3 |
| `grep -c '"use cache: remote"' src/lib/photo-queries.ts` | 5 |
| `grep -c "cacheTag(PUBLIC_PHOTOS_TAG)" src/lib/photo-queries.ts` | 5 |
| `grep -c "updateTag(PUBLIC_PHOTOS_TAG)"` collection / dashboard / trash actions | 1 / 1 / 3 |
| single-argument `revalidateTag` grep (non-test src) | no output |
| `grep -c "expire: 0"` upload route / cron route | 2 (comment + call) / 1 |

**How the build was run.** `next build` auto-loads `.env.local`, which holds live credentials. To keep the build free of production secrets, every run used an APFS clone (`cp -c`) of the working tree in the session scratchpad. The clone left out `.git`, `.next` and every `.env*` file, and the build ran with `DATABASE_URL` unset and CI's placeholder `DIRECT_DATABASE_URL`. A baseline build of HEAD 4f56657 sources ran the same way first and passed.

**Build output about the cache:**
- `▲ Next.js 16.5.1 (Turbopack)` / `- Cache Components enabled` / `✓ Compiled successfully` / `✓ Generating static pages using 17 workers (1033/1033)`.
- There was no error or warning about `'use cache: remote'` or a missing cache handler.
- The route table is byte-identical to the baseline (`/`, `/photos`, `/photos/[album]` stay `◐` Partial Prerender).
- The `BetterAuthError: You are using the default secret` lines come from the missing `BETTER_AUTH_SECRET` and also appear in the baseline build. They do not fail the build.
- The first Task 1 build failed with `Error occurred prerendering page "/richard-hudson-sr"`: `prisma.collectionPhoto.findMany()` ECONNREFUSED at the memorial reader. Deviation 1 fixed it.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Memorial generateMetadata prerendered the cached reader at build time**
- **Found during:** Task 1 build gate
- **Issue:** `richard-hudson-sr/page.tsx` `generateMetadata` calls the memorial reader without `connection()`. Before this plan that read was uncached, so it deferred to request time. As a cached function, Next fills it during prerender, which runs a DB query at build time. The hermetic build failed with ECONNREFUSED, and a Vercel build would read the database at build time.
- **Fix:** `await connection()` as the first statement of that `generateMetadata`, with a comment. Metadata stays request-time as before, and the route table is unchanged. This file is outside the plan's `files_modified`.
- **Files modified:** `src/app/(public)/richard-hudson-sr/page.tsx`
- **Commit:** 87d5222

**2. [Rule 3 - Blocking] Real revalidateTag threw in three other upload suites**
- **Found during:** Task 3 full test run. 20 failures across `photos-upload-authz.test.ts` (9), `photos-upload-limits.test.ts` (3) and `photos-upload-validation.test.ts` (8), all `Error: Invariant: static generation store missing in revalidateTag("public-photos")` at route.ts:311. Full output: the session scratchpad `t3-test.log` (first run).
- **Issue:** The global next/cache mock kept the real `revalidateTag`, which cannot run without a Next request store.
- **Fix:** Added a `revalidateTag: () => {}` stub next to `updateTag` in `src/__tests__/setup.ts` and updated its comment. `photos-upload-atomic` and `cron-purge-trash` spy on it locally. The plan expected `setup.ts` to gain only `updateTag`.
- **Files modified:** `src/__tests__/setup.ts`
- **Commit:** 213b2b7

**3. [Rule 1 - Test typing] `Uint8Array` file-part helper**
- **Found during:** Task 3 typecheck (TS2322 `Uint8Array<ArrayBufferLike>` not assignable to `BlobPart`)
- **Fix:** Typed the new helper parameter `Uint8Array<ArrayBuffer>`.
- **Commit:** 213b2b7

### Notes
- The plan names a 415 rejection for uploads, but `POST /api/photos` has no 415. An unsupported file is `400` (unreadable copy). The upload suite covers 401, 409 (Featured full), 400 (non-image bytes) and 500 (DB failure), and none of them invalidates.
- The cron "purged 0" case is covered. `failed` counts R2 failures among already-purged rows (failed ⊆ purged), so the condition `purged > 0` is complete.
- The plan's verify line runs `bun run build` in the working tree. It ran in the hermetic clone instead (same sources, no `.env*`), as described above.

## Known Stubs

None.

## Threat Flags

None. No new endpoints or auth paths. T-47-42..45 mitigations are in place and enforced by `cache-tags.test.ts`. The cross-instance invalidation check stays with the 47-19 preview UAT.

## Self-Check: PASSED

- FOUND: src/lib/cache-tags.ts, src/__tests__/lib/cache-tags.test.ts
- FOUND commits: 87d5222, a64099c, 213b2b7
