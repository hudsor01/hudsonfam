# Phase 47: Correctness & Data Integrity - Research

**Researched:** 2026-12-14
**Domain:** Next.js 16.5 Cache Components, Prisma 7 / Postgres schema migrations, soft delete, Vercel Cron, GitHub Actions backups (Neon + R2)
**Confidence:** MEDIUM-HIGH (docs and installed source verified; live-DB facts and two Vercel/R2 behaviours are `[ASSUMED]` and listed in the Assumptions Log)

## Summary

The phase is mostly mechanical once five design decisions are pinned. (1) Soft delete is an explicit `deletedAt` filter on every photo read path, not a Prisma extension, because most reads reach `Photo` through nested relation filters (`collectionPhoto.photo`, `collection.photos`) that a model-level extension does not intercept. (2) Public photo reads become `'use cache'` functions tagged with one coarse tag; server actions call `updateTag`, route handlers (upload, cron) call `revalidateTag(tag, { expire: 0 })`. (3) Enums and FKs are shipped as four small hand-authored migrations (enums, FKs, soft-delete column, surface seed), because Prisma's auto-generated string-to-enum SQL drops and re-adds the column, which would destroy data. (4) `attachDatabasePool` needs a `pg.Pool` built by us and handed to `PrismaPg`, which accepts a Pool instance. (5) Backups are a nightly GitHub Action: `pg_dump -Fc` from the Neon direct endpoint with a read-only role, plus `rclone copy` (never `sync`) between two R2 buckets using two separate tokens.

Four findings contradict or refine CONTEXT.md and need a planner decision: (a) members cannot delete photos today (`canDeletePhoto` is owner/admin only), so "members can still delete their own photos" is not current behaviour; (b) the image proxy must serve trashed photos to the owner session or the Trash view cannot show thumbnails; (c) plain `'use cache'` is per-instance memory on Vercel serverless, so cross-instance invalidation is not guaranteed, and `'use cache: remote'` is the safer variant; (d) `auth-origins.ts` `PRODUCTION_URL` must stay the apex (Google redirect URI) and must NOT be swapped for the new www site constant.

**Primary recommendation:** Ship in this order: schema migrations (additive first), soft-delete + Trash + cron, cache tagging, then the small fixes (sortOrder, pagination, form/slug, host constant, pool, scripts), and finish with the backup workflow and the one-time restore rehearsal. Prove every migration on a local Docker Postgres 18 before the owner applies it to Neon.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Canonical host (DATA-07, audit BUG-05)**
- **D-01:** `https://www.thehudsonfam.com` is the canonical origin. It matches the live production redirect (apex 308 → www).
  - One shared site-origin constant replaces every hard-coded `https://thehudsonfam.com`: `layout.tsx` metadataBase/openGraph, `sitemap.ts`, `robots.ts`, and the `richard-hudson-sr` canonical/OG/JSON-LD URLs.
  - No DNS or Vercel domain change.
  - Closes the STATE.md deferred item "44 WR-01".

**User references and foreign keys (DATA-04, audit DATA-01)**
- **D-02:** `Photo.uploadedById` → `User.id` FK with `onDelete: Restrict`. The database refuses to delete a user who still owns photos; their photos must be reassigned or deleted first.
- **D-03:** `Collection.createdById`, `InviteToken.createdBy` and `InviteToken.usedById` → `User.id` FKs with `onDelete: SetNull`.
  - `InviteToken.createdBy` becomes nullable.
  - Album and invite history is kept when a user is removed. An empty album creator already means "owner-managed".
- **D-04:** The app has no "delete user" feature, and this phase doesn't add one. The rules above protect data at the database level only.
- **D-05:** Enums for `User.role`, `Collection.kind` and `InviteToken.role`; drop the redundant index; all through migrations. Better Auth's admin plugin reads `user.role` as a string, so the researcher must confirm the enum stays compatible with it (or keep `User.role` a constrained string with a CHECK).

**Deleted-photo recovery (DATA-06)**
- **D-06:** Soft delete. Deleting a photo sets a deletion timestamp and hides it everywhere:
  - public pages, albums, the featured/memorial surfaces and the dashboard list
  - the image proxy, which treats a trashed photo as not found
  - The DB row, its album memberships (with sortOrder, caption and layout) and its R2 objects all stay.
- **D-07:** Recovery window: **30 days**.
- **D-08:** **Owner-only** Trash view in the dashboard. It lists deleted photos with the deletion date and days left, plus **Restore**. Restore brings the photo back into its albums, in its original order.
  - Members can still delete their own photos as today; their deletes land in your Trash.
- **D-09:** Purge, in two ways:
  - a **daily Vercel cron** permanently deletes items past 30 days (DB row and R2 objects, through the existing `images.ts` DeleteObjects helper)
  - an owner **Empty Trash** action, plus a per-item **Delete permanently**, purge immediately
  - Permanent deletes run through a confirm dialog.
  - Cron auth uses Vercel's `CRON_SECRET` pattern.
- **D-10:** Full-resolution originals are **not** kept. The 2400px WebP "original" stays the stored master (UPL-F1 stays deferred). Soft delete protects what is stored today.

**Backup and restore (DATA-06)**
- **D-11:** R2 copy goes to a **second R2 bucket** in the same Cloudflare account (name TBD in planning, e.g. `hudsonfam-backup`), written only by the backup job.
- **D-12:** Neon's restore window today is **6 hours** (`history_retention_seconds: 21600`). On top of it, a **nightly `pg_dump`** goes into the backup bucket, and the **last 30 are kept**. Restoring means loading a dump into a new Neon branch. No Neon setting change in this phase.
- **D-13:** Backups run as a **nightly scheduled GitHub Action**.
  - The R2 key is backup-only, scoped to read the main bucket and write the backup bucket.
  - The DB connection is read-only.
  - Both are repo secrets. **The owner creates the keys and secrets**; Claude never types or handles key values.
  - Actions pinned by full SHA, like ci.yml.
- **D-14:** The runbook goes in `docs/` and covers: the Neon point-in-time restore (6h), restoring from a dump, R2 restore from the backup bucket, the soft-delete Trash.
- **D-15:** The restore test runs once and is recorded: restore into a **throwaway Neon branch** and a **scratch R2 prefix or bucket**; verify row counts and a sample of objects; tear down. Never against production data in place.

**Carried forward**
- **D-16:** Every migration (FKs, enums, surface-collection seed, soft-delete column) is a step you confirm; none is applied automatically. Claude never runs `prisma migrate`/`db push` against production without your explicit go for that migration. The surface seed uses `INSERT … ON CONFLICT DO NOTHING`, so it is idempotent.
- **D-17:** bun only. The Aikido 48h minimum age applies to any new dependency (e.g. `@vercel/functions` for `attachDatabasePool`). Pushes and merges only on your go. One PR for the phase.

### Claude's Discretion
- **Dashboard pagination (DATA-02):** shadcn `Pagination` with `?page=` in the URL; about 48 photos a page; cursor or offset, whichever the planner picks (offset is fine at this size).
- **Slug handling (DATA-03):** the slug comes from the title; an empty slug falls back to `album`; a collision gets a `-2`, `-3`… suffix; reserved slugs (surface slugs and route-reserved words) get a clear field error; the form maps zod `errors[].message` and gates submit on `canSubmit`.
- **sortOrder (DATA-01):** `max(sortOrder)+1` inside the transaction; SortablePhotoGrid re-syncs from server props, e.g. a key on the server order.
- **Caching (DATA-08):** `'use cache'` + `cacheTag` on the public photo queries (`photo-queries.ts`, `public-photo.ts`, `featured.ts`); `revalidateTag` in every photo and collection mutation, including soft delete, restore and purge; tag names are the planner's choice.
- **Scripts (DATA-09):** delete `scripts/fix-photo-data.ts` and `scripts/verify-db-state.ts` (git history keeps them); audit the other scripts for hard-coded production IDs, and guard or remove any found.
- **Trash UI:** list or grid styling, built from existing shadcn components and theme tokens.

### Deferred Ideas (OUT OF SCOPE)
- Keep full-resolution originals, through presigned direct-to-R2 upload (UPL-F1). Still deferred, per D-10.
- A "delete user" admin feature, with photo reassignment. Not in scope (D-04).
- Raising Neon's history retention beyond 6h, a plan/cost decision. Not taken now; nightly dumps cover the gap (D-12).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DATA-01 | No duplicate `sortOrder`; grid shows server order after refresh | §Pattern: sortOrder; §Pattern: SortablePhotoGrid sync; slot-preserving reorder |
| DATA-02 | Owner pages through every photo, no 60 cap | §Pattern: dashboard pagination (`?page=`, offset, 48/page) |
| DATA-03 | Readable collection form errors, safe slugs | §Pattern: collection form; §Pattern: slug generation; confirmed TanStack errors are issue objects |
| DATA-04 | FKs, drop redundant index, enums for role/kind/invite role | §Migrations A and B; §Enum vs Better Auth; orphan queries |
| DATA-05 | `memorial`/`featured` created by idempotent migration | §Migration D (seed SQL, explicit ids, ON CONFLICT (slug)) |
| DATA-06 | Recoverable delete window + tested backup/restore runbook | §Soft delete design; §Trash; §Cron; §Backup workflow; §Restore runbook and rehearsal |
| DATA-07 | One canonical host (www) | §Canonical host (all sites listed; apex `PRODUCTION_URL` must stay) |
| DATA-08 | `'use cache'` + tags invalidated by every mutation; `attachDatabasePool` | §Caching; §attachDatabasePool |
| DATA-09 | Prod one-off scripts deleted or guarded | §Scripts audit |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Next.js 16.2+ App Router, Tailwind v4 tokens only (no raw colour names, no gradients; enforced by tests `no-raw-colors`, `no-gradients`). Trash UI must use theme tokens (`bg-destructive/10`, `text-success`, `text-text-dim`, etc.).
- shadcn: never remove installed components; use `@/components/ui/*` (`pagination`, `alert-dialog`, `badge`, `card`, `button` already present).
- Forms: `@tanstack/react-form` + zod from `src/lib/schemas.ts`. Never `react-hook-form`.
- Tables: `@tanstack/react-table` via `src/components/dashboard/data-table.tsx`.
- Server-only modules: `src/lib/{prisma,images,auth,session,auth-hooks,env,email,auth-email}.ts` start with `import "server-only"`. New server libs (trash purge helper) should too. Vitest aliases `server-only`; Bun scripts get an empty stub.
- Every dashboard page calls `requireRole` itself; server actions run `requireRole` → zod `safeParse` → typed `ActionResult` codes (new codes need `ACTION_ERROR_COPY` entries).
- Env vars: any new var (`CRON_SECRET`) is recorded in CLAUDE.md (local, untracked, never commit) and `src/lib/env.ts`.
- Photo cache policy in `src/lib/image-cache.ts` (published: browser 5 min + CDN 55 min, never `immutable`; unpublished: `private, no-store`; errors/307: `no-store`).
- bun only; Aikido 48h minimum package age, never bypass without owner approval. Public repo: no secrets, emails or IPs in files. Do not read `.env.local`.
- Migrations: owner-confirmed, never auto-applied; never `prisma db push`; never `prisma migrate dev` against production; Neon writes only on owner go.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Soft-delete filtering | API / Backend (query layer) | Database (index) | Every read goes through server queries; DB only indexes `deletedAt` |
| Trash UI (list, restore, purge, empty) | Frontend Server (RSC page, owner gate) | API (server actions) | Page calls `requireRole(["owner"])`; mutations are server actions |
| Purge cron | API / Backend (route handler) | Vercel platform scheduler | Handler verifies `CRON_SECRET`; platform only invokes |
| Public photo caching | Frontend Server (`'use cache'`) | CDN (image proxy headers) | Page data cached server-side; images stay on existing CDN policy |
| Image proxy trashed/unpublished gating | API / Backend | CDN | Proxy must 404 trashed for non-owner, never emit public cache headers for them |
| FK/enum/seed integrity | Database | — | Constraints live in Postgres via migrations |
| sortOrder allocation | API (transaction) | — | `max+1` inside the add transaction |
| Dashboard pagination | Frontend Server (searchParams) | Database (`skip/take`, `orderBy`) | Server component reads `?page=` |
| Collection form errors | Browser / Client | API (typed result) | TanStack Form renders issue messages; server returns codes |
| Slug generation/uniqueness | API / Backend | Database (unique index) | Slug computed server-side, collisions resolved by retry on P2002 |
| Canonical host | Frontend Server (metadata) | — | One constant `src/lib/site.ts` consumed by metadata, sitemap, robots |
| pg pool lifecycle | API / Backend runtime | Vercel Fluid | `attachDatabasePool` ties idle-connection release to function lifetime |
| Backups | CI (GitHub Actions) | Neon + R2 | Off-platform job; no app code involved |

