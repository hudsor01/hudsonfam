---
phase: 47-correctness-data-integrity
plan: 06
subsystem: photos-data
tags: [sortOrder, collections, upload, dnd, soft-delete]
requires:
  - "47-03 (src/lib/soft-delete.ts NOT_DELETED, passthroughTransaction mock)"
  - "47-05 (soft-delete-filters scan with 47-06 allowlist deadlines)"
provides:
  - "src/lib/sort-order.ts: nextSortOrder(max) and mergeOrder(current, supplied)"
  - "every collection write (add, upload, reorder) runs in an interactive transaction whose first statement locks the Collection row"
  - "max(sortOrder)+1 over all members on add and upload; slot-preserving reorder that rewrites 0..n-1"
  - "D-21 Featured cap on the non-trashed count in the actions and the upload route"
  - "trashed photos rejected by addPhotoToCollection, setPhotoPublished and the updateCollection cover check"
  - "SortablePhotoGrid render-time sync to server props (focus survives)"
affects: [47-09, 47-11, 47-16, 47-21]
tech-stack:
  added: []
  patterns:
    - "Row lock: `await tx.$queryRaw\\`SELECT 1 FROM \"Collection\" WHERE \"id\" = ${collectionId} FOR UPDATE\\`` as the first statement of the interactive transaction (bound parameter, never queryRawUnsafe)"
    - "React store-previous-props sync (`serverKey`/`prevKey`) in place of a key remount"
key-files:
  created:
    - src/lib/sort-order.ts
    - src/__tests__/lib/sort-order.test.ts
  modified:
    - src/lib/collection-actions.ts
    - src/__tests__/lib/collection-actions.test.ts
    - src/app/api/photos/route.ts
    - src/__tests__/api/photos-upload-atomic.test.ts
    - src/__tests__/api/photos-upload-authz.test.ts
    - src/__tests__/api/photos-upload-limits.test.ts
    - src/__tests__/api/photos-upload-validation.test.ts
    - src/__tests__/lib/soft-delete-filters.test.ts
    - src/components/dashboard/sortable-photo-grid.tsx
    - src/__tests__/components/sortable-photo-grid.test.tsx
decisions:
  - "addPhotoToCollection loads the photo for every role (NOT_FOUND when missing or trashed); the member-only ownership rule on albums is unchanged, admins and the owner still file any live photo"
  - "reorderCollectionPhoto validates outside the lock (distinct, non-trashed members, merge succeeds) and recomputes the merge from the members re-read under the lock; a supplied member removed in between returns NOT_FOUND"
  - "The upload create always runs in an interactive transaction; the lock and the max read happen only when a collectionId is set"
  - "updateCollection rejects a trashed cover through a filtered findUnique (`photo: NOT_DELETED` next to the compound unique key) with COVER_NOT_IN_COLLECTION"
metrics:
  duration: 9min
  completed: 2026-12-14
  tasks: 3
  files: 12
---

# Phase 47 Plan 06: sortOrder collisions fixed; slot-preserving reorder; grid follows the server Summary

Adding a photo to an album or surface, and uploading into a collection, now gives the new member `max(sortOrder)+1` over every member, trashed ones included. The value is read inside an interactive transaction that first locks the Collection row with `SELECT ... FOR UPDATE`. Removals, restores and concurrent adds can no longer produce a duplicate position. Reordering keeps trashed members in their slots and rewrites positions to 0..n-1, which also clears legacy ties. The Featured cap counts only non-trashed members in both the action and the upload route (D-21). A trashed photo cannot be added to a collection, published or unpublished, or set as a cover. The sortable grid now shows the server order after `router.refresh()` without remounting, so keyboard focus stays on the drag handle (DATA-01).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | b8c02a7 | `fix(47-06): allocate sortOrder with max+1 in the transaction and preserve trashed slots on reorder` |
| 2 | 357af7a | `fix(47-06): upload assigns max+1 sortOrder and counts live Featured members` |
| 3 | de7eb31 | `fix(47-06): sortable grid follows server order after refresh` |

## What changed

**sort-order.ts (new)**
- `nextSortOrder(max)` returns `(max ?? -1) + 1`.
- `mergeOrder(current, supplied)`: the indexes in `current` held by supplied ids, in ascending order, get the supplied ids in supplied order. Every other index keeps its id. It throws on an unknown or duplicate supplied id.

