---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 09
subsystem: alt-text
tags: [alt-text, server-actions, permissions, review-state, tdd]
requires: [49-02, 49-03, 49-04]
provides:
  - AltState, AltFilter, ALT_FILTERS, altReviewState, altLastAttemptFailed, parseAltFilter, altFilterWhere, ALT_REVIEW_SELECT, toAltReviewPhoto, AltReviewPhoto (src/lib/alt-text-state.ts, client-safe)
  - altTextReviewSchema, altTextReviewFormSchema, AltTextReviewFormValues (src/lib/schemas.ts)
  - reviewAltText, retryAltText, queueMissingAltText server actions (src/lib/photo-alt-actions.ts)
affects: [49-12, 49-13]
key-files:
  created:
    - src/lib/alt-text-state.ts
    - src/__tests__/lib/alt-text-state.test.ts
    - src/lib/photo-alt-actions.ts
    - src/__tests__/lib/photo-alt-actions.test.ts
  modified:
    - src/lib/schemas.ts
    - src/__tests__/lib/schemas.test.ts
    - src/__tests__/lib/cache-tags.test.ts
    - src/__tests__/lib/server-only-guard.test.ts
key-decisions:
  - "queueMissingAltText returns the flat ActionResult shape { ok: true, queued } (actionOk spreads its data), not the plan's { ok: true, data: { queued } }. 49-12 and 49-13 must read result.queued."
  - "Admins and the owner skip the ownership lookup; the guarded updateMany (NOT_DELETED) still returns NOT_FOUND for trashed or missing photos"
  - "Retry and queue-missing revalidate only /dashboard/photos and never call updateTag; review expires PUBLIC_PHOTOS_TAG and the four public surfaces"
requirements-completed: []
duration: ~10 min
completed: 2026-12-18
---

# Phase 49 Plan 09: Alt-text review state and actions Summary

One shared review-state model (badge, filters, projection without dates) plus the three authorized server actions the dashboard calls: review/accept, try again, and owner/admin bulk queue.

## Tasks

| Task | Commit | Notes |
|------|--------|-------|
| 1 | 956a763 | state module and schemas; RED run failed 7 tests (missing module and missing schema exports) |
| 2 | 03055ae | actions and guard updates; RED run failed on the missing `@/lib/photo-alt-actions` module (no tests ran) |

## Gates

- lint --max-warnings=0: exit 0
- typecheck: exit 0
- full test: 122 files, 2021 tests, all passed

## Deviations from Plan

**1. [Rule 1 - Bug] queueMissingAltText result shape**
- **Found during:** Task 2 GREEN run (3 failing tests)
- **Issue:** The plan specified `{ ok: true, data: { queued } }`, but `actionOk(data)` in `src/lib/action-result.ts` spreads its argument, giving `{ ok: true, queued }`.
- **Fix:** Kept the repo contract; tests assert `{ ok: true, queued: n }`. Downstream plans read `result.queued`.
- **Commit:** 03055ae

**2. Guard placement:** `photo-alt-actions.ts` is a "use server" module with no existing list, so only cache-tags (writers and shared-constant lists) was updated; `alt-text-state.ts` was added to CLIENT_SAFE_MODULES.

## Known Stubs

None.

## Threat Flags

None. Mitigations T-49-30..T-49-34 are implemented and covered by tests.

## Self-Check: PASSED
