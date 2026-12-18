# Phase 47: Correctness & Data Integrity - Pattern Map

**Mapped:** 2026-12-14
**Files analyzed:** 48 (new + modified, source/config/test)
**Analogs found:** 41 exact or role-match / 48 (7 have no codebase analog, use RESEARCH.md)

Line numbers refer to the working tree on `phase/47-correctness-data-integrity` at 255606f. Where a file is MODIFIED, the "analog" is the file itself (the excerpt is the code being changed) unless noted.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `prisma/schema.prisma` (M) | model | CRUD | itself (Collection.coverPhoto FK block, lines 42-45) | exact |
| `prisma/migrations/<A enums>/migration.sql` (N) | migration | batch | `20261211120000_cover_photo_fk_upload_index/migration.sql` | role-match |
| `prisma/migrations/<B user_fks>/migration.sql` (N) | migration | batch | same | exact |
| `prisma/migrations/<C photo_soft_delete>/migration.sql` (N) | migration | batch | `20261211180000_add_rate_limit/migration.sql` | role-match |
| `prisma/migrations/<D seed_surfaces>/migration.sql` (N) | migration | batch | none (no seed migration exists) | no analog |
| `src/lib/site.ts` (N) | utility | transform | `src/lib/featured.ts` (plain constants, no directive) | role-match |
| `src/lib/cache-tags.ts` (N) | utility | transform | `src/lib/featured.ts` | exact |
| `src/lib/soft-delete.ts` (N) | utility | transform | `src/lib/featured.ts` + `PUBLISHED_PHOTO` const in `photo-queries.ts:19` | role-match |
| `src/lib/slug.ts` (N) | utility | transform | `slugify` in `collection-actions.ts:38-44` | exact |
| `src/lib/trash.ts` (N, server-only) | service | CRUD + file-I/O | `deletePhoto` in `dashboard-actions.ts:111-147` + `deleteImageFiles` in `images.ts:247` | role-match |
| `src/lib/trash-actions.ts` (N) | controller (server action) | request-response | `src/lib/dashboard-actions.ts` (`deletePhoto`, `deleteInvite`) | exact |
| `src/lib/dashboard-actions.ts` (M: `deletePhoto` -> soft delete) | controller | CRUD | itself | exact |
| `src/lib/collection-actions.ts` (M: sortOrder, slug, tags, trashed rejects) | controller | CRUD | itself | exact |
| `src/lib/action-result.ts` (M: `SLUG_RESERVED`) | utility | transform | itself (`SLUG_TAKEN` entries, lines 20, 53) | exact |
| `src/lib/photo-queries.ts` (M: `'use cache: remote'` + deletedAt) | service | CRUD (read) | itself | exact |
| `src/lib/public-photo.ts` / `src/lib/featured.ts` (M, if cached) | utility | transform | themselves | exact |
| `src/lib/prisma.ts` (M: Pool + `attachDatabasePool`) | config | request-response | itself (lines 21-43) | exact |
| `src/lib/env.ts` (M: `CRON_SECRET`) | config | transform | itself (`SERVER_ENV_SCHEMA`, lines 13-38) | exact |
| `src/lib/form-utils.tsx` (M: `onSubmit`, error-message helper) | utility | transform | itself | exact |
| `src/app/api/cron/purge-trash/route.ts` (N) | route | batch | `src/app/api/images/[...path]/route.ts` (route-handler shape, `NO_STORE_HEADERS`) + RESEARCH cron snippet | role-match |
| `src/app/api/images/[...path]/route.ts` (M: trashed gate) | route | streaming | itself | exact |
| `src/app/api/photos/route.ts` (M: `max+1`, `revalidateTag`, featured count) | route | file-I/O + CRUD | itself (lines 208-218) | exact |
| `src/app/(dashboard)/dashboard/photos/page.tsx` (M: pagination, Trash link) | component (RSC page) | CRUD (read) | itself | exact |
| `src/app/(dashboard)/dashboard/photos/photo-actions.tsx` (M: Move to Trash copy) | component (client) | request-response | itself | exact |
| `src/app/(dashboard)/dashboard/photos/trash/page.tsx` (N) | component (RSC page) | CRUD (read) | `photos/featured/page.tsx` (owner-only gate + breadcrumbs + empty state) and `photos/page.tsx` (grid) | role-match |
| `src/app/(dashboard)/dashboard/photos/trash/trash-grid.tsx` (N) | component (client) | request-response | `photos/photo-actions.tsx` (AlertDialog + action result) + `sortable-photo-grid.tsx` (card markup) | role-match |
| `src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx` (M) | component (client form) | request-response | itself | exact |
| `src/components/dashboard/sortable-photo-grid.tsx` (M: prop sync) | component (client) | event-driven | itself | exact |
| `src/components/dashboard/dashboard-pagination.tsx` (N) | component | transform | `src/components/ui/pagination.tsx` (primitive) | role-match |
| `src/components/ui/pagination.tsx` / `badge.tsx` / `input.tsx` (M) | component | transform | themselves | exact |
| `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/layout.tsx`, `src/app/(public)/richard-hudson-sr/page.tsx` (M) | config | transform | themselves (hard-coded apex sites) | exact |
| Dashboard readers: `dashboard/page.tsx`, `photos/featured/page.tsx`, `memorial/page.tsx`, `memorial/media/page.tsx`, `albums/page.tsx`, `albums/[id]/page.tsx` (M) | component (RSC page) | CRUD (read) | `photos/page.tsx` | role-match |
| `vercel.json` (N) | config | batch | none | no analog |
| `.github/workflows/backup.yml` (N) | config | batch | `.github/workflows/ci.yml` | role-match |
| `docs/backup-restore-runbook.md` (N) | docs | n/a | `docs/` has only email-templates and notes | no analog |
| `scripts/fix-photo-data.ts`, `scripts/verify-db-state.ts`, `prisma/seed-content.ts` (D), `package.json` (M) | script/config | batch | n/a (deletions) | n/a |
| `src/__tests__/mocks/prisma.ts` (M) | test | n/a | itself | exact |
| `src/__tests__/lib/schema-integrity.test.ts` (N), `backup-workflow.test.ts` (N), `scripts-guard.test.ts` (N), `soft-delete-filters.test.ts` (N), `site-url.test.ts` (N), `cache-tags.test.ts` (N), `prisma-pool.test.ts` (N) | test | static source scan | `src/__tests__/lib/cover-photo-fk.test.ts`, `package-hygiene.test.ts` | exact |
| `src/__tests__/lib/slug.test.ts`, `trash-actions.test.ts` (N) | test | unit | `src/__tests__/lib/collection-actions.test.ts` | exact |
| `src/__tests__/api/cron-purge-trash.test.ts` (N) | test | unit | `src/__tests__/api/images-auth.test.ts` | exact |
| `src/__tests__/api/images-auth.test.ts`, `collection-actions.test.ts`, `dashboard-actions.test.ts`, `production-bugs.test.ts`, `prod-readiness.test.ts`, `cover-photo-fk.test.ts`, `photo-actions.test.tsx`, `collection-form.test.tsx`, `robots-sitemap.test.ts` (M) | test | unit | themselves | exact |

