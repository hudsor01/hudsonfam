---
gsd_state_version: 1.0
milestone: v8.0
milestone_name: Family Stories
status: complete
last_updated: "2026-12-31T21:00:00.000Z"
last_activity: 2026-12-31
progress:
  total_phases: 5
  completed_phases: 5
  total_plans: 5
  completed_plans: 5
  percent: 100
---

# State

## Project Reference

See: `.planning/PROJECT.md` (updated 2026-12-31)

**Core value:** A single home for the Hudson family — content for everyone, and Grandma Hudson's recipes preserved and made readable for even the oldest relatives.
**Current focus:** none; v8.0 is closed

## Current Position

Phase: none (v8.0 closed, phases 51-55)
Plan: none
Status: v8.0 Family Stories shipped 2026-12-31
Last activity: 2026-12-31 — v8.0 closed; the owner reviewed all 19 photo descriptions (FIX-03)

## What's Done

- v5.0 shipped 2026-06-03 (tag `v5.0`) — 24/24 REQs, phases 32-36 complete
- v6.0 Photo Management Overhaul shipped 2026-06-27: 12/12 REQs, phases 37-40
- v7.0 Security & Dependency Hardening shipped 2026-12-29 (tag `v7.0`): 61/61 REQs, phases 41-50, PRs #27-#39 and #41-#46
- v8.0 Family Stories shipped 2026-12-31 (tag `v8.0`): 32/32 REQs, phases 51-55, PRs #62-#69

## What's Next

No milestone is open. The first real invite and the first real share are still to be tried (see the v8.0 audit).

## Accumulated Context

### Roadmap Evolution

- Phase 50 added 2026-12-20: v7.0 Audit Tech Debt Cleanup (owner chose cleanup before close-out)

## Deferred Items

