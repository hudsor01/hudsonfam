---
phase: 45-account-lifecycle-email
plan: 04
subsystem: auth
tags: [auth, better-auth, email-verification, password-reset, account-linking]
requires: ["45-02"]
provides:
  - "src/lib/auth-email.ts shared Better Auth option objects (emailAndPasswordOptions, emailVerificationOptions, accountOptions)"
  - "Email verification required, 24 h verify / 1 h reset lifetimes, session revocation on reset, native account linking, after() background sends"
affects: [45-07, 45-10]
key-files:
  created:
    - src/lib/auth-email.ts
    - src/__tests__/lib/auth-account-lifecycle.test.ts
  modified:
    - src/lib/auth.ts
    - src/__tests__/lib/auth-config.test.ts
    - src/__tests__/lib/server-only-guard.test.ts
key-decisions:
  - "Account linking uses Better Auth's native requireLocalEmailVerified default; no overrides set (D-26)"
  - "Sends run through next/server after() via advanced.backgroundTasks (D-22)"
duration: 12min
completed: 2026-12-12
---

# Phase 45 Plan 04: Better Auth Email Lifecycle Summary

Better Auth now requires verified email for password sign-in, sends verify and reset mail through the Resend helper, revokes sessions on reset, and links Google only into verified accounts. The behaviour is proven on a real memoryAdapter instance using the production option objects.

## Commit

- 6c8f7fc feat(45-04): Better Auth email verification, password reset and native account linking (both tasks, one commit per plan acceptance)

## Notes

- Refused link on the idToken path throws code `OAUTH_LINK_ERROR` with message `account not linked`, as the plan expected.
- Lifecycle test stubs RESEND_API_KEY and BETTER_AUTH_SECRET and mocks `$queryRaw` for the cap; Resend is captured by MSW.
- The Google `getUserInfo` test double is cast `as never` because the provider's declared return type is wider than what Better Auth reads.
- `rateLimit` untouched.

## Deviations from Plan

None - plan executed as written.

## Verification

Full suite 76 files / 1278 tests pass; `tsc --noEmit` clean; eslint clean on all touched files.

## Known Stubs

None.

## Self-Check: PASSED
