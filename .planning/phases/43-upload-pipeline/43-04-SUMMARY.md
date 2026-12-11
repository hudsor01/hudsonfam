---
phase: 43-upload-pipeline
plan: 04
subsystem: upload
tags: [atomicity, r2, prisma, server-actions, tdd]
requires: [43-03]
provides:
  - Atomic photo upload (nested create, compensating R2 delete, decode error mapping)
  - DB-first deletePhoto with best-effort R2 cleanup
  - FK-safe updateCollection cover write (P2003 -> COVER_NOT_IN_COLLECTION)
affects: [43-05, 43-06]
key-files:
  modified:
    - src/app/api/photos/route.ts
    - src/lib/dashboard-actions.ts
    - src/lib/collection-actions.ts
    - src/__tests__/api/photos-upload-authz.test.ts
    - src/__tests__/api/photos-upload-validation.test.ts
    - src/__tests__/api/photos-upload-limits.test.ts
    - src/__tests__/lib/dashboard-actions.test.ts
    - src/__tests__/lib/collection-actions.test.ts
  created:
    - src/__tests__/api/photos-upload-atomic.test.ts
decisions:
  - "sortOrder is computed before the nested create; Photo+CollectionPhoto is one prisma.photo.create"
  - "deletePhoto: DB row is the commit point; R2 failures are logged, never thrown"
metrics:
  tests_full_suite: 828
  completed: 2026-12-11
---

# Phase 43 Plan 04: Atomic upload and delete Summary

POST /api/photos writes Photo and CollectionPhoto in one nested create and deletes the just-written R2 objects if that write fails; deletePhoto removes the DB row first and cleans R2 best-effort; updateCollection maps a P2003 cover FK violation to COVER_NOT_IN_COLLECTION.

## Commits
- afefa5a fix(43-04): atomic photo upload with compensating R2 delete (UPL-05)
- 3299cd8 fix(43-04): DB-first photo delete with best-effort R2 cleanup; FK-safe cover update (UPL-05)

## Verification
- `bun run test`: 52 files, 828 tests passed
- `bun run lint`: clean
- `bun run typecheck`: clean

## Deviations from Plan
None. The plan said "13 authz cases"; the file actually has 16 tests (it.each expands), all pass. The tests and implementation were written together (RED not observed separately).

## Known Stubs
None.

## Notes
UPL-05 left Pending in REQUIREMENTS.md per instructions.

## Self-Check: PASSED
