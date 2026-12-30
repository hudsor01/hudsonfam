---
phase: 45
slug: account-lifecycle-email
status: approved
shadcn_initialized: true
preset: none (existing new-york / zinc base; all colors overridden in globals.css)
created: 2026-12-12
reviewed_at: 2026-12-12
---

# Phase 45 — UI Design Contract

> Visual and interaction contract for Account Lifecycle & Email. Covers the auth pages (`/verify`, `/forgot`, `/reset`, `/login`, `/signup` handoff) and the two Resend-hosted email templates. Pre-populated from 45-CONTEXT.md (D-01..D-21) and the existing `src/app/(auth)` pages. No new design tokens are introduced.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn (`components.json` present, new-york, lucide) |
| Preset | not applicable. Auth pages use plain Tailwind on theme tokens, not shadcn primitives. Keep that; do not restyle existing pages. |
| Component library | radix (via shadcn) for dashboard. Auth pages: native `<input>`/`<button>` with the shared class strings below |
| Icon library | lucide-react |
| Font | Headings `font-serif` (Georgia); body `font-sans` (system-ui). Both from `globals.css` |
| Layout shell | `src/app/(auth)/layout.tsx`: centered `max-w-sm` card (`bg-card border border-border rounded-xl p-6`). Unchanged |

Shared control classes (copy exactly from existing pages; extract to constants only if cheap):
- Input: `w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-text-dim focus:outline-none focus:border-primary`
- Primary button: `w-full bg-primary text-primary-foreground rounded-lg py-2.5 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50`
- Secondary (resend) button: same shape, `bg-secondary text-secondary-foreground border border-border hover:bg-secondary/80`
- Text link: `text-primary hover:underline`

---

## Spacing Scale

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Icon gaps, `mb-1` under headings |
| sm | 8px | Alert icon gap (`gap-2`), cooldown text gap |
| md | 16px | Alert padding and bottom margin (`px-4 py-4 mb-4`), `mt-4` link rows |
| lg | 24px | Card padding (`p-6`), heading-to-form (`mb-6`) |
| xl | 32px | Logo block `mb-8` |
| 2xl | 48px | not used |
| 3xl | 64px | not used |

Exceptions: existing control padding `px-3 py-2.5` (12px / 10px) and form stack `space-y-3` (12px) are inherited from Phase 41-44 pages and stay for visual consistency. No new off-scale values.

New-state vertical rhythm: icon-less state pages use `h1 mb-2` then body paragraph then `mt-4` action row; form pages use `h1 mb-1`, subtitle `mb-6`.

---

## Typography

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body (`text-sm`, subtitles, alerts, inputs, buttons) | 14px | 400 (buttons 500) | 1.5 |
| Meta (`text-xs`: links row, cooldown note, field errors) | 12px | 400 | 1.5 |
| Heading (`text-xl font-serif`) | 20px | 400 | 1.2 |
| Display | not used (logo block in layout is unchanged) | | |

Weights in use on these pages: 400 regular and 500 medium only (buttons). Logo "H" in the layout keeps its existing bold; not touched.

---

## Color

Source of truth `src/styles/globals.css` (hex values; tokens only in `.tsx`, no raw Tailwind colors, no gradients).

| Role | Token / Value | Usage |
|------|---------------|-------|
| Dominant (60%) | `background` #faf4ea | Page |
| Secondary (30%) | `card` #fffdf8, `border` #eadfce, `secondary` #f0e7d6 | Auth card, dividers, resend button |
| Accent (10%) | `primary` #c0673f (terracotta) | Primary submit buttons, text links, input focus border |
| Destructive | `destructive` #b23a2e | `AuthAlert` errors and inline field errors only |
| Success | `success` #5e7a52 | "Link sent" confirmation notices only |

Accent reserved for: primary submit button per page, text links (Forgot password?, Back to sign in, Request a new one), input focus border. Never on the resend button, alerts, or headings. The mustard `accent` token stays only on the layout footer link.

---

## Components and States

### AuthAlert extension (`src/app/(auth)/auth-alert.tsx`)
Add optional `variant?: "error" | "success"` (default `"error"`, so existing callers are unchanged).
- error: unchanged (`bg-destructive/10 border border-destructive/25 text-destructive`, `CircleAlert`).
- success: `bg-success/10 border border-success/25 text-success`, icon `CircleCheck`. `role="status"` (not `alert`) for success.
- Both: `rounded-lg px-4 py-4 text-sm mb-4 flex gap-2`, icon `size-4 shrink-0 aria-hidden`.

