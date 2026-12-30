---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 01
subsystem: collections
tags: [prisma, transactions, album-cover, publish]
requires: []
provides:
  - Cover clearing on membership end (WR-02 write side)
  - Guarded in-transaction publish (DATA-01)
  - Membership-checked public album cover (WR-02 read side)
affects: [src/lib/collection-actions.ts, src/lib/photo-queries.ts]
key-files:
  modified:
    - src/lib/collection-actions.ts
    - src/lib/photo-queries.ts
    - src/__tests__/lib/collection-actions.test.ts
    - src/__tests__/lib/photo-queries.test.ts
key-decisions:
  - "PhotoUnavailableError is module-local and unexported (use server module)"
  - "Publish runs right after the Collection FOR UPDATE lock so the Photo row lock is taken early"
requirements-completed: [DATA-01, SEC-03]
duration: 15min
completed: 2026-12-20
---

# Phase 50 Plan 01: Album cover integrity and transactional publish Summary

Album covers are cleared in the same transaction that ends a membership, the publish moves into the membership transaction with a deletedAt-null guard, and public album cards only use a cover that is published, live and a member of that album.

## Commits
- f9e450a: collection-actions write side (D-01, D-06) and tests
- 0441ce0: getPublicAlbumCards membership check (D-02) and tests

## Verification
- collection-actions, photo-queries, soft-delete-filters: 218 tests pass
- `bun run typecheck` and `bun run lint` clean

## CollectionPhoto deletion-path audit
`grep "collectionPhoto.delete|deleteMany"` outside tests lists only two sites, both in `src/lib/collection-actions.ts`: the album-exclusivity `deleteMany` in addPhotoToCollection and the `delete` in removePhotoFromCollection. Both now clear a matching cover in the same transaction. deleteCollection removes the album itself (no stale cover remains), photo purge relies on the FK `onDelete: SetNull`, and a trashed photo stays a member (handled read-side by D-02).

## Deviations from Plan
- [Rule 3 - Blocking] Added a file-level `beforeEach` in collection-actions.test.ts (passthrough transaction, `photo.updateMany` count 1, `collection.updateMany` count 0) because many existing describes call the actions that now run inside a transaction. The AUTHZ-07 P2003/P2025 test now rejects `photo.updateMany` instead of `photo.update`, since the publish moved there.

D-03: no data migration, no SQL run.

## Known Stubs
None.

## Self-Check: PASSED
