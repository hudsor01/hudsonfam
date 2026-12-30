---
phase: 45-account-lifecycle-email
plan: 06
subsystem: auth
tags: [auth, ui, password-reset, errors]
requires: ["45-03", "45-05"]
provides:
  - "/login branded error/success notices and unverified resend branch"
  - "Honest non-enumerating /forgot"
  - "/reset expired state with mapped errors"
affects: []
tech-stack:
  added: []
  patterns: ["Pages render only AUTH_COPY; raw Better Auth messages never rendered"]
key-files:
  created:
    - src/__tests__/components/forgot-page.test.tsx
    - src/__tests__/components/reset-page.test.tsx
  modified:
    - "src/app/(auth)/login/page.tsx"
    - "src/app/(auth)/forgot/page.tsx"
    - "src/app/(auth)/reset/page.tsx"
    - src/__tests__/components/auth-errors.test.tsx
key-decisions:
  - "Forgot shows sent state for every 2xx; only 429/400/INVALID_EMAIL/other errors/throws map to errors (D-20, D-22)"
  - "Reset INVALID_TOKEN on submit swaps to expired state with heading focus"
requirements-completed: []
duration: 8min
completed: 2026-12-12
---

# Phase 45 Plan 06: Login, forgot and reset UI Summary

/login shows branded error and success notices plus a resend control after an unverified sign-in, /forgot reports real errors without revealing account existence, and /reset has an expired state and mapped inline errors.

## Tasks

1. /login alerts, ?reset=1 and ?verified=1 notices, EMAIL_NOT_VERIFIED branch with ResendVerification, googleFailed fallback (WR-06).
2. /forgot honest errors and focused sent state (WR-03); /reset expired state, PASSWORD_TOO_SHORT/LONG inline copy, success routes to /login?reset=1. ForgotPage tests moved to forgot-page.test.tsx; new reset-page.test.tsx.

Both tasks went into one commit as the plan specified: fb0e907.

## Verification

`npm test`: 78 files, 1302 tests pass. eslint on all touched files and `npx tsc --noEmit` clean.

## Deviations from Plan

None. Plan executed as written.

## Known Stubs

None.

## Self-Check: PASSED
