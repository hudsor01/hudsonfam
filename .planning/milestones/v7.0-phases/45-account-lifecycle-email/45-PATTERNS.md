# Phase 45: Account Lifecycle & Email - Pattern Map

**Mapped:** 2026-12-12
**Files analyzed:** 27 (11 new source, 9 modified source, 7 new/extended test groups counted individually below)
**Analogs found:** 24 / 27 (3 with no in-repo analog: Resend fetch helper transport, per-recipient cap SQL, template colour constants)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/lib/email.ts` (new) | service (server-only) | request-response (outbound fetch) | `src/lib/auth-hooks.ts` (server-only module with typed results + crypto) / RESEARCH Pattern 3 | role-match |
| `src/lib/email-colors.ts` (new, `EMAIL_COLORS` constants) | utility/config | transform | `src/lib/auth-errors.ts` (pure module, no imports) | role-match |
| per-recipient cap (inside `email.ts` or `src/lib/email-cap.ts`) | service | CRUD on `rateLimit` table | `src/lib/invite.ts` (prisma + time math) + `prisma/schema.prisma` RateLimit | partial |
| `src/lib/auth.ts` (mod) | config | request-response | itself (lines 38-120) | exact |
| `src/lib/auth-errors.ts` (mod) | utility (pure) | transform | itself | exact |
| `src/lib/env.ts` (mod) | config | validation | itself | exact |
| `src/app/(auth)/auth-alert.tsx` (mod) | component | presentational | itself | exact |
| `src/app/(auth)/verify/page.tsx` (rewrite) | component (client, Suspense) | request-response | `src/app/(auth)/login/page.tsx` (Suspense + useSearchParams + AuthAlert) | exact |
| `src/app/(auth)/resend-verification.tsx` (new) | component (client) | request-response + timer | `src/app/(auth)/forgot/page.tsx` handler + login rate-limit branch | role-match |
| `src/app/(auth)/verify/complete/page.tsx` (new) | route (RSC redirect) | request-response | `src/app/(auth)/signup/page.tsx` (async RSC, `connection()`, `searchParams` Promise) + `src/lib/session.ts` | role-match |
| `src/app/(auth)/forgot/page.tsx` (mod) | component | request-response | itself | exact |
| `src/app/(auth)/reset/page.tsx` (mod) | component | request-response | itself + login `AuthAlert` use | exact |
| `src/app/(auth)/login/page.tsx` (mod) | component | request-response | itself | exact |
| `src/app/(auth)/signup/signup-form.tsx` (mod: push to `/verify?email=`) | component | request-response | itself (not read; handoff is one `router.push` swap) | exact |
| `src/instrumentation.ts` | none (unchanged; picks up env list) | | | |
| `src/__tests__/lib/email.test.ts` (new) | test | MSW fetch mock | `src/__tests__/lib/env.test.ts` (node env, fabricated input) + RESEARCH MSW snippet | role-match |
| `src/__tests__/lib/email-template-colors.test.ts` (new) | test | file I/O parse | `src/__tests__/lib/rate-limit-schema.test.ts` (readFileSync repo files) + `theme-globals.test.ts` | role-match |
| `src/__tests__/lib/auth-account-lifecycle.test.ts` (new) | test | real Better Auth on memoryAdapter | `src/__tests__/lib/auth-integration.test.ts` | exact |
| `src/__tests__/lib/verify-complete.test.ts` (new) | test | RSC with mocked redirect/session | `src/__tests__/lib/session.test.ts` | exact |
| `src/__tests__/components/forgot-page.test.tsx`, `reset-page.test.tsx`, `verify-page.test.tsx` (new) | test | component | `src/__tests__/components/auth-errors.test.tsx` | exact |
| `src/__tests__/lib/env.test.ts` (ext) | test | | itself | exact |
| `src/__tests__/lib/auth-config.test.ts` (ext) | test | | itself + `auth-oauth-proxy.test.ts:678-720` dist tripwire | exact |
| `src/__tests__/lib/auth-errors.test.ts`, `components/auth-errors.test.tsx` (ext) | test | | themselves | exact |
| `src/__tests__/lib/auth-integration.test.ts` (ext, ACCT-03 owner tests) | test | | itself | exact |
| `src/__tests__/mocks/prisma.ts` (ext: add `rateLimit` delegate if cap uses prisma) | test mock | | itself | exact |

## Pattern Assignments

### `src/lib/auth.ts` (config, request-response)

**Analog:** itself. Add the three blocks in place; keep the file's comment style (decision IDs in comments).

**Current insertion points** (`src/lib/auth.ts` lines 37-42, 64-67, 108-111):
```typescript
  emailAndPassword: {
    enabled: true,
  },
  ...
  rateLimit: {
    storage: "database",
    customRules: { "/get-session": false },
  },
  ...
  onAPIError: {
    errorURL: "/login",
  },
