---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 13
subsystem: alt-text
tags: [alt-text, dashboard, filter, pagination, tdd]
requires: [49-05, 49-09, 49-12]
provides:
  - query-aware pageHref (src/lib/pagination.ts)
  - QueueMissingButton (src/app/(dashboard)/dashboard/photos/queue-missing-button.tsx)
  - Photos dashboard filter nav (#alt-filter-nav), per-card review badges, filtered empty states
affects: [49-14]
key-files:
  created:
    - src/app/(dashboard)/dashboard/photos/queue-missing-button.tsx
    - src/__tests__/components/queue-missing-button.test.tsx
  modified:
    - src/lib/pagination.ts
    - src/__tests__/lib/pagination.test.ts
    - src/app/(dashboard)/dashboard/photos/page.tsx
    - src/__tests__/lib/dashboard-photos-page.test.tsx
key-decisions:
  - "Count scope: counts and filtered lists use NOT_DELETED (unpublished photos also need alt before publishing); for non-admins the three filtered views and their counts add uploadedById = actor.id; All photos stays unscoped"
  - "QueueMissingButton reads result.queued (flat ActionResult shape from 49-09), not result.data.queued as the plan text says"
  - "The page subtitle and totalPages use the filtered total, so a filtered view reads N photos with its own page count"
  - "Queue missing count prop is the missing count (admin scope is unscoped, so it matches what the action queues)"
requirements-completed: []
completed: 2026-12-18
---

# Phase 49 Plan 13: Photos dashboard alt-text review surface Summary

Photos dashboard now has the ?alt= filter nav with server counts, review badges only for users who can edit, an owner/admin Queue missing button, filtered empty states and filter-preserving pagination and redirects.

## Tasks

| Task | Commit | Notes |
|------|--------|-------|
| 1 | a69a988 | RED: 1 pagination test failed, queue-missing-button test file failed to load (module missing). GREEN: 38 tests across 3 files |
| 2 | 8f425af | RED: 18 tests failed (17 new, plus the 2 admin/member count-call-count tests updated from 1 to 4 calls). GREEN: 83 tests across 4 files |

## Gates

- lint --max-warnings=0: exit 0
- typecheck: exit 0
- full test: 127 files, 2094 tests, all passed
- Acceptance greps: `id="alt-filter-nav"` count 1, `requireRole(` count 1 in page.tsx

## Deviations from Plan

**1. [Rule 1 - Bug] queueMissingAltText result shape**
- The plan test text uses `{ ok: true, data: { queued } }`; the real action (49-09) returns `{ ok: true, queued }`. Component and tests use `result.queued`.
- Commit: a69a988

**2. Replaced expectation (I-7):** the admin/member Trash test asserted `photo.count` called once; it now asserts 4 calls (total plus three alt counts, still no Trash count). Written first and shown RED before the page change.

## Known Stubs

None.

## Threat Flags

None. T-49-48 (parseAltFilter whitelist, constant where objects), T-49-49 (canEditPhoto badge gate, isAdminish Queue missing gate) are implemented and tested.

## Self-Check: PASSED
