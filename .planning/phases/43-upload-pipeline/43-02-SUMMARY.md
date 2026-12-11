---
phase: 43-upload-pipeline
plan: 02
subsystem: upload
tags: [upload, route-handler, validation, rate-limit, tdd]
requires: [43-01]
provides:
  - Hardened POST /api/photos (precheck, 4 MiB cap, magic-byte sniff, burst/daily limits, takenAt field)
affects: [43-08, 43-09]
key-files:
  modified:
    - src/app/api/photos/route.ts
    - src/__tests__/api/photos-upload-authz.test.ts
    - src/__tests__/production-bugs.test.ts
  created:
    - src/__tests__/api/photos-upload-validation.test.ts
    - src/__tests__/api/photos-upload-limits.test.ts
decisions:
  - "Content-Length precheck is header-only and sits before formData(); tolerates request stubs without headers"
  - "Declared MIME type is never consulted; bytes decide (HEIC/SVG rejected with the unreadable copy)"
  - "Limits run after collection/Featured checks and before the buffer read; 429 body carries code"
metrics:
  tests_full_suite: 809
  completed: 2026-12-11
---

# Phase 43 Plan 02: Route hardening Summary

POST /api/photos now returns JSON 413 for oversize (header precheck and 4 MiB file cap), 400 for non-image bytes by magic-byte sniff, 429 with `code` and Retry-After for burst/daily limits, and stores takenAt from the validated form field.

## Commits
- 7c055f7 feat(43-02): upload size precheck, magic-byte validation, takenAt field (UPL-01, UPL-02, UPL-04)
- d0934e5 feat(43-02): per-user upload burst and daily limits on POST /api/photos (UPL-03)

## Verification
- `bun run test`: 51 files, 809 tests passed
- `bun run lint`: clean
- `bun run typecheck`: clean
- Authz suite: 13 tests still pass; check order 401 -> 403 -> 404/403 -> 409 -> limits -> body asserted.

## Deviations from Plan
None. The TDD RED run was not observed separately for the route tests (route and tests were written in the same step, then run green). `prisma` passed to `checkUploadLimits` typechecked without widening.

## Known Stubs
None.

## Notes
UPL-01..04 left Pending in REQUIREMENTS.md per instructions (phase verification marks them).

## Self-Check: PASSED
Files exist; commits 7c055f7 and d0934e5 exist. Owner's .gitignore, CLAUDE.md, package.json untouched.