**collection-actions.ts**
- `loadPhoto` selects `{ uploadedById, deletedAt }`. It replaces `loadPhotoOwner`.
- `addPhotoToCollection`:
  - It loads the photo for every role. A missing or trashed photo returns NOT_FOUND before any count, transaction or write.
  - The member ownership check on albums is unchanged.
  - The Featured cap is `count({ where: { collectionId, photo: NOT_DELETED } }) >= FEATURED_MAX`. It still runs before the transaction.
  - Album and surface adds both run in one `$transaction(async (tx) => ...)`. The steps are: the row lock, then `tx.collectionPhoto.aggregate({ where: { collectionId }, _max: { sortOrder: true } })`, then the album-only exclusivity `deleteMany`, then `create` at `nextSortOrder(_max.sortOrder)`.
  - The P2002/P2003/P2025 mapping is unchanged.
- `reorderCollectionPhoto`:
  - Duplicate ids return INVALID_INPUT.
  - `count({ where: { collectionId, photoId: { in }, photo: NOT_DELETED } })` must equal the list length.
  - It loads every member with `orderBy [sortOrder asc, id asc]`, and the merge must succeed.
  - Then one interactive transaction runs: the row lock, a re-read of the members, `mergeOrder`, and an `update` only for rows whose index differs from their sortOrder.
- `setPhotoPublished`:
  - On the member path, a trashed photo returns NOT_FOUND.
  - The write is `photo.updateMany({ where: { id, deletedAt: null } })`. A count of 0 returns NOT_FOUND.
- `updateCollection`: the cover membership lookup adds `photo: NOT_DELETED`, so a trashed member returns COVER_NOT_IN_COLLECTION.
- `revalidateSurfaces` is unchanged. Cache tags land in 47-11.

**api/photos/route.ts**
- The count-based sortOrder lookup that ran before `processImage` is gone.
- After `processImage`, the create runs in `prisma.$transaction(async (tx) => ...)`. When a collectionId is set, it takes the row lock, reads the aggregate max, then calls `tx.photo.create` with the nested membership at `nextSortOrder(max)`. Without a collectionId it only creates the photo.
- The existing catch is unchanged: it does the compensating `deleteImageFiles`, logs the orphan keys and returns the `UPLOAD_COPY.server` 500. A failed lock or failed read is now cleaned up the same way as a failed create. The UPL-05 comment is updated.
- The Featured cap count is `where: { collectionId, photo: NOT_DELETED }`.

**sortable-photo-grid.tsx**
- `serverKey = items.map(photoId:layout:caption).join("|")` and `[prevKey, setPrevKey]`. When the key changes during render, the grid calls `setPrevKey` and `setItems(initialItems)`.
- There is no key remount, and the props, markup and toasts are unchanged.

**soft-delete-filters.test.ts**: the two allowlist entries that named 47-06 are removed. Both files now contain `NOT_DELETED`, and only the `api/images` entry for 47-09 remains.

## Verification

| Gate | Result |
|------|--------|
| Baseline (end of 47-05) | 86 files / 1452 tests |
| Task 1 verify (sort-order + collection-actions) | 161/161 |
| Task 1 P-GATE | typecheck clean (after one test-only TS2345 fix in the new reorder test), lint clean, 87 files / 1485 tests |
| Task 2 verify (upload-atomic, upload-authz, soft-delete-filters) | 48/48 |
| Task 2 P-GATE | typecheck clean, lint clean, 87 files / 1487 tests |
| Task 3 verify (sortable-photo-grid) | 11/11 |
| Task 3 P-GATE | typecheck clean, lint clean, 87 files / 1491 tests |
| Final gate after this SUMMARY exists (the scan deadline is live) | typecheck clean, lint clean, 87 files / 1491 tests |

Acceptance greps:
- `collection-actions.ts`:
  - `collectionPhoto.count({ where: { collectionId } })`: 0
  - `_max: { sortOrder: true }`: 1
  - `FOR UPDATE`: 2
  - `queryRawUnsafe`: 0
  - `NOT_DELETED`: 5
- `api/photos/route.ts`:
  - the count pattern: 0
  - `aggregate`: 1
  - `FOR UPDATE`: 1
  - `queryRawUnsafe`: 0