### Resend control (shared by `/verify` and `/login`)
- Small client component `ResendVerification({ email })`. Calls `authClient.sendVerificationEmail({ email, callbackURL: "/dashboard" })`.
- Cooldown: 60 seconds, starting when the page shows (a link has just been sent) and after every resend. Button is `disabled` with label `Resend in {n}s` (live countdown, `tabular-nums`), `aria-live="polite"` on a visually hidden status that announces only "You can resend now" when it reaches 0.
- Idle label: `Resend verification email`. Loading label: `Sending...`.
- Success: success `AuthAlert` "Another link is on its way." and cooldown restarts.
- 429: error `AuthAlert` `AUTH_COPY.rateLimited`, cooldown restarts at 60s.
- Other failure: error `AuthAlert` `AUTH_COPY.sendFailed`.
- Email source: `/verify?email=<addr>` query param (display only, never trusted). If missing, hide the resend button and show the "Back to sign in" link only.

### Page-by-page

**`/signup` handoff.** On success with `requireEmailVerification`, no session exists: replace `router.push("/dashboard")` with `router.push("/verify?email=" + encodeURIComponent(email))`.

**`/verify`** (becomes client component in `Suspense`)
- h1 `Check your email`
- body: `We sent a verification link to {email}. It expires in 24 hours.` (no email: `We sent you a verification link. It expires in 24 hours.`)
- meta line: `Can't find it? Check your spam folder.`
- `ResendVerification` below, then `Back to sign in` link row (`text-xs text-text-dim mt-4 text-center`).
- Verified-and-signed-in users never see this page (link lands on `/dashboard`, D-14).
- Invalid/expired verification token: Better Auth redirects to `/login?error=...` (see login).

**`/forgot`**
- Form state unchanged (h1 `Reset Password`, subtitle `Enter your email and we'll send a reset link`, button `Send Reset Link`, loading `Sending...`).
- After any well-formed submit that returns 2xx: h1 `Check Your Email`, body `If an account exists for {email}, we've sent a link to reset your password. It expires in 1 hour.`, `Back to sign in` link. Same output for existing, missing, Google-only and owner accounts (D-20).
- Honest errors (form stays, alert above form, email field keeps value): 429 `AUTH_COPY.rateLimited`; network failure or 5xx from our own endpoint `AUTH_COPY.sendFailed`; invalid email (client `type=email` plus server 400) `Enter a valid email address.` Never say whether an account exists. A Resend failure for a real account is NOT surfaced (CONTEXT D-22): the endpoint still returns 2xx and the page shows the generic sent state; the failure is logged server-side.
- Do not show the success state on any error (closes WR-03).

**`/reset`**
- Valid token state: h1 `New Password`, subtitle `Choose a password for your account. If you signed in with Google, this adds a password too.` Input `New password` (`minLength=8`, `autoComplete="new-password"`), helper `text-xs text-text-dim`: `At least 8 characters.` Button `Set Password`, loading `Saving...`.
- Token errors: Better Auth sends `?error=INVALID_TOKEN` to the redirect URL. `/reset` must treat missing `token` OR `error` param as invalid. Invalid/expired state: h1 `Link expired`, body `This reset link is invalid or has expired. Links last 1 hour.`, button-styled link (primary) `Request a new link` to `/forgot`.
- Submit errors: `INVALID_TOKEN` switches to the Link expired state; `PASSWORD_TOO_SHORT` / `PASSWORD_TOO_LONG` inline `text-destructive text-xs` mapped copy (`Use at least 8 characters.` / `That password is too long.`); 429 alert `AUTH_COPY.rateLimited`; other `AUTH_COPY.sendFailed`-style generic `Something went wrong. Try again.`. Never render raw `error.message`.
- Success: `router.push("/login?reset=1")`. `/login` shows a success `AuthAlert`: `Password updated. Sign in with your new password.`

