---
phase: 44
slug: http-hardening-exposure
status: verified
threats_total: 54
threats_closed: 54
threats_open: 0
asvs_level: 1
created: 2026-12-20
---

# Phase 44 - Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Verified against the CURRENT code on branch `milestone/v7.0-audit` (includes unmerged Phase 50 changes), not against plan text. Register: 54 rows (52 mitigate, 2 accept, 0 transfer). Closed 54, open 0.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Browser -> site responses | Every response must carry hardening headers; shared caches must not store private photos | Response headers, image bytes |
| Anonymous visitor -> public pages / sitemap / robots | Only published photos and ids may reach public pages, RSC payloads and crawlers | Photo ids, alt text, album cards |
| Client -> server actions and `/api/photos` | Untrusted types, sizes and shapes | Action arguments, multipart fields |
| Client -> Better Auth endpoints | Credential stuffing, token storage, error copy | Credentials, Google profile, 429 responses |
| Public repo -> world | Git history, SUMMARYs, PR bodies, public assets | EXIF in images, env names, secrets |
| Owner gates -> shared production DB, Vercel, GitHub | Migration, env scopes, push, merge, token UPDATE, CDN purge | Counts and names only |

---

## Threat Register

Evidence is from the current tree and live checks on 2026-12-20. Re-run locally (`env -i ... bun --no-env-file x vitest run`): next-config, image-cache, public-exif, public-exposure, robots-sitemap, noindex-metadata, page-titles, dashboard-auth-checks, server-only-guard, env, rate-limit-schema (11 files, 93 tests, all pass). Live checks used read-only `curl` against production, which still runs the merged Phase 49 code (Phase 50 is unmerged), so live results confirm Phase 44 headers and robots only.