## Pattern Assignments

### `src/lib/trash-actions.ts` (server action, request-response)

**Analog:** `src/lib/dashboard-actions.ts` (and `collection-actions.ts` for `updateTag` placement)

**Imports pattern** (`dashboard-actions.ts` lines 1-17; swap `revalidatePath` for `updateTag`/`revalidatePath`):
```typescript
"use server";

import { requireRole } from "@/lib/session";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { actionOk, actionError } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/schemas";
import { prismaErrorCode } from "@/lib/prisma-errors";
```
Add: `import { updateTag } from "next/cache"; import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";`

**Core pattern** (requireRole first, zod second, return codes; `dashboard-actions.ts` 92-109, owner-only form):
```typescript
export async function unbanUser(userId: string): Promise<ActionResult> {
  const session = await requireRole(["owner"]);
  if (!idSchema.safeParse(userId).success) return actionError("INVALID_INPUT");
  ...
  try {
    await prisma.user.update({ where: { id: userId }, data: { ... } });
  } catch (err) {
    if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
    throw err;
  }
  revalidatePath("/dashboard/members");
  return actionOk();
}
```
For `restorePhoto`: `updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, deletedById: null } })`, `count === 0` -> `NOT_FOUND`. Call `updateTag(PUBLIC_PHOTOS_TAG)` inline in this "use server" module (never from a shared helper that route handlers also call). `purgePhoto` and `emptyTrash` delegate to `src/lib/trash.ts`; `emptyTrash` returns `actionOk({ purged, remaining })` (UI-SPEC partial-failure toast reads `remaining`).

---

### `src/lib/dashboard-actions.ts` `deletePhoto` -> soft delete (server action, CRUD)

**Analog:** itself, lines 111-147 (being replaced)

**Current code to replace**:
```typescript
export async function deletePhoto(id: string): Promise<ActionResult> {
  await requireRole(["owner", "admin"]);
  if (!idSchema.safeParse(id).success) return actionError("INVALID_INPUT");
  const photo = await prisma.photo.findUnique({ where: { id }, select: { originalPath: true, thumbnailPath: true } });
  if (!photo) return actionError("NOT_FOUND");
  try { await prisma.photo.delete({ where: { id } }); } catch (err) { ... P2025 -> NOT_FOUND }
  if (photo.originalPath) { try { await deleteImageFiles(id, photo.originalPath); } catch (err) { console.error(...) } }
  revalidatePath("/dashboard/photos");
  revalidatePath("/photos");
  return actionOk();
}
```
Target shape: keep line 112-113, replace the rest with `const session = await requireRole(...)`, `updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), deletedById: session.user.id } })`, `count === 0` -> `NOT_FOUND`, no R2 call, then `updateTag(PUBLIC_PHOTOS_TAG)` plus the two existing `revalidatePath` calls. Remove the now-unused `deleteImageFiles`/`errorSummary` imports (lines 5-6) if nothing else uses them. `canDeletePhoto` stays owner/admin (RESEARCH flag; CONTEXT D-08 already corrected).

---

### `src/lib/trash.ts` (server-only service, CRUD + file-I/O)

**Analog:** `deletePhoto` (above) for the DB-then-R2 order and logging; `src/lib/images.ts:247-270` for the helper it calls.

**Imports pattern** (`src/lib/prisma.ts` line 1 and `dashboard-actions.ts` 5-6):
```typescript
import "server-only";
import prisma from "@/lib/prisma";
import { deleteImageFiles } from "@/lib/images";
import { errorSummary } from "@/lib/error-summary";
```

