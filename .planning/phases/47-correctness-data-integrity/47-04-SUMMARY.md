---
phase: 47-correctness-data-integrity
plan: 04
subsystem: photos-data
tags: [soft-delete, queries, public-pages, dashboard]
requires:
  - "47-03 (src/lib/soft-delete.ts NOT_DELETED / PUBLIC_PHOTO; deletePhoto soft-deletes)"
provides:
  - "photo-queries.ts: every public reader filters PUBLIC_PHOTO; album cover falls back when trashed; dashboard picker reader filters NOT_DELETED"
  - "sitemap album list requires a PUBLIC_PHOTO member"
  - "dashboard home, Photos, Collections and album pages hide trashed photos"
  - "(sortOrder, id) tiebreak on every sortOrder read in photo-queries.ts and the album page"
affects: [47-05, 47-06, 47-09, 47-11]
tech-stack:
  added: []
  patterns:
    - "CollectionPhoto filter `{ photo: PUBLIC_PHOTO }` shared as PUBLISHED_PHOTO; also used in the album `_count` and the memorial where"
    - "Filtered relation count `_count: { select: { photos: { where: { photo: NOT_DELETED } } } }`"
    - "BY_SORT_ORDER tuple spread into orderBy (`[...BY_SORT_ORDER]`) so the shared constant stays readonly"
key-files:
  created: []
  modified:
    - src/lib/photo-queries.ts
    - src/__tests__/lib/photo-queries.test.ts
    - src/app/sitemap.ts
    - src/__tests__/lib/robots-sitemap.test.ts
    - src/app/(dashboard)/dashboard/page.tsx
    - src/app/(dashboard)/dashboard/photos/page.tsx
    - src/app/(dashboard)/dashboard/photos/albums/page.tsx
    - src/app/(dashboard)/dashboard/photos/albums/[id]/page.tsx
decisions:
  - "Album card cover id is used only when the cover is published AND deletedAt === null; otherwise the first visible (PUBLIC_PHOTO) member by (sortOrder, id), otherwise null"
  - "Trashed photos keep their CollectionPhoto rows; readers hide them with a nested `photo` filter instead of touching memberships"
metrics:
  duration: 6min
  completed: 2026-12-14
  tasks: 2
  files: 8
---

# Phase 47 Plan 04: Public and main dashboard readers hide trashed photos Summary

A trashed photo no longer shows on any public photo surface or in the main dashboard views. All public readers in `photo-queries.ts` filter through `PUBLIC_PHOTO` (published and not trashed). This covers the homepage featured grid, `/photos` (uncollected photos and album cards), public album pages and the memorial. The sitemap lists an album only when it has a visible photo. Album cards fall back to the first visible photo when the cover is trashed. Every sortOrder read on these paths orders by `(sortOrder, id)` (DATA-06 and DATA-01, both partly).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 7d2e177 | `fix(47-04): public photo readers hide trashed photos` |
| 2 | d1f0e79 | `fix(47-04): sitemap and dashboard readers hide trashed photos` |

## What changed

**Public readers (47-04-01), `src/lib/photo-queries.ts`**
- `PUBLISHED_PHOTO` is now `{ photo: PUBLIC_PHOTO }`. It is used by:
  - `getFeaturedPhotos`
  - `getPublicAlbumCards` (photos and `_count`)
  - `getPublicAlbumBySlug`
  - `getPublicMemorialPhotos` (spread into its where, next to the memorial slug)
- `getPublicUncollectedPhotos` spreads `PUBLIC_PHOTO` into its where.
- `getUncollectedPhotos` (the dashboard album picker; not cached, returns `uploadedById`) spreads `NOT_DELETED`.
- `getPublicAlbumCards`:
  - selects `coverPhoto { id, published, deletedAt }`.
  - `coverPhotoId` is the cover id only when `published && deletedAt === null`. Otherwise it is the first visible member, otherwise null.
  - The returned card shape is unchanged (SEC-03).
- All four sortOrder reads use `[{ sortOrder: "asc" }, { id: "asc" }]` through a shared `BY_SORT_ORDER` constant.
- No cache directive was added; that is 47-11.

**Sitemap and dashboard (47-04-02)**
- `sitemap.ts`: the album filter is `photos: { some: { photo: PUBLIC_PHOTO } } }`.
- `dashboard/page.tsx`: the photo count and the recent-photos findMany both use `where: NOT_DELETED`.
- `photos/page.tsx`:
  - the findMany has `where: NOT_DELETED` and orders by `[{ createdAt: "desc" }, { id: "desc" }]`.
  - the count has `where: NOT_DELETED`.
  - `take: 60` stays until 47-08.
- `photos/albums/page.tsx`: `_count` uses the filtered relation count, so album and surface cards count only non-trashed members.
- `photos/albums/[id]/page.tsx`:
  - the photos include has `where: { photo: NOT_DELETED }` and the `(sortOrder, id)` order, so the grid and the "N photos" subtitle exclude trashed photos.
  - the picker uses `getUncollectedPhotos`, which is filtered in Task 1.

## Verification