- `soft-delete-filters.test.ts`: neither path appears (0 matches).
- `sortable-photo-grid.tsx`: `prevKey` 2. The `key={` count stayed at 3 before and after.

Mutation checks. Each change was made after the commit, then the committed file was restored with `git checkout -- <file>`, or from a scratch copy for the uncommitted grid. Never stash.
- Removing the lock line from `addPhotoToCollection` failed 3 tests: the lock order, the surface lock, and the failed-lock case.
- Dropping `photo: NOT_DELETED` from the Featured count failed 2 tests: the 409 where-clause and the D-21 9-rows/1-trashed case.
- Removing the grid sync block failed 3 tests: the new order, focus, and the caption/layout sync.
- Replacing the sync with RESEARCH Pattern 6's key remount failed the focus-survives test only.

## Deviations from Plan

**1. [Orchestrator addition] updateCollection rejects a trashed cover**
- **Issue:** `updateCollection` only checked membership, so a trashed member could become an album cover.
- **Fix:** the membership `findUnique` adds `photo: NOT_DELETED` next to the compound unique key, and a miss returns the existing `COVER_NOT_IN_COLLECTION`. A new test makes the mock return a row only without the filter. It asserts the filtered call, the error and no `collection.update`. The existing cover test now expects the filtered where.
- **Files:** src/lib/collection-actions.ts, src/__tests__/lib/collection-actions.test.ts
- **Commit:** b8c02a7

**2. [Orchestrator addition] 47-06 allowlist entries removed**
- Both entries are deleted as the plan's Task 2 says, and the orchestrator also required it. The scan passes with both files filtered: addPhotoToCollection rejects trashed photos, the Featured caps count live members, reorder validates live members, setPhotoPublished guards on `deletedAt: null`, and the upload cap counts live members.
- **Commit:** 357af7a

**3. [Rule 3 - Blocking] Two more upload test suites set up the transaction mock**
- **Found during:** Task 2
- **Issue:** the plan names only the atomic and authz upload tests. `photos-upload-limits.test.ts` and `photos-upload-validation.test.ts` also reach `photo.create` on success paths. Once the create moved into `prisma.$transaction(callback)`, the bare `$transaction` mock returned undefined, and 10 tests failed.
- **Fix:** both `beforeEach` blocks now call `prismaMock.$transaction.mockReset(); passthroughTransaction();`. Their assertions are unchanged.
- **Files:** src/__tests__/api/photos-upload-limits.test.ts, src/__tests__/api/photos-upload-validation.test.ts
- **Commit:** 357af7a

**4. [Plan intent] Admin add-to-album now looks up the photo**
- The plan says "always load the photo (all roles)". The old test `admin on any album succeeds without a photo ownership lookup` now asserts a single lookup and success on another user's photo. The admin authorization is unchanged: there is no ownership rule for admins.

**5. [Test approach] Optimistic-state case uses a pending removal**
- dnd-kit keyboard reordering cannot run under happy-dom: there are no layout rects, so the keyboard coordinate getter never moves. The "same items in a new array keep local state" case makes the optimistic change with a removal that never resolves. The intent is the same: a refresh whose content is unchanged does not reset local state.

## Test flakes

None. Every `bun run test` run in this plan exited 0. Each full run's output was captured to the session scratchpad. The intermittent exit 1 that 47-05 reported did not happen again.

## Known Stubs

None.

## Threat Flags

None. These are mitigated as planned:
- T-47-21: ids must be distinct, non-trashed members, else INVALID_INPUT. Positions are computed on the server.
- T-47-22: the Collection row lock is the first statement on add, upload and reorder, with a bound parameter. Tests assert the call order and the SQL text.
- T-47-23: NOT_FOUND for trashed photos on every role path, plus the guarded `updateMany`.
- T-47-24: the D-21 cap in the action and the route, with the authz order unchanged.

## Self-Check: PASSED

- FOUND: src/lib/sort-order.ts, src/__tests__/lib/sort-order.test.ts, src/lib/collection-actions.ts, src/app/api/photos/route.ts, src/components/dashboard/sortable-photo-grid.tsx
- FOUND: b8c02a7, 357af7a, de7eb31
- Final gate with this SUMMARY present: typecheck clean, lint clean, 87 files / 1491 tests, exit 0
