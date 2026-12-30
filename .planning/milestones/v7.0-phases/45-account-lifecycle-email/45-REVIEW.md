---
phase: 45-account-lifecycle-email
reviewed: 2026-12-13T21:54:16Z
depth: standard
files_reviewed: 39
files_reviewed_list:
  - docs/email-templates/invite.html
  - docs/email-templates/reset-password.html
  - docs/email-templates/verify-email.html
  - src/__tests__/components/auth-alert.test.tsx
  - src/__tests__/components/auth-errors.test.tsx
  - src/__tests__/components/forgot-page.test.tsx
  - src/__tests__/components/member-actions.test.tsx
  - src/__tests__/components/reset-page.test.tsx
  - src/__tests__/components/verify-page.test.tsx
  - src/__tests__/lib/auth-account-lifecycle.test.ts
  - src/__tests__/lib/auth-config.test.ts
  - src/__tests__/lib/auth-errors.test.ts
  - src/__tests__/lib/auth-integration.test.ts
  - src/__tests__/lib/dashboard-actions.test.ts
  - src/__tests__/lib/email-template-colors.test.ts
  - src/__tests__/lib/email.test.ts
  - src/__tests__/lib/env.test.ts
  - src/__tests__/lib/no-raw-colors.test.ts
  - src/__tests__/lib/server-only-guard.test.ts
  - src/__tests__/lib/verify-complete.test.ts
  - src/__tests__/mocks/handlers.ts
  - src/__tests__/mocks/prisma.ts
  - src/app/(auth)/auth-alert.tsx
  - src/app/(auth)/field-validation.ts
  - src/app/(auth)/forgot/page.tsx
  - src/app/(auth)/login/page.tsx
  - src/app/(auth)/resend-verification.tsx
  - src/app/(auth)/reset/page.tsx
  - src/app/(auth)/signup/signup-form.tsx
  - src/app/(auth)/verify/complete/page.tsx
  - src/app/(auth)/verify/page.tsx
  - src/app/(dashboard)/dashboard/members/invite-form.tsx
  - src/lib/auth-email.ts
  - src/lib/auth-errors.ts
  - src/lib/auth.ts
  - src/lib/dashboard-actions.ts
  - src/lib/email-templates.ts
  - src/lib/email.ts
  - src/lib/env.ts
findings:
  critical: 0
  warning: 5
  info: 10
  total: 15
status: issues_found
---

# Phase 45: Code Review Report

**Reviewed:** 2026-12-13T21:54:16Z
**Depth:** standard
**Files Reviewed:** 39
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

I reviewed the Resend transport (`email.ts`), the Better Auth email options and their wiring (`auth-email.ts`, `auth.ts`), the error-copy mapper, the six auth pages and their field validation, the invite send path, the three template sources, and the tests that pin all of it. I checked the claims against the installed Better Auth 1.7.29 dist, not just against the comments:

- `advanced.backgroundTasks` routes `runInBackgroundOrAwait` through `after()` for the sign-in, sign-up and reset sends (`create-context.mjs:213-225`, `password.mjs:88`, `sign-in.mjs:347`).
- The signed-out `/send-verification-email` uses a 500 ms floor and calls `sendVerificationEmail` directly (`email-verification.mjs:95-118`). The D-28 wrapper does take the send off that path.
- The rate limiter's prune deletes rows where `lastRequest < now - longestWindow` (`rate-limiter/index.mjs:174-183`). Storing the window end in `lastRequest` therefore keeps `email|` rows alive for the full hour.
- `/verify/complete` reads only `error`, maps it to one of two fixed codes and redirects to fixed targets. I found no open redirect.

None of the deliberate behaviours in D-22, D-23, D-28 or D-31 are flagged as bugs. I found no Critical issues. The warnings are:

- One availability problem that follows from the D-23/D-32 cap design and needs an owner decision.
- Two client forms that can lock up on a network failure.
- One gap in branded error copy (D-21).
- One test-fidelity gap: the lifecycle tests do not run the production `backgroundTasks` handler, although a comment says they run the production options.

## Warnings

### WR-01: Anyone can block a member's reset and verification emails indefinitely with 3 anonymous requests an hour

**File:** `src/lib/email.ts:76-96`, `src/lib/email.ts:127` (with Better Auth `rate-limiter/index.mjs:313-317`)

**Issue:** The per-recipient cap (3 per hour, shared by verify, reset and invite) is used up by whoever triggers the send. `/request-password-reset` needs no session. Better Auth sends a reset email for any existing address, and its per-IP limit on that path is 3 per 60 s. So one client on one IP can send 3 reset requests an hour for each known family address and keep every member's cap permanently full.

