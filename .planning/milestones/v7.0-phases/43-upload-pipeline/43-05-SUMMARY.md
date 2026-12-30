---
phase: 43-upload-pipeline
plan: 05
subsystem: database
tags: [prisma, migration, fk, docs]
requires: [43-04]
provides:
  - Collection.coverPhoto relation (onDelete SetNull) in schema.prisma
  - Unapplied migration 20261211120000_cover_photo_fk_upload_index (2 indexes + FK)
  - Static guard test pinning schema and exact SQL
  - D-06 takenAt rule documented; WR-04 closed; ROADMAP aligned with D-01
affects: [43-06]
key-files:
  created:
    - prisma/migrations/20261211120000_cover_photo_fk_upload_index/migration.sql
    - src/__tests__/lib/cover-photo-fk.test.ts
  modified:
    - prisma/schema.prisma
    - .planning/PROJECT.md
    - .planning/STATE.md
    - .planning/ROADMAP.md
decisions:
  - "Migration is hand-authored and NOT applied; owner applies in 43-06 after the dangling-cover pre-check"
metrics:
  tests_full_suite: 833
  completed: 2026-12-11
---

# Phase 43 Plan 05: Cover photo FK migration and docs Summary

Schema now declares Collection.coverPhoto -> Photo with ON DELETE SET NULL plus Photo(uploadedById, createdAt) and Collection(coverPhotoId) indexes; the migration SQL is authored but unapplied, and docs record the D-06 takenAt rule.

## Commits
- 9fe037c feat(43-05): coverPhotoId FK (SetNull) + upload-count index migration, unapplied (UPL-05)
- bf64966 docs(43-05): document takenAt wall-clock rule, close WR-04, align ROADMAP with D-01

## Verification
- `npx prisma validate`: valid
- `npx prisma generate`: client regenerated (7.10.1)
- `bun run test`: 53 files, 833 tests passed
- `bun run lint`: clean
- `bun run typecheck`: clean
- No `prisma migrate` subcommand and no `prisma db push` was run; no database was queried.

## Deviations from Plan
None. The static test and schema/migration were written together (RED not observed separately). The .planning files had no other uncommitted hunks, so plain `git add` was used.

## Known Stubs
None.

## Notes
UPL-05 / UPL-04 left Pending in REQUIREMENTS.md per instructions.

## Self-Check: PASSED
