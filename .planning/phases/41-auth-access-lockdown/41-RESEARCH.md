# Phase 41: Auth & Access Lockdown - Research

**Researched:** 2026-12-06
**Domain:** Better Auth (1.6.12 installed, 1.7.29 pinned in package.json for Phase 42) server-side invite gate, admin-plugin lockdown, ownership-scoped server actions, Prisma migration, SVG hardening
**Confidence:** HIGH (all Better Auth behavior read from installed dist source and the 1.7.29 tarball; diffs checked)

## Summary

The invite gate is implementable entirely with stable Better Auth surface: `databaseHooks.user.create.before(user, ctx)` (same signature in 1.6.12 and 1.7.29), plus a top-level `hooks.before` built with `createAuthMiddleware`. The hook fires for BOTH email sign-up and OAuth account creation (`createOAuthUser` and `createUser` both go through `createWithHooks`), and `ctx` is the endpoint context (has `getCookie`, `headers`, `request`, `path`) for both. Throwing an `APIError` aborts creation. The one version-sensitive area is how the thrown error surfaces on the OAuth redirect: 1.6.12 turns `e.message` (spaces to underscores) into `?error=`, 1.7.29 uses `e.body.code`. Throwing `APIError` whose `message` AND `code` are the same space-free token (e.g. `INVITE_REQUIRED`) yields an identical `/login?error=INVITE_REQUIRED` on both versions.

The admin plugin must be kept (its `session.create.before` banned check and `banned`/`role` columns are load-bearing, and the app calls no `/admin/*` endpoint), and locked with a `hooks.before` prefix guard on `ctx.path.startsWith("/admin/")`. Session revocation on ban/demote requires turning off `session.cookieCache` (deleting DB rows does NOT invalidate a cached signed cookie). Invite token travels in an httpOnly cookie set by a server action called immediately before sign-up/Google (cookies cannot be set from a page render in Next 16); `SameSite=Lax` survives the Google top-level GET redirect back.

**Primary recommendation:** Put hook logic in a pure, exported module (`src/lib/auth-hooks.ts`) wired into `auth.ts`, so it is unit-testable by calling the functions directly with a fake `ctx`; claim invites with an atomic `updateMany` in `before` (reservation), finalize `usedById` in `after`, fail closed, and reclaim stale reservations after 5 minutes.

## User Constraints (from CONTEXT.md)

<user_constraints>
### Locked Decisions
(copied verbatim; see 41-CONTEXT.md for the full text)