```
Replace `emailAndPassword` with RESEARCH Pattern 1 (`requireEmailVerification`, `resetPasswordTokenExpiresIn: 3600`, `revokeSessionsOnPasswordReset: true`, `sendResetPassword`), add sibling `emailVerification` (`expiresIn: 86400`, `sendOnSignUp`, `sendOnSignIn`, `autoSignInAfterVerification`, `sendVerificationEmail` using `withVerifyCallback`) and `account.accountLinking: { enabled: true }` only (no `requireLocalEmailVerified`, no `trustedProviders`, D-26). Do NOT touch `rateLimit` (the existing `auth-config.test.ts` asserts exact equality). Imports follow the existing `@/lib/...` alias block at lines 1-17; add `import { sendTemplatedEmail, withVerifyCallback } from "@/lib/email";`. Optional Pattern 4: `advanced: { backgroundTasks: { handler: (p) => after(p) } }` with `import { after } from "next/server"` (confirm in preview UAT; mock `next/server` in unit tests, the repo already does `vi.mock('next/server', ...)` in `src/__tests__/components/auth-errors.test.tsx:17`).

---

### `src/lib/email.ts` (service, server-only, outbound fetch)

**Analog:** `src/lib/auth-hooks.ts` (server-only module, typed returns, `node:crypto`) and `src/lib/env.ts` (server-only header, zod).

**Header convention** (`src/lib/env.ts` lines 1-2; every server lib starts with this):
```typescript
import "server-only";
import { z } from "zod";
```
**crypto import convention** (`src/lib/auth-hooks.ts` uses `hkdfSync` from node crypto, line ~116); use `import { createHash } from "node:crypto";` for the idempotency key (hash of token, never the token).

**Core pattern:** copy RESEARCH.md Pattern 3 (`sendTemplatedEmail`, `SendResult` union, `AbortSignal.timeout(8000)`, `Idempotency-Key`, `template: { id, variables: { user_name, action_url } }`, no `html`/`text`/`subject`). Add:
- `escapeUserName(name)` (escape `& < > " '`, strip control chars, trim, cap 80, fallback `there`) per Pitfall 5.
- `withVerifyCallback(url)` per Pattern 2 (sets `callbackURL=/verify/complete`).
- Normalised recipient: reuse `normalizeEmail` exported from `src/lib/auth-hooks.ts` (imported at line 15 area / used line 52) for the cap key hash.
- Log only reason codes, never url/token/email (D-22). Use `console.error("[email] send failed", { kind, reason })` style (matches `[env]` prefix convention in `src/lib/env.ts:56`).
- Missing key returns `{ ok:false, reason:"config" }`; callers in `auth.ts` throw on `config` (D-05, never skip).

**Error-handling analog** (`src/lib/env.ts` lines 47-57): structured result then caller decides throw vs warn.
```typescript
export function validateServerEnv(env: EnvRecord): void {
  const result = parseServerEnv(env);
  if (result.ok) return;
  const msg = `Missing or invalid server env vars: ${result.invalid.join(", ")}`;
  if (env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview") {
    throw new Error(msg);
  }
  console.warn("[env] " + msg);
}
```