## Standard Stack

### Core (already installed — verified in `node_modules`)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.5.1 | `'use cache'`, `cacheTag`, `cacheLife`, `updateTag`, `revalidateTag` | Installed docs under `node_modules/next/dist/docs/app/api-reference` are the source of truth [VERIFIED: node_modules/next/package.json] |
| prisma / @prisma/client | 7.10.1 | Schema, hand-authored migrations, `migrate diff --exit-code` | [VERIFIED: `prisma --version`] |
| @prisma/adapter-pg | 7.10.1 | `PrismaPg(poolOrConfig)` accepts a `pg.Pool` instance | [VERIFIED: node_modules/@prisma/adapter-pg/dist/index.d.ts line 42] |
| pg | 8.23.1 (pg-pool 3.14.0) | Pool; `min` defaults 0 | [VERIFIED: node_modules] |
| better-auth | 1.7.30 | Admin plugin stores `user.role` as `type: "string"` | [VERIFIED: dist/plugins/admin/schema.mjs] |
| @tanstack/react-form | 1.33.6 | Standard Schema field errors are issue objects | [VERIFIED: form-core standardSchemaValidator.js] |
| zod | ^4.6.7 | Input schemas | existing |
| vitest | 5.1.2 | Test runner (full suite ~3.4 s) | existing |

### New dependency
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| @vercel/functions | **3.13.0** (recommended) | `attachDatabasePool` | Only for the pool wiring. 4.0.0 is also published (2026-12-11T01:13Z) but is a major (Node >= 22; pulls `@vercel/oidc` 6.0.0 which adds new transitive names `@vercel/cli-exec`, `@vercel/cli-config`). 3.13.0 (2026-12-10T15:52Z) depends on `@vercel/oidc` 5.1.0 and already contains the 3.12.3 fix "stop `attachDatabasePool` reading `Date.now()` on every checkout, which failed Cache Components prerenders" — that fix is mandatory for this project. |

Registry facts (curl of registry metadata, not `npm view`): package created 2024-05-07, ~15.7M downloads/week, source `github.com/vercel/vercel` (`packages/functions`), no install scripts [VERIFIED: registry.npmjs.org]. At 2026-12-14T17:25Z both 3.13.0 (~97 h) and 4.0.0 (~88 h) are past the 48h gate. Documented in Vercel's own docs as the home of `attachDatabasePool` [CITED: vercel.com/docs/functions/functions-api-reference/vercel-functions-package].

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Explicit `deletedAt: null` filters | Prisma client extension | Extension only intercepts top-level `Photo` operations; nested relation filters (`collectionPhoto.findMany({ where: { photo: ... } })`, `collection.photos`) bypass it. Rejected. |
| `rclone copy` between R2 buckets | `aws s3 sync` | AWS CLI v2 needs R2 checksum workarounds; `sync --delete` risk. rclone is the documented R2 tool [CITED: developers.cloudflare.com/r2/examples/rclone/]. |
| Nightly `pg_dump` | Neon scheduled snapshots | Snapshots (35 days) are paid-plan only [CITED: neon.com/docs/guides/backup-restore]; D-12 locks pg_dump. |
| `'use cache'` | `'use cache: remote'` | Remote stores in Vercel Runtime Cache (shared across instances, global tag invalidation) at a small per-read cost [CITED: vercel.com/docs/runtime-cache]. Recommended for the public photo readers, see Caching. |

**Installation:**
```bash
bun add @vercel/functions@3.13.0
```
Run only after the age gate is re-confirmed at execution time; on failure do not bypass (owner approval needed per memory note).

**Version verification:** done via registry JSON (see above); `npm view` is hidden by Safe-Chain for young versions and was not used.

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| @vercel/functions | npm | 2.6 yrs | 15.7M/wk | github.com/vercel/vercel | not run (see note) | `[ASSUMED]` per protocol; planner adds a `checkpoint:human-verify` before install |

**slopcheck note:** installing `slopcheck` via pip was denied by the sandbox permission classifier in this session, so no slopcheck verdict exists. Mitigating evidence: the package is named in Vercel's official docs, registry metadata shows the `vercel/vercel` repo, 15.7M weekly downloads, no `postinstall` script, and the exact version is >48h old. Per protocol it stays `[ASSUMED]` until the human-verify checkpoint.

**Packages removed due to slopcheck [SLOP]:** none. **Flagged [SUS]:** none (not run).

No other package is added. rclone is a CI binary (download pinned release + verify its published SHA256 inside the workflow; version to be resolved at plan time — not looked up here). The Postgres client for CI comes from the official PGDG apt repository.

## Architecture Patterns

### System Architecture Diagram

```
                       PUBLIC READ PATH (cached)
Browser ─▶ /, /photos, /photos/[album], /richard-hudson-sr (await connection())
              │
              ▼
        photo-queries.ts  'use cache: remote' + cacheTag("public-photos") + cacheLife("hours")
              │  filters: published:true AND deletedAt:null (also cover photo, counts)
              ▼
            Prisma ─▶ Neon (pooled DATABASE_URL via pg.Pool + attachDatabasePool)

                       MUTATION PATH
Dashboard UI ─▶ server action (requireRole → zod → prisma)
   deletePhoto  = UPDATE deletedAt/deletedById     (R2 objects + CollectionPhoto rows untouched)
   restorePhoto = UPDATE deletedAt = NULL           (owner only)
   purge/empty  = DELETE row (guarded by deletedAt IS NOT NULL) ─▶ then DeleteObjects (R2)
   every mutation ─▶ updateTag("public-photos") (+ existing revalidatePath for dashboard)
Upload route (POST /api/photos) ─▶ revalidateTag("public-photos", { expire: 0 })

                       IMAGE PATH
<img src=/api/images/:id> ─▶ route.ts ─▶ select {published, deletedAt}
   deletedAt != null: owner session ─▶ stream with AUTH_IMAGE_HEADERS (private,no-store)
                      anyone else   ─▶ 404 + NO_STORE_HEADERS
   else existing published/unpublished policy (image-cache.ts)

                       CRON PATH
Vercel Cron (daily, production only) ─▶ GET /api/cron/purge-trash
   Authorization: Bearer $CRON_SECRET (timing-safe, fail closed if unset)
   ─▶ select trashed rows older than 30d (limit N) ─▶ per row: DB delete guard ─▶ R2 delete ─▶ JSON counts

                       BACKUP PATH (GitHub Actions, nightly)
schedule ─▶ pg_dump -Fc (direct endpoint, read-only role) ─▶ pg_restore --list sanity
        ─▶ upload to backup bucket db/<UTC timestamp>.dump ─▶ prune to newest 30
        ─▶ rclone copy main bucket (read-only token) ─▶ backup bucket r2/ (write token)  [copy, never sync]
```

### Recommended Project Structure
```
src/lib/
├── site.ts                 # SITE_URL = "https://www.thehudsonfam.com" (single constant, no server-only)
├── cache-tags.ts           # PUBLIC_PHOTOS_TAG (client-safe constant, no directive)
├── soft-delete.ts          # NOT_DELETED, PUBLIC_PHOTO filters, TRASH_RETENTION_DAYS, daysLeft()
├── slug.ts                 # slugify, RESERVED_SLUGS, pickUniqueSlug()
├── trash.ts                # server-only: purgePhotos({ids|olderThan,limit}) shared by cron + actions
├── trash-actions.ts        # "use server": restorePhoto, purgePhoto, emptyTrash (owner only)
src/app/api/cron/purge-trash/route.ts
src/app/(dashboard)/dashboard/photos/trash/{page.tsx,trash-grid.tsx}
prisma/migrations/
├── 2026121x000000_enums/            # A
├── 2026121x000100_user_fks/         # B
├── 2026121x000200_photo_soft_delete/# C
└── 2026121x000300_seed_surfaces/    # D (must sort after A)
vercel.json                          # crons
.github/workflows/backup.yml
docs/backup-restore-runbook.md
```

