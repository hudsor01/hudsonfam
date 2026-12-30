---
phase: 47-correctness-data-integrity
plan: 05
subsystem: photos-data
tags: [soft-delete, featured, memorial, source-scan]
requires:
  - "47-03 (src/lib/soft-delete.ts NOT_DELETED / PUBLIC_PHOTO / TRASHED)"
  - "47-04 (public, sitemap and main dashboard readers filtered)"
provides:
  - "memorial dashboard, memorial media manager and Featured manager hide and do not count trashed photos"
  - "Featured manager: D-21 non-trashed cap count, over-limit copy, DATA-05 missing-row copy"
  - "soft-delete-filters.test.ts: source scan over src/app and src/lib for unfiltered Prisma photo reads, with a self-checking allowlist"
affects: [47-06, 47-08, 47-09]
tech-stack:
  added: []
  patterns:
    - "Source-scan allowlist with deadline: a temporary entry ends with `removed in 47-NN.` and fails once that plan's SUMMARY exists"
key-files:
  created:
    - src/__tests__/lib/soft-delete-filters.test.ts
  modified:
    - src/app/(dashboard)/dashboard/memorial/page.tsx
    - src/app/(dashboard)/dashboard/memorial/media/page.tsx
    - src/app/(dashboard)/dashboard/photos/featured/page.tsx
decisions:
  - "Featured Live Preview shows the first FEATURED_MAX members, matching the homepage `take: FEATURED_MAX`, when a restore pushes the count over the cap"
  - "Allowlist temporary entries carry their removal plan in the reason and are enforced by a SUMMARY-existence deadline; the code never spells the marker word, so 47-09's `grep -c TEMPORARY` = 0 check holds after the last entry goes"
metrics:
  duration: 4min
  completed: 2026-12-14
  tasks: 2
  files: 4
---

# Phase 47 Plan 05: Memorial and Featured managers filter trashed photos; read-path source scan Summary

The memorial dashboard, the memorial media manager and the Featured manager now list and count only photos that are not in the Trash. Their "Add from Library" pickers also leave trashed photos out. The Featured cap counts only non-trashed members (D-21). When a restore pushes the count over 9, the manager shows the UI-SPEC over-limit message. When the Featured row is missing, the copy now tells you to apply the migrations (DATA-05). A new source-scan test fails CI when a photo read path in src/app or src/lib has no trashed filter (DATA-06, Pitfall 4).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 89603af | `fix(47-05): memorial and Featured managers hide trashed photos (D-21 cap count)` |
| 2 | 985ffe6 | `test(47-05): source-scan guard for trashed-photo filters` |

## What changed

**Managers (47-05-01)**
- `memorial/page.tsx`: `_count: { select: { photos: { where: { photo: NOT_DELETED } } } }`.
- `memorial/media/page.tsx`:
  - the collection photos include gains `where: { photo: NOT_DELETED }` and orders by `[{ sortOrder: "asc" }, { id: "asc" }]`.
  - the `allPhotos` library has `where: NOT_DELETED`.
- `photos/featured/page.tsx`:
  - It uses the same two filters and the same tiebreak.
  - `featuredCount` (the filtered member count) drives the subtitle, both badges and `isFull`.
  - `overBy = featuredCount - FEATURED_MAX`. When `overBy > 0`, the page shows `Over the limit: the homepage shows the first {FEATURED_MAX}. Remove {overBy} to choose.` (`text-xs text-muted-foreground`). At exactly the cap it keeps `(cap reached)`.
  - When the row is missing, the page says `The Featured collection is missing. Apply the latest database migrations, then reload this page.` The expected-slug line stays. The "future setup step" sentence and the stale "seeded until Phase 40" comment are gone.
  - The Live Preview takes `.slice(0, FEATURED_MAX)` (see Deviation 1).

**Source scan (47-05-02), `src/__tests__/lib/soft-delete-filters.test.ts`**
- It walks src/app and src/lib (`.ts`/`.tsx`) and selects files that match `/prisma\.(photo|collectionPhoto)\.|photos:\s*(\{|true)|photo:\s*\{/`.
- Every selected file outside `ALLOWLIST` must contain `NOT_DELETED`, `PUBLIC_PHOTO`, `TRASHED` or `deletedAt`.
- `MUST_FILTER` names the 10 known read paths. Each one must exist, be picked up by the scan, contain a token and never be allowlisted.
- Every allowlist entry must exist, still match the read regex and give a reason.
- Temporary entries end with `removed in 47-NN.`. The test fails once `.planning/phases/47-correctness-data-integrity/47-NN-SUMMARY.md` exists, so an entry cannot outlive its plan.

### Scan exception list (ALLOWLIST)