| Threat ID | Category | Component | Disposition | Evidence | Status |
|-----------|----------|-----------|-------------|----------|--------|
| T-44-01 | Information Disclosure | server modules imported by client | mitigate | `import "server-only"` at line 1 of `src/lib/{prisma,session,auth,images,env,email,auth-email}.ts` and line 3 of `auth-hooks.ts`; `server-only-guard.test.ts` (18 tests) passes | CLOSED |
| T-44-02 | Tampering | owner's uncommitted files | mitigate | 44-01-SUMMARY "Branch": `git switch -c` from a recorded SHA, origin/main ancestor; `git ls-files` shows no `CLAUDE.md` or `.env*` tracked now | CLOSED |
| T-44-03 | Tampering | supply chain via `server-only` install | mitigate | `node_modules/server-only` absent; no `server-only` in `package.json`; alias at `vitest.config.mts:14,20` to `src/__tests__/mocks/server-only.ts`; `bunfig.toml` preload of `scripts/bun-server-only-stub.ts` | CLOSED |
| T-44-04 | Denial of Service | rate-limit code before table | mitigate | `prisma/migrations/20261211180000_add_rate_limit/migration.sql` header documents apply-before-build; 44-03-SUMMARY applied before 44-05; 44-13 re-check | CLOSED |
| T-44-05 | Tampering | Better Auth / Prisma schema drift | mitigate | `prisma/schema.prisma:179-186` `model RateLimit` (id, key unique, count, lastRequest BigInt) matches migration; `rate-limit-schema.test.ts` (4) passes | CLOSED |
| T-44-06 | Tampering | unreviewed schema change | mitigate | 44-03-SUMMARY: owner ran `migrate deploy`; Claude sent SELECT only; migration is one CREATE TABLE + one unique index | CLOSED |
| T-44-07 | Denial of Service | login outage without table | mitigate | 44-03-SUMMARY `to_regclass` NULL before, `"rateLimit"` after; 44-13-SUMMARY repeats the SELECT before push | CLOSED |
| T-44-08 | Information Disclosure | SUMMARY in public repo | mitigate | 44-03-SUMMARY records migration names, column and index names only; no connection string present | CLOSED |
| T-44-09 | Spoofing | credential stuffing | mitigate | `src/lib/auth.ts:72-75` `rateLimit: { storage: "database", customRules: { "/get-session": false } }`; `auth-config.test.ts`; UAT step 10: 401, 401, 401, then 429 on `/sign-in/email` with `ip_like` true | CLOSED |
| T-44-10 | Information Disclosure | stored Google tokens | mitigate | `auth.ts:79-82` `account.create/update.before: stripOAuthTokens`; `auth-hooks.ts:301-312` nulls access, refresh, id tokens and both expiries; UAT step 6 token SELECT all NULL | CLOSED |
| T-44-11 | Denial of Service | rate-limit config without table | mitigate | to_regclass precondition recorded in 44-03/44-05/44-13 SUMMARYs; table live (UAT step 10 row observed) | CLOSED |
| T-44-12 | Denial of Service | `/get-session` writing rows | mitigate | `auth.ts:74` `customRules: { "/get-session": false }`; UAT step 11 session survived limit | CLOSED |
| T-44-13 | Information Disclosure | 429 copy detail | mitigate | `src/lib/auth-errors.ts:57` fixed `rateLimited` copy; `:82-84` `isRateLimitedError` tests `status === 429` only; callers (`signup-form.tsx:101,134`, `reset/page.tsx:45`, `resend-verification.tsx:44`) render `AUTH_COPY.rateLimited` | CLOSED |
| T-44-14 | Information Disclosure | env error text | mitigate | `src/lib/env.ts:54-76` messages list issue path names only; `env.test.ts:100,140` assert the value never appears (sentinel) | CLOSED |
| T-44-15 | Denial of Service | validation in build/CI | mitigate | `src/instrumentation.ts:8-9` returns when `NEXT_RUNTIME !== "nodejs"` or `NEXT_PHASE === "phase-production-build"`; `instrumentation.test.ts:21-37` | CLOSED |
| T-44-16 | Denial of Service | boot failure from missing scope | mitigate | `env.ts:72` throws on `VERCEL_ENV` production or preview; 44-13 owner confirmed scopes, preview booted; 44-15 production booted. Phase 50 tightening (`BETTER_AUTH_SECRET` min 32 at `env.ts:25`, required list derived at `:46-50`) keeps the same names-only throw | CLOSED |
| T-44-17 | Tampering | clickjacking | mitigate | `next.config.ts:70` `X-Frame-Options: DENY`; `:88-92` enforced `Content-Security-Policy: frame-ancestors 'none'` on `/:path((?!api/images/placeholder/).*)`; placeholder carries its own `frame-ancestors 'none'` (`placeholder/[id]/route.ts:23-24`); live `/photos` and live placeholder show it | CLOSED |
| T-44-18 | Tampering | MIME sniffing / script injection | mitigate | `next.config.ts:69` nosniff on `/:path*`; `:77-80` Report-Only CSP; placeholder sets nosniff (`route.ts:22`); live headers confirm; `next-config.test.ts` (14) passes | CLOSED |
| T-44-19 | Information Disclosure | unpublished photo cached | mitigate | `src/lib/image-cache.ts:14-17` `private, no-store`, no CDN header; `images/[...path]/route.ts:187-190` picks AUTH set when not published or when trashed; `image-cache.test.ts`, `images-auth` tests; UAT 8 | CLOSED |
| T-44-20 | Information Disclosure | immutable / long-lived public cache | mitigate | `image-cache.ts:7-10` `public, max-age=300` + `Vercel-CDN-Cache-Control: public, max-age=3300`, no `immutable`, no SWR; `route.ts:60,83,101,123,162` errors use `NO_STORE_HEADERS`; live placeholder `cache-control: public, max-age=300` | CLOSED |
| T-44-21 | Information Disclosure | private photo indexed | mitigate | `image-cache.ts:16` `X-Robots-Tag: noindex` on AUTH set; placeholder `route.ts:26`; live placeholder returns `x-robots-tag: noindex`; `robots.ts:14` disallows `/api/` | CLOSED |
| T-44-22 | Information Disclosure | unpublished via joins/counts/covers | mitigate | `src/lib/photo-queries.ts` PUBLISHED_PHOTO filter on featured (`:39-44`), uncollected (`:93`), cards (`_count` with `where: PUBLISHED_PHOTO` at `:136-137`, cover only when published `:149`), album (`:186-193`), memorial (`:216-218`); `photo-queries.test.ts` | CLOSED |
| T-44-23 | Information Disclosure | user ids / R2 keys in RSC payload | mitigate | `src/lib/public-photo.ts` `PublicPhoto = { id, alt }` (comment bans user ids and R2 keys); queries select ids and altText only; `public-exposure.test.ts` (6) passes | CLOSED |
| T-44-24 | Information Disclosure | empty-album copy | mitigate | `src/app/(public)/photos/[album]/page.tsx:81` "This album is empty."; no count/unpublished wording | CLOSED |
| T-44-25 | Information Disclosure | auth/dashboard/my-menu in search | mitigate | `robots: { index: false, follow: false }` at `(auth)/layout.tsx:5`, `(dashboard)/layout.tsx:10`, `(public)/my-menu/page.tsx:8`; `robots.ts:14` disallows `/dashboard`, `/admin`, `/api/`; live `/login` has `noindex, nofollow` meta; `noindex-metadata.test.ts` (10) | CLOSED |
| T-44-26 | Information Disclosure | sitemap lists hidden albums | mitigate | `src/app/sitemap.ts:51` `kind: "album", photos: { some: { photo: PUBLIC_PHOTO } } }`; `robots-sitemap.test.ts` (5) passes | CLOSED |
| T-44-27 | Information Disclosure | placeholder/private URLs indexed | mitigate | `robots.ts:14` `Disallow: /api/images/placeholder/` (live robots.txt matches); placeholder `x-robots-tag: noindex` live | CLOSED |
| T-44-28 | Information Disclosure | `_inbox` JPEG EXIF in public/ | mitigate | `git ls-files public/images/recipes/_inbox` empty; `.gitignore:45` `/recipes-inbox/`; live `/images/recipes/_inbox/IMG_2716.jpeg` returns 404 | CLOSED |
| T-44-29 | Information Disclosure | future EXIF in public/ | mitigate | `src/__tests__/lib/public-exif.test.ts` (3 tests incl. positive control, forbids Make/Model/GPS/DateTimeOriginal etc.) passes; README rule in `content/recipes/README.md` | CLOSED |
| T-44-30 | Information Disclosure | inbox photos in git history | accept | see Accepted Risks AR-01 | CLOSED |
| T-44-31 | Information Disclosure | dashboard queries before layout redirect | mitigate | all 11 dashboard `page.tsx` files call `requireRole` (e.g. `dashboard/page.tsx:14`, `members/page.tsx:13`, `memorial/page.tsx:10`, `photos/trash/page.tsx:31`, `albums/[id]/page.tsx:24`); `dashboard-auth-checks.test.ts` (3) passes | CLOSED |
| T-44-32 | Tampering | type confusion in inputs | mitigate | `src/lib/schemas.ts:47-77` shared primitives (`idSchema` max 64, `photoIdListSchema`, `photoLayoutSchema`, `uploadTextFieldsSchema`, `menuSlugsSchema`, `inviteTokenSchema`) | CLOSED |
| T-44-33 | Information Disclosure | raw Prisma/zod messages | mitigate | `src/lib/action-result.ts:9-24,52+` fixed `ACTION_ERROR_COPY` per code, `ACTION_FALLBACK_MESSAGE` at `:49`; consumers (`invite-form.tsx:46`, `photo-library-picker.tsx:40`) render copy, not codes | CLOSED |
| T-44-34 | Tampering | actions accept bad types/sizes | mitigate | `collection-actions.ts` every export runs `requireRole` first then `safeParse` (`:100-102,188-190,220-227,288-291,316-317,368-370,423-424`); `dashboard-actions.ts` same (`:39-41,65-70,92-93,122-123,143-149`); `TEXT_LIMITS` at `schemas.ts:9-14` | CLOSED |
| T-44-35 | Denial of Service | unbounded arrays/text | mitigate | `schemas.ts:53-54` `PHOTO_ID_LIST_MAX = 2000`, `.max(2000)`; `collection-actions.ts:224` returns `TOO_MANY_TO_REORDER` (Phase 50 copy); `FIELD_TOO_LONG` checks at `:324,377`; `dashboard-actions.ts:70` | CLOSED |
| T-44-36 | Information Disclosure | raw Prisma errors | mitigate | `src/lib/prisma-errors.ts` maps only P2002/P2003/P2025; actions rethrow others (`collection-actions.ts:172,209,274,305,356,410,432`) | CLOSED |
| T-44-37 | Tampering | File/oversized upload text fields | mitigate | `src/app/api/photos/route.ts:139-148` `uploadTextFieldsSchema.safeParse(...)` then 400 `invalid_fields`; schema at `schemas.ts:68-74` (File fails `z.string`); UAT step 9 returned 400 and created no row; magic-byte sniff at `route.ts:225` | CLOSED |
| T-44-38 | Denial of Service | slug arrays to recipe loader | mitigate | `(public)/my-menu/actions.ts:33-36` `menuSlugsSchema.safeParse` then `sanitizeMenuSlugs`; `menu-limits.ts` `MENU_RAW_MAX` 5000 (Phase 50 raised from 500 and made elements filter, not reject), `MENU_SLUG_MAX` 200, `MENU_MAX_ITEMS` 200; `my-menu-actions.test.ts` | CLOSED |
| T-44-39 | Information Disclosure | invite endpoints distinguishing malformed tokens | mitigate | Current code: `src/app/api/invite/validate` no longer exists (deleted in Phase 50, so that surface is gone). Remaining entry `(auth)/signup/actions.ts:29-31` returns the same `INVITE_REQUIRED` for a malformed token with no DB call (`inviteTokenSchema` max 128); `signup-actions.test.ts` | CLOSED |
| T-44-40 | Denial of Service | preview login outage | mitigate | 44-13-SUMMARY read-only `to_regclass` returned `rateLimit` before push | CLOSED |
| T-44-41 | Denial of Service | boot failure from env scope | mitigate | 44-13-SUMMARY Task 2: owner confirmed 8 names in Production and Preview with "push"; preview and production booted (44-13, 44-15) | CLOSED |
| T-44-42 | Information Disclosure | secrets in public diff/PR | mitigate | 44-13-SUMMARY diff secret scan (emails, `cloudflarestorage`, `postgres://`, IPv4) with reviewed hits; PR body scan 0 hits | CLOSED |
| T-44-43 | Tampering | owner files / inbox pushed | mitigate | 44-13-SUMMARY diff-name gate; current `git ls-files` has no `CLAUDE.md`, `.env*` or `recipes-inbox/` | CLOSED |
| T-44-44 | Tampering | shared data during UAT | mitigate | 44-HUMAN-UAT step 12: UAT photo and album deleted through the app, 0 residual rows, R2 NotFound x3 with positive control 200 | CLOSED |
| T-44-45 | Spoofing | credentials handled by Claude | mitigate | 44-HUMAN-UAT: owner performed the Google sign-in; step 10 probes used a fake account | CLOSED |
| T-44-46 | Information Disclosure | IPs/emails/tokens in UAT doc | mitigate | 44-HUMAN-UAT states and shows booleans, ids, slugs and counts only; no addresses or tokens present | CLOSED |
| T-44-47 | Repudiation | unverified XFF assumption A1 | mitigate | 44-HUMAN-UAT step 10 and 44-14-SUMMARY: `ip_like` true, `no_ip` false, "Assumption A1 holds" | CLOSED |
| T-44-48 | Tampering | merging wrong head | mitigate | 44-15-SUMMARY `gh pr merge 32 --merge --match-head-commit <sha>`; a mistyped SHA was refused | CLOSED |
| T-44-49 | Elevation of Privilege | merge without approval | mitigate | 44-15-SUMMARY Task 1: owner go "go" recorded before merge | CLOSED |
| T-44-50 | Denial of Service | production boot/deploy failure | mitigate | 44-15-SUMMARY: deployment reached `success`, production booted, `/` and `/login` probed, noindex check | CLOSED |
| T-44-51 | Information Disclosure | stored plaintext Google tokens | mitigate | 44-16-SUMMARY count of token-bearing Google rows 0 before and after (hook cleared the only row at UAT); hook live at `auth.ts:79-82` | CLOSED |
| T-44-52 | Tampering | unintended data change by Claude | mitigate | 44-16-SUMMARY: no UPDATE needed or run; Claude sent SELECT only | CLOSED |
| T-44-53 | Information Disclosure | stale CDN copies | mitigate | 44-16-SUMMARY: owner purge ("Delete All CDN + ISR + Image Cache") then headers and 800px width checks, first fetches MISS | CLOSED |
| T-44-54 | Information Disclosure | browser caches from immutable era | accept | see Accepted Risks AR-02 | CLOSED |