While the cap is full:

- The member's own "Forgot password?" request is dropped silently. `/forgot` still shows "Check Your Email" (D-22), so nothing arrives and the member gets no explanation.
- `/send-verification-email` and the sign-in resend are dropped the same way. `unverifiedMessage` still says "We just sent a new link" (`auth-errors.ts:76-78`).
- The attacker's own 3 requests an hour each deliver a real reset email to the victim.

Because the cap is shared (D-32), re-inviting an unverified member also fails ("email didn't send") while their reset bucket is full.

D-23 chose a hard per-address cap to stop inbox flooding. The cost of that choice, that recovery can be denied, is not recorded anywhere, and the attack costs about one request every 20 minutes. This needs an owner decision, not just a code change.

**Fix:** Pick one of the following and record it as a D-23 addendum:

```ts
// Option A: a separate bucket per kind, so reset spam cannot block verify or invite,
// and a higher reset cap than the per-IP window allows an attacker to sustain cheaply.
export function recipientCapKey(email: string, kind: EmailKind): string {
  // ...
  return `email|${kind}|` + createHmac("sha256", secret).update(normalizeEmail(email)).digest("hex").slice(0, 32);
}

// Option B: key the cap on recipient AND client IP (Better Auth's getIP), so one
// source cannot use up the victim's budget, and keep a loose global per-recipient
// ceiling (e.g. 10/h) as the flood guard.
```

Whichever option is chosen, log `[email] recipient cap reached` together with a count, so that sustained cap hits can be seen in Vercel logs.

### WR-02: Login and signup stay stuck in "Signing in..." / "Creating account..." after a network failure

**File:** `src/app/(auth)/login/page.tsx:73-78`, `src/app/(auth)/login/page.tsx:53-62`, `src/app/(auth)/signup/signup-form.tsx:80-84`, `src/app/(auth)/signup/signup-form.tsx:108-114`

**Issue:** `authClient` is created without `catchAllError` (`src/lib/auth-client.ts`), so a failure in better-fetch's underlying `fetch` (offline, DNS, aborted connection) is thrown, not returned as `{ error }` (`@better-fetch/fetch/dist/index.js:683-696`).

- `handleEmailSignIn` sets `loading` to true and awaits `authClient.signIn.email` with no try/finally. A throw leaves the submit button disabled on "Signing in..." until the page is reloaded, shows no message, and causes an unhandled promise rejection.
- `signup-form.tsx` has the same problem around `startInviteSignup` (a server action, which rejects when the network fails) and `authClient.signUp.email`.
- `handleGoogleSignIn` and `handleGoogleSignUp` also do not catch a throw.

`forgot/page.tsx`, `reset/page.tsx` and `resend-verification.tsx` already use try/catch/finally, so the auth forms are inconsistent.

**Fix:**
```tsx
setLoading(true);
try {
  const result = await authClient.signIn.email({ email, password });
  // ...existing branches...
} catch {
  setAlert({ message: AUTH_COPY.resetFailed /* or a new AUTH_COPY.networkFailed */, variant: "error" });
} finally {
  setLoading(false);
}
```
Apply the same pattern to `handleEmailSignUp` (wrap both `claimInviteCookie()` and `signUp.email`) and to both Google handlers.

### WR-03: Sign-up shows the unbranded "Sign up failed" for password-length errors (D-21 gap)

**File:** `src/app/(auth)/signup/signup-form.tsx:56-65`, `src/app/(auth)/field-validation.ts:27-31`

**Issue:** `newPasswordError` checks only the minimum length, and Better Auth rejects passwords over 128 characters with `PASSWORD_TOO_LONG`. On `/reset` that code is mapped to `AUTH_COPY.passwordTooLong` as an inline field error (`reset/page.tsx:57-60`). `/signup` sends every code outside `SIGNUP_ALERT_CODES` to `setError(SIGN_UP_FAILED)`. A pasted long passphrase (common with password managers) therefore gets a vague "Sign up failed" under the form, with no field highlight. The same happens with `PASSWORD_TOO_SHORT` if the server minimum ever changes. D-21 requires branded copy for every Better Auth error code reachable in these flows, and the shared `field-validation.ts` was meant to keep `/signup` and `/reset` consistent.

