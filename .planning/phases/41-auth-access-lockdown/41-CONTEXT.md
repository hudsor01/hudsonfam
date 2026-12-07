# Phase 41: Auth & Access Lockdown - Context

**Gathered:** 2026-12-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Only invited people can create accounts (by any path), nobody below owner can escalate privileges or touch owner-only surface collections, role/ban changes are validated and take effect immediately, and the placeholder SVG XSS is closed.

Requirements: AUTHZ-01, AUTHZ-02, AUTHZ-03, AUTHZ-04, AUTHZ-05, AUTHZ-06, SEC-01. The technical fixes are specified in `.planning/v7.0-AUDIT.md` §1 (SEC-01..05) and §2 (SEC-02). This discussion locked the user-facing policy decisions below.

Production state at discussion time (queried 2026-12-06, Neon `restless-glade-75250160`): **1 user** (owner, Google provider), **0 invite tokens**, 3 sessions. No unauthorized accounts exist; the open-signup hole has not been used.

</domain>

<decisions>
## Implementation Decisions

### Existing accounts
- **D-01:** No cleanup needed now: production holds only the owner account. The phase's final task re-queries production users after deploy and confirms only the owner exists (plus any legitimately invited users). Any unexpected account is reported to the owner for a decision. Never delete or ban automatically.

### Invite flow (incl. Google)
- **D-02:** The invite token travels through signup via a **short-lived httpOnly cookie**. Visiting `/signup?token=…` validates the token on the server and sets the cookie (Secure, SameSite=Lax, scoped to the auth flow, expires no later than the invite and within ~1 hour). Both the email/password form and "Continue with Google" on `/signup` rely on it. The server-side gate in Better Auth `databaseHooks.user.create.before` reads the cookie, so the gate is identical for email and OAuth account creation. Existing users signing in via Google don't trigger `user.create` and are unaffected.
- **D-03:** Every invite **must name an email**. `createInvite` rejects an invite without a valid email, and the invite form requires it. At signup, the account email must match the invite email (case-insensitive, trimmed); a mismatch is rejected (applies to Google accounts too).
- **D-04:** Invites stay single-use with a 7-day expiry. Consumption is atomic: a conditional update on `token` + `usedAt IS NULL` + `expiresAt > now()` must affect exactly 1 row, and `usedAt`/`usedById` get set. Two concurrent signups with one token can't both succeed. The existing `InviteToken.usedAt`/`usedById` columns are sufficient; no schema change is needed for invites.
- **D-05:** The broken client-side "mark invite used" POST to the GET-only `/api/invite/validate` is removed. The server hook is the only place an invite is consumed.

### Role model & permissions
- **D-06:** **Members** keep today's capabilities except surfaces: upload photos, create albums, and organize albums. **Memorial and Featured (kind=surface) are owner-only** for every mutation (add/remove/reorder/layout via actions, and `collectionId` on upload). Upload into Featured enforces `FEATURED_MAX` (9).
- **D-07:** **Ownership scoping:** a member can change **only their own photos and albums they created**. That covers publish/unpublish, layout, add/remove/reorder within an album, and edit album details. A member can't add even their own photo to an album someone else created. **Admins and the owner** can change everything outside surfaces (admins still can't touch surfaces, members or invites).
- **D-08:** Album ownership requires a new nullable `Collection.createdById` column. The migration backfills existing albums to the owner's user id. New albums record their creator. This is a **deliberate, owner-confirmed migration step**, never auto-applied.
- **D-09:** **Admin role = member + delete any photo + edit any album/photo outside surfaces.** No access to the Members page, invites, memorial, Featured, role changes or bans.
- **D-10:** **Invites always grant `member`.** The role choice is removed from invite creation, and the `admin` option in `createInvite` goes away. Promotion to admin happens only from the Members page (owner-only `updateUserRole`).
- **D-11:** Role changes (`updateUserRole`) accept only `member`/`admin`. Promoting to `owner` isn't possible through the UI or actions. They can't target the owner account or the acting user (AUTHZ-05).
- **D-12:** Better Auth admin-plugin endpoints (`/api/auth/admin/*`) are blocked for every non-owner. The app doesn't call them, so the simplest acceptable fix is a `hooks.before` guard that rejects `/admin/*` for all callers (owner included) unless the planner finds a real app usage. Admins must not be able to set-role, impersonate, set-user-password, remove-user, ban or list-users.

