---
phase: 45
slug: account-lifecycle-email
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-12
---

# Phase 45 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 45-RESEARCH.md § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest + happy-dom + Testing Library + MSW (existing) |
| **Config file** | existing `vitest.config.*` (setup `src/__tests__/setup.ts`) |
| **Quick run command** | `npx vitest run <touched test file(s)>` |
| **Full suite command** | `npm test` |
| **Estimated runtime** | ~60 seconds full suite |

---

## Sampling Rate

- **After every task commit:** Run the touched test file(s) with `npx vitest run <file>`
- **After every plan wave:** Run `npm test`
- **Before `/gsd:verify-work`:** `npm test`, `npm run lint`, `npx tsc --noEmit` all green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

Filled by the planner per task. The planner maps each requirement to the automated commands below.

| Requirement | Behavior | Test Type | Automated Command | File Exists |
|-------------|----------|-----------|-------------------|-------------|
| ACCT-01 | Reset sends one email for existing user, none for unknown, same 200 body; Resend failure still 2xx (D-22) | integration (memoryAdapter) | `npx vitest run src/__tests__/lib/auth-account-lifecycle.test.ts` | ❌ W0 |
| ACCT-01 | Forgot page: success only on 2xx; 429/5xx/network alerts; invalid email; no success on error | component | `npx vitest run src/__tests__/components/forgot-page.test.tsx` | ❌ W0 |
| ACCT-01 | Reset sets password for Google-only user; revokes other sessions (D-25) | integration | lifecycle file | ❌ W0 |
| ACCT-01 | `/reset` invalid on missing token or `error`; maps `INVALID_TOKEN`, `PASSWORD_TOO_SHORT` | component | `npx vitest run src/__tests__/components/reset-page.test.tsx` | ❌ W0 |
| ACCT-02 | Sign-up: no session, one verification email | integration | lifecycle file | ❌ W0 |
| ACCT-02 | Wrong password on unverified → generic failure, zero sends; right password → `EMAIL_NOT_VERIFIED` + one send | integration | lifecycle file | ❌ W0 |
| ACCT-02 | Verify link sets verified + session → `/verify/complete`; expired/invalid → `?error=`; `expiresIn` 86400 | integration + config | lifecycle file + `src/__tests__/lib/auth-config.test.ts` | ❌ W0 / extend |
| ACCT-02 | `/verify/complete`: error → `/login?error=`, session → `/dashboard`, none → `/login?verified=1`; rejects cross-origin | unit | `npx vitest run src/__tests__/lib/verify-complete.test.ts` | ❌ W0 |
| ACCT-02 / D-23 | Per-recipient cap: 4th send to an address within an hour is skipped, response unchanged | unit | `npx vitest run src/__tests__/lib/email.test.ts` | ❌ W0 |
| ACCT-03 | OWNER_EMAIL email/password: invite required; unverified never promoted; verified promoted on next session | integration | `npx vitest run src/__tests__/lib/auth-integration.test.ts` | extend |
| ACCT-04 | `requireLocalEmailVerified ?? true` in dist; linking enabled; no `trustedProviders` | config/parity | `npx vitest run src/__tests__/lib/auth-config.test.ts` | extend |
| ACCT-04 | Error codes → branded copy; `/login` default `googleFailed`; `/signup` keeps invite fallback | unit | `npx vitest run src/__tests__/lib/auth-errors.test.ts` | extend |
| D-05/D-08 | Resend payload pin, errors, idempotency key, escaping, missing key throws | unit (MSW) | `npx vitest run src/__tests__/lib/email.test.ts` | ❌ W0 |
| D-05 | `RESEND_API_KEY` in boot env validation | unit | `npx vitest run src/__tests__/lib/env.test.ts` | extend |
| UI-SPEC | Email hex values pinned to globals.css | unit | `npx vitest run src/__tests__/lib/email-template-colors.test.ts` | ❌ W0 |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/email.test.ts` — send helper, cap, escaping, errors
- [ ] `src/__tests__/lib/email-template-colors.test.ts` — hex ↔ globals.css
- [ ] `src/__tests__/lib/auth-account-lifecycle.test.ts` — real Better Auth with memoryAdapter
- [ ] `src/__tests__/lib/verify-complete.test.ts` — redirect routing
- [ ] Component tests for forgot / reset / verify / login alert states (mock `@/lib/auth-client`)
- [ ] Extend `env.test.ts`, `auth-config.test.ts`, `auth-errors.test.ts`, `auth-integration.test.ts`

Framework install: none.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real verification + reset emails arrive and links work on preview | ACCT-01, ACCT-02 | Needs real Resend send and inbox | Preview deploy: sign up via invite, receive verify email, click; forgot → reset email → set password |
| Existing unverified account sign-in auto-sends a link | ACCT-02 | Real inbox | Sign in as a kept UAT test member (D-15) with the right password |
| Google ↔ email/password linking, refused when unverified | ACCT-04 | Real Google OAuth | Google sign-in for a verified password account links; for an unverified one lands on `/login` with `verifyFirstGoogle` copy |
| DKIM/DMARC alignment on first send | D-03 | Mail headers | Inspect received headers: `dkim=pass header.d=thehudsonfam.com`, `dmarc=pass` |
| Hosted templates render per UI-SPEC | D-08/D-09 | Built in Resend dashboard | Send test of each template; visual check against UI-SPEC |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
