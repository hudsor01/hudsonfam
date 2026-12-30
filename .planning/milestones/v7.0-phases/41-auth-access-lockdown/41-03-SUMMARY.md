---
phase: 41-auth-access-lockdown
plan: 03
subsystem: auth
tags: [signup, login, invite-cookie, ui, server-action]

requires:
  - "41-01: INVITE_COOKIE, INVITE_COOKIE_PATH, inviteCookieMaxAge, classifyInvite, AUTH_ERROR_CODES, AUTH_COPY, getAuthErrorMessage, server invite gate"
provides:
  - "src/app/(auth)/signup/actions.ts: startInviteSignup(token) server action setting the hf_invite cookie"
  - "src/app/(auth)/auth-alert.tsx: AuthAlert shared refusal/banned alert"
  - "src/app/(auth)/signup/page.tsx: server-validated /signup (none/used/expired/valid)"
  - "src/app/(auth)/signup/signup-form.tsx: SignupForm client component"
  - "/login branded ?error= / ?reason=banned / BANNED_USER alerts, errorCallbackURL /login"
  - "/api/invite/validate returns { valid, email } without role"
affects: [41-04, signup page, login page, invite validate route]

tech-stack:
  added: []
  patterns:
    - "Server page classifies the invite read-only; a server action re-validates and sets the cookie right before signUp.email / signIn.social (cookies().set is illegal during render)"
    - "Auth pages render only AUTH_COPY text via AuthAlert; raw ?error= values and Better Auth messages are never displayed"

key-files:
  created:
    - src/app/(auth)/signup/actions.ts
    - src/app/(auth)/signup/signup-form.tsx
    - src/app/(auth)/auth-alert.tsx
    - src/__tests__/lib/signup-actions.test.ts
    - src/__tests__/components/auth-errors.test.tsx
  modified:
    - src/app/(auth)/signup/page.tsx
    - src/app/(auth)/login/page.tsx
    - src/app/api/invite/validate/route.ts
    - src/__tests__/api/invite-validate.test.ts
    - src/__tests__/prod-readiness.test.ts
    - src/__tests__/production-bugs.test.ts

key-decisions:
  - "SignupPage accepts string | string[] search params and takes the first value, so a repeated ?token= cannot crash classifyInvite"
  - "SignupForm disables both buttons while startInviteSignup runs and re-enables with inline 'Sign up failed' if signIn.social returns an error instead of redirecting"
  - "Signup alert codes (INVITE_REQUIRED/USED/EXPIRED/EMAIL_MISMATCH) go to AuthAlert; every other signUp error is inline 'Sign up failed' (no account-exists leak)"

requirements-completed: [AUTHZ-02]
requirements-partial: [AUTHZ-01, AUTHZ-06]

duration: 6min
completed: 2026-12-07
---

# Phase 41 Plan 03: Invite Cookie Signup and Branded Auth Errors Summary

**`/signup` is now a server page that classifies the invite and renders locked refusal copy for none/used/expired. Its client form calls the `startInviteSignup` server action, which re-validates the invite and sets the httpOnly, SameSite=Lax, `/api/auth`-scoped `hf_invite` cookie (maxAge <= min(3600s, invite expiry)) before email or Google sign-up. `/login` shows branded invite-only and banned alerts instead of raw Better Auth errors.**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-12-07T14:57:00Z
- **Completed:** 2026-12-07T15:03:00Z
- **Tasks:** 2/2
- **Files modified:** 11 (5 created, 6 modified)

## Accomplishments

- `startInviteSignup(token)`: reads the invite through `classifyInvite`, returns `INVITE_USED` / `INVITE_EXPIRED` / `INVITE_REQUIRED` without setting a cookie, and sets `hf_invite` only for a valid invite (Secure in production). It never writes to InviteToken (D-05).
- The `/api/invite/validate` GET response is now `{ valid: true, email }`, with no `role`. No POST handler exists, and the broken client mark-used POST is gone.
- `AuthAlert`: `role="alert"`, destructive tokens, a lucide `CircleAlert` with `aria-hidden`, and no hooks, so server and client components can both use it.
- `/signup` server page: calls `connection()`, then `classifyInvite`. Refusal states show the specific copy and a "Sign in" link to `/login`, with no form, no Google button and no email echo. A valid token renders `SignupForm` with the invite email read-only on `bg-muted`. A `?error=` value maps through `getAuthErrorMessage` into the form alert (wrong-email keeps the form visible).
- `SignupForm`: Google uses `errorCallbackURL: "/signup?token=<encoded>"`. Email sign-up sends the invite email. Better Auth messages are never rendered.
- `/login`: wrapped in `Suspense` around a `LoginForm` that uses `useSearchParams`. `?reason=banned` and `?error=BANNED_USER` show the banned copy; any other `?error=` shows the mapped copy, with the generic invite-only text for unknown codes. A `BANNED_USER` sign-in result shows the banned alert, and other failures show inline "Sign in failed". The alert clears when the user submits again.

## Task Commits

1. **Task 1: startInviteSignup server action + validate route shape** — `8f62231` (test, RED), `3a9dbf7` (feat, GREEN)
2. **Task 2: Server /signup page + client form, branded /login, shared alert** — `efe3cec` (test, RED), `12355ec` (feat, GREEN)

## Files Created/Modified

