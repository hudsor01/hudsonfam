# Phase 45: Account Lifecycle & Email - Research

**Researched:** 2026-12-12
**Domain:** Better Auth 1.7.29 email verification, password reset, account linking; Resend REST transactional email
**Confidence:** HIGH for Better Auth behaviour (read from the installed dist), MEDIUM for Resend template aliases and DNS record shapes (docs are thin; both need a confirm-at-build check)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Resend sends all transactional email. Owner is on Pro ($20/mo): 50,000 emails/month, no daily cap, 10 domains, 5 webhook endpoints, hosted templates, per-domain open/click tracking, automatic suppression list.
- **D-02:** Call Resend's REST API directly with `fetch` (`POST https://api.resend.com/emails`, `Authorization: Bearer ...`). No SDK, no new npm package. The send helper is `server-only` and returns typed results for expected failures. Use an `Idempotency-Key` per logical send where it helps (24 h window).
- **D-03:** Sender is `The Hudson Family <hello@thehudsonfam.com>` from the root domain. Resend's DKIM must sign as `d=thehudsonfam.com` because DMARC is strict (`p=quarantine`, `adkim=s`, `aspf=s`). Return-path SPF alignment will not pass strict `aspf`, so DKIM alignment carries DMARC. Research confirms Resend's DKIM `d=` and return-path setup and that the root SPF (Cloudflare include, `-all`) needs no change.
- **D-04:** Replies to `hello@thehudsonfam.com` go through existing Cloudflare Email Routing (MX stays `route1-3.mx.cloudflare.net`). Resend is send-only: no inbound, no MX change, no webhook route.
- **D-05:** `RESEND_API_KEY` is required in every environment, local dev included. Missing key fails loudly: add to boot env validation (`src/lib/env.ts` `REQUIRED_SERVER_ENV`), and the send helper errors. Never silently skip, never log links instead of sending. Planner decides whether local dev throws at boot or at first send.
- **D-06:** Preview deployments send real emails. Same key in Vercel Preview scope. Previews share the production DB.
- **D-07:** Open and click tracking OFF on the sending domain.
- **D-08:** Resend-hosted templates, sent by alias with `template: { id: <alias>, variables: {...} }`. Two templates: verify-email and reset-password. Variables in Resend's format (ASCII, underscore, <=50 chars, no reserved names). Code sends exactly the agreed variables; a unit test pins the payload.
- **D-09:** Claude builds and publishes both templates in the owner's Resend dashboard via Claude-in-Chrome. Claude never creates, sees or types the API key (owner creates it and puts it in Vercel Production + Preview and `.env.local`). Adding Resend DNS records in Cloudflare is a settings change: Claude does it in Chrome only on the owner's explicit go at that step, otherwise gives exact records.
- **D-10:** Research must confirm hosted templates are available on Pro and sendable via REST by alias. If not, fall back to repo-held simple branded HTML plus plain text, and say so before planning continues.
- **D-11:** Reset link lasts 1 hour; verification link lasts 24 hours.
- **D-12:** `emailAndPassword.requireEmailVerification: true`. New sign-ups get a verification email and no session until verified. `/verify` becomes a real "check your email" page with resend.
- **D-13:** An unverified account trying to sign in is refused with branded "check your email" copy and a fresh verification link is sent automatically (`sendOnSignIn` or equivalent). Resend action available after a cooldown, respecting DB rate limiting.
- **D-14:** Clicking the verification link verifies and signs the user straight in, landing on `/dashboard` (`autoSignInAfterVerification` or equivalent).
- **D-15:** Production's only 2 unverified email/password accounts are the owner's own UAT test members. Keep for Phase 45 preview UAT, delete afterwards with a one-off statement (owner runs, or Claude on explicit go). No backfill or bulk-verify migration.
- **D-16:** Owner promotion already enforced by Phase 41 (verified-only in the invite bypass, `create.after`, `session.create.after`). Phase 45 adds tests: an email/password account for `OWNER_EMAIL` still needs an invite; is promoted only after it verifies, on its next session; never while unverified.
- **D-17:** A Google sign-in matching an existing email/password account links automatically only if the existing account's email is already verified. If unverified, refuse with branded copy like "Verify your email first, then sign in with Google". Research establishes how `account.accountLinking` behaves; add a hook only if not native. Linking never runs `user.create`, so the invite gate is unaffected.
- **D-18:** A Google-only user adds a password through the existing "Forgot password?" flow. Research confirms `resetPassword` creates a credential account when none exists; fallback is a dashboard "Set a password" control. Flag before planning.
- **D-19:** The owner account may also add a password through the same flow, same rules. Owner Google sign-in unchanged.
- **D-20:** Forgot-password (ACCT-01, closes Phase 44 WR-03): every request for a well-formed email shows the same generic "if an account exists" success. Real errors shown honestly: rate limited (`AUTH_COPY.rateLimited`), network/server/email-provider failure, invalid input. None may reveal whether an account exists.
- **D-21:** Every new Better Auth error code reachable in these flows gets branded copy in `src/lib/auth-errors.ts` (`AUTH_COPY` plus mapper); Google errors keep landing on `/login` via `onAPIError.errorURL`. Includes unverified sign-in, unverified-account Google link, expired/invalid verification and reset tokens, account-linking codes. Folds in Phase 44 WR-06 (non-429 Google failure on `/login` currently shows no message).

### Claude's Discretion
- Send helper / template alias / variable name organisation (`src/lib/email.ts` or similar); `from` as constant or env var; idempotency-key strategy.
- Exact UI copy/layout within existing auth-page patterns (the approved UI-SPEC settles it).
- Resend cooldown length; whether touched auth forms move to TanStack Form + zod (QA-05, only if cheap).
- Password policy: keep Better Auth defaults unless research shows a concrete problem now that the owner can hold a password.

### Deferred Ideas (OUT OF SCOPE)
- Resend inbound email with webhook forwarding.
- Account deletion and a general account-settings page.
- Phase 44 review WR-02, WR-04, WR-05 (quick tasks); WR-01 canonical host stays in Phase 47.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ACCT-01 | Reset a forgotten password via emailed link; forgot page shows real errors without revealing account existence | `requestPasswordReset` always returns the generic success (password.mjs:60-97); `sendResetPassword` + `resetPasswordTokenExpiresIn: 3600`; send failures are swallowed by `runInBackgroundOrAwait` (see Open Question 1); client 429/400/5xx mapped in the page |
| ACCT-02 | New email/password account cannot sign in until verified | `requireEmailVerification: true` plus `emailVerification.{sendVerificationEmail, sendOnSignUp, sendOnSignIn, autoSignInAfterVerification, expiresIn: 86400}`; EMAIL_NOT_VERIFIED only after password check (sign-in.mjs:334-353) |
| ACCT-03 | `OWNER_EMAIL` promotion only for verified email | Already enforced in `src/lib/auth-hooks.ts` (inviteGateBefore:223, inviteFinalizeAfter:268, ownerPromoteOnSession:314); verify-email auto-sign-in runs `session.create.after` after `emailVerified=true` is written (email-verification.mjs:287-308); add tests |
| ACCT-04 | Email/password and Google share an account; OAuth errors land on branded page | Native: `requireLocalEmailVerified` defaults true (link-account.mjs:171-172), refusal surfaces as `?error=account_not_linked` (callback.mjs:167-169); reset creates a credential account for Google-only users (utils/password.mjs:35-41); map codes in `auth-errors.ts` |
</phase_requirements>