**`/login`** (all via `AuthAlert`, branded copy only, raw code never rendered)
- Unverified email sign-in (`EMAIL_NOT_VERIFIED`, link auto-sent per D-13): error alert `Verify your email to sign in. We just sent a new link to {email}. It expires in 24 hours.` followed by `ResendVerification` (cooldown starts at 60s since a link was just sent). Replace the generic `Sign in failed` for this code only.
- Other failed sign-in: keep inline `Sign in failed` (non-disclosing, unchanged).
- Google refused for unverified existing account: alert `Verify your email first, then sign in with Google.` (D-17).
- Expired/invalid verification token (`?error=INVALID_TOKEN` or `TOKEN_EXPIRED` from the verify link): alert `This verification link is invalid or has expired. Sign in to get a new one.`
- Unknown Google failure (WR-06, any non-429 code not otherwise mapped, including `access_denied`, `state_mismatch`, account-linking codes): alert `Google sign-in didn't work. Try again, or use your email and password.` This is the new default for `/login`; the old invite-only fallback stays for `/signup` only.
- 429: `AUTH_COPY.rateLimited` (unchanged). Banned: unchanged.
- Alert priority when several apply: one alert at a time; latest event wins and replaces the previous.
- Verified-link success with a session lands directly on `/dashboard`; no login message.
- Verified-link success without a session (a mail scanner opened the link first, CONTEXT D-24): `/verify/complete` sends the user to `/login?verified=1`, which shows a success `AuthAlert`: `Your email is verified. Sign in to continue.`

### Focal point per state
- `/verify`: the `Check your email` heading, then the resend button.
- `/forgot` form: the `Send Reset Link` button. Sent state: the `Check Your Email` heading.
- `/reset` form: the `Set Password` button. Expired state: the `Request a new link` button.
- `/login` with an alert: the alert (top of card). Resend control sits directly under it.

### Focus, a11y
Alerts: `role="alert"` for errors, `role="status"` for success. After a state swap on `/forgot` and `/reset`, move focus to the new `h1` (`tabIndex={-1}`). Disabled controls keep `disabled` (not `aria-disabled`). Touch targets stay at 40px+ (`py-2.5` + 14px text). Resend countdown must not announce every second.

---

## Copywriting Contract

Voice: warm, plain, first person plural, no exclamation marks, never discloses whether an account exists (Phase 41 D-13). Links expire copy: reset 1 hour, verify 24 hours.

| Element | Copy |
|---------|------|
| Primary CTA (verify) | `Resend verification email` |
| Primary CTA (forgot) | `Send Reset Link` |
| Primary CTA (reset) | `Set Password` |
| Empty state | not applicable (no lists in this phase) |
| Error: send failure | `AUTH_COPY.sendFailed` = `We couldn't send that email. Wait a moment, then try again.` |
| Error: rate limit | existing `AUTH_COPY.rateLimited` = `Too many attempts. Wait a moment, then try again.` |
| Error: unverified sign-in | `AUTH_COPY.unverified` = `Verify your email to sign in. We just sent a new link to {email}. It expires in 24 hours.` |
| Error: Google link refused | `AUTH_COPY.verifyFirstGoogle` = `Verify your email first, then sign in with Google.` |
| Error: bad verification link | `AUTH_COPY.verifyLinkInvalid` = `This verification link is invalid or has expired. Sign in to get a new one.` |
| Error: reset link | `AUTH_COPY.resetLinkInvalid` = `This reset link is invalid or has expired. Links last 1 hour.` |
| Error: Google generic (WR-06) | `AUTH_COPY.googleFailed` = `Google sign-in didn't work. Try again, or use your email and password.` |
| Success: resent | `Another link is on its way.` |
| Success: password set | `Password updated. Sign in with your new password.` |
| Success: email verified (no session) | `Your email is verified. Sign in to continue.` |
| Destructive confirmation | none in this phase (no destructive actions) |

All new strings go in `AUTH_COPY` and the new codes in `AUTH_ERROR_CODES` / `getAuthErrorMessage` in `src/lib/auth-errors.ts` (D-21). Add a `getLoginErrorMessage` (or a `fallback` argument) so `/login` defaults to `googleFailed`.

---

## Email Templates (Resend-hosted, D-08/D-09)

Sender: `The Hudson Family <hello@thehudsonfam.com>`. Reply-to: none set (replies reach `hello@` via Cloudflare Email Routing). Tracking off (D-07). Single column, flat colors, no gradients, no images, no web fonts. Send by alias with `template: { id: <alias>, variables }`; subject and preheader are set in the template.

### Variables (Resend rules: ASCII letters/digits/underscore, ≤50 chars, none reserved)

Both templates use exactly these two variables; the unit test pins the payload to them:

| Variable | Type | Example fallback | Meaning |
|----------|------|------------------|---------|
| `user_name` | string | `there` | Display name from the user record, trimmed; send `there` when empty |
| `action_url` | string | none (required) | Full Better Auth link (`https://…`), used for the button href and the plain-link line |