---

### Per-recipient send cap (D-23) (service, CRUD on `rateLimit` table)

**Analog:** no existing code writes the `rateLimit` table directly (Better Auth owns it). Use schema + `prisma` singleton.

**Table** (`prisma/schema.prisma` lines 145-153):
```prisma
model RateLimit {
  id          String @id
  key         String @unique
  count       Int
  lastRequest BigInt   // epoch ms

  @@map("rateLimit")
}
```
**Prisma import** (as in `src/lib/session.ts` lines 1-5): `import prisma from "@/lib/prisma";` (default export).

**Approach for planner:** key `email|<sha256(normalizeEmail(to)) first 32 hex>|<kind>` is a distinct namespace from Better Auth's `ip|path` keys. Windowed counter: read row; if `now - lastRequest > 3_600_000` reset to count 1; else if `count >= 3` return `{ ok:false, reason:"rate_limited" }` without sending, caller treats as success (generic reply, no enumeration); else increment. Prefer a single atomic `prisma.$executeRaw` upsert (`INSERT ... ON CONFLICT (key) DO UPDATE ...`) to avoid races; no existing raw-SQL precedent in `src/lib` (grep found none), so this is the "no analog" part. `id` must be supplied (String, no default): use `crypto.randomUUID()`. Test via `prismaMock` (add a `rateLimit` delegate or `$executeRaw`/`$queryRaw` mock to `src/__tests__/mocks/prisma.ts`), following the existing delegate style (`prismaMock.user = { findMany: vi.fn(), ... }`, lines 4-30).

---

### `src/lib/auth-errors.ts` (pure utility, transform)

**Analog:** itself. Pure module, NO imports (shared client/server). Extend, never break existing exports.

**Existing code to extend** (lines 4-11, 46-80):
```typescript
export const AUTH_ERROR_CODES = {
  INVITE_REQUIRED: "INVITE_REQUIRED",
  ...
  BANNED_USER: "BANNED_USER",
} as const;

export const AUTH_COPY = {
  inviteOnly: INVITE_ONLY,
  ...
  rateLimited: "Too many attempts. Wait a moment, then try again.",
} as const;

export function getAuthErrorMessage(
  code: string | null | undefined,
  fallback: string = AUTH_COPY.inviteOnly,
): string {
  switch (normalizeAuthErrorCode(code)) {
    case AUTH_ERROR_CODES.INVITE_REQUIRED:
      return AUTH_COPY.inviteOnly;
    ...
    default:
      return fallback;
  }
}
```
Add codes `EMAIL_NOT_VERIFIED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `ACCOUNT_NOT_LINKED`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, plus a Google-failure set (`UNABLE_TO_LINK_ACCOUNT`, `EMAIL_DOES_NOT_MATCH`, `ACCOUNT_ALREADY_LINKED_TO_DIFFERENT_USER`, `EMAIL_NOT_FOUND`, `ACCESS_DENIED`, `STATE_MISMATCH`, `INVALID_CALLBACK_REQUEST`, `STATE_NOT_FOUND`, `INTERNAL_SERVER_ERROR`; Pitfall 4). Add `AUTH_COPY` keys `unverified`, `verifyFirstGoogle`, `verifyLinkInvalid`, `resetLinkInvalid`, `googleFailed`, `sendFailed`, `resent`, `passwordUpdated`, `emailVerified` with the exact UI-SPEC strings. Keep `getAuthErrorMessage`'s default fallback `inviteOnly` (signup relies on it); add `getLoginErrorMessage(code)` = `getAuthErrorMessage(code, AUTH_COPY.googleFailed)` so `/login` defaults to `googleFailed` (WR-06). `unverified` copy needs `{email}`: export `unverifiedMessage(email)` or keep a template function; do not render raw codes. Keep the space-free-code comment convention (lines 1-3).

---

### `src/lib/env.ts` (config, validation)

**Analog:** itself. Add `"RESEND_API_KEY"` to `REQUIRED_SERVER_ENV` (lines 10-19) and `RESEND_API_KEY: required,` to `SERVER_ENV_SCHEMA` (lines 23-34). Test fallout: `fullEnv()` in `src/__tests__/lib/env.test.ts` lines 7-19 must gain `RESEND_API_KEY: "x"`; the CI-shape test (lines 33-42) already derives from `REQUIRED_SERVER_ENV`, so it adapts automatically. `src/__tests__/lib/instrumentation.test.ts` may also enumerate env (check when editing).

---

### `src/app/(auth)/auth-alert.tsx` (component, presentational)

**Analog:** itself (full file, 14 lines):
```tsx
import { CircleAlert } from "lucide-react";