**Fix:** Check the maximum on the client and map the server codes in `showAuthError`:
```ts
// field-validation.ts
export const PASSWORD_MAX_LENGTH = 128;
export function newPasswordError(password: string): string | undefined {
  if (!password) return AUTH_COPY.passwordRequired;
  if (password.length < PASSWORD_MIN_LENGTH) return AUTH_COPY.passwordTooShort;
  if (password.length > PASSWORD_MAX_LENGTH) return AUTH_COPY.passwordTooLong;
  return undefined;
}
// signup-form.tsx showAuthError
else if (normalized === AUTH_ERROR_CODES.PASSWORD_TOO_SHORT) setFieldErrors((p) => ({ ...p, password: AUTH_COPY.passwordTooShort }));
else if (normalized === AUTH_ERROR_CODES.PASSWORD_TOO_LONG) setFieldErrors((p) => ({ ...p, password: AUTH_COPY.passwordTooLong }));
```

### WR-04: The lifecycle tests do not run the production `backgroundTasks` handler, so the D-22 reset path is only tested in "await" mode

**File:** `src/__tests__/lib/auth-account-lifecycle.test.ts:51-69`, `src/lib/auth-email.ts:6-7`

**Issue:** The comment at `auth-email.ts:6-7` says "auth.ts and the memoryAdapter tests both import these, so the tests run the production options". The reset path's D-22 behaviour does not come from these options, though. It comes from `advanced.backgroundTasks.handler` in `auth.ts:51-53`, and `makeAuth` in the lifecycle test leaves it out. Without that handler, Better Auth's `runInBackgroundOrAwait` awaits the send and swallows its error (`create-context.mjs:216-225`). That is why "still returns the same body when Resend fails (D-22)" (`:280-291`) and "returns the same body for known and unknown addresses" (`:265-278`) pass. Neither test exercises the production path, where the reset send is deferred through `after()`.

`auth-config.test.ts:64-69` only checks that the handler calls `after(p)`. If the handler were removed from `auth.ts`, the reset response would wait on Resend (up to 2 x 8 s, `email.ts:149-161`), and known addresses would again be distinguishable from unknown ones by timing. No test would fail.

**Fix:** Export the advanced options from `auth-email.ts` and use them in both places:
```ts
// auth-email.ts
export const advancedOptions = {
  backgroundTasks: { handler: (promise: Promise<unknown>) => after(promise) },
} satisfies NonNullable<BetterAuthOptions["advanced"]>;
// auth.ts: advanced: advancedOptions
// lifecycle test makeAuth: advanced: advancedOptions
```
Then assert `sent.length === 0` straight after `requestPasswordReset` resolves and `sent.length === 1` after `flushAfter()`, as the D-28 resend test already does.

### WR-05: The invite form's Copy button can fail with no feedback

**File:** `src/app/(dashboard)/dashboard/members/invite-form.tsx:57-62`

**Issue:** D-31 makes the copy link the fallback when the invite email fails ("Copy the link below and share it."). `navigator.clipboard.writeText` rejects when permission is denied, the document is not focused, or the context is insecure. `handleCopy` does not catch the rejection. The owner gets no toast and an unhandled rejection, at exactly the moment the email has already failed and the copy link is the only way to deliver the invite.

**Fix:**
```tsx
async function handleCopy() {
  try {
    await navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    toast.success("Invite link copied");
    setTimeout(() => setCopied(false), 2000);
  } catch {
    toast.error("Couldn't copy. Select the link and copy it manually.");
  }
}
```

## Info

### IN-01: The retry loop reports a 5xx followed by a network error as `network`

**File:** `src/lib/email.ts:152-162`

**Issue:** If the first attempt returns a 5xx and the second throws, `res` is reset to `null` and the result is `reason: "network"`, which hides the provider failure. With `AbortSignal.timeout(8000)` per attempt, a hung Resend also holds the awaited invite server action (`dashboard-actions.ts:181`) for about 16 s before the owner sees a result.

**Fix:** Keep the last non-null response (`const r = await fetch(...).catch(() => null); if (r) res = r;`). Consider a 5 s per-attempt timeout for the awaited invite path.

### IN-02: `BETTER_AUTH_SECRET` is used directly as the recipient-cap HMAC key

**File:** `src/lib/email.ts:55-67`

**Issue:** The same secret signs Better Auth cookies and JWTs. The inputs cannot collide (an email always contains `@`), so this cannot be exploited today. It still lacks domain separation, and rotating the auth secret silently resets every recipient cap.

**Fix:** Derive a purpose-specific key, e.g. `createHmac("sha256", secret).update("hf:email-cap:v1").digest()`, and use it as the HMAC key.

### IN-03: The recipient cap fails open on any DB error

**File:** `src/lib/email.ts:92-95`

**Issue:** If the rate-limit query fails, every send is allowed. Better Auth's own DB limiter shares the database, so during a partial outage neither limit holds. The behaviour is documented in the code and tests but not in D-23.

