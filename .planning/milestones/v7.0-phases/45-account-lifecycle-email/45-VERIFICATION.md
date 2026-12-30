---
phase: 45-account-lifecycle-email
verified: 2026-12-13T22:29:16Z
status: passed
score: 14/14 must-haves verified
overrides_applied: 0
deferred:
  - truth: "CLAUDE.md documents RESEND_API_KEY and the email flows (CLAUDE.md rule: record new env vars there and in src/lib/env.ts)"
    addressed_in: "Phase 49"
    evidence: "Phase 49 SC5: 'CLAUDE.md, STATE.md, PROJECT.md and globals.css comments match the codebase'; also the owner to-do list in 45-11-SUMMARY (D-27: owner edits CLAUDE.md, Claude does not)"
human_verification:
  - test: "Post-review-fix send smoke on the preview built from the branch head (after be2db55/c416c91): request a password reset for a real account on /forgot, and trigger one verification send (unverified sign-in or /verify Resend)"
    expected: "Both emails arrive; Vercel function logs show no '[email] send failed' or '[email] recipient cap unavailable' lines for those requests"
    why_human: "The 45-10 preview UAT ran on a26ce27/86d1dbb. The review fixes (WR-01/D-33 cap key now HMACs recipient plus requester IP read from Better Auth's request; WR-04 moved the after() handler into auth-email.ts) changed the live send path afterwards. Unit tests cover it with real Request objects, but no real send has gone through the changed code on Vercel."
    result: "passed (owner, 2026-12-13, preview at 300ebc7): invite sent ('Invite sent to …' notice), sign-up verify email arrived and its link verified the account, owner /forgot reset email arrived and the reset completed. Vercel logs for the window show no '[email]' error or cap lines."
---

# Phase 45: Account Lifecycle & Email Verification Report