export function AuthAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="bg-destructive/10 border border-destructive/25 text-destructive rounded-lg px-4 py-4 text-sm mb-4 flex gap-2"
    >
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}
```
Add `variant?: "error" | "success"` (default `"error"`); success: `bg-success/10 border border-success/25 text-success`, `CircleCheck` icon, `role="status"`. Stays hook-free (server and client safe). Theme tokens only (no-raw-colors test).

---

### `src/app/(auth)/verify/page.tsx` + `resend-verification.tsx` (client components)

**Analog:** `src/app/(auth)/login/page.tsx`.

**Imports + Suspense wrapper** (login lines 1-13, 95-101):
```tsx
"use client";

import { authClient } from "@/lib/auth-client";
import { AUTH_COPY, isRateLimitedError } from "@/lib/auth-errors";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthAlert } from "../auth-alert";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
```
**Result handling pattern** (login lines 46-62; forgot lines 18-24): `const result = await authClient.xxx(...)`; check `isRateLimitedError(result.error)` first, then other failure, else success. `ResendVerification` calls `authClient.sendVerificationEmail({ email, callbackURL: "/dashboard" })` (callback is rewritten server-side anyway). Cooldown: `useEffect` + `setInterval` 1 s, `tabular-nums`, visually hidden `aria-live="polite"` announcing only at 0 (use `sr-only`). `email` from `useSearchParams().get("email")`, display only. Control classes copy verbatim from login lines 80-83 / UI-SPEC (secondary: `bg-secondary text-secondary-foreground border border-border hover:bg-secondary/80`). Existing verify page (11 lines) shows the heading/body/`Back to sign in` row markup to retain:
```tsx
<p className="text-xs text-text-dim mt-4 text-center">
  <a href="/login" className="text-primary hover:underline">Back to sign in</a>