| Path | Kind | Reason | Removed by |
|------|------|--------|------------|
| `src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts` | permanent | Browser-side upload helper. `photo: {` is the upload response object, not a database read | n/a |
| `src/lib/permissions.ts` | permanent | Types only. `photo: { uploadedById }` is a parameter shape | n/a |
| `src/lib/upload-limits.ts` | permanent | Upload-rate counts include trashed uploads by design, so moving a photo to Trash does not give back daily quota | n/a |
| `src/lib/collection-actions.ts` | TEMPORARY | addPhotoToCollection accepts a trashed photo. The Featured cap and reorder counts include trashed members. updateCollection accepts a trashed cover (~313) | 47-06 (Task 2 deletes the entry; 47-06-SUMMARY makes it mandatory) |
| `src/app/api/photos/route.ts` | TEMPORARY | The upload Featured cap count includes trashed members | 47-06 |
| `src/app/api/images/[...path]/route.ts` | TEMPORARY | The image proxy still serves a trashed published photo by id | 47-09 |

The scan found no photo read paths beyond the plan's interfaces list. The 16 matching files are the 10 must-filter files plus the 6 allowlisted ones. No extra file had to be filtered or allowlisted.

## Verification

| Gate | Result |
|------|--------|
| Baseline (end of 47-04) | 85 files / 1432 tests |
| Task 1 P-GATE | typecheck clean, lint clean. The first `bun run test` exited 1 (output not captured); 7 straight re-runs were green at 85 files / 1432 tests. See Deferred Issues |
| Task 2 verify (`soft-delete-filters`) | 20/20 passed |
| Task 2 P-GATE | typecheck clean, lint clean, 86 files / 1452 tests |

Acceptance greps:
- `future setup step` in featured/page.tsx: 0.
- `NOT_DELETED` in memorial/page.tsx, memorial/media/page.tsx, featured/page.tsx: 2 / 3 / 3.
- `photos: true` in memorial/page.tsx: 0.
- `TEMPORARY` in the test: 3, naming 47-06 (twice) and 47-09.
- Both copy greps on featured/page.tsx match.

Mutation checks (by editing the file, then running `git checkout -- <file>`, never stash):
- Renaming every `NOT_DELETED` in `photos/albums/page.tsx` made 2 tests fail: the scan offenders list (`["src/app/(dashboard)/dashboard/photos/albums/page.tsx"]`) and that file's must-filter case. Restored; the tree is clean.
- Creating an empty `47-06-SUMMARY.md` made the deadline test fail with `src/lib/collection-actions.ts: 47-06 is complete; filter the file and remove its allowlist entry`. Removed; the tree is clean.

## Deviations from Plan

**1. [Rule 1 - Bug] Featured Live Preview capped at FEATURED_MAX**
- **Found during:** Task 1
- **Issue:** The preview is labeled as a mirror of the homepage grid. The homepage reader takes `FEATURED_MAX`, but the preview rendered every member. With D-21 (a restore can push the count over 9), the preview would show 10 or more tiles while the homepage shows 9. That contradicts the new over-limit message.
- **Fix:** `previewPhotos = featured.photos.slice(0, FEATURED_MAX)`. The ordered list and the badges still show the full count.
- **Files modified:** `src/app/(dashboard)/dashboard/photos/featured/page.tsx`
- **Commit:** 89603af

**2. [Extension] A deadline check for temporary allowlist entries**
- The plan requires entries that exist and still match. The orchestrator also asked that the temporary exceptions not be allowed forever.
- The test enforces "removed in 47-NN." through that plan's SUMMARY file instead of "the file has no token yet". 47-06 Task 1 adds `NOT_DELETED` to collection-actions.ts before Task 2 deletes its entry, so a token-based check would break 47-06's Task 1 P-GATE.
- The code and comments never spell the marker word. 47-09's acceptance (`grep -c TEMPORARY` = 0) holds once the last entry is removed.

## Deferred Issues

- One unexplained `bun run test` exit 1 during the Task 1 gate (output tail showed only timing lines). Seven re-runs passed and the final gate passed. The changed pages have no rendering tests; prod-readiness only greps featured/page.tsx for names this plan kept. This looks like an existing intermittent failure. If it shows up again, capture the full log.

## Known Stubs

None.

## Threat Flags

None. These are mitigated as planned:
- T-47-18: `NOT_DELETED` on the memorial and Featured collection includes, the libraries and the memorial `_count`.
- T-47-19: the cap counts non-trashed members, and the over-limit state is shown and explained.
- T-47-20: the source scan, with a reasoned allowlist that checks itself and has deadlines.

## Self-Check: PASSED

- FOUND: src/__tests__/lib/soft-delete-filters.test.ts and the three page files
- FOUND: 89603af, 985ffe6
