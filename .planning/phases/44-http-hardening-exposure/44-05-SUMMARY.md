---
phase: 44-http-hardening-exposure
plan: 05
subsystem: auth
tags: [better-auth, oauth-tokens, rate-limit, auth-ui]
requires: [44-03]
provides: ["Google OAuth tokens nulled on every account write", "database-backed Better Auth rate limiting", "429 alert on login, signup, forgot"]
affects: [44-14, 44-16]
requirements: [AUTHZ-08]
key-files:
  created: []
  modified:
    - src/lib/auth-hooks.ts
    - src/lib/auth.ts
    - src/lib/auth-errors.ts
    - src/app/(auth)/login/page.tsx
    - src/app/(auth)/signup/signup-form.tsx
    - src/app/(auth)/forgot/page.tsx
    - src/__tests__/lib/auth-hooks.test.ts
    - src/__tests__/lib/auth-config.test.ts
    - src/__tests__/lib/auth-errors.test.ts
    - src/__tests__/components/auth-errors.test.tsx
key-decisions:
  - "429 detected by status only (isRateLimitedError), never by message text"
  - "rateLimit has no enabled key, so it keeps the production-only default (previews included)"
metrics:
  tasks: 2
  files_changed: 10
  tests: "998 passed (60 files)"
---

# Phase 44 Plan 05: Auth token minimization and rate limiting Summary

Better Auth now nulls Google access, refresh and ID tokens on every account create and update, uses database rate limiting with /get-session exempt, and the login, signup and forgot pages show the UI-SPEC 429 alert.

## Precondition

The rateLimit table was verified live in production Neon by 44-03 (read-only `to_regclass('"rateLimit"')` returned `"rateLimit"`, finished migration row present). Recorded here before the auth.ts commit.

## Tasks

| Task | Commit | Result |
| ---- | ------ | ------ |
| 1. stripOAuthTokens hook and database rate limiting | 57b32f6 | `NULL_OAUTH_TOKENS` and `stripOAuthTokens()` in auth-hooks.ts; `account.create.before` and `account.update.before` wired; `rateLimit: { storage: "database", customRules: { "/get-session": false } }` |
| 2. 429 copy on login, signup, forgot | 163f61c | `AUTH_COPY.rateLimited` and `isRateLimitedError()`; AuthAlert on all three pages (Google and email paths on login and signup) |

Both tasks followed RED then GREEN in one commit each (tests written first and confirmed failing).

## Verification

- Full vitest run: 60 files, 998 tests passed.
- `tsc --noEmit` and eslint (src, scripts): clean.
- auth-config test asserts `Object.hasOwn(rateLimit, "enabled")` is false.
- The 429 string appears only in auth-errors.ts; no message-text matching in `src/app/(auth)`.

## Deviations from Plan

None. The plan used `bun run` and `bunx` commands; the equivalent local binaries (vitest, tsc, eslint) were run instead, as the environment instructions required.

## Notes

- Existing token values in the account table are not touched here. The one-time clearing UPDATE belongs to 44-16 and the owner's go; no DB writes were made.
- Live rate-limit behavior (rows written, 429 on the fourth rapid attempt) is verified in 44-14 UAT. Rate limiting is off in dev and tests by Better Auth default.
- No stubs, no new security surface beyond the plan's threat model.

## Self-Check: PASSED

Commits 57b32f6 and 163f61c exist; all 10 listed files modified.
