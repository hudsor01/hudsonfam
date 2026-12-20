---
phase: 41
slug: auth-access-lockdown
status: verified
threats_total: 49
threats_closed: 49
threats_open: 0
asvs_level: 1
created: 2026-12-20
---

# Phase 41 - Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Verified against the CURRENT code on branch `milestone/v7.0-audit` (phases 42-50 have since moved and refactored code), not against plan text. Register: 49 rows (45 mitigate, 4 accept, 0 transfer). T-41-26 is used twice in the plans (41-04 Members toast error text, 41-05 upload collection surface) and is verified as two rows. Closed 49, open 0.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Browser -> /api/auth/* | Untrusted sign-up bodies, OAuth callbacks, cookies | Email, invite cookie, OAuth state |
| Better Auth endpoint -> databaseHooks | Hook receives user data derived from untrusted input | Email from body or Google profile |
| Client -> server actions / POST /api/photos | Action arguments and multipart fields are attacker-controlled | Collection, photo, user ids; role; reason; file |
| Server action -> client | Result objects are serialized to the browser | Fixed error codes only |
| Session cookie -> requireSession | A cookie may belong to a user banned after it was issued | Session id |
| Google -> OAuth callback | Cross-site redirect carrying the Lax invite cookie | `hf_invite` cookie |
| Developer machine / PR -> Neon / Vercel production | Owner-applied DDL, read-only audit, merged code deploys | Migration, SELECT results |

---

## Threat Register

Evidence is from the current tree (file:line as of 2026-12-20).

