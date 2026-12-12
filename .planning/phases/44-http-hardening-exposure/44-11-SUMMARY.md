---
phase: 44-http-hardening-exposure
plan: 11
subsystem: authz
tags: [server-actions, zod, typed-errors, prisma-errors]
requires: ["44-10"]
provides:
  - prismaErrorCode helper (P2002/P2003/P2025)
  - zod-validated collection and dashboard server actions with typed codes
  - shared ACTION_FALLBACK_MESSAGE on all dashboard action toasts
affects: [44-12]
key-files:
  created:
    - src/lib/prisma-errors.ts
    - src/__tests__/lib/prisma-errors.test.ts
  modified:
    - src/lib/collection-actions.ts
    - src/lib/dashboard-actions.ts
    - src/__tests__/lib/collection-actions.test.ts
    - src/__tests__/lib/dashboard-actions.test.ts
    - src/app/(dashboard)/dashboard/memorial/media/photo-library-picker.tsx
    - src/app/(dashboard)/dashboard/photos/photo-actions.tsx
    - src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx
    - src/app/(dashboard)/dashboard/photos/albums/[id]/delete-collection-button.tsx
    - src/components/dashboard/sortable-photo-grid.tsx
    - src/app/(dashboard)/dashboard/members/member-actions.tsx
    - src/app/(dashboard)/dashboard/members/invite-form.tsx
    - src/__tests__/components/photo-actions.test.tsx
    - src/__tests__/components/collection-form.test.tsx
    - src/__tests__/components/sortable-photo-grid.test.tsx
    - src/__tests__/components/member-actions.test.tsx
decisions:
  - "requireRole first, then zod safeParse; bad shape returns INVALID_INPUT, never throws."
  - "Only P2002/P2003/P2025 are mapped; any other Prisma error rethrows."
  - "deleteInvite now returns ActionResult (no client caller exists today)."
metrics:
  completed: 2026-12-12
  tasks: 3
  files: 17
requirements: [AUTHZ-07]
---

# Phase 44 Plan 11: Server zod and typed errors for collection/dashboard actions Summary

Every collection and dashboard server action now validates its arguments with zod after `requireRole` and returns typed codes (INVALID_INPUT, NOT_FOUND, FIELD_TOO_LONG, TITLE_REQUIRED, SLUG_TAKEN) for expected Prisma failures; seven client call sites use the UI-SPEC shared fallback.

## Commits

- 03ae526: feat(44-11): zod-validated collection actions with typed Prisma errors (AUTHZ-07)
- ca4e1eb: feat(44-11): dashboard collection toasts use UI-SPEC error copy (AUTHZ-07)
- 3dcfc21: feat(44-11): zod-validated dashboard actions; deleteInvite returns ActionResult (AUTHZ-07)

## Verification

Full vitest: 68 files, 1128 tests passed. tsc clean. eslint (src, scripts) clean. `next build` not run.
Acceptance greps: `safeParse` in collection-actions.ts = 15; `prismaErrorCode` in dashboard-actions.ts = 6.

## Max-length SELECT (read-only data check)

NOT RUN. The Neon MCP `run_sql` tool was not exposed in this executor environment (`mcp__neon__run_sql` and `mcp__Neon__run_sql` both returned "No such tool available"). No numbers were obtained for `max(length(title))`, `max(length(description))` on "Collection" or `max(length(banReason))` on "user". TEXT_LIMITS were left as set in 44-10 (255/2000/500). The caps only gate new writes, so existing longer rows would still read fine, but the owner should run the three SELECTs and confirm values are within the caps.

## Deviations from Plan

1. **[Environment] Max-length check not performed** (see above); flagged for follow-up rather than blocking, since the caps are validation-only and 44-10 already fixed them.
2. **[Rule 1 - Bug] Existing test adjusted:** "rethrows non-FK errors" in collection-actions.test.ts used code P2025, which now maps to NOT_FOUND; changed to unmapped P1001 to keep the rethrow assertion.
3. Tests were written together with the implementation in each task (no separate RED run); first full run was green after implementation.
4. A BSD sed misuse mid-task briefly broke member-actions/invite-form identifiers; caught by tsc before commit and corrected.

## Known Stubs

None.

## Self-Check: PASSED
