---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 09
subsystem: collections
tags: [reorder, action-result, AUTHZ-07, 44-IN-06]
requires: ["50-01", "50-02"]
provides:
  - "PHOTO_ID_LIST_MAX constant"
  - "TOO_MANY_TO_REORDER action error code and copy"
affects: [src/lib/schemas.ts, src/lib/action-result.ts, src/lib/collection-actions.ts]
key-files:
  modified:
    - src/lib/schemas.ts
    - src/lib/action-result.ts
    - src/lib/collection-actions.ts
    - src/__tests__/lib/schemas.test.ts
    - src/__tests__/lib/action-result.test.ts
    - src/__tests__/lib/collection-actions.test.ts
key-decisions:
  - "Copy keeps the literal 2,000 (importing the constant would create a schemas/action-result import cycle); a test pins it to PHOTO_ID_LIST_MAX"
requirements-completed: [AUTHZ-07]
duration: 5min
completed: 2026-12-20
---

# Phase 50 Plan 09: Honest copy for oversized reorders Summary

Reordering more than 2,000 photo ids now returns `TOO_MANY_TO_REORDER` with copy that names the limit, instead of INVALID_INPUT and "Refresh the page". The bound itself is unchanged.

## Commits
- feat(50-09): TOO_MANY_TO_REORDER code, copy, action check and tests (single task commit)

## Verification
Full hermetic suite, `bun run typecheck` and `bun run lint` pass. The check runs after `requireRole` and before any DB read; tests cover over-bound, at-bound, and requireRole-first.

## Deviations from Plan
None - plan executed exactly as written.

## Known Stubs
None.

## Self-Check: PASSED
