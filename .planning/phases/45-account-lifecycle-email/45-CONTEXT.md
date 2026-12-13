# Phase 45: Account Lifecycle & Email - Context

**Gathered:** 2026-12-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Users can recover and verify accounts by email, owner promotion stays verified-only, and Google and email/password sign-in can share one account (ACCT-01..04, audit SEC-06).

In scope:
- Real transactional email (verification and password reset) through Resend.
- `requireEmailVerification` for email/password accounts.
- Working forgot/reset flow with honest errors that never reveal whether an account exists.
- Google ↔ email/password account linking.
- Branded handling of every new auth error (verification, linking, reset).

Out of scope (other phases or backlog): inbound email handling, account deletion, a general account-settings page, password strength rules beyond Better Auth defaults (unless research shows the defaults are unsafe), and the canonical-host fix (Phase 47).

</domain>

<decisions>
## Implementation Decisions

### Email provider and sender
- **D-01:** **Resend** sends all transactional email. The owner is on the paid **Pro plan ($20/month)**: 50,000 emails/month, no daily cap, 10 domains, 5 webhook endpoints, hosted templates, open/click tracking per domain, and an automatic suppression list. Dedicated IPs and SSO are Scale-only and not needed.
- **D-02:** Call Resend's **REST API directly with `fetch`** (`POST https://api.resend.com/emails`, `Authorization: Bearer …`). There is **no SDK and no new npm package**. The send helper is `server-only` and returns typed results for expected failures. Use an `Idempotency-Key` per logical send where it helps (24 h window).
- **D-03:** Sender is **`The Hudson Family <hello@thehudsonfam.com>`**, sent from the **root domain** thehudsonfam.com. The owner chose this over Resend's subdomain recommendation. Resend's DKIM must sign as `d=thehudsonfam.com`, because the domain's existing DMARC is strict (`p=quarantine`, `adkim=s`, `aspf=s`). SPF alignment via Resend's return-path subdomain won't pass strict `aspf`, so DKIM alignment carries DMARC. Research must confirm Resend's DKIM `d=` and return-path setup, and that the existing root SPF record (Cloudflare include, `-all`) needs no change.
- **D-04:** **Replies** to `hello@thehudsonfam.com` go through the existing **Cloudflare Email Routing** on the root domain (MX is already `route1-3.mx.cloudflare.net`). The owner adds or confirms a rule forwarding `hello@` to their inbox. Resend is **send-only**: no inbound, no MX change, no webhook route.
- **D-05:** **`RESEND_API_KEY` is required in every environment, local dev included.** A missing key must fail loudly: add it to boot env validation (`src/lib/env.ts` `REQUIRED_SERVER_ENV`), and have the send helper error. It must never silently skip, and never log links instead of sending. The planner decides whether local dev throws at boot or at first send; either way the failure is unmissable.
- **D-06:** **Preview deployments send real emails.** The same key goes in the Vercel Preview scope, so the preview UAT exercises real verification and reset end to end. Previews share the production DB (existing constraint).
- **D-07:** Open and click **tracking is OFF** on the sending domain (Resend's own guidance for password-reset email; tracked links would rewrite the security links).

### Templates and email look
- **D-08:** Emails use **Resend-hosted templates**, sent by **alias** with `template: { id: <alias>, variables: {...} }`. There are two templates: verify-email and reset-password. Aliases, variable names and copy are the planner's/UI-SPEC's call, with variables in Resend's format (ASCII, underscore, ≤50 chars, no reserved names). Code must send exactly the agreed variables; a unit test pins the payload.
- **D-09:** **Claude builds and publishes both templates in the owner's Resend dashboard using the Claude-in-Chrome browser tools**, at the step the plan schedules. The owner is signed in, and Claude drives the editor.
  - Claude never creates, sees or types the **API key**. The owner creates it in Resend and puts it in Vercel (Production + Preview) and `.env.local` themselves.
  - Adding the Resend DNS records in Cloudflare is a settings change. Claude does it in Chrome only on the owner's explicit go at that step; otherwise it gives the owner exact records to add.
- **D-10:** Research must confirm that hosted templates are available on Pro and can be sent via the REST API by alias. If they aren't, fall back to repo-held, simple branded HTML plus plain-text templates, and say so before planning continues.
- **D-11:** Link lifetimes: the **password-reset link lasts 1 hour**, and the **verification link lasts 24 hours**.

### Verification policy
- **D-12:** `emailAndPassword.requireEmailVerification: true`. New email/password sign-ups get a verification email and no session until they verify. `/verify` becomes a real "check your email" page with a resend action.
- **D-13:** **An unverified account trying to sign in is refused** with branded "check your email" copy, and **a fresh verification link is sent automatically** (Better Auth `sendOnSignIn` or equivalent). A "resend verification email" action is available after a cooldown, and it respects the existing DB rate limiting.
- **D-14:** **Clicking the verification link verifies and signs the user straight in, landing on `/dashboard`** (`autoSignInAfterVerification` or equivalent).
- **D-15:** **Existing unverified accounts.** Production's only 2 unverified email/password accounts are the owner's own Phase 41/42 UAT test members (never signed in, no photos).
  - Keep them for the Phase 45 **preview UAT** as the "existing unverified account signs in → gets emailed a link" case.
  - **Delete them afterwards** with a one-off statement the owner runs, or Claude runs on the owner's explicit go.
  - No backfill or bulk-verify migration.

### Owner promotion (ACCT-03)
- **D-16:** Already enforced by Phase 41 (41-CONTEXT D-16): the invite bypass, `create.after` promotion and `session.create.after` promotion all require `emailVerified === true`. Phase 45 adds tests to formalize it now that email/password accounts can become verified:
  - An email/password account for `OWNER_EMAIL` still needs an invite to be created.
  - It is promoted to owner only after it verifies, on its next session.
  - It is never promoted while unverified.

### Account linking (ACCT-04)
- **D-17:** **A Google sign-in whose email matches an existing email/password account links automatically only if the existing account's email is already verified.**
  - If the existing account is unverified, refuse with branded copy like "Verify your email first, then sign in with Google".
  - This stops anyone who pre-registered someone else's email with a password from keeping access after the real owner links Google.
  - Research must establish how Better Auth 1.7.29's `account.accountLinking` (`trustedProviders`, verification checks) behaves for this case. If it doesn't enforce "existing account verified" natively, add a hook. Linking an existing user never runs `user.create`, so the invite gate is unaffected.
- **D-18:** **A Google-only user adds a password through the existing "Forgot password?" flow.** The emailed reset link sets a password on the same account. Research must confirm Better Auth 1.7's `resetPassword` creates a credential account when the user has none. If it can't, the fallback is a small dashboard "Set a password" control for signed-in users with no password. Flag it before planning.
- **D-19:** **The owner account may also add a password** through the same flow, with the same rules as everyone else. Owner sign-in via Google is unchanged.

### Errors and copy
- **D-20:** Forgot-password (ACCT-01, also closes Phase 44 review WR-03):
  - Every request for a well-formed email shows the same generic "if an account exists, we've sent a link" success, whether or not the account exists, is Google-only or is the owner's.
  - **Real errors are shown honestly:** rate limited (existing `AUTH_COPY.rateLimited`), network/server/email-provider failure, and invalid input. None of them may reveal whether an account exists.
- **D-21:** Every new Better Auth error code reachable in these flows gets branded copy in `src/lib/auth-errors.ts` (`AUTH_COPY` plus the code-to-copy mapper), and Google errors keep landing on `/login` via `onAPIError.errorURL`. These include unverified sign-in, unverified-account Google link, expired or invalid verification/reset tokens, and the account-linking codes. This also folds in Phase 44 review **WR-06** (a `/login` Google failure that isn't a 429 currently shows no message).

### Post-research decisions (2026-12-12, after 45-RESEARCH.md)
- **D-22 (narrows D-20):** A Resend failure on forgot-password is **not shown to the user**. Better Auth only sends when the account exists, so a "couldn't send" error would itself reveal the account. `/forgot` shows the generic sent state for every well-formed request. The provider failure is logged server-side (no email address in the log line; hash or omit it). `AUTH_COPY.sendFailed` is still used for network failures and 5xx responses from our own endpoint, and on `/verify`'s resend action. The owner said "you decide"; Claude chose the non-enumerating option.
- **D-23:** **Per-recipient send cap** on top of Better Auth's per-IP limit. At most 3 verification or reset emails per normalized address per hour, enforced in the send helper and backed by the existing DB `rateLimit` table (key prefix e.g. `email|<hash>`; no raw address stored). Over the cap, nothing is sent and the response is the same generic reply (no enumeration). The owner chose this.
- **D-24:** Verification links route through a new **`/verify/complete`** server route. `sendVerificationEmail` rewrites the link's `callbackURL` to it, because Better Auth sends invalid-token errors to `callbackURL`, not `errorURL`.
  - `?error=` → `/login?error=CODE`
  - session present → `/dashboard`
  - no session (a scanner pre-opened the link) → `/login?verified=1`, which shows the success notice "Your email is verified. Sign in to continue." The owner chose to show this message.
  - `callbackURL` must be same-origin only (no open redirect).
- **D-25:** Lifetimes are set explicitly: `emailVerification.expiresIn: 86400` (Better Auth defaults to 3600) and `resetPasswordTokenExpiresIn: 3600`. `revokeSessionsOnPasswordReset: true`, so a reset signs out other sessions (Claude's call, per research).
- **D-26:** Account linking uses Better Auth's native `requireLocalEmailVerified` default (true). No custom hook, no `trustedProviders`. A dist-parity test pins that default. `account_not_linked` maps to `AUTH_COPY.verifyFirstGoogle`.

- **D-27 [informational]:** **No `.env.example`** (owner, 2026-12-12). The project is private, so no env template is kept. `RESEND_API_KEY` is documented in the CLAUDE.md "Environment Variables" section (owner to-do) and enforced by `src/lib/env.ts`. No plan creates or updates a template file.
- **D-28:** **Verification sends run in the background** (owner, 2026-12-12, after a post-push security review). A signed-out `/send-verification-email` sends only for an existing unverified account and rethrows send errors, so awaiting the send revealed that account through an error or a response slower than Better Auth's 500 ms floor. `emailVerificationOptions.sendVerificationEmail` hands the send to `next/server` `after()` and logs failures without rethrowing, matching the reset path (D-22). Trade-off accepted: /verify's "Resend" shows success even if Resend fails; the failure is logged.
- **D-29:** **Invites are emailed** (owner, 2026-12-13, added during 45-10 UAT as plan 45-12). `createInvite` sends the Resend hosted template `invite` (source `docs/email-templates/invite.html`, same layout, colours and variables as the other two; `user_name` is always empty, so the greeting reads "Hi there,"). The Members page still shows the copy link as a fallback.
- **D-30:** The emailed invite link uses the auth base URL (`resolveAuthOrigins`): `https://thehudsonfam.com/signup?token=…` in production, the preview's branch host on previews. The copy link on the page is the same URL.
- **D-31:** The invite send is awaited and its result shown, because Members is owner-only (no enumeration surface). The invite is always created; the page says "Invite sent to {address}." or "Invite created, but the email didn't send. Copy the link below and share it." The send never throws; failures log `[email] send failed` / `[email] recipient cap reached` with `kind: invite`.
- **D-32:** Invite emails share the per-recipient cap (3 per hour, D-23) with verify and reset.
- **D-33 (2026-12-13, owner, from code review WR-01):** The cap key is recipient AND requester: anonymous sends (verify, reset) use the client IP (`x-vercel-forwarded-for`, else the first `x-forwarded-for` entry; Vercel overwrites both with the real client IP to prevent spoofing; IPv4-mapped unwrapped, IPv6 grouped by /64, anything else one shared "unknown" bucket); owner invites use a fixed "owner" source. One source therefore cannot use up a member's own reset/verify budget. Accepted trade-off: a recipient can receive more than 3 emails an hour from many different IPs; Better Auth's per-IP endpoint limits still apply.

### Claude's Discretion
- How the send helper, template aliases and variable names are organized (`src/lib/email.ts` or similar). Whether `from` is a constant or an env var. Idempotency-key strategy.
- Exact UI copy and layout for `/verify`, `/forgot`, `/reset` and the `/login` messages, within existing auth-page patterns. The UI-SPEC (`/gsd:ui-phase 45`) settles the copy.
- Resend cooldown length, and whether the auth forms touched here move to TanStack Form + zod. That's audit QA-05; fold it in only if it's cheap and doesn't widen scope.
- Password policy: keep Better Auth defaults unless research shows a concrete problem now that the owner can hold a password.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and audit
- `.planning/REQUIREMENTS.md` — ACCT-01..04 (Phase 45 rows).
- `.planning/v7.0-AUDIT.md` §SEC-06 — account lifecycle findings and fix outline (email transport, `sendResetPassword`, `emailVerification`, `requireEmailVerification`, verified-only promotion, account linking, branded `errorURL`). Owner decision list item 1 (provider) is resolved by D-01.
- `.planning/ROADMAP.md` — Phase 45 goal and success criteria.

### Prior auth decisions (do not re-litigate)
- `.planning/phases/41-auth-access-lockdown/41-CONTEXT.md`:
  - D-02/D-03: invite cookie, email-bound invites.
  - D-13: branded refusal copy that never reveals whether an account exists.
  - D-15: session deletion, no cookie cache.
  - D-16: verified-only owner bypass and promotion.
  - D-20: preview auth via `oAuthProxy`; production and previews must run the same Better Auth version.
- `.planning/phases/44-http-hardening-exposure/44-CONTEXT.md` — DB rate limiting (applies to the new email endpoints), env validation at boot.
- `.planning/phases/44-http-hardening-exposure/44-REVIEW.md` — WR-03 (forgot page) and WR-06 (silent `/login` Google failure), folded in via D-20/D-21.

### Resend (owner's Pro plan; read for D-01..D-11)
- https://resend.com/pricing — plan limits and features.
- https://resend.com/docs/api-reference/emails/send-email — REST send, `template`, `reply_to`, `Idempotency-Key`.
- https://resend.com/docs/api-reference/errors — status codes and error types.
- https://resend.com/docs/dashboard/domains/introduction — domain verification, DKIM/SPF/return-path, tracking settings.
- https://resend.com/docs/dashboard/domains/dmarc — DMARC alignment.
- https://resend.com/docs/dashboard/templates/introduction — hosted templates, aliases, variables, publishing.

### Better Auth 1.7.29
- Better Auth docs (via context7): `emailAndPassword` (`requireEmailVerification`, `sendResetPassword`, `resetPasswordTokenExpiresIn`), `emailVerification` (`sendVerificationEmail`, `sendOnSignUp`, `sendOnSignIn`, `autoSignInAfterVerification`, `expiresIn`), `account.accountLinking`. Verify against the installed `node_modules/better-auth` dist, since the project pins 1.7.29.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/lib/auth.ts` — Better Auth config. `emailAndPassword: { enabled: true }` is the only email setting today. It also holds `onAPIError.errorURL: "/login"`, the DB `rateLimit`, and the `databaseHooks` for the invite gate, owner promotion and OAuth token stripping.
- `src/lib/auth-hooks.ts` — `inviteGateBefore`, `inviteFinalizeAfter`, `ownerPromoteOnSession` (verified-only promotion), `guardAuthPaths` (`hooks.before`), and `isOwnerEmail`/`normalizeEmail`. A linking guard (D-17) belongs here, unit-testable without a Better Auth instance.
- `src/lib/auth-errors.ts` — `AUTH_ERROR_CODES`, `AUTH_COPY`, the code-to-copy mapper and `isRateLimitedError`; extend it for D-21.
- `src/app/(auth)/auth-alert.tsx` — branded alert used on login/signup/forgot.
- `src/app/(auth)/{login,signup,forgot,reset,verify}` — the pages exist. `/verify` is a static placeholder and `/forgot` always shows "Check Your Email" (WR-03).
- `src/lib/env.ts` + `src/instrumentation.ts` — boot env validation (names only). Add `RESEND_API_KEY` (D-05).
- `src/lib/auth-client.ts` — client calls (`requestPasswordReset`, sign-in/up).

### Established Patterns
- Server-only modules start with `import "server-only"`. Vitest aliases it.
- Better Auth error codes surface as `?error=CODE` on `/login` (redirect) or `result.error.code` (client calls), and are mapped to branded copy.
- Tests: Vitest with a mocked Prisma (`src/__tests__/mocks/prisma.ts`) and MSW for HTTP. The Resend `fetch` can be mocked with MSW.
- The DB-backed rate limit covers `/sign-in*` and the new email endpoints. The UAT must respect 3 attempts per 10 s on sign-in.

### Integration Points
- Better Auth config gains `emailVerification`, `sendResetPassword`, `requireEmailVerification` and `account.accountLinking`.
- Vercel env gains `RESEND_API_KEY` (Production + Preview).
- Cloudflare DNS gains the Resend sending records. The existing MX, SPF and DMARC stay.
- Preview UAT needs real inboxes. Owner `+alias` addresses work, but none go in committed docs (public repo).

</code_context>

<specifics>
## Specific Ideas

- The owner asked for Resend's offering to be researched against their **Pro plan** before deciding replies. Research confirmed inbound exists, but it would conflict with the root domain's Cloudflare Email Routing MX, so Cloudflare keeps handling replies (D-04).
- Domain facts checked live on 2026-12-12:
  - Root MX is Cloudflare Email Routing.
  - Root SPF is `v=spf1 include:_spf.mx.cloudflare.net -all`.
  - DMARC is `p=quarantine`, strict DKIM and SPF alignment, with an aggregate-report address (personal; do not copy it into committed files).
- Template building happens in Chrome in the owner's Resend session (D-09), as one D-08-style step: Claude drives, and the owner confirms at the checkpoint.

</specifics>

<deferred>
## Deferred Ideas

- Resend inbound email with webhook forwarding (not needed while Cloudflare Email Routing handles replies).
- Account deletion and a general account-settings page (audit SEC-06 mentions deletion; not in ACCT-01..04).
- Phase 44 review WR-02, WR-04 and WR-05 stay quick tasks (tracked in STATE.md). WR-01 (canonical host) stays in Phase 47.

</deferred>

---

*Phase: 45-account-lifecycle-email*
*Context gathered: 2026-12-12*