**Error handling pattern** (best-effort R2 cleanup after the DB commit, `dashboard-actions.ts` 131-142):
```typescript
if (photo.originalPath) {
  try {
    await deleteImageFiles(id, photo.originalPath);
  } catch (err) {
    console.error("deletePhoto: R2 cleanup failed (orphans)", { id, originalPath: photo.originalPath }, errorSummary(err));
  }
}
```
Adapt: log `{ id }` only (RESEARCH: never include keys), count `failed`, never throw. Core loop is RESEARCH "Safe purge core" (guarded `deleteMany({ where: { id, deletedAt: { not: null } } })` first, R2 only when `count === 1`).

---

### `src/app/api/cron/purge-trash/route.ts` (route, batch)

**Analog:** `src/app/api/images/[...path]/route.ts` (route-handler conventions) with the RESEARCH cron snippet (lines 502-513 of RESEARCH) as the auth core.

**Imports/headers pattern** (images route lines 1-12):
```typescript
import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/image-cache";
import { errorSummary } from "@/lib/error-summary";
```
**Error response shape** (images route 77-82):
```typescript
return NextResponse.json({ error: "Photo not found" }, { status: 404, headers: NO_STORE_HEADERS });
```
Reuse `NO_STORE_HEADERS` for the 401 and the JSON result. Read `request.headers` (keeps handler dynamic under Cache Components); no `export const dynamic`. Hash both sides then `timingSafeEqual`; `!!secret` fail-closed. Return counts only. Test analog: `src/__tests__/api/images-auth.test.ts` lines 1-52 (mock `@/lib/images`, `../mocks/prisma`, call `GET` with a fabricated request).

---

### `src/app/api/images/[...path]/route.ts` (route, streaming) - trashed gate

**Analog:** itself, lines 71-103 and 159-165.

**Current lookup + auth gate** (extend, do not restructure):
```typescript
const photo = await prisma.photo.findUnique({
  where: { id: photoId },
  select: { id: true, published: true, originalPath: true },   // add deletedAt: true
});
if (!photo) { return NextResponse.json({ error: "Photo not found" }, { status: 404, headers: NO_STORE_HEADERS }); }
const requiresAuth = !photo.published;
if (requiresAuth) {
  const session = await getActiveSession();
  if (!session) { return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS }); }
}
```
Add before `requiresAuth`: if `photo.deletedAt` then `const s = await getActiveSession(); if (!s || toRole(s.user.role) !== "owner") return 404 + NO_STORE_HEADERS` (D-18; use `actorFromSession` from `@/lib/permissions`). Response headers line 163: `...(photo.published ? PUBLIC_IMAGE_HEADERS : AUTH_IMAGE_HEADERS)` must become `AUTH_IMAGE_HEADERS` whenever `photo.deletedAt` is set. Add owner-trashed, member-trashed, anon-trashed cases to `images-auth.test.ts` (its `makeSession` helper, line 46, takes `role`).

---

### `src/lib/photo-queries.ts` (service, CRUD read) - `'use cache: remote'` + soft-delete filter

**Analog:** itself. No `'use cache'` exists anywhere in `src` today (grep clean), so RESEARCH Pattern 1 is the only source for the directive; the query bodies stay.

**Existing fragments to change**:
- line 19: `const PUBLISHED_PHOTO = { photo: { published: true } } as const;` -> `{ photo: PUBLIC_PHOTO }` from `soft-delete.ts`.
- lines 30, 97, 135, 155: inline `photo: { published: true }` -> `photo: PUBLIC_PHOTO`.
- line 70-74 `getPublicUncollectedPhotos`: `where: { published: true, collections: { none: ... } }` add `deletedAt: null`.
- line 51 `getUncollectedPhotos` (dashboard, NOT cached): add `deletedAt: null`.
- line 95 cover: `coverPhoto: { select: { id: true, published: true } }` add `deletedAt: true`; line 114 `a.coverPhoto?.published` -> `a.coverPhoto?.published && !a.coverPhoto.deletedAt`.
- lines 102-104 `_count` filter -> `photo: PUBLIC_PHOTO`.
- every `orderBy: { sortOrder: "asc" }` (lines 31, 98, 136, 156) -> `[{ sortOrder: "asc" }, { id: "asc" }]` tiebreak.

**Directive placement** (function-level, first statement; RESEARCH Pattern 1):
```typescript
export async function getFeaturedPhotos(): Promise<PublicPhoto[]> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  // existing body
}
```
Add `import { cacheLife, cacheTag } from "next/cache";`. Do not cache `getUncollectedPhotos`. Validate slug (`/^[a-z0-9-]{1,80}$/`) before the cached `getPublicAlbumBySlug`. Existing test `src/__tests__/lib/photo-queries.test.ts` mocks prisma; vitest `setup.ts:21-31` already neutralises `cacheLife/cacheTag` and directive strings are inert.

---

### `src/lib/collection-actions.ts` (server action, CRUD) - sortOrder, slug, tags

**Analog:** itself.