- `src/app/(auth)/signup/actions.ts`: `"use server"` cookie action
- `src/app/(auth)/signup/page.tsx`: server page (formerly a client component)
- `src/app/(auth)/signup/signup-form.tsx`: client form for valid invites
- `src/app/(auth)/auth-alert.tsx`: shared alert
- `src/app/(auth)/login/page.tsx`: branded alerts, `errorCallbackURL`
- `src/app/api/invite/validate/route.ts`: `role` dropped
- Tests: `signup-actions.test.ts` (8 cases), `auth-errors.test.tsx` (21 cases), plus `invite-validate.test.ts`, `prod-readiness.test.ts`, `production-bugs.test.ts` updated to assert no `role`

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Two more suites asserted `body.role === 'member'` on the validate route**
- **Found during:** Task 1 (RED)
- **Issue:** `prod-readiness.test.ts` and `production-bugs.test.ts` also asserted the `role` field, so they would fail once it was removed. The plan only listed `invite-validate.test.ts`.
- **Fix:** All three now assert `expect(body).not.toHaveProperty('role')`.
- **Files modified:** src/__tests__/prod-readiness.test.ts, src/__tests__/production-bugs.test.ts
- **Commit:** 8f62231

**2. [Rule 2 - Correctness] Loading state and failed Google redirect on SignupForm**
- **Issue:** The plan's handler for Google sign-up had no loading guard and ignored a `signIn.social` error result. A double click could set the cookie twice, and a failed redirect left the UI with no feedback.
- **Fix:** Both buttons are disabled while the action runs. If `signIn.social` returns an error, loading resets and inline "Sign up failed" appears, never the Better Auth text.
- **Files modified:** src/app/(auth)/signup/signup-form.tsx
- **Commit:** 12355ec

**3. [Rule 2 - Correctness] searchParams typed as `string | string[]`**
- **Issue:** Next can pass repeated query keys as arrays. The plan's `token?: string` type would hand an array to `classifyInvite` and Prisma.
- **Fix:** The first value is used for both `token` and `error`.
- **Files modified:** src/app/(auth)/signup/page.tsx
- **Commit:** 12355ec

## TDD Gate Compliance

Each task has a `test(...)` commit (RED, verified failing) followed by a `feat(...)` commit (GREEN). No refactor commits were needed.

## Requirements

- AUTHZ-02 (an invite works once, end to end): now complete. The cookie setter (this plan) plus the 41-01 hook make email and Google sign-up usable for invited members, and consumption happens only server-side.
- AUTHZ-01 and AUTHZ-06: this plan contributes the branded refusal and banned UI. Session revocation and the banned check in `requireRole` land in 41-04, so AUTHZ-06 stays partial.

## User Setup Required

None. Google sign-up through the invite cookie (SameSite=Lax, path=/api/auth surviving the Google redirect, research A4) still needs human UAT on a Vercel preview on the canonical host.

## Next Phase Readiness

- 41-04 can redirect banned or revoked sessions to `/login?reason=banned`. The banned copy is already wired.
- `AuthAlert` is available for any other auth surface.

## Full Gate

`npm test` (24 files, 460 tests), `npm run lint`, and `npm run typecheck` all pass.

## Self-Check: PASSED

## Review Fixes

Four findings from independent review were checked against the code. All four were real; the first two describe the same bug.

### Fixed

1. **OAuth errors on a valid invite showed "Ask Richard for an invite"** (findings 1 and 2, `383c8c5`). Google's `access_denied` (and `state_mismatch`, `invalid_code`, `unable_to_get_user_info`) came back to `/signup?token=<valid>&error=...` and went through `getAuthErrorMessage`, which falls back to the invite-only copy for unknown codes. New `SIGNUP_ALERT_CODES` in `src/lib/auth-errors.ts` (invite codes plus `BANNED_USER`) are now the only codes `/signup` turns into a branded alert. Any other code shows the neutral inline "Sign up failed" (UI-SPEC: generic server errors keep the neutral text). `SignupForm` now receives the raw code as `initialErrorCode` and does all the mapping itself. Tests: `it.each` over the four OAuth codes on a valid token (no alert, no invite-only copy, no raw code, form visible), plus unit tests for the code set.
2. **Form stayed visible when the invite was refused after the page loaded** (finding 3, `c20a30d`). `INVITE_REFUSAL_CODES` (used, expired, required), whether they come from `startInviteSignup` or the auth hook's `signUp.email` error, now replace the form with the refusal view: alert plus Sign in link, with the form and Google button hidden (UI-SPEC "Used / expired"). The new `src/app/(auth)/signup/invite-refusal.tsx` holds that markup and is shared by the server page and the client form. A wrong-email error still keeps the form (UI-SPEC). Tests: an `expectRefusalView` helper checks the refusal view for Google and email refusals, for hook refusals of all three codes, and for a revoked invite (`INVITE_REQUIRED`).
3. **`/api/invite/validate` disagreed with `classifyInvite`** (finding 4, `e5fe723`). The route now delegates to `classifyInvite`, so an abandoned reservation is valid there just as it is on `/signup` and in the hook. The route was kept rather than deleted, because 41-RESEARCH and 41-03-PLAN Task 1 say the GET route stays (threat T-41-20 is accepted). The response shape and error strings did not change. Tests: stale reservation is valid (email normalized), fresh reservation is reported as used, and an invite without an email is invalid.

### Rejected

None.

### Gate after fixes

`npm test` (24 files, 474 tests), `npm run lint`, and `npm run typecheck` all pass.