**Phase Goal:** Users can recover and verify accounts by email, and owner promotion and OAuth linking are safe.
**Verified:** 2026-12-13T22:29:16Z
**Status:** human_needed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | ROADMAP SC1: a user can reset a forgotten password via an emailed link, and /forgot shows real errors without revealing whether an account exists | VERIFIED | `auth-email.ts` `sendResetPassword` -> `sendAuthEmail("reset")` -> Resend `reset-password` template; better-auth 1.7.29 `requestPasswordReset` returns the identical body for unknown users (dist `password.mjs`), and runs the send through `runInBackgroundOrAwait`, which with `advancedOptions.backgroundTasks` swallows send failures. `/forgot` maps 429 to rateLimited, 400/INVALID_EMAIL to invalidEmail, other errors and throws to sendFailed, and shows the generic sent state only on 2xx. Tests: lifecycle "same body for known and unknown", "still returns the same body when Resend fails", "response returns while Resend is still pending"; forgot-page it.each (400/422/500/403/throw). UAT steps 6-7 pass. |
| 2 | ROADMAP SC2: a new email/password account cannot sign in until the email is verified | VERIFIED | `emailAndPasswordOptions.requireEmailVerification: true`; dist `sign-in.mjs` throws EMAIL_NOT_VERIFIED after the password check and (with `sendOnSignIn`) sends a fresh link. Sign-up creates no session; signup form routes to `/verify?email=`. Tests: "sign-up creates no session and sends exactly one verify email", "unverified sign-in: wrong password sends nothing, right password gets EMAIL_NOT_VERIFIED". UAT steps 1, 4, 5 pass. |
| 3 | ROADMAP SC3: OWNER_EMAIL auto-promotion only happens for a verified email | VERIFIED | All three promotion points in `auth-hooks.ts` require `emailVerified === true` (`inviteGateBefore` l.223, `inviteFinalizeAfter` l.268, `ownerPromoteOnSession` l.314). Better Auth sign-up hard-codes `emailVerified: false` (dist `sign-up.mjs` l.165/228). Tests (`auth-integration.test.ts` ACCT-03 block, real Better Auth with production options): no-invite refusal, invited unverified member never promoted, refused sign-in does not promote, promoted only after the verify link's auto sign-in, non-owner control stays member. |
| 4 | ROADMAP SC4: email/password <-> Google on the same account, and OAuth errors land on a branded page | VERIFIED | `accountOptions.accountLinking: { enabled: true }` with native `requireLocalEmailVerified ?? true` (dist-parity test pins it). Google -> verified credential user links to same user and password still works; unverified user is refused and nothing links (lifecycle tests). Reverse direction: reset on a Google-only user creates a credential account on the same user (lifecycle test; UAT step 8 on the real owner account). `onAPIError.errorURL: "/login"` and absolute `errorCallbackURL`; `getLoginErrorMessage` maps account_not_linked -> verifyFirstGoogle, token codes -> verifyLinkInvalid, any other code -> googleFailed. UAT step 9 pass. |
| 5 | Resend via plain fetch, exact template payload `{from,to,template:{id,variables:{user_name,action_url}}}`, Idempotency-Key from sha256 of the token (D-01/02/08) | VERIFIED | `email.ts` `sendTemplatedEmail`; no Resend package in package.json usage; email.test "pins the exact payload and headers". |
| 6 | Missing RESEND_API_KEY fails loudly (D-05) | VERIFIED | `env.ts` REQUIRED_SERVER_ENV + ALWAYS_ENFORCED_SERVER_ENV; `sendAuthEmail` throws "RESEND_API_KEY is not set". Tests pass. |
| 7 | Per-recipient cap 3/hour, no raw address stored, keyed on recipient and requester (D-23, D-32, D-33) | VERIFIED | `consumeRecipientCap` atomic `INSERT ... ON CONFLICT` on `rateLimit` with `email|<hmac>` key; `capSourceFromRequest` prefers `x-vercel-forwarded-for`; invites use `OWNER_SEND_SOURCE`. Tests for cap, key hygiene, header parsing, bucket separation. |
| 8 | Verification links forced to `/verify/complete`; route never reads callbackURL (D-24) | VERIFIED | `withVerifyCallback` overwrites callbackURL; `verify/complete/page.tsx` reads only `error` and redirects to four fixed targets. verify-complete tests incl. hostile callbackURL; UAT smoke checks pass. |
| 9 | Lifetimes explicit: verify 86400 s, reset 3600 s, sessions revoked on reset (D-11/D-25) | VERIFIED | `auth-email.ts`; lifecycle "verify token lives 86400 seconds" and reset test asserts the seeded session is deleted; auth-config test pins `revokeSessionsOnPasswordReset`. |
| 10 | Verification sends deferred via after() and never reject, so signed-out resend cannot enumerate (D-28) | VERIFIED | `sendVerificationEmail` wraps in `after(...)` with `.catch`; lifecycle "does not wait for the send" and "same body for unknown and unverified addresses even when Resend fails". |
| 11 | /verify is a real check-your-email page with a 60 s cooldown resend control (D-12/D-13) | VERIFIED | `verify/page.tsx`, `resend-verification.tsx` calls `authClient.sendVerificationEmail`, maps 429/other errors; verify-page tests; UAT step 5. |
| 12 | /reset handles missing/expired tokens, maps password-length codes inline, routes to /login?reset=1, explains Google users add a password (D-18/D-19) | VERIFIED | `reset/page.tsx`; reset-page tests; UAT step 7. |
| 13 | Templates: hex colours pinned to globals.css, only `user_name`/`action_url`, no gradients/images/shadows; verify says 24 h, reset 1 h, invite 7 days | VERIFIED | `email-templates.ts`, `docs/email-templates/*.html` (grep: no gradient/box-shadow/img); email-template-colors test green. Hosted templates published (45-09/45-12 summaries); real email received with matching sender (UAT header check). |
| 14 | Invites are emailed from Members, outcome shown, never throws (D-29..D-31) | VERIFIED | `dashboard-actions.ts` l.180-181 `inviteSignupUrl` + `sendInviteEmail`; `invite-form.tsx` notice + copy fallback with clipboard-failure toast; dashboard-actions/member-actions tests; UAT step 0. |