**sortOrder bug** (line 89) and surrounding transaction (lines 98-117): replace `count()` with `nextSortOrder(tx, collectionId)` (RESEARCH Pattern 5) computed inside `prisma.$transaction(async (tx) => ...)` for BOTH album and surface branches (surface branch at line 116 currently bypasses the transaction). Keep a separate `count` for the Featured cap check (lines 91-96, `sortOrder >= FEATURED_MAX`), counting only non-trashed: `count({ where: { collectionId, photo: { deletedAt: null } } })` (D-21).

**Trashed rejects:** `loadPhotoOwner` (lines 60-65) add `deletedAt: true` to select and return NOT_FOUND when set, applied to both member and admin paths (currently only the member path calls it, lines 81-87; admin path needs a new existence+not-deleted check).

**Reorder** (lines 171-185): the `members` count must count visible ids only; then assign values via slot-preserving reorder over the sorted `sortOrder` values the visible members already occupy (RESEARCH Pattern 4 "sortOrder interactions"), replacing `ids.data.map((photoId, sortOrder) => ...)` at line 179.

**Invalidation** (lines 46-51): add the tag in the one shared place:
```typescript
async function revalidateSurfaces() {
  revalidatePath("/photos");
  revalidatePath("/richard-hudson-sr");
  revalidatePath("/");
  revalidatePath("/dashboard/photos");
  updateTag(PUBLIC_PHOTOS_TAG);   // new; legal because every caller is a Server Action
}
```
**Slug** (lines 38-44, 266-282): delete local `slugify`, import from `src/lib/slug.ts`; existing P2002 handling at line 280 (`return actionError("SLUG_TAKEN")`) becomes the bounded retry loop; reserved slug returns `actionError("SLUG_RESERVED")`.

**Test mock:** `collection-actions.test.ts` lines 9-17 mocks `next/cache` WITHOUT `...actual`; add `updateTag: () => {}` and `revalidateTag: () => {}`. Same for `dashboard-actions.test.ts`, `production-bugs.test.ts`, `prod-readiness.test.ts`.

---

### `src/lib/slug.ts` (utility, transform)

**Analog:** `slugify` at `collection-actions.ts:38-44`:
```typescript
function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
```
Extend per RESEARCH Pattern 9: NFKD + `/\p{M}/gu` strip before the existing steps, cap 60, empty -> `"album"`. `RESERVED_SLUGS = [FEATURED_SLUG, "memorial"]` using `FEATURED_SLUG` from `src/lib/featured.ts:5`. Pure, no directive, no `server-only` (unit-testable, like `featured.ts` and `permissions.ts`).

---

### `src/lib/action-result.ts` (utility, transform)

**Analog:** itself. Add next to `SLUG_TAKEN` (line 20) `SLUG_RESERVED: "SLUG_RESERVED",` and next to line 53:
```typescript
SLUG_TAKEN: "An album with that name already exists. Try a different title.",
SLUG_RESERVED: "That title is reserved for a site page. Choose a different title.",
```
`ACTION_ERROR_COPY` is `Partial<Record<ActionErrorCode,string>>` so the copy is type-checked against the code list. `action-result.test.ts` exists; extend.

---

### `src/lib/prisma.ts` (config, request-response) - attachDatabasePool

**Analog:** itself, lines 21-43. Today `PrismaPg` receives a config object (`min: 2`, `idleTimeoutMillis: 30_000`). Target (RESEARCH Pattern 11): build `new Pool({... same options, min: 0, idleTimeoutMillis: 5_000 })`, `attachDatabasePool(pool)`, then `new PrismaPg(pool, { onPoolError, onConnectionError })` keeping the two callbacks at lines 34-39 verbatim. Keep `import "server-only"` (line 1), `withStrictSsl` (lines 16-19) and the `globalThis` singleton (lines 45-49). New imports: `import { Pool } from "pg";` and `import { attachDatabasePool } from "@vercel/functions";` (install `@vercel/functions@3.13.0` via bun after the human-verify checkpoint). Test analog for a static guard: `src/__tests__/lib/neon-connection.test.ts` reads this file's config; `prisma-pool.test.ts` should follow `cover-photo-fk.test.ts` (readFileSync + regex).

---

### `prisma/migrations/<A..D>/migration.sql` (migration, batch)

**Analog:** `prisma/migrations/20261211120000_cover_photo_fk_upload_index/migration.sql` for header convention and FK DDL; `20261211180000_add_rate_limit/migration.sql` for the "hand-authored, additive, applied by the owner" header.

**Header convention to copy** (cover-photo migration lines 1-4):
```sql
-- Phase 43 (UPL-05, D-10): Collection.coverPhotoId foreign key (ON DELETE SET NULL) and the upload-count index.
-- Hand-authored; applied by the owner (plan 43-06) with `npx prisma migrate deploy`, never automatically.
-- PRE-CHECK (read-only; must return 0 rows, or the owner approves a data fix first):
-- SELECT ...
```
**FK DDL style** (line 12):
```sql
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_coverPhotoId_fkey" FOREIGN KEY ("coverPhotoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```
**Index style** (line 8): `CREATE INDEX "Photo_uploadedById_createdAt_idx" ON "Photo"("uploadedById", "createdAt");`

