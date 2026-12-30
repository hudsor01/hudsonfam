# Phase 44: HTTP Hardening & Exposure - Pattern Map

**Mapped:** 2026-12-11
**Files analyzed:** 38 (new + modified)
**Analogs found:** 36 / 38

No secrets, emails or endpoints appear in this document.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `next.config.ts` (add `headers()`) | config | request-response | same file (`redirects()` block) | exact |
| `src/proxy.ts` (delete) | middleware | request-response | n/a (delete; remove refs in auth tests) | n/a |
| `src/lib/image-cache.ts` (new) | utility | transform | `src/lib/upload-constants.ts` (pure constants) | role-match |
| `src/app/api/images/[...path]/route.ts` (mod) | route | request-response/streaming | same file | exact |
| `src/app/api/images/placeholder/[id]/route.ts` (mod) | route | request-response | same file (lines 17-20 headers) | exact |
| `src/lib/photo-queries.ts` (mod) | service | CRUD | same file | exact |
| `src/lib/public-photo.ts` (new) | utility | transform | `src/lib/photo-queries.ts` + `[album]/page.tsx:55-65` mapper | role-match |
| `src/app/(public)/photos/page.tsx`, `photos/[album]/page.tsx`, `richard-hudson-sr/page.tsx`, `(public)/page.tsx` (mod) | page | CRUD read | `photos/[album]/page.tsx` | exact |
| `src/components/public/album-photo-grid.tsx`, `lightbox.tsx` (mod) | component | transform | themselves (render only `photo.id`) | exact |
| `src/app/sitemap.ts` (mod) | route (metadata) | CRUD read | same file | exact |
| `src/app/robots.ts` (mod) | route (metadata) | transform | same file | exact |
| `src/app/(auth)/layout.tsx`, `src/app/(dashboard)/layout.tsx` (mod: noindex metadata) | layout | n/a | `src/app/layout.tsx` metadata export | role-match |
| `src/app/(public)/my-menu/page.tsx` (mod) | page | n/a | existing `metadata` export in same file | exact |
| `recipes/[slug]/page.tsx`, `photos/[album]/page.tsx` (title fix) | page | n/a | `recipes/page.tsx:16` bare title | exact |
| `src/lib/schemas.ts` (add action/upload zod) | utility | validation | same file | exact |
| `src/lib/action-result.ts` (new codes + copy) | utility | transform | same file | exact |
| `src/lib/upload-constants.ts` (add `invalidFields`) | utility | constants | same file `UPLOAD_COPY` | exact |
| `src/lib/collection-actions.ts`, `src/lib/dashboard-actions.ts`, `my-menu/actions.ts`, `(auth)/signup/actions.ts`, `api/invite/validate/route.ts` (zod + typed codes) | server action | request-response | `collection-actions.ts` (actionOk/actionError) | exact |
| `src/app/api/photos/route.ts` (zod field parse) | route | request-response/file-I/O | same file | exact |
| `src/app/(dashboard)/dashboard/page.tsx`, `.../photos/albums/new/page.tsx` (add `requireRole`) | page | request-response | `dashboard/members/page.tsx` | exact |
| Client toast/alert call sites mapping new codes; login/signup/forgot 429 mapping | component | event-driven | `(auth)/auth-alert.tsx` + `actionErrorMessage` | exact |
| `src/lib/auth.ts` (rateLimit + account hooks + server-only) | config | request-response | same file `databaseHooks` | exact |
| `src/lib/auth-hooks.ts` (add `stripOAuthTokens`) | utility | transform | same file (pure hook fns) | exact |
| `prisma/schema.prisma` + `prisma/migrations/<ts>_rate_limit/migration.sql` | model/migration | CRUD | `prisma/migrations/20261211120000_cover_photo_fk_upload_index` | exact |
| `src/lib/env.ts` (new) | utility | validation | `src/lib/auth-origins.ts` (`resolveAuthOrigins(process.env)` pure env fn) | role-match |
| `src/instrumentation.ts` (new) | config | event-driven | none | none |
| `src/lib/prisma.ts`, `src/lib/images.ts`, `src/lib/session.ts` (add `import "server-only"`) | utility | n/a | n/a (one-line add) | n/a |
| `vitest.config.ts` + `src/__tests__/mocks/server-only.ts` (new) | config | n/a | existing `@` alias duplication in `vitest.config.ts` | exact |
| `bunfig.toml` + `scripts/bun-server-only-stub.ts` (new) | config | n/a | none | none |
| `scripts/round-trip-verify.ts`, `content/recipes/README.md` (inbox path) | script | file-I/O | same file lines 36-39 | exact |
| `public/images/recipes/_inbox/*` (git rm) | asset | n/a | n/a | n/a |
| Tests (new): `image-cache`, `public-exposure`, `public-exif`, `robots-sitemap`, `dashboard-auth-checks`, `env`, `rate-limit-schema`, `server-only-guard` | test | n/a | `src/__tests__/lib/page-titles.test.ts` (source scan), `exifr-lite-real.test.ts` | role-match |
| Tests (extend): `next-config`, `images-auth`, `placeholder-svg`, `photo-queries`, `page-titles`, `auth-config`, `auth-hooks`, `collection-actions`, `dashboard-actions`, `photos-upload-validation` | test | n/a | themselves | exact |