*Status: open / closed. Disposition: mitigate (implementation required) / accept (documented risk) / transfer (third-party).*

### Phase 50 changes re-verified against Phase 44 mitigations

| Change | Effect on Phase 44 mitigation |
|--------|-------------------------------|
| `next.config.ts` split into two rules | `/:path*` keeps nosniff, DENY, Referrer-Policy, Permissions-Policy, Report-Only CSP; enforced `frame-ancestors 'none'` rule excludes only `api/images/placeholder/`, which sets the same directive itself plus `default-src 'none'; sandbox`. No page loses framing protection (T-44-17, T-44-18) |
| `env.ts` required list derived from schema, `BETTER_AUTH_SECRET` min 32 | Same names-only throw on production/preview (T-44-14, T-44-16); stricter than before |
| Menu slug validation | Whole-list reject only above `MENU_RAW_MAX`; elements filtered (T-44-38 still bounded) |
| Upload title truncation | `uploadTextFieldsSchema` still caps `title` at 255 and rejects Files (T-44-37) |
| `GET /api/invite/validate` deleted | Removes the endpoint T-44-39 named; generic response retained in the signup action |

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-44-30 | 19 `_inbox` photos stay in public git history: checked 0 of 19 have GPS (device make/model and timestamps only); history rewrite plus force-push on a public repo declined. Recorded in 44-CONTEXT D-07 and `.planning/STATE.md` ("declined (D-07); revisit only if location-bearing files are found") | Owner (D-07) | 2026-12-11 |
| AR-02 | T-44-54 | Browsers that cached thumbnails under the pre-44 one-year immutable header keep copies until they expire; the server cannot purge them. Recorded in 44-CONTEXT D-12, 44-16-SUMMARY "Residual (accepted, D-12)" and `.planning/STATE.md` ("accepted (D-12)") | Owner (D-12) | 2026-12-12 |

---

## Unregistered Flags

None. All 16 SUMMARY files have no `## Threat Flags` section (nothing flagged). Documented residuals outside the register, none blocking: REVIEW WR-01 (apex vs www canonical host; fixed later, `src/lib/site.ts` SITE_URL is the www host) and WR-03 (forgot-password success on non-429 errors; fixed later, `src/app/(auth)/forgot/page.tsx` shows invalidEmail or sendFailed), both informational and neither a Phase 44 mitigation; confirmed in code 2026-12-20. A trashed published photo may remain CDN-cached for up to 55 minutes (documented policy in `images/[...path]/route.ts:92-96`).

## Notes (non-blocking)

- Live production runs merged Phase 49 code; Phase 50 files were verified in the working tree only.
- Live `curl` confirmed on the production `/photos` page: nosniff, DENY, Referrer-Policy, Permissions-Policy, enforced `frame-ancestors 'none'`, Report-Only CSP, HSTS (Vercel default). Placeholder route: its own sandbox CSP, `x-robots-tag: noindex`, `cache-control: public, max-age=300`.
- Per-recipient email caps and email-verification features were added after Phase 44 and are outside this register.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-20 | 54 | 54 | 0 | gsd-security-auditor (Claude) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-20