</p>
```
If `authClient.sendVerificationEmail` must be added to the component test mock, mirror the `vi.hoisted` `authMocks` pattern in `src/__tests__/components/auth-errors.test.tsx` lines 12-31.

---

### `src/app/(auth)/verify/complete/page.tsx` (RSC redirect router, D-24)

**Analog:** `src/app/(auth)/signup/page.tsx` (async RSC) + `src/lib/session.ts` (`getSession`, `redirect`).

**RSC searchParams pattern** (signup/page.tsx lines 1-22):
```tsx
import { connection } from "next/server";
...
type SearchValue = string | string[] | undefined;
function first(value: SearchValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: SearchValue; error?: SearchValue }>;
}) {
  await connection();
  const params = await searchParams;
```
**Session + redirect** (`src/lib/session.ts` lines 7-12, 43-52): `getSession()` from `@/lib/session`, `redirect` from `next/navigation`. Logic: `error` present -> `redirect("/login?error=" + encodeURIComponent(code))` (validate code against `/^[A-Za-z0-9_]{1,64}$/`); else session -> `/dashboard`; else `/login?verified=1`. `getActiveSession()` (session.ts lines 33-41) is the better choice here since it treats banned as signed out. Never read a `callbackURL` param (no open redirect, D-24). Test: copy `src/__tests__/lib/session.test.ts` lines 1-30 (mock `@/lib/auth`, `next/headers`, `next/navigation` redirect that throws `NEXT_REDIRECT:<url>`).

---

### `src/app/(auth)/forgot/page.tsx` (modify; closes WR-03)

**Analog:** itself. Current bug (lines 18-25): any non-429 result sets `sent`:
```tsx
const result = await authClient.requestPasswordReset({ email, redirectTo: "/reset" });
setLoading(false);
if (isRateLimitedError(result?.error)) { setAlert(AUTH_COPY.rateLimited); return; }
setSent(true);
```
Change to: wrap in try/catch (network throw -> `AUTH_COPY.sendFailed`); `if (result.error)`: 429 -> `rateLimited`; `status >= 500` -> `sendFailed`; `status === 400` / `INVALID_EMAIL` -> `Enter a valid email address.`; else (any other) -> `sendFailed`; only `setSent(true)` when no error. Do not distinguish by account existence. Update copy per UI-SPEC; on state swap focus the new `h1` (`tabIndex={-1}` + ref/effect). Existing error-alert slot (`{alert && <AuthAlert message={alert} />}`, line 40) is reused.

---

### `src/app/(auth)/reset/page.tsx` (modify)

**Analog:** itself. Today: `if (!token)` branch (lines 15-25) and `setError(result.error.message || "Reset failed")` (line 34, renders raw message: must go). Change to: `const errorParam = searchParams.get("error")`; treat `!token || errorParam` as expired state (h1 `Link expired`, primary-styled link to `/forgot`); on submit error map by `normalizeAuthErrorCode(result.error.code)`: `INVALID_TOKEN` -> swap to expired state, `PASSWORD_TOO_SHORT`/`TOO_LONG` -> inline `text-destructive text-xs` copy, 429 -> `AuthAlert` rateLimited, else `Something went wrong. Try again.`. Success: `router.push("/login?reset=1")` (line 36 currently `/login`). Reuse `isRateLimitedError`.

---

### `src/app/(auth)/login/page.tsx` (modify)

**Analog:** itself.

**Initial alert init** (lines 22-27) to extend with `reset=1` and `verified=1` success variants and `getLoginErrorMessage` default:
```tsx
const [alert, setAlert] = useState<string | null>(() => {
  if (searchParams.get("reason") === "banned") return AUTH_COPY.banned;
  const code = searchParams.get("error");
  return code ? getAuthErrorMessage(code) : null;
});
```
Change `getAuthErrorMessage(code)` to `getLoginErrorMessage(code)`; alert state becomes `{ message, variant }` (keep one alert at a time, latest wins). **Sign-in error branch** (lines 51-58) gains an `EMAIL_NOT_VERIFIED` case before the generic `setError("Sign in failed")`:
```tsx
} else if ((result.error.code ?? "").toUpperCase() === AUTH_ERROR_CODES.BANNED_USER) {
  setAlert(AUTH_COPY.banned);
}
```
Render `ResendVerification` directly under the alert when unverified (cooldown starts at 60). Pass `callbackURL` not needed (server rewrite). Keep `handleGoogleSignIn` unchanged (lines 29-39).

---

### Tests

#### `src/__tests__/lib/auth-account-lifecycle.test.ts` (new) — analog `src/__tests__/lib/auth-integration.test.ts`

**Harness** (lines 1-46): `// @vitest-environment node`, `betterAuth` + `memoryAdapter(db)` with `Db = { user, session, account, verification }`, hooks wired from `@/lib/auth-hooks`, `admin({ defaultRole: 'member' })`, `baseURL: 'http://localhost:3000'`, secret >= 32 chars. Extend `makeAuth` options with `emailAndPassword: { enabled: true, requireEmailVerification: true, sendResetPassword: spy, ... }`, `emailVerification: { sendVerificationEmail: spy, sendOnSignIn: true, expiresIn: 86400, autoSignInAfterVerification: true }`. `codeOf(p)` helper (lines 48-55) extracts `body.code` from rejected `auth.api` calls; reuse. The `cookieHeaders()` invite cookie helper (line 58) applies to sign-up cases. Better Auth's `rateLimit` is off outside production, so no limiter mocks needed. To keep the test faithful, factor the shared `emailVerification`/`emailAndPassword` option object out of `auth.ts` only if cheap; otherwise duplicate in the test and assert `auth.options` values in `auth-config.test.ts`.