Migration bodies come from RESEARCH lines 412-470 with the live pre-check updates (47-RESEARCH "Live Pre-check Results"): A needs no normalising UPDATE (all values already legal); B must include, before the FKs, `UPDATE "InviteToken" SET "usedById" = NULL WHERE "usedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u.id = "InviteToken"."usedById");` and the sortOrder renumber `UPDATE "CollectionPhoto" cp SET "sortOrder" = r.rn - 1 FROM (SELECT id, row_number() OVER (PARTITION BY "collectionId" ORDER BY "sortOrder", id) AS rn FROM "CollectionPhoto") r WHERE cp.id = r.id AND cp."sortOrder" <> r.rn - 1;` (D-20; owner go on each). Order must sort A < B < C < D by timestamp. Keep files free of `DROP COLUMN` (Pitfall 1).

**Static test analog:** `src/__tests__/lib/cover-photo-fk.test.ts` (read schema + migration with `readFileSync`, filter SQL lines, assert exact statements / no destructive statements). Its line 36 `expect(schema).toContain('@@index([uploadedById])')` must be edited in the same task that drops that index (DATA-04). The new `schema-integrity.test.ts` copies lines 1-20 (setup) verbatim.

---

### `prisma/schema.prisma` (model, CRUD)

**Analog:** itself. Relation-with-onDelete style to copy (line 42):
```prisma
coverPhoto   Photo?   @relation("CollectionCover", fields: [coverPhotoId], references: [id], onDelete: SetNull)
```
Changes: `Photo.uploadedBy User @relation(fields: [uploadedById], references: [id], onDelete: Restrict)`, `deletedAt DateTime?`, `deletedById String?`, `@@index([deletedAt])`, drop `@@index([uploadedById])` (line 26); `Collection.kind CollectionKind @default(album)`, `createdBy User? @relation(..., onDelete: SetNull)`; `InviteToken.role InviteRole @default(member)`, `createdBy String?` with relation SetNull, `usedBy User? @relation(...)` (two named relations since both point at User), drop `@@index([token])` (line 74); `User.role UserRole?` (line 85) plus back-relations. Run `bunx prisma generate` after each edit.

---

### `src/app/(dashboard)/dashboard/photos/page.tsx` (RSC page, CRUD read) - pagination + Trash link

**Analog:** itself.

**Current gate + query** (lines 16-34): keep `await connection(); const session = await requireRole([...])`. Replace `findMany({ orderBy: { createdAt: "desc" }, ..., take: 60 })` and `count()` with RESEARCH "Dashboard list query" (`where: NOT_DELETED`, `orderBy: [{ createdAt: "desc" }, { id: "desc" }]`, `skip`, `take: PAGE_SIZE`). Signature becomes `PhotosPage({ searchParams }: { searchParams: Promise<{ page?: string }> })`; `redirect` to last page when out of range. Owner-only Trash link goes in the action row, copying the "Manage Featured" link markup at lines 58-65 exactly:
```tsx
{actor.role === "owner" && (
  <Link href="/dashboard/photos/featured"
    className="text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors">
    Manage Featured
  </Link>
)}
```
Empty-state `Card padding="lg"` at lines 74-83 is the pattern for the Trash empty state. Subtitle currently `` `${totalPhotos} photos total` `` (line 47; plural bug) -> shared `plural()` helper per UI-SPEC.

---

### `src/app/(dashboard)/dashboard/photos/trash/page.tsx` (RSC page, owner-only)

**Analog:** `photos/featured/page.tsx` (owner gate, breadcrumbs, SectionHeader, empty block) + `photos/page.tsx` (grid).

**Gate + chrome pattern** (`featured/page.tsx` lines 1-34):
```tsx
import prisma from "@/lib/prisma";
import { connection } from "next/server";
import { requireRole } from "@/lib/session";
import { SectionHeader } from "@/components/ui/section-header";
import { DashboardBreadcrumbs } from "@/components/dashboard/breadcrumbs";
...
export default async function FeaturedPhotosPage() {
  await connection();
  await requireRole(["owner"]);
  ...
  <DashboardBreadcrumbs items={[{ label: "Photos", href: "/dashboard/photos" }, { label: "Featured" }]} />
  <SectionHeader title="Featured Photos" subtitle="..." />   // per UI-SPEC: NO action prop on Trash
```
Query: `where: { deletedAt: { not: null } }`, `orderBy: [{ deletedAt: "desc" }, { id: "desc" }]`, same `?page=` contract and `DashboardPagination` as Photos. Compute `daysLeft` on the server (`max(0, ceil((deletedAt + 30d - now) / 1d))`) and pass numbers to the client grid. Date format copy from `members/columns.tsx:80-85`: `toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })`.

---

### `src/app/(dashboard)/dashboard/photos/trash/trash-grid.tsx` (client component, request-response)

**Analog:** `photos/photo-actions.tsx` (AlertDialog + action result + toast) and `sortable-photo-grid.tsx` (thumbnail card markup).

**Imports/dialog pattern** (`photo-actions.tsx` lines 3-31): `useState`, `toast` from `sonner`, `AlertDialog*` from `@/components/ui/alert-dialog`, `actionErrorMessage, ACTION_FALLBACK_MESSAGE` from `@/lib/action-result`.