### Pattern 1: Cached public reader (Next 16.5)
**What:** one coarse tag for everything public-photo; function-level directive (the file also holds an uncached dashboard reader).
**When to use:** the six public readers in `photo-queries.ts` (`getFeaturedPhotos`, `getPublicUncollectedPhotos`, `getPublicAlbumCards`, `getPublicAlbumBySlug`, `getPublicMemorialPhotos`) and, optionally, a new `getSitemapAlbums`. Never on `getUncollectedPhotos` (dashboard, auth-gated, returns `uploadedById`).
```ts
// Source: node_modules/next/dist/docs/app/api-reference/directives/use-cache.md, functions/cacheTag.md
import { cacheLife, cacheTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";

export async function getFeaturedPhotos(): Promise<PublicPhoto[]> {
  "use cache: remote";
  cacheTag(PUBLIC_PHOTOS_TAG);
  cacheLife("hours");
  // ... existing query, plus photo: { published: true, deletedAt: null }
}
```
Rules verified in the installed docs:
- Cached functions must be `async`, take/return serializable values. Prisma `Date` is serializable; return plain objects only.
- No `cookies()`/`headers()`/session inside; none of these readers need them (they already return ids only, SEC-03). Auth-gated and unpublished data never enters a cached scope.
- Errors thrown inside are reconstructed without class/`code` (do not rely on `instanceof`).
- Tag limit 256 chars, max 128 tags per call.
- `getPublicAlbumBySlug(slug)`: slug is part of the cache key, so bot-supplied slugs create entries. Validate with `/^[a-z0-9-]{1,80}$/` before the cached call.
- The memorial page wraps the reader in React `cache()`; that is fine around a cached function.
- The vitest setup already neutralises `cacheLife`/`cacheTag`; directive strings are inert in Vitest. Tests that `vi.mock('next/cache', factory)` WITHOUT `...actual` (collection-actions, dashboard-actions, production-bugs, prod-readiness) must add `updateTag` and `revalidateTag` stubs or the new imports resolve to undefined.

### Pattern 2: Invalidation (which API from where)
```ts
// Server actions ("use server" modules: collection-actions.ts, dashboard-actions.ts, trash-actions.ts)
import { updateTag } from "next/cache";
updateTag(PUBLIC_PHOTOS_TAG);               // read-your-own-writes; ONLY valid inside Server Actions

// Route handlers (src/app/api/photos/route.ts upload, cron purge)
import { revalidateTag } from "next/cache";
revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 });   // two-arg form required in 16.x; { expire: 0 } = no stale serving
```
[CITED: node_modules/next/dist/docs/app/api-reference/functions/updateTag.md, revalidateTag.md]. The single-argument `revalidateTag(tag)` is deprecated. `profile: "max"` (stale-while-revalidate) is NOT right for this site: a deleted/unpublished photo must disappear promptly. `updateTag` called outside a Server Action throws, so a shared helper must not mix the two; keep `updateTag` inline in action modules and `revalidateTag` inline in route handlers.

Mutation inventory that must invalidate (planner: one task each, tests assert the call):
`revalidateSurfaces()` in `collection-actions.ts` (covers add, remove, reorder, setLayout, setPhotoPublished, createCollection, updateCollection, deleteCollection — add the tag call there, one place), `deletePhoto` (becomes soft delete), `restorePhoto`, `purgePhoto`, `emptyTrash`, upload `POST /api/photos` (currently has NO revalidation at all because every public page is dynamic via `connection()`; cached readers change that), cron purge (does not change public data; optional).

### Pattern 3: Cache backing on Vercel (decision needed)
Plain `'use cache'` is in-memory per instance; on serverless "entries typically don't persist across requests", and the default handler's tag state is local ("calling `revalidateTag()` on one instance does not affect others") [CITED: use-cache.md "Runtime caching considerations"; cacheHandlers.md "Distributed Tag Coordination"]. Vercel documents `'use cache: remote'` as the directive that stores output in the regional Vercel Runtime Cache, invalidated by tag with global propagation [CITED: vercel.com/docs/runtime-cache]. Recommendation: use `'use cache: remote'` on the public readers, `cacheLife("hours")` as a backstop. Cost: one runtime-cache read per request (2 MB item limit is irrelevant; payloads are id lists). Entries are keyed by build, so each deploy starts cold (acceptable). Plan a preview-deployment check: trash a photo, reload the public page several times, confirm it disappears. Whether `'use cache: remote'` falls back cleanly under `next start`/local dev with no remote handler is `[ASSUMED]`; `next build` will surface a hard error if not.
Also: pages keep `await connection()`; do NOT remove it in this phase (dropping it turns `/photos/[album]` into a PPR shell that needs Suspense and `generateStaticParams`, a separate change).

### Pattern 4: Soft-delete filters
`src/lib/soft-delete.ts`:
```ts
export const NOT_DELETED = { deletedAt: null } as const;
export const PUBLIC_PHOTO = { published: true, deletedAt: null } as const; // replaces `{ photo: { published: true } }` fragments
export const TRASH_RETENTION_DAYS = 30;
```
Read-path inventory (every one needs `deletedAt: null` unless noted):
- `src/lib/photo-queries.ts`: all six readers; `getPublicAlbumCards` must also select `coverPhoto.deletedAt` and fall back to first non-deleted photo when the cover is trashed; `_count` uses a filtered `where`; `getUncollectedPhotos` (dashboard picker) must exclude trashed.
- `src/app/sitemap.ts`: `photos: { some: { photo: PUBLIC_PHOTO } }`.
- `src/app/api/images/[...path]/route.ts`: see Image proxy below.
- Dashboard: `dashboard/page.tsx` (count + recent), `photos/page.tsx` (list + count), `photos/featured/page.tsx` (collection include + library `allPhotos`), `memorial/media/page.tsx` (same), `memorial/page.tsx` and `albums/page.tsx` (`_count.photos` → filtered count), `albums/[id]/page.tsx` (`include.photos.where`).
- Actions: `collection-actions.ts` `addPhotoToCollection`/`loadPhotoOwner` must reject a trashed photo (`NOT_FOUND`); `reorderCollectionPhoto` member count; featured-cap count (see Open Questions).
- `src/app/api/photos/route.ts` featured-cap count.
- `scripts/regen-thumbnails.ts` and `src/lib/thumbnail-regen.ts`: leave including trashed rows (objects still exist and a restore needs them).
A source-scan test (like `cover-photo-fk.test.ts`) should fail if any listed file reads `photo` without `deletedAt`.

Trashing a photo does NOT touch `CollectionPhoto`, `Collection.coverPhotoId`, `published`, or R2. Hard delete (purge) relies on the existing FKs: `CollectionPhoto` cascades, `coverPhotoId` is `SET NULL`.

sortOrder interactions: `max(sortOrder)+1` must be computed over ALL members including trashed ones (so a restore can never collide). `reorderCollectionPhoto` receives only visible ids; to keep trashed members' slots, assign the new order into the sorted set of sortOrder values the visible members already occupy ("slot-preserving reorder") instead of 0..k-1. Add a deterministic tiebreak `orderBy: [{ sortOrder: "asc" }, { id: "asc" }]` on every sortOrder read.

### Pattern 5: sortOrder allocation
```ts
// collection-actions.ts addPhotoToCollection: replace count() at line 89 and move into the transaction
async function nextSortOrder(tx: Prisma.TransactionClient, collectionId: string) {
  const { _max } = await tx.collectionPhoto.aggregate({ where: { collectionId }, _max: { sortOrder: true } });
  return (_max.sortOrder ?? -1) + 1;
}
```
The Featured cap check must keep using a COUNT (not max). Do both album and surface branches inside `prisma.$transaction`. Same fix in `src/app/api/photos/route.ts` lines 210-218 (the lookup runs before `processImage` by design — keep it before, but use `aggregate` max+1; the nested `collections.create` then writes it). Concurrent adds can still tie (no unique constraint on `(collectionId, sortOrder)`; a unique index would break the reorder transaction that rewrites values); the tiebreak above makes ties harmless. Test mock `prismaMock.collectionPhoto` lacks `aggregate` and `$transaction` callback support must be checked; extend the mock in Wave 0.

### Pattern 6: SortablePhotoGrid prop sync
`useState(initialItems)` never updates after `router.refresh()`. Smallest correct fix: keep the component but have a thin exported wrapper compute a key from the server order and remount the inner grid:
```tsx
export function SortablePhotoGrid(props: Props) {
  const key = props.items.map((i) => `${i.photoId}:${i.layout}:${i.caption ?? ""}`).join("|");
  return <SortablePhotoGridInner key={key} {...props} />;
}
```
Remounting on server change is intended (server is the source of truth after a refresh); optimistic updates in between are local state and unaffected. Existing tests render `<SortablePhotoGrid collectionId items />`, so the public API stays identical.

### Pattern 7: Dashboard pagination
`photos/page.tsx`: accept `searchParams: Promise<{ page?: string }>`; parse with zod (`z.coerce.number().int().min(1).catch(1)`); `PAGE_SIZE = 48`; `findMany({ where: NOT_DELETED, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: PAGE_SIZE })` plus `count({ where: NOT_DELETED })`; if page > totalPages redirect to last page; render `@/components/ui/pagination` (already installed) with `?page=` links (`href`, not onClick; server component). Offset is fine at this size; the `id` tiebreak keeps pages stable.

### Pattern 8: Collection form (DATA-03)
Confirmed in installed source: for Standard Schema validators `field.state.meta.errors` holds issue objects (`{ message, path }`), so `errors.join(", ")` renders `[object Object]`. Fix with a tiny helper (e.g. in `src/lib/form-utils.tsx`): `errors.map((e) => typeof e === "string" ? e : e?.message).filter(Boolean).join(", ")`. Submit gating: replace the racy `form.handleSubmit(); if (!form.state.isValid) return;` with `useForm({ onSubmit })` and `await form.handleSubmit()`, and disable the button with `<form.Subscribe selector={(s) => s.canSubmit}>`; `useZodForm` would take an `onSubmit` option. On submit TanStack runs the change validators too, so an untouched empty title shows "Title is required" (the case the audit flagged). Server error `SLUG_TAKEN` and the new `SLUG_RESERVED` code render as a field error on Title (add `SLUG_RESERVED` to `ACTION_ERROR_CODES` and `ACTION_ERROR_COPY`), keeping the toast for unexpected failures. `collection-form.test.tsx` exists and mocks `useRouter`; extend it.

### Pattern 9: Slug generation
`src/lib/slug.ts` (pure, unit-testable):
- `slugify`: NFKD normalise, strip combining marks (`/\p{M}/gu`), lowercase, non-alphanumerics → `-`, trim `-`, cap at 60 chars; empty result → `"album"`.
- `RESERVED_SLUGS`: the surface slugs (`memorial`, `featured`, import `FEATURED_SLUG`) — verified there are no other static segments under `/photos/` (only `[album]/`), so no further route-reserved words exist today [VERIFIED: `ls src/app/(public)/photos`]. Optional defensive extras (`new`, `all`) are `[ASSUMED]` unnecessary.
- Uniqueness: query `slug startsWith base`, choose the lowest free `base`, `base-2`, `base-3`…; then `create`; on `P2002` retry with the next suffix (bounded, e.g. 10 tries) to survive races. A title whose slug is reserved returns `SLUG_RESERVED` (a typed error) rather than silently suffixing, per the CONTEXT discretion note.
Current behaviour for context: `createCollection` returns `SLUG_TAKEN` for any collision including the surface slugs (opaque for a user typing "Featured").