**Fix:** Record the fail-open choice in CONTEXT, or fail closed for `reset` and `verify` only (they are already silent to the user) and keep invite fail-open.

### IN-04: `escapeUserName` keeps bidi and zero-width characters and can split a surrogate pair

**File:** `src/lib/email.ts:33-46`

**Issue:** Only C0/C1 control characters are removed. U+202A-U+202E, U+2066-U+2069 and U+200B-U+200F pass through, so a display name can reorder text in the greeting. `.slice(0, 80)` counts UTF-16 code units and can leave a lone surrogate (for example, an emoji at position 80), which then renders as U+FFFD. Recipients only receive their own name, so the impact is cosmetic.

**Fix:** Add the ranges U+200B-U+200F, U+202A-U+202E and U+2066-U+2069 (written as backslash-u escapes in the regex source) to the strip regex, and truncate with `Array.from(cleaned).slice(0, 80).join("")`.

### IN-05: The `/verify` page echoes any `?email=` value

**File:** `src/app/(auth)/verify/page.tsx:11-20`

**Issue:** `/verify?email=<any text>` renders "We sent a verification link to <any text>" on the real domain, and the Resend button posts that value. React escapes the value, so there is no XSS, but the page can be used to show attacker-chosen text. The send itself goes through Better Auth's floor and the D-28 background send.

**Fix:** Render the address only when it passes `emailError(email) === undefined`, and otherwise fall back to the generic sentence and hide Resend.

### IN-06: The client email pattern is looser than the server's `z.email()`

**File:** `src/app/(auth)/field-validation.ts:10`

**Issue:** `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` accepts addresses that zod rejects (for example a one-letter TLD or a leading dot). On `/login` these produce the generic "Sign in failed" instead of the inline "Enter a valid email address.". On `/forgot` they produce a page-level alert instead of the field error.

**Fix:** Use `z.email().safeParse(value).success` in `emailError`, since zod is already client-safe and used in `schemas.ts`.

### IN-07: The template preheader shows in Outlook desktop

**File:** `docs/email-templates/verify-email.html:10`, `docs/email-templates/reset-password.html:10`, `docs/email-templates/invite.html:10`

**Issue:** The Word rendering engine ignores `display:none` on a `div`, so the preheader text appears above "THE HUDSONS" in Outlook for Windows. The HTML comment also sits between `</head>` and `<body>`, which is outside both elements. Browsers tolerate this, but some template editors move or drop it.

**Fix:** Use `style="display:none; mso-hide:all; max-height:0; max-width:0; overflow:hidden; opacity:0; font-size:1px; line-height:1px; color:#faf4ea;"`, move the comment inside `<head>`, and republish the three hosted templates.

### IN-08: The 7-day invite lifetime is defined in two places

**File:** `src/lib/dashboard-actions.ts:165-166`, `src/lib/email-templates.ts:46,51`, `docs/email-templates/invite.html:10,24`

**Issue:** `setDate(+7)` and the "expires in 7 days" copy are independent literals. If one changes without the other, the invite email states the wrong lifetime.

**Fix:** Export an `INVITE_TTL_DAYS = 7` constant from `invite.ts`, use it in `createInvite`, and add a test that `EMAIL_TEMPLATES.invite.expiryLine` contains it.

### IN-09: The verify-page countdown assertions can fail intermittently under real-time drift

**File:** `src/__tests__/components/verify-page.test.tsx:32`, `:49`, `:85`, `:98`

**Issue:** `vi.useFakeTimers({ shouldAdvanceTime: true })` also advances the fake clock with wall-clock time. If more than about 1 s of real time passes between the render or resend and the `/Resend in\s*60\s*s/` assertion (for example on a slow CI runner, or during a `findByRole` poll), the button reads "59" and the test fails.

**Fix:** Use `vi.useFakeTimers()` without `shouldAdvanceTime`. Drive the async `findBy*` waits with `vi.advanceTimersByTimeAsync`, or match `/Resend in\s*\d+\s*s/` and assert that the button is disabled.

### IN-10: The invite notice shows the address as typed, not as stored and emailed

**File:** `src/app/(dashboard)/dashboard/members/invite-form.tsx:48`, `src/lib/dashboard-actions.ts:164`

**Issue:** The server lowercases the address before storing and sending it. The notice shows `parsed.data.email` with its original case, so "Invite sent to Kid@Example.com" can differ from the pending-invite row below it.

**Fix:** Return the normalized `email` in the `createInvite` result and display that value.

---

_Reviewed: 2026-12-13T21:54:16Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