**Action-result handling** (lines 64-82):
```tsx
async function handleDelete() {
  if (!deleteAction) return;
  setLoading(true);
  try {
    const result = await deleteAction();
    if (!result.ok) { toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE)); return; }
    toast.success("Photo deleted");
  } catch { toast.error(ACTION_FALLBACK_MESSAGE); }
  finally { setLoading(false); setConfirmOpen(false); }
}
```
UI-SPEC deviation: keep the dialog open while pending (`onClick={(e) => { e.preventDefault(); void run(); }}`), then `router.refresh()` instead of local removal (no optimistic removal). Thumbnail markup copy: `sortable-photo-grid.tsx` lines 169-179 (`next/image`, `unoptimized`, `/api/images/${id}?size=thumbnail`, `aspect-square`). Tooltip for the icon button is `@/components/ui/tooltip`. Trash actions are imported directly from `@/lib/trash-actions` (as `photo-actions.tsx:27-30` imports `collection-actions`), not passed as props.

---

### `src/app/(dashboard)/dashboard/photos/photo-actions.tsx` (client, request-response) - Move to Trash copy

**Analog:** itself. Replace lines 153-159 menu label `Delete` -> `Move to Trash`; lines 169-178 dialog title/description/button/pending label and line 75 toast (`"Photo deleted"` -> `"Photo moved to Trash"`) per UI-SPEC copy table (owner vs admin description needs `role` prop, already in props line 38). `src/__tests__/components/photo-actions.test.tsx` pins the old copy and must change in the same task.

---

### `src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx` (client form)

**Analog:** itself, lines 28-118.

**Bugs to fix:** line 40-46 racy `form.handleSubmit(); if (!form.state.isValid) return;`; lines 79 and 100 `field.state.meta.errors.join(", ")` (renders `[object Object]`); line 108 button gated only by local `isPending`. Target per UI-SPEC/RESEARCH Pattern 8: `useZodForm({ ..., onSubmit })` (extend `form-utils.tsx` `useZodForm` opts at lines 11-21 to accept and pass `onSubmit`), `<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>` around the submit button, a shared error-message helper added to `form-utils.tsx`:
```typescript
export function fieldErrorMessage(errors: unknown[]): string | undefined {
  const msgs = [...new Set(errors.map((e) => (typeof e === "string" ? e : (e as { message?: string })?.message)).filter(Boolean))];
  return msgs.length ? msgs.join(", ") : undefined;
}
```
Server `SLUG_RESERVED`/`SLUG_TAKEN`/`TITLE_REQUIRED`/`FIELD_TOO_LONG` map to a local `serverError` state shown via `Input error`; other codes keep the toast at line 57. `useRouter` is already mocked in `collection-form.test.tsx`.

---

### `src/components/dashboard/sortable-photo-grid.tsx` (client, event-driven) - prop sync

**Analog:** itself, line 49: `const [items, setItems] = useState<PhotoItem[]>(initialItems);`. UI-SPEC overrides RESEARCH Pattern 6: use the render-time "store previous props" pattern, not a key remount (focus must survive):
```tsx
const serverKey = initialItems.map((i) => `${i.photoId}:${i.layout}:${i.caption ?? ""}`).join("|");
const [prevKey, setPrevKey] = useState(serverKey);
if (serverKey !== prevKey) { setPrevKey(serverKey); setItems(initialItems); }
```
Public props stay identical. Test file: `src/__tests__/components/sortable-photo-grid.test.tsx` (extend with rerender-with-new-items and focus-survives cases).

---

### `src/components/dashboard/dashboard-pagination.tsx` (RSC component)

**Analog:** `src/components/ui/pagination.tsx` primitives (`Pagination`, `PaginationContent`, `PaginationItem`, `PaginationLink`, lines 9-60+). `PaginationLink` currently renders `<a>` (line 38 type `React.ComponentProps<"a">`); UI-SPEC additive change: render `next/link` `Link`, and render a `<span aria-disabled="true">` when `href` omitted. No other consumer exists.

---

### `src/components/ui/badge.tsx` (additive variant)

**Analog:** itself, lines 4-16. Add to the union and map:
```typescript
type BadgeVariant = "default" | "primary" | "accent" | "outline" | "destructive";
destructive: "bg-destructive/10 text-destructive border border-destructive/25",
```
(`Badge` is a custom component, not the cva-based shadcn one.)

---

### Host constant files (`src/lib/site.ts`; edits to `layout.tsx`, `sitemap.ts`, `robots.ts`, `richard-hudson-sr/page.tsx`)

**Analog:** `src/lib/featured.ts` (plain constants file, no directive) for `site.ts`. Hard-coded sites (grep-verified):
- `src/app/layout.tsx:11` `metadataBase: new URL("https://thehudsonfam.com")`, `:15` `url: "https://thehudsonfam.com"`
- `src/app/sitemap.ts:5` local `const SITE_URL = "https://thehudsonfam.com";` (usage at 11, 17, 23, 29, 40, 63): delete the local const, `import { SITE_URL } from "@/lib/site"`.
- `src/app/robots.ts:15` `sitemap: "https://thehudsonfam.com/sitemap.xml"` -> `` `${SITE_URL}/sitemap.xml` ``
- `src/app/(public)/richard-hudson-sr/page.tsx:8` (local const), `:60, 67, 107, 123, 127, 134, 135` literals -> template with `SITE_URL`.

Do NOT touch `src/lib/auth-origins.ts:48` (`PRODUCTION_URL = "https://thehudsonfam.com"`, Google OAuth redirect origin; its trusted list at lines 69-70 already has both hosts). Tests that pin the apex: `prod-readiness.test.ts` ~187, ~381; `robots-sitemap.test.ts` ~26, 52-58, 66-67.

