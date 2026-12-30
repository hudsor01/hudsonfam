---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 08
subsystem: r2-storage
tags: [r2, orphan-sweep, cron, DATA-06, D-07, D-08]
requires: ["50-03"]
provides:
  - "purgePhotos retries a failed R2 cleanup once per run"
  - "daily purge cron runs sweepOrphans and reports counts"
affects: [cron purge-trash]
tech-stack:
  added: []
  patterns: ["sweep failure isolated from purge result"]
key-files:
  modified:
    - src/lib/trash.ts
    - src/__tests__/lib/trash.test.ts
    - src/app/api/cron/purge-trash/route.ts
    - src/__tests__/api/cron-purge-trash.test.ts
key-decisions:
  - "Retry is immediate and bounded (R2_CLEANUP_ATTEMPTS = 2); the guarded row delete still precedes any R2 call"
  - "Cron response and log carry { scanned, candidates, deleted, failed, complete, aborted } only; failure gives sweep null and logs { code }"
requirements-completed: [DATA-06]
duration: 10min
completed: 2026-12-20
---

# Phase 50 Plan 08: Purge retry and cron sweep wiring Summary

A transient R2 failure during purge is retried once in the same run, and the daily cron now runs the orphan sweep after the purge, returning its counts next to purged/failed/remaining without ever letting a sweep error hide the purge result.

## Commits
- a2b63a3: in-run retry of deleteImageFiles in purgePhotos (D-08)
- a3486ac: sweep wired into the cron route (D-07)

## Proofs (mocks only)
- Reject-then-resolve: two calls, failed 0, no console.error. Two rejections: two calls, failed 1, id-only log, no key; processing continues. Count 0 (restored): no R2 call, no retry. Row delete precedes the first attempt.
- Cron: sweep runs once after the purge with the adapter and no options, also when purged is 0; sweep rejection gives 200 with purge counts and `sweep: null`, logs `{ code }` only; unauthorized and fail-closed cases never call sweepOrphans or createR2SweepIO; a sweep result carrying keys never leaks into the response or logs.
- Full hermetic suite (2283 tests), typecheck and lint pass. vercel.json unchanged; no dryRun in the route.

## Deviations from Plan
None. Nothing was run against live R2, the database or the production cron.

## Self-Check: PASSED
