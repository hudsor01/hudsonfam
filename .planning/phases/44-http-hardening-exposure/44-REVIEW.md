---
phase: 44-http-hardening-exposure
reviewed: 2026-12-12T22:10:00Z
depth: standard
files_reviewed: 56
files_reviewed_list:
  - bunfig.toml
  - next.config.ts
  - prisma/migrations/20261211180000_add_rate_limit/migration.sql
  - prisma/schema.prisma
  - scripts/bun-server-only-stub.ts
  - scripts/round-trip-verify.ts
  - src/app/(auth)/forgot/page.tsx
  - src/app/(auth)/layout.tsx
  - src/app/(auth)/login/page.tsx
  - src/app/(auth)/signup/actions.ts
  - src/app/(auth)/signup/signup-form.tsx
  - src/app/(dashboard)/dashboard/members/invite-form.tsx
  - src/app/(dashboard)/dashboard/members/member-actions.tsx
  - src/app/(dashboard)/dashboard/memorial/media/photo-library-picker.tsx
  - src/app/(dashboard)/dashboard/page.tsx
  - src/app/(dashboard)/dashboard/photos/albums/[id]/delete-collection-button.tsx
  - src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx
  - src/app/(dashboard)/dashboard/photos/albums/new/page.tsx
  - src/app/(dashboard)/dashboard/photos/featured/page.tsx
  - src/app/(dashboard)/dashboard/photos/photo-actions.tsx
  - src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts
  - src/app/(dashboard)/layout.tsx
  - src/app/(public)/my-menu/actions.ts
  - src/app/(public)/my-menu/page.tsx
  - src/app/(public)/photos/[album]/page.tsx
  - src/app/(public)/photos/page.tsx
  - src/app/(public)/recipes/[slug]/page.tsx
  - src/app/(public)/richard-hudson-sr/page.tsx
  - src/app/api/images/[...path]/route.ts
  - src/app/api/images/placeholder/[id]/route.ts
  - src/app/api/invite/validate/route.ts
  - src/app/api/photos/route.ts
  - src/app/robots.ts
  - src/app/sitemap.ts
  - src/components/dashboard/sortable-photo-grid.tsx
  - src/components/public/album-photo-grid.tsx
  - src/components/public/lightbox.tsx
  - src/components/public/photo-grid-preview.tsx
  - src/instrumentation.ts
  - src/lib/action-result.ts
  - src/lib/auth-errors.ts
  - src/lib/auth-hooks.ts
  - src/lib/auth.ts
  - src/lib/collection-actions.ts
  - src/lib/dashboard-actions.ts
  - src/lib/env.ts
  - src/lib/image-cache.ts
  - src/lib/images.ts
  - src/lib/photo-queries.ts
  - src/lib/prisma-errors.ts
  - src/lib/prisma.ts
  - src/lib/public-photo.ts
  - src/lib/schemas.ts
  - src/lib/session.ts
  - src/lib/upload-constants.ts
  - vitest.config.ts
findings:
  critical: 0
  warning: 6
  info: 7
  total: 13
status: issues_found
---

# Phase 44: Code Review Report

**Reviewed:** 2026-12-12T22:10:00Z
**Depth:** standard
**Files Reviewed:** 56
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

I reviewed the Phase 44 diff (`c5625ed..cff1a59`) for all 56 listed source files, and traced the key paths into Better Auth 1.7.29 and Next 16 internals:
- Better Auth: `rate-limiter/index.mjs`, `utils/ip.mjs` and `db/with-hooks.mjs`
- Next 16: `send-response.js` and `resolve-routes.js`

I also checked the production responses with read-only `curl` GETs and HEADs.

**Verified correct:**
- **Image cache headers.** Published photos send `public, max-age=300` with `Vercel-CDN-Cache-Control` (a live repeat request shows `x-vercel-cache: HIT`). Unpublished photos send `private, no-store` plus `noindex`, with no CDN header. Errors and redirects send `no-store`.
- **Public queries.** All of them filter `published: true` and give client components ids only.
- **Role checks.** Every dashboard `page.tsx` calls `requireRole` before its first query. In both action modules, `requireRole` runs before the zod parse.
- **Token stripping.** Better Auth merges `update.before` hook data (`{...actualData, ...result.data}`), so `stripOAuthTokens` nulls the tokens without dropping other fields.
- **Rate-limit storage.** The `rateLimit` table matches `getAuthTables()`. Better Auth converts the BigInt `lastRequest` with `Number()` and prunes expired rows itself. UAT confirmed that client IPs resolve per user, not as the shared `no-trusted-ip` bucket.
- **Placeholder CSP on Vercel.** The route's strict CSP survives the site-wide header (live check).

No blocker-level defects found. The main problems:
- the indexing setup points every URL at a host that 308-redirects
- the public album card can show a cover photo that is no longer in the album
- several error paths are lossy (an all-or-nothing menu, the forgot-password page always reporting success, a silent Google sign-in failure)

## Warnings

### WR-01: Sitemap, robots `Sitemap:` line and canonical URLs all point at the apex, which 308-redirects to `www`