Lifetimes are static in copy (reset 1 hour, verify 24 hours). If config lifetimes change, update template and spec together.

### Template 1: verify email

| Field | Value |
|-------|-------|
| Alias | `verify-email` |
| Subject | `Verify your email for The Hudson Family` |
| Preheader | `Confirm your address to finish setting up your account. This link expires in 24 hours.` |
| Heading | `Verify your email` |
| Body | `Hi {{{user_name}}},` / `Welcome to The Hudson Family. Confirm your email address to finish setting up your account.` |
| Button label | `Verify email` (href `{{{action_url}}}`) |
| Expiry line | `This link expires in 24 hours.` |
| Fallback line | `Button not working? Copy and paste this link into your browser:` then `{{{action_url}}}` as plain underlined text |
| Safety line | `If you didn't create an account, you can ignore this email.` |
| Footer | `The Hudson Family · thehudsonfam.com` |

### Template 2: reset password

| Field | Value |
|-------|-------|
| Alias | `reset-password` |
| Subject | `Reset your password for The Hudson Family` |
| Preheader | `Use this link to choose a new password. It expires in 1 hour.` |
| Heading | `Reset your password` |
| Body | `Hi {{{user_name}}},` / `We received a request to set a new password for your account. Choose a new one with the button below.` |
| Button label | `Choose new password` (href `{{{action_url}}}`) |
| Expiry line | `This link expires in 1 hour.` |
| Fallback line | same as Template 1 |
| Safety line | `If you didn't ask for this, you can ignore this email. Your password won't change.` |
| Footer | `The Hudson Family · thehudsonfam.com` |

Note: Resend template variables use triple braces `{{{name}}}` in the editor; confirm the exact syntax in the editor at build time and adjust only the delimiter, not names.

### Visual spec (fixed hex from globals.css; email clients cannot use CSS variables or OKLCH)

| Element | Value |
|---------|-------|
| Outer background | `#faf4ea` (background) |
| Container | 560px max width, centered, `#fffdf8` (card), 1px solid `#eadfce` (border), 12px radius, 32px padding |
| Outer vertical padding | 32px top/bottom around container |
| Wordmark row | `THE HUDSONS` text, 18px, weight 700, letter-spacing 0.05em, color `#43342a`, Georgia stack not required; 24px bottom margin. Optional 40px square `#c0673f` block with `H` in `#fffdf8` only if the editor makes it trivial; otherwise text only |
| Heading | 24px, weight 400, line-height 1.2, `#43342a`, `Georgia, 'Times New Roman', serif`, 16px bottom margin |
| Body text | 16px, weight 400, line-height 1.5, `#43342a`, `-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif`, 16px paragraph gap |
| Button | background `#c0673f`, text `#fffdf8`, 18px, weight 700 (large text, clears 3:1 contrast at 3.9:1), 8px radius, 16px 32px padding, centered block, no border, 24px top/bottom margin |
| Expiry / safety lines | 14px, `#7a6a5a` (muted-foreground, 5.1:1 on card) |
| Fallback link text | 14px, `#43342a`, underlined, `word-break: break-all` |
| Divider | 1px `#eadfce`, 24px vertical margin above footer |
| Footer | 14px, `#7a6a5a`, centered |
| Preheader | hidden text block (display none, max-height 0) at top, per Resend editor's preheader field |

Email type scale is exactly 24/18/16/14 px with weights 400 and 700 only.

Focal point per email: the button (the only filled, saturated element); heading is secondary.

Rules: no gradients, no box shadows, no background images, text-only wordmark acceptable, light theme only (no dark-mode overrides). All colors above map to existing theme tokens; do not invent new hex values.

---

## Planner Notes

- A test must pin the email template hex values (this spec's Visual spec table) to the matching `globals.css` token values, since emails cannot use `var()`.
- Research must confirm Better Auth returns `EMAIL_NOT_VERIFIED` only after the password check passes. A test must verify that a wrong password on an unverified account still shows the generic `Sign in failed` (no account enumeration) and does not send a link.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none new (auth pages use native controls; `lucide-react` `CircleCheck` icon only) | not required |
| Third-party | none | not applicable |

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: FLAG (inherited py-2.5 / space-y-3 kept for consistency with Phase 41-44 auth pages)
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-12-12 (gsd-ui-checker, revision 1)