| Category | Item | Status |
|----------|------|--------|
| future | FUTURE-01: Restore homelab Postgres → migrate data into Neon | when cluster returns |
| future | FUTURE-02: Re-enable live homelab monitoring (un-park CLOUD-04 dashboard) | when cluster returns |
| future | FUTURE-03: Remaining recipe back-matter (Menu Making, Menus section, Table Service) | CLOSED 2026-12-30: not wanted (owner) |
| future | FUTURE-04: Recipe full-text search (ingredients/steps) | RESOLVED 2026-12-29: `src/lib/recipe-search.ts`, text served from `/api/recipes/search-text` |
| ops | Owner: clean up Vercel `R2_ENDPOINT` env var (drop `/hudsonfam-photos` suffix) | optional — code guard already active |
| ops | Owner: set Vercel project Node.js Version 24.x -> 26.x (engines.node 26.x already overrides it; builds warn) | optional (46-06) |
| security | 43 WR-04: count failed upload attempts per account so decode cost on `POST /api/photos` is bounded (limits count only stored `Photo` rows; AUTHZ-08 covers Better Auth endpoints only, not this route). Mitigated by the 2400×2400 `limitInputPixels` cap | RESOLVED 2026-12-30: every attempt is counted before the decode (30 a minute), and unusable files count toward the daily 300; `src/lib/upload-limits.ts`, `rateLimit` keys `upload\|<user id>\|minute` and `\|day` |
| tech-debt | 43 IN-03: `Photo_uploadedById_idx` is redundant with the new `(uploadedById, createdAt)` composite index | RESOLVED 2026-12-14 in 47-15: M2 dropped it in production |
| a11y | Keyboard reorder never saves: `src/components/ui/sortable.tsx` `onDragEnd` returns when `event.activatorEvent.defaultPrevented`, and dnd-kit's KeyboardSensor always preventDefaults the start key, so keyboard drops are discarded (pointer drags work). Pre-existing since 0491e6e; found in 47-19 UAT | RESOLVED in 39b3ee2 (owner go to fix in Phase 47); regression test added; keyboard re-check on the preview PASS (47-19 summary) |
| perf | 43 IN-09: the browser decodes the full-resolution photo before resizing (canvas memory on large phone photos); UAT passed on a real iPhone | revisit if devices fail |
| ops | 43 UPL-05 accepted limit: R2 objects left behind when best-effort cleanup fails are logged by key but never reconciled | RESOLVED in Phase 50 (a2b63a3): the daily cron retries and sweeps R2 orphans |
| security | Enforce the CSP after a clean Report-Only period (Phase 44 shipped Report-Only) | RESOLVED 2026-12-29: enforced in `next.config.ts`; zod runs `jitless` so it never probes for eval |
| security | Switch prepare-image.ts to the heic-to/csp entry before CSP enforcement (HEIC conversion needs eval today) | RESOLVED 2026-12-29 |
| ops | Browser copies of thumbnails cached under the pre-44 one-year immutable header expire on their own | accepted (D-12) |
| ops | Cron purge health is not monitored: a missing or wrong `CRON_SECRET` returns 401 with no alert (DATA-06) | RESOLVED 2026-12-29: heartbeat in R2, `/api/health/trash-cleanup`, read by the daily check |
| security | Invite revocation (49 IN-B06) | RESOLVED 2026-12-29: `cancelInvite`, Cancel button on the Members page |
| security | Owner: rotate the Aikido API key | RESOLVED 2026-12-29: old token revoked and removed from local settings; the plugin now signs in through the browser |
| seo | 44 WR-01: sitemap/robots/metadataBase/memorial canonical use the apex host, which 308s to www | RESOLVED 2026-12-14 in 47-02 (16cae35, 6da0744): www via `src/lib/site.ts` SITE_URL (D-01); production check in 47-21 |
| bug | 44 WR-02: public album card can show a cover photo no longer in that album (cover not cleared on remove/move) | RESOLVED in Phase 50 (f9e450a, 0441ce0) |
| bug | 44 WR-04: my-menu drops all recipe details if the slug list has >500 entries or one bad slug | RESOLVED in Phase 50 (71e1b3b, 300a69b) |
| bug | 44 WR-05: clearing an album description is a silent no-op (form sends nothing) | RESOLVED (confirmed in code by the v7.0 milestone audit, 2026-12-20) |
| deps | Remove the `mysql2` 3.27.0 override when prisma moves off 7.10.1 (GHSA-f763-mv98-7rv9; owner-approved exception to 48 D-09, 2026-12-29) | when Prisma ships a stable release with mysql2 > 3.24.6 |
| deps | Re-check eslint 10.17.0 when eslint-plugin-react, eslint-plugin-import and eslint-plugin-jsx-a11y (via eslint-config-next) declare eslint ^10 peer support; blocked 2026-12-14 by eslint-plugin-react@7.37.5 `eslint ^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7 \|\| ^8 \|\| ^9.7`, eslint-plugin-import@2.32.0 `eslint ^2 \|\| ^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7.2.0 \|\| ^8 \|\| ^9`, eslint-plugin-jsx-a11y@6.10.2 `eslint ^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7 \|\| ^8 \|\| ^9` (46-07; eslint stays 9.39.4) | RESOLVED 2026-12-29: eslint 10.17.0 landed; eslint-config-next 16.4+ shims the react and import plugins, and the same rules and findings were confirmed on both versions |
| deps | Re-check typescript 7.0.2 when eslint-config-next and typescript-eslint peer ranges allow >=7; blocked 2026-12-14 by eslint-config-next 16.5.1 `typescript >=4.8.4 <6.1.0` and typescript-eslint 8.75.0 `typescript >=4.8.4 <6.1.0` (installed 8.74.0 same range; canary 16.6.0-canary.18 / 8.75.1-alpha.19 unchanged) (46-07; typescript stays ^6.0.3) | RESOLVED 2026-12-29: typescript 7.1.2 runs typecheck and next build |
| deps | Remove the `typescript@<6.1.0` override when typescript-eslint runs on TypeScript 7 (typescript-eslint issue 13496; owner-approved 2026-12-29). It makes bun.lock version 3; Vercel detects that and installs with its own Bun 1.4, so `vercel.json` needs no install setting | when typescript-eslint ships support |
| deps | effect stays at 3.22.6 (owner, 2026-12-29): 4.x breaks @prisma/config 7.10.1 without a custom patch and fixes no known advisory; it arrives with Prisma 8 | with Prisma 8 |
| deps | react-day-picker 10.0.3 held by the 48h minimum age on 2026-12-14T14:52:55Z (installed 10.0.2; would clear 2026-12-15T11:48:41Z) | RESOLVED 2026-12-14: landed ^10.0.3 (3ea9d08) via a one-time Safe-Chain minimum-age bypass the owner approved for react-day-picker@10.0.3 only ("yes", 2026-12-14T15:26:21Z); lockfile touched react-day-picker only, full gate green |
| test | v8.0 not tried on the live site: invite and confirmation emails, a send from `/share` and its approval, the email about a send, the morning reminder, Google sign-up, a real iPhone, a screen reader | open; the first real invite covers most of it |
| a11y | The "admin" role label in Dashboard > Members is 3.76:1 (shared `Badge` primary) | open; only shows when someone is an admin |

## Key Decisions (v6.0)

- `featured` collection modeled as kind=surface (same as memorial) — no new schema needed
- Single-collection membership enforced in server actions, not DB constraint — keeps `published` column as always-true plumbing (no `/api/images` auth gate changes in this milestone)
- "All Photos" = query for photos with no collectionId — no separate table or flag
- Publish toggle removed from dashboard UI; `published` column kept as always-true plumbing
- Filenames/titles hidden on all public surfaces; no rename/edit UI needed (owner confirmed)

