# Phase 47: Correctness & Data Integrity - Context

**Gathered:** 2026-12-14
**Status:** Ready for planning

<domain>
## Phase Boundary

Photo and collection data behaves correctly, the schema enforces integrity, and deleted photos are recoverable (DATA-01..DATA-09):

- sortOrder collisions fixed and the sortable grid synced to server order
- the dashboard photo list paginates, with no 60-photo cap
- the collection form shows readable errors, and slugs are safe
- FKs and enums in the schema, plus a seed migration for the `memorial`/`featured` surface collections
- soft delete with a Trash view
- a tested backup/restore runbook
- one canonical host
- `'use cache'` on public photo data, with tag invalidation
- `attachDatabasePool`
- the production one-off scripts removed or guarded

No new user-facing capabilities beyond what the requirements name. The Trash view is the recovery UI that DATA-06 requires.

</domain>

<decisions>
## Implementation Decisions

### Canonical host (DATA-07, audit BUG-05)
- **D-01:** `https://www.thehudsonfam.com` is the canonical origin. It matches the live production redirect (apex 308 → www).
  - One shared site-origin constant replaces every hard-coded `https://thehudsonfam.com`: `layout.tsx` metadataBase/openGraph, `sitemap.ts`, `robots.ts`, and the `richard-hudson-sr` canonical/OG/JSON-LD URLs.
  - No DNS or Vercel domain change.
  - Closes the STATE.md deferred item "44 WR-01".

### User references and foreign keys (DATA-04, audit DATA-01)
- **D-02:** `Photo.uploadedById` → `User.id` FK with `onDelete: Restrict`. The database refuses to delete a user who still owns photos; their photos must be reassigned or deleted first.
- **D-03:** `Collection.createdById`, `InviteToken.createdBy` and `InviteToken.usedById` → `User.id` FKs with `onDelete: SetNull`.
  - `InviteToken.createdBy` becomes nullable.
  - Album and invite history is kept when a user is removed. An empty album creator already means "owner-managed".
- **D-04:** The app has no "delete user" feature, and this phase doesn't add one. The rules above protect data at the database level only.
- **D-05:** Enums for `User.role`, `Collection.kind` and `InviteToken.role`; drop the redundant index; all through migrations. Better Auth's admin plugin reads `user.role` as a string, so the researcher must confirm the enum stays compatible with it (or keep `User.role` a constrained string with a CHECK).

### Deleted-photo recovery (DATA-06)
- **D-06:** Soft delete. Deleting a photo sets a deletion timestamp and hides it everywhere:
  - public pages, albums, the featured/memorial surfaces and the dashboard list
  - the image proxy, which treats a trashed photo as not found
  - The DB row, its album memberships (with sortOrder, caption and layout) and its R2 objects all stay.
- **D-07:** Recovery window: **30 days**.
- **D-08:** **Owner-only** Trash view in the dashboard. It lists deleted photos with the deletion date and days left, plus **Restore**. Restore brings the photo back into its albums, in its original order.
  - Delete rights are unchanged: only owner/admin can delete photos (`canDeletePhoto`), so the Trash only ever holds owner/admin deletes (owner-confirmed 2026-12-14, correcting the earlier assumption).
- **D-09:** Purge, in two ways:
  - a **daily Vercel cron** permanently deletes items past 30 days (DB row and R2 objects, through the existing `images.ts` DeleteObjects helper)
  - an owner **Empty Trash** action, plus a per-item **Delete permanently**, purge immediately
  - Permanent deletes run through a confirm dialog.
  - Cron auth uses Vercel's `CRON_SECRET` pattern.
- **D-10:** Full-resolution originals are **not** kept. The 2400px WebP "original" stays the stored master (UPL-F1 stays deferred). Soft delete protects what is stored today.