#### `src/__tests__/lib/auth-integration.test.ts` (extend, ACCT-03)
Add describe block using the same `makeAuth`: OWNER_EMAIL email/password sign-up without invite is refused; with invite creates unverified user, role `member`; sign-in refused until verified; after verify (`auth.api.verifyEmail`), the next session promotes to `owner`. Uses `process.env.OWNER_EMAIL` setup as the existing owner tests in that file do.

#### `src/__tests__/lib/auth-config.test.ts` (extend, D-26)
Existing assertion style (lines 28-40): read `auth.options.*`. Add: `emailAndPassword.requireEmailVerification === true`, `resetPasswordTokenExpiresIn === 3600`, `revokeSessionsOnPasswordReset === true`, `emailVerification.expiresIn === 86400`, `autoSignInAfterVerification`, `sendOnSignIn`, `account.accountLinking.enabled !== false`, `requireLocalEmailVerified` and `trustedProviders` unset. Dist-parity: copy the file-read technique from `src/__tests__/lib/auth-oauth-proxy.test.ts` lines 678-720 (`fs.readFileSync(path.resolve(process.cwd(), 'node_modules/better-auth/dist/...'))`) to assert `dist/oauth2/link-account.mjs` still contains `requireLocalEmailVerified ?? true`. Note this file mocks `@/lib/prisma` (line 3); also mock `@/lib/email` or let it import safely (it only needs fetch at call time).

#### `src/__tests__/lib/email.test.ts` (new)
Header `// @vitest-environment node` (as `env.test.ts` line 1). MSW: `import { server } from '../mocks/server'` (`setupServer(...handlers)`; `handlers.ts` is an empty `RequestHandler[]`, so use `server.use(http.post('https://api.resend.com/emails', ...))` per RESEARCH snippet; setup uses `onUnhandledRequest: 'warn'`). Stub key via `vi.stubEnv('RESEND_API_KEY', 'test-key')` + `afterEach(() => vi.unstubAllEnvs())` (fixture style: `env.test.ts` `afterEach(vi.restoreAllMocks)` lines 21-23). Pin payload exactly (`from`, `to:[...]`, `template.id`, `template.variables` keys `user_name`, `action_url` only; no html/text/subject). Cases: missing key -> `config`; 429/403/5xx/network mapping; idempotency stable per token; no secret/url in console output (spy on `console.error`, like `env.test.ts` uses `vi.spyOn` + sentinel check lines 5, 51-55).

#### `src/__tests__/lib/email-template-colors.test.ts` (new)
Header `// @vitest-environment node`; file reads via `readFileSync(join(process.cwd(), ...))` as in `rate-limit-schema.test.ts` lines 1-16; token parse regex from RESEARCH "Hex pin test". Confirm glob of `no-raw-colors.test.ts` and `no-gradients.test.ts` before adding the `.ts` constants/HTML source (they scan `.tsx`/css respectively); `email-colors.ts` must not trip them.

#### Component tests `forgot-page.test.tsx`, `reset-page.test.tsx`, `verify-page.test.tsx`
**Analog:** `src/__tests__/components/auth-errors.test.tsx` lines 1-60: `vi.hoisted` for `nav = { push, params: new URLSearchParams() }`, `vi.mock('next/navigation', ...)`, `vi.mock('next/server', () => ({ connection: async () => {} }))`, `vi.hoisted` `authMocks` and `vi.mock('@/lib/auth-client', () => ({ authClient: {...} }))` (extend `authClient` with `resetPassword`, `sendVerificationEmail`), `render/screen/fireEvent/waitFor/cleanup` from Testing Library. Use fake timers for the 60 s cooldown.