**File:** `src/app/sitemap.ts:5`, `src/app/robots.ts:15`, `src/app/(public)/richard-hudson-sr/page.tsx:8,60,67`, `src/app/layout.tsx:11`
**Issue:** Production redirects `https://thehudsonfam.com/*` to `https://www.thehudsonfam.com/*` with a 308 (checked live for `/sitemap.xml` and `/api/images/placeholder/...`).
- The live sitemap served from `www` lists 1007 `<loc>` entries, all on the apex, and every one of them redirects.
- `robots.txt` on `www` names an apex sitemap URL that also redirects.
- The memorial page's `canonical` and `og:url`, and the root `metadataBase`, are apex URLs that redirect too.

Search engines treat redirecting sitemap entries as non-canonical ("Page with redirect"), and a canonical that redirects is a conflicting signal. That undercuts D-01, D-02 and D-03, which want albums, recipes and the memorial indexed through the sitemap.
**Fix:** Pick one canonical host and make the domain config and the code agree. The code, CLAUDE.md and the OAuth `PRODUCTION_URL` all assume the apex, so the recommended fix is to flip the Vercel domain redirect to `www -> apex` (Vercel project Settings, Domains). The alternative is one shared constant used by the sitemap, robots, `metadataBase` and the memorial page:
```ts
// src/lib/site.ts
export const SITE_URL = "https://thehudsonfam.com"; // must equal the Vercel primary domain
```
Then add a UAT probe that checks `curl -sI $SITE_URL/sitemap.xml` returns 200, not 308.

### WR-02: A public album card can show a cover photo that is no longer in the album

**File:** `src/lib/photo-queries.ts:95,114-116`
**Issue:** `getPublicAlbumCards` uses `coverPhoto` whenever that photo is published. It never checks that the photo is still a member of this album. Two paths leave `Collection.coverPhotoId` stale:
- `removePhotoFromCollection` (`src/lib/collection-actions.ts:146`)
- the COLL-01 exclusivity `deleteMany` in `addPhotoToCollection` (`collection-actions.ts:105-111`)

Neither clears `coverPhotoId`, and the FK only nulls it when the photo is deleted. The `/photos` page can then show album A with album B's photo as its cover. Album A can even show "0 photos" with a cover image, because `photoCount` is membership-based while the cover is not.
**Fix:** Clear the stale pointer at both write sites. A nested Prisma `where` cannot reference the parent album's id, so the query itself cannot cheaply check membership.
```ts
// removePhotoFromCollection, inside a $transaction with the delete
await tx.collection.updateMany({
  where: { id: collectionId, coverPhotoId: photoId },
  data: { coverPhotoId: null },
});

// addPhotoToCollection album branch, inside the existing tx before deleteMany
await tx.collection.updateMany({
  where: { kind: "album", id: { not: collectionId }, coverPhotoId: photoId },
  data: { coverPhotoId: null },
});
```
Then give the owner a one-off cleanup for existing rows (owner-applied, per the carried-forward data-change rule):
```sql
UPDATE "collection" c SET "coverPhotoId" = NULL
WHERE c."coverPhotoId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "collection_photo" cp
                  WHERE cp."collectionId" = c.id AND cp."photoId" = c."coverPhotoId");
```
Check the table and column names against `prisma/schema.prisma` `@@map` before running it.

### WR-03: The forgot-password page reports success for every non-429 failure

**File:** `src/app/(auth)/forgot/page.tsx:18-24`
**Issue:** The handler now reads `result.error`, but it treats every error other than 429 as success and shows "Check Your Email". Better Auth has no `sendResetPassword` configured (`src/lib/auth.ts:38-40`), so `/request-password-reset` returns a 400 ("Reset password isn't enabled"). Every user is therefore told an email is on its way when none can ever be sent. 5xx and network failures are also reported as success. Keeping the enumeration-safe copy for real "no such user" outcomes is right, but a server or config failure is not that outcome.
**Fix:** Keep the generic success copy only when there is no error. Show a fallback alert for any other non-429 error:
```ts
if (isRateLimitedError(result?.error)) { setAlert(AUTH_COPY.rateLimited); return; }
if (result?.error) { setAlert(AUTH_COPY.resetUnavailable /* new copy */); return; }
setSent(true);
```
If the page stays reachable before Phase 45 wires up email, consider hiding the `/forgot` link on `/login` until then.

### WR-04: `getMenuRecipes` turned graceful truncation into an all-or-nothing failure

**File:** `src/app/(public)/my-menu/actions.ts:30-33`, `src/lib/schemas.ts:65`
**Issue:** Before this phase, the action deduped the slugs and kept the first 200. Now `menuSlugsSchema` (`max(500)`, each slug `min(1).max(200)`) rejects the whole array when there are more than 500 entries or a single entry is malformed, and the action returns `[]`. Two facts make this reachable:
- `src/components/public/menu-provider.tsx` puts no cap on the number of saved items.
- Its localStorage validation does not enforce the 200-char slug bound.

