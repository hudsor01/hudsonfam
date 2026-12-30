---
phase: 44-http-hardening-exposure
plan: 08
subsystem: public-photos
tags: [prisma, published-filter, rsc-props, public-photos]
requires: ["44-07"]
provides:
  - PublicPhoto types (id-only)
  - published-only public photo query helpers
affects: [public photo pages, public client components]
tech-stack:
  patterns: ["select-only Prisma queries; relation where published:true; id-only RSC props"]
key-files:
  created:
    - src/lib/public-photo.ts
    - src/__tests__/lib/public-exposure.test.ts
  modified:
    - src/lib/photo-queries.ts
    - src/__tests__/lib/photo-queries.test.ts
    - src/__tests__/prod-readiness.test.ts
    - src/components/public/album-photo-grid.tsx
    - src/components/public/lightbox.tsx
    - src/components/public/photo-grid-preview.tsx
    - src/app/(dashboard)/dashboard/photos/featured/page.tsx
    - src/app/(public)/photos/page.tsx
    - src/app/(public)/photos/[album]/page.tsx
    - src/app/(public)/richard-hudson-sr/page.tsx
decisions:
  - "Tasks 1-3 landed in one commit because typecheck is red between them (plan-sanctioned)."
metrics:
  completed: 2026-12-12
  tasks: 3
  files: 12
---

# Phase 44 Plan 08: Published-only public photo reads Summary

Every public photo read now filters `published: true` (including counts and covers) and public client components receive `{ id }` only (SEC-03), while `/photos` still lists every album (D-15).

## Commits
- 7790126: feat(44-08): published-only public photo queries; public pages and components receive photo ids only (SEC-03, D-15) (Tasks 1-3 combined)

## Verification
- vitest: 64 files, 1042 tests passed
- tsc --noEmit clean; eslint clean
- next build not run (not required by plan)

## Deviations from Plan

**1. [Rule 3 - Blocking] prod-readiness source assertions updated.** Three string assertions in `src/__tests__/prod-readiness.test.ts` (memorial `collectionPhoto`/`slug: "memorial"`, `/photos` `getUncollectedPhotos`, `kind: "album"`) checked the old inline queries; repointed to `getPublicMemorialPhotos`, `getPublicUncollectedPhotos`, `getPublicAlbumCards`.

**2. Single commit** for Tasks 1-3 (typecheck red between tasks), as the plan allows.

`src/app/(public)/page.tsx` needed no change. `generateMetadata` in the album page is untouched (44-09).

## Known Stubs
None.

## Self-Check: PASSED
