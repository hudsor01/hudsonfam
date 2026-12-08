---
phase: 41-auth-access-lockdown
verified: 2026-12-08T00:10:25Z
status: passed
score: 32/32 must-haves verified (5/5 success criteria, 7/7 requirements, 20/20 decisions; D-17 by owner-accepted override)
overrides_applied: 1
overrides:
  - must_have: "D-17 Google invite-cookie round trip verified by a human check"
    reason: "Owner has a single Google account. The hf_invite gate is the same user.create.before hook for email and Google (email path human-verified on production, UAT step 3); the Google path is covered by auth-oauth-proxy integration tests; production owner Google sign-in proves the SameSite=Lax state cookie survives the same redirect chain."
    accepted_by: "owner"
    accepted_at: "2026-12-08T00:30:00Z"
human_verification:
  - test: "Invited Google sign-up round trip on production (D-17, as amended by D-20). The owner creates an invite for a second Google account they control, opens the /signup?token=... link on https://www.thehudsonfam.com, and picks Continue with Google with that account."
    expected: "The account is created as member and lands on /dashboard. The invite shows as used (usedAt and usedById set). Opening the same link again shows the 'already been used' refusal."
    why_human: "Needs a real browser and a second Google account. Tests cover the hook through oAuthProxy, but only a real browser shows whether the SameSite=Lax hf_invite cookie survives Google's cross-site redirect chain (accounts.google.com, then the apex 308, then the www callback). In 41-09 UAT, step 3 used email sign-up and step 6 was not run."
---

# Phase 41: Auth & Access Lockdown Verification Report

**Phase Goal:** Only invited people can create accounts, and no non-owner can escalate privileges or touch owner-only surface collections
**Verified:** 2026-12-08T00:10:25Z
**Status:** passed (D-17 closed by owner-accepted override, 2026-12-08)
**Re-verification:** No (initial verification)
**Code under test:** milestone/v7.0-hardening @ 607da3f. Its tree equals production merge bf2a3cf plus the 41-09 summary doc.

## Goal Achievement

The goal holds in the codebase. Every success criterion and requirement is enforced server-side, with file:line evidence and passing tests. One owner decision, D-17 (a human check of the Google invite round trip), was not carried out as written. The 41-09 UAT used the email path, and the Google path rests on integration tests plus strong indirect evidence. That decision is the only open item, so the status is human_needed and not passed.

### Roadmap Success Criteria