| Gate | Result |
|------|--------|
| Baseline (end of 47-03) | 85 files / 1430 tests |
| Task 1 RED | 8 of 17 photo-queries tests failed before the implementation |
| Task 1 verify (`photo-queries`) | 17/17 passed |
| Task 1 P-GATE | typecheck clean, lint clean, 85 files / 1432 tests |
| Task 2 verify (typecheck + `robots-sitemap dashboard-auth-checks`) | clean; 2 files / 7 tests passed |
| Task 2 P-GATE | typecheck clean, lint clean, 85 files / 1432 tests |

Acceptance greps:
- `orderBy: { sortOrder: "asc" }` in photo-queries.ts: 0. `deletedAt` in photo-queries.ts: 2.
- `PUBLIC_PHOTO` in sitemap.ts: 2. `published: true` in sitemap.ts: 0.
- `NOT_DELETED` in each of the four dashboard pages: 3 / 3 / 2 / 2.
- `photos: true` in albums/page.tsx: 0.
- `published: true` in photo-queries.ts: **1** (see Deviation 1).

New or changed photo-queries tests:
- Exact filter objects `{ published: true, deletedAt: null }` on the featured, album cards (photos and `_count`), album-by-slug and memorial queries.
- `deletedAt: null` on both uncollected readers.
- The cover select shape.
- `[{ sortOrder: "asc" }, { id: "asc" }]` on every sortOrder read.
- Trashed-cover fallback: the cover is trashed and `p2` is visible -> `p2`. The cover is live -> `c1`. The cover is trashed and nothing is visible -> `null`. No extra keys leak onto the card.

## Deviations from Plan

**1. [Acceptance grep vs interface] One `published: true` remains in photo-queries.ts**
- The remaining match is the field selection `coverPhoto: { select: { id: true, published: true, deletedAt: true } }`. It is not a filter.
- The plan's own interfaces block prescribes this select ("add `deletedAt: true`"), and the cover fallback needs `published`.
- Every photo filter goes through `PUBLIC_PHOTO`. The test asserts the exact select and every filter object.

**2. [Rule 3 - Blocking] Updated `src/__tests__/lib/robots-sitemap.test.ts`**
- The test pinned the old sitemap where (`photo: { published: true }`), and the file is not in files_modified.
- It now pins `photo: { published: true, deletedAt: null }`, and the title mentions D-06.
- Committed with Task 2 (d1f0e79).

`dashboard/page.tsx` recent photos only gains `where: NOT_DELETED`, as the plan states. Its `orderBy: { createdAt: "desc" }` is unchanged, because the plan adds the id tiebreak only on the Photos list.

## Photo read paths not covered by 47-04 (for 47-05 / 47-06 / 47-09)

| Path | Read | Owner plan |
|------|------|------------|
| `dashboard/memorial/page.tsx:15` | `_count: { select: { photos: true } }` | 47-05 |
| `dashboard/memorial/media/page.tsx:18-27` | collection `include: { photo: true }` + library `allPhotos` | 47-05 |
| `dashboard/photos/featured/page.tsx:20,60` | collection `include: { photo: true }` + library `allPhotos` | 47-05 |
| `src/lib/collection-actions.ts` | `loadPhotoOwner` / addPhotoToCollection (trashed photo can be added), Featured cap `count`, reorder member `count`, setPhotoPublished `photo.update` | 47-06 |
| `src/app/api/photos/route.ts:179` | Featured cap `collectionPhoto.count` | 47-06 |
| `src/app/api/images/[...path]/route.ts:72` | `photo.findUnique` (a trashed published photo is still served by id) | 47-09 |
| `src/lib/collection-actions.ts:313` updateCollection | `coverPhotoId` membership check accepts a trashed member as cover | Not named in 47-05/06/09. No public impact (the album card ignores a trashed cover after this plan), and no UI sets `coverPhotoId` today. The 47-05 source scan will catch it, because collection-actions is on its list until 47-06 |
| `scripts/regen-thumbnails.ts` | `photo.findMany` | Intentionally includes trashed photos (RESEARCH Pattern 4) |

Transitional note: until 47-06 lands, the album page sends only visible ids to `reorderCollectionPhoto`. The current reorder writes 0..k-1, so it can tie with a hidden trashed member's position. The `(sortOrder, id)` tiebreak keeps the order stable, and 47-06's slot-preserving reorder removes the tie. Production is unaffected until M1 (`deletedAt`) is applied in 47-14.

## Known Stubs

None.

## Threat Flags

None. These are mitigated as planned:
- T-47-15: `PUBLIC_PHOTO` on every public filter, including the nested `_count`, the cover and the sitemap `some`.
- T-47-16: the cover is used only when it is published and not trashed.
- T-47-17: `NOT_DELETED` on the dashboard counts and lists (the source-scan test is in 47-05).

## Self-Check: PASSED

- FOUND: src/lib/photo-queries.ts, src/__tests__/lib/photo-queries.test.ts, src/app/sitemap.ts, the four dashboard pages
- FOUND: 7d2e177, d1f0e79
