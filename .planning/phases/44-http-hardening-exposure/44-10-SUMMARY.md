---
phase: 44-http-hardening-exposure
plan: 10
subsystem: authz
tags: [authz, requireRole, zod, typed-errors, contracts]
requires: ["44-09"]
provides:
  - per-page requireRole on every dashboard page
  - shared server zod primitives and TEXT_LIMITS (client-safe)
  - FIELD_TOO_LONG / SLUG_TAKEN codes and copy for every action error code
affects: [44-11, 44-12]
key-files:
  created:
    - src/__tests__/lib/dashboard-auth-checks.test.ts
  modified:
    - src/app/(dashboard)/dashboard/page.tsx
    - src/app/(dashboard)/dashboard/photos/albums/new/page.tsx
    - src/lib/schemas.ts
    - src/lib/action-result.ts
    - src/lib/upload-constants.ts
    - src/__tests__/lib/schemas.test.ts
    - src/__tests__/lib/action-result.test.ts
    - src/__tests__/lib/image-sniff.test.ts
    - src/__tests__/components/collection-form.test.tsx
    - src/__tests__/components/member-actions.test.tsx
    - src/__tests__/components/photo-actions.test.tsx
    - src/__tests__/components/sortable-photo-grid.test.tsx
decisions:
  - "Followed plan interfaces exactly; copy matches UI-SPEC byte-for-byte."
metrics:
  completed: 2026-12-12
  tasks: 2
  files: 13
requirements: [AUTHZ-07]
---

# Phase 44 Plan 10: AUTHZ-07 foundation Summary

Dashboard overview and new-collection pages now run their own `requireRole` after `connection()`, and the shared zod primitives, `TEXT_LIMITS`, new error codes and UI-SPEC copy are in place for plans 44-11/44-12.

## Commits

- bd184e8: fix(44-10): dashboard pages run their own role check (AUTHZ-07)
- 7d772ce: feat(44-10): server zod primitives and typed-error copy (AUTHZ-07)

## Deviations from Plan

1. **[Rule 3 - Blocking] Existing tests adapted to new contracts** (no component source changed):
   - `collection-form.test.tsx`: mocked `next/server` and `@/lib/session`; await the now-async `NewCollectionPage()`.
   - `photo-actions.test.tsx`: NOT_FOUND delete now toasts the NOT_FOUND copy (was "Failed to delete").
   - `sortable-photo-grid.test.tsx`: NOT_FOUND removal now toasts the NOT_FOUND copy (was "Failed to remove photo").
   - `member-actions.test.tsx`: "uncopied code" case now uses an unknown code (`SOMETHING_ELSE`) since NOT_FOUND has copy.
   - `image-sniff.test.ts`: UPLOAD_COPY equality includes `invalidFields`.
2. TDD RED not run separately for Task 1 (test and fix written before first run); green afterward. Task 2 tests were updated before the implementation, with the first full run showing the expected failures.

## Verification

Full vitest green (all files), tsc clean, eslint clean. `next build` not run.

## Self-Check: PASSED