| Threat ID | Category | Component | Disposition | Evidence | Status |
|-----------|----------|-----------|-------------|----------|--------|
| T-41-01 | Elevation of Privilege | sign-up/email, OAuth user create | mitigate | `src/lib/auth-hooks.ts:221-268` `inviteGateBefore` throws INVITE_REQUIRED when no cookie token or `!ctx` (line 229-230); wired as `databaseHooks.user.create.before` at `src/lib/auth.ts:87` | CLOSED |
| T-41-02 | Tampering | InviteToken replay / race | mitigate | `auth-hooks.ts:251-264` single `inviteToken.updateMany` (token, consumedAt null, usedById null, expiresAt > now, usedAt null or stale) with `count !== 1` -> INVITE_USED | CLOSED |
| T-41-03 | Spoofing | Invite used by another person | mitigate | `auth-hooks.ts:245-248` normalized email equality before claim; email-less invite rejected at line 234-236; `guardAuthPaths` repeats the check for sign-up (lines 84-87) | CLOSED |
| T-41-04 | Elevation of Privilege | Better Auth admin plugin `/admin/*` | mitigate | `auth-hooks.ts:65-72` `guardAuthPaths` throws ADMIN_ENDPOINTS_DISABLED for any `/admin/` path; installed via `hooks.before` + `createAuthMiddleware` at `auth.ts:115-118` | CLOSED |
| T-41-05 | Information Disclosure | sign-up 422 "user exists" oracle | mitigate | `auth-hooks.ts:73-87` `/sign-up/email` requires a valid invite cookie bound to the submitted email in `hooks.before`, before the existence check | CLOSED |
| T-41-06 | Elevation of Privilege | OWNER_EMAIL claimed via unverified sign-up | mitigate | `auth-hooks.ts:226` bypass, `:275` promotion, `:321` session promotion all require `emailVerified === true` | CLOSED |
| T-41-07 | Elevation of Privilege | Stale cookie after ban | mitigate | No `cookieCache` in `src/lib/auth.ts` (comment at lines 127-128); `src/__tests__/lib/auth-integration.test.ts:362-363` asserts it stays unconfigured | CLOSED |
| T-41-08 | Tampering | Invite token via body/query | mitigate | `auth-hooks.ts:36-48` `readInviteCookie` reads only the `hf_invite` cookie (getCookie / Cookie header); no body or query path | CLOSED |
| T-41-09 | Elevation of Privilege | Self role/ban edit via /update-user | accept | AR-01; `node_modules/better-auth/dist/plugins/admin/schema.mjs` marks role/banned/banReason/banExpires `input: false` (re-checked 2026-12-20) | CLOSED |
| T-41-10 | Elevation of Privilege | Collection actions on surfaces | mitigate | `src/lib/permissions.ts:30-37` surface -> owner only; actions return PERMISSION_DENIED at `collection-actions.ts:108,196,233,297,385` before any write | CLOSED |
| T-41-11 | Elevation of Privilege (IDOR) | Member mutating another's album/photo | mitigate | `collection-actions.ts:56-68` loads `createdById` / `uploadedById`; `permissions.ts:35-37,41-43` member only when ids equal, null `createdById` denied; add-photo ownership check `collection-actions.ts:114-117` | CLOSED |
| T-41-12 | Tampering | reorder with foreign photoIds | mitigate | `collection-actions.ts:238-242` unique-id check and `collectionPhoto.count` equals supplied length, else INVALID_INPUT, before writes | CLOSED |
| T-41-13 | Tampering | coverPhotoId unrelated | mitigate | `collection-actions.ts:386-395` membership lookup (non-trashed) else COVER_NOT_IN_COLLECTION; FK failure P2003 also maps to it (line 412) | CLOSED |
| T-41-14 | Denial of Service | Migration backfill | mitigate | `prisma/migrations/20261206210000_add_collection_created_by/` hand-authored; 41-VERIFICATION.md D-08 records owner apply and `migrate status` up to date | CLOSED |
| T-41-15 | Information Disclosure | Server error text to browser | mitigate | `src/lib/action-result.ts:9-26,72` fixed `ACTION_ERROR_CODES` + `actionErrorMessage` with fixed fallback; collection/dashboard actions return `actionError(code)` only | CLOSED |
| T-41-16 | Information Disclosure | /signup states, /login error alerts | mitigate | `src/app/(auth)/signup/page.tsx:30-44` only valid/used/expired/none states through `getAuthErrorMessage`; `src/lib/auth-errors.ts:90-126` unknown -> fixed fallback; `login/page.tsx` renders `AUTH_COPY.*` only | CLOSED |
| T-41-17 | Tampering | hf_invite cookie | mitigate | `src/app/(auth)/signup/actions.ts:43-47` httpOnly, secure in production, sameSite lax, path `/api/auth` (`invite.ts:6`), `maxAge` from `inviteCookieMaxAge(expiresAt)`; set only after `classifyInvite` returns valid | CLOSED |
| T-41-18 | Tampering | Client-side invite consumption | mitigate | `signup/actions.ts` is read-only (comment line 26-27); consumption only in `auth-hooks.ts:251` and finalize `:285` | CLOSED |
| T-41-19 | Spoofing | Reflected ?error= text | mitigate | `signup/page.tsx` and `auth-errors.ts:90-126` map the query value through a fixed switch to `AUTH_COPY`; raw value never rendered | CLOSED |
| T-41-20 | Information Disclosure | /api/invite/validate | accept | AR-02; stronger than planned: route deleted in Phase 50 (`dae17f6`), `src/app/api/invite/` no longer exists | CLOSED |
| T-41-21 | Elevation of Privilege | updateUserRole role argument | mitigate | `src/lib/dashboard-actions.ts:41-42` `memberRoleSchema` (`schemas.ts:88` `z.enum(["member","admin"])`) -> INVALID_INPUT before any write | CLOSED |
| T-41-22 | Elevation of Privilege | Role/ban on owner or self | mitigate | `dashboard-actions.ts:25-36` `checkManageableUser` returns SELF_ACCOUNT_LOCKED / OWNER_ACCOUNT_LOCKED; called before the write at `:44-45` | CLOSED |
| T-41-23 | Elevation of Privilege | Sessions of banned/demoted user | mitigate | `dashboard-actions.ts:49-55` (role) and `:78-82` (ban) `$transaction([user.update, session.deleteMany({ where: { userId } })])`; no cookieCache (T-41-07) | CLOSED |
| T-41-24 | Elevation of Privilege | Residual banned session | mitigate | `src/lib/session.ts:31-33,59-62` `requireSession` checks `banned === true`, `revokeBannedSessions` deletes rows, redirects `/login?reason=banned`; `getActiveSession` (`:41-49`) does the same | CLOSED |
| T-41-25 | Elevation of Privilege | createInvite granting admin | mitigate | `dashboard-actions.ts:140-165` `requireRole(["owner"])`, role hard-coded `"member"`, only `email` read and validated by `inviteFormSchema`, lowercased | CLOSED |
| T-41-26 (41-04) | Information Disclosure | Error text in Members toasts | mitigate | Actions return fixed codes; `members/member-actions.tsx` and `members/invite-form.tsx` map through `actionErrorMessage`; no `err.message` rendered in any `.tsx` (only `src/lib/form-utils.tsx` maps zod validator messages) | CLOSED |
| T-41-26 (41-05) | Elevation of Privilege | POST /api/photos collectionId -> surface | mitigate | `src/app/api/photos/route.ts:166-172` `canMutateCollection` -> 403 before `file.arrayBuffer()` (`:213`) and `processImage` (`:223`) | CLOSED |
| T-41-27 | Elevation of Privilege (IDOR) | Upload into another member's album | mitigate | Same check, `route.ts:166`; `permissions.ts:35-37` creator-only for members | CLOSED |
| T-41-28 | Tampering | Featured cap bypass | mitigate | `route.ts:177-188` `collectionPhoto.count >= FEATURED_MAX` -> 409 before processing; concurrent race documented as best-effort (route comment, owner-only surface) | CLOSED |
| T-41-29 | Elevation of Privilege | Banned user uploading | mitigate | `route.ts:88-97` `isBannedSession` -> revoke sessions and 403 | CLOSED |
| T-41-30 | Denial of Service | Orphaned R2 objects from rejected uploads | mitigate | `route.ts` order: 401, banned 403, fields, collection 404/403, 409, size 413, upload limits, then buffer read (`:213`), sniff, `processImage` (`:223`) | CLOSED |
| T-41-31 | Tampering (XSS) | Placeholder SVG reflection | mitigate | `src/app/api/images/placeholder/[id]/route.ts:18-28` `GET()` takes no args, constant markup; `X-Content-Type-Options: nosniff`; CSP `default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox` | CLOSED |
| T-41-32 | Elevation of Privilege | Hidden controls bypassed | mitigate | Server re-checks in every collection action (T-41-10/11), `dashboard-actions.ts` owner-only actions, and the upload route (T-41-26/27) | CLOSED |
| T-41-33 | Information Disclosure | Raw error strings in toasts | mitigate | `actionErrorMessage` (`action-result.ts:72`) used by photo-actions, sortable-photo-grid, photo-library-picker, trash-grid and other dashboard clients; unknown codes get a fixed fallback | CLOSED |
| T-41-34 | Information Disclosure | Collection list exposure to members | accept | AR-03 | CLOSED |
| T-41-35 | Elevation of Privilege | Album page loading a surface by id | mitigate | `src/app/(dashboard)/dashboard/photos/albums/[id]/page.tsx:44` `if (collection.kind === "surface") await requireRole(["owner"])` before any controls render | CLOSED |
| T-41-36 | Elevation of Privilege | Member using another's album controls | mitigate | `albums/[id]/page.tsx:47,108,127` `canManage = canMutateCollection(...)` gates controls; server actions re-check (T-41-10/11) | CLOSED |
| T-41-37 | Information Disclosure | Picker listing other members' photos | mitigate | `albums/[id]/page.tsx:61` `.filter((p) => actor.role !== "member" \|\| p.uploadedById === actor.id)` | CLOSED |
| T-41-38 | Information Disclosure | Raw error text in album toasts/alert | mitigate | `albums/collection-form.tsx`, `albums/[id]/delete-collection-button.tsx`, `sortable-photo-grid.tsx` use `actionErrorMessage`; no `err.message` rendered | CLOSED |
| T-41-39 | Denial of Service | Deploy before column exists | mitigate | 41-08-SUMMARY: migration applied and verified before push/preview; 41-VERIFICATION D-08 `migrate status` up to date | CLOSED |
| T-41-40 | Tampering | Unreviewed migration applied | mitigate | 41-08 blocking human-action checkpoint; Claude ran read-only SELECT/status only (41-08-SUMMARY) | CLOSED |
| T-41-41 | Information Disclosure | Committing owner secrets / manifest edits | mitigate | 41-08-SUMMARY: explicit-path staging, `package.json` and `.gitignore` verified uncommitted | CLOSED |
| T-41-42 | Elevation of Privilege | Invite cookie lost on OAuth redirect | mitigate | 41-09-SUMMARY preview UAT + probes; D-17 Google round trip closed by owner-accepted override (41-VERIFICATION, 2026-12-08); cookie attributes verified at `signup/actions.ts:43-47`; later OAuth-proxy work keeps the gate on the preview (`auth.ts:58-63`) | CLOSED |
| T-41-43 | Elevation of Privilege | Accounts created via old open-signup hole | mitigate | 41-09-SUMMARY D-01 production user audit: every account classified, no unexpected accounts | CLOSED |
| T-41-44 | Tampering | Audit modifying production data | mitigate | 41-09-SUMMARY: SELECT-only, nothing deleted | CLOSED |
| T-41-45 | Information Disclosure | Test accounts lingering | accept | AR-04 | CLOSED |
| T-41-46 | Tampering | Owner's uncommitted files leaking into PR | mitigate | 41-09-SUMMARY line 48: `package.json`, `bun.lock`, `.gitignore` not in the `origin/main...HEAD` diff | CLOSED |
| T-41-47 | Denial of Service | Deploy before column exists | mitigate | 41-09-SUMMARY SELECT gate on `_prisma_migrations` / `information_schema.columns` before PR; 41-VERIFICATION D-08 | CLOSED |
| T-41-48 | Elevation of Privilege / Repudiation | Unreviewed code reaching production | mitigate | 41-09-SUMMARY: owner-only merge, CI and Vercel checks green, deployment SHA matched merge | CLOSED |

*Status: open / closed. Disposition: mitigate / accept / transfer.*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-41-09 | Admin plugin schema marks `role`, `banned`, `banReason`, `banExpires` as `input: false`, so `/update-user` cannot set them; plan 41-01 records the acceptance with the dist file as evidence | Plan 41-01 | 2026-12-06 |
| AR-02 | T-41-20 | Required a 122-bit random token and returned only valid + email. Superseded: the route was deleted in Phase 50, so the surface no longer exists | Plan 41-03; Phase 50 (07) | 2026-12-06 |
| AR-03 | T-41-34 | Collection titles are non-sensitive family album names; surfaces are already public pages (plan 41-06; 41-06-SUMMARY "no change") | Plan 41-06 | 2026-12-07 |
| AR-04 | T-41-45 | Test accounts left in production are the owner's per-account decision (plan 41-09 Task 3; 41-09-SUMMARY D-01 audit leaves keep/remove to the owner) | Owner via plan 41-09 | 2026-12-08 |

---

## Unregistered Flags

None. The SUMMARY `## Threat Flags` sections (for example 41-07) report no new attack surface outside the registered threats.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-20 | 49 | 49 | 0 | gsd-security-auditor (code-verified against current branch) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-20