## Pattern Assignments

### `next.config.ts` (config, request-response)

**Analog:** same file. Add `async headers()` as a sibling of `redirects()`. Keep `images.unoptimized`, `poweredByHeader: false`, `cacheComponents`.

Existing sibling pattern (lines 21-37):
```ts
async redirects() {
  return [
    { source: "/blog", destination: "/", permanent: true },
    ...
  ];
},
```
Add (from RESEARCH, static CSP, no nonce):
```ts
async headers() {
  return [{ source: "/:path*", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
    { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
    { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
  ]}];
}
```
No HSTS, no report endpoint. `unsafe-eval` only when `NODE_ENV === "development"`.
**Test analog:** `src/__tests__/lib/next-config.test.ts` (`// @vitest-environment node`, `import nextConfig from '../../../next.config'`, `describe` blocks per requirement). Add `await nextConfig.headers!()` assertions plus `existsSync('src/proxy.ts') === false`.

---

### `src/app/api/images/[...path]/route.ts` (route, request-response)

**Analog:** same file.

Current single-header block to replace (lines 141-155 of the file):
```ts
const cacheControl =
  size === "original"
    ? "public, max-age=86400, s-maxage=604800"
    : "public, max-age=31536000, s-maxage=31536000, immutable";
return new NextResponse(fileBuffer, { status: 200, headers: {
  "Content-Type": contentType,
  "Cache-Control": cacheControl,
  "CDN-Cache-Control": cacheControl,
  "Content-Length": fileBuffer.length.toString(),
}});
```
Change: pick headers from `photo.published` (not the session). Spread `PUBLIC_IMAGE_HEADERS` or `AUTH_IMAGE_HEADERS` from `@/lib/image-cache`. Add `{ headers: NO_STORE_HEADERS }` to the `NextResponse.json` 400/401/404/502 returns and to both `NextResponse.redirect(...)` 307 branches (redirect returns need `res.headers.set("Cache-Control","no-store")`). Also update the stale doc comment (lines 12-17).

Auth gate to keep intact (lines 60-80): `const requiresAuth = !photo.published; if (requiresAuth) { const session = await getActiveSession(); if (!session) return 401 }`.

**Test analog:** `src/__tests__/api/images-auth.test.ts` (mocks `@/lib/auth`, `@/lib/images` with `resolveImageKey`/`getS3Client`, `../mocks/prisma`, calls `GET(makeRequest(id), { params: Promise.resolve({ path: [id] }) })`).

---

### `src/lib/image-cache.ts` (utility, pure constants)