## Key Decisions (v7.0)

- 41-01: Better Auth hook logic lives in `src/lib/auth-hooks.ts` (exports `HookCtx`); `auth.ts` casts ctx at the wiring site
- 41-01: Invite claim is a reservation (`usedAt`) via one conditional `updateMany`, finalized (`usedById`) in the after hook; reclaimable after 5 min
- 41-01: All `/admin/*` Better Auth endpoints blocked for every caller; server code must use Prisma directly for ban/role/session ops
- 41-01: `session.cookieCache` removed; `onAPIError.errorURL` = `/login`; owner bypass/promotion requires `emailVerified === true`
- 41-02: Server actions return `ActionResult` codes for expected failures (D-19); clients map via `actionErrorMessage(code, fallback)`; NOT_FOUND/INVALID_INPUT use the caller's fallback copy
- 41-02: Permission predicates are pure in `src/lib/permissions.ts`; surfaces owner-only, members own-album/own-photo only, `createdById` null = owner-created
- 41-02: Migration `20261206210000_add_collection_created_by` hand-authored and UNAPPLIED — owner applies in 41-08 before deploy
- 41-03: `/signup` classifies the invite server-side (read-only); `startInviteSignup` server action sets `hf_invite` right before `signUp.email` / `signIn.social`
- 41-03: Auth pages render only `AUTH_COPY` via `AuthAlert`; raw `?error=` values and Better Auth messages are never displayed; `/login?reason=banned` + `BANNED_USER` show banned copy
- 41-04: Every role change and ban runs `$transaction([user.update, session.deleteMany])`; `requireSession` deletes a banned user's sessions and redirects `/login?reason=banned`
- 41-04: `checkManageableUser` (NOT_FOUND / SELF_ACCOUNT_LOCKED / OWNER_ACCOUNT_LOCKED) precedes every member write; roles limited to member/admin; invites email-bound, lower-cased, always member
- 41-05: `POST /api/photos` runs banned (403) -> `canMutateCollection` (403) -> Featured cap (409) before the buffer read and `processImage`; route handlers return UI-SPEC copy strings in `{ error }`, not ActionResult codes
- 41-05: Placeholder SVG `GET()` takes no arguments and returns constant markup (`--muted`/`--text-dim` hex) with nosniff + `default-src 'none'; style-src 'unsafe-inline'; sandbox`
- 41-06: Photo dropdown is driven by pure `buildPhotoMenu` (photos/photo-menu.ts); the server page pre-filters collections per photo with `canAddPhotoToCollection` and passes `deleteAction` only when `canDeletePhoto`; Manage Featured link owner-only
- 41-06: Radix DropdownMenu tests under happy-dom: open the root with `pointerDown` only (adding Enter toggles it closed), open sub-menus with `keyDown ArrowRight` on the sub-trigger
- 41-07: Album page computes `canManage = canMutateCollection(actor, collection)`; non-managers get `SortablePhotoGrid readOnly` (controls removed from DOM), no form/picker; surfaces reached by id call `requireRole(["owner"])`; Delete Collection and Site Surfaces list owner-only; member picker library filtered to `uploadedById === actor.id`
- 42-03: effect 3.20.0 (GHSA-7589, ReDoS) stays pinned exactly by @prisma/config 7.10.1. This is the accepted DEP-08 residual; re-check when Prisma releases a fix. SUPERSEDED by 48-01 (2026-12-18): overridden to effect 3.22.6.
- 42-03: prisma CLI 7.10.x was published by npm user prismabot without dist.attestations (other @prisma 7.10.1 packages have provenance). The owner approved it in 42-01 because its install scripts are equivalent to 7.8.0; re-check provenance on the next Prisma bump.
- 42-05: resolutions trimmed to kysely 0.28.17 (temporary exact pin for the better-auth 1.6.12 kysely-adapter; remove with better-auth 1.7.29 in 42-09); postcss 8.5.34 is direct; vite/postcss/@hono/node-server/defu overrides removed
- 45: Resend (fetch, hosted templates by alias) sends verify/reset/invite mail; RESEND_API_KEY is boot-required everywhere; per-recipient cap 3/hour in rateLimit (key email|hmac, lastRequest = window end); linking relies on Better Auth's native requireLocalEmailVerified; verify links land on /verify/complete
- 45: Verification sends run in after() (D-28) so the signed-out resend endpoint cannot reveal account existence by timing; auth forms use noValidate with themed inline field errors (no browser bubbles)
- Phase 42-05: full bun.lock re-resolve accepted by owner (2026-12-08); zod 4.6.7 landed in PR A
- 42-05: bun audit carry-forwards: happy-dom (>=17.0.0 <=21.0.3) and vitest/@vitest/mocker (<4.1.11) go to Phase 46/48; effect stays the DEP-08 residual; better-auth <1.6.13 closes in PR B
- 42-06: SEC-05 images is { unoptimized: true } (remotePatterns/formats/unsplash removed); self-hosted /_next/image 404 verified; Vercel preview probe (A1, localPatterns: [] fallback) still required in 42-08
- 42-08: pre-existing bug found in UAT: public album page <title> doubles the site suffix (photos/[album]/page.tsx generateMetadata vs layout.tsx title.template). Scheduled for PR B (plans 42-09..42-12) per owner decision.
- 42-09: better-auth 1.7.29 + zod ^4.6.7 committed (4d9b219); kysely resolution and the resolutions key removed (no D-11 floors; kysely resolves 0.28.17 unforced); bun.lock has no overrides
- 42-09: oAuthProxy guard targets the 1.7 completion route /callback/:id/oauth-proxy (deriveProxyKey mirrors upstream derivePurposeKey, parity-tested; auth-state: identifiers); /oauth-proxy-callback disabled everywhere, production also disables /callback/google/oauth-proxy (D-13); tripwire ^1.7. (D-03)
- 42-09: bun audit carry-forwards after PR B packages: happy-dom (>=17.0.0 <=21.0.3), vitest and @vitest/mocker (<4.1.11) owned by Phase 46/48; effect stays the DEP-08 residual; better-auth advisories closed
- 42-09: page-title double suffix fixed (2b85653, owner-approved PR B scope): album, my-menu, recipes titles no longer carry the site name; page-titles.test.ts guards child route titles
- 42-09: DEPS-03 stays Pending until the 42-10 schema step and preview sign-in verification land
- 45 (owner, 2026-12-12): no `.env.example`. The project is private, so no env template is kept. Env var names live in CLAUDE.md "Environment Variables" and boot validation in `src/lib/env.ts`; values only in `.env.local` and Vercel. Plans must not add or update a template file.
- 46-06: engines.node 26.x overrides the Vercel project Node setting (still 24.x); preview 7d44682 built on Node 26. Claude changed nothing on Vercel; the owner may set the project to 26.x to drop the build warning
- 46-06: Vercel installs with its own bun 1.3.14 and accepts the bun 1.4.5 lockfile (892 packages, no errors); no vercel.json installCommand needed
- 46-07: eslint 10.17.0 BLOCKED (registry 2026-12-14T01:35Z: eslint-plugin-react 7.37.5 / -import 2.32.0 / -jsx-a11y 6.10.2 cap eslint at ^9); eslint stays 9.39.4, re-check row in Deferred Items
- 46-07: typescript 7.0.2 BLOCKED (eslint-config-next 16.5.1 and typescript-eslint 8.75.0 peer typescript >=4.8.4 <6.1.0); typescript stays ^6.0.3, re-check row in Deferred Items
- 46-08: lucide-react 1.91.0 (56.6h) and react-resizable-panels 4.27.3 (50.5h) LANDED after the 48h age gate (b64bf52); lockfile version bumps only, no new names, 0 untrusted
- 46-08: react-day-picker 10.0.3 HELD (27.1h at 2026-12-14T14:52:55Z); stays ^10.0.2 (installed 10.0.2); clears 2026-12-15T11:48:41Z; 46-08 is partial, re-run after clears-at (hold row in Deferred Items). Superseded by the next entry
- 46-08: react-day-picker 10.0.3 LANDED (3ea9d08) at ~27.6h via a ONE-TIME Safe-Chain minimum-age bypass (`bun install --safe-chain-skip-minimum-package-age`, single invocation, no env var or config change); the owner approved it for react-day-picker@10.0.3 only ("yes", 2026-12-14T15:26:21Z). Registry pre-checks: dist-tags.latest, not deprecated, same GitHub OIDC trusted publisher as 10.0.2, provenance present, no install scripts, no new dependency names. Not a precedent: every other package still waits the full 48h unless the owner approves that package@version
- 46-09: manifest reconciled against 46-TARGET-package.json (sha256 f1d455db... unchanged since 46-01). Exactly 7 differences, all decision-backed: `motion`, `date-fns`, `@tanstack/zod-form-adapter` removed (D-03, DEPS-15); `dotenv` ^17.4.2 declared (D-03); `engines.node` 26.x (D-06, DEPS-12); `eslint` 9.39.4 vs 10.17.0 and `typescript` ^6.0.3 vs ^7.0.2 (D-04 peer blockers, 46-07). No age holds remain (46-08 landed all three). Every other key and entry is identical
- 46-09: `bun audit` after (bun 1.4.5): 1 high, `effect@3.20.0` via prisma > @prisma/config (GHSA-7589-6fvf-x4pw), the accepted DEP-08 residual, identical to the 46-01 baseline. The happy-dom (now 21.0.4) and vitest/@vitest/mocker (now 5.1.2) carry-forwards from 42-05/42-09 are closed. `bun pm untrusted`: 0
- 46-09: runtimes: bun 1.4.5 locally, in `packageManager` and in the CI setup-bun pin; Vercel installs with its own bun 1.3.14 and accepts the 1.4.5 lockfile (observed 46-06); deployed Node major is 26 (engines.node 26.x). CI Node parity is already fixed in this phase by the review fix WR-01 (e88b837): SHA-pinned `actions/setup-node` v7.2.0 with `node-version: 26.x` before `bun install`, and the DEPS-12 hygiene test requires it to match engines.node. Nothing on this is deferred to Phase 48
- 46-09: final gate on 6dbe11b: frozen install (no changes), typecheck, lint, 80 files / 1364 tests, build (1031/1031 static pages) all green
- 46-09: final head 5f18118 pushed on its own owner go ("yes", 2026-12-14T15:38:25Z; branch only, no --force, origin/main unchanged at 503a574). Vercel status success; preview https://hudsonfam-li498yq25-hudson-dev.vercel.app built on Node 26 (engines override of the 24.x project setting), Vercel bun 1.3.14 accepted the 1.4.5 lockfile, Next 16.5.1, 1031/1031 pages. No PR opened
- 47-01: native Postgres enums kept for user.role / Collection.kind / InviteToken.role: the pre-change Prisma client passed 18/18 read/write probe ops against the enum columns on the local PG18 rehearsal, so the CHECK-constraint fallback is not needed. Migrations M1-M4 (870d0db) are committed but UNAPPLIED; each goes to production only on its own owner go in 47-14..47-17
- 47-01 (orchestrator security deviation): invite consumption is the new `InviteToken.consumedAt` (M3 adds and backfills it before nulling orphan usedById, and expires the orphans); the claim/pending/classify checks require consumedAt null AND usedById null, so neither the SET NULL FK nor pre-merge old-code finalizes can re-arm a consumed invite (f976997, 6a26632)
- 47-02: `src/lib/site.ts` `SITE_URL = "https://www.thehudsonfam.com"` is the one origin for metadata, sitemap, robots and the memorial canonical/OG/JSON-LD; `auth-origins.ts` `PRODUCTION_URL` stays apex (Google OAuth). A whole-tree test forbids the apex literal under src/app and src/components. The three one-off scripts (fix-photo-data, verify-db-state, prisma/seed-content) are deleted and scripts-guard forbids UUID/cuid literals in scripts/*.ts and prisma/*.ts (ceb53ff)
- 47-03: `deletePhoto` is one conditional `photo.updateMany` (`{ id, deletedAt: null }` -> deletedAt now, deletedById session user; count 0 -> NOT_FOUND); no row delete, no R2 call, memberships kept. Delete rights unchanged (owner/admin). Shared `NOT_DELETED` / `PUBLIC_PHOTO` / `TRASHED` / `TRASH_RETENTION_DAYS` / `trashCutoff` / `daysLeft` in client-safe `src/lib/soft-delete.ts`; Wave 0 mock adds `passthroughTransaction()` (f01e7cc, 9073051)
- 47-04: public readers filter through `PUBLIC_PHOTO` (CollectionPhoto filter `{ photo: PUBLIC_PHOTO }`, also on album `_count` and the sitemap `some`); an album card uses its cover only when `published && deletedAt === null`, else the first visible photo; dashboard readers use `NOT_DELETED` (filtered relation `_count` form `{ photos: { where: { photo: NOT_DELETED } } }`); every sortOrder read in photo-queries and the album page orders `[{ sortOrder: "asc" }, { id: "asc" }]` (7d2e177, d1f0e79)
- 47-05: Featured manager counts non-trashed members for the cap (D-21); over the cap it shows `Over the limit: the homepage shows the first {FEATURED_MAX}. Remove {n} to choose.` and the Live Preview shows the first FEATURED_MAX. `soft-delete-filters.test.ts` scans src/app + src/lib for Prisma photo reads; allowlist entries ending `removed in 47-NN.` fail once that plan's SUMMARY exists (89603af, 985ffe6)
- 47-06: collection positions come from `nextSortOrder(_max.sortOrder)` (src/lib/sort-order.ts) inside `$transaction(async (tx) => ...)` whose first statement is `tx.$queryRaw` `SELECT 1 FROM "Collection" WHERE "id" = ${collectionId} FOR UPDATE` (add, upload, reorder; never queryRawUnsafe). Reorder uses `mergeOrder` (supplied visible ids fill the slots they already hold; trashed members keep theirs) and writes only changed rows. A trashed photo is NOT_FOUND for add/publish and COVER_NOT_IN_COLLECTION as a cover. SortablePhotoGrid uses the `serverKey`/`prevKey` render-time sync, not a key remount (b8c02a7, 357af7a, de7eb31)
- 47-07: album slugs come only from `slugify(title)` in client-safe `src/lib/slug.ts` (no server-only); reserved surface slugs return `SLUG_RESERVED` (inline under Title, no toast); collisions get the lowest free `-N`; an empty slug is `album`; createCollection re-reads `slug startsWith base` each attempt plus the slugs it lost, 10 attempts then `SLUG_TAKEN`. Forms: `useZodForm` takes optional `onSubmit`/`onSubmitInvalid`; render field errors with `fieldErrorMessage(field.state.meta.errors)` (never `errors.join`), shown when `isBlurred || submissionAttempts > 0`; `Input error` sets aria-invalid + aria-describedby `{id}-error` (368407f, c13232f, ffc08ca)
- 47-08: dashboard photo lists page with `?page=` through `src/lib/pagination.ts` (48 per page, fixed server-side) and `<DashboardPagination basePath page totalPages />`; the page counts first, redirects `page > totalPages` (when total > 0) to `pageHref(base, totalPages)`, then runs `findMany` with skip/take, so no query sees an out-of-range offset. `PaginationLink` is next/link; omit `href` for a disabled boundary (`role="link"` `aria-disabled` span). Counts in copy go through `plural(n, noun)` (fe727d9, 0b247d4)
- 47-09: permanent photo deletion goes only through `purgePhotos` in server-only `src/lib/trash.ts` (guarded `deleteMany` on `deletedAt: { not: null }` first, R2 `deleteImageFiles` only when count === 1, failures logged by id and counted, batch of 100, `remaining` returned). Trash actions (`restorePhoto`, `purgePhoto`, `emptyTrash`) are owner only. The cron route `GET /api/cron/purge-trash` authenticates `Bearer CRON_SECRET` with timingSafeEqual over SHA-256 digests and fails closed; `CRON_SECRET` is optional in env.ts. The image proxy serves a trashed photo only to an owner session with AUTH_IMAGE_HEADERS; everyone else gets a no-store 404 (45e4537, ae03fe1, d771842)
- 47-10: the Trash UI (`/dashboard/photos/trash`, owner only, no sidebar entry) imports `restorePhoto`/`purgePhoto`/`emptyTrash` from `@/lib/trash-actions` directly and never removes a card optimistically: each card action runs in its own `useTransition` and calls `router.refresh()` inside it, so the pending state lasts until the refreshed list drops the card. Focus after removal goes from an index ref applied in `useEffect([items])`. Trash copy lives in pure `src/lib/trash-copy.ts`; the urgent days-left badge is `Badge variant="destructive"` (3 days or fewer). The Photos page queries the TRASHED count only for the owner (12a8aee, 7cdd0e9, 75f88cd)
- 47-11: public photo readers are cached with `'use cache: remote'` + `cacheTag(PUBLIC_PHOTOS_TAG)` + `cacheLife("hours")` (one coarse tag `public-photos`, `src/lib/cache-tags.ts`); server actions invalidate with `updateTag` (only in `"use server"` modules), route handlers with `revalidateTag(tag, { expire: 0 })`, never the single-arg form. A generateMetadata that reads a cached reader on a dynamic page awaits `connection()` first (otherwise prerender runs the DB query at build time). `cache-tags.test.ts` enumerates every mutation and the Photo/Collection/CollectionPhoto writer modules; a new writer must be added there with its invalidation. Local `next build` runs in an APFS clone without `.env*` (87d5222, a64099c, 213b2b7)
- 47-12: `@vercel/functions` is pinned exactly at 3.13.0 (not latest 4.0.0: Node >= 22, @vercel/oidc 6). Its real tree is 16 new names (@vercel/oidc 5.1.0 pulls @vercel/cli-exec -> execa 5 and @vercel/cli-config -> xdg-app-paths), all owner-approved ("approved", 2026-12-14T20:06:14Z). prisma.ts owns the pg Pool: `attachDatabasePool(pool)` then `new PrismaPg(pool, callbacks)`; min 0 and idleTimeoutMillis 5_000 so waitUntil does not pin functions. attachDatabasePool is a no-op without VERCEL_URL + VERCEL_REGION (7a51e9a)
- 47-13 (SUPERSEDED by D-22 on 2026-12-15: the backup workflow, its secrets and the restore rehearsal were dropped; see 47-18): backups only add. The workflow's only removal is `rclone deletefile` of dumps under `db/` beyond the newest 30, after a verified upload; photos go through `rclone copy` (never sync/move/delete), so purged photos stay in the backup bucket. Secrets reach run scripts only via env (no `${{ }}` in any run body), every run body starts with `set -euo pipefail`, and `backup-workflow.test.ts` enforces it. The eight repo secrets: BACKUP_DATABASE_URL, R2_ACCOUNT_ID, R2_SRC_ACCESS_KEY_ID, R2_SRC_SECRET_ACCESS_KEY, R2_SRC_BUCKET, R2_DST_ACCESS_KEY_ID, R2_DST_SECRET_ACCESS_KEY, R2_DST_BUCKET (owner creates in 47-18). The runbook names buckets only as `<main-bucket>`/`<backup-bucket>` (361a818, e99498d)
- 47-14: M1 (soft-delete columns + index) is live in production; previews share the DB. M2-M4 remain pending in production and each needs its own owner go (47-15/16/17)
- 47-15: M2 (enums + redundant index drop) is live in production. Schema checks via information_schema must filter `table_schema = 'public'`: Neon's own `neon_auth.user` also has a text `role` column. M3 and M4 still need their own go (47-16/17)
- 47-16: M3 (user FKs, consumedAt, orphan-invite and featured-position fixes) is live in production. Main's pre-merge upload code can still create duplicate positions until the merge; 47-21 re-checks the duplicate-group count. Album slugs other than memorial/featured contain personal details and are never written to committed files
- 47-17: all four Phase 47 migrations are live in production and production matches schema.prisma (read-only migrate diff exit 0). Previews of this branch can now run against the shared database
- 47-18 / D-22: no external backups (owner, 2026-12-15). Recovery is the 30-day Trash plus Neon's 6-hour PITR (`docs/recovery-runbook.md`); a purge is final. Do not reintroduce a backup bucket, dump job or mirror without a new owner decision
- 47-19: preview UAT runs on the shared production DB with disposable test photos only, proven by SELECT-only before/after counts and md5 digests of pre-T0 Photo and CollectionPhoto rows. A signed-out dashboard request returns 200 with a streamed redirect to /login (Next.js behaviour, same on production), not a 307
- 48 / D-04, D-05: no Renovate (owner, 2026-12-18). The app was never installed and never ran; renovate.json is deleted. Security signalling is Dependabot alerts (PRs off, open-pull-requests-limit 0) plus the bun audit gate. Fixes are manual bumps under the 48 h minimum age. Do not reintroduce a dependency bot without a new owner decision
- 48-01 / D-09: package.json overrides.effect = 3.22.6 (GHSA-7589-6fvf-x4pw, patched in 3.22.1) because @prisma/config 7.10.1 pins effect 3.20.0 exactly. Removal condition: delete the override when @prisma/config ships effect >= 3.22.1 (check: curl -s https://registry.npmjs.org/@prisma/config/latest | jq -r .dependencies.effect; at close 2026-12-18: 7.10.1 -> 3.20.0); package-hygiene.test.ts allows only this override
- 48-02 / D-01..D-03, D-07, D-08: CI jobs "lint · typecheck · test" and "prisma validate · build" (hermetic, placeholder env, DATABASE_URL unset, bun run build on Node) plus workflow "Audit" job "audit" (every PR, daily 06:17 UTC on main, workflow_dispatch; gate = bun audit --audit-level=high). Every checkout has persist-credentials false; workflow-hygiene.test.ts guards names, pins and triggers. Renaming a job breaks branch protection
- 48 residual risk (DEPS-17): at close bun audit shows 0 high/critical and 0 advisories of any severity ("No vulnerabilities found", 940 packages); the effect override is carried until Prisma ships a fix. The scheduled Audit workflow is disabled by GitHub after 60 days without repository activity in this public repo (re-enable from the Actions tab; any push keeps it alive), and its failure emails go to the account that last edited the cron line. A registry outage can turn the daily run red without an advisory; read the log and re-run via workflow_dispatch
- 48-03 / D-13: the localStorage ExperimentalWarning is gone at the cause (Vitest 5.1.2 populateGlobal no longer invokes Node's lazy localStorage getter; happy-dom 21 provides localStorage). setup.ts fails any test file that emits it; no flag suppresses it
- 48-04..48-06 / D-10, D-11: prod-readiness and production-bugs source scans replaced by behavioural tests (memorial, public pages, grid/lightbox, footer, dashboard pages, noindex metadata, image orientation/single decode); the connection() scan was dropped after a hermetic mutation build proved the build job fails without await connection(); no test redeclares a production constant (no-constant-copies guard)
- 48-01 suite failure, resolved 2026-12-18 (49-01): it recurred and was captured verbatim. `neon-connection.test.ts` hit `TestTimeoutError: Test timed out in 5000ms`, the Vitest unit default, while Neon was waking from autosuspend under full-suite load. A cold run alone measured 1.8 s, inside the 5 s pool `connectionTimeoutMillis`, so production is unaffected. Fix: that live test gets an explicit 30 s budget (`LIVE_DB_TIMEOUT_MS`).
- 48-07: final gate on branch head: lint 0 warnings, typecheck 0, 111 files / 1820 tests, zero storage warnings, hermetic build 1033/1033 static pages with no warn/error lines, bun audit clean. main branch protection requires only "lint · typecheck · test" today; the owner adds the other three contexts (48-OWNER-CHECKLIST.md)

## Known residuals

- D-13 contrast (Phase 49, owner decision): measured WCAG AA shortfalls for normal text are primary-foreground on primary 3.93:1, primary text on linen 3.65:1, text-dim 2.99-3.22:1, and success on linen 4.38:1 (4.71:1 on card). The tokens are unchanged by owner decision (tokens unchanged); new UI uses foreground or muted-foreground and keeps text-dim to existing metadata uses. 49-04 fixed the success-alert pairing without changing tokens.
- Open item for the owner: fallow reports `mdx` as an unlisted dependency. `mdx-components.tsx` imports `mdx/types`, which resolves only through the transitive `@types/mdx`. No dependency was changed (49-14).

## Operations

- Public alt-text lag (D-16): worker-written suggestions reach public pages through the public cache life (`cacheLife("hours")`, about an hour). Reviewer actions (accept, edit, reject) invalidate immediately. The dashboard reads directly, so worker output shows there at once.
- Scheduled workflows (audit.yml and hydration.yml) are disabled by GitHub after 60 days without repository activity in this public repo. Re-enable them from the Actions tab; any push keeps them alive.
- Alt-text worker (runs on the owner's Mac, never on Vercel): clone `~/Developer/hudsonfam-worker` on `main`. The clone updates itself at the start of every run (`scripts/alt-worker-run.sh`): fast-forward only to `origin/main`, skipped when the tree is dirty, off `main` or offline; `bun install --frozen-lockfile` runs through Safe Chain (with a placeholder `DIRECT_DATABASE_URL`) only when `bun.lock` or `package.json` changed, and `prisma generate` when the schema changed. It fails closed: a missing Safe Chain or a failed install rolls back to the previous commit and the worker runs on the old code. Manual `git pull` is no longer needed. Logs: `~/Library/Logs/hudsonfam-alt-worker/`. LaunchAgent label `com.thehudsonfam.alt-text-worker`; stop with `launchctl bootout gui/$(id -u)/com.thehudsonfam.alt-text-worker`. Render the plist with `bun run alt:plist -- --worker-dir ... --env-file ...` (the `--` separator is required).
- Bun auto-loads `.env.local` for every `bun run` script in the repo. Smoke runs that must not touch real data use `env -i PATH="$PATH" HOME="$HOME" bun --no-env-file ...`.
- The 48-01 "unexplained suite failure" note is resolved (92d7873): a Neon cold start against Vitest's 5 s default; `neon-connection.test.ts` now has a 30 s `LIVE_DB_TIMEOUT_MS`.
- Alt-text worker (measured 2026-12-18, first backfill): model load 6.2 s warm (9.0 s on the first dry run), about 2.0 s per image, 19 photos written and 0 failed in 43.5 s, peak vision-server RSS 11.3 GB, peak 5-minute load average 5.2, minimum system free memory 27 %. The 8081 chat server was unaffected. All 19 suggestions are unreviewed and wait in /dashboard/photos; the forbidden-word check (names and relationship words) counted 0.
- Alt-text LaunchAgent installed 2026-12-19: label `com.thehudsonfam.alt-text-worker`, every 15 minutes (StartInterval 900, not run at load, no KeepAlive), from the `~/Developer/hudsonfam-worker` clone with `--env-file` pointing at the main checkout's `.env.local`. Logs: `~/Library/Logs/hudsonfam-alt-worker/worker.log` and `worker.err.log`. Stop with `launchctl bootout gui/$(id -u)/com.thehudsonfam.alt-text-worker`. The clone updates itself each run, so merges that touch the worker need no manual step. Scheduled runs pass `--quiet`: an idle run logs nothing (0ca729d; until that commit reaches `main`, idle runs still log a mode line and a zero-count summary). New uploads, "Try again" and "Queue missing" get suggestions within about 15 minutes while the Mac is awake.

## Blockers

(none)

## Operator Next Steps

- Start the next milestone with /gsd-new-milestone
