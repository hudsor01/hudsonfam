---
status: partial
phase: 50-v7-0-audit-tech-debt-cleanup
source: [50-VERIFICATION.md]
started: 2026-12-20T00:00:00Z
updated: 2026-12-20T20:30:00Z
---

## Current Test

2. First production cron run after merge (awaiting the next daily run)

## Tests

### 1. Album lock order on real Postgres (WR-01)
On a Neon branch: run add and remove of the same photo concurrently, and two concurrent adds into albums where one album's cover is that photo.
expected: no deadlock; if Postgres aborts one side, the action returns CONCURRENT_CHANGE ("didn't go through, try again") and nothing is half-written.
result: pass (2026-12-20). Throwaway Neon branch copied from production, deleted after the run. The real transaction bodies ran through the generated Prisma client and adapter-pg with gated interleaving, old lock order as the control:
- Old order: both scenarios deadlocked (Postgres aborted one side, Prisma P2034, mapped to CONCURRENT_CHANGE); the surviving side committed a consistent state.
- New order: remove + move, and two concurrent adds, both committed with no deadlock. Final state: the photo is a member of exactly one album and no album keeps it as a stale cover.

### 2. First production cron run after merge
Next daily /api/cron/purge-trash run on the production deployment (Vercel logs).
expected: 200 with sweep.dryRun false, aborted null, failed 0, deleted 0 (the 50-10 dry run found 0 candidates); no error-level sweep lines; no object keys in logs.
result: [pending]

### 3. Rotated sweep start against real R2 (IN-01)
Only reachable past about 20,000 originals or 10,000 derived photos (57 objects today).
expected: rotation changes which keys a run examines, never deletion safety; record as not reachable at current size.
result: skipped (not reachable: 57 objects today; the rotation activates past about 20,000 originals or 10,000 derived photos). Deletion guards are unchanged and unit-tested.

## Summary

total: 3
passed: 1
issues: 0
pending: 1
skipped: 1
blocked: 0

## Gaps