**Analog:** `src/lib/upload-constants.ts` (pure, no directive, no `server-only`, imported by tests). Do NOT add `server-only`. Contents per RESEARCH:
```ts
export const PUBLIC_IMAGE_HEADERS = { "Cache-Control": "public, max-age=300", "Vercel-CDN-Cache-Control": "public, max-age=3300" } as const;
export const AUTH_IMAGE_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } as const;
export const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
```

### `src/app/api/images/placeholder/[id]/route.ts`

Existing headers at lines 17-20: `"X-Content-Type-Options": "nosniff"`, sandbox `"Content-Security-Policy"`, `"Cache-Control": "public, max-age=31536000, immutable"`. Replace the Cache-Control line with `...PUBLIC_IMAGE_HEADERS`, add `"X-Robots-Tag": "noindex"`. Keep the other two. Extend `placeholder-svg.test.ts`.

---

### `src/lib/photo-queries.ts` + `src/lib/public-photo.ts` (service, CRUD)

**Analog:** `src/lib/photo-queries.ts`. Current problem excerpt (lines 42-52):
```ts
include: { photos: { include: { photo: true }, orderBy: { sortOrder: "asc" }, take: FEATURED_MAX } }
...
return collection.photos.map((cp) => cp.photo);
```
Change to relation filter + minimal select:
```ts
photos: {
  where: { photo: { published: true } },
  orderBy: { sortOrder: "asc" },
  take: FEATURED_MAX,
  select: { photo: { select: { id: true } } },
},
```
`getUncollectedPhotos` (no `published`, used by dashboard `albums/[id]/page.tsx` which needs `uploadedById`): keep as-is; add `getPublicUncollectedPhotos()` with `where: { published: true, collections: { none: { collection: { kind: COLLECTION_KIND.ALBUM } } } }, select: { id: true }`.
`PublicPhoto = { id: string }` lives in `src/lib/public-photo.ts` (pure, client-safe, no `server-only`).
Album mapper to slim down (`photos/[album]/page.tsx` lines 55-65): currently maps `id, title, caption, thumbnailPath, originalPath, width, height, takenAt`. Reduce to `{ id }` (plus `caption` only if rendered). Counts: `_count: { select: { photos: { where: { photo: { published: true } } } } }`. Cover only when `coverPhoto.published`, else first published. D-15: `/photos` still lists albums with 0 published photos (count "0 photos", no-cover placeholder); inside an album with none, keep "This album is empty." and show no count line.
**Test analog:** `src/__tests__/lib/photo-queries.test.ts` (extend; uses `../mocks/prisma`).

---

### `src/app/sitemap.ts` / `src/app/robots.ts`

**Analog:** same files. Sitemap lines 48-51 replace `where: { kind: "album" }` with:
```ts
where: { kind: "album", photos: { some: { photo: { published: true } } } },
```
keep the surrounding `try { ... } catch { /* DB not available during build */ }`.
Robots (currently `rules: { userAgent:"*", allow:"/", disallow:["/dashboard","/admin","/api/"] }`) becomes:
```ts
rules: [{ userAgent: "*", allow: ["/", "/api/images/"], disallow: ["/dashboard", "/admin", "/api/", "/api/images/placeholder/"] }],
```
Keep the `sitemap:` line unchanged. New test `robots-sitemap.test.ts` imports both defaults; mock prisma via `../mocks/prisma`.

---

### noindex layouts and titles (SEC-07)

**Analog for metadata export:** `src/app/layout.tsx:6-9` (title template `"%s | The Hudson Family"`). Add to `src/app/(auth)/layout.tsx` (server component, currently no metadata) and `src/app/(dashboard)/layout.tsx`:
```ts
import type { Metadata } from "next";
export const metadata: Metadata = { robots: { index: false, follow: false } };
```
`my-menu/page.tsx`: add `robots` to its existing `metadata`, title `"My Menu"`.
Titles: `photos/[album]/page.tsx:32` `title: \`${title} | Photos\`` -> `title`; `recipes/[slug]/page.tsx:41` -> `title: frontmatter.title`. `/photos` page title `Photos`.
**Test:** update `src/__tests__/lib/page-titles.test.ts`: line asserting `'Dads Trips To Japan | Photos'` -> `'Dads Trips To Japan'`; keep the `SITE_SUFFIX` regex scan via `routeFiles(APP_DIR)` and extend it to reject any ` | ` suffix in child titles.

