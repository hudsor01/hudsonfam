---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 06
subsystem: upload-and-auth-hygiene
tags: [IN-04, IN-05, IN-07, D-14, D-15, D-17, D-18, D-20]
requires: []
provides:
  - "upload title truncated to TEXT_LIMITS.title client-side, surrogate-safe"
  - "accurate upload route order comment"
  - "invite finalize failure logs errorSummary(err)"
  - "version-free Better Auth comments; ALT_REVIEW_SELECT removed"
key-files:
  modified:
    - src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx
    - src/app/api/photos/route.ts
    - src/lib/auth-hooks.ts
    - src/lib/alt-text-state.ts
    - src/__tests__/components/upload-form.test.tsx
    - src/__tests__/lib/auth-hooks.test.ts
    - src/__tests__/lib/alt-text-state.test.ts
key-decisions:
  - "Server title max(255) unchanged; client truncation is UX only"
requirements-completed: [AUTHZ-07, AUTHZ-08]
duration: 10min
completed: 2026-12-20
---

# Phase 50 Plan 06: Upload title, log sanitizing, dead export Summary

Filenames over 255 characters now upload with a title cut to 255 code units (a trailing high surrogate is dropped), the photos route comment states the real check order (comment-only diff), the invite-finalize log carries `errorSummary(err)` instead of the raw Prisma error, auth-hooks comments no longer name a Better Auth patch version, and `ALT_REVIEW_SELECT` is deleted.

## Commits
- 8a65b08 fix(50-06): truncate long upload titles and correct route order comment
- f46bf98 fix(50-06): sanitize invite finalize log, drop version comments and dead export

## Verification
- vitest (upload-form, photos-upload-validation, auth-hooks, alt-text-state, auth-oauth-proxy): 198 pass, including the 300-char and surrogate-boundary tests, the plain-object log assertion, and the "not exported" test.
- `bun run typecheck` and `bun run lint` (max-warnings=0) clean.
- `grep -rn ALT_REVIEW_SELECT src scripts` matches only the negative test.

## Deviations from Plan
None - plan executed exactly as written.

## Self-Check: PASSED