| # | Success criterion | Status | Evidence |
|---|---|---|---|
| 1 | POST `/api/auth/sign-up/email` or Google sign-in with no valid, unused, unexpired invite is rejected server-side and creates no user | VERIFIED | `src/lib/auth-hooks.ts:62-85`: `guardAuthPaths` validates the invite on `/sign-up/email` before Better Auth's user-exists check. `src/lib/auth-hooks.ts:147-190`: `inviteGateBefore` in `databaseHooks.user.create.before` (`src/lib/auth.ts:60`) runs for email and OAuth account creation. It fails closed when ctx is null (154), when there is no cookie (156), and for an unknown or email-less invite (159-161) or an expired one (164-166). Tests: `auth-integration.test.ts:90` 'rejects sign-up without an invite cookie and creates no user'; `auth-oauth-proxy.test.ts:215` 'rejects a new Google user without an hf_invite cookie: INVITE_REQUIRED, no user'. Production probe (41-09): email sign-up returns 403 INVITE_REQUIRED. |
| 2 | An invite works exactly once (concurrent signups can't both succeed); the new user gets the invite's role; a mismatched invite email is rejected | VERIFIED | `auth-hooks.ts:175-186`: a single conditional `updateMany` on token + `expiresAt > now` + (`usedAt IS NULL` OR an abandoned reservation older than 5 min with `usedById IS NULL`). Any count other than 1 throws INVITE_USED. Under Postgres READ COMMITTED the second concurrent UPDATE re-checks the WHERE clause and affects 0 rows. `auth-hooks.ts:168-170` rejects a mismatch before the claim, so the invite isn't burned. `auth-hooks.ts:189` forces `member`, the only role an invite can carry (D-10). Tests: `auth-hooks.test.ts:203` (exact conditional updateMany), `:221` (0 rows → INVITE_USED), `:195` (mismatch, no claim), `:227` (forces member); `auth-integration.test.ts:95,113,122`; `auth-oauth-proxy.test.ts:247,278`. |
| 3 | An admin or member calling set-role, impersonate, set-user-password, remove-user, ban or list-users gets 403; an admin can't promote themselves to owner or act on the owner | VERIFIED | `auth-hooks.ts:64-69`: every `/admin/*` path throws FORBIDDEN `ADMIN_ENDPOINTS_DISABLED` for every caller. This is wired through `hooks.before` (`auth.ts:86-91`). The plugin's `role` and `banned` fields are `input: false` (better-auth 1.6.12 `admin.d.mts:873-876`), so `/update-user` can't set a role. The app's own role path, `updateUserRole` (`dashboard-actions.ts:29-47`), is owner-only, accepts only member/admin, and refuses the owner and self. Tests: `auth-integration.test.ts:179,185` (listUsers and setRole blocked). Live production probe (this run): `GET /api/auth/admin/list-users` returned 403 `{"code":"ADMIN_ENDPOINTS_DISABLED"}`. |
| 4 | A member can't add, remove or reorder photos in memorial/featured (actions or upload route); Featured respects the 9-photo cap; members see no owner-only controls | VERIFIED | `permissions.ts:30-37`: a surface → owner only. Each collection action calls `canMutateCollection`: `collection-actions.ts:64` (add), `:117` (remove), `:135` (reorder), `:167` (layout), `:227` (update). `deleteCollection` is owner-only (`:255`). Featured cap: `collection-actions.ts:79-81` and `api/photos/route.ts:154-163` (409). The upload route checks permission at `route.ts:145-150`, before `processImage` (`:174`). UI gating: `photos/page.tsx:58,115,118`, `photo-menu.ts:27-40`, `albums/page.tsx:67`, `albums/[id]/page.tsx:41,44,103,119-126`, `upload/page.tsx:19-21`, `layout.tsx:35-38`, owner-only memorial/featured/members pages (`requireRole(["owner"])`). Tests: `collection-actions.test.ts:258,702-1140`, `photos-upload-authz.test.ts:95,104,113,124,149,158` (processImage not called on rejection), `photo-actions.test.tsx` (14), `sortable-photo-grid.test.tsx` (7). Production UAT step 8 passed. |
| 5 | Ban/demote revokes sessions immediately; role changes accept only valid roles and can't target the owner or self; the placeholder with a `<script>` payload returns safe output with `nosniff` and a restrictive CSP | VERIFIED | `dashboard-actions.ts:38-44,54-60`: the user update and `session.deleteMany` run in one `$transaction`. `auth.ts` has no `session.cookieCache` (asserted by `auth-integration.test.ts:197`). Role checks: `memberRoleSchema = z.enum(["member","admin"])` (`schemas.ts:41`); `checkManageableUser` (`dashboard-actions.ts:15-27`) refuses self and the owner. Placeholder: `api/images/placeholder/[id]/route.ts:8-22` is a constant SVG and `GET()` takes no args. Tests: `dashboard-actions.test.ts:74-219`, `placeholder-svg.test.ts` (5). Live production probe (this run): a `<script>` id returned 200 `image/svg+xml`, `x-content-type-options: nosniff`, `content-security-policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`, and 0 occurrences of "script" in the body. |

### Requirements Coverage

| Requirement | Plans | Status | Evidence |
|---|---|---|---|
| AUTHZ-01 | 41-01, 41-03 | SATISFIED | See SC1. Both paths (`/sign-up/email` and OAuth `user.create`) go through the same server gate. `/login` Google with a new account lands on `/login?error=INVITE_REQUIRED` (`auth.ts:93-95` onAPIError; `login/page.tsx:17-21` branded copy). |
| AUTHZ-02 | 41-01 | SATISFIED | See SC2. |
| AUTHZ-03 | 41-01 | SATISFIED | See SC3. Impersonating the owner and resetting the owner's password are impossible because `/admin/impersonate-user` and `/admin/set-user-password` are blocked for every caller. |
| AUTHZ-04 | 41-02, 41-05, 41-06, 41-07, 41-08 | SATISFIED | See SC4. Surface collections are labelled by their own title (`photo-actions.tsx:134`; no "(Memorial)" string left in `src/`). Note: REQUIREMENTS.md still marks AUTHZ-04 "Pending" (line 19 checkbox, line 121 traceability). This is stale bookkeeping, not a code gap. |
| AUTHZ-05 | 41-04 | SATISFIED | `schemas.ts:41`, `dashboard-actions.ts:15-35`; `member-actions.tsx:92-109` offers only member/admin and no controls on owner or self rows. Tests `dashboard-actions.test.ts:95,107,117`, `member-actions.test.tsx` (14). |
| AUTHZ-06 | 41-04 | SATISFIED | Sessions are revoked as in SC5. `session.ts:42-52`: `requireSession`, and so `requireRole` (`:54-62`), deletes a banned user's sessions and redirects to `/login?reason=banned`. Route handlers use `getActiveSession` (`session.ts:32-40`; `api/images/[...path]/route.ts:72`) or an explicit banned check (`api/photos/route.ts:78-84`). Tests `session.test.ts:47,112`, `photos-upload-authz.test.ts:78`. |
| SEC-01 | 41-05 | SATISFIED | See SC5 (code, tests and live probe). |

Orphaned requirements: none. REQUIREMENTS.md maps exactly AUTHZ-01..06 and SEC-01 to Phase 41, and each one is claimed by a plan.

### Decisions D-01..D-20 (41-CONTEXT.md)

| D | Decision (short) | Status | Evidence |
|---|---|---|---|
| D-01 | Post-deploy production user audit; never delete or ban automatically | VERIFIED (on record) | 41-09-SUMMARY D-01 table: the owner, plus one invited UAT account (banned by the owner during UAT step 9). No unexpected accounts. The verifier's own read-only re-query was refused by the session's permission classifier, so this rests on the 41-09 record. That record was SELECT-only and the owner approved it. |
| D-02 | Invite token in a short-lived httpOnly cookie read by `user.create.before` | VERIFIED | `signup/actions.ts:27-45` (httpOnly, Secure in production, Lax, path `/api/auth`, maxAge ≤ 1h and ≤ invite expiry via `invite.ts:15-23`); `auth-hooks.ts:33-45,155`. Tests `signup-actions.test.ts` (8). |
| D-03 | Every invite names an email; signup email must match (case-insensitive, trimmed) | VERIFIED | `schemas.ts:34-36`, `dashboard-actions.ts:107-108,117`, `invite-form.tsx:80-82` (required); match at `auth-hooks.ts:81-84,168-170` using `normalizeEmail` (`invite.ts:11-13`). Tests `dashboard-actions.test.ts:290,298`. |
| D-04 | Single-use, 7-day expiry, atomic conditional claim | VERIFIED | `dashboard-actions.ts:111-112`; `auth-hooks.ts:175-186`, finalized with `usedById` at `:207-210`. The 5-minute reclaim of an abandoned reservation (`invite.ts:9`) refines the decision: a claim whose user creation failed doesn't burn the invite. |
| D-05 | Client "mark used" POST removed; the hook is the only consumer | VERIFIED | `api/invite/validate/route.ts` exports only `GET` (read-only `classifyInvite`). No other POST to it in `src/`. `signup-actions.test.ts:114` 'never writes to InviteToken'. |
| D-06 | Surfaces owner-only for all mutations; upload into Featured enforces FEATURED_MAX | VERIFIED | See SC4. |
| D-07 | Members change only their own photos and albums they created | VERIFIED | `permissions.ts:30-50`; `collection-actions.ts:66-72,184-191`; `albums/[id]/page.tsx:44,57`. Tests `collection-actions.test.ts:742-1059`. |
| D-08 | Nullable `Collection.createdById`, backfill to owner, owner-applied migration | VERIFIED | `prisma/schema.prisma:37,41`; `prisma/migrations/20261206210000_add_collection_created_by/migration.sql`; `createCollection` records the creator (`collection-actions.ts:211`). `npx prisma migrate status` (read-only, this run): "Database schema is up to date!" (10 migrations). |
| D-09 | Admin = member + delete any photo + edit any album/photo outside surfaces | VERIFIED | `permissions.ts:20-22,35,41,53`; `dashboard-actions.ts:79`. Members, invites and surfaces are owner-only. |
| D-10 | Invites always grant member; no role choice | VERIFIED | `dashboard-actions.ts:106-118` (`role: "member"`, form role ignored); `auth-hooks.ts:189`; `invite-form.tsx:36`. Tests `dashboard-actions.test.ts:274`, `auth-hooks.test.ts:227`. |
| D-11 | Role changes only member/admin; never owner or self | VERIFIED | See AUTHZ-05. |
| D-12 | `/api/auth/admin/*` blocked via a `hooks.before` guard | VERIFIED | See SC3 (code, tests and live probe). |
| D-13 | Branded invite-only and specific-reason copy; no account enumeration | VERIFIED | `auth-errors.ts:42-74`; `signup/page.tsx:25-34`; `login/page.tsx:17-21`. Enumeration guard at `auth-hooks.ts:57-85`, tested at `auth-integration.test.ts:129-176`. `auth-errors.test.tsx` (29). |
| D-14 | Ban/demote deletes sessions; banned users rejected and shown branded copy | VERIFIED | See AUTHZ-06; `login/page.tsx:19,45-46`. |
| D-15 | Session deletion in the same transaction; `cookieCache` removed | VERIFIED | `dashboard-actions.ts:38-44,54-60`; no `session` block in `auth.ts` (comment at `auth.ts:96-97`). Test `auth-integration.test.ts:197`. |
| D-16 | OWNER_EMAIL invite bypass and promotion only when `emailVerified === true` | VERIFIED | `auth-hooks.ts:152,197,225`. Tests `auth-hooks.test.ts:233,240,290,314`. |
| D-17 | Human check of the Google invite-cookie round trip (amended by D-20 to production after merge) | UNCERTAIN (human) | Not performed as specified. 41-09 UAT step 3 used email sign-up, and step 6 (uninvited Google) was not run because the owner has one Google account. Partial evidence: `auth-oauth-proxy.test.ts:247` creates a member through the cookie via the proxy. Production owner Google sign-in works (UAT step 1), which proves Better Auth's own SameSite=Lax state cookie survives the same Google → apex 308 → www chain that `hf_invite` (Lax, path `/api/auth`) relies on. See Human Verification. |
| D-18 | Ships to production via a dedicated PR; owner edits stay out | VERIFIED | `gh pr view 27`: MERGED, merge commit `bf2a3cf4bb16e44854540eb6f1225b5b77db5cbe`. Commit checks: "lint · typecheck · test" success, Vercel success. `git diff --name-only bf2a3cf^1 bf2a3cf` contains no package.json, bun.lock, .gitignore or CLAUDE.md. |
| D-19 | Touched actions return typed `{ok}`/`{error: code}` results; clients map codes to copy | VERIFIED | `action-result.ts:9-58`; every collection action plus `updateUserRole`, `banUser`, `unbanUser`, `deletePhoto` and `createInvite` return `ActionResult`. Clients use `actionErrorMessage`: `photo-actions.tsx:74,92`, `member-actions.tsx:48,64,81`, `invite-form.tsx:43`. `deleteInvite` still returns void, but Phase 41 didn't touch it (unchanged in the PR diff). |
| D-20 | Preview auth origin from Vercel env; oAuthProxy; production `PRODUCTION_URL` + `currentURL` pin; `/oauth-proxy-callback` disabled in production; state-bound guard; absolute errorCallbackURL; version tripwire | VERIFIED | `auth-origins.ts:71-103`; `auth.ts:21-28,51-53,88`; `auth-hooks.ts:111-141`; absolute `errorCallbackURL` at `signup-form.tsx:80-81` and `login/page.tsx:30`. Tests `auth-origins.test.ts` (17), `auth-oauth-proxy.test.ts` (23, incl. replay/CSRF at :385-442 and the 1.6.x tripwire at :518). Live production probe (this run): `/api/auth/oauth-proxy-callback` returned 404. |

**Score:** 31/32 (5/5 SC, 7/7 requirements, 19/20 decisions; D-17 UNCERTAIN)

### Required Artifacts

| Artifact | Status | Details |
|---|---|---|
| `src/lib/auth.ts` | VERIFIED | Gate, finalize, admin block, proxy guard and onAPIError are all wired; no cookieCache |
| `src/lib/auth-hooks.ts` | VERIFIED | 228 lines of real logic; imported only by `auth.ts` and tests |
| `src/lib/invite.ts`, `src/lib/auth-errors.ts` | VERIFIED | Used by hooks, the signup page/action, the validate route and login |
| `src/lib/auth-origins.ts` | VERIFIED | Consumed by `auth.ts:21` |
| `src/lib/permissions.ts` | VERIFIED | Used by collection actions, the upload route and four dashboard pages |
| `src/lib/action-result.ts` | VERIFIED | Used by both action modules and four client components |
| `src/lib/session.ts` | VERIFIED | Banned handling in `requireSession`/`requireRole`/`getActiveSession` |
| `src/lib/collection-actions.ts`, `src/lib/dashboard-actions.ts` | VERIFIED | Server-side checks on every mutation |
| `src/app/api/photos/route.ts` | VERIFIED | Banned, surface, ownership and Featured-cap checks before processing |
| `src/app/api/images/placeholder/[id]/route.ts` | VERIFIED | Constant output plus nosniff/CSP |
| `src/app/(auth)/signup/{page,actions,signup-form}.tsx` | VERIFIED | Server-validated invite; cookie set before signUp/signIn |
| `prisma/migrations/20261206210000_add_collection_created_by/migration.sql` | VERIFIED | Applied (migrate status up to date) |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| `auth.ts` | `inviteGateBefore` / `inviteFinalizeAfter` | `databaseHooks.user.create.before/after` (`auth.ts:60,62`) | WIRED |
| `auth.ts` | `guardAuthPaths` / `guardOAuthProxyCallback` | `hooks.before` createAuthMiddleware (`auth.ts:87-90`) | WIRED |
| `signup-form.tsx` | `startInviteSignup` → `hf_invite` cookie → `readInviteCookie` | server action before `signUp.email`/`signIn.social` | WIRED |
| Collection actions / upload route / pages | `canMutateCollection` | direct import | WIRED |
| `banUser`/`updateUserRole` | `session.deleteMany` | same `$transaction` | WIRED |
| `requireRole` | banned check | `requireSession` (`session.ts:57`) | WIRED |
| Client components | `actionErrorMessage` | returned `result.error` codes | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Full test suite | `npm test` | 42 files, 680 tests passed, 0 skipped | PASS |
| Lint | `npm run lint` | eslint exit 0, no output | PASS |
| Typecheck | `npm run typecheck` | `tsc --noEmit` exit 0 | PASS |
| Phase 41 test files | `npx vitest run` (18 phase files) | 389 passed | PASS |
| Admin endpoints blocked (production) | `curl https://www.thehudsonfam.com/api/auth/admin/list-users` | 403 `ADMIN_ENDPOINTS_DISABLED` | PASS |
| Placeholder XSS (production) | `curl .../api/images/placeholder/%3Cscript%3E...` | 200 svg, nosniff, `default-src 'none'; style-src 'unsafe-inline'; sandbox`, no "script" in the body | PASS |
| Proxy hand-off disabled (production) | `curl .../api/auth/oauth-proxy-callback` | 404 | PASS |
| Migration applied | `npx prisma migrate status` (read-only) | "Database schema is up to date!" | PASS |
| Merge CI | `gh api .../commits/bf2a3cf/check-runs` | "lint · typecheck · test" success; Vercel success | PASS |

Local `npm run build` was not run. 41-08 documents that the local pnpm `node_modules` drift breaks it, and a reinstall is out of scope. The Vercel build of bf2a3cf (status success) is the authoritative build gate.

### Probe Execution

Step 7c: SKIPPED. No `scripts/*/tests/probe-*.sh` exist, and none are declared by the phase plans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| none of the 99 non-planning files in the PR diff | - | TBD/FIXME/XXX/TODO/HACK/placeholder text | - | Clean |
| `src/lib/dashboard-actions.ts` | 78-98 | An admin's `deletePhoto` cascades out of memorial/featured | Info | Allowed by D-09 ("delete any photo"). An admin can remove a photo from a surface indirectly by deleting the photo. Owner decision, not a gap. |
| `src/lib/collection-actions.ts` | 184-191 | A member can unpublish their own photo that sits on a surface | Info | Documented as intended under D-07 (Pitfall 10). |
| `.planning/REQUIREMENTS.md` / `.planning/ROADMAP.md` | 19,121 / 254,296,300 | AUTHZ-04 is still "Pending"; 41-08, 41-09 and the phase are unchecked | Info | Bookkeeping to update when the phase is marked complete |

### Human Verification Required

### 1. Invited Google sign-up round trip on production (D-17 / D-20)

**Test:** The owner creates an invite for a second Google account they control (for example a throwaway Gmail or a family member's account, with their consent). Open the `/signup?token=...` link on https://www.thehudsonfam.com and choose Continue with Google with that account.
**Expected:** The account is created with role `member` and lands on `/dashboard`. The invite shows as used. Reopening the link shows "This invite has already been used...". Optional: an uninvited Google account from `/login` lands on `/login?error=INVITE_REQUIRED` with the branded copy, and no user row is created.
**Why human:** Needs a real browser and a second Google account. Automated tests can't exercise the browser's SameSite=Lax cookie handling across Google's cross-site redirect chain.

**If the owner accepts the indirect evidence instead**, add this to the frontmatter:

```yaml
overrides:
  - must_have: "D-17 Google invite-cookie round trip verified by a human check"
    reason: "Owner has a single Google account. The hf_invite gate is the same user.create.before hook for email and Google (email path human-verified on production, UAT step 3); the Google path is covered by auth-oauth-proxy integration tests; production owner Google sign-in proves the SameSite=Lax state cookie survives the same redirect chain."
    accepted_by: "owner"
    accepted_at: "<ISO timestamp>"
```

### Gaps Summary

No code gaps. Every roadmap success criterion, every requirement (AUTHZ-01..06, SEC-01) and 19 of 20 decisions are delivered, wired and tested, and the key controls hold on production (live probes this run). The one open item is D-17: the human check of the Google invite round trip that the owner required before closing the phase. It was replaced by integration tests and the email-path UAT. It needs the owner to either run it or accept the override above.

---

_Verified: 2026-12-08T00:10:25Z_
_Verifier: Claude (gsd-verifier)_