## Summary

Better Auth 1.7.29 already does almost all of the hard security work natively. Account linking (D-17) needs no custom hook: `account.accountLinking.requireLocalEmailVerified` defaults to `true`, so a Google sign-in is only linked to an existing email/password user whose `emailVerified` is already true; otherwise it redirects to `/login?error=account_not_linked` and does NOT flip the local user to verified. Password reset (D-18) already creates a credential account when the user has none, so the "Forgot password?" flow adds a password to a Google-only account and no dashboard "Set a password" control is needed. `EMAIL_NOT_VERIFIED` is only thrown after the password hash check passes, and `sendOnSignIn` exists and sends before throwing.

Four things are NOT what the specs assume and must be planned for: (1) the verification-token error redirect goes to the `callbackURL` carried in the link, not to `onAPIError.errorURL`, so a link built with `callbackURL=/dashboard` sends an expired-link user to `/dashboard?error=...` and the code is lost when the dashboard bounces them to `/login`; use an intermediate `/verify/complete` route (below). (2) `emailVerification.expiresIn` defaults to 1 hour, so D-11's 24 h must be set explicitly. (3) Send failures inside `sendResetPassword` and `sendOnSignIn` are swallowed by Better Auth (`runInBackgroundOrAwait` catches and logs), so "email-provider failure shown honestly" (D-20) is only achievable on `/send-verification-email`; for reset it would also be an enumeration oracle, so recommend not surfacing it (Open Question 1). (4) `signIn.email` and `signUp.email` build the verification link from the request's `callbackURL`, defaulting to `/`, so the clients must pass one (or the send function must rewrite it, recommended).

Resend: the send-email reference documents `template: { id, variables }` where `id` is a "published template ID or alias", with variables as letters/digits/underscore keys up to 50 chars. With `template`, `html`/`text`/`react` are rejected, and `from`/`subject`/`reply_to` in the payload override the template defaults. Hosted templates work through the same `/emails` endpoint on every plan the docs describe; the pricing page does not list templates as plan-gated. The editor syntax is triple braces (`{{{NAME}}}`), which does not HTML-escape, so user-controlled `user_name` must be escaped server-side before sending. The one unconfirmed item is where the dashboard exposes the alias field; the plan should schedule a confirm-at-build checkpoint with "send by template id" as the fallback (still hosted templates, not the repo-HTML fallback).

**Primary recommendation:** Configure `emailAndPassword` + `emailVerification` (24 h) + `sendResetPassword` against a small `server-only` `src/lib/email.ts` fetch helper, rewrite every verification link's `callbackURL` to a `/verify/complete` redirect route, rely on native linking defaults (pinned by a dist-parity test), and never put the account-existence signal in any error the user can see.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Token creation, verification, password write | API / Backend (Better Auth route handler `/api/auth/*`) | Database | Tokens are a signed JWT (verify) and a `verification` row (reset); all state changes server-side |
| Email transport (Resend call) | API / Backend (`server-only` helper) | External (Resend) | API key never leaves the server; called from Better Auth callbacks |
| Account linking and owner promotion rules | API / Backend (Better Auth core + `auth-hooks.ts`) | Database | Security decision, must not live in the browser |
| Verify-link outcome routing (`/verify/complete`) | Frontend Server (RSC redirect) | API | Needs to read `?error=` and session cookie, then redirect; no client JS needed |
| Forms, countdown, copy, error mapping | Browser / Client (auth pages) | — | Existing client pages call `authClient`; copy comes from `auth-errors.ts` |
| Rate limiting of email endpoints | API / Backend (Better Auth DB limiter) | Database (`rateLimit` table) | Already DB-backed (Phase 44) |
| Template design | External (Resend dashboard) | Repo (variable contract + hex pin test) | D-08/D-09 |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| better-auth | 1.7.29 (pinned, installed) [VERIFIED: node_modules/better-auth/package.json] | Verification, reset, linking | Already the auth layer; all needed options exist in this version |
| Resend REST API | `POST https://api.resend.com/emails` | Transactional email | D-01/D-02, no SDK |
| zod | ^4.6.7 (installed) | Validate recipient and payload before send | Already used (`env.ts`, `schemas.ts`) |
| vitest 5.1.2 + msw ^3.0.9 (installed) | — | Unit tests; mock `fetch` to Resend via MSW | Existing harness (`src/__tests__/mocks/server.ts`) |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `next/server` `after` | next 16.5.0 (installed) | Optional `advanced.backgroundTasks.handler` so sends do not delay the response | Timing-equalisation for reset (Pattern 4); verify it works in the route-handler context |
| `node:crypto` | built-in | sha256 for idempotency key derivation | Idempotency keys |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Raw `fetch` | `resend` npm SDK | Forbidden by D-02 |
| Hosted template by alias | Template by UUID id | Fallback if the dashboard editor has no alias field; still hosted |
| Hosted templates | Repo HTML + text | Only if hosted templates turn out unusable; not needed per docs |

**Installation:** none. No new packages (D-02).

**Version verification:** `better-auth` 1.7.29 read from `node_modules/better-auth/package.json`. No npm registry lookups needed.

## Package Legitimacy Audit

No external packages are installed in this phase (D-02). slopcheck not run; nothing to audit.

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
SIGN-UP / SIGN-IN / RESEND                        FORGOT PASSWORD
 /signup  /login  /verify (resend)                 /forgot
     |        |        |                               |
     v        v        v                               v
 POST /api/auth/sign-up/email                  POST /api/auth/request-password-reset
 POST /api/auth/sign-in/email                      (redirectTo=/reset)
 POST /api/auth/send-verification-email                |
     |   [hooks.before: guardAuthPaths (invite gate    |  [rate limit 3/60s per IP+path]
     |    only on sign-up); DB rate limit]             |  user missing? -> generic 200, no send
     v                                                 v  user found -> verification row, sendResetPassword
 sign-in: password check FIRST -> if unverified:   sendResetPassword({user,url}) -> src/lib/email.ts
   sendOnSignIn -> send, then 403 EMAIL_NOT_VERIFIED       |
 sign-up: user+credential created, no session,             v
   sendOnSignUp -> send                              Resend POST /emails {template:{id:"reset-password",
     |                                                          variables:{user_name,action_url}}}
     v                                                 |
 sendVerificationEmail({user,url}) -> src/lib/email.ts v
   url callbackURL rewritten to /verify/complete   user's inbox
     |                                                 |
     v                                                 v GET /api/auth/reset-password/:token?callbackURL=/reset
 Resend POST /emails {template:{id:"verify-email"...}}   -> 302 /reset?token=...  (or ?error=INVALID_TOKEN)
     |                                                 v
     v user's inbox                              /reset page -> POST /api/auth/reset-password {newPassword, token}
 GET /api/auth/verify-email?token=JWT&callbackURL=/verify/complete     -> consume token, revoke sessions,
     | ok: emailVerified=true, createSession (session.create.after       create-or-update credential account
     |      -> ownerPromoteOnSession), Set-Cookie, 302 /verify/complete  -> /login?reset=1
     | bad: 302 /verify/complete?error=TOKEN_EXPIRED|INVALID_TOKEN
     v
 /verify/complete (RSC): error? -> /login?error=CODE ; else session? -> /dashboard : /login

