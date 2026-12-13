---
phase: 45-account-lifecycle-email
plan: 03
subsystem: auth
tags: [auth, copy, errors, ui]
requires: []
provides:
  - "AUTH_COPY verification, reset and linking strings; getLoginErrorMessage; unverifiedMessage"
  - "AuthAlert success variant and AuthAlertState type"
affects: [45-04, 45-05, 45-06]
tech-stack:
  added: []
  patterns: ["Auth pages render only AUTH_COPY; unmapped /login codes fall to googleFailed"]
key-files:
  created: [src/__tests__/components/auth-alert.test.tsx]
  modified: [src/lib/auth-errors.ts, src/__tests__/lib/auth-errors.test.ts, "src/app/(auth)/auth-alert.tsx"]
key-decisions:
  - "EMAIL_NOT_VERIFIED is not mapped in getAuthErrorMessage (Google's provider-unverified code in a URL); email sign-in uses unverifiedMessage directly"
  - "/signup default fallback stays inviteOnly; only /login uses googleFailed (WR-06)"
requirements-completed: []
duration: 5min
completed: 2026-12-12
---

# Phase 45 Plan 03: Auth copy and AuthAlert success variant Summary

Seven new error codes, twelve exact UI-SPEC copy strings, a `/login` mapper defaulting to `googleFailed`, `unverifiedMessage(email)`, and a success variant for `AuthAlert`.

## Tasks

1. New codes, copy, `getLoginErrorMessage`, `unverifiedMessage` in `src/lib/auth-errors.ts` with tests (commit f1726ac).
2. `AuthAlert` `variant` prop (role=status, success tokens, CircleCheck) and test (commit f1726ac).

Both tasks went into the single commit the plan specified.

## Verification

5 test files, 112 tests pass (auth-errors, auth-alert, components auth-errors, no-raw-colors, server-only-guard).

## Deviations from Plan

None. Plan executed as written.

## Known Stubs

None.

## Self-Check: PASSED