**Score:** 14/14 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | CLAUDE.md lists RESEND_API_KEY and the email/auth flow notes | Phase 49 | SC5 "CLAUDE.md ... match the codebase"; D-27 makes it an owner to-do (45-11-SUMMARY lists the exact lines) |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/email-templates.ts` | Template contract | VERIFIED | EMAIL_FROM, EMAIL_TEMPLATES (verify/reset/invite), variables, colours |
| `src/lib/email.ts` | server-only Resend transport, cap, link rewrite | VERIFIED | Imported by auth-email.ts and dashboard-actions.ts |
| `src/lib/auth-email.ts` | Shared Better Auth options | VERIFIED | Imported by auth.ts and both memoryAdapter test suites |
| `src/lib/auth.ts` | Wiring | VERIFIED | emailAndPassword, emailVerification, account, advanced all from auth-email.ts |
| `src/lib/auth-errors.ts` | New codes and copy | VERIFIED | Used by login, forgot, reset, signup, resend control, verify/complete |
| `src/lib/env.ts` | RESEND_API_KEY required | VERIFIED | Required and always enforced |
| `src/app/(auth)/verify/page.tsx`, `verify/complete/page.tsx`, `resend-verification.tsx` | Verification UI and router | VERIFIED | Wired to authClient and getActiveSession |
| `src/app/(auth)/login/page.tsx`, `forgot/page.tsx`, `reset/page.tsx`, `signup/signup-form.tsx` | Branded flows | VERIFIED | See truths 1, 2, 4, 11, 12 |
| `docs/email-templates/{verify-email,reset-password,invite}.html` | Template sources | VERIFIED | Each uses the two triple-brace variables |
| `src/__tests__/lib/auth-account-lifecycle.test.ts`, `auth-integration.test.ts`, `email.test.ts`, `auth-config.test.ts` | Behavioural tests | VERIFIED | Run production option objects on real Better Auth (memoryAdapter) |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| auth-email.ts | email.ts sendAuthEmail | sendResetPassword / sendVerificationEmail | WIRED | Both pass Better Auth's `request` for the D-33 cap source |
| auth.ts | next/server after | advanced.backgroundTasks (advancedOptions) | WIRED | Same object used by lifecycle tests (WR-04 fix) |
| email.ts | api.resend.com/emails | fetch POST, Bearer, Idempotency-Key | WIRED | MSW pins payload; real sends confirmed in UAT |
| email.ts | rateLimit table | prisma.$queryRaw upsert | WIRED | Fails open with a bare log on DB error (IN-03, accepted) |
| verify/complete | session.ts getActiveSession | server-side session check | WIRED | |
| login page | resend-verification.tsx | rendered on EMAIL_NOT_VERIFIED | WIRED | |
| reset page | authClient.resetPassword | submit handler | WIRED | |
| signup-form | /verify?email= | router.push after sign-up | WIRED | |
| dashboard-actions createInvite | sendInviteEmail | awaited, result returned | WIRED | |
| Better Auth OAuth callback | /login?error=account_not_linked | dist `callback.mjs` split/join of "account not linked" | WIRED | Dist-parity test pins it |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| /forgot sent state | `sent` | `authClient.requestPasswordReset` result | Yes (2xx only) | FLOWING |
| /login alert | `alert` | `?error=` / `?reset=` / `?verified=` and sign-in result codes, mapped to AUTH_COPY | Yes | FLOWING |
| /verify/complete | redirect target | `?error=` and `getActiveSession()` | Yes | FLOWING |
| Invite notice | `notice.emailed` | `createInvite` -> `sendInviteEmail` result | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase 45 test files | `bunx vitest run` (18 phase files) | 18 files, 409 tests passed | PASS |
| Full suite | `bunx vitest run` | 78 files, 1347 tests passed | PASS |
| Typecheck | `bunx tsc --noEmit` | exit 0 | PASS |
| Lint | `bunx eslint src` | no output | PASS |
| Production build | `next build` | not re-run by the verifier; 45-REVIEW-FIX records it clean | SKIP |

### Probe Execution

No probes declared or present for this phase (not a migration/tooling phase). SKIPPED.

### Requirements Coverage

| Requirement | Source Plans | Description | Status | Evidence |
|-------------|--------------|-------------|--------|----------|
| ACCT-01 | 01, 02, 03, 04, 06, 08, 09, 10 | Reset via emailed link; honest, non-enumerating /forgot | SATISFIED | Truths 1, 5-7, 9, 12; UAT 6-8 |
| ACCT-02 | 01, 02, 03, 04, 05, 06, 08, 09, 10, 11, 12 | Verify before sign-in | SATISFIED | Truths 2, 8, 10, 11; UAT 1-5 |
| ACCT-03 | 07, 10 | Verified-only OWNER_EMAIL promotion | SATISFIED | Truth 3; UAT 8 (role unchanged) |
| ACCT-04 | 03, 04, 06, 10 | Google <-> password on one account; branded OAuth errors | SATISFIED | Truth 4; UAT 8-9 |

No orphaned requirements: REQUIREMENTS.md maps only ACCT-01..04 to Phase 45, and every one is claimed by at least one plan. REQUIREMENTS.md still shows them unchecked / "Pending"; the orchestrator updates traceability at phase close.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (all phase files) | - | TBD/FIXME/XXX/TODO/placeholder | - | None found |
| `src/lib/email.ts` | consumeRecipientCap | Fails open on DB error | Info | Accepted (45-REVIEW IN-03); Better Auth per-IP limits still apply |
| `src/app/(auth)/verify/page.tsx` | email param | Echoes any `?email=` (React-escaped text) | Info | 45-REVIEW IN-05, deferred; no injection, display only |

45-REVIEW IN-01..IN-09 remain open as recorded; none affects a must-have. WR-01..WR-05 and IN-10 were checked in code: cap key `email|source` HMAC with request-derived source, network-failure catches on login/signup, 128-char max and server length-code mapping on signup, shared `advancedOptions`, clipboard-failure toast, lower-cased invite notice.

### Human Verification Required

### 1. Post-review-fix send smoke

**Test:** On the preview built from the branch head (after be2db55/c416c91), request a password reset for a real account on /forgot, and trigger one verification send (an unverified sign-in, or Resend on /verify).
**Expected:** Both emails arrive. Vercel function logs show no `[email] send failed` or `[email] recipient cap unavailable` lines for those requests.
**Why human:** The 45-10 UAT ran on a26ce27/86d1dbb. The review fixes changed the live send path afterwards: WR-01/D-33 now keys the cap on the requester IP read from Better Auth's `request`, and WR-04 moved the `after()` handler. Unit tests cover the change with real Request objects, but no real send has gone through the new code on Vercel. Everything else (real inbox delivery, DKIM/DMARC alignment, real Google linking and cancel) is covered by 45-HUMAN-UAT.md steps 0-9.

### Gaps Summary

No gaps. All four roadmap success criteria and every plan must-have hold in the code, and the tests that run Better Auth 1.7.29 with the production option objects back them up. The owner's preview UAT covers the real-world parts. One item is left for a human: a quick real-send smoke, because the send path changed after the UAT. The CLAUDE.md env-var documentation is still missing. It is an owner to-do under D-27 and is covered by Phase 49's docs sync.

---

_Verified: 2026-12-13T22:29:16Z_
_Verifier: Claude (gsd-verifier)_

## Post-fix send smoke (2026-12-13)

Passed. The owner ran invite -> sign-up -> verify and an owner password reset on the preview built at 300ebc7 (all review fixes). Vercel logs: `POST /dashboard/members` (invite, notice "Invite sent to …"), `POST /api/auth/sign-up/email` 200, `GET /api/auth/verify-email` 302, `POST /api/auth/request-password-reset` 200, `POST /api/auth/reset-password` 200; no `[email] send failed` / `recipient cap` lines. DB (SELECT): the invite was consumed by a verified member account. Status set to passed.