GOOGLE
 /login -> signIn.social -> Google -> /api/auth/callback/google -> handleOAuthUserInfo
   no user: create (invite gate) ; user exists + local emailVerified: link ; user exists + unverified:
   redirect /login?error=account_not_linked  (onAPIError.errorURL, or errorCallbackURL on previews)
```

### Recommended Project Structure
```
src/lib/
├── email.ts              # server-only: sendTemplatedEmail(), template alias constants, variable builder, HTML-escape
├── auth-errors.ts        # + new codes/copy/mapper (pure module, no imports)
├── auth-hooks.ts         # unchanged for D-17 (native); owner-promotion tests added
├── env.ts                # + RESEND_API_KEY in REQUIRED_SERVER_ENV and SERVER_ENV_SCHEMA
src/app/(auth)/
├── verify/page.tsx       # client, Suspense, ResendVerification
├── verify/complete/page.tsx  # RSC redirect router (error -> /login?error, session -> /dashboard)
├── resend-verification.tsx   # shared client control (cooldown)
└── auth-alert.tsx        # + variant
src/__tests__/lib/
├── email.test.ts         # payload pin, error mapping, idempotency, escape
├── email-template-colors.test.ts   # hex pin to globals.css
├── auth-account-lifecycle.test.ts  # memoryAdapter real Better Auth behaviour
```

### Pattern 1: Better Auth config (verified against 1.7.29 types)
**What:** All options below exist in `@better-auth/core/dist/types/init-options.d.mts`. [VERIFIED: init-options.d.mts:626-790]
```typescript
// src/lib/auth.ts (additions)
emailAndPassword: {
  enabled: true,
  requireEmailVerification: true,            // sign-in.mjs:341
  resetPasswordTokenExpiresIn: 3600,         // default is 3600 but set explicitly (D-11); password.mjs:73
  revokeSessionsOnPasswordReset: true,       // default false; utils/password.mjs:34
  sendResetPassword: async ({ user, url }) => {
    await sendResetPasswordEmail({ user, url }); // helper builds {user_name, action_url}
  },
},
emailVerification: {
  expiresIn: 60 * 60 * 24,                   // default 3600; MUST be set for D-11
  sendOnSignUp: true,                        // also the default when requireEmailVerification is true (sign-up.mjs:247)
  sendOnSignIn: true,                        // sign-in.mjs:343
  autoSignInAfterVerification: true,         // email-verification.mjs:289
  sendVerificationEmail: async ({ user, url }) => {
    await sendVerificationEmail({ user, url: withVerifyCallback(url) });
  },
},
account: {
  accountLinking: { enabled: true },         // default true; do NOT set deprecated requireLocalEmailVerified (default true)
},
```
`sendVerificationEmail` signature: `({ user, url, token }, request?) => Promise<void>` (init-options.d.mts:632-648). `sendResetPassword`: `({ user, url, token }, request?) => Promise<void>`.

### Pattern 2: Rewrite the verification link's callbackURL
**What:** Every verification link is built as `${baseURL}/verify-email?token=JWT&callbackURL=<encoded>` where callbackURL is whatever the caller sent, default `/` (email-verification.mjs:30-31, sign-in.mjs:344-346, sign-up.mjs:250-254, link-account.mjs:399). The invalid/expired-token branch redirects to that same callbackURL with `?error=CODE` (email-verification.mjs:167-174, 178-181), NOT to `onAPIError.errorURL`. Rewrite in one place so sign-up, sign-in, resend and OAuth dispatch all behave identically:
```typescript
export function withVerifyCallback(url: string): string {
  const u = new URL(url);
  u.searchParams.set("callbackURL", "/verify/complete");
  return u.toString();
}
```
`/verify/complete` (server component) reads `searchParams.error`: if present `redirect("/login?error=" + encodeURIComponent(code))`; otherwise `getSession()` ? `redirect("/dashboard")` : `redirect("/login")`. The `callbackURL` is relative so `originCheck` passes (`isTrustedOrigin(url, {allowRelativePaths:true})`, origin-check.mjs:100-103). This satisfies D-14 and makes the UI-SPEC's "invalid/expired verification token lands on /login" true.

### Pattern 3: Send helper contract (`src/lib/email.ts`)
```typescript
import "server-only";
import { createHash } from "node:crypto";

const TEMPLATE = { verify: "verify-email", reset: "reset-password" } as const;
const FROM = "The Hudson Family <hello@thehudsonfam.com>";

export type SendResult =
  | { ok: true; id: string }
  | { ok: false; reason: "config" | "rate_limited" | "quota" | "invalid" | "provider" | "network" };

