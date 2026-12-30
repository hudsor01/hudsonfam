---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 03
subsystem: r2-storage
tags: [r2, orphan-sweep, DATA-06, D-07]
requires: []
provides:
  - "sweepOrphans core with injected SweepIO"
  - "createR2SweepIO R2/Prisma adapter"
  - "parseSweepKey, missingSweepEnv, SWEEP_* constants"
affects: [cron purge-trash (50-08), sweep dry-run script (50-10)]
tech-stack:
  added: []
  patterns: ["dependency-injected IO for a destructive batch job (RegenIO analog)"]
key-files:
  created:
    - src/lib/r2-sweep.ts
    - src/__tests__/lib/r2-sweep.test.ts
  modified:
    - src/__tests__/lib/server-only-guard.test.ts
    - src/__tests__/lib/soft-delete-filters.test.ts
key-decisions:
  - "Safety age 48 h; 20 pages of 1000 per prefix; 1000 deletes per run; orphan ratio abort above 0.5"
  - "Trashed Photo rows protect their objects: existence and key lookups carry no soft-delete filter"
  - "Only Photo stores R2 keys (originalPath, thumbnailPath); no other table has key columns and the memorial is a Collection of Photo rows"
requirements-completed: [DATA-06]
duration: 20min
completed: 2026-12-20
---

# Phase 50 Plan 03: R2 orphan sweep core Summary

Tested, injectable R2 orphan sweep: deletes an object only when its key parses, no Photo row (trashed included) has that id or key, and it is older than 48 h; aborts with zero deletions on any scan or database error, an empty Photo table, or an orphan ratio above one half.

## Constants
`SWEEP_MIN_AGE_MS` 48 h, `SWEEP_PAGE_SIZE` 1000, `SWEEP_MAX_PAGES` 20 per prefix, `SWEEP_MAX_DELETES` 1000 per run, `SWEEP_MAX_ORPHAN_RATIO` 0.5. Deletes run in chunks of at most 1000 keys.

## Verified finding
Only `Photo` stores R2 keys. Collection, CollectionPhoto, InviteToken, User, Session, Account, Verification and RateLimit have no key columns. Photo rows are matched by id (legacy `/data/...` rows included) and by stored key.

## Safety proofs (tests)
Young and undated objects, trashed-but-present rows, key-referenced objects, unparseable and out-of-prefix keys, pagination with ContinuationToken and the page cap, delete cap, partial and rejected DeleteObjects, list/DB failures (including mid-scan) with zero deletes, no_photos and orphan_ratio aborts, dry run, and no key or id in the result or console. Adapter tests run against the real SDK command classes and an end-to-end two-page case.

## Commits
- 020cdf9: sweep core, adapter, tests, guard-test registration

## Deviations from Plan
- Tasks 1 and 2 share one file and one test file, so they were committed together as one commit rather than two.
- `referencedKeys` selects `originalPath`/`thumbnailPath` and returns the intersection with the requested keys, so only keys actually requested are reported.
- `prisma` is a default export in this repo; imported as `import prisma from "@/lib/prisma"`.

Not wired anywhere yet (50-08 cron, 50-10 dry-run script). Nothing was run against live R2 or the database. Full suite (2275 tests), typecheck and lint pass.

## Self-Check: PASSED