When it triggers, the printed menu silently loses every recipe's ingredients and instructions (`menu-client.tsx:25-31` sets `details` to `[]`).
**Fix:** Validate the elements, not the whole list, and keep the cap:
```ts
if (!Array.isArray(slugs)) return [];
const unique = Array.from(new Set(slugs.filter((s): s is string =>
  typeof s === "string" && s.length > 0 && s.length <= 200))).slice(0, 200);
```
Alternatively, make the schema tolerant with `z.array(z.unknown()).max(5000)` and then filter.

### WR-05: An album's description cannot be cleared from the edit form

**File:** `src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx:55`
**Issue:** The form sends `description: values.description || undefined`. When a user empties the description, the action receives `undefined`, and `updateCollection` (`src/lib/collection-actions.ts:324-326`) treats `undefined` as "do not touch". The old description stays, but the form toasts "Collection updated". The server already handles `""` correctly (it becomes `null`), so this bug is only on the client. It predates the phase, but this phase rewrote the server-side validation path and left the client unchanged.
**Fix:** In edit mode, send the empty string so the server nulls it:
```ts
description: initial ? values.description : values.description || undefined,
```

### WR-06: A Google sign-in failure on `/login` other than 429 gives no feedback

**File:** `src/app/(auth)/login/page.tsx:29-39`
**Issue:** `handleGoogleSignIn` clears the alert and then only handles 429. Any other `result.error` leaves the user on an unchanged page with no message: a 5xx, a network failure, or a 403 from `guardAuthPaths` or the oAuthProxy guard. The signup form handles the same case with `SIGN_UP_FAILED` (`signup-form.tsx:86-89`), so the two forms are inconsistent.
**Fix:**
```ts
if (isRateLimitedError(result?.error)) setAlert(AUTH_COPY.rateLimited);
else if (result?.error) setAlert(getAuthErrorMessage(result.error.code ?? ""));
```

## Info

### IN-01: The placeholder's strict CSP is dropped under `next start` / `next dev`

**File:** `src/app/api/images/placeholder/[id]/route.ts:22-23`, `next.config.ts:77`
**Issue:** Self-hosted Next applies the config headers to `res` first (`resolve-routes.js:576-596`). `send-response.js:61-63` then skips any handler header that is already present. Locally, the route's `default-src 'none'; ...; sandbox` CSP is therefore replaced by the site-wide `frame-ancestors 'none'`, and the SVG loses its sandbox. On Vercel the route's own value wins (verified live), so production is unaffected. Local manual testing does not reflect production, though.
**Fix:** Exclude the placeholder path from the site-wide CSP entry with a `source` that skips `/api/images/placeholder/:id`. Alternatively, document that only Vercel is supported.

### IN-02: `REQUIRED_SERVER_ENV` duplicates the schema keys and can drift

**File:** `src/lib/env.ts:10-19,23-34`
**Issue:** The list is maintained by hand next to `SERVER_ENV_SCHEMA`, and only tests use it. If someone adds a required key to the schema but not to the list (or the reverse), the tests still pass while the two disagree.
**Fix:** Derive the list from the schema: `Object.entries(SERVER_ENV_SCHEMA.shape).filter(([, s]) => !s.safeParse(undefined).success).map(([k]) => k)`.

### IN-03: `BETTER_AUTH_SECRET` only needs to be non-empty

**File:** `src/lib/env.ts:25`
**Issue:** `required` is `min(1)`, so a weak or placeholder secret passes the boot validation that exists to catch misconfigured scopes.
**Fix:** `BETTER_AUTH_SECRET: z.string().trim().min(32)`.

### IN-04: A long filename rejects the whole upload

**File:** `src/lib/schemas.ts:61`, `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx:225`
**Issue:** The upload form sends the file's base name as `title`, and the route rejects any title over 255 code units with the generic `invalid_fields` copy. The user can't edit that field, so they can't fix it.
**Fix:** Truncate on the client: `body.append("title", baseName(entry.file.name).slice(0, TEXT_LIMITS.title))`.

### IN-05: The upload route's comments contradict the new check order

**File:** `src/app/api/photos/route.ts:97-101` vs `131-133`
**Issue:** The comment at lines 97-101 says every check that reads the body runs after the collection checks. The new zod field parse reads the body and runs before them, as lines 69-71 and 131-133 say.
**Fix:** Update lines 97-101 to list the file presence check and the text-field parse as exceptions.

### IN-06: `photoIdListSchema.max(2000)` quietly blocks reordering large albums

**File:** `src/lib/schemas.ts:43`, `src/lib/collection-actions.ts:163-164`
**Issue:** Reordering an album with more than 2000 photos returns `INVALID_INPUT`, which shows "That didn't look right. Refresh the page", and refreshing doesn't help.
**Fix:** Raise the bound or return a dedicated code. At minimum, document the limit.

### IN-07: The invite-finalize hook logs the raw error

**File:** `src/lib/auth-hooks.ts:285`
**Issue:** `console.error("[auth] invite finalize failed", err)` logs the whole Prisma error object, which can include the query and parameters. The project convention, followed elsewhere in this phase (`dashboard-actions.ts:138`), is `errorSummary(err)`.
**Fix:** `console.error("[auth] invite finalize failed", errorSummary(err));`

---

_Reviewed: 2026-12-12T22:10:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