### Backup and restore (DATA-06)
- **D-11:** R2 copy goes to a **second R2 bucket** in the same Cloudflare account (name TBD in planning, e.g. `hudsonfam-backup`), written only by the backup job.
- **D-12:** Neon's restore window today is **6 hours** (`history_retention_seconds: 21600`). On top of it, a **nightly `pg_dump`** goes into the backup bucket, and the **last 30 are kept**. Restoring means loading a dump into a new Neon branch. No Neon setting change in this phase.
- **D-13:** Backups run as a **nightly scheduled GitHub Action**.
  - The R2 key is backup-only, scoped to read the main bucket and write the backup bucket.
  - The DB connection is read-only.
  - Both are repo secrets. **The owner creates the keys and secrets**; Claude never types or handles key values.
  - Actions pinned by full SHA, like ci.yml.
- **D-14:** The runbook goes in `docs/` and covers:
  - the Neon point-in-time restore (6h)
  - restoring from a dump
  - R2 restore from the backup bucket
  - the soft-delete Trash
- **D-15:** The restore test runs once and is recorded:
  - restore into a **throwaway Neon branch** and a **scratch R2 prefix or bucket**
  - verify row counts and a sample of objects
  - tear down
  - Never against production data in place.

### Post-research owner decisions (2026-12-14)
- **D-18:** The image proxy serves a trashed photo **only to an owner session** (private, no-store, noindex), so the Trash can show thumbnails; everyone else, members included, gets not-found. Never cached publicly.
- **D-19:** Backup copies of purged photos are **kept forever** in the backup bucket (the backup job only adds; `rclone copy`, never `sync`).
- **D-20:** Two production data fixes go inside the migrations, applied only on the owner's go:
  - set the 2 orphan `InviteToken.usedById` values to NULL before the FK
  - renumber `sortOrder` in the 2 collections with duplicate positions, keeping their current visual order (sortOrder, then id)
- **D-21:** The Featured cap counts only non-trashed members.

### Owner decision during execution (2026-12-15)
- **D-22:** No external backups. The owner dropped the second R2 bucket, the nightly `pg_dump` + photo-mirror workflow, the `backup_ro` role, the eight GitHub secrets and the restore rehearsal: they add monthly cost and upkeep to a simple family site. **Supersedes D-11, D-12 (nightly dumps; the Neon 6-hour window stays), D-13, D-15 and D-19**, and narrows D-14 to a recovery runbook (`docs/recovery-runbook.md`: Trash, Neon PITR, CRON_SECRET). Recovery is the 30-day Trash plus Neon point-in-time restore; a purge is final. The workflow and its test were removed (00847f3); 47-18 closes without execution.

### Carried forward
- **D-16:** Every migration (FKs, enums, surface-collection seed, soft-delete column) is a step you confirm; none is applied automatically. Claude never runs `prisma migrate`/`db push` against production without your explicit go for that migration.
  - The surface seed uses `INSERT … ON CONFLICT DO NOTHING`, so it is idempotent.
- **D-17:** bun only. The Aikido 48h minimum age applies to any new dependency (e.g. `@vercel/functions` for `attachDatabasePool`). Pushes and merges only on your go. One PR for the phase.

### Claude's Discretion
- **Dashboard pagination (DATA-02):**
  - shadcn `Pagination` with `?page=` in the URL
  - about 48 photos a page
  - cursor or offset, whichever the planner picks (offset is fine at this size)
- **Slug handling (DATA-03):**
  - the slug comes from the title
  - an empty slug falls back to `album`
  - a collision gets a `-2`, `-3`… suffix
  - reserved slugs (surface slugs and route-reserved words) get a clear field error
  - the form maps zod `errors[].message` and gates submit on `canSubmit`
- **sortOrder (DATA-01):**
  - `max(sortOrder)+1` inside the transaction
  - SortablePhotoGrid re-syncs from server props, e.g. a key on the server order
- **Caching (DATA-08):**
  - `'use cache'` + `cacheTag` on the public photo queries (`photo-queries.ts`, `public-photo.ts`, `featured.ts`)
  - `revalidateTag` in every photo and collection mutation, including soft delete, restore and purge
  - Tag names are the planner's choice.
