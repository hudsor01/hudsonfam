---
phase: 41-auth-access-lockdown
plan: 01
subsystem: auth
tags: [better-auth, invite, security, prisma, vitest]

requires: []
provides:
  - "src/lib/auth-errors.ts: AUTH_ERROR_CODES, AUTH_COPY, getAuthErrorMessage (pure, client-safe)"
  - "src/lib/invite.ts: INVITE_COOKIE (hf_invite), INVITE_COOKIE_PATH (/api/auth), INVITE_RESERVATION_MS, normalizeEmail, inviteCookieMaxAge, classifyInvite"
  - "src/lib/auth-hooks.ts: inviteError, readInviteCookie, guardAuthPaths, inviteGateBefore, inviteFinalizeAfter, ownerPromoteOnSession, HookCtx type"
  - "src/lib/auth.ts: invite gate on every user creation, /admin/* blocked, onAPIError.errorURL /login, no cookieCache"
  - "prismaMock.inviteToken.updateMany"
affects: [41-02, 41-03, 41-04, signup page, login page, invite actions, session revocation]

tech-stack:
  added: []
  patterns:
    - "Better Auth hook logic lives in src/lib/auth-hooks.ts (no @/lib/auth import) and is wired in auth.ts with `ctx as HookCtx` casts"
    - "Auth error codes: message === code, space-free, so 1.6.12 and 1.7.29 both produce ?error=CODE"
    - "Invite consumption = reservation claim (usedAt) via one conditional updateMany + finalize (usedById) in after hook; stale reservations reclaimable after 5 min"
    - "Memory-adapter Better Auth instance (// @vitest-environment node) for end-to-end endpoint tests without a DB"

key-files:
  created:
    - src/lib/auth-errors.ts
    - src/lib/invite.ts
    - src/lib/auth-hooks.ts
    - src/__tests__/lib/auth-errors.test.ts
    - src/__tests__/lib/invite.test.ts
    - src/__tests__/lib/auth-hooks.test.ts
    - src/__tests__/lib/auth-integration.test.ts
  modified:
    - src/lib/auth.ts
    - src/__tests__/mocks/prisma.ts

key-decisions:
  - "HookCtx exported from auth-hooks.ts so auth.ts casts at the wiring site without importing Better Auth endpoint-context types"
  - "Owner checks inline `emailVerified === true` at each of the three sites (gate bypass, finalize, session self-heal) with a shared isOwnerEmail helper"
  - "readInviteCookie tolerates malformed percent-encoding (returns raw value) instead of throwing inside the hook"

patterns-established:
  - "guardAuthPaths in hooks.before: /admin/* -> ADMIN_ENDPOINTS_DISABLED for all callers; cookie-less /sign-up/email -> INVITE_REQUIRED (enumeration guard)"
  - "Server code must use Prisma directly for ban/role/session ops; auth.api admin endpoints are blocked"

requirements-completed: [AUTHZ-01, AUTHZ-03]
requirements-partial: [AUTHZ-02, AUTHZ-06]  # server side done here; finished by 41-03 (cookie setter) and 41-04 (session deletion, banned check)

duration: 6min
completed: 2026-12-07
---

# Phase 41 Plan 01: Invite Gate and Admin Lockdown Summary

**Better Auth now refuses every account creation (email or Google) without a valid, unused, unexpired, email-matching httpOnly `hf_invite` cookie, claimed atomically via one conditional `updateMany`; all `/admin/*` endpoints return 403 `ADMIN_ENDPOINTS_DISABLED`; `session.cookieCache` is gone so session deletion is immediate.**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-12-07T14:37:30Z
- **Completed:** 2026-12-07T14:43:00Z
- **Tasks:** 3/3
- **Files modified:** 9 (7 created, 2 modified)

## Accomplishments

- `auth-errors.ts`: six space-free codes and exact UI-SPEC copy; `getAuthErrorMessage` is case-insensitive, never returns the raw code, and supports a caller fallback.
- `invite.ts`: cookie constants, `inviteCookieMaxAge` (capped at 3600s, never negative), and read-only `classifyInvite` (none / used incl. fresh reservation / expired / valid with normalized email; email-less invites are `none` per D-03).
- `auth-hooks.ts`: fail-closed `inviteGateBefore` (verified OWNER_EMAIL bypass, cookie-only token, expiry and email binding checked before the claim, atomic reservation claim, role forced to `member`), `inviteFinalizeAfter` (usedById + best-effort cookie clear, logged non-throwing), `guardAuthPaths`, `ownerPromoteOnSession` (now requires `emailVerified === true` and case-insensitive match).
- `auth.ts`: hooks wired, `hooks.before` via `createAuthMiddleware`, `onAPIError.errorURL: "/login"`, cookieCache removed, `admin({ defaultRole: "member" })` retained.
- Memory-adapter integration test drives real `auth.api.signUpEmail` / `listUsers` / `setRole`: confirms hook `ctx` is non-null for direct `auth.api` calls, so the gate covers server-side creation too.

## Task Commits

1. **Task 1: Error-code/copy module and invite helper module** — `264bdfe` (test, RED), `04e41eb` (feat, GREEN)
2. **Task 2: Testable Better Auth hook module** — `9743d51` (test, RED), `bda3e29` (feat, GREEN)
3. **Task 3: Wire hooks into auth.ts, drop cookieCache, integration test** — `5f647ff` (test, RED), `f5e3d9f` (feat, GREEN)

## Files Created/Modified

- `src/lib/auth-errors.ts` — codes + copy map (no imports)
- `src/lib/invite.ts` — invite cookie constants and read-only classifier
- `src/lib/auth-hooks.ts` — Better Auth hook functions
- `src/lib/auth.ts` — wiring, admin block, errorURL, cookieCache removed
- `src/__tests__/mocks/prisma.ts` — `inviteToken.updateMany`
- `src/__tests__/lib/auth-errors.test.ts` (15 cases), `invite.test.ts` (15), `auth-hooks.test.ts` (41), `auth-integration.test.ts` (13)