### Rejected / banned experience
- **D-13:** Refused signups show a **friendly, branded invite-only message**: "This site is for the Hudson family. Ask Richard for an invite." Cases with a specific reason show it: invite already used, invite expired, or "This invite is for a different email address". This covers `/signup` without a token, `/login` → Google with no existing account (Better Auth error redirect lands on a branded page or message, not Better Auth's default error page), and API-level rejections. Messages must not reveal whether an email has an account.
- **D-14:** Banning or demoting deletes the user's sessions immediately (bypassing the 5-minute cookie cache). `requireRole`/`requireSession` reject banned users. A banned user's next request signs them out and lands on `/login` with "Your access to the family dashboard has been removed."

### Post-research decisions (2026-12-06, owner-confirmed)
- **D-15 (refines D-14):** **Session deletion wins.** Ban/demote deletes all of the user's session rows in the same transaction as the user update, and `session.cookieCache` is removed from `auth.ts`, so revocation is immediate on every `getSession` call site. Because the next request has no session, the banned user lands on plain `/login`. The "Your access to the family dashboard has been removed." copy shows on `/login?reason=banned` (any residual-session path where `requireSession` sees `banned`) and on their next sign-in attempt (Better Auth `BANNED_USER` for email via `result.error.code` and for Google via `/login?error=BANNED_USER`).
- **D-16:** **OWNER_EMAIL invite bypass only for verified email.** The `user.create.before` gate lets an account whose email equals `OWNER_EMAIL` through without an invite **only when `emailVerified === true`** (today: Google sign-in only). An email/password sign-up using the owner's email still needs an invite and is never promoted. The existing `create.after`/`session.create.after` owner promotion is tightened to require `emailVerified` too. Phase 45 ACCT-03 later formalizes verified-only promotion for email/password.
- **D-17:** The Google invite-cookie round trip (Lax cookie surviving the OAuth redirect) must be verified by a **human check on a Vercel preview** before the phase is closed.

### Plan-time decisions (2026-12-07, owner-confirmed)
- **D-18:** **Phase 41 ships to production on its own**, without waiting for the v7.0 milestone PR. After 41 passes verification, its commits merge to `main` through a dedicated PR (Vercel deploys main), and the milestone branch continues from there. D-01's post-deploy production user audit runs right after that production deploy. `package.json`/`.gitignore` owner edits stay uncommitted and out of this PR.
- **D-19:** **Server actions touched in Phase 41 return typed errors instead of throwing for expected failures** (permission denied, Featured full, not found, validation), e.g. a `{ ok: true } | { error: <code> }` result. Clients map codes to the exact UI-SPEC copy, so the copy shows in production builds where thrown messages are redacted. Applies to collection actions, photo publish/layout/delete and member/invite actions changed in 41. Unexpected exceptions still throw. Phase 44 (AUTHZ-07) extends the pattern to all remaining actions and adds server-side zod.

- **D-20 (amends D-17, 2026-12-07, owner-confirmed):** Per-branch preview auth setup does not scale. Previews derive their own auth URL from Vercel system env (`VERCEL_ENV=preview` → `https://$VERCEL_BRANCH_URL`, with `VERCEL_URL` also trusted), so no per-branch env vars. Better Auth's `oAuthProxy` plugin (productionURL `https://thehudsonfam.com`) routes preview Google sign-in through the already-registered production callback; the account is still created on the preview host, so the `hf_invite` invite gate still applies. The proxy is enabled on Vercel (production + preview) only, not local dev. Because production must run the proxy before previews can use Google, the D-17 Google invite round trip is verified on **production immediately after the Phase 41 merge**; all other 41-09 checks run on the preview with email/password first. One-time project setup only: Preview-scope env vars (same `BETTER_AUTH_SECRET`, DB, Google, R2 values), no per-branch config.
  - **D-20 hardening (2026-12-07 review):** (a) Production's auth base URL is `PRODUCTION_URL` (`https://thehudsonfam.com`, the apex registered with Google in Phase 30), never `BETTER_AUTH_URL`: previews send Google `redirect_uri` to `PRODUCTION_URL` and production exchanges the code with its own base URL, so both legs must use the same host. The apex 308s to www at the Vercel edge (how production Google sign-in already works), so **no Google Console change is needed**. Because users browse on www, production pins the plugin's `currentURL` to `PRODUCTION_URL` so its own sign-ins skip the proxy (tested; a mutation without the pin fails). (b) Production disables `/oauth-proxy-callback` (`disabledPaths`, 404): it only forwards preview profiles from its `/callback/:id` hook. (c) On previews, `guardOAuthProxyCallback` requires the profile's OAuth state to still be pending and to match the browser's signed state cookie (single use, no replay, no login CSRF); 1.6.12's plugin skips both checks. (d) Google `errorCallbackURL` is absolute (`window.location.origin + ...`) so errors raised on production's callback leg return to the preview. (e) Preview and production must run the same Better Auth version (1.7 changes the proxy encryption keys, hand-off path and verification identifiers); a test tripwire pins 1.6.x until Phase 42 re-verifies this and ships the upgrade to production before relying on preview Google sign-in.

### Claude's Discretion
- Placeholder SVG fix (SEC-01): validate `id` and/or drop the echoed text entirely, add `nosniff` + restrictive CSP. Exact approach is up to the planner. Colors in that SVG should move to theme-consistent values if touched.
- Whether members can delete their own photos: **not discussed. Keep current behavior** (delete stays owner/admin only).
- Exact cookie name, max-age (≤1h, ≤ invite expiry) and the invite-validation route shape (server action vs route handler on `/signup`).
- How "hide owner-only controls from members" is implemented in `photo-actions.tsx` (role passed from server component). Surface collections are labelled by their own title, not "(Memorial)".
- Test structure for the new behavior (route/hook-level tests with mocked prisma and Better Auth context).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Audit (source of every fix)
- `.planning/v7.0-AUDIT.md` §1 SEC-01 (invite gate design, incl. why NOT `disableSignUp` and why Google `disableImplicitSignUp` alone is bypassable), SEC-02 (placeholder XSS), SEC-03 (admin plugin), SEC-04 (surface collections + FEATURED_MAX on upload), SEC-05 (role/ban + session revocation)
- `.planning/research/v7.0-audit-raw.json`: full evidence and verifier reasoning, including Better Auth 1.6.12 dist file/line references (`plugins/admin/routes.mjs`, `access/statement.mjs`, `sign-up.mjs:143`, `sign-in.mjs:115`, `callback.mjs:149`)

### Requirements & roadmap
- `.planning/REQUIREMENTS.md`: AUTHZ-01..06, SEC-01
- `.planning/ROADMAP.md`: Phase 41 success criteria; milestone-wide rules (green lint/typecheck/test + Vercel preview; migrations owner-confirmed)

### Library docs
- Better Auth docs (via context7): `databaseHooks.user.create.before` return/abort semantics, `hooks.before` + `createAuthMiddleware`, `APIError`, admin plugin `roles`/`adminRoles`, session revocation APIs. Note Phase 42 upgrades better-auth 1.6.12 → 1.7.29, so prefer APIs stable across both.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/lib/session.ts`: `requireSession` / `requireRole` (the place to add the banned check and an ownership helper)
- `src/lib/featured.ts`: `FEATURED_SLUG`, `FEATURED_MAX` constants
- `src/lib/collection-actions.ts`: all collection mutations; `EDIT_ROLES` constant to replace with an owner-only rule for surfaces and per-resource ownership checks
- `src/lib/dashboard-actions.ts`: `updateUserRole`, `banUser`, `unbanUser`, `createInvite`, `deleteInvite`, `deletePhoto`
- `Photo.uploadedById` already exists (photo ownership); `InviteToken.usedAt`/`usedById` already exist

### Established Patterns
- Server actions call `requireRole([...])` first; pages under `(dashboard)` rely on the layout's `requireRole(["owner","admin","member"])` plus page-level owner checks (members, memorial, featured)
- Auth: Better Auth with `prismaAdapter`, `admin({ defaultRole: "member" })`, `databaseHooks.user.create.after` + `session.create.after` for OWNER_EMAIL promotion (`src/lib/auth.ts`)
- Forms: TanStack Form + zod (`src/lib/schemas.ts`); alerts use the `bg-destructive/10 …` token pattern
- Tests: Vitest + MSW, Prisma mocked via `src/__tests__/mocks/prisma.ts`; existing invite tests cover GET validation only

### Integration Points
- `src/lib/auth.ts`: add `databaseHooks.user.create.before` (invite gate + role) and `hooks.before` (block `/admin/*`)
- `src/app/(auth)/signup/page.tsx` + `src/app/api/invite/validate/route.ts`: token validation that sets the cookie; remove the broken POST
- `src/app/(auth)/login/page.tsx`: OAuth error handling for refused new Google users → branded message
- `src/app/api/photos/route.ts`: surface + FEATURED_MAX + album-ownership checks for `collectionId`
- `src/app/(dashboard)/dashboard/photos/photo-actions.tsx`, `members/invite-form.tsx`, `members/member-actions.tsx`: hide owner-only controls, require invite email, remove role choice from invites, restrict role options
- `src/app/api/images/placeholder/[id]/route.ts`: SEC-01
- `prisma/schema.prisma` + new migration: `Collection.createdById` (D-08)

</code_context>

<specifics>
## Specific Ideas

- Invite-only copy: "This site is for the Hudson family. Ask Richard for an invite."
- Banned copy: "Your access to the family dashboard has been removed."
- Wrong-email copy: "This invite is for a different email address."
- Post-deploy check (D-01): production user list must equal the owner plus any users created through invites during the phase.

</specifics>

<deferred>
## Deferred Ideas

None. Discussion stayed within phase scope. (Email verification, password reset and account linking are already Phase 45 / ACCT-01..04.)

</deferred>

---

*Phase: 41-auth-access-lockdown*
*Context gathered: 2026-12-06*