- **Scripts (DATA-09):**
  - delete `scripts/fix-photo-data.ts` and `scripts/verify-db-state.ts` (git history keeps them)
  - audit the other scripts for hard-coded production IDs, and guard or remove any found
- **Trash UI:** list or grid styling, built from existing shadcn components and theme tokens.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and audit
- `.planning/REQUIREMENTS.md`: DATA-01..DATA-09 (lines ~73-81), UPL-F1 (deferred)
- `.planning/ROADMAP.md`: Phase 47 section (goal, success criteria, owner decisions, migration note)
- `.planning/v7.0-AUDIT.md`: rows BUG-01..07, DATA-01, DATA-02, OPS-01 (lines ~164-173), with their evidence locations and suggested fixes
- `.planning/STATE.md`: Deferred Items (44 WR-01 canonical host; 43 IN-09)

### Prior phase context
- `.planning/phases/43-*/`: upload/delete atomicity, cover-photo FK, the `images.ts` DeleteObjects helper (Phase 43 D-01 on originals)
- `.planning/phases/46-remaining-dependency-targets/46-CONTEXT.md`: dependency and age-gate rules carried forward

### Project rules
- `CLAUDE.md` (local, untracked): color tokens, shadcn usage, TanStack Form/Table rules, photo cache policy, server-only modules

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/lib/images.ts`: the batch `DeleteObjectsCommand` helper (ignores NoSuchKey). Reused by the purge.
- `src/components/dashboard/data-table.tsx` + `data-table-features.ts` (TanStack Table v9): candidates for the Trash list.
- shadcn `Pagination`, `AlertDialog` (confirm permanent delete) and `Badge` (days left) are already among the 41 components.
- `src/lib/image-cache.ts` and `/api/images/[...path]`: the proxy and cache policy. A trashed photo must 404/placeholder and never be cached publicly.
- `src/lib/action-result.ts` + `requireRole`: the typed server-action result pattern for restore, purge and empty-trash.

### Established Patterns
- `src/lib/collection-actions.ts:89`: `sortOrder = count()`. This is the collision bug.
- `src/app/(dashboard)/dashboard/photos/page.tsx:27`: `take: 60`, the cap.
- `src/lib/dashboard-actions.ts:111-137`: `deletePhoto`. A hard `prisma.photo.delete` and then R2 cleanup, which becomes the soft delete.
- Public queries filter `published: true` (`photo-queries.ts`). Add a "not deleted" filter everywhere photos are read publicly and in the dashboard.
- `next.config.ts` has `cacheComponents: true`, but there is no `'use cache'` anywhere yet.
- `src/lib/prisma.ts:21-31`: a pg Pool without `attachDatabasePool`. `@vercel/functions` is not a dependency yet.
- `vitest` setup neutralises `cacheLife`/`cacheTag` (`src/__tests__/setup.ts`).
- There is no `vercel.json` yet, so the cron config is new.

### Integration Points
- `prisma/schema.prisma` and new migrations under `prisma/migrations/`. The latest is `20261211180000_add_rate_limit`.
- The `richard-hudson-sr` page, `layout.tsx`, `sitemap.ts` and `robots.ts` are the hard-coded host sites.
- `.github/workflows/`: the new backup workflow sits beside `ci.yml`.
- `docs/`: the new backup/restore runbook.

</code_context>

<specifics>
## Specific Ideas

- Trash behaves like Google Photos/iCloud "Recently Deleted": 30 days, a days-left indicator, Restore, Delete permanently, Empty Trash.
- A restored photo returns to the same albums, in the same position, with the same captions.

</specifics>

<deferred>
## Deferred Ideas

- Keep full-resolution originals, through presigned direct-to-R2 upload (UPL-F1). Still deferred, per D-10.
- A "delete user" admin feature, with photo reassignment. Not in scope (D-04).
- Raising Neon's history retention beyond 6h, a plan/cost decision. Not taken now; nightly dumps cover the gap (D-12).

</deferred>

---

*Phase: 47-correctness-data-integrity*
*Context gathered: 2026-12-14*