---

### Server actions + zod (AUTHZ-07)

**Analog:** `src/lib/collection-actions.ts` (header/imports lines 1-17, every action starts with `requireRole(EDIT_ROLES)`, returns `actionOk()`/`actionError(code)`).
```ts
"use server";
import { requireRole } from "@/lib/session";
import { actionOk, actionError } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";
const EDIT_ROLES = ["owner", "admin", "member"];
```
Pattern to add: call `requireRole` first (auth before validation), then `const parsed = schema.safeParse(input); if (!parsed.success) return actionError("INVALID_INPUT");`. Replace thrown Prisma P2025/P2002 with `NOT_FOUND`/`SLUG_TAKEN`; empty-slug -> `TITLE_REQUIRED`; over-length -> `FIELD_TOO_LONG`. `deleteInvite` currently returns void; change to `ActionResult`.
**Schemas:** `src/lib/schemas.ts` already imports `z` from `zod` and `INVITE_EMAIL_ERROR` from action-result; add `idSchema = z.string().min(1).max(64)`, title/caption/description caps, `uploadFieldsSchema` in the same file. Existing style: `z.string().trim().min(1, "Title is required")`, `memberRoleSchema = z.enum(["member","admin"])`.
**Codes:** `src/lib/action-result.ts` `ACTION_ERROR_CODES` add `FIELD_TOO_LONG`, `SLUG_TAKEN`; `ACTION_ERROR_COPY` (currently has an explicit comment that NOT_FOUND/INVALID_INPUT have no entry; remove/update that comment) add exact UI-SPEC copy:
- INVALID_INPUT: "That didn't look right. Refresh the page and try again."
- NOT_FOUND: "That item no longer exists. Refresh the page and try again."
- FIELD_TOO_LONG: "That text is too long. Shorten it and try again."
- SLUG_TAKEN: "An album with that name already exists. Try a different title."
Client call sites: `toast.error(actionErrorMessage(result.error, "Something went wrong. Try again."))`. `getMenuRecipes` INVALID_INPUT: silent empty menu.
**Tests:** extend `action-result.test.ts`, `collection-actions.test.ts`, `dashboard-actions.test.ts`, `schemas.test.ts`.

---

### `src/app/api/photos/route.ts` (upload field parsing)

**Analog:** same file lines 116-121 (the `as File | null` / `as string | null` casts). Replace with a zod parse of field *types* right after the `request.formData()` try/catch (lines 105-113) and before the `if (collectionId)` lookup; on failure return `NextResponse.json({ error: UPLOAD_COPY.invalidFields, code: "invalid_fields" }, { status: 400 })`. Keep the documented check order (401 -> 403 -> 404/403 -> 409 -> body). Add `invalidFields: "Couldn't upload this photo. Check its details, then try again."` to `UPLOAD_COPY` in `src/lib/upload-constants.ts` (same `as const` object, lines 17-26). Extend `photos-upload-validation.test.ts` with a `File` supplied in a string field.

---

### Dashboard page role checks (AUTHZ-07)

**Analog:** `src/app/(dashboard)/dashboard/members/page.tsx:1-14`:
```ts
import { requireRole } from "@/lib/session";
import { connection } from "next/server";
export default async function MembersPage() {
  await connection();
  ...requireRole(["owner"]) before prisma
```
Apply to `dashboard/page.tsx` (currently `await connection(); await Promise.all([prisma.photo.count(), ...])` with no check) and `photos/albums/new/page.tsx`: first statement `await requireRole(["owner","admin","member"]);`. `requireRole` is at `src/lib/session.ts:54-63` (`redirect("/")` on disallowed role). New test `dashboard-auth-checks.test.ts`: source-scan analog `page-titles.test.ts` `routeFiles()` walker; assert `requireRole(`/`requireSession(` index precedes first `prisma.` in every `(dashboard)/**/page.tsx`.