- **D-01:** No cleanup needed now: production holds only the owner account. The phase's final task re-queries production users after deploy and confirms only the owner exists (plus any legitimately invited users). Any unexpected account is reported to the owner for a decision. Never delete or ban automatically.
- **D-02:** The invite token travels through signup via a **short-lived httpOnly cookie**. Visiting `/signup?token=…` validates the token on the server and sets the cookie (Secure, SameSite=Lax, scoped to the auth flow, expires no later than the invite and within ~1 hour). Both the email/password form and "Continue with Google" on `/signup` rely on it. The server-side gate in Better Auth `databaseHooks.user.create.before` reads the cookie, so the gate is identical for email and OAuth account creation. Existing users signing in via Google don't trigger `user.create` and are unaffected.
- **D-03:** Every invite **must name an email**. `createInvite` rejects an invite without a valid email, and the invite form requires it. At signup, the account email must match the invite email (case-insensitive, trimmed); a mismatch is rejected (applies to Google accounts too).
- **D-04:** Invites stay single-use with a 7-day expiry. Consumption is atomic: a conditional update on `token` + `usedAt IS NULL` + `expiresAt > now()` must affect exactly 1 row, and `usedAt`/`usedById` get set. Two concurrent signups with one token can't both succeed. The existing `InviteToken.usedAt`/`usedById` columns are sufficient; no schema change is needed for invites.
- **D-05:** The broken client-side "mark invite used" POST to the GET-only `/api/invite/validate` is removed. The server hook is the only place an invite is consumed.
- **D-06:** Members keep today's capabilities except surfaces: upload photos, create albums, and organize albums. **Memorial and Featured (kind=surface) are owner-only** for every mutation (add/remove/reorder/layout via actions, and `collectionId` on upload). Upload into Featured enforces `FEATURED_MAX` (9).
- **D-07:** Ownership scoping: a member can change **only their own photos and albums they created** (publish/unpublish, layout, add/remove/reorder within an album, edit album details). A member can't add even their own photo to an album someone else created. **Admins and the owner** can change everything outside surfaces (admins still can't touch surfaces, members or invites).
- **D-08:** Album ownership requires a new nullable `Collection.createdById` column. The migration backfills existing albums to the owner's user id. New albums record their creator. Deliberate, owner-confirmed migration step, never auto-applied.
- **D-09:** Admin role = member + delete any photo + edit any album/photo outside surfaces. No access to Members page, invites, memorial, Featured, role changes or bans.
- **D-10:** Invites always grant `member`. Role choice removed from invite creation; `admin` option in `createInvite` goes away. Promotion to admin only from the Members page (owner-only `updateUserRole`).
- **D-11:** `updateUserRole` accepts only `member`/`admin`. Promoting to `owner` isn't possible through UI or actions. Can't target the owner account or the acting user (AUTHZ-05).
- **D-12:** Better Auth admin-plugin endpoints (`/api/auth/admin/*`) are blocked for every non-owner. Simplest acceptable fix is a `hooks.before` guard rejecting `/admin/*` for all callers (owner included) unless the planner finds real app usage.
- **D-13:** Refused signups show a friendly branded message: "This site is for the Hudson family. Ask Richard for an invite." Specific reasons for used / expired / "This invite is for a different email address". Covers `/signup` without token, `/login` → Google with no account (branded page/message, not Better Auth's default error page), and API-level rejections. Messages must not reveal whether an email has an account.
- **D-14:** Banning or demoting deletes the user's sessions immediately (bypassing the 5-minute cookie cache). `requireRole`/`requireSession` reject banned users. A banned user's next request signs them out and lands on `/login` with "Your access to the family dashboard has been removed."

### Claude's Discretion
- Placeholder SVG fix (SEC-01): validate `id` and/or drop echoed text, add `nosniff` + restrictive CSP. Colors theme-consistent if touched.
- Whether members can delete their own photos: not discussed. Keep current behavior (delete stays owner/admin only).
- Exact cookie name, max-age (<=1h, <= invite expiry), and invite-validation route shape (server action vs route handler on `/signup`).
- How "hide owner-only controls from members" is implemented in `photo-actions.tsx` (role passed from server component). Surface collections labelled by own title, not "(Memorial)".
- Test structure for the new behavior (route/hook-level tests with mocked prisma and Better Auth context).

### Deferred Ideas (OUT OF SCOPE)
None. (Email verification, password reset, account linking are Phase 45 / ACCT-01..04.)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTHZ-01 | No account creation without valid invite, by any path (email API, Google from /login or /signup) | `user.create.before` fires for email and OAuth; cookie read via `ctx.getCookie`; `hooks.before` on `/sign-up/email` as enumeration guard |
| AUTHZ-02 | Atomic single-use consumption, invite role, email mismatch rejected | Reservation `updateMany` in `before`, `usedById` in `after`; role forced to `member` via returned `{data:{role}}` |
| AUTHZ-03 | Admin-plugin endpoints 403 for admin/member | `hooks.before` + `createAuthMiddleware` prefix guard on `/admin/`; plugin retained |
| AUTHZ-04 | Surface collections owner-only incl. upload route + FEATURED_MAX; no owner-only controls for members; label by title | Permission helpers in collection-actions + `/api/photos` checks; photo-actions/album page changes listed |
| AUTHZ-05 | Role changes validated; cannot target owner or self | zod enum + target lookup in `updateUserRole` (and same guards in `banUser`) |
| AUTHZ-06 | Ban/demote revokes sessions immediately; `requireRole` rejects banned | `prisma.session.deleteMany`, disable `cookieCache`, banned check in `requireSession` |
| SEC-01 | Placeholder SVG cannot reflect markup; nosniff + CSP | Drop echoed text, no id-derived markup, headers |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Invite gate (create user) | API / Backend (Better Auth hook) | Database (atomic claim) | Must be server-enforced for every path |
| Invite token cookie | Frontend Server (server action sets cookie) | Browser (sends cookie) | httpOnly; set before auth call |
| Branded refusal messaging | Browser/Client (login/signup pages map `error` codes) | API (stable error codes) | Pages are client components using `authClient` |
| Admin endpoint lockdown | API / Backend (`hooks.before`) | — | Covers HTTP and server-side `auth.api` |
| Role / ownership authorization | API / Backend (server actions, route handlers) | Frontend Server (computes `canEdit` flags) | UI only reflects server checks |
| Session revocation | Database (session rows) | API (requireSession banned check) | Cookie cache must be off |
| Collection ownership | Database (`createdById`) | API | New column + migration |
| Placeholder SVG | API route | CDN headers | Static-ish output |

## Standard Stack

### Core (no new packages)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| better-auth | 1.6.12 installed / 1.7.29 target [VERIFIED: node_modules + `npm view better-auth@1.7.29`] | Auth, `databaseHooks`, `hooks.before`, admin plugin | Already in use |
| `better-auth/api` exports `createAuthMiddleware`, `APIError` | same | Build hooks.before guard / throw errors | Documented hook API [VERIFIED: dist/api/index.mjs exports] |
| zod | already installed | Validate role enum / invite email | Project standard (CLAUDE.md) |
| Prisma v7 | already installed | `updateMany` atomic claim, migration | Project standard |
| next/headers `cookies()` | Next 16.2 | Set invite cookie in server action | Only legal place besides route handlers |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Keep admin plugin + block | Drop plugin, use `user.additionalFields` for role/banned | Loses plugin's `session.create.before` banned check (would be reimplemented); changes `Session` types right before Phase 42 upgrade. Not worth it (D-12 says simplest fix). |
| `disabledPaths` option | `hooks.before` | `disabledPaths` only applies at the HTTP router (`api/index.mjs:163`) and needs every path enumerated; the prefix hook also covers `auth.api.*` and future 1.7.x admin endpoints. Use the hook. |
| Disable `cookieCache` | Pass `query:{disableCookieCache:true}` per call | Per-call needs every `auth.api.getSession` call site (session.ts, `/api/photos`, `/api/images/[...path]`) and leaves client `useSession` stale. Disabling globally is one line. |

**Installation:** none. **Package Legitimacy Audit:** no new packages installed in this phase; slopcheck not required.

## Architecture Patterns

### Data flow

```
/signup?token=T (server component)
  -> prisma.inviteToken.findUnique (read-only) -> state: valid | used | expired | none
  -> renders form (email prefilled readOnly)
User clicks Create Account / Google
  -> server action startInviteSignup(T): re-validate, cookies().set("hf_invite", T, {httpOnly, sameSite:"lax", secure, path:"/api/auth", maxAge})
  -> authClient.signUp.email(...)  | authClient.signIn.social({provider, callbackURL, errorCallbackURL:"/login", newUserCallbackURL})
        |                                   |
   POST /api/auth/sign-up/email        Google -> GET /api/auth/callback/google (cookie sent: top-level GET, Lax)
        |                                   |
   hooks.before: path=/sign-up/email & no cookie -> APIError INVITE_REQUIRED (no email-exists oracle)
        \___________________ both paths ___________________/
                       databaseHooks.user.create.before(user, ctx)
                         owner bypass? -> allow, role owner
                         token = ctx.getCookie(name); atomic claim; email match
                         -> {data:{role:"member"}}   | throw APIError(code)
                       create user -> user.create.after(user, ctx): set usedById (+ owner promote)
Failure code -> email: JSON {code,message}; OAuth: redirect /login?error=CODE
/login maps CODE -> branded copy (unknown -> generic invite-only)
```

### Recommended structure
```
src/lib/auth-hooks.ts        # inviteGateBefore, inviteFinalizeAfter, blockAdminPaths, signUpCookieGuard (pure, exported)
src/lib/auth.ts              # wires hooks; cookieCache disabled
src/lib/invite.ts            # INVITE_COOKIE name, readInviteCookie(ctx), classifyInvite(token) shared with signup page + server action
src/lib/permissions.ts       # canMutateCollection / canEditPhoto helpers, PERMISSION_DENIED message
src/app/(auth)/signup/actions.ts   # "use server" startInviteSignup(token)
```

### Pattern 1: `databaseHooks.user.create.before`
**Verified facts** [VERIFIED: node_modules/better-auth/dist/db/with-hooks.mjs; 1.7.29 tarball diff]:
- Signature `before(user, ctx)`; `ctx` = current endpoint context (`getCurrentAuthContext()` in 1.6.12, `tryGetCurrentAuthEndpointContext()` in 1.7.29 — may be `null` outside an endpoint, so fail closed when `ctx` is null).
- Return `false` => creation silently skipped (`createWithHooks` returns `null`; sign-up then errors generically, OAuth returns `unable to create user`). Return `{ data: {...} }` => shallow-merged over the data (this is how to force `role`). Throw `APIError` => abort with that error. **Use throw** (gives a stable code).
- Fires for email sign-up (`createUser`) and OAuth (`createOAuthUser`), and the admin plugin's own `user.create.before` (default role) runs in the same chain; returning `{data:{role:"member"}}` is merged either order. Returned `data` merges over `actualData` so the hook's role wins.
- Cookie read: `ctx.getCookie("hf_invite")` (better-call context, `getCookie: (key, prefix)` reads request `Cookie` header from `context.headers` or `context.request.headers`) [VERIFIED: better-call 1.3.5 dist/context.mjs:13,34]. Defensive fallback: parse `ctx.request?.headers.get("cookie") ?? ctx.headers?.get("cookie")`. Wrap in a single `readInviteCookie(ctx)` helper and unit-test both.
- Better Auth does not prefix custom cookies; our cookie is raw `hf_invite`.

**Error surfacing on OAuth callback** [VERIFIED: 1.6.12 `oauth2/link-account.mjs` catch + `api/routes/callback.mjs:149-170`; 1.7.29 `link-account.mjs:349`, `callback.mjs:164`]:
- 1.6.12: `handleOAuthUserInfo` catches the APIError, returns `{error: e.message}`; callback redirects to `${errorURL}?error=${message.split(" ").join("_")}`. The `code` is lost.
- 1.7.29: APIError is rethrown; callback does `redirectOnError(e.body.code, e.body.message)` => `?error=<code>&error_description=<message>`.
- Stable choice: `throw APIError.from("FORBIDDEN", { code: "INVITE_REQUIRED", message: "INVITE_REQUIRED" })` (message == code, no spaces). Result on both: `/login?error=INVITE_REQUIRED`. (`APIError.from` exists in 1.6.12 — used by `admin.mjs`.) Codes to define: `INVITE_REQUIRED`, `INVITE_USED`, `INVITE_EXPIRED`, `INVITE_EMAIL_MISMATCH`. Keep `error_description` equal to the code (never put user data in it).
- Error redirect target: `errorURL` comes from `signIn.social({ errorCallbackURL })` (schema `sign-in.mjs:17`); if omitted it is `${baseURL}/error` (Better Auth's default page = the unbranded page the audit flagged). Pass `errorCallbackURL: "/login"` from BOTH `/login` and `/signup` Google buttons, and additionally set `onAPIError: { errorURL: "/login" }` in `betterAuth()` as the fallback for other callback errors (`callback.mjs:32` default). Also `errorURL` carries on a signup-page wrong-email: send Google flow from `/signup` with `errorCallbackURL: "/signup"` plus the token still in cookie? Simpler: `errorCallbackURL` = `/signup?token=T` for the `/signup` button so the wrong-email alert renders on `/signup` with the form (UI-SPEC: wrong-email keeps form visible). `/signup` must therefore also read `?error=`.
- Email sign-up failures return JSON `{ code, message }`; client `result.error.code` is the stable key.
- Banned user (admin plugin `session.create.before` throws `BANNED_USER`): email login => `result.error.code === "BANNED_USER"`; Google => `/login?error=BANNED_USER` (callback catch `e.body.code` in 1.6.12 lines 149-152 and 1.7.29). Map `BANNED_USER` to the banned copy as well.

**Enumeration guard:** email `sign-up/email` pre-checks `findUserByEmail` BEFORE hooks and returns 422 "user exists" (`sign-up.mjs` ~line 140), which would let an uninvited caller probe emails. Add `hooks.before` matcher: `ctx.path === "/sign-up/email"` and no invite cookie => throw `INVITE_REQUIRED`. (Valid-cookie callers can still probe their own invited email only.)

**Owner bypass (OWNER_EMAIL):** the existing after-hook promotes by email match, and email/password sign-up does not verify email (`emailVerified:false`). Allow the owner path only when `user.emailVerified === true && user.email.toLowerCase() === OWNER_EMAIL.toLowerCase()` (true only for Google). Never bypass for email/password. Otherwise a restore/disaster scenario would let anyone register OWNER_EMAIL with a password. Set `role: "owner"` in the returned data. [ASSUMED: owner bypass is wanted; it preserves current disaster-recovery behavior — confirm in Open Questions.]

### Pattern 2: Atomic invite consumption (safest sequence)
The user id does not exist in `before`. Sequence:
1. `before`: read cookie; `findUnique({where:{token}})`; classify (missing/invalid -> `INVITE_REQUIRED`; `usedAt` set and not a stale reservation -> `INVITE_USED`; expired -> `INVITE_EXPIRED`; email `trim().toLowerCase()` mismatch -> `INVITE_EMAIL_MISMATCH`). Do the email check BEFORE claiming, so a wrong-account Google attempt does not burn the invite.
2. Claim (reservation), one statement:
```ts
const now = new Date();
const staleBefore = new Date(now.getTime() - 5 * 60_000);
const { count } = await prisma.inviteToken.updateMany({
  where: {
    token,
    expiresAt: { gt: now },
    OR: [{ usedAt: null }, { usedById: null, usedAt: { lt: staleBefore } }], // reclaim abandoned reservation
  },
  data: { usedAt: now },
});
if (count !== 1) throw inviteError("INVITE_USED");
```
   Postgres executes this as a single conditional UPDATE under row lock, so two concurrent signups cannot both get `count === 1` (D-04). Return `{ data: { role: "member" } }`.
3. `after(user)` (queued after the transaction commits): `prisma.inviteToken.updateMany({ where: { token, usedById: null }, data: { usedById: user.id } })` (token read from `ctx` cookie again; `after` receives `(user, ctx)`). Also keep the owner-promotion logic here.
4. Failure after claim (user create throws, e.g. DB error): the reservation stays (`usedAt` set, `usedById` null). Fail closed: the invite looks used; it becomes reclaimable after 5 minutes by the stale-reservation clause, or the owner re-issues. If `after` fails to write `usedById`, the user exists and `usedById` is null; the email-uniqueness check blocks a second account for that email and the invite is email-bound, so residual risk is nil. Log the failure.
5. The sign-up route wraps creation in `runWithTransaction(ctx.context.adapter, ...)`, but our `prisma` writes use the global client, so the claim is NOT rolled back by a Better Auth transaction failure — hence the reservation design (do not rely on transactional rollback).
6. Cookie cleanup: best-effort `ctx.setCookie("hf_invite","",{maxAge:0,path:"/api/auth"})` in `after` (OAuth redirect preserves response headers; verify in test). Not required for correctness (invite is single-use, cookie <= 1h).
7. Page-level "used" classification must ignore fresh reservations: treat `usedAt && usedById` as used; `usedAt` within 5 min with no `usedById` as "in progress" (render as used).

### Pattern 3: Block `/admin/*`
```ts
// Source: dist/plugins/admin/routes.mjs (all endpoints are createAuthEndpoint("/admin/...")); hooks.before matches context.path
import { createAuthMiddleware, APIError } from "better-auth/api";
hooks: {
  before: createAuthMiddleware(async (ctx) => {
    if (ctx.path.startsWith("/admin/")) {
      throw APIError.from("FORBIDDEN", { code: "ADMIN_ENDPOINTS_DISABLED", message: "ADMIN_ENDPOINTS_DISABLED" });
    }
    if (ctx.path === "/sign-up/email" && !readInviteCookie(ctx)) throw inviteError("INVITE_REQUIRED");
  }),
},
```
- Admin plugin endpoints (all under `/admin/`): set-role, get-user, create-user, update-user, list-users, list-user-sessions, unban-user, ban-user, impersonate-user, stop-impersonating, revoke-user-session, revoke-user-sessions, remove-user, set-user-password, has-permission [VERIFIED: routes.mjs]. `hooks.before` runs in `to-auth-endpoints` for both HTTP and `auth.api` calls, so server code must NOT call `auth.api.banUser/revokeUserSessions`; use Prisma directly (existing pattern).
- App usage audit: `grep` over `src/` shows `authClient` is used only for `signIn.*`, `signUp.email`, `signOut`, `useSession`, `requestPasswordReset`, `resetPassword`; `auth.api.getSession` in session.ts and two API routes. No admin-client plugin, no `/api/auth/admin` call. [VERIFIED: grep]. The plugin itself must stay: it provides the `role/banned/banReason/banExpires` field schema and the banned-login block.
- Same hook guards the owner too (D-12). Verify `ctx.path` form in a unit test (admin plugin itself matches `context.path === "/list-sessions"`, so paths are endpoint-relative, no `/api/auth`).

### Pattern 4: Session revocation and banned handling
- With `cookieCache` enabled, `getSession` trusts the signed `session_data` cookie for 5 minutes and does not hit the DB [VERIFIED: 1.6.12 `api/routes/session.mjs:93`; honors `query.disableCookieCache`]. Deleting DB rows therefore does NOT log out a cached browser for up to 5 minutes. Fix: remove the `session.cookieCache` block from `auth.ts` (DB lookup each `getSession`; cost is one indexed query, already incurred by the first uncached request). The three `auth.api.getSession` call sites then all see revocation with no per-call flag. (Alternative `getSession({headers, query:{disableCookieCache:true}})` works too but must be applied at all three sites.)
- `banUser` action: `await prisma.$transaction([prisma.user.update(...banned...), prisma.session.deleteMany({ where: { userId } })])`. `updateUserRole`: same (delete sessions on any role change; D-14 "demoting" — simplest to revoke on every change). Add `session` to `prismaMock`.
- `requireSession`: after `getSession`, `if ((session.user as {banned?:boolean}).banned) { await prisma.session.deleteMany({where:{userId:session.user.id}}); redirect("/login?reason=banned"); }`. This is defense in depth for any residual session (cannot clear cookies in a Server Component; deleting the row suffices). Note `session.user` includes `banned` because the admin plugin field is returned.
- Admin plugin also blocks NEW sessions for banned users (`session.create.before` -> `BANNED_USER`), including Google callback and email sign-in. Expired `banExpires` self-clears; the app's `banUser` never sets `banExpires`, fine.
- **Gap to flag:** D-14 asks that the banned user's next request lands on `/login?reason=banned`, yet AUTHZ-06 requires deleting session rows. Once rows are deleted, the next request has no session, so `requireSession` redirects to plain `/login` (no way to know why). Resolution recommended: deletion wins (AUTHZ-06 is the testable requirement); the banned copy appears via `?reason=banned` (residual-session path) and via `BANNED_USER` on the next login attempt (email result code / Google `?error=BANNED_USER`). See Open Question 1.
- Ban/role guards: `banUser` and `unbanUser` should also refuse the owner account and self (same helper as `updateUserRole`).

### Pattern 5: Invite cookie + signup page
- Next 16: `cookies().set()` is only allowed in Server Actions and Route Handlers, not during page render [CITED: nextjs.org/docs/app/api-reference/functions/cookies]. So `/signup?token=` page (server component) validates read-only and renders; a server action `startInviteSignup(token)` re-validates and sets the cookie, and the client calls it right before `signUp.email` / `signIn.social`. This also avoids a stale cookie. Alternative (route handler redirect `GET /api/invite/accept?token=`) changes the invite-link format; not needed.
- Cookie options: `{ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth", maxAge: Math.min(3600, secondsUntil(invite.expiresAt)) }`. `path:"/api/auth"` scopes it to both `/api/auth/sign-up/email` and `/api/auth/callback/google` ("scoped to the auth flow").
- SameSite=Lax cookies are sent on top-level cross-site GET navigations, which is exactly the Google redirect back to `/api/auth/callback/google` [CITED: MDN Set-Cookie SameSite; standard behavior]. The OAuth `state` cookie Better Auth itself sets relies on the same behavior. Pitfall: cookie is host-only; the redirect URI host is `BETTER_AUTH_URL` (apex). The non-canonical host 308-redirects to canonical, so signup must start on the canonical host (already the case). `www` vs apex is the only way to lose the cookie.
- `/signup` converts from a pure client component to: server `page.tsx` (reads `searchParams` Promise, `connection()`, validates token/state) + `signup-form.tsx` client component. Keep `Suspense`/`connection()` conventions used by other dashboard pages. Do not leak: only `used`/`expired`/`none`/valid states (UI-SPEC).
- `/api/invite/validate` GET stays (existing test `invite-validate.test.ts`); remove the POST caller (client) and add no POST. It returns `role` — change to stop returning role and keep behavior otherwise; the page no longer needs this route. Update its test only if the response shape changes.

### Pattern 6: Collection ownership (D-06..D-09)
`src/lib/permissions.ts`:
```ts
export const PERMISSION_DENIED = "You don't have permission to do that. Ask Richard if you need access.";
type Actor = { id: string; role: string };
export const isAdminish = (a: Actor) => a.role === "owner" || a.role === "admin";
export function canMutateCollection(a: Actor, c: { kind: string; createdById: string | null }) {
  if (c.kind === "surface") return a.role === "owner";
  if (isAdminish(a)) return true;
  return c.createdById !== null && c.createdById === a.id;   // null => owner-created
}
export function canEditPhoto(a: Actor, p: { uploadedById: string }) { return isAdminish(a) || p.uploadedById === a.id; }
export function canAddPhotoToCollection(a, c, p) { return canMutateCollection(a, c) && canEditPhoto(a, p); }
```
Role comes from `session.user.role` (default `"member"` if null). Each action: `requireRole(["owner","admin","member"])` -> load collection/photo -> check -> `throw new Error(PERMISSION_DENIED)`.

Per-action rules in `collection-actions.ts`:
| Action | Rule |
|--------|------|
| addPhotoToCollection | surface: owner only (+ FEATURED_MAX already there); album: `canAddPhotoToCollection` (both album and photo). Note: it also deletes the photo's other album memberships (exclusivity) — gated by photo ownership |
| removePhotoFromCollection / reorderCollectionPhoto / setPhotoLayout | load collection by id; `canMutateCollection` (surface => owner). For reorder, also verify each `photoIds` belongs to the collection (cheap `count`) |
| setPhotoPublished | `canEditPhoto` (admin/owner or uploader) |
| createCollection | any role; set `createdById: session.user.id`; `kind:"album"` already hardcoded |
| updateCollection | `canMutateCollection`; if `coverPhotoId` provided, verify it is in the collection |
| deleteCollection | unchanged (owner only) |
Replace `EDIT_ROLES`. `requireRole` returns the session, so `const session = await requireRole(EDIT_ROLES)`.

`src/app/api/photos/route.ts` (upload): the current check is "any session" (no role check and runs before role lookup). Change: session via helper, role in owner/admin/member; when `collectionId` present, BEFORE `processImage` (avoid orphan R2 objects): load collection; `surface` => owner only (403); `slug === FEATURED_SLUG` => `count >= FEATURED_MAX` => 409 "Featured is full (9 photos max)."; album => `canMutateCollection` (member needs `createdById === me`; a photo they upload is theirs). Return 403 JSON `{error: PERMISSION_DENIED}`. FEATURED_MAX race (two concurrent uploads) is best-effort; acceptable for a family site (note in plan).

### Pattern 7: Prisma migration (D-08) — never applied automatically
Repo convention: dated folders `YYYYMMDDHHMMSS_snake_name/migration.sql` with header comment, hand-authored SQL (e.g. `20260626213012_remove_events`, `20260625190009_add_collections`). Prisma table for users is `"user"` (`@@map("user")`).
Schema: `createdById String?` on `Collection` (plain scalar, like `Photo.uploadedById` which has no relation; add `@@index([createdById])`).
```sql
-- Add album ownership. Nullable: surface collections and any album with no resolvable owner stay NULL
-- (treated as owner-created). Backfill existing albums to the owner's user id.
ALTER TABLE "Collection" ADD COLUMN "createdById" TEXT;

UPDATE "Collection"
SET "createdById" = (SELECT "id" FROM "user" WHERE "role" = 'owner' ORDER BY "createdAt" ASC LIMIT 1)
WHERE "kind" = 'album' AND "createdById" IS NULL;

CREATE INDEX "Collection_createdById_idx" ON "Collection"("createdById");
```
Plan must: generate folder with `npx prisma migrate dev --create-only --name add_collection_created_by` is NOT to be run by executor against the DB without owner confirmation; author SQL by hand, run `npx prisma generate` only (no DB). Insert a `checkpoint:human-action` task for the owner to run `prisma migrate deploy`/`migrate dev` against Neon via DIRECT_DATABASE_URL. Code must tolerate `createdById` null before the migration runs (null => owner-created) and the generated client must be regenerated before typecheck/tests. Worktrees break live-DB scripts (MEMORY.md) — run sequentially on main. Note the Prisma mock objects use `createdById` only after generate.

### Pattern 8: SEC-01 placeholder SVG
Current route interpolates `${id}` unescaped into `<text>Photo ${id}</text>` served as `image/svg+xml` (reflected XSS when navigated directly). Safest minimal fix: remove the echoed text entirely and never put `id` into markup; derive the color index from a hash of `id` (e.g. sum of char codes % n) so output is deterministic and contains only constants.
```ts
const palette = [{ bg: "#f0e7d6", fg: "#9a8c7c" }]; // UI-SPEC: --muted fill, --text-dim glyph; single entry is fine
return new NextResponse(svg, { headers: {
  "Content-Type": "image/svg+xml",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "Cache-Control": "public, max-age=31536000, immutable",
}});
```
Keep the "HF" glyph text (constant). If id-varied colors are retained, restrict to constant palette. Test: request with `id = '<script>alert(1)</script>'` returns body with no `<script`, no id substring, 200, and both headers. Also validate id shape is unnecessary once nothing is echoed. CSP `sandbox` disables scripts even if navigated directly. [VERIFIED: current route source read]

### Anti-Patterns to Avoid
- `disableSignUp` / Google `disableImplicitSignUp` alone (audit: bypassable via `requestSignUp:true` and `/sign-up/email`).
- Relying on the client to hide controls; every mutation re-checks server-side.
- Calling `auth.api` admin methods for ban/revoke (blocked by our own hook; use Prisma).
- Reading the invite token from request body/query in the hook (attacker-controlled path; use httpOnly cookie only).
- Surfacing raw Better Auth error strings; map `code` to copy; unknown -> generic.
- Throwing hook errors with spaces in message/code (1.6.12 mangles to underscores; breaks mapping).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Account-creation gate for all paths | Custom route wrappers around sign-up / callback | `databaseHooks.user.create.before` | Single choke point for email + OAuth |
| Banned-login block | Custom check in sign-in routes | Admin plugin `session.create.before` (already there) | Covers email + OAuth + all providers |
| Atomic single-use claim | Read-then-write in app code | Prisma `updateMany` with conditional `where` + `count` check | One SQL UPDATE, row-locked |
| Cookie handling | Manual `Set-Cookie` strings | `cookies().set()` in server action | Next-managed |
| Role/email validation | Ad hoc string checks | zod (`z.enum(["member","admin"])`, `z.string().email()`) | Project standard |

## Common Pitfalls

### Pitfall 1: Hook error shape differs by version
**What goes wrong:** OAuth refusal lands as `?error=Invite_required_message_text` on 1.6.12 but `?error=CODE` on 1.7.29, breaking the login mapping after Phase 42.
**How to avoid:** `message === code`, space-free. Unit-test that both produce the same token; login page maps case-insensitively and unknown codes -> generic.

### Pitfall 2: Default Better Auth error page
**What goes wrong:** Without `errorCallbackURL`/`onAPIError.errorURL`, refused Google users hit `/api/auth/error` (unbranded).
**How to avoid:** Pass `errorCallbackURL` from both pages and set `onAPIError.errorURL: "/login"`.

### Pitfall 3: Cookie cache keeps a banned user logged in
See Pattern 4. Verify with a test that `auth.ts` options do not enable `session.cookieCache`.

### Pitfall 4: Email-exists oracle on sign-up
`sign-up/email` returns 422 for existing email before hooks run. Mitigated by the `hooks.before` cookie-presence guard.

### Pitfall 5: `before` hook runs outside Better Auth's DB transaction
The claim writes through global Prisma and persists even if user creation rolls back. Hence reservation + stale reclaim, not rollback reliance.

### Pitfall 6: Server action error messages are redacted in production
Next redacts thrown `Error.message` from Server Actions in production ("An error occurred in the Server Components render"). `toast.error(err.message)` will not show `PERMISSION_DENIED` in prod. For this phase, client catch blocks for collection/photo/member actions should show the fixed UI-SPEC copy for permission failures (or actions return `{ error }`). Readable-error refactor is AUTHZ-07 (Phase 44); do not expand scope — but do not rely on `err.message` for required copy. [ASSUMED: Next 16 still redacts; consistent with AUTHZ-07 wording]

### Pitfall 7: `NaN` index in placeholder
`parseInt(uuid) % n` can be `NaN`/negative -> falls to `colors[0]`; replace with deterministic hash.

### Pitfall 8: Album page exposes surface collections
`/dashboard/photos/albums/[id]` loads ANY collection id (including Memorial/Featured) with edit/reorder UI and only the layout's role check. Add `if (collection.kind === "surface") await requireRole(["owner"])` and compute `canManage` for album kind. `getUncollectedPhotos()` picker lists all photos; for members filter to `uploadedById === me`.

### Pitfall 9: Generated Prisma client
After editing `schema.prisma`, run `npx prisma generate` (no DB) or typecheck on `createdById` fails. CI runs typecheck, so commit the schema + generated types workflow accordingly (generated dir is gitignored; CI generates).

### Pitfall 10: `setPhotoPublished` on photos in surfaces
Per D-07 a member may unpublish their own photo even if the owner placed it in Memorial/Featured, changing a public surface. Within decisions; flag to owner in plan notes (not blocking).

## Code Examples

### Hook module (testable)
```ts
// src/lib/auth-hooks.ts
import { APIError } from "better-auth/api";
import prisma from "@/lib/prisma";
export const INVITE_COOKIE = "hf_invite";
export const inviteError = (code: string) => APIError.from("FORBIDDEN", { code, message: code });

type HookCtx = { getCookie?: (k: string) => string | null | undefined; request?: Request; headers?: Headers } | null | undefined;
export function readInviteCookie(ctx: HookCtx): string | null {
  const v = ctx?.getCookie?.(INVITE_COOKIE);
  if (v) return v;
  const raw = ctx?.request?.headers.get("cookie") ?? ctx?.headers?.get("cookie");
  const m = raw?.match(new RegExp(`(?:^|;\\s*)${INVITE_COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export async function inviteGateBefore(user: { email: string; emailVerified?: boolean }, ctx: HookCtx) {
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const email = user.email.trim().toLowerCase();
  if (owner && email === owner && user.emailVerified === true) return { data: { role: "owner" } };
  if (!ctx) throw inviteError("INVITE_REQUIRED");           // fail closed
  const token = readInviteCookie(ctx);
  if (!token) throw inviteError("INVITE_REQUIRED");
  const invite = await prisma.inviteToken.findUnique({ where: { token } });
  if (!invite) throw inviteError("INVITE_REQUIRED");
  const now = new Date();
  if (invite.expiresAt <= now) throw inviteError("INVITE_EXPIRED");
  if (!invite.email || invite.email.trim().toLowerCase() !== email) throw inviteError("INVITE_EMAIL_MISMATCH");
  const { count } = await prisma.inviteToken.updateMany({ where: { token, expiresAt: { gt: now },
    OR: [{ usedAt: null }, { usedById: null, usedAt: { lt: new Date(now.getTime() - 5 * 60_000) } }] }, data: { usedAt: now } });
  if (count !== 1) throw inviteError("INVITE_USED");
  return { data: { role: "member" } };
}
```
```ts
// auth.ts wiring (relevant parts)
databaseHooks: { user: { create: { before: inviteGateBefore, after: inviteFinalizeAfter } }, session: {...existing} },
hooks: { before: createAuthMiddleware(guardAuthPaths) },
onAPIError: { errorURL: "/login" },
// session.cookieCache removed
```
Note: type of `before` param/ctx may need a cast to `GenericEndpointContext | null`; keep hook function typed with a narrow structural `HookCtx` and cast at the wiring site.

### Server action sets cookie
```ts
"use server";
import { cookies } from "next/headers";
export async function startInviteSignup(token: string) {
  const state = await classifyInvite(token);            // shared with page
  if (state.kind !== "valid") return { ok: false as const, reason: state.kind };
  const maxAge = Math.min(3600, Math.floor((state.expiresAt.getTime() - Date.now()) / 1000));
  (await cookies()).set(INVITE_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth", maxAge });
  return { ok: true as const };
}
```

## State of the Art

| Old | Current | Impact |
|-----|---------|--------|
| 1.6.12 `handleOAuthUserInfo` returns `{error: message}` for hook errors | 1.7.29 rethrows APIError; callback uses `body.code` | Use message==code tokens (Pitfall 1) |
| 1.6.12 `getCurrentAuthContext().catch(()=>null)` for hook ctx | 1.7.29 `tryGetCurrentAuthEndpointContext()` | ctx may be null; fail closed |
| 1.7.29 `session.create.before` banned check works without ctx (`authContext.internalAdapter`) | 1.6.12 returns early when `!ctx` | Prefer app-level banned check in `requireSession` as well |
| 1.7.29 `bannedUserMessage` may be a function | string only in 1.6.12 | Do not configure it |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Owner (OWNER_EMAIL, verified Google) should bypass the invite gate and be forced to role owner | Pattern 1 | If unwanted, owner could not recreate account after DB loss; low |
| A2 | Next 16 still redacts Server Action error messages in production | Pitfall 6 | Toast copy approach changes; low |
| A3 | `after` hook receives `(user, ctx)` and can set cookies on the OAuth redirect response | Pattern 2 step 6 | Cookie cleanup best-effort only; no correctness impact |
| A4 | SameSite=Lax cookie with `path=/api/auth` is sent on the Google redirect back (standard browser behavior; not tested in a live browser here) | Pattern 5 | Google signup would fail with INVITE_REQUIRED; needs human UAT on a Vercel preview |
| A5 | Disabling `cookieCache` has acceptable latency for this site | Pattern 4 | Slightly slower auth checks; low |

## Open Questions (RESOLVED)

1. **Banned user next request -> `/login?reason=banned`?**
   - Known: AUTHZ-06 requires deleting sessions; after deletion the request has no session, so no reason is available server-side.
   - Recommendation: deletion wins; banned alert shown on `?reason=banned` (residual session path) and on `BANNED_USER` at the next login attempt. If the owner needs the message on the very next navigation, the alternative is to keep rows until the next request (violates "immediately"). Surface to owner at plan time.
   - **RESOLVED:** D-15 (owner chose session deletion wins; banned copy on `?reason=banned` and `BANNED_USER`).
2. **Owner bypass in the invite gate** (A1): confirm preserved behavior.
   - **RESOLVED:** D-16 (bypass only when `emailVerified === true`; promotion hooks tightened).
3. **Legacy invites with `role=admin`**: production has 0 invites; hook forces `member` regardless of `invite.role`. `createInvite` stops accepting role; optionally drop reading `role` from the validate route.
   - **RESOLVED:** D-10 / plan 41-01 (hook forces `member`); plan 41-03 drops `role` from the validate response.
4. **Migration execution**: owner runs it (human checkpoint). Plan order: schema+SQL+code tolerant of null -> owner applies -> deploy.
   - **RESOLVED:** plan 41-08 (owner applies before any push/deploy, since the regenerated client selects `createdById`).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node/npm | tests, prisma generate | yes | (repo toolchain) | — |
| Neon DB (live) | migration apply, D-01 post-deploy query | yes (owner-gated) | project restless-glade-75250160 | Executor must not apply; checkpoint |
| Vercel preview | Google OAuth cookie round-trip UAT (A4) | yes | — | human-UAT |
| Real browser Google OAuth | end-to-end invite via Google | human only | — | manual verification step |

Tests must not require the live DB. Worktrees break live-DB scripts; run sequentially on main.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (happy-dom, globals) + Testing Library + MSW [VERIFIED: vitest.config.ts] |
| Config file | `vitest.config.ts`; setup `src/__tests__/setup.ts` (loads `.env.local` if present; CI leaves DATABASE_URL unset) |
| Quick run command | `npx vitest run src/__tests__/lib/auth-hooks.test.ts src/__tests__/lib/collection-actions.test.ts src/__tests__/lib/dashboard-actions.test.ts` |
| Full suite command | `npm test && npm run lint && npm run typecheck` |

### Mocking conventions (verified)
- Prisma: `import '../mocks/prisma'` registers `vi.mock('@/lib/prisma')`; `prismaMock` has `photo, inviteToken, user, collection, collectionPhoto, $transaction`. **Extend** with `inviteToken.updateMany`, `session.deleteMany`, and `user.findUnique` already exists, `collection.findUnique` exists.
- Actions tests mock `@/lib/session` (`requireRole`) and `next/cache`, `next/navigation`; role/ids come from `fakeSession` objects. Reuse; return a member/admin fake session per test.
- Do NOT import `@/lib/auth` in unit tests (initializes Better Auth with Prisma); that is why hook logic lives in `auth-hooks.ts`. Call hooks directly with a fake ctx `{ getCookie: () => "tok" }`.
- Optional integration (no DB): `betterAuth({ database: memoryAdapter({}), emailAndPassword:{enabled:true}, databaseHooks:{...}, hooks:{...}, plugins:[admin()] })` (`better-auth/adapters/memory` exists) and call `auth.api.signUpEmail({ body, headers })` to prove a 403 without cookie and `/admin/set-role` 403 end-to-end. Mark as the highest-fidelity check for AUTHZ-01/03 but keep prisma mocked for the invite table.

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AUTHZ-01 | No cookie / unknown token / expired / used -> `APIError` with code; no throw only when valid+email match; `sign-up/email` w/o cookie rejected by hooks.before; ctx null fails closed | unit | `npx vitest run src/__tests__/lib/auth-hooks.test.ts` | Wave 0 |
| AUTHZ-01 | Error `message === code`, no spaces (version-stable surfacing) | unit | same | Wave 0 |
| AUTHZ-02 | Claim `updateMany` called with token+expiry+usedAt-null predicate; `count 0` -> INVITE_USED; email mismatch (case/space) rejected before claim; returned data `{role:"member"}` even if invite.role=admin; after hook sets `usedById`; two sequential claims, second mocked count 0 | unit | same | Wave 0 |
| AUTHZ-03 | `blockAdminPaths` throws for `/admin/set-role`, `/admin/impersonate-user`, `/admin/list-users`, any `/admin/x`; passes `/sign-in/email`, `/get-session` | unit | same | Wave 0 |
| AUTHZ-03 | (optional) memory-adapter `auth.api` call to admin endpoint returns 403 | integration | `npx vitest run src/__tests__/lib/auth-admin-block.test.ts` | Wave 0 |
| AUTHZ-04 | member add/remove/reorder/layout on surface -> rejected; admin on surface rejected; owner ok; member own album + own photo ok; member other's album rejected; null createdById -> member rejected; FEATURED_MAX still enforced | unit | `npx vitest run src/__tests__/lib/collection-actions.test.ts` | exists, extend |
| AUTHZ-04 | upload route: member + surface collectionId -> 403 before processImage; Featured at 9 -> 409; album ownership; processImage not called on reject | unit (route) | `npx vitest run src/__tests__/api/photos-upload-authz.test.ts` | Wave 0 (mock `@/lib/auth`, `@/lib/images`) |
| AUTHZ-04 | photo-actions hides surface items / delete for member; title only (no "(Memorial)") | component | `npx vitest run src/__tests__/components/photo-actions.test.tsx` | Wave 0 |
| AUTHZ-05 | updateUserRole rejects `owner`, bogus role, target owner, self; accepts member/admin; ban rejects owner/self | unit | `npx vitest run src/__tests__/lib/dashboard-actions.test.ts` | exists, extend |
| AUTHZ-06 | banUser/updateUserRole call `session.deleteMany({where:{userId}})` (in `$transaction`); `requireSession` banned -> redirect `/login?reason=banned` + deletes rows; `auth.ts` has no `cookieCache` enabled | unit | `npx vitest run src/__tests__/lib/session.test.ts src/__tests__/lib/dashboard-actions.test.ts` | Wave 0 (session.test.ts: mock `@/lib/auth`, `next/headers`) |
| D-03/D-10 | createInvite rejects missing/invalid email, always role member, ignores `role` field | unit | dashboard-actions.test.ts | exists, extend |
| SEC-01 | Placeholder with `<script>` id: body has no id/`<script`, headers nosniff + CSP | unit (route) | `npx vitest run src/__tests__/api/placeholder-svg.test.ts` | Wave 0 |
| D-02/D-13 | Invite server action sets cookie with httpOnly/lax/path/maxAge<=3600 and not for used/expired; login/signup error-code mapping (unknown -> generic) | unit/component | `npx vitest run src/__tests__/lib/invite.test.ts src/__tests__/components/auth-errors.test.tsx` | Wave 0 |
| D-01 | Post-deploy production user list equals owner (+ invited) | manual/human (read-only Neon query) | MCP/Neon query, human-confirmed | n/a |
| A4 | Google round-trip with invite cookie on preview; refused Google user lands on branded /login | manual UAT | Vercel preview | human |
| D-08 | Migration SQL reviewed; owner applies | manual checkpoint | — | n/a |

### Sampling Rate
- Per task commit: quick run command (touched test files).
- Per wave merge: `npm test && npm run typecheck && npm run lint`.
- Phase gate: full suite green + Vercel preview green before `/gsd:verify-work`.

### Wave 0 Gaps
- [ ] `src/__tests__/lib/auth-hooks.test.ts`
- [ ] `src/__tests__/lib/session.test.ts`
- [ ] `src/__tests__/api/photos-upload-authz.test.ts`, `placeholder-svg.test.ts`
- [ ] `src/__tests__/components/photo-actions.test.tsx`, `auth-errors` mapping test
- [ ] Extend `src/__tests__/mocks/prisma.ts` with `inviteToken.updateMany`, `session.deleteMany`
- [ ] Framework install: none needed

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Better Auth; invite-gated registration; no unverified-email owner promotion |
| V3 Session Management | yes | DB-backed sessions, cookieCache disabled, revoke on ban/demote |
| V4 Access Control | yes | Server-side role + ownership checks in every action/route; `/admin/*` blocked |
| V5 Input Validation | yes | zod for role/email; token only from httpOnly cookie |
| V6 Cryptography | no | No hand-rolled crypto; invite token is `crypto.randomUUID()` (122-bit) |
| V14 Config / headers | yes | nosniff + CSP on placeholder SVG |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Open signup via `/api/auth/sign-up/email` or OAuth | Elevation | `user.create.before` gate + `hooks.before` guard |
| Invite replay / race | Tampering | Conditional `updateMany` single-statement claim |
| Email enumeration via 422 | Info disclosure | Cookie-required guard before existence check; generic copy |
| Admin-plugin privilege escalation (set-role, impersonate, set-user-password) | Elevation | Block `/admin/` prefix |
| Reflected XSS in SVG | Tampering | No echoed input; nosniff; CSP sandbox |
| IDOR on collections/photos | Elevation | Ownership checks on every mutation; reorder verifies membership |
| Stale session after ban | Elevation | Delete rows + no cookie cache + banned check |
| Unverified email claims OWNER_EMAIL | Elevation | Owner promotion/bypass only for verified (Google) email |

## Files That Must Change

| File | Current check | Change |
|------|--------------|--------|
| `src/lib/auth.ts` | `admin({defaultRole})`, after-hooks promote by email, cookieCache 5m | add `user.create.before`, `hooks.before`, `onAPIError.errorURL`, remove cookieCache, keep after (owner promote + invite finalize) |
| `src/lib/auth-hooks.ts` (new), `src/lib/invite.ts` (new), `src/lib/permissions.ts` (new) | — | per patterns above |
| `src/lib/session.ts` | `requireSession` null -> `/login`; `requireRole` redirect `/` | banned check; optionally return typed role |
| `src/lib/dashboard-actions.ts` | `updateUserRole/banUser/unbanUser/createInvite/deleteInvite` owner-only; `deletePhoto` owner/admin; role arbitrary string; email optional | zod role enum, block owner/self, revoke sessions, required email, always `member`, drop role arg |
| `src/lib/collection-actions.ts` | `EDIT_ROLES` all roles on every mutation; `createCollection` no creator; `deleteCollection` owner | ownership/surface rules, `createdById` |
| `src/app/api/photos/route.ts` | any session; `collectionId` only existence | role check, surface/FEATURED_MAX/album ownership before processing |
| `src/app/api/images/placeholder/[id]/route.ts` | no auth, `${id}` echoed | SEC-01 fix |
| `src/app/api/invite/validate/route.ts` | GET only, returns role | keep; drop role from response (optional) |
| `src/app/(auth)/signup/page.tsx` | client component, fetches validate, fire-and-forget POST | server page + client form + `actions.ts`, refusal alert, `errorCallbackURL`, remove POST |
| `src/app/(auth)/login/page.tsx` | client, raw error message | read `?error=`/`?reason=`, branded alert, `errorCallbackURL:"/login"`, map `BANNED_USER` |
| `members/invite-form.tsx` | role Select, email optional | remove role, required email, helper text |
| `members/member-actions.tsx` | hides only owner row | also hide self (needs `currentUserId` from `columns.tsx`/page), ban copy sentence, revert on failure |
| `members/columns.tsx`, `members/page.tsx`, `members-data-table.tsx` | pass userId/role/banned | pass `currentUserId` |
| `photos/page.tsx` | all collections to PhotoActions; delete always shown | get session; pass `role`, `isPhotoOwner`, per-collection `canEdit`; filter surfaces; `uploadedById` select |
| `photos/photo-actions.tsx` | shows all collections with "(Memorial)" suffix; Delete always | props `role`, `canEdit`; hide sub-menu if empty; title only; Delete only owner/admin |
| `photos/upload/page.tsx` + `upload-form.tsx` | all collections incl. surfaces; "(Memorial)" when kind==="memorial" | filter surfaces for non-owners (album: own/admin all); remove legacy suffix |
| `photos/albums/[id]/page.tsx` | no per-page check; surface editable by anyone | surface -> owner only; `canManage` hides form/delete/grid/picker; filter picker to own photos for members |
| `photos/albums/page.tsx` | lists all | optional: hide surface list for non-owners (no mutations there) |
| `components/dashboard/sortable-photo-grid.tsx`, `memorial/media/photo-library-picker.tsx` | call actions directly | catch + fixed permission copy; no logic change beyond hiding when `!canManage` |
| `prisma/schema.prisma` + `prisma/migrations/<ts>_add_collection_created_by/migration.sql` | — | D-08 |
| `src/__tests__/mocks/prisma.ts` | — | add `inviteToken.updateMany`, `session.deleteMany` |

Existing page-level checks: members, memorial, memorial/media, photos/featured use `requireRole(["owner"])` — unchanged. Layout enforces `["owner","admin","member"]`.

## Sources

### Primary (HIGH confidence)
- `node_modules/better-auth/dist` (1.6.12): `db/with-hooks.mjs`, `db/internal-adapter.mjs`, `oauth2/link-account.mjs`, `oauth2/errors.mjs`, `api/routes/callback.mjs`, `api/routes/sign-up.mjs`, `api/routes/session.mjs`, `api/to-auth-endpoints.mjs`, `api/index.mjs`, `plugins/admin/{admin,routes,schema}.mjs`
- better-auth 1.7.29 tarball (`npm pack`, extracted to scratchpad) and diffs against 1.6.12 for the same files
- `node_modules/better-call/dist/context.mjs` (`getCookie`)
- Repo source and tests read directly (listed above)

### Secondary (MEDIUM)
- Next.js `cookies()` constraints and SameSite=Lax semantics (documented behavior; not re-fetched this session)

### Tertiary (LOW)
- A2, A4 (see Assumptions Log)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages
- Architecture (hooks, error surfacing, admin block, cookie cache): HIGH — read from source in both versions
- Cookie/SameSite round-trip: MEDIUM — standard behavior, needs preview UAT
- Pitfalls: HIGH

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (re-check hook error surfacing after the Phase 42 upgrade lands)