---

### `.github/workflows/backup.yml` (config, batch)

**Analog:** `.github/workflows/ci.yml`

**SHA-pinned actions + permissions + concurrency + timeout pattern** (ci.yml lines 14-39, 44-47):
```yaml
permissions:
  contents: read
jobs:
  quality:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: Checkout
        uses: actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10 # v6.0.3
```
For backup: triggers `schedule` + `workflow_dispatch` only (no `pull_request`), `concurrency: { group: backup, cancel-in-progress: false }`, `timeout-minutes: 30`, reuse the checkout SHA above; secrets only via `env:` on the steps that need them; no `set -x`, no `upload-artifact`. ci.yml's header comment style (explain why in a block comment at the top) is the convention.

**Static-test analog:** `src/__tests__/lib/package-hygiene.test.ts` lines 98-107:
```typescript
const ci = fs.readFileSync(path.resolve(ROOT, '.github/workflows/ci.yml'), 'utf8');
expect(ci).toMatch(/uses: actions\/setup-node@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
```
`backup-workflow.test.ts` copies this read-and-regex style for: every `uses:` is a 40-hex SHA, no `upload-artifact`, has `schedule`, `permissions:` `contents: read`, no `set -x`, no `rclone sync`.

---

### Scripts and `package.json`

Deletions: `scripts/fix-photo-data.ts`, `scripts/verify-db-state.ts`, `prisma/seed-content.ts`; `package.json` scripts lines 16 (`seed:content`) and 20 (`verify:db`) removed (keep `verify:roundtrip` line 19). Test `scripts-guard.test.ts` follows `cover-photo-fk.test.ts` (readFileSync/readdirSync, `// @vitest-environment node`).

---

### `src/__tests__/mocks/prisma.ts` (test mock)

**Analog:** itself, lines 4-62. Add to `photo`: `updateMany`, `deleteMany`, `aggregate`; to `collectionPhoto`: `aggregate`. `$transaction: vi.fn()` (line 56) has no implementation: tests needing the callback form must set `prismaMock.$transaction.mockImplementation(async (arg) => typeof arg === "function" ? arg(prismaMock) : Promise.all(arg))`. Check how `collection-actions.test.ts` currently drives `$transaction` before changing defaults.

---

### Dashboard readers needing `deletedAt: null` (modified pages)

**Analog:** `photos/page.tsx` for the query shape. Files and what to filter (RESEARCH Pattern 4): `dashboard/page.tsx` (count + recent photos), `photos/featured/page.tsx` (lines 17-24 `include.photos` and the library `allPhotos`; wrap collection photos with `where: { photo: NOT_DELETED }`; update absent-state and over-cap copy per UI-SPEC), `memorial/page.tsx`, `memorial/media/page.tsx`, `albums/page.tsx` and `albums/[id]/page.tsx` (`_count.photos` -> filtered count), `src/app/sitemap.ts:48-51` (`where: { kind: "album", photos: { some: { photo: { published: true } } } }` -> `photo: PUBLIC_PHOTO`), `src/app/api/photos/route.ts` featured-cap count. `soft-delete-filters.test.ts` is a source-scan like `cover-photo-fk.test.ts` that fails when a listed file reads `photo` without `deletedAt`.

---

### `src/app/api/photos/route.ts` (route, file-I/O + CRUD)

**Analog:** itself, lines 208-218:
```typescript
let sortOrder: number;
try {
  sortOrder = collectionId
    ? await prisma.collectionPhoto.count({ where: { collectionId } })
    : 0;
} catch (err) {
  console.error("Upload sortOrder lookup failed", errorSummary(err));
  return NextResponse.json({ error: UPLOAD_COPY.server }, { status: 500 });
}
```
Replace the `count` with `aggregate({ where: { collectionId }, _max: { sortOrder: true } })` then `(_max.sortOrder ?? -1) + 1`; keep the lookup BEFORE `processImage` (comment lines 208-209). The route has no revalidation today (grep: none); add `revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 })` after the successful create (route handlers cannot use `updateTag`). Test: `photos-upload-atomic.test.ts` (mock needs `collectionPhoto.aggregate`).

---

## Shared Patterns

### Server action contract (requireRole -> zod -> typed result)
**Source:** `src/lib/dashboard-actions.ts` lines 39-63 and `src/lib/action-result.ts` lines 9-37
**Apply to:** `trash-actions.ts`, modified `deletePhoto`, `collection-actions.ts`
```typescript
const session = await requireRole(["owner"]);
if (!idSchema.safeParse(userId).success) return actionError("INVALID_INPUT");
try { ... } catch (err) {
  if (prismaErrorCode(err) === "P2025") return actionError("NOT_FOUND");
  throw err;
}
return actionOk();
```
New codes need an entry in both `ACTION_ERROR_CODES` and `ACTION_ERROR_COPY`.

### Cache invalidation (which API from where)
**Source:** `collection-actions.ts:46-51` (`revalidateSurfaces`) + RESEARCH Pattern 2
**Apply to:** every photo/collection mutation. `updateTag(PUBLIC_PHOTOS_TAG)` only inside `"use server"` modules; `revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 })` in route handlers (upload, cron). Never single-arg `revalidateTag`. Tests that replace `next/cache` without `...actual` (`collection-actions.test.ts:9-17`, `dashboard-actions.test.ts`, `production-bugs.test.ts`, `prod-readiness.test.ts`) need `updateTag` and `revalidateTag` stubs.