---

### `src/lib/auth.ts` + `src/lib/auth-hooks.ts` (config / utility)

**Analog:** same files. `auth.ts` `databaseHooks` (lines ~63-85) uses thin lambdas delegating to pure functions in `auth-hooks.ts` (`before: (user, ctx) => inviteGateBefore(user, ctx as HookCtx)`). Add:
```ts
account: { create: { before: stripOAuthTokens }, update: { before: stripOAuthTokens } },
```
and top-level `rateLimit: { storage: "database", customRules: { "/get-session": false } }`. Add `import "server-only";` as first import. `auth-hooks.ts` header comment says "Do not import @/lib/auth here"; add the pure fn (no `server-only` conflict since it already imports `@/lib/prisma`):
```ts
export const NULL_OAUTH_TOKENS = { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null } as const;
export async function stripOAuthTokens() { return { data: { ...NULL_OAUTH_TOKENS } }; }
```
Do not break the existing `session.create.after: async (session) => { await ownerPromoteOnSession(session); }` hook or the `hooks.before` middleware. Tests: extend `auth-hooks.test.ts`, `auth-config.test.ts`; `auth-oauth-proxy.test.ts`/`auth-origins.test.ts` reference "proxy" in OAuth-proxy sense, not `src/proxy.ts` (verify with grep before deleting; none expected to need edits).

---

### Prisma `RateLimit` model + migration

**Analog:** `prisma/migrations/20261211120000_cover_photo_fk_upload_index/` (hand-authored, owner-applied). Add to `schema.prisma` (RESEARCH):
```prisma
model RateLimit {
  id          String @id
  key         String @unique
  count       Int
  lastRequest BigInt
  @@map("rateLimit")
}
```
Migration SQL per RESEARCH (`CREATE TABLE "rateLimit"` + unique index `"rateLimit_key_key"`). Claude never runs migrate; owner applies BEFORE the `auth.ts` change reaches any deployed environment (shared Neon DB).

---

### `src/lib/env.ts` + `src/instrumentation.ts` (utility / config)

**Analog for env.ts:** `src/lib/auth-origins.ts` (pure function taking `process.env` so tests pass a fabricated object; test `auth-origins.test.ts`). zod-based `parseServerEnv(env): { ok: boolean; missing: string[] }`, names only, never values; `validateServerEnv` throws on `VERCEL_ENV` production/preview, warns otherwise. No analog for `instrumentation.ts`: use RESEARCH snippet (`NEXT_RUNTIME === "nodejs"`, skip when `NEXT_PHASE === "phase-production-build"`, dynamic `import("@/lib/env")`). Never validate `DIRECT_DATABASE_URL`; never validate at module top level.

---

### `server-only` plumbing

Add `import "server-only";` to `src/lib/prisma.ts` (top; file begins with `import { PrismaClient } from "../../generated/prisma/client";`), `src/lib/images.ts`, `src/lib/auth.ts`, optionally `session.ts`, `auth-hooks.ts`, `env.ts`. Never add to `auth-client.ts`, `schemas.ts`, `action-result.ts`, `upload-constants.ts`, `image-cache.ts`, `public-photo.ts` (client-imported or pure).
**Vitest analog:** `vitest.config.ts` duplicates `'@'` in both `test.alias` and `resolve.alias`; add the same entry to both:
```ts
'server-only': path.resolve(__dirname, './src/__tests__/mocks/server-only.ts'),
```
with `server-only.ts` = `export {};` (sits beside `mocks/prisma.ts`). This must land before any `import "server-only"`.
**Bun scripts:** no analog; use RESEARCH `bunfig.toml` `preload = ["./scripts/bun-server-only-stub.ts"]` and the `plugin({...b.module("server-only", ...)})` stub.

