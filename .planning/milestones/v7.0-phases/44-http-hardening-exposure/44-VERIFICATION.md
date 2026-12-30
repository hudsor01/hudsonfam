---
phase: 44-http-hardening-exposure
verified: 2026-12-12T22:15:00Z
status: passed
score: 5/5 roadmap success criteria verified; 7/7 requirements satisfied; plan must-have truths verified (16 plans)
overrides_applied: 0
deferred:
  - truth: "Sitemap, robots Sitemap: line, metadataBase and memorial canonical use one canonical host (REVIEW WR-01: apex URLs 308 to www)"
    addressed_in: "Phase 47"
    evidence: "Phase 47 SC5: 'Metadata, sitemap, robots and canonical URLs use one canonical host'; Phase 47 owner decision: 'Canonical host apex vs www'"
  - truth: "Forgot-password page reports real failures instead of success for every non-429 error (REVIEW WR-03)"
    addressed_in: "Phase 45"
    evidence: "Phase 45 SC1: 'the forgot-password page shows real errors without revealing whether an account exists' (ACCT-01)"
---

# Phase 44: HTTP Hardening & Exposure Verification Report

**Phase Goal:** Responses, caches and public data expose only what they should, and server-side checks are explicit rather than layout-dependent
**Verified:** 2026-12-12T22:15:00Z
**Status:** passed
**Re-verification:** No (initial verification)

