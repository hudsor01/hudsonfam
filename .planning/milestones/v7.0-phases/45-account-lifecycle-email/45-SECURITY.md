---
phase: 45
slug: account-lifecycle-email
status: verified
threats_open: 0
asvs_level: 1
block_on: high
created: 2026-12-13
---

# Phase 45 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register: T-45-01..T-45-49 and T-45-SC from the plans' `<threat_model>` blocks (written when the plans were made); T-45-50..T-45-55 added by the orchestrator for plan 45-12 and decisions D-28 and D-33.
> Evidence is the implemented code and tests (code mitigations), or the SUMMARY/UAT record (process mitigations). Documentation alone was not accepted for code mitigations.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| browser -> /api/auth/* | sign-up, sign-in, verify, reset, resend, OAuth callback | credentials, addresses, one-time tokens |
| URL query -> /login, /reset, /verify, /verify/complete | attacker can craft `error`, `reset`, `verified`, `token`, `email`, `callbackURL` | untrusted display/redirect input |
| Better Auth callback -> send helper | user-controlled `user.name` / `user.email` enter the email payload; background send of bearer links | PII, one-time links |
| server -> Resend API | bearer key and one-time links leave the server | secret, bearer links |
| send helper -> Postgres rateLimit | per-recipient counter write | HMAC of address + requester (no raw address) |
| template rendering -> recipient inbox | user-controlled name rendered into HTML | escaped display name |
| Google -> /api/auth/callback/google | OAuth profile asserting an email | identity claim |
| sign-up form -> user.create hooks | attacker can submit OWNER_EMAIL with a password | role claim |
| owner -> Vercel / .env.local | secret placement | RESEND_API_KEY |
| Claude -> owner's Resend / Cloudflare sessions | template editing; settings changes only on explicit go | dashboard access |
| receiving mail servers -> DNS | DKIM/SPF/DMARC evaluation | domain reputation |
| preview deployment -> production DB | previews share the production database | UAT rows |
| repo (public) | committed files are world-readable | must hold no addresses, keys, tokens |
| tests -> network | setup.ts loads the real key from .env.local | real sends if unguarded |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation / Evidence | Status |
|-----------|----------|-----------|-------------|------------------------|--------|
| T-45-01 | Tampering | template variables | mitigate | `EMAIL_TEMPLATE_VARIABLES = ["user_name","action_url"]` (src/lib/email-templates.ts:10); `email-template-colors.test.ts` "%s html uses exactly the agreed variables" pins the set for all three HTML sources; escaping in T-45-05 | closed |
| T-45-02 | Information disclosure | docs/email-templates, email-templates.ts | mitigate | Address grep over docs/email-templates/*.html and src/lib/email-templates.ts: only the public sender (email-templates.ts:6); no rua, no key-shaped strings | closed |
| T-45-03 | Spoofing | sender identity | accept | See Accepted Risks AR-01 (DKIM/DMARC pass recorded in 45-HUMAN-UAT.md "Header check") | closed |
| T-45-04 | Information disclosure | RESEND_API_KEY | mitigate | Only read in src/lib/email.ts:155 (file starts `import "server-only"`, :1); logs carry kind+reason only (email.ts:220-223); email.test.ts afterEach asserts no console.error/warn call contains the key, address, URL or token; env.ts validates names only, env.test.ts "never leaks values in the result" | closed |
| T-45-05 | Tampering (HTML injection) | `user_name` | mitigate | `escapeUserName` (email.ts:34-47) strips C0/C1, trims, caps 80, escapes `& < > " '`, falls back to "there"; applied at email.ts:175; tests "escapes html" (`<a href="x">` payload), "strips control chars...", "falls back to there" | closed |
| T-45-06 | Information disclosure (enumeration) | reset send failures | mitigate | `sendAuthEmail` logs kind+reason and throws sanitized "Email send failed: <reason>" (email.ts:239-243); lifecycle test "still returns the same body when Resend fails (D-22)" | closed |
| T-45-07 | Denial of service (email bombing) | send helper | mitigate | `consumeRecipientCap` atomic upsert, max 3 / 3,600,000 ms (email.ts:27-28,112-133), consumed before fetch (:166); capped -> silent return (:242); Better Auth per-IP rule window 60 / max 3 for /request-password-reset and /send-verification-email (node_modules/better-auth/dist/api/rate-limiter/index.mjs getDefaultSpecialRules); tests "blocks over the cap with zero requests", "resolves quietly when capped". Residual: fails open on DB error (AR-09) | closed |
| T-45-08 | Information disclosure | cap rows | mitigate | `recipientCapKey` = "email\|" + HMAC-SHA256(BETTER_AUTH_SECRET, normalized email + source) truncated to 32 hex; throws on empty secret (email.ts:89-101); test "keys are normalized HMACs and never carry the raw address" checks every $queryRaw arg | closed |
| T-45-09 | Tampering (SQL injection) | cap upsert | mitigate | `prisma.$queryRaw` tagged template with every value bound (email.ts:122-127); no `Unsafe` variants in email.ts | closed |
| T-45-10 | Tampering (open redirect) | verify link callbackURL | mitigate | `withVerifyCallback` sets callbackURL=/verify/complete (email.ts:50-54), applied to every verify send (:230); test "overwrites a hostile callbackURL"; lifecycle test asserts `callbackURL=%2Fverify%2Fcomplete` in the sent link | closed |
| T-45-11 | Information disclosure | one-time tokens | mitigate | Idempotency-Key = `<kind>/` + sha256(token) first 40 hex (email.ts:168); no log line contains token/URL (afterEach log assertion in email.test.ts; auth-email.ts:39 logs a fixed string) | closed |
| T-45-12 | Repudiation/abuse | tests sending real mail | mitigate | Default MSW handler returns 500 for POST api.resend.com/emails (src/__tests__/mocks/handlers.ts:14-21), registered in mocks/server.ts, reset after each test (setup.ts:30) | closed |
| T-45-13 | Denial of service | slow provider | mitigate | `AbortSignal.timeout(8000)` per attempt, loop of 2, breaks on status < 500, same idempotency key (email.ts:180-200); tests "maps %i %s to %s without retry" (400/401/403/409/422/429, 1 request), "retries a 5xx once with the same idempotency key" | closed |
| T-45-SC | Tampering | npm installs | accept | See AR-02 (package.json has no Resend/email SDK; the working-tree package.json change belongs to the owner, per 45-07-SUMMARY) | closed |
| T-45-14 | Spoofing (content injection) | getAuthErrorMessage / getLoginErrorMessage | mitigate | Switch over fixed codes returning AUTH_COPY constants, default = fallback (src/lib/auth-errors.ts:90-127); tests "never returns the raw code for unknown input", "getLoginErrorMessage ... never echoes unknown codes" | closed |
| T-45-15 | Information disclosure (enumeration) | copy strings | mitigate | AUTH_COPY (auth-errors.ts:51-74) has no existence-revealing string; `unverifiedMessage` only used on EMAIL_NOT_VERIFIED (login/page.tsx:97-100), which Better Auth returns after the password check (lifecycle test "wrong password sends nothing, right password gets EMAIL_NOT_VERIFIED"; dist parity "sign-in blocks unverified users") | closed |
| T-45-16 | Tampering | AuthAlert | accept | See AR-03 (auth-alert.tsx:23,33 render `{message}` as a React text child) | closed |
| T-45-17 | Elevation of privilege (pre-registration takeover) | account linking | mitigate | `accountLinking: { enabled: true }` only, no trustedProviders (src/lib/auth-email.ts:57-59); auth-config.test "uses native account linking with no overrides", dist parity "link-account refuses unverified local users by default"; lifecycle "refuses to link Google into an unverified email/password user" | closed |
| T-45-18 | Information disclosure (enumeration) | /request-password-reset | mitigate | Background send via `advancedOptions.backgroundTasks` -> after() (auth-email.ts:49-51); lifecycle tests "returns the same body for known and unknown addresses...", "still returns the same body when Resend fails", "does not wait for the reset send" | closed |
| T-45-19 | Information disclosure (enumeration) | /sign-in/email | mitigate | Lifecycle test "unverified sign-in: wrong password sends nothing, right password gets EMAIL_NOT_VERIFIED and one new link" | closed |
| T-45-20 | Spoofing (session reuse after reset) | resetPassword | mitigate | `revokeSessionsOnPasswordReset: true` (auth-email.ts:16); auth-config.test pins it; lifecycle "reset on a Google-only user ... revokes sessions" asserts seeded session s1 deleted | closed |
| T-45-21 | Spoofing (stale links) | token lifetimes | mitigate | `resetPasswordTokenExpiresIn: 3600` (auth-email.ts:14), `expiresIn: 86400` (:24), both pinned in auth-config.test; lifecycle "verify token lives 86400 seconds" and "expired token redirects with TOKEN_EXPIRED"; reset single-use observed in UAT step 7 ("reuse 'Link expired'", 45-HUMAN-UAT.md) | closed |
| T-45-22 | Elevation of privilege | owner promotion | mitigate | `emailVerified === true` required in inviteGateBefore, inviteFinalizeAfter, ownerPromoteOnSession (src/lib/auth-hooks.ts:223,268,314); real-instance tests in T-45-34 | closed |
| T-45-23 | Denial of service | background sends | accept | See AR-04 (UAT: every send type arrived through after() on Vercel) | closed |
| T-45-24 | Tampering (open redirect) | /verify/complete | mitigate | Page reads only `error`; four fixed redirect targets (src/app/(auth)/verify/complete/page.tsx:26-37); verify-complete.test: hostile codes incl. `<script>` and `https://evil.example`, "never follows a callbackURL param"; UAT smoke check with callbackURL=evil.example passed | closed |
| T-45-25 | Spoofing (content injection) | /verify?email= | mitigate | Rendered only as a React text child in a template string (verify/page.tsx:18-20) and passed as the resend body (:32); signed-out resend is background-only (T-45-54). Residual: attacker-chosen text display (AR-11) | closed |
| T-45-26 | Denial of service (resend spam) | ResendVerification | mitigate | `RESEND_COOLDOWN_SECONDS = 60`, cooldown starts on mount and after each send, button disabled while counting (resend-verification.tsx:10,23,46,51,65); Better Auth per-IP 3/60 s (dist rule above); per-recipient cap (T-45-07) | closed |
| T-45-27 | Information disclosure | resend errors | mitigate | Only AUTH_COPY.rateLimited / sendFailed / resent are set (resend-verification.tsx:44-55); verify-page.test "other errors show sendFailed and never the raw message" | closed |
| T-45-28 | Elevation of privilege | banned user via verify link | mitigate | /verify/complete uses `getActiveSession` (verify/complete/page.tsx:36), which returns null and revokes for banned users (src/lib/session.ts:33-41); session.test "returns null and revokes sessions for a banned user without redirecting" | closed |
| T-45-29 | Information disclosure (enumeration) | /forgot | mitigate | Any 2xx -> sent state; only 429/400/INVALID_EMAIL/other/throw -> copy (src/app/(auth)/forgot/page.tsx:34-53); forgot-page.test covers 2xx, 429, 400, 422 INVALID_EMAIL, 500, 403, thrown | closed |
| T-45-30 | Information disclosure (enumeration) | /login | mitigate | Unverified copy only for EMAIL_NOT_VERIFIED; everything else "Sign in failed" (login/page.tsx:91-103); component test "shows neutral inline 'Sign in failed' for other errors, never the Better Auth message" | closed |
| T-45-31 | Spoofing (content injection) | /login, /reset | mitigate | URL codes go through getLoginErrorMessage (login/page.tsx:38-39); reset maps known codes and falls back to AUTH_COPY.resetFailed (reset/page.tsx:51-63); tests: login it.each over unknown codes, reset "any other error shows the generic alert, never the raw message" | closed |
| T-45-32 | Spoofing (fake success notice) | ?reset=1 / ?verified=1 | accept | See AR-05 | closed |
| T-45-33 | Tampering | reset token in URL | accept | See AR-06 (Referrer-Policy strict-origin-when-cross-origin at next.config.ts:71; tracking off, T-45-39) | closed |
| T-45-34 | Elevation of privilege (owner claim via unverified email) | invite/owner hooks | mitigate | src/__tests__/lib/auth-integration.test.ts "ACCT-03: OWNER_EMAIL promotion..." (refuses without invite; invited OWNER_EMAIL sign-up stays unverified member; refused while unverified, no promotion/session; promoted only after the emailed link verifies; non-owner control stays member) | closed |
| T-45-35 | Tampering (quality regression) | whole phase | mitigate | 45-07-SUMMARY gate (lint, tsc, build exit 0); 45-REVIEW-FIX "tsc clean, eslint clean, 1346/1346 tests, next build clean"; 45-VERIFICATION typecheck + lint PASS. This audit re-ran 17 security-relevant test files: 374/374 pass | closed |
| T-45-36 | Information disclosure | RESEND_API_KEY | mitigate | Owner-only placement, presence-only checks (45-08-SUMMARY Task 3), `re_` key-pattern grep = 0. Resend > API Keys checked 2026-12-13 (read-only, Claude in Chrome): the key in use (created 2026-12-13, last used minutes before the check) has permission **Sending access** and domain **thehudsonfam.com** (recorded in 45-08-SUMMARY; no token recorded) | closed |
| T-45-37 | Spoofing / availability (DMARC) | DKIM alignment | mitigate | 45-08-SUMMARY: resend._domainkey on the root domain matches Resend byte for byte; 45-HUMAN-UAT "Header check": `dkim=pass header.d=thehudsonfam.com`, `dmarc=pass` | closed |
| T-45-38 | Tampering (breaking inbound mail) | root MX/SPF | mitigate | 45-08-SUMMARY: no DNS changes; DNS-after records identical to DNS-before (root MX, SPF, DMARC unchanged) | closed |
| T-45-39 | Information disclosure (link rewriting) | tracking | mitigate | 45-08-SUMMARY: click tracking turned off on owner go, open already off, confirmed after reload; 45-09 test send href exactly the supplied URL; UAT step 2 link had no tracking domain | closed |
| T-45-40 | Tampering (HTML injection) | user_name rendering | mitigate | 45-09-SUMMARY: editor test send with `<b>x</b>` proved Resend does not escape triple braces; reconcile (d) keeps server-side `escapeUserName` as the single escape (T-45-05) | closed |
| T-45-41 | Elevation of privilege | dashboard access | mitigate | 45-09-PLAN hard rule (Templates only); 45-09-SUMMARY records only template actions (two published, three throwaway drafts deleted, owner's three templates untouched) and no API Keys / domain / billing action | closed |
| T-45-42 | Information disclosure | test sends | accept | See AR-07 | closed |
| T-45-43 | Spoofing / availability | DMARC alignment gate | mitigate | 45-HUMAN-UAT "Header check" passed before the step table (same evidence as T-45-37) | closed |
| T-45-44 | Information disclosure | UAT records in public repo | mitigate | Address grep over the whole phase directory: only the public sender and example.com fixtures; UAT rows carry ids and alias suffixes only | closed |
| T-45-45 | Tampering (production data) | preview UAT | accept | See AR-08 (cleanup recorded in 45-11-SUMMARY) | closed |
| T-45-46 | Elevation of privilege | credentials | mitigate | 45-10-PLAN hard rule; 45-HUMAN-UAT: every password/Google step (1, 4, 5, 7, 8, 9) is "pass (owner)"; Claude-run steps (2, 3, 6) need no credentials | closed |
| T-45-47 | Tampering (wrong rows deleted) | DELETE | mitigate | 45-11-SUMMARY: pre-SELECT table of explicit ids, `WHERE id IN (...) AND role <> 'owner'`, owner "go", each statement run once, post-check 0 rows and owner count 1 | closed |
| T-45-48 | Information disclosure | SUMMARY in public repo | mitigate | 45-11-SUMMARY lists ids only; address grep clean (T-45-44) | closed |
| T-45-49 | Repudiation | data change | mitigate | 45-11-SUMMARY: owner go recorded; affected rows 4 users, 4 invite tokens; 45-10 UPDATE and the post-fix +family5 deletion also recorded with owner approval and row counts | closed |
| T-45-50 | Tampering (link injection) | invite action_url | mitigate | `inviteSignupUrl` builds from `resolveAuthOrigins(process.env).baseURL` + server token (email.ts:250-256); resolveAuthOrigins reads env only (src/lib/auth-origins.ts:100-114); token = `crypto.randomUUID()` (dashboard-actions.ts:163); non-http(s) rejected (email.ts:159-164, test "js url -> invalid with zero requests"); tests for production/preview/null origin | closed |
| T-45-51 | Elevation of privilege | createInvite sending mail | mitigate | `requireRole(["owner"])` is the first statement (src/lib/dashboard-actions.ts:154), then `inviteFormSchema.safeParse` (z.email, schemas.ts:70-72) and `.toLowerCase()` (:164); dashboard-actions.test asserts `requireRole(['owner'])`, trims/lower-cases, invalid emails create nothing | closed |
| T-45-52 | Denial of service (invite email bombing) | sendInviteEmail | mitigate | `sendInviteEmail` goes through `sendTemplatedEmail` with `source: OWNER_SEND_SOURCE` (email.ts:262-271) so the cap applies; tests "counts invites under the owner's own cap bucket", "returns false and warns without sending when the address is capped" | closed |
| T-45-53 | Information disclosure | invite send failure | mitigate | Owner sees fixed copy "Invite created, but the email didn't send..." (src/app/(dashboard)/dashboard/members/invite-form.tsx:130-132); logs `{ kind, reason }` only (email.ts:220-223,273,276); tests "returns false and logs the reason when Resend fails, never throwing" + afterEach log-content assertion | closed |
| T-45-54 | Information disclosure (enumeration) | signed-out /send-verification-email | mitigate | `sendVerificationEmail` schedules via `after()` and catches every rejection (auth-email.ts:36-42); lifecycle tests "does not wait for the send", "returns the same body for unknown and unverified addresses even when Resend fails" | closed |
| T-45-55 | Denial of service (cap exhaustion / bypass) | per-recipient cap key | mitigate | `capSourceFromRequest` prefers x-vercel-forwarded-for, else first x-forwarded-for, unwraps IPv4-mapped, IPv6 /64, else "unknown" (email.ts:77-87); key = recipient + source (:89-101); owner invites use "owner" (:57,270); tests in "cap source (D-33)". Accepted trade-off in AR-10 | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-45-03 | `EMAIL_FROM` is a constant on the root domain (D-03); DKIM alignment verified in 45-08/45-10 (dkim=pass header.d=thehudsonfam.com, dmarc=pass) | owner (plan-time threat model, 45-01) | 2026-12-13 |
| AR-02 | T-45-SC | No packages installed in this phase (D-02: plain fetch, no Resend SDK) | owner (plan-time threat model, 45-02) | 2026-12-13 |
| AR-03 | T-45-16 | AuthAlert renders a string prop as React text (escaped); no HTML injection path | owner (plan-time threat model, 45-03) | 2026-12-13 |
| AR-04 | T-45-23 | after() failures are caught and logged; preview UAT confirmed delivery of every send type; fallback is removing the handler; timing residual accepted | owner (plan-time threat model, 45-04) | 2026-12-13 |
| AR-05 | T-45-32 | A crafted `?reset=1` / `?verified=1` link shows a benign success notice with no state change | owner (plan-time threat model, 45-06) | 2026-12-13 |
| AR-06 | T-45-33 | Reset token in URL is single-use and expires in 1 h; Referrer-Policy limits leakage; tracking is off (D-07) | owner (plan-time threat model, 45-06) | 2026-12-13 |
| AR-07 | T-45-42 | Editor test sends go to the Resend account's own pre-filled address; no address recorded in the repo | owner (plan-time threat model, 45-09) | 2026-12-13 |
| AR-08 | T-45-45 | Preview UAT creates/changes only owner-controlled accounts on the shared production DB; cleanup done in 45-11 | owner (plan-time threat model, 45-10) | 2026-12-13 |
| AR-09 | T-45-07 (residual) | Recipient cap fails open on DB error (`consumeRecipientCap` catch returns true); Better Auth per-IP limits still apply. Planned in 45-02, recorded as accepted in 45-VERIFICATION (45-REVIEW IN-03) | owner (45-VERIFICATION) | 2026-12-13 |
| AR-10 | T-45-55 (residual) | Many distinct IPs can exceed 3/hour per recipient; chosen so one requester cannot exhaust a member's own budget (D-33, from review WR-01) | owner (D-33) | 2026-12-13 |
| AR-11 | T-45-25 (residual) | `/verify?email=` can display attacker-chosen text on the real domain (escaped, no XSS); 45-REVIEW IN-05 deferred in 45-REVIEW-FIX | owner (45-REVIEW-FIX deferral) | 2026-12-13 |

*Accepted risks do not resurface in future audit runs.*

---

## Open Threats

None. T-45-36 closed 2026-12-13: the live key is "Sending access" limited to thehudsonfam.com.

---

## Unregistered Flags

None. No 45-*-SUMMARY.md has a `## Threat Flags` section, and none mentions new attack surface. The attack surface added after planning (invite email, D-28 background verification sends, D-33 cap source) is covered by T-45-50..T-45-55.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-13 | 56 | 55 | 1 | gsd-security-auditor (ASVS L1; 17 test files re-run, 374/374 pass) |
| 2026-12-13 | 56 | 56 | 0 | orchestrator: T-45-36 closed after a read-only check of the Resend API key (Sending access, thehudsonfam.com) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-13