### Soft-delete filter constants
**Source (new):** `src/lib/soft-delete.ts`; precedent `photo-queries.ts:19` (`PUBLISHED_PHOTO`)
**Apply to:** all read paths listed above. `NOT_DELETED = { deletedAt: null }`, `PUBLIC_PHOTO = { published: true, deletedAt: null }`, `TRASH_RETENTION_DAYS = 30`. Add shared `plural(n, noun)` helper (UI-SPEC) in a client-safe util (`src/lib/utils.ts` is the existing home; `utils-cn.test.ts` exists).

### Server-only modules
**Source:** `src/lib/prisma.ts:1` (`import "server-only";`)
**Apply to:** `src/lib/trash.ts`. Do NOT add to `site.ts`, `cache-tags.ts`, `soft-delete.ts`, `slug.ts` (imported by client components or pure tests). `src/__tests__/lib/server-only-guard.test.ts` enforces the list; check it when adding `trash.ts`.

### Owner/admin role checks
**Source:** `src/lib/permissions.ts` (`toRole`, `actorFromSession`, `isAdminish`)
**Apply to:** image-proxy owner exception (`actorFromSession(session).role === "owner"`), Trash page link visibility (`actor.role === "owner"`, as in `photos/page.tsx:58`).

### Image cache headers
**Source:** `src/lib/image-cache.ts` lines 6-27 (`PUBLIC_IMAGE_HEADERS`, `AUTH_IMAGE_HEADERS`, `NO_STORE_HEADERS`)
**Apply to:** image proxy (trashed -> `AUTH_IMAGE_HEADERS` for owner, `NO_STORE_HEADERS` 404 for others), cron route (`NO_STORE_HEADERS`).

### Env var registration
**Source:** `src/lib/env.ts` lines 13-38 (`REQUIRED_SERVER_ENV`, `SERVER_ENV_SCHEMA`; optional vars like `OWNER_EMAIL: z.string().optional()`)
**Apply to:** `CRON_SECRET` (add as optional-in-schema; enforce on Vercel production per RESEARCH; update `env.test.ts`/`instrumentation.test.ts`). Also record the name in local `CLAUDE.md` (untracked, never commit).

### Static source-scan tests
**Source:** `src/__tests__/lib/cover-photo-fk.test.ts` lines 1-22 (`// @vitest-environment node`, `readFileSync(join(process.cwd(), ...))`, SQL line filter)
**Apply to:** `schema-integrity`, `soft-delete-filters`, `site-url`, `cache-tags`, `prisma-pool`, `scripts-guard`, `backup-workflow` tests.

### Colour and UI tokens
**Source:** CLAUDE.md and UI-SPEC; enforced by `no-raw-colors.test.ts` and `no-gradients.test.ts`
**Apply to:** all new `.tsx`: theme tokens only (`text-destructive`, `bg-destructive/10`, `text-muted-foreground`), no `text-dim` for information-bearing text.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `prisma/migrations/<D seed_surfaces>/migration.sql` | migration | batch | No seed-data migration exists; use RESEARCH Migration D (`INSERT ... ON CONFLICT ("slug") DO NOTHING`, explicit ids `surface-memorial`/`surface-featured`) |
| `prisma/migrations/<A enums>/migration.sql` (enum DDL) | migration | batch | No enum exists yet; use RESEARCH Migration A (`CREATE TYPE`, `ALTER COLUMN ... TYPE ... USING`); header style from the cover-photo migration |
| `vercel.json` | config | batch | None exists; RESEARCH "vercel.json" snippet (`{ "crons": [{ "path": "/api/cron/purge-trash", "schedule": "17 6 * * *" }] }`) |
| `docs/backup-restore-runbook.md` | docs | n/a | `docs/` has no runbooks; follow RESEARCH 7-section outline; no hostnames, ids, emails or credentials (public repo) |
| `'use cache: remote'` directive usage in `photo-queries.ts` | service | CRUD | No `'use cache'` anywhere in `src` (grep); use RESEARCH Pattern 1 and installed Next docs (`node_modules/next/dist/docs/app/api-reference/directives/use-cache.md`) |
| Backup `pg_dump`/`rclone` steps in `backup.yml` | config | batch | ci.yml has no shell-heavy job; use RESEARCH Backup section |
| `src/lib/prisma.ts` `attachDatabasePool` wiring | config | request-response | `@vercel/functions` not yet installed; use RESEARCH Pattern 11 |

## Metadata

**Analog search scope:** `src/lib`, `src/app/api`, `src/app/(dashboard)/dashboard/photos`, `src/components/{dashboard,ui}`, `src/__tests__/{lib,api,mocks}`, `prisma/`, `scripts/`, `.github/workflows/`, `docs/`
**Files scanned:** ~45 read or grepped
**Pattern extraction date:** 2026-12-14
**Conflicts to remember:** (1) UI-SPEC wins over RESEARCH Pattern 6: render-time prop sync, not `key` remount. (2) CONTEXT D-08 was corrected: delete rights unchanged (owner/admin). (3) `auth-origins.ts` `PRODUCTION_URL` stays on the apex.