Verified against the merge commit `cff1a59` (origin/main tip). `git diff cff1a59 HEAD` touches only `.planning/` files, so the working tree source is the merged code. The owner's uncommitted `.gitignore`, `CLAUDE.md` and `package.json` edits were not touched.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Every response carries X-Content-Type-Options, X-Frame-Options DENY / frame-ancestors 'none', Referrer-Policy and Permissions-Policy; a site-wide Report-Only CSP shows no violations on the main pages; `src/proxy.ts` is deleted or deliberately wired | VERIFIED | `next.config.ts:64-85` sets `headers()` on `/:path*` with nosniff, `X-Frame-Options: DENY`, `strict-origin-when-cross-origin`, a Permissions-Policy, enforced `Content-Security-Policy: frame-ancestors 'none'` and `Content-Security-Policy-Report-Only`. `src/proxy.ts` and `src/middleware.ts` are absent; the only references are the `next-config.test.ts` absence assertion. Live production HEADs (album page, published thumbnail) carry all six headers plus Vercel HSTS. CSP Report-Only: 0 `csp-violation` reports on home, /photos, an album, /recipes, a recipe, the memorial, /login, /dashboard, /dashboard/photos and upload (44-HUMAN-UAT steps 2 and 7, ReportingObserver with a positive control). |
| 2 | Auth-required photo responses are private, no-store and public ones are not immutable; every public photo query filters published: true; public client components get no user IDs or R2 keys | VERIFIED | `src/lib/image-cache.ts`: PUBLIC `public, max-age=300` + `Vercel-CDN-Cache-Control: public, max-age=3300`; AUTH `private, no-store` + `X-Robots-Tag: noindex`, with no CDN header; NO_STORE for errors. `route.ts:163` branches on `photo.published`; 400/401/404/502 and both 307s send no-store. The placeholder spreads PUBLIC headers, so nothing is immutable. `photo-queries.ts`: getFeaturedPhotos, getPublicUncollectedPhotos, getPublicAlbumCards (photos, `_count` and cover published check), getPublicAlbumBySlug and getPublicMemorialPhotos all filter `published: true` and select ids (plus caption for the memorial) only. `PublicPhoto = { id }` is the prop type of AlbumPhotoGrid, Lightbox and PhotoGridPreview. The only public-tree prisma call outside photo-queries is `sitemap.ts`, which selects slug/createdAt. Production thumbnail: `public, max-age=300`, no immutable. UAT 8/8b: unpublished photo returns 200 `private, no-store` + noindex signed in, and 401 no-store signed out. |
| 3 | Raw recipe-source photos are no longer served from public/, and no public asset carries EXIF/location data | VERIFIED | `git ls-files public/images/recipes/_inbox` is empty, and the directory does not exist on disk. `recipes-inbox/` is ignored locally (`.gitignore:46`, owner's working-tree edit). `public-exif.test.ts` walks every image under `public/` with exifr (GPS/Make/Model/DateTimeOriginal/CreateDate/Software/LensModel), has a positive control, and passes. Production `/images/recipes/_inbox/IMG_2716.jpeg` returns 404 (re-probed). |
| 4 | Photo page indexing follows the owner's decision, auth/utility pages are noindex, and titles don't repeat the site name | VERIFIED | `robots.ts` allows `/` and `/api/images/`, and disallows /dashboard, /admin, /api/ and /api/images/placeholder/ (D-04; live robots.txt matches). `sitemap.ts:51` lists only albums with `photos: { some: { photo: { published: true } } }` plus /, /photos, /recipes, /richard-hudson-sr and recipes (D-01..D-03). Album, photos and recipe pages set no robots; the memorial is explicit `index: true` (D-03). `(auth)/layout.tsx`, `(dashboard)/layout.tsx` and `my-menu/page.tsx` set `robots: { index: false, follow: false }`, and no child page overrides it. Titles come from the root `"%s | The Hudson Family"` template, and no page adds a second suffix (grep plus the UAT title table). Placeholder sends `X-Robots-Tag: noindex`. Caveat (WR-01): the sitemap/canonical URLs use the apex, which 308s to www. This predates the phase (`SITE_URL` unchanged) and is deferred to Phase 47 SC5. It does not change which pages are indexable. |
| 5 | Every owner-only dashboard page and query runs its own role check; server actions and the upload route validate with zod and return readable errors; server-only guards, boot-time env validation, DB-backed rate limiting and removal of stored OAuth tokens are in place | VERIFIED | All 10 dashboard `page.tsx` files call `requireRole` before their first query. Owner-only pages (members, memorial, memorial/media, featured) use `["owner"]`; albums/[id] adds an owner check for surfaces. The layout's Suspense check is no longer the only gate. Every export in `collection-actions.ts` and `dashboard-actions.ts` runs `requireRole` and then `safeParse`, returning `INVALID_INPUT`/`NOT_FOUND`/`FIELD_TOO_LONG`/`SLUG_TAKEN` codes (Prisma P2002/P2003/P2025 mapped). The upload route runs `uploadTextFieldsSchema.safeParse`, which returns 400 `invalid_fields` with UPLOAD_COPY. The my-menu, signup and invite-validate inputs are zod-parsed. `import "server-only"` heads prisma, images, auth, session, auth-hooks and env, with a Vitest alias and a Bun preload stub, and no package install. `instrumentation.ts` calls `validateServerEnv` (throws on production/preview, names only). `auth.ts` sets `rateLimit: { storage: "database", customRules: { "/get-session": false } }`; the `rateLimit` model and migration match, and production rows were observed in UAT step 10 (429 on the 4th attempt). `databaseHooks.account.{create,update}.before: stripOAuthTokens` nulls access/refresh/id tokens and expiries. Production has 0 Google rows holding a token (44-16). |

**Score:** 5/5 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | One canonical host for sitemap/robots/metadataBase/canonical (WR-01) | Phase 47 | SC5 "Metadata, sitemap, robots and canonical URLs use one canonical host"; owner decision "Canonical host apex vs www" |
| 2 | Forgot-password page reports real errors (WR-03) | Phase 45 | SC1 / ACCT-01 |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `next.config.ts` | headers() + Report-Only CSP; `images.unoptimized` kept | VERIFIED | Lines 11-23 and 64-85; `unoptimized: true`, redirects and cacheComponents unchanged |
| `src/proxy.ts` | deleted | VERIFIED | Absent; test asserts it is absent |
| `src/lib/image-cache.ts` | PUBLIC/AUTH/NO_STORE header sets | VERIFIED | Imported by both image routes |
| `src/app/api/images/[...path]/route.ts` | published branch + no-store errors | VERIFIED | Line 163 branch; all error paths NO_STORE |
| `src/app/api/images/placeholder/[id]/route.ts` | bounded cache, noindex, sandbox CSP | VERIFIED | Constant SVG, PUBLIC headers, `X-Robots-Tag: noindex` |
| `src/lib/public-photo.ts` / `src/lib/photo-queries.ts` | ids-only public types; published filters | VERIFIED | Wired into the 4 public pages; getUncollectedPhotos used only by the dashboard albums/[id] |
| `src/app/robots.ts`, `src/app/sitemap.ts` | D-01..D-04 | VERIFIED | Live robots.txt matches the source |
| `src/app/(auth)/layout.tsx`, `src/app/(dashboard)/layout.tsx`, `my-menu/page.tsx` | noindex | VERIFIED | `robots: { index: false, follow: false }` |
| `src/lib/schemas.ts`, `src/lib/action-result.ts`, `src/lib/prisma-errors.ts` | zod primitives, typed codes | VERIFIED | Imported by both action modules and the upload route |
| `src/lib/env.ts`, `src/instrumentation.ts` | boot env validation | VERIFIED | Dynamic import after the runtime/phase guards |
| `src/lib/auth.ts`, `src/lib/auth-hooks.ts` | DB rate limit, token strip | VERIFIED | `before: stripOAuthTokens` on create and update |
| `prisma/schema.prisma` RateLimit + `20261211180000_add_rate_limit/migration.sql` | rateLimit table | VERIFIED | Matches getAuthTables; applied in production (UAT row observed) |
| `vitest.config.ts`, `bunfig.toml`, `scripts/bun-server-only-stub.ts`, `src/__tests__/mocks/server-only.ts` | server-only resolution | VERIFIED | Aliases in test.alias and resolve.alias; Bun preload |
| `src/__tests__/lib/public-exif.test.ts` | EXIF guard | VERIFIED | Passes, with a positive control |
| `scripts/round-trip-verify.ts`, `content/recipes/README.md` | off `_inbox` | VERIFIED | In the merged diff (README +12/-, script +11/-) |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| image route | image-cache | `photo.published ? PUBLIC_IMAGE_HEADERS : AUTH_IMAGE_HEADERS` | WIRED |
| placeholder route | image-cache | `...PUBLIC_IMAGE_HEADERS` | WIRED |
| `photos/[album]/page.tsx` | getPublicAlbumBySlug | server query -> `PublicPhoto[]` -> AlbumPhotoGrid | WIRED |
| sitemap.ts | Photo.published | `some: { photo: { published: true } }` | WIRED |
| auth.ts databaseHooks.account | stripOAuthTokens | create/update before | WIRED |
| login page | AUTH_COPY.rateLimited | `isRateLimitedError` | WIRED (UAT step 11 screenshot) |
| instrumentation.ts | env.ts validateServerEnv | `await import("@/lib/env")` | WIRED |
| upload route | uploadTextFieldsSchema | safeParse of `formData.get(...)` | WIRED |
| collection/dashboard actions | schemas.ts | idSchema etc. + safeParse | WIRED |
| vitest.config / bunfig.toml | server-only mock / stub | alias / preload | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `/photos` page | collections, allPhotos | getPublicAlbumCards / getPublicUncollectedPhotos (Prisma, published filter) | Yes | FLOWING |
| album page | collection.photos | getPublicAlbumBySlug (Prisma) | Yes; live page 200 | FLOWING |
| memorial page | photos | getPublicMemorialPhotos (Prisma) | Yes | FLOWING |
| sitemap | albumPages | prisma.collection.findMany (published filter) | Yes; UAT showed exactly the 3 qualifying slugs | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase 44 test files | `vitest run` on 20 phase test files (next-config, image-cache, images-auth, public-exif, public-exposure, photo-queries, robots-sitemap, noindex-metadata, page-titles, dashboard-auth-checks, server-only-guard, env, instrumentation, rate-limit-schema, auth-config, auth-hooks, photos-upload-validation, collection-actions, dashboard-actions, my-menu-actions) | 20 files / 369 tests passed | PASS |
| Production album page headers | `curl -sI https://www.thehudsonfam.com/photos/dads-trips-to-japan` | 200; nosniff, DENY, Referrer-Policy, Permissions-Policy, frame-ancestors 'none', Report-Only CSP, HSTS; no x-robots-tag | PASS |
| Production published thumbnail | `curl -sI .../api/images/<published id>?size=thumbnail` | 200 `public, max-age=300`, no immutable, full header set | PASS |
| Production robots.txt | `curl -s .../robots.txt` | Matches D-04 rules | PASS |
| Old inbox path | `curl ... /images/recipes/_inbox/IMG_2716.jpeg` | 404 | PASS |
| Apex host | `curl -sI https://thehudsonfam.com/richard-hudson-sr` | 308 to www (WR-01; deferred to Phase 47) | INFO |

Orchestrator evidence accepted after spot re-checks: the full suite passes (69 files / 1151 tests) with no schema drift; production `/login` is noindex; missing image 404 no-store; unauthenticated POST /api/photos 401; 0 token-bearing Google rows.

### Probe Execution

Step 7c: no `scripts/*/tests/probe-*.sh` declared or present for this phase. SKIPPED.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| SEC-02 | 44-07, 44-13..16 | Auth photos private no-store; public not immutable | SATISFIED | SC2 evidence; CDN purge + 800px verification (44-16) |
| SEC-03 | 44-08, 44-14..16 | Public queries published-only; no user ids/R2 keys | SATISFIED | SC2 evidence |
| SEC-04 | 44-07, 44-14..16 | Site-wide headers, Report-Only CSP, proxy.ts resolved | SATISFIED | SC1 evidence |
| SEC-06 | 44-04, 44-14..16 | Inbox out of public/, no EXIF in public | SATISFIED | SC3 evidence |
| SEC-07 | 44-09, 44-14..16 | Indexing per owner decision, noindex, single title suffix | SATISFIED | SC4 evidence (canonical host deferred to Phase 47) |
| AUTHZ-07 | 44-10, 44-11, 44-12, 44-14..16 | Per-page role checks; zod + readable errors | SATISFIED | SC5 evidence |
| AUTHZ-08 | 44-01, 44-02, 44-03, 44-05, 44-06, 44-13..16 | server-only, env validation, DB rate limit, no stored tokens | SATISFIED | SC5 evidence |

All 7 phase IDs are claimed by at least one plan, and REQUIREMENTS.md maps no other ID to Phase 44. There are no orphaned requirements.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (phase files) | - | TBD/FIXME/XXX/TODO/HACK | none found | The only hit is the `PLACEHOLDER_SVG` constant name (not a marker) |
| `src/lib/photo-queries.ts` | 95, 114-116 | Cover can be a published photo no longer in the album (REVIEW WR-02) | Warning | Correctness only: the photo is published, so there is no exposure. Not a Phase 44 success criterion |
| `src/app/(public)/my-menu/actions.ts` | 30-33 | Whole-array reject over 500 slugs or 1 malformed slug (WR-04) | Warning | Edge case; matches the 44-12 plan truth ("returns [] for malformed input") |
| `dashboard/photos/albums/collection-form.tsx` | 55 | Description can't be cleared (WR-05) | Warning | Pre-existing client bug; server handles `""` |
| `src/app/(auth)/login/page.tsx` | 29-39 | Non-429 Google sign-in failure is silent (WR-06) | Warning | Client auth UX; SC5's "readable errors" covers server actions and the upload route |
| `.gitignore` | 46 | `/recipes-inbox/` line exists only as the owner's uncommitted working-tree edit | Info | Raw photos are not served (SC3 holds), but a fresh clone won't ignore the folder until the owner commits the line (44-16 owner to-do #3) |
| `src/app/api/images/placeholder/[id]/route.ts` | 22-23 | Strict CSP shadowed under `next start`/`next dev` (IN-01) | Info | Production on Vercel is unaffected (verified live in review) |

### Human Verification Required

None outstanding. The items that need a human (CSP Report-Only in a real browser, the Google sign-in token strip, the rate-limit alert, unpublished-photo caching, the SLUG_TAKEN toast) were covered in the preview 44-HUMAN-UAT, status passed 13/13 with the owner's verdict "passed". Production-only checks (HSTS, no x-robots-tag on public responses, CDN purge, 800px thumbnails, token count 0) were done in 44-15 and 44-16 and re-probed here.

### Gaps Summary

No gaps. The SUMMARY claims hold against the code and live production:
- The header set is on every route.
- proxy.ts is gone.
- Image caching branches on `published`, with nothing immutable.
- Public queries are published-only and ids-only.
- The inbox is off public/, with an EXIF guard.
- robots, the sitemap and noindex follow D-01..D-05, and titles carry one suffix.
- Every dashboard page and action does its own role check followed by a zod parse with typed codes.
- server-only guards, env validation at boot, DB-backed rate limiting and token stripping are wired and observed in production.

The review warnings were weighed against the success criteria:
- **WR-01** (apex sitemap/canonical URLs 308 to www) predates this phase. It does not change the D-01..D-04 policy (which pages are indexable, what the sitemap lists), and Phase 47 SC5 owns it, with the canonical-host decision pending from the owner. Deferred.
- **WR-03** belongs to Phase 45 (ACCT-01). Deferred.
- **WR-02, WR-04, WR-05, WR-06** are correctness or UX warnings that don't break a Phase 44 success criterion or decision. Recommended as quick tasks.

---

_Verified: 2026-12-12T22:15:00Z_
_Verifier: Claude (gsd-verifier)_