#### `src/__tests__/lib/verify-complete.test.ts`
**Analog:** `src/__tests__/lib/session.test.ts` lines 1-30 (mockRedirect throwing `NEXT_REDIRECT:<url>`, mock `@/lib/auth` + `next/headers` + `next/navigation`, `import '../mocks/prisma'`). Call the page component with `searchParams: Promise.resolve({...})` and assert the thrown redirect target.

#### `auth-errors.test.ts` / `auth-errors.test.tsx` (extend)
Style of `src/__tests__/lib/auth-errors.test.ts` lines 14-40: one `it` per code asserting exact copy. Add all new codes, `getLoginErrorMessage` default, and assert `/signup` fallback unchanged (`SIGNUP_ALERT_CODES` unmodified).

---

## Shared Patterns

### Server-only module header
**Source:** `src/lib/env.ts:1`, `src/lib/auth.ts:1`, `src/lib/session.ts:1`
**Apply to:** `src/lib/email.ts`, any cap module. `import "server-only";` first line. Vitest aliases it (`src/__tests__/mocks/server-only.ts`). `src/lib/auth-errors.ts` and `email-colors.ts` stay pure (no server-only, no imports) because client pages import them. If a new lib module is added, check `src/__tests__/lib/server-only-guard.test.ts` for an enumerated list of files requiring the header.

### Branded error mapping, never raw messages
**Source:** `src/lib/auth-errors.ts:62-80` + login `page.tsx:22-27`
**Apply to:** login, forgot, reset, verify, resend. Map `result.error.code` via `normalizeAuthErrorCode`; 429 by `isRateLimitedError(error)` (status 429, never message text, `auth-errors.ts:57-59`); never render `error.message` (current `reset/page.tsx:34` violates this).

### AuthAlert + theme tokens only
**Source:** `src/app/(auth)/auth-alert.tsx`
**Apply to:** all new alerts and success notices. Tokens `bg-destructive/10 border border-destructive/25 text-destructive` / `bg-success/10 border border-success/25 text-success`; no raw Tailwind colors, no gradients (tests `no-raw-colors`, `no-gradients`).

### Shared form control classes (copy verbatim)
**Source:** `login/page.tsx:80,83`
```
Input:  w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary
Button: w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50
```

### Better Auth call-result handling (client)
**Source:** `login/page.tsx:46-62`: `const result = await authClient.x(...)`; `result.error` branch order: rate limit, specific code, generic. Wrap in try/catch for network throws on forgot/resend (new requirement; existing pages do not).

### RSC page convention
**Source:** `signup/page.tsx`: `await connection()` from `next/server` before reading `searchParams` (a Promise), `first()` helper for `string | string[]`.

### Test environment conventions
**Source:** `env.test.ts:1`, `auth-integration.test.ts:1`: `// @vitest-environment node` for server logic; default happy-dom for components. Prisma via `import '../mocks/prisma'` / `prismaMock`. Never include real emails in committed tests/docs (public repo); use `example.com`.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/lib/email.ts` outbound fetch core | service | outbound HTTP | No existing outbound `fetch` API client in `src/lib` (R2 uses AWS SDK in `images.ts`); use RESEARCH Pattern 3 |
| per-recipient cap SQL upsert | service | CRUD (atomic counter) | No existing raw SQL / `$executeRaw` in `src/lib`; Better Auth owns `rateLimit` writes; use schema `prisma/schema.prisma:145-153` + RESEARCH D-23 |
| `src/lib/email-colors.ts` + checked-in template source | config | transform | No prior email assets; closest pure-constants module is `auth-errors.ts` and the file-parse test is `rate-limit-schema.test.ts` |

## Metadata

**Analog search scope:** `src/lib`, `src/app/(auth)`, `src/__tests__/{lib,components,mocks}`, `prisma/schema.prisma`
**Files scanned:** ~30 read or grepped
**Pattern extraction date:** 2026-12-12