---

### `scripts/round-trip-verify.ts` + `content/recipes/README.md`

**Analog:** same file lines 36-39:
```ts
const SAMPLE_IMAGE = new URL("../public/images/recipes/_inbox/IMG_2716.jpeg", import.meta.url);
```
Change to `../public/images/recipes/_pages/p23-fruit-beverages.jpeg` (tracked, EXIF-free), add `existsSync` guard with `console.error` + `process.exit(1)` naming the path. README lines ~40 and ~66: inbox workflow -> `recipes-inbox/`. Owner adds `/recipes-inbox/` to `.gitignore` first; Claude then moves files and `git rm`s exact tracked paths (never `git add -A`).

---

### `src/__tests__/lib/public-exif.test.ts` (new test, file-I/O)

**Analog:** `src/__tests__/lib/exifr-lite-real.test.ts` (`// @vitest-environment node`, real exifr on real bytes). Use the full build `import exifr from "exifr"` (not lite), walk `public/` for image extensions, assert no keys matching `/^(Make|Model|latitude|longitude|GPS.*|DateTimeOriginal|CreateDate|Software|LensModel)$/i`.

---

### Login/signup/forgot 429 handling

**Analog:** `src/app/(auth)/auth-alert.tsx` (`<AuthAlert message=... />`, `role="alert"`, tokens `bg-destructive/10 border border-destructive/25 text-destructive`). Detect `status === 429` (not message text); copy "Too many attempts. Wait a moment, then try again."; replaces the inline "Sign in failed"/"Sign up failed" line; placed where the 41 refusal alert goes.

## Shared Patterns

### Typed action results (41 D-19)
**Source:** `src/lib/action-result.ts` (`actionOk`, `actionError`, `ActionResult`, `actionErrorMessage`)
**Apply to:** every server action, `invite/validate` route, signup action.

### Auth-first ordering
**Source:** `src/lib/session.ts:54-63` `requireRole` and `collection-actions.ts` (`requireRole` is the first statement). Validate input only after auth.

### Never log raw errors
**Source:** `src/lib/error-summary.ts` (`errorSummary()` / `errorCode()`). Note the image route currently does `console.error("[images] R2 GetObject failed:", err)`; switch to `errorSummary(err)` if touched.

### Pure, client-safe constants modules
**Source:** `src/lib/upload-constants.ts`, `src/lib/action-result.ts` (no directive, no `server-only`). Apply to `image-cache.ts`, `public-photo.ts`, new schemas.

### Test style
`// @vitest-environment node` for fs/config/route tests; `import '../mocks/prisma'` + `prismaMock`; `vi.mock('@/lib/auth' ...)`, `vi.mock('@/lib/images' ...)` as in `images-auth.test.ts`. Source-scan tests use the `routeFiles()` walker in `page-titles.test.ts`.

### Theme tokens only
Error alerts use `bg-destructive/10 border border-destructive/25 text-destructive`; no raw Tailwind colors or gradients (`no-raw-colors`, `no-gradients` tests).

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `src/instrumentation.ts` | config | event-driven | No existing Next instrumentation hook; use RESEARCH snippet |
| `bunfig.toml`, `scripts/bun-server-only-stub.ts` | config | n/a | No existing Bun preload/config; use RESEARCH snippet |
| Report-Only CSP array | config | n/a | No existing CSP in tree except the dormant `src/proxy.ts` (being deleted) and the placeholder route's sandbox CSP; use RESEARCH directives |

## Metadata

**Analog search scope:** `src/lib`, `src/app` (api, public, auth, dashboard), `src/__tests__`, `scripts`, `prisma/migrations`, root configs
**Files scanned:** ~30 read or grepped
**Pattern extraction date:** 2026-12-11