### Pattern 10: Canonical host (DATA-07)
New `src/lib/site.ts`: `export const SITE_URL = "https://www.thehudsonfam.com";`. Replace every site below (all hard-coded sites, from grep):
- `src/app/layout.tsx` lines 11 (`metadataBase`) and 15 (`openGraph.url`)
- `src/app/sitemap.ts` line 5 (local const)
- `src/app/robots.ts` line 15
- `src/app/(public)/richard-hudson-sr/page.tsx` lines 8, 60, 67, 107, 123, 127, 134, 135
Tests that pin the apex and must be updated: `src/__tests__/prod-readiness.test.ts` lines 187 and 381; `src/__tests__/lib/robots-sitemap.test.ts` lines 26, 52-58, 66-67.
**Do NOT change** `src/lib/auth-origins.ts` `PRODUCTION_URL = "https://thehudsonfam.com"` (line 48): it is the registered Google OAuth redirect origin and its doc comment explains the apex→www hand-off; changing it breaks sign-in. Its trusted-origins list already contains both hosts. `EMAIL_FROM` and the email footer text (`email-templates.ts`) are an email domain and display text, not site URLs; leave as is. Add a test that no `.ts/.tsx` under `src/app` contains the apex literal.

### Pattern 11: attachDatabasePool
`@prisma/adapter-pg` accepts a `pg.Pool` (`this.externalPool = poolOrConfig`; `connect()` reuses it and registers its `error` listener) [VERIFIED: adapter-pg/dist/index.js lines 793-826]. So build the pool yourself:
```ts
// src/lib/prisma.ts
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";

const pool = new Pool({
  connectionString: withStrictSsl(process.env.DATABASE_URL),
  max: 10,
  min: 0,                       // was 2: warm min connections defeat idle release
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 5_000,     // was 30_000; see pitfall
  maxLifetimeSeconds: 1800,
  statement_timeout: 30_000,
  idle_in_transaction_session_timeout: 60_000,
});
attachDatabasePool(pool);
const adapter = new PrismaPg(pool, { onPoolError: ..., onConnectionError: ... });
```
How it works [VERIFIED: @vercel/functions db-connections/index.js]: on every pool `release` it calls `waitUntil` for `idleTimeoutMillis + 100 ms` (capped by the invocation deadline), so the instance stays alive until idle connections close; it is a no-op unless `VERCEL_URL` and `VERCEL_REGION` are set (local, CI, tests unaffected). With `idleTimeoutMillis: 30_000` every request could pin the function ~30 s; with `min: 2` connections never close. Hence the lowered values (a behavioural tune the planner should call out). Keep the `globalThis` singleton so dev HMR does not create pools. Tests mock `@/lib/prisma`, so no test change beyond a static guard.

### Anti-Patterns to Avoid
- **Prisma extension for soft delete:** misses nested filters (see Alternatives).
- **`prisma migrate dev --create-only` for the enum conversion:** Prisma generates `DROP COLUMN` + `ADD COLUMN` for String→enum, destroying data. Hand-author SQL.
- **`rclone sync`:** propagates main-bucket deletions to the backup, defeating it. Use `copy`.
- **Uploading the dump with `actions/upload-artifact`:** artifacts on a public repo are downloadable by anyone. Never.
- **Deleting R2 objects before the DB row on purge:** a concurrent Restore would then resurrect a row with no objects. DB-guarded delete first, R2 second.
- **`revalidateTag(tag)` single-arg or `profile: "max"`:** deprecated / serves stale deleted photos.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Pool idle release on Fluid | Custom keep-alive timers | `attachDatabasePool` | Hooks `release` + `waitUntil` with deadline handling |
| Cache invalidation across instances | Own revalidation endpoint/Redis | `cacheTag` + `updateTag`/`revalidateTag` (+ `'use cache: remote'`) | Platform-coordinated |
| Constant-time secret compare | `===` on bearer | `crypto.timingSafeEqual` over SHA-256 digests | Avoids timing leak and length mismatch throw |
| Pagination UI | Custom pager | `@/components/ui/pagination` | Already installed (CLAUDE.md: integrate, never remove) |
| Confirm dialogs | Custom modal | `AlertDialog` (as `photo-actions.tsx` does) | Existing pattern |
| R2 bucket copy | Custom script walking objects | `rclone copy --checksum` | Handles listing, retries, multipart |
| DB backup format | SQL text dumps | `pg_dump -Fc` + `pg_restore` | Selective restore, compressed |
| Slug diacritics | Regex tables | `normalize("NFKD")` + `\p{M}` | Built in |

**Key insight:** every component here has a platform or library answer; the custom code is limited to filters, a purge helper and glue.

## Runtime State Inventory

> Not a rename phase. The inventory below covers state the schema/host changes touch.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Production `user.role`, `Collection.kind`, `InviteToken.role` text values (unknown distribution; the Better Auth admin plugin default is `"user"` if any row predates `defaultRole: "member"`); possible `Photo.uploadedById` values with no `user` row (e.g. the `seed-content.ts` literal `"seed"`); `Collection.createdById` backfilled to the owner in 20261206210000; surface rows `memorial`/`featured` exist in prod but were created outside migrations | Run the read-only pre-check queries below via the owner/Neon console BEFORE writing migration SQL. Data fix (map unknown roles to `member`, reassign orphan photos to the owner) is a separate owner-confirmed step. |
| Live service config | Vercel: needs new env `CRON_SECRET` (Production). Cloudflare: new backup bucket + two R2 API tokens. GitHub: repo secrets for the backup job. Neon: read-only role | Owner actions, listed in the runbook; Claude never handles values |
| OS-registered state | None — verified: no cron/launchd/pm2 on the dev Mac is involved; scheduling is Vercel Cron + GitHub Actions | none |
| Secrets/env vars | New names: `CRON_SECRET` (app), backup secrets (names chosen at plan time, e.g. `BACKUP_DATABASE_URL`, `R2_SRC_*`, `R2_BACKUP_*`). No existing name changes | add `CRON_SECRET` to CLAUDE.md (local) and `src/lib/env.ts` (optional-in-dev, enforced on Vercel production) |
| Build artifacts | `generated/prisma/` regenerates on `bun install` (postinstall) after schema edits; enum types appear in `generated/prisma/enums` | run `bunx prisma generate` after each schema change |

**Read-only pre-check queries (SELECT only; the Neon MCP was not available to this research session, so these are unexecuted):**
```sql
SELECT role, count(*) FROM "user" GROUP BY role ORDER BY 2 DESC;
SELECT kind, count(*) FROM "Collection" GROUP BY kind;
SELECT role, count(*) FROM "InviteToken" GROUP BY role;
SELECT count(*) AS orphan_photos FROM "Photo" p LEFT JOIN "user" u ON u.id = p."uploadedById" WHERE u.id IS NULL;
SELECT count(*) AS orphan_collections FROM "Collection" c LEFT JOIN "user" u ON u.id = c."createdById" WHERE c."createdById" IS NOT NULL AND u.id IS NULL;
SELECT count(*) AS orphan_invite_creators FROM "InviteToken" i LEFT JOIN "user" u ON u.id = i."createdBy" WHERE u.id IS NULL;
SELECT count(*) AS orphan_invite_users FROM "InviteToken" i LEFT JOIN "user" u ON u.id = i."usedById" WHERE i."usedById" IS NOT NULL AND u.id IS NULL;
SELECT id, slug, kind, title FROM "Collection" WHERE slug IN ('memorial','featured');
SELECT sortOrder_dups FROM (SELECT "collectionId", "sortOrder", count(*) AS sortOrder_dups FROM "CollectionPhoto" GROUP BY 1,2 HAVING count(*) > 1) d;
```

## Migrations (hand-authored; owner applies each; none auto-applied)

Split into four so each is an independently confirmable, independently atomic step and old prod code stays compatible as long as possible. Names use the existing `YYYYMMDDHHMMSS_slug` convention and must sort A < B < C < D.

**C — soft delete column (additive, apply first, safe with old code):**
```sql
ALTER TABLE "Photo" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "deletedById" TEXT;
CREATE INDEX "Photo_deletedAt_idx" ON "Photo"("deletedAt");
```
(`deletedById` has no FK, or an FK `ON DELETE SET NULL`; the planner may include it in B instead. It is audit-only.)

**A — enums (data-bearing; pre-check first):**
```sql
-- guard: abort with a readable error if unknown values exist (migration runs as one implicit transaction on Postgres [ASSUMED])
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "Collection" WHERE "kind" NOT IN ('album','surface')) THEN
    RAISE EXCEPTION 'Collection.kind has values outside (album, surface)'; END IF;
END $$;
CREATE TYPE "CollectionKind" AS ENUM ('album','surface');
ALTER TABLE "Collection" ALTER COLUMN "kind" DROP DEFAULT;
ALTER TABLE "Collection" ALTER COLUMN "kind" TYPE "CollectionKind" USING ("kind"::text::"CollectionKind");
ALTER TABLE "Collection" ALTER COLUMN "kind" SET DEFAULT 'album';

CREATE TYPE "UserRole" AS ENUM ('owner','admin','member');
-- normalise exactly as the app's toRole() already does, so behaviour is unchanged
UPDATE "user" SET "role" = CASE WHEN "role" IN ('owner','admin') THEN "role" ELSE 'member' END WHERE "role" IS NOT NULL AND "role" NOT IN ('owner','admin','member');
ALTER TABLE "user" ALTER COLUMN "role" TYPE "UserRole" USING ("role"::text::"UserRole");

CREATE TYPE "InviteRole" AS ENUM ('member','admin','owner');
ALTER TABLE "InviteToken" ALTER COLUMN "role" DROP DEFAULT;
UPDATE "InviteToken" SET "role" = 'member' WHERE "role" NOT IN ('member','admin','owner');
ALTER TABLE "InviteToken" ALTER COLUMN "role" TYPE "InviteRole" USING ("role"::text::"InviteRole");
ALTER TABLE "InviteToken" ALTER COLUMN "role" SET DEFAULT 'member';
-- redundant indexes
DROP INDEX "Photo_uploadedById_idx";        -- audit IN-03, prefix of (uploadedById, createdAt)
DROP INDEX "InviteToken_token_idx";         -- redundant with the unique index on token
```
Schema side: `enum CollectionKind { album surface }`, `enum UserRole { owner admin member }`, `enum InviteRole { member admin owner }`, `User.role UserRole?` (stays nullable), `Collection.kind CollectionKind @default(album)`, `InviteToken.role InviteRole @default(member)`; remove `@@index([uploadedById])` and `@@index([token])`. `src/__tests__/lib/cover-photo-fk.test.ts` asserts `@@index([uploadedById])` is still present ("locks the redundant index in" per 43-REVIEW IN-03) — it must be edited in the same task. The `InviteToken` enum values beyond `member` are never written (D-10 invites always member), so keeping all three is harmless; the planner may restrict to the values that exist.