## Decisions Made

- Exported `HookCtx` and cast at the wiring site (`ctx as HookCtx`) rather than typing hooks against Better Auth's internal endpoint context; keeps the module stable across 1.6.12 -> 1.7.29.
- `readInviteCookie` catches `decodeURIComponent` errors and returns the raw value (a malformed cookie then simply fails the token lookup -> INVITE_REQUIRED) instead of surfacing a 500.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] happy-dom `Request` drops the `cookie` header in the readInviteCookie fallback test**
- **Found during:** Task 2 (GREEN)
- **Issue:** `new Request(url, { headers: { cookie } })` under happy-dom strips the forbidden `cookie` header, so the request-header fallback test saw `null` even though the implementation is correct.
- **Fix:** Test uses a structural stub `{ headers: new Headers({ cookie }) } as Request`. Implementation unchanged.
- **Files modified:** src/__tests__/lib/auth-hooks.test.ts
- **Commit:** bda3e29

**2. [Rule 3 - Blocking] invite.test.ts referenced `prismaMock.inviteToken.updateMany` before Task 2 added it**
- **Found during:** Task 1 (GREEN)
- **Issue:** Optional-chained reset of a not-yet-existing mock method would fail typecheck.
- **Fix:** Removed the line (classifyInvite never writes; Task 2 added `updateMany` to the mock).
- **Files modified:** src/__tests__/lib/invite.test.ts
- **Commit:** 04e41eb

**3. [Tracking accuracy] AUTHZ-02 and AUTHZ-06 left Pending in REQUIREMENTS.md**
- **Issue:** The plan lists AUTHZ-01/02/03/06, but AUTHZ-02 (invite works once end to end) needs the 41-03 signup action that sets the `hf_invite` cookie, and AUTHZ-06 (ban/demote revokes sessions, `requireRole` rejects banned) lands in 41-04; this plan only removes cookieCache (the prerequisite).
- **Fix:** Marked only AUTHZ-01 and AUTHZ-03 complete; AUTHZ-02/06 stay Pending for 41-03/41-04 (both list them in their frontmatter).
- **Files modified:** .planning/REQUIREMENTS.md

Note: In Task 3 the memory-adapter cases passed at RED because they exercise the Task 2 hook module directly; the RED failures were the `auth.ts` source assertions (cookieCache present, hook identifiers and errorURL absent), which turned green with the rewiring.

## TDD Gate Compliance

Each task has a `test(...)` commit followed by a `feat(...)` commit. No refactor commits needed.

## Issues Encountered

None beyond the deviations above.

## User Setup Required

None. No env or schema changes. Google signup via invite cookie (SameSite=Lax, path=/api/auth) still needs human UAT on a Vercel preview once the signup page (later plan) sets the cookie.

## Next Phase Readiness

- Signup page / server action (41-03) can import `INVITE_COOKIE`, `INVITE_COOKIE_PATH`, `inviteCookieMaxAge`, `classifyInvite`, and `getAuthErrorMessage`.
- Login page must map `?error=` through `getAuthErrorMessage`; Google buttons should pass `errorCallbackURL`.
- Session revocation (41-04) can rely on DB-backed `getSession` (no cookieCache) and must use Prisma directly (admin endpoints blocked).

## Full Gate

`npm test` (19 files, 320 tests), `npm run lint`, `npm run typecheck` all green.

## Self-Check: PASSED

## Review Fixes

**Fixed**

1. **Sign-up enumeration oracle with a made-up `hf_invite` cookie (T-41-05, D-13), major.** Two reviewers reported this separately. `guardAuthPaths` only checked that the cookie was present. Better Auth 1.6.12 runs `findUserByEmail` before `databaseHooks`, so `Cookie: hf_invite=x` returned 422 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` for an existing email and 403 `INVITE_REQUIRED` for an unknown one. A memory-adapter test reproduced this before the fix. `guardAuthPaths` is now async. It runs `classifyInvite` on the cookie token, throws `INVITE_REQUIRED` / `INVITE_USED` / `INVITE_EXPIRED` unless the result is valid, and throws `INVITE_EMAIL_MISMATCH` unless the normalized body email equals the invite email. A non-string email fails closed. The invite is not claimed here; `inviteGateBefore` still does the atomic claim. After this change, only the holder of a valid invite for email X can reach the user-exists response, and only for X. New tests: memory-adapter cases (a bogus cookie gives the same `INVITE_REQUIRED` code for existing and new emails; a valid invite used to probe another email gives `INVITE_EMAIL_MISMATCH` for both; used and expired invites return their own codes before the user-exists check) and unit cases for every branch. Commit `ca308c6`.
2. **An abandoned invite claim still works but is missing from Pending Invites, minor.** The claim logic and `classifyInvite` treat a reservation older than 5 minutes (`usedAt` set, `usedById` null) as valid, but the members page filtered on `usedAt: null`. Added `pendingInviteWhere()` (`usedById: null`, unexpired) to `src/lib/invite.ts`, and the members page now uses it. This is a one-line filter change. The list layout and copy are unchanged, so the 41-04 instruction "leave the pending-invite list as-is" still holds for its UI. No "in progress" label was added, because the 41-UI-SPEC copy is locked. New tests: the filter shape, a check that the filter includes a stale reservation, and a check that the page is wired to the filter. Commit `9474d0c`.

**Rejected:** none.

**Gate after fixes:** `npm test` (19 files, 332 tests), `npm run lint`, and `npm run typecheck` all pass.