export async function sendTemplatedEmail(a: {
  kind: keyof typeof TEMPLATE; to: string; userName: string; actionUrl: string; token: string;
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return { ok: false, reason: "config" };           // D-05: caller throws, never skips
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `${a.kind}/${createHash("sha256").update(a.token).digest("hex").slice(0, 40)}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [a.to],
        template: { id: TEMPLATE[a.kind], variables: { user_name: a.userName, action_url: a.actionUrl } },
      }),
    });
  } catch { return { ok: false, reason: "network" }; }
  // 429 rate_limit_exceeded / daily|monthly_quota_exceeded, 400/422 validation, 401/403 key or domain, 5xx
  ...
}
```
Source for body shape and rules: https://resend.com/docs/api-reference/emails/send-email [CITED]. Send exactly the two variables, no `html`/`text` (rejected with `template`), no `subject` (template default; override allowed). The `Idempotency-Key` is derived from a hash of the token, never the token itself.

### Pattern 4: Timing equalisation (recommended, MEDIUM)
`requestPasswordReset` returns immediately for an unknown email but awaits the Resend call for a known one, a latency oracle (password.mjs:60-72 vs 88-92). Better Auth supports `advanced.backgroundTasks.handler` (create-context.mjs:213-224): when set, `runInBackgroundOrAwait` hands the promise to the handler and returns immediately. Use Next's `after`:
```typescript
import { after } from "next/server";
advanced: { backgroundTasks: { handler: (p) => after(p) } },
```
Caveat: `after` throws outside a request scope; Better Auth is only invoked from the `/api/auth/[...all]` route handler and `auth.api.*` calls inside request scope, but any unit test that calls `auth.api.requestPasswordReset` must mock `next/server` or the config must be conditional. Note `/send-verification-email`'s `sendVerificationEmailFn` is awaited directly, not via this handler (email-verification.mjs:32), so the resend control still gets honest failures. [ASSUMED: `after` works as the handler on Vercel; confirm in the preview UAT]

### Anti-Patterns to Avoid
- **Building email links yourself:** use the `url` Better Auth passes; it is baseURL-correct per environment (preview host on previews, apex in production).
- **Logging `url` or `token`:** they are bearer credentials. Log reason codes and user id only.
- **Surfacing per-recipient provider failures from `/request-password-reset`:** enumeration oracle (see Open Question 1).
- **Setting `requireLocalEmailVerified: false` or adding `trustedProviders`:** removes the D-17 protection; unnecessary.
- **Rendering `error.message` from Better Auth:** map codes only.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Verification token | Custom JWT/token table | Better Auth `/verify-email` (HS256 JWT, `userId` bound) | Handles expiry, user binding, session creation |
| Reset token | Custom token store | Better Auth `verification` rows (`reset-password:<token>`, consumed in the reset transaction) | Single-use, transactional with session revocation |
| Account linking guard (D-17) | `hooks.before` on `/callback/:id` | Native `requireLocalEmailVerified` default | Verified in dist; a hook would duplicate and risk drift |
| Credential creation for Google-only user (D-18) | Dashboard "Set password" | `resetPassword` | `resetCredentialPassword` creates the credential account |
| Enumeration timing floor on resend | Own sleep | Better Auth's 500 ms floor (email-verification.mjs:105-116) | Already there |
| Per-IP throttling of email endpoints | Own counter | Existing DB limiter, built-in special rule 3 per 60 s per IP+path for `/request-password-reset` and `/send-verification-email` (rate-limiter/index.mjs:305-318) | Already active in production builds |
| Email HTML | Repo HTML | Resend hosted templates (D-08) | Decided |
| OKLCH to hex conversion | Converter | Read the plain hex tokens in `globals.css :root` | Tokens are hex (see Q9) |

## Runtime State Inventory

Not a rename/refactor phase. Relevant runtime state notes:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | 2 unverified email/password test members in production (D-15); all other email/password users are verified or Google-only | None for backfill. After preview UAT, delete the 2 rows by a one-off statement (owner or Claude on explicit go). Neon access here is SELECT-only. |
| Live service config | Resend domain, API key, templates, tracking toggle (dashboard); Cloudflare DNS records; Vercel env `RESEND_API_KEY` (Production + Preview) | Manual/Chrome steps with owner checkpoints (D-09) |
| OS-registered state | None | None, verified by scope (no tasks, no pm2) |
| Secrets/env vars | New `RESEND_API_KEY`; CI keeps `DATABASE_URL` unset so tests must not require the key | Add to `.env.local` and Vercel by owner; CI tests mock `fetch` and fabricate env |
| Build artifacts | None | None |

## Common Pitfalls

### Pitfall 1: Expired verify link loses its error code
**What goes wrong:** `callbackURL=/dashboard` makes the error redirect `/dashboard?error=TOKEN_EXPIRED`; `requireRole` then redirects to `/login` with no code, so UI-SPEC's "Verification link invalid" alert never shows.
**How to avoid:** Pattern 2 (`/verify/complete`).
**Warning signs:** Test for expired token reaches `/login` with no `error` param.

### Pitfall 2: Verification expiry silently 1 hour
**What goes wrong:** `emailVerification.expiresIn` defaults to 3600 (init-options.d.mts:670-675) while the email copy says 24 hours.
**How to avoid:** Set `expiresIn: 86400`; test asserts `auth.options.emailVerification.expiresIn === 86400` and (memoryAdapter) that a decoded token's `exp - iat` is 86400.

### Pitfall 3: Link default lands on `/`
**What goes wrong:** `signIn.email` and `signUp.email` in the current pages send no `callbackURL`; links default to `/`.
**How to avoid:** Rewrite centrally (Pattern 2). Do not rely on each client call remembering it.

### Pitfall 4: `account_not_linked` is lowercase and a catch-all
**What goes wrong:** The linking refusal arrives as `?error=account_not_linked` (callback.mjs:167-169; `"account not linked".split(" ").join("_")`). It also fires when linking is disabled or the provider email is unverified, not only for an unverified local user.
**How to avoid:** `normalizeAuthErrorCode` already uppercases; map `ACCOUNT_NOT_LINKED` to `verifyFirstGoogle`. Other redirect codes to map to `googleFailed`: `unable_to_link_account`, `email_does_not_match`, `account_already_linked_to_different_user`, `email_not_found`, `email_not_verified`, `access_denied`, `state_mismatch`, `invalid_callback_request`, `state_not_found`, `internal_server_error` (oauth2/errors.mjs:11-23, callback.mjs:53-75).

### Pitfall 5: Untrusted display name in the email
**What goes wrong:** Resend editor variables use triple braces `{{{x}}}` (unescaped). `user.name` is user-controlled, so a crafted name injects HTML into mail delivered to a third party (an invited address, or an existing unverified account an attacker can trigger a resend for).
**How to avoid:** HTML-escape `& < > " '`, strip control characters, trim, cap at 80 chars, fall back to `there` before sending. Test with `<a href=...>`. [ASSUMED: triple braces do not escape; confirm in the editor whether double braces escape and prefer that if so]

### Pitfall 6: Sign-up for an existing email returns a fake success
**What goes wrong:** With `requireEmailVerification`, duplicate sign-up returns a synthetic user and no email is sent (sign-up.mjs:155,195-208). `/signup` then routes to `/verify` saying "we sent a link". (The invite gate runs first, so only an invited address reaches it.)
**How to avoid:** Accept (non-disclosing). The `/verify` resend works for unverified accounts, and for verified ones the user can sign in. Optionally use `onExistingUserSignUp` later; not required.

### Pitfall 7: Link scanners
**What goes wrong:** Mail security scanners GET the verify link before the user. That verifies the account (the scanner gets the session cookie, not the user); the user's later click hits the "already verified" branch with no session (email-verification.mjs:279-285). `/verify/complete` then sends them to `/login`.
**How to avoid:** `/verify/complete` redirects session-less users to `/login` (optionally `?verified=1` with an info alert, a small UI-SPEC addition; flag to owner). Reset links are scanner-safe: the GET does not consume the token, the POST does (password.mjs:131-133 vs 168).

### Pitfall 8: `rateLimit` config test is an exact match
`src/__tests__/lib/auth-config.test.ts` asserts `rateLimit` equals `{ storage:'database', customRules:{'/get-session':false} }`. Any change to `customRules` must update it. The built-in 3-per-60 s rules need no config.

### Pitfall 9: `RESEND_API_KEY` in env validation breaks existing tests
`env.test.ts` `fullEnv()` and the CI-shape assertion enumerate `REQUIRED_SERVER_ENV`. Add the key to the fixture and `SERVER_ENV_SCHEMA`. CI never boots `instrumentation`, so CI needs no secret.

### Pitfall 10: Reset does not verify the email
A user with an unverified email/password account who resets still cannot sign in until verified; the next sign-in sends a link (`sendOnSignIn`). Acceptable; do not auto-verify on reset in this phase.

## Code Examples

### D-18/D-19 behaviour (reset creates a credential for a Google-only user)
```javascript
// Source: node_modules/better-auth/dist/utils/password.mjs:31-46
if (!await ctx.context.internalAdapter.findCredentialAccount(userId)) {
  await ctx.context.internalAdapter.createAccount({
    userId, providerId: "credential", accountId: userId, password: passwordHash });
  return;
}
```

### Unverified sign-in order (answers the UI-SPEC planner note)
```javascript
// Source: node_modules/better-auth/dist/api/routes/sign-in.mjs:334-353
if (!await ctx.context.password.verify({ hash: currentPassword, password })) {
  throw APIError.from("UNAUTHORIZED", BASE_ERROR_CODES.INVALID_EMAIL_OR_PASSWORD); // wrong password: generic, no send
}
if (requireEmailVerification && !user.emailVerified) {
  if (sendOnSignIn) { /* build token + url, await sendVerificationEmail(...) */ }
  throw APIError.from("FORBIDDEN", BASE_ERROR_CODES.EMAIL_NOT_VERIFIED);
}
```
Missing user / no credential also hashes the password and returns `INVALID_EMAIL_OR_PASSWORD` (sign-in.mjs:321-332), so the response is identical to a wrong password.

### Hex pin test (Q9)
```typescript
// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { EMAIL_COLORS } from "@/lib/email-colors"; // or constants exported beside the template contract

function rootTokens(css: string): Record<string, string> {
  const root = css.match(/:root\s*\{([^}]*)\}/)![1];
  return Object.fromEntries([...root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1], m[2].toLowerCase()]));
}
it("email hex values equal globals.css tokens", () => {
  const t = rootTokens(readFileSync("src/styles/globals.css", "utf8"));
  expect(EMAIL_COLORS).toEqual({
    background: t.background, card: t.card, border: t.border, foreground: t.foreground,
    primary: t.primary, primaryForeground: t["primary-foreground"], mutedForeground: t["muted-foreground"],
  });
});
```
The tokens are plain 6-digit hex in `:root` (globals.css:138-168), not OKLCH (only the shared palette in `@theme` uses OKLCH, and the email uses none of those). The UI-SPEC values all match: background `#faf4ea`, card `#fffdf8`, border `#eadfce`, foreground `#43342a`, primary `#c0673f`, primary-foreground `#fffdf8`, muted-foreground `#7a6a5a`. Because the templates live in Resend (not the repo), the repo-side contract is a constants module (`EMAIL_COLORS`) plus a checked-in copy of the template HTML source under e.g. `docs/` or `.planning/`, and the test pins the constants to the tokens; a second assertion can scan that checked-in HTML for each hex and for no other `#xxxxxx`.

### MSW Resend mock
```typescript
// @vitest-environment node
import { http, HttpResponse } from "msw";
import { server } from "../mocks/server";
server.use(http.post("https://api.resend.com/emails", async ({ request }) => {
  const body = await request.json();
  expect(request.headers.get("authorization")).toBe("Bearer test-key");
  expect(body).toEqual({ from: "...", to: ["a@example.com"],
    template: { id: "verify-email", variables: { user_name: "there", action_url: "https://..." } } });
  return HttpResponse.json({ id: "email-id" });
}));
```
`setup.ts` runs `onUnhandledRequest: 'warn'`; override per test with `server.use`, return `HttpResponse.json({name:"rate_limit_exceeded",...},{status:429})` and `HttpResponse.error()` for the network case. `handlers.ts` is currently an empty list.

## Answers to the Research Questions

**1. (D-10) Hosted templates by alias on Pro.** Yes for the API shape: `template: { id, variables }` on `POST /emails`, `id` is a "published template ID or alias"; only published templates send; `html`/`text`/`react` alongside `template` return a validation error; `from`, `subject`, `reply_to` in the payload override template defaults; a missing variable without a fallback fails validation; values are strings up to 2,000 chars or numbers. [CITED: https://resend.com/docs/api-reference/emails/send-email, https://resend.com/docs/dashboard/templates/template-variables, https://resend.com/docs/dashboard/templates/create-template] Plan availability: the pricing page lists no template gating, and the Pro plan is what the owner has; confirm by seeing the Templates page in the dashboard at the build step. Variable syntax in the editor: triple braces, inserted by typing `{{` or via the commands palette (`{{{PRODUCT}}}` in the docs). Keys: letters, digits, underscores, up to 50 chars; reserved `FIRST_NAME`, `LAST_NAME`, `EMAIL`, `UNSUBSCRIBE_URL` (API reference also lists `RESEND_UNSUBSCRIBE_URL`, `contact`, `this`); docs call upper-case "common", not required. The docs do not say whether variables work in the subject/preheader or in `href`, and whether triple braces escape. The create-template API has an optional `alias`; the get/update/publish endpoints take "id or alias". I could not find where the dashboard editor exposes an alias. **Decision:** keep D-08 (hosted, by alias). At the Chrome build step, confirm the alias field; if absent, send by the template id (a constant) and keep the rest unchanged. Keep `user_name`/`action_url` (UI-SPEC); if the editor rejects lowercase, switch to `USER_NAME`/`ACTION_URL` in the template and the test together. The repo-HTML fallback is not needed.

**2. (D-18) `resetPassword` for a Google-only user.** Yes, it creates the credential account. `resetPassword` calls `resetCredentialPassword`, which creates `{providerId:"credential", accountId:userId, password}` when `findCredentialAccount` returns nothing (utils/password.mjs:35-41; called from password.mjs:167). `requestPasswordReset` finds the user by email with accounts and sends regardless of which accounts exist (password.mjs:59-92). No `setPassword` endpoint exists in 1.7.29 (grep of dist finds none), but none is needed, so no fallback control is required. The reset page copy "If you signed in with Google, this adds a password too" is accurate. `revokeSessionsOnPasswordReset: true` also signs out the user's other sessions (including the Google session) on reset; acceptable and safer.

**3. (D-17) Account linking.** Native and correct. In `handleOAuthUserInfo` (oauth2/link-account.mjs:166-178): if an existing user has no linked account for the provider, linking is refused when any of: provider untrusted and Google `emailVerified` false; `requireLocalEmailVerified` (default **true**, line 171) and the local user's `emailVerified` is false; `accountLinking.enabled === false`; `disableImplicitLinking === true`. Refusal returns `error: "account not linked"`, which callback.mjs:167-169 turns into `redirectOnError("account_not_linked")` to the state's `errorURL` (here `/login` or the absolute preview `/login`). Google's verified email does NOT flip the local user to verified on a refused link (the flip at line 224 is after the link, and the link is refused first). When linking succeeds (local verified + Google verified), `updateUserInfoOnLink` is not enabled so name/image are untouched. Default `trustedProviders` is `[]` (context/helpers.mjs:157-160); do not add `google`, it adds nothing for verified Google profiles and weakens the unverified-provider-email branch. `allowDifferentEmails` only affects explicit `linkSocial` (link-account.mjs:72), not this path. The option is `@deprecated` ("the gate will become unconditional") so the safe posture is to leave it unset and add a dist-parity test asserting `requireLocalEmailVerified ?? true` still appears in `dist/oauth2/link-account.mjs` (same technique as the existing HKDF parity test) plus a preview-UAT case with an unverified account. No custom hook is needed; the invite gate is unaffected (existing user, no `user.create`).

**4. `EMAIL_NOT_VERIFIED` ordering and `sendOnSignIn`.** Confirmed. Sequence in `signInEmail`: user and credential lookup (hashing the supplied password on miss to equalise timing), password verify, then the `requireEmailVerification && !emailVerified` branch (sign-in.mjs:321-353). A wrong password never reaches the branch, so no link is sent and the response is the generic `INVALID_EMAIL_OR_PASSWORD`. `sendOnSignIn` exists (init-options.d.mts:660-665, default false) and, when true, builds a token with the configured `expiresIn`, a link with `ctx.body.callbackURL` or `/`, awaits `sendVerificationEmail` through `runInBackgroundOrAwait` (errors swallowed and logged), and then throws `403 EMAIL_NOT_VERIFIED`. Sign-in rate limit (3 per 10 s per IP) bounds repeated sends, and the sends only occur after a correct password. A test with the existing memoryAdapter pattern: wrong password gives `INVALID_EMAIL_OR_PASSWORD` and zero sends; right password on an unverified user gives `EMAIL_NOT_VERIFIED` and exactly one send.

**5. `emailVerification` and `emailAndPassword` options (1.7.29).**

| Option | Value in 1.7.29 | Evidence |
|---|---|---|
| `sendVerificationEmail({user,url,token}, request?)` | Required for verification; if absent, sign-in throws `EMAIL_NOT_VERIFIED` without sending | init-options.d.mts:632-648; sign-in.mjs:342 |
| `sendOnSignUp` | default follows `requireEmailVerification`; send runs after the transaction, failure is logged not thrown | sign-up.mjs:247-261 |
| `sendOnSignIn` | default false | init-options.d.mts:665 |
| `autoSignInAfterVerification` | creates a session if none/other-user, else refreshes the cookie | email-verification.mjs:289-308 |
| `expiresIn` | seconds, default 3600 (set 86400) | init-options.d.mts:670-675 |
| callbackURL | taken from the request body (default `/`), embedded in the link; success redirects there; invalid/expired redirects there with `?error=INVALID_TOKEN` or `TOKEN_EXPIRED`; without a callbackURL it throws 401 JSON | email-verification.mjs:167-181, 309 |
| Already verified link replay | redirects to callbackURL, no new session | email-verification.mjs:279-285 |
| `requireEmailVerification` | blocks sign-in (sign-in.mjs:341) and makes sign-up return `token: null` with no session and a generic duplicate response | sign-up.mjs:155-156,262-265 |
| `sendResetPassword({user,url,token}, request?)` | called via `runInBackgroundOrAwait` | password.mjs:88-92 |
| `resetPasswordTokenExpiresIn` | seconds, default 3600 | password.mjs:73 |
| `revokeSessionsOnPasswordReset` | default false, deletes all user sessions in the reset transaction | utils/password.mjs:34 |
| Reset redirect | `GET /reset-password/:token?callbackURL=/reset` redirects to `/reset?token=...` on success or `/reset?error=INVALID_TOKEN` | password.mjs:127-133 |
| Reset token consumption | single-use, consumed inside the POST transaction | password.mjs:167-169 |
| Password limits | min 8, max 128; codes `PASSWORD_TOO_SHORT` / `PASSWORD_TOO_LONG` | init-options.d.mts:711-724; password.mjs:158-159 |

Client code values (`result.error.code`) are the `BASE_ERROR_CODES` keys: `EMAIL_NOT_VERIFIED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `INVALID_EMAIL`, `INVALID_EMAIL_OR_PASSWORD` (codes.mjs:11-35). Password policy: defaults (min 8, max 128, scrypt) are adequate; no concrete problem found for the owner holding a password, keep them (Claude's Discretion resolved).

**6. Interaction with hooks, rate limiter, invite gate, oAuthProxy, preview hosts.**
- `guardAuthPaths` acts only on `/admin/*` and `/sign-up/email`; `guardOAuthProxyCallback` only on `/callback/:id/oauth-proxy`. The four new endpoints pass through untouched. No change needed. [VERIFIED: src/lib/auth-hooks.ts:64-87,159-160]
- Invite gate: runs on `user.create.before` only. Verify, reset and link never create users. The sign-up path already requires the invite before Better Auth's existing-user response.
- Rate limiter: DB-backed, production builds only (`enabled` defaults to `isProduction`, create-context.mjs:173). Built-in rules: `/sign-in*`, `/sign-up*`, `/change-*` 3 per 10 s; **`/request-password-reset` and `/send-verification-email` 3 per 60 s**; everything else including `/reset-password` and `/verify-email` 100 per 10 s (rate-limiter/index.mjs:305-318, key `ip|path`). No custom rule is needed, and the UI's 60 s cooldown matches. Note the limit is per IP, not per recipient (see Security).
- oAuthProxy hooks only match `/sign-in/social`, `/link-social` and `/callback/:id` (plugins/oauth-proxy/index.mjs:201,219,325,376). They do not touch email flows.
- Preview and production hosts: links are built from `ctx.context.baseURL` (resolved per environment by `auth-origins.ts`: preview branch alias, production apex, local `BETTER_AUTH_URL`). The reset callback is made absolute against that baseURL (password.mjs:15-18), and the apex 308s to www at the Vercel edge (query preserved), so the session cookie is set on the host the user lands on. Preview emails therefore point at the preview host and work without the proxy. Caveat: if Vercel Deployment Protection is on for previews, an emailed preview link hits Vercel's login wall for anyone but the team; the UAT is run by the owner. [ASSUMED: Deployment Protection setting unknown]
- `callbackURL` / `redirectTo` supplied by clients are checked against `trustedOrigins` (relative paths allowed) by `originCheck` on both the POST (origin-check.mjs:49-93) and GET callbacks (password.mjs:49,102; email-verification.mjs:132), so there is no open redirect beyond trusted hosts, and Pattern 2 removes client control for verification links entirely.

**7. Resend domain setup.**
- DNS shape (from the dashboard Records tab; always add the exact records shown): a DKIM record with selector `resend` at `resend._domainkey.<domain>`, an SPF record plus an MX record on a return-path subdomain (default `send`, set at domain creation via "Advanced options"; cannot be changed afterwards), and for domains created after August 2026 Resend may use CNAME records instead of TXT/MX. [CITED: https://resend.com/docs/dashboard/domains/manage-domains, https://resend.com/docs/dashboard/domains/custom-return-path] The `resend._domainkey` name and `d=` being the From domain are not stated on Resend's own doc pages I could fetch; a third-party source says selector `resend` and `d=` equal to the From domain. [ASSUMED] **Verification step:** after the first test send, read the received message headers and confirm `dkim=pass header.d=thehudsonfam.com`, `spf=pass` for the `send.` return path, and `dmarc=pass` (via DKIM alignment).
- Root SPF: with strict `aspf=s`, SPF cannot align (return path is `send.thehudsonfam.com`, not the From domain), so DMARC passes through DKIM alignment only. This is acceptable since DMARC needs one aligned pass (https://resend.com/docs/dashboard/domains/dmarc). Resend's SPF and MX live on the return-path subdomain, so the root SPF (`include:_spf.mx.cloudflare.net -all`) and the root MX (Cloudflare Email Routing) need no change and do not conflict. [MEDIUM: derived from the documented `send` subdomain design; confirm the records the dashboard shows are all on subdomains/`_domainkey`]
- Strict alignment risk: `adkim=s` requires the DKIM `d=` to equal the From domain exactly; if Resend ever signs with its own return-path or shared domain, DMARC fails and `p=quarantine` sends mail to spam. The header check above is the gate; do not mark the DNS step done until it passes.
- Turn tracking off for the domain in the dashboard (D-07). Resend's guidance is to disable tracking for transactional mail like password resets (https://resend.com/docs/dashboard/domains/introduction).
- Create the API key with **Sending access** restricted to this domain (Resend supports send-only keys: error `restricted_api_key` "key can only send emails"), so a leak cannot read logs or manage domains. The owner creates it (D-09).
- Existing DMARC `rua` address and any owner-identifying DNS data must stay out of committed files.

**8. Resend REST errors, idempotency, rate limits, mocking.** [CITED: https://resend.com/docs/api-reference/errors, https://resend.com/docs/api-reference/rate-limit, send-email page]
- Errors: 400 `validation_error` / `invalid_idempotency_key` (key must be 1-256 chars); 401 `missing_api_key`, `restricted_api_key`, `validation_error` (invalid key); 403 `validation_error` (unverified `from` domain), `suspended_api_key`; 409 `concurrent_idempotent_requests` (retry later) and `invalid_idempotent_request` (same key, different body); 422 missing fields; 429 `rate_limit_exceeded`, `daily_quota_exceeded`, `monthly_quota_exceeded`; 500 `application_error`; 503 `service_unavailable`/`dns_lookup_failed`. The docs fetched do not show the JSON error body shape; defensively read `name` and `message`, never forward them to the browser.
- Idempotency: header `Idempotency-Key`, max 256 chars, expires 24 h; same key + different body returns 409. Derive from a hash of the one-time token so a retry of the same logical send is deduplicated, while each new link (new token) sends.
- Rate limit: 10 requests per second per team across all keys, headers `ratelimit-limit/remaining/reset` and `retry-after`; 429 on excess. Transactional volume here is far below that. Do not retry on 429 inside a request; return `rate_limited`.
- Retry policy: at most one retry with the same idempotency key on network error/5xx/503, 8 s timeout. Map quota and 429 to `rate_limited`/`quota` results; the auth layer shows `AUTH_COPY.sendFailed` only where it can surface (Open Question 1).
- Test mocking: MSW (above). `server-only` is aliased in vitest. Test matrix: payload pin (exactly `from`, `to`, `template.id`, `template.variables.{user_name,action_url}`, no html/text/subject), `Authorization` header, idempotency key stable for same token, missing key returns `config`, 429/403/5xx/network mapping, `user_name` escaping, no secret or URL in thrown/logged output.

**9. Pinning email hex to globals.css.** See "Hex pin test" above. The OKLCH concern does not apply: the semantic tokens used by the email are plain `#rrggbb` in `:root`. Parse them with a regex (or compile with the existing Tailwind pattern in `theme-globals.test.ts` if desired; not necessary). Keep the exact seven tokens in a repo constants module and assert both (a) constants equal tokens, (b) the checked-in template source contains each constant and no other 6-digit hex. Note the repo `no-raw-colors` test scope applies to `.tsx`; a `.ts` constants module is not scanned, so confirm that test's glob before adding.

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| Separate verified-link hook for OAuth takeover | `requireLocalEmailVerified` default true (deprecated option, gate becoming unconditional) | No custom hook; pin with a parity test |
| `forgetPassword` endpoint | `requestPasswordReset` (`/request-password-reset`); `/forget-password` kept only in rate-limit rule | Client already uses `requestPasswordReset` |
| Resend SDK / inline HTML | Hosted templates by id/alias with `variables` | D-08 |
| 1.6 error messages with spaces | 1.7 `body.code` | `auth-errors.ts` already codes-only |

**Deprecated/outdated:** `accountLinking.requireLocalEmailVerified` option (leave unset); `/oauth-proxy-callback` (already disabled).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Resend DKIM selector is `resend` and the signature `d=` is the From domain | Q7 | DMARC (strict `adkim=s`) fails, mail quarantined; mitigated by the header check gate |
| A2 | The dashboard editor lets you set a template alias | Q1 | Send by template id instead (constant change) |
| A3 | Lowercase variable names (`user_name`, `action_url`) are accepted by the editor and API | Q1 | Rename to upper-case in template and test |
| A4 | Triple-brace variables are not HTML-escaped | Pitfall 5 | Escaping server-side twice would double-encode `&`; verify in the editor and adjust |
| A5 | `after()` works as `advanced.backgroundTasks.handler` for all auth route calls on Vercel | Pattern 4 | Sends dropped or errors; fall back to awaited sends (timing oracle accepted) |
| A6 | Resend's SPF/MX records are on the return-path subdomain only, so root SPF/MX need no change | Q7 | Possible root conflict; confirm from the Records tab before adding |
| A7 | Hosted templates are available on the Pro plan (no gating shown on the pricing page) | Q1 | Fallback to repo HTML (D-10) |
| A8 | Vercel Deployment Protection state for previews | Q6 | Emailed preview links blocked for non-team users in UAT |

## Open Questions (RESOLVED)

All three were settled with the owner after research (45-CONTEXT.md post-research decisions):
- Q1 RESOLVED by D-22: reset provider failures are logged, never surfaced; the generic sent state shows for every well-formed request.
- Q2 RESOLVED by D-24: `/verify/complete` sends a sessionless verified user to `/login?verified=1` with the success notice.
- Q3 RESOLVED by D-23: per-recipient cap of 3 emails per address per hour in the `rateLimit` table.

1. **Provider failure on forgot-password (D-20 vs enumeration).**
   - Known: Better Auth swallows `sendResetPassword`/`sendOnSignIn` errors (create-context.mjs:216-227), so the page gets a 200 regardless. Even if forced to error, the failure only happens for existing accounts, so surfacing it would reveal existence.
   - Recommendation: do not surface per-recipient provider failures on reset; log a reason code and user id (never the URL/email), and keep surfacing 429, network, 5xx and 400 as the UI-SPEC says. `/send-verification-email` does propagate a thrown send error as a 500 (after the 500 ms floor), which is an existence signal only for unverified accounts; accept and keep `sendFailed` there, or swallow for consistency. Planner to confirm with the owner that D-20's "provider failure" is satisfied by systemic failures only (e.g., a missing key throws at boot).
2. **Section "verified landing without session" (scanner case).** Optional `?verified=1` alert on `/login`; not in the UI-SPEC. Recommend add one line of copy or accept silent redirect.
3. **Per-recipient send cap.** Limits are per IP+path; a botnet or many IPs can email-bomb one address. Recommended cheap cap in the send helper: for reset, count `verification` rows for that user in the last N minutes before sending (rows exist, `createdAt` indexed by identifier only, volume is tiny); for verification, rely on the IP limit plus Resend's suppression list. Planner decides if in scope.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node / npm / vitest | tests | yes | repo-pinned | — |
| `ctx7` CLI | docs lookup | no | — | Read installed dist (done) |
| Resend account (Pro), domain, API key | send | owner-managed | — | None; D-05 forbids skipping |
| Cloudflare DNS access | Resend records | owner-managed (Chrome with explicit go) | — | Give exact records |
| Claude-in-Chrome | template build | owner session | — | Owner pastes template HTML |

**Missing dependencies with no fallback:** a real `RESEND_API_KEY` in `.env.local` and Vercel scopes (owner action; not probed, `.env.local` not read).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2 + happy-dom + Testing Library + MSW 3 |
| Config file | existing `vitest.config.*` (setup `src/__tests__/setup.ts`) |
| Quick run command | `npx vitest run src/__tests__/lib/email.test.ts src/__tests__/lib/auth-account-lifecycle.test.ts` |
| Full suite command | `npm test` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ACCT-01 | Reset sends one email for existing user; none for unknown; same 200 body | integration (memoryAdapter) | `npx vitest run src/__tests__/lib/auth-account-lifecycle.test.ts` | Wave 0 |
| ACCT-01 | Forgot page: success only on 2xx; 429/5xx/network show alerts; invalid email message; never shows success on error | component | `npx vitest run src/__tests__/components/forgot-page.test.tsx` | Wave 0 |
| ACCT-01 | Reset sets password for a Google-only user (credential created) and revokes sessions | integration | same lifecycle file | Wave 0 |
| ACCT-01 | `/reset` treats missing token or `error` as invalid; maps `INVALID_TOKEN`, `PASSWORD_TOO_SHORT` | component | `npx vitest run src/__tests__/components/reset-page.test.tsx` | Wave 0 |
| ACCT-02 | Sign-up creates no session, sends one verification email | integration | lifecycle file | Wave 0 |
| ACCT-02 | Wrong password on unverified account gives generic failure and zero sends; right password gives `EMAIL_NOT_VERIFIED` plus one send | integration | lifecycle file | Wave 0 |
| ACCT-02 | Verify link: sets verified, creates session, redirects to `/verify/complete`; expired/invalid redirects with `?error=`; `expiresIn` is 86400 | integration + config | lifecycle file + `auth-config.test.ts` | Wave 0 / extend |
| ACCT-02 | `/verify/complete` routes error to `/login?error=`, session to `/dashboard`, none to `/login` | unit (RSC with mocked redirect/session) | `npx vitest run src/__tests__/lib/verify-complete.test.ts` | Wave 0 |
| ACCT-03 | OWNER_EMAIL email/password: needs invite; unverified never promoted; verified promoted on next session | integration (extends `auth-integration.test.ts` pattern) | `npx vitest run src/__tests__/lib/auth-integration.test.ts` | extend |
| ACCT-04 | `requireLocalEmailVerified ?? true` still in dist; `accountLinking.enabled` not false; `disableImplicitLinking` unset | config/parity | `npx vitest run src/__tests__/lib/auth-config.test.ts` | extend |
| ACCT-04 | `account_not_linked`, other OAuth codes, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `EMAIL_NOT_VERIFIED` map to branded copy; unknown on `/login` gives `googleFailed`; `/signup` keeps invite fallback | unit | `npx vitest run src/__tests__/lib/auth-errors.test.ts` | extend |
| D-05/D-08 | Resend payload pin, errors, idempotency, escape, missing key | unit (MSW) | `npx vitest run src/__tests__/lib/email.test.ts` | Wave 0 |
| D-05 | `RESEND_API_KEY` in env validation | unit | `npx vitest run src/__tests__/lib/env.test.ts` | extend |
| UI-SPEC | Email hex pinned to globals.css | unit | `npx vitest run src/__tests__/lib/email-template-colors.test.ts` | Wave 0 |
| ACCT-04 | Real Google link/refuse on preview | manual UAT (human) | preview with the two kept unverified accounts + a verified one | manual-only (needs real Google and inboxes) |

### Sampling Rate
- **Per task commit:** the touched test file(s) via `npx vitest run <file>`
- **Per wave merge:** `npm test`
- **Phase gate:** `npm test`, `npm run lint`, `npx tsc --noEmit` green, then preview UAT (verification, reset, Google link both directions, unverified-sign-in resend, DKIM/DMARC header check)

### Wave 0 Gaps
- [ ] `src/__tests__/lib/email.test.ts`, `email-template-colors.test.ts`, `auth-account-lifecycle.test.ts`, `verify-complete.test.ts`
- [ ] Component tests for forgot/reset/verify/login alert states (mock `@/lib/auth-client`)
- [ ] Extend `env.test.ts` fixture, `auth-config.test.ts`, `auth-errors.test.ts`, `auth-integration.test.ts`
- Framework install: none.

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Better Auth password hash (scrypt), email verification gate, single-use reset tokens, 1 h / 24 h expiry |
| V3 Session Management | yes | Sessions revoked on reset (`revokeSessionsOnPasswordReset`); no session before verification; DB sessions, no cookie cache |
| V4 Access Control | yes | Owner promotion verified-only; linking only into verified accounts |
| V5 Input Validation | yes | zod on recipient/payload; Better Auth zod on bodies; escape `user_name`; callbackURL validated against `trustedOrigins` |
| V6 Cryptography | yes | Never hand-roll: Better Auth HS256 JWT and tokens; sha256 only for idempotency-key derivation |
| V7 Error handling / logging | yes | No URLs, tokens, emails or provider bodies in logs/responses |
| V11 Business logic / anti-automation | yes | DB rate limiter; UI cooldown; Resend suppression list |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Account enumeration via forgot | Information disclosure | Generic 200 (password.mjs:60-97); do not surface per-recipient provider errors; timing equalised by background send (Pattern 4) |
| Enumeration via sign-in / sign-up / resend | Information disclosure | `INVALID_EMAIL_OR_PASSWORD` for all pre-password failures; `EMAIL_NOT_VERIFIED` only after correct password; synthetic duplicate sign-up response; 500 ms floor on `/send-verification-email` |
| Pre-registration takeover (attacker registers victim email, victim later links Google) | Elevation of privilege | `requireLocalEmailVerified` native refusal; invite gate already binds invites to an email |
| Token leakage (emailed bearer links, logs, Referer, Resend log retention, mail scanners) | Information disclosure | No logging of URL/token; click/open tracking off (D-07); site-wide `Referrer-Policy`; reset consumed on POST so scanner GET is harmless; verify link is idempotent after first use and creates no session on replay; sending-access key |
| Open redirect via `callbackURL` / `redirectTo` | Tampering | `originCheck` against `trustedOrigins` on POST and GET; verification callback forced to `/verify/complete` |
| Email header / HTML injection via name | Tampering | JSON API (no raw header assembly); `from` constant; `to` validated by zod email; `user_name` HTML-escaped, stripped of control chars, length-capped; no `subject` or custom headers from user data |
| Send abuse (cost, spam, email bombing a victim) | Denial of service | Per IP+path 3 per 60 s limiter; 60 s UI cooldown; Resend suppression list and 50k plan cap; consider per-recipient cap (Open Question 3); invite-only sign-ups limit who exists |
| Session fixation / reuse after reset | Spoofing | `revokeSessionsOnPasswordReset: true` |
| API key exposure | Information disclosure | `server-only` helper, send-only restricted key, key never printed or committed, boot validation by name only |
| DMARC failure on strict alignment | Spoofing/Availability | Header verification gate after first send |

## Sources

### Primary (HIGH confidence)
- Installed Better Auth 1.7.29 dist, read directly: `api/routes/{password,email-verification,sign-in,sign-up,callback}.mjs`, `oauth2/{link-account,errors}.mjs`, `utils/password.mjs`, `api/rate-limiter/index.mjs`, `api/middlewares/origin-check.mjs`, `context/{create-context,helpers}.mjs`, `plugins/oauth-proxy/index.mjs`; `@better-auth/core/dist/types/init-options.d.mts`, `error/codes.mjs`
- Repo: `src/lib/{auth,auth-hooks,auth-errors,auth-origins,env}.ts`, `src/app/(auth)/*`, `src/styles/globals.css`, `src/__tests__/*`
- https://resend.com/docs/api-reference/emails/send-email, https://resend.com/docs/api-reference/errors, https://resend.com/docs/api-reference/rate-limit
- https://resend.com/docs/dashboard/templates/template-variables, https://resend.com/docs/dashboard/templates/create-template

### Secondary (MEDIUM confidence)
- https://resend.com/docs/dashboard/domains/{introduction,manage-domains,custom-return-path,dmarc}, https://resend.com/pricing
- https://resend.com/docs/api-reference/templates/create-template (alias parameter), Resend Go SDK guide on alias sending (third-party mirror)

### Tertiary (LOW confidence)
- Third-party description of Resend DKIM selector and `d=` (needs the header check)

## Metadata

**Confidence breakdown:**
- Standard stack / Better Auth behaviour: HIGH, read from installed source at the pinned version
- Architecture: HIGH
- Resend template alias and DNS record shapes: MEDIUM, docs are incomplete; the build step and header check close it
- Pitfalls: HIGH for dist-derived, MEDIUM for scanner/Deployment Protection notes

**Research date:** 2026-12-12
**Valid until:** 2027-01-11 (Better Auth is pinned; re-check Resend docs if the dashboard flow differs at build time)