**B — foreign keys (pre-check mandatory):**
```sql
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "Photo" p LEFT JOIN "user" u ON u.id = p."uploadedById" WHERE u.id IS NULL) THEN
    RAISE EXCEPTION 'orphan Photo.uploadedById rows exist; reassign first'; END IF;
END $$;
ALTER TABLE "InviteToken" ALTER COLUMN "createdBy" DROP NOT NULL;
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InviteToken" ADD CONSTRAINT "InviteToken_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InviteToken" ADD CONSTRAINT "InviteToken_usedById_fkey" FOREIGN KEY ("usedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```
For the nullable-column FKs (`Collection.createdById`, `InviteToken.usedById`) pre-clean orphans by `UPDATE ... SET col = NULL WHERE col IS NOT NULL AND NOT EXISTS (...)` only with owner confirmation of the counts. Schema: add `User` back-relations (`photos Photo[]`, `createdCollections Collection[]`, `createdInvites`/`usedInvites InviteToken[]` with named relations) and `InviteToken.createdBy String?`. `Photo(uploadedById)` is already covered by the composite index, and `Collection(createdById)` by `Collection_createdById_idx`. Better Auth's Prisma adapter is unaffected by extra relation fields (it queries by model/field names). Side effect to handle: `prisma/seed-content.ts` writes `uploadedById: "seed"` and now violates the FK; it also targets `DIRECT_DATABASE_URL` (prod). See Scripts audit.

**D — surface seed (idempotent; must sort after A because of the enum cast):**
```sql
INSERT INTO "Collection" ("id","slug","title","kind","createdAt") VALUES
  ('surface-memorial','memorial','Memorial','surface'::"CollectionKind", CURRENT_TIMESTAMP),
  ('surface-featured','featured','Featured','surface'::"CollectionKind", CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
```
`Collection.id` has only a Prisma-side `@default(cuid())` (no DB default; verified in 20260625190009), so the id must be supplied. Prod already holds both rows under unknown ids; `ON CONFLICT ("slug")` (valid because `Collection_slug_key` is unique) leaves them untouched. All other columns are nullable or defaulted; `createdById` stays NULL ("owner-managed"). Titles are display text only (surfaces are not rendered with their title on public pages) and are `[ASSUMED]`. Dashboard code reads these rows by slug (`FEATURED_SLUG`, `"memorial"`), never by id.

**Verification without touching Neon:** a local Docker Postgres 18 (docker 29.10.2 is installed) rehearses everything: apply existing migrations up to `20261211180000_add_rate_limit`, insert fixture rows in the OLD shapes (including a stray `role = 'user'`, a non-owner photo uploader), apply A–D with `DIRECT_DATABASE_URL=postgresql://…@localhost:…/scratch bunx prisma migrate deploy` (set explicitly on the command line so `prisma.config.ts` cannot fall back to `.env.local`), then `bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` must exit 0 (no drift), and re-running D must insert nothing. Then the same on a throwaway Neon branch only with owner go. [VERIFIED: `prisma migrate diff` flags in 7.10.1 help output; shadow-database-based `--from-migrations` is not needed.]

**Rollout ordering hazard:** after A is applied, the still-running pre-merge production code writes `role`/`kind` as plain strings through a client generated without the enum; whether Postgres accepts those params into an enum column through `adapter-pg` is `[ASSUMED]` (likely fine because text parameters coerce, but unproven). Writes are rare (collection create, invite create, sign-up). Mitigation: apply A immediately before merging/deploying, and rehearse a write on the throwaway branch.

### Enum vs Better Auth `user.role` (D-05 answer)
- Better Auth's admin plugin declares `user.role` as `type: "string", required: false, input: false` and parses multi-roles by joining with commas (`parseRoles`: `roles.join(",")`) [VERIFIED: dist/plugins/admin/schema.mjs, routes.mjs line 23-24, 78].
- In this app every `/admin/*` endpoint is disabled for all callers (`guardAuthPaths`, auth.ts comment), sign-up role is forced to `"member"` by `inviteGateBefore`, and the only other role writers are `prisma.user.update({ role: "owner" })` in `auth-hooks.ts` (lines 269, 314). A comma-joined value therefore cannot be produced, and the three legal values are exactly the enum members.
- Better Auth passes the role string through its Prisma adapter, and Prisma accepts an enum member given as a string at runtime. The generated enum TypeScript type is a literal union, so `"owner"` literals in `auth-hooks.ts` and `seed.ts` type-check.
**Recommendation: a native Postgres enum `UserRole` (nullable) is safe here and satisfies DATA-04 literally.** Residual risks (low): a future `defaultRole` change or re-enabled admin endpoints writing a value outside the enum fails loudly at the DB; the `[ASSUMED]` old-code write behaviour above. The CHECK-constraint alternative (`ALTER TABLE "user" ADD CONSTRAINT user_role_check CHECK ("role" IN ('owner','admin','member'))`, Prisma type stays `String?`) is the zero-Better-Auth-risk fallback if the throwaway-branch rehearsal shows any problem.

## Soft Delete, Trash, Purge Design (DATA-06)

**Schema:** `Photo.deletedAt DateTime?`, `Photo.deletedById String?`, `@@index([deletedAt])`.

**deletePhoto** (`dashboard-actions.ts` 111-148): keep `requireRole(["owner","admin"])`; replace `findUnique` + `delete` + R2 cleanup with `updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), deletedById: session.user.id } })`, `count === 0` → `NOT_FOUND`; no R2 call. Update the AlertDialog copy in `photo-actions.tsx` ("Delete photo?" / "permanently delete") to "Move to Trash" language and the success toast; `photo-actions.test.tsx` pins current copy.

**Who can delete (flag for planner):** `canDeletePhoto` returns `isAdminish(actor)`, so members cannot delete today, contradicting CONTEXT D-08's "members can still delete their own photos as today". Admin deletes land in the owner's Trash. Recommendation: keep `canDeletePhoto` unchanged (do not widen deletion rights in a data-integrity phase) and treat the D-08 sentence as describing admin deletes.

**Trash page** `/dashboard/photos/trash` (owner only: `await connection(); await requireRole(["owner"])` itself): grid or `DataTable` of `deletedAt != null` photos ordered `deletedAt desc`, with deletion date, `daysLeft = max(0, ceil((deletedAt + 30d − now)/1d))` in a `Badge`, Restore button, Delete permanently (AlertDialog), Empty Trash (AlertDialog). Link from the Photos page (owner only). Server actions in `trash-actions.ts`: `requireRole(["owner"])` → `idSchema.safeParse` → act → `updateTag` → `ActionResult`. `restorePhoto`: `updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, deletedById: null } })`; memberships, caption, layout, sortOrder and cover pointers are untouched, so the photo returns to the same albums and positions; if its album was deleted meanwhile the cascade already removed the membership and it reappears under "All Photos".

**Image proxy** (`api/images/[...path]/route.ts`): select `deletedAt`; if trashed and the session is not an owner → `404` with `NO_STORE_HEADERS` (not the placeholder redirect); if trashed and the viewer is the owner → stream with `AUTH_IMAGE_HEADERS` (`private, no-store`, `noindex`), so the Trash view can render thumbnails (needed; D-06 says "not found", so this owner exception is a recommended refinement and should be confirmed). Existing public cache note: a published photo's image may stay in the Vercel CDN up to 55 min after trashing; this is the already-accepted delete policy (`image-cache.ts`), but the runbook should state that Trash is not an instant takedown. `images-auth.test.ts` needs new cases.

**Purge helper** `src/lib/trash.ts` (server-only), used by the cron and the owner actions:
1. select candidates (`deletedAt < cutoff`, or by id, or all trashed for Empty Trash), `take: 100`, selecting `id, originalPath`;
2. per row: `deleteMany({ where: { id, deletedAt: { not: null } } })` (the guard makes a concurrent Restore win: count 0 → skip, leave R2 alone); cascades remove `CollectionPhoto`, the cover FK nulls itself;
3. only when count was 1: `deleteImageFiles(id, originalPath)` (existing helper; batch DeleteObjects, ignores NoSuchKey, throws on real per-object errors) in try/catch; failures are logged with `errorSummary` and counted, never thrown, never include keys in the HTTP response;
4. return `{ purged, failed, remaining }`. The backup bucket still holds a copy of purged objects by design.

**Cron route** `src/app/api/cron/purge-trash/route.ts` (GET; Vercel Cron issues GET [CITED: vercel.com/docs/cron-jobs/manage-cron-jobs]):
```ts
import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  const ok = !!secret && timingSafeEqual(
    createHash("sha256").update(given).digest(),
    createHash("sha256").update(`Bearer ${secret}`).digest());
  if (!ok) return new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
  const result = await purgeExpiredTrash();
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
```
Reading `request.headers` makes the handler dynamic under Cache Components (prerendering stops on request-object access) [CITED: getting-started/route-handlers.md]; do NOT add `export const dynamic` (unsupported with `cacheComponents`). `vercel.json`: `{ "crons": [{ "path": "/api/cron/purge-trash", "schedule": "17 6 * * *" }] }` (UTC). Facts [CITED: vercel.com/docs/cron-jobs]: Pro = per-minute precision (Hobby would be ±59 min), crons run only on production deployments, delivery is best effort and may repeat, failures are not retried, redirects are not followed (so no `trailingSlash`; the project has none). The handler is idempotent and reconciliation-based (everything older than 30 days is picked up whichever day a run lands). `CRON_SECRET` must be set in Vercel Production by the owner (a deployment captures it at build; a redeploy is needed after setting it; use letters/digits only). Whether the cron request goes to the deployment directly or via the apex 308 redirect (which cron does not follow) is `[ASSUMED]` to be the former; the runbook must tell the owner to confirm the first scheduled run returns 2xx in the Vercel Cron Jobs log tab. Locally verify by calling the route with a test secret.

## Backup and Restore (DATA-06, D-11..D-15)

### Workflow `.github/workflows/backup.yml`
- Triggers: `schedule` (e.g. `23 7 * * *`, off the hour) + `workflow_dispatch`. Top-level `permissions: { contents: read }`. `concurrency: { group: backup, cancel-in-progress: false }`. `timeout-minutes: 30`. No `pull_request` trigger. Note: GitHub disables scheduled workflows on a public repo after 60 days without repository activity [ASSUMED; GitHub documented behaviour] — mention in the runbook, and add a last-successful-backup check to the monthly routine.
- Actions pinned by full SHA with a trailing version comment, reusing the SHAs already in `ci.yml` (`actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10 # v6.0.3`). `src/__tests__/lib/package-hygiene.test.ts` already inspects `ci.yml`; add a static test for `backup.yml` (all `uses:` are 40-hex SHAs; no `upload-artifact`; has `schedule`; `permissions: contents: read`; no `set -x`).
- Postgres client: Neon says use an unpooled endpoint (host without `-pooler`) and a `pg_dump` matching the server major [CITED: neon.com/docs/manage/backup-pg-dump, backup-pg-dump-automate]. Server is PG 18 (per task brief); install `postgresql-client-18` from the PGDG apt repository (`apt.postgresql.org`, `noble-pgdg`) on `ubuntu-latest` and fail the job if `pg_dump --version` major < server major (`SHOW server_version_num` check). Neon's own example installs PGDG `postgresql-${PG_VERSION}` the same way.
- Dump: `pg_dump --format=custom --no-owner --no-privileges --exclude-table-data='public.session' --exclude-table-data='public.verification' --exclude-table-data='public."rateLimit"' --dbname "$BACKUP_DATABASE_URL" --file hudsonfam.dump` with `set -euo pipefail`; then `pg_restore --list hudsonfam.dump > /dev/null` as a corruption check. Excluding session/verification/rate-limit data keeps live tokens out of long-lived backups; `account` (password hashes) is kept so email/password users can be restored `[ASSUMED]` quoting of the camelCase table pattern works, verified in the restore rehearsal. The connection string comes only from a secret environment variable, never echoed.
- Never upload the dump as a GitHub artifact (public repo). Upload straight to the backup bucket with rclone under `db/hudsonfam-<UTC yyyymmddThhmmssZ>.dump`.
- Retention (keep 30): after a successful upload list `db/`, sort names (timestamp sorts lexically), delete everything but the newest 30; never prune when the upload step failed. (An R2 lifecycle rule is a possible alternative but count-based pruning stays correct when nightly runs fail for weeks.)
- R2 copy: install a pinned rclone release and verify its published SHA256 in the job (resolve version + hash at plan time; do not pipe an install script). Two remotes via environment config, no config file in the repo: `src` with a token that is Object Read-only on the main bucket, `dst` with a token that is Object Read & Write on the backup bucket. Command: `rclone copy src:<main> dst:<backup>/r2 --checksum --transfers 8 --s3-no-check-bucket`. Streaming through the runner is required because server-side copy needs one credential valid on both buckets. R2 tokens: only the Object permissions can be scoped to specific buckets, and Cloudflare's docs do not confirm per-bucket mixed permission levels in one token [CITED: developers.cloudflare.com/r2/api/tokens/], so use two tokens to honour D-13 ("read main, write backup"). `rclone copy` never deletes, so purged/trashed photos persist in the backup (stated in the runbook; see Open Questions). R2 has no bucket versioning [CITED: developers.cloudflare.com/r2/api/s3/api/].
- Secrets (names chosen to avoid collision with app env; owner creates all values): `BACKUP_DATABASE_URL`, `R2_ACCOUNT_ID`, `R2_SRC_ACCESS_KEY_ID`, `R2_SRC_SECRET_ACCESS_KEY`, `R2_SRC_BUCKET`, `R2_DST_ACCESS_KEY_ID`, `R2_DST_SECRET_ACCESS_KEY`, `R2_DST_BUCKET`. Fork PRs cannot read secrets; the job never runs on PRs.
- Failure visibility: GitHub emails the repo owner on scheduled-run failure by default `[ASSUMED]`; add an explicit non-zero exit on every failure and a job summary with object counts and dump size (no names of secrets, no hostnames).

### Read-only database role (owner executes in the Neon SQL console)
Neon's documented read-only pattern [CITED: neon.com/docs/manage/roles]; roles created with SQL get no `neon_superuser` membership, so grant explicitly:
```sql
CREATE ROLE backup_ro WITH LOGIN PASSWORD '<owner-chosen>';   -- or NOLOGIN then reset via CLI to keep it out of query history
GRANT CONNECT ON DATABASE <db> TO backup_ro;
GRANT USAGE ON SCHEMA public TO backup_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO backup_ro;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO backup_ro;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO backup_ro;   -- run as the role that owns future tables
```
Whether `pg_dump` succeeds with only these grants (it also reads catalogs and, for the custom format, needs table SELECT only) is `[ASSUMED]` and is proven by the first `workflow_dispatch` run / the restore rehearsal. The new `Photo.deletedAt`/enum migrations create new types and columns; tables keep the grants, but enum types need no grant for dumping.

### Runbook `docs/backup-restore-runbook.md` (D-14) — required sections
1. What is protected where (soft-delete Trash 30 d; Neon PITR 6 h on this project; nightly dump ×30; R2 mirror with no deletions; Trash is not an instant takedown because of the CDN 55-minute window).
2. Recover a deleted photo: Trash → Restore (owner), or after purge restore from the backup bucket.
3. Neon PITR (≤6 h): console branch-from-timestamp (inspect, then restore) or `neon branches restore` with `^self@<timestamp>` and `--preserve-under-name` (restore saves the pre-restore state as `<branch>_old_<timestamp>`) [CITED: neon.com/docs/guides/backup-restore]; then repoint `DATABASE_URL`/`DIRECT_DATABASE_URL` if a new branch is used.
4. Restore from a dump: dump restores need an EMPTY database; a Neon branch inherits parent data, so `CREATE DATABASE restore_check;` inside the throwaway branch (or a new project, per Neon's guide), then `pg_restore -v --no-owner -d "<direct url to that database>" file.dump`; verify; only then plan a cutover.
5. R2 restore: `rclone copy dst:<backup>/r2/<prefix> <target>`; for production the owner uses a write-capable key for the main bucket, restoring only missing keys.
6. Secrets/rotation checklist (owner), and what to do if a backup run fails or the scheduled workflow was auto-disabled.
7. Recorded restore test (D-15): date, source, steps, row counts (Photo, Collection, CollectionPhoto, user, InviteToken, account) compared source vs restored, sample N objects compared by size/checksum, teardown confirmed. No hostnames, ids, emails or credentials in the doc (public repo).

### One-time restore rehearsal (D-15)
Owner runs `workflow_dispatch` once; then: create a throwaway Neon branch, `CREATE DATABASE restore_check` there, `pg_restore` the latest dump into it, compare counts with the read-only role on the source, `rclone copy` a sample of `dst:<backup>/r2` to a scratch prefix (or scratch bucket) and `rclone check` against the main bucket, record results in the runbook, delete the branch and scratch objects. Never write to the production database or main bucket. Claude prepares commands; the owner runs every Neon/R2/GitHub-secret step.

## Scripts audit (DATA-09)
| Script | Hard-coded prod IDs / prod writes | Action |
|--------|----------------------------------|--------|
| `scripts/fix-photo-data.ts` | Yes: orphan photo id, real photo id, album id; deletes and updates against `.env.local` DB | Delete |
| `scripts/verify-db-state.ts` | Yes: same ids | Delete; also remove `"verify:db"` from `package.json` |
| `scripts/round-trip-verify.ts` | No ids; writes then deletes random-UUID test objects in the PROD bucket via `.env.local` | Keep (`verify:roundtrip`); optional: refuse unless `--confirm`, since it touches prod R2 |
| `scripts/regen-thumbnails.ts` | No ids; dry-run by default, `--apply` overwrites derived objects in prod | Keep; already guarded by `--apply`; header comment still says "immutable 1 year" (stale, optional touch-up) |
| `scripts/optimize-scan.ts`, `recipes-status.ts`, `scaffold-recipe.ts` | No ids, no DB/R2 writes found by grep | Keep |
| `prisma/seed-content.ts` (`seed:content`) | Writes sample photos with `uploadedById: "seed"` to `DIRECT_DATABASE_URL` (prod) when `Photo` count is 0; will violate the new FK | Delete (or guard behind an explicit flag and use a real user id); recommended delete, history keeps it. Also drop the `"seed:content"` script entry. |
| `prisma/seed.ts` | Read-only owner check | Keep |
`docs/superpowers/plans/2026-06-25-photo-collections.md` mentions the scripts historically; leave. Add a test asserting `scripts/` and `prisma/` contain no UUID or cuid literals and that the two files are gone.

## Common Pitfalls

### Pitfall 1: String→enum migration generated by Prisma drops data
**What goes wrong:** `migrate dev` emits `DROP COLUMN "role"; ADD COLUMN "role" "UserRole"`. **Avoid:** hand-author with `ALTER COLUMN … TYPE … USING`, rehearse on local Docker with old-shape fixtures, finish with `migrate diff --exit-code`. **Warning sign:** any generated migration containing `DROP COLUMN` for these fields.

### Pitfall 2: Cached readers serve stale data after a mutation on another instance
**What goes wrong:** plain `'use cache'` is per-instance memory. **Avoid:** `'use cache: remote'` + `updateTag`/`revalidateTag(tag, { expire: 0 })`; `cacheLife("hours")` as a backstop; preview verification.

### Pitfall 3: Upload route never invalidates
**What goes wrong:** `POST /api/photos` has no revalidation today; new public photos would not appear until TTL. **Avoid:** `revalidateTag` in the route (route handlers cannot use `updateTag`).

### Pitfall 4: Trashed photo still visible through a path that was missed
**What goes wrong:** nested relation filters (`photo: { published: true }`) are easy to miss. **Avoid:** shared `PUBLIC_PHOTO` constant, the file inventory above, and a source-scan test. Cover photo of a trashed photo must not be shown (album cards select `coverPhoto.deletedAt`).

### Pitfall 5: Reorder with hidden trashed members re-creates duplicate sortOrder
**Avoid:** slot-preserving reorder + `max+1` over all members + id tiebreak.

### Pitfall 6: `PRODUCTION_URL` changed to www
**What goes wrong:** Google OAuth `redirect_uri_mismatch`. **Avoid:** leave `auth-origins.ts` alone; test pins it.

### Pitfall 7: `attachDatabasePool` pins the function
**What goes wrong:** `idleTimeoutMillis: 30_000` + `min: 2`. **Avoid:** `idleTimeoutMillis ≈ 5_000`, `min: 0`; use `@vercel/functions` ≥ 3.12.3 (earlier versions break Cache Components prerender).

### Pitfall 8: Backup leakage and silent breakage
Public-repo artifact download, `set -x` leaking secrets, `rclone sync` deleting backups, auto-disabled schedule after 60 inactive days, `pg_dump` older than the server, pooled endpoint. **Avoid:** see workflow rules; static workflow test; runbook checks.

### Pitfall 9: Cron secret handling
Unset `CRON_SECRET` must reject everything (`!!secret` in the check); `===` leaks timing and `timingSafeEqual` throws on unequal lengths (hash both sides first); redeploy after setting the secret.

### Pitfall 10: Tests mock `next/cache` without the new functions
`collection-actions.test.ts`, `dashboard-actions.test.ts`, `production-bugs.test.ts`, `prod-readiness.test.ts` replace the module wholesale. Add `updateTag`/`revalidateTag` stubs. `prismaMock` also lacks `photo.updateMany`, `photo.deleteMany`, `collectionPhoto.aggregate`, `$transaction` callback form; extend `src/__tests__/mocks/prisma.ts`.

### Pitfall 11: Featured cap and trashed members
See Open Questions; decide once and test.

## Code Examples

### Dashboard list query
```ts
// Source: derived from src/app/(dashboard)/dashboard/photos/page.tsx
const PAGE_SIZE = 48;
const [photos, total] = await Promise.all([
  prisma.photo.findMany({
    where: NOT_DELETED,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { collections: { select: { collectionId: true } } },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  }),
  prisma.photo.count({ where: NOT_DELETED }),
]);
```

### vercel.json
```json
{ "crons": [{ "path": "/api/cron/purge-trash", "schedule": "17 6 * * *" }] }
```

### Safe purge core
```ts
const rows = await prisma.photo.findMany({ where: { deletedAt: { lt: cutoff } }, select: { id: true, originalPath: true }, take: 100 });
for (const r of rows) {
  const { count } = await prisma.photo.deleteMany({ where: { id: r.id, deletedAt: { not: null } } });
  if (count !== 1) continue;                      // restored in the meantime
  try { await deleteImageFiles(r.id, r.originalPath); } catch (e) { failed++; console.error("purge: R2 cleanup failed", { id: r.id }, errorSummary(e)); }
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `revalidateTag(tag)` | `revalidateTag(tag, profile)` / `updateTag(tag)` | Next 16 | single-arg deprecated; `updateTag` only in Server Actions |
| `unstable_cache`, route `dynamic` exports | `'use cache'` + `cacheTag`/`cacheLife`; `dynamic` unsupported with `cacheComponents` | Next 16 | cron/route handlers rely on request-object access to stay dynamic |
| `experimental_attachDatabasePool` | `attachDatabasePool` (old name deprecated alias) | @vercel/functions 3.x | use the stable name |
| Vercel Data Cache | Runtime Cache (`use cache: remote`) | unifying from 2026-10-30 | remote directive is the supported shared cache |

**Deprecated/outdated:** the `regen-thumbnails.ts` header still documents a one-year immutable cache that Phase 44 removed (cosmetic).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `@vercel/functions` is legitimate (slopcheck could not run) | Package Legitimacy | Low (official docs + registry repo), still gated by human-verify checkpoint |
| A2 | `'use cache: remote'` works in `next build`/`next start`/dev without a configured remote handler | Caching | Build error or silent in-memory fallback; verify in `next build` and a preview |
| A3 | Prisma Migrate executes a migration file atomically on Postgres | Migrations | A mid-file failure could leave partial state; rehearse + split into four migrations mitigates |
| A4 | Old production code writing role/kind strings into the new enum columns works through adapter-pg | Migrations rollout | Brief write errors on collection/invite creation between apply and deploy; apply A right before deploy |
| A5 | Cron requests reach the production deployment without crossing the apex→www 308 | Cron | Cron would silently no-op; first run must be checked in the Vercel Cron log |
| A6 | `pg_dump` works with `SELECT`-only role grants on Neon; `--exclude-table-data` pattern for `public."rateLimit"` is accepted | Backup | First backup run fails; proven by workflow_dispatch + rehearsal |
| A7 | Production `user.role` / `kind` / `InviteToken.role` contain only expected values and there are no orphan user references | Runtime State | Migration guard aborts (safe) and a data-fix step is needed; the SELECT queries must be run first (Neon MCP not available to this session) |
| A8 | GitHub auto-disables scheduled workflows after 60 days of repo inactivity, and emails on failure | Backup | Missed-backup risk if wrong in either direction; runbook includes a manual check |
| A9 | Titles `Memorial`/`Featured` for seeded surfaces are acceptable | Migration D | Cosmetic only; prod rows win via ON CONFLICT |
| A10 | `rclone copy --checksum` between R2 buckets works with S3 ETag md5 (single-part uploads) | Backup | Falls back to `--size-only`; verify in the rehearsal |
| A11 | `maxDuration` is not needed for the daily purge (100 rows/run, 3 keys each) | Cron | Timeouts leave work for the next run (idempotent) |

## Open Questions (RESOLVED)

1. **Trash thumbnails vs "image proxy treats trashed as not found" (D-06).** Recommendation: proxy returns 404 to everyone except an owner session, which gets `AUTH_IMAGE_HEADERS`. Needs the owner's nod (small deviation, required for the Trash UI).
   RESOLVED: owner-only proxy exception, private no-store noindex, everyone else 404 (D-18 / plan 47-09).
2. **Who can delete (D-08 wording).** Code: owner/admin only. Recommendation: unchanged; confirm the CONTEXT sentence was loose.
   RESOLVED: delete rights unchanged, owner/admin only via canDeletePhoto; owner confirmed 2026-12-14 (D-08 note / plans 47-03, 47-09).
3. **Featured cap with trashed members.** Option A (recommended): cap counts only non-trashed members; restore may exceed 9 rows but `take: FEATURED_MAX` keeps the public grid at 9 and the dashboard shows the overflow. Option B: count all rows (restore can never overflow, but the owner cannot add a 9th while one sits in Trash).
   RESOLVED: Option A, the cap counts only non-trashed members (D-21 / plans 47-05, 47-06).
4. **Backup R2 retention.** `copy` keeps purged photos forever in the backup bucket. Recommendation: accept and document (privacy note: purge does not erase backups); alternative is a lifecycle expiry on the backup bucket (e.g. 90 days) the owner can add in the Cloudflare dashboard.
   RESOLVED: copy-only, purged photos kept forever in the backup bucket, privacy note in the runbook (D-19 / plan 47-13).
5. **`'use cache: remote'` vs plain `'use cache'`.** Recommendation remote (see Pattern 3). Confirm on the preview.
   RESOLVED: `'use cache: remote'` with a build-time STOP-to-owner fallback and preview confirmation (plan 47-11; preview check in 47-19).
6. **Which role enum shape for `InviteRole`.** Recommendation `member/admin/owner` (matches the legacy column's possible values); planner may narrow after the SELECT results.
   RESOLVED: InviteRole = member/admin/owner, matching the live column (plan 47-01, M2).
7. **Neon plan.** Brief says PITR window is 6 h and Neon lists 6 h as the Free-plan window, so scheduled snapshots (paid) are unavailable; the dump approach stands.
   RESOLVED: nightly pg_dump to the backup bucket, newest 30 kept, Neon PITR 6 h unchanged (D-12 / plan 47-13).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| bun | all | ✓ | 1.4.5 | — |
| Node | tests/build | ✓ | 26.15.0 | — |
| Docker | local migration rehearsal | ✓ | 29.10.2 (daemon state not checked) | throwaway Neon branch (owner go) |
| psql / pg_dump / pg_restore (local) | runbook commands, local rehearsal | ✓ | 19.0 (≥ server 18, fine) | — |
| rclone | local restore rehearsal (CI installs its own) | ✗ | — | `aws s3` with `--endpoint-url`, or install by owner |
| aws CLI | alternative | ✗ | — | rclone |
| Neon MCP / Neon writes | pre-check queries, throwaway branch | not available to this research agent | — | owner runs the SELECT queries / console steps |
| Vercel project settings (`CRON_SECRET`) | cron | owner action | — | cron returns 401 until set (fail closed) |
| Cloudflare backup bucket + tokens, GitHub repo secrets | backup | owner action | — | workflow cannot run until created |

**Missing dependencies with no fallback:** owner-created Cloudflare bucket/tokens, GitHub secrets, Neon read-only role, Vercel `CRON_SECRET` (all explicit owner steps; plans must place `checkpoint:human-action` tasks).
**Missing with fallback:** rclone locally (rehearsal can run `rclone` from a one-off install or `aws s3`).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2 + happy-dom + Testing Library + MSW 3 |
| Config file | `vitest.config.mts`; global mocks in `src/__tests__/setup.ts` (neutralises `cacheLife`/`cacheTag`, keeps real `revalidatePath`/`revalidateTag`) |
| Quick run command | `bun run test src/__tests__/lib/<file>.test.ts` |
| Full suite command | `bun run test` (full suite ≈ 3.4 s; 80 files / 1364 tests at the last baseline) |
| Also gates | `bun run typecheck`, `bun run lint`, `bun run build` (cache directive errors only surface in `next build`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DATA-01 | `addPhotoToCollection` after a removal gets `max+1` (no dup); upload route same; reorder keeps trashed slots; grid remounts on new server order | unit | `bun run test src/__tests__/lib/collection-actions.test.ts src/__tests__/components/sortable-photo-grid.test.tsx src/__tests__/api/photos-upload-atomic.test.ts` | ✅ extend (mock needs `aggregate`) |
| DATA-02 | page param parsing/clamp, 48 per page, no cap, trashed excluded, pagination links | unit/component | `bun run test src/__tests__/lib/dashboard-photos-page.test.tsx` | ❌ Wave 0 |
| DATA-03 | form shows issue messages not `[object Object]`; submit disabled until valid; slug fallback/suffix/reserved/race retry | unit/component | `bun run test src/__tests__/lib/slug.test.ts src/__tests__/components/collection-form.test.tsx src/__tests__/lib/collection-actions.test.ts` | slug ❌ Wave 0; others ✅ extend |
| DATA-04 | schema has the three enums, 4 FKs with right `onDelete`, `createdBy` nullable, redundant indexes gone; migrations A/B contain guards and no `DROP COLUMN`; `migrate diff` empty after local apply | static + manual rehearsal | `bun run test src/__tests__/lib/schema-integrity.test.ts` (+ `prisma migrate diff … --exit-code` on local Docker) | ❌ Wave 0; `cover-photo-fk.test.ts` ✅ edit |
| DATA-05 | migration D uses `ON CONFLICT ("slug") DO NOTHING`, supplies ids, sorts after A; second apply inserts 0 rows (Docker rehearsal) | static + manual | same file as above | ❌ Wave 0 |
| DATA-06 | soft delete sets `deletedAt` and makes no R2 call; restore only by owner; purge guard/cron auth (401 without/with wrong/unset secret, 200 correct); purge order DB-then-R2; Empty Trash; proxy 404 for non-owner, owner stream with private headers; every public reader and dashboard path filters `deletedAt`; backup workflow static guard | unit + static | `bun run test src/__tests__/lib/dashboard-actions.test.ts src/__tests__/lib/trash-actions.test.ts src/__tests__/api/cron-purge-trash.test.ts src/__tests__/api/images-auth.test.ts src/__tests__/lib/soft-delete-filters.test.ts src/__tests__/lib/backup-workflow.test.ts` | partly ❌ Wave 0 |
| DATA-06 (runbook tested once) | restore rehearsal recorded in `docs/` | manual-only (owner-run: needs Neon, R2, secrets) | n/a | ❌ owner step |
| DATA-07 | no apex literal in `src/app`; `SITE_URL` is www; sitemap/robots/metadata use it; `PRODUCTION_URL` still apex | unit/static | `bun run test src/__tests__/lib/robots-sitemap.test.ts src/__tests__/prod-readiness.test.ts src/__tests__/lib/site-url.test.ts src/__tests__/lib/auth-origins.test.ts` | site-url ❌ Wave 0; others ✅ edit |
| DATA-08 | every public reader has `cacheTag(PUBLIC_PHOTOS_TAG)`; every mutation calls `updateTag`/`revalidateTag` with the tag; pool built with `attachDatabasePool` and `min: 0`; `next build` passes | unit/static + build | `bun run test src/__tests__/lib/cache-tags.test.ts src/__tests__/lib/prisma-pool.test.ts` and `bun run build` | ❌ Wave 0 |
| DATA-09 | two scripts and `seed-content.ts` gone; `scripts/`+`prisma/` have no UUID/cuid literals; `package.json` has no `verify:db`/`seed:content` | static | `bun run test src/__tests__/lib/scripts-guard.test.ts` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** the relevant `bun run test <files>` above (seconds).
- **Per wave merge:** `bun run test && bun run typecheck && bun run lint`.
- **Phase gate:** full suite + `bun run build` green before `/gsd:verify-work`; local Docker migration rehearsal green; preview check of cache invalidation and image proxy; owner-run restore rehearsal recorded.

### Wave 0 Gaps
- [ ] `src/__tests__/mocks/prisma.ts` — add `photo.updateMany/deleteMany/aggregate`, `collectionPhoto.aggregate`, `$transaction` (callback + array) support
- [ ] `src/__tests__/lib/slug.test.ts`, `trash-actions.test.ts`, `soft-delete-filters.test.ts`, `schema-integrity.test.ts`, `cache-tags.test.ts`, `site-url.test.ts`, `scripts-guard.test.ts`, `backup-workflow.test.ts`, `prisma-pool.test.ts`
- [ ] `src/__tests__/api/cron-purge-trash.test.ts`
- [ ] Update tests that mock `next/cache` wholesale (collection-actions, dashboard-actions, production-bugs, prod-readiness) with `updateTag`/`revalidateTag`
- [ ] Framework install: none (Vitest present)

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (cron) | Bearer `CRON_SECRET`, fail closed, constant-time compare |
| V3 Session Management | no change | Better Auth unchanged |
| V4 Access Control | yes | `requireRole(["owner"])` in every Trash page/action; proxy owner exception; no member path to trashed data |
| V5 Input Validation | yes | zod `idSchema`, `page` coercion with clamp, slug/title schema, slug regex before cached lookup |
| V6 Cryptography | yes (minor) | `node:crypto` `timingSafeEqual` over SHA-256 digests; no hand-rolled crypto |
| V8 Data Protection | yes | backups exclude session/verification/rate-limit data; private bucket; no artifacts |
| V13 API | yes | cron route `no-store`, no ids/keys in response |
| V14 Config | yes | SHA-pinned actions, least-privilege tokens, `permissions: contents: read` |

### Known Threat Patterns (STRIDE)
| Component | Threat | STRIDE | Standard Mitigation |
|-----------|--------|--------|---------------------|
| Cron endpoint | Unauthenticated trigger purges data early (cutoff is server-side, so limited to already-expired rows) | Spoofing/DoS | `CRON_SECRET` check, 401 + `no-store`, fail closed if unset, no user-controlled cutoff/limit params |
| Cron endpoint | Timing attack on secret | Information disclosure | hash-then-`timingSafeEqual` |
| Cron endpoint | Response leaks R2 keys/ids | Information disclosure | return counts only; log with `errorSummary`, never keys |
| Trash actions | Member/admin restores or purges others' photos | Elevation of privilege | owner-only `requireRole` as first statement, then zod, typed `PERMISSION_DENIED` |
| Trash actions | Race: restore vs purge | Tampering | purge deletes only rows with `deletedAt IS NOT NULL`, DB before R2 |
| Image proxy | Trashed photo reachable publicly or cached | Information disclosure | 404 + `no-store` for non-owners; owner gets `private, no-store`; note ≤55 min CDN residue for already-cached published responses |
| Cached readers | Unpublished/trashed data cached and served publicly | Information disclosure | filters inside the cached function; no session data in cached scope; ids-only return (SEC-03) |
| Backup secrets | Secret leakage via public logs/artifacts | Information disclosure | no `set -x`, no artifacts, secrets only via env, never echoed; fork PRs get no secrets |
| Backup access | Over-broad R2/DB credentials | Elevation of privilege | read-only DB role; R2 token read-only on main, RW only on backup bucket |
| Backup integrity | Silent failure / tampered dump | Repudiation/Tampering | `pg_restore --list` check, job summary counts, retention pruning only after verified upload, periodic restore test |
| Migrations | Data loss/lock on prod | Tampering/DoS | hand-authored, guarded, rehearsed on local Postgres, owner-confirmed one at a time, small tables so locks are brief |
| Enum/FK change | Old code writes invalid values | Tampering | apply right before deploy; fail loud at the DB |
| Dependencies | `@vercel/functions` supply chain | Tampering | 48h gate, exact pin, `bun pm untrusted` check, human-verify checkpoint |

## Sources

### Primary (HIGH confidence)
- Installed Next.js 16.5.1 docs: `node_modules/next/dist/docs/app/api-reference/{directives/use-cache.md, use-cache-remote.md, functions/updateTag.md, revalidateTag.md, cacheTag.md, config/next-config-js/cacheHandlers.md}`, `getting-started/route-handlers.md` — API semantics and constraints
- Installed sources: `@prisma/adapter-pg` (Pool acceptance), `better-auth/dist/plugins/admin/{schema,routes,admin}.mjs` (role as string, comma join), `@tanstack/form-core` standardSchemaValidator (issue-object errors), `pg-pool` (`min`)
- `@vercel/functions` 3.13.0/4.0.0 tarball (`db-connections/index.js`, CHANGELOG) fetched from registry — `attachDatabasePool` behaviour and the 3.12.3 Cache Components fix
- https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package — `attachDatabasePool` usage
- https://vercel.com/docs/cron-jobs/manage-cron-jobs and /usage-and-pricing — CRON_SECRET, Pro precision, production-only, redirects, idempotency
- https://vercel.com/docs/runtime-cache — `use cache: remote`, regional cache, rate limits on revalidation
- https://neon.com/docs/manage/backup-pg-dump, /backup-pg-dump-automate, /backups-aws-s3-backup-part-2, /roles, /docs/guides/backup-restore — unpooled dump, client version, read-only role pattern, PITR restore, 6 h Free-plan window
- https://developers.cloudflare.com/r2/api/tokens/, /r2/api/s3/api/, /r2/examples/rclone/ — token scoping, S3 API limits, rclone config
- Project files read: `47-CONTEXT.md`, ROADMAP, REQUIREMENTS, v7.0-AUDIT rows, STATE, `prisma/schema.prisma`, migrations, `photo-queries.ts`, `collection-actions.ts`, `dashboard-actions.ts`, `images.ts`, image proxy, upload route, dashboard pages, `permissions.ts`, `session.ts`, `auth.ts`, `auth-origins.ts`, tests/mocks, scripts, `ci.yml`, `.claude/skills/neon-postgres/SKILL.md`

### Secondary (MEDIUM confidence)
- Web search on Vercel `use cache` runtime behaviour (consistent with the official pages above)

### Tertiary (LOW confidence)
- None used as a sole source; the items in the Assumptions Log are training-knowledge or untested behaviours.

Note: two fetched Neon documentation pages contained text addressed to AI assistants (offering to install agent skills / submit feedback). That text was not acted on.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — everything but `@vercel/functions` is installed and verified; that package verified against official docs and registry metadata (slopcheck unavailable)
- Architecture: MEDIUM-HIGH — cache backing on Vercel (A2) and the old-code/enum interplay (A4) are the open edges
- Pitfalls: HIGH for code paths (read from source), MEDIUM for Vercel/R2/Neon platform behaviour
- Live-data facts (role values, orphans): LOW until the SELECT pre-checks are run

**Research date:** 2026-12-14
**Valid until:** 2026-12-21 for the `@vercel/functions` version/age facts (fast-moving); 30 days for the rest

## Live Pre-check Results (Neon production, SELECT-only, 2026-12-14)

Run by the orchestrator via the Neon MCP (project restless-glade-75250160, default branch). Replaces the `[ASSUMED]` live-DB facts above.

| Check | Result | Planning impact |
|---|---|---|
| `user.role` values | `owner` ×1 (single user) | Enum cast is safe; no normalising UPDATE needed |
| `Collection.kind` values | `album` ×3, `surface` ×2 | Enum cast is safe |
| `InviteToken.role` values | `member` ×2 | Enum cast is safe |
| Orphan `Photo.uploadedById` | 0 | Restrict FK applies cleanly |
| Orphan `Collection.createdById` | 0 | SetNull FK applies cleanly |
| Orphan `InviteToken.createdBy` | 0 | SetNull FK applies cleanly |
| Orphan `InviteToken.usedById` | **2** | Must be set NULL in migration B before the FK (owner-confirmed data fix) |
| Surface collections | `memorial` and `featured` exist with UUID ids, kind `surface` | Seed `ON CONFLICT ("slug") DO NOTHING` is a no-op in prod; fresh branches get `surface-memorial`/`surface-featured` ids — code must look surfaces up by slug, never by id |
| Duplicate `(collectionId, sortOrder)` groups | **2** | Existing collisions need a one-time renumber (row_number per collection ordered by sortOrder, id) — owner-confirmed data fix |
| Photos total | 19 | Pagination tests must cover >1 page with fixtures, not prod data |
