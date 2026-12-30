---
phase: 50-v7-0-audit-tech-debt-cleanup
reviewed: 2026-12-20T19:07:44Z
depth: standard
files_reviewed: 44
files_reviewed_list:
  - docs/recovery-runbook.md
  - next.config.ts
  - package.json
  - scripts/sweep-orphans.ts
  - src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx
  - src/app/(public)/my-menu/actions.ts
  - src/app/api/cron/purge-trash/route.ts
  - src/app/api/photos/route.ts
  - src/components/public/add-to-menu-button.tsx
  - src/components/public/menu-provider.tsx
  - src/lib/action-result.ts
  - src/lib/alt-text-state.ts
  - src/lib/auth-hooks.ts
  - src/lib/collection-actions.ts
  - src/lib/env.ts
  - src/lib/menu-limits.ts
  - src/lib/photo-queries.ts
  - src/lib/r2-sweep.ts
  - src/lib/schemas.ts
  - src/lib/trash.ts
  - src/__tests__/api/cron-purge-trash.test.ts
  - src/__tests__/components/auth-errors.test.tsx
  - src/__tests__/components/menu-provider.test.tsx
  - src/__tests__/components/upload-form.test.tsx
  - src/__tests__/lib/action-result.test.ts
  - src/__tests__/lib/alt-text-state.test.ts
  - src/__tests__/lib/auth-hooks.test.ts
  - src/__tests__/lib/collection-actions.test.ts
  - src/__tests__/lib/env.test.ts
  - src/__tests__/lib/instrumentation.test.ts
  - src/__tests__/lib/invite.test.ts
  - src/__tests__/lib/menu-limits.test.ts
  - src/__tests__/lib/my-menu-actions.test.ts
  - src/__tests__/lib/next-config.test.ts
  - src/__tests__/lib/package-hygiene.test.ts
  - src/__tests__/lib/photo-queries.test.ts
  - src/__tests__/lib/r2-sweep.test.ts
  - src/__tests__/lib/schemas.test.ts
  - src/__tests__/lib/scripts-guard.test.ts
  - src/__tests__/lib/server-only-guard.test.ts
  - src/__tests__/lib/soft-delete-filters.test.ts
  - src/__tests__/lib/trash.test.ts
  - src/__tests__/prod-readiness.test.ts
  - src/__tests__/production-bugs.test.ts
findings:
  critical: 0
  warning: 4
  info: 8
  total: 12
status: issues_found
---

# Phase 50: Code Review Report

**Reviewed:** 2026-12-20T19:07:44Z
**Depth:** standard
**Files Reviewed:** 44
**Status:** issues_found

## Narrative Findings (AI reviewer)

## Summary

I reviewed the Phase 50 diff (`16895f2..HEAD`) for the 44 listed files, plus the helpers they call: `src/lib/images.ts` (key layout, `deleteImageFiles`), `src/app/api/images/[...path]/route.ts` (key resolution), `src/app/api/images/placeholder/[id]/route.ts`, `src/instrumentation.ts`, `src/lib/error-summary.ts` and `prisma/schema.prisma` (Photo). The 10 suites that cover the changed logic pass when run hermetically (333 tests).

**Orphan sweep (highest weight).** I found no path where a cron run deletes a live or trashed photo's object, a fresh upload, or a key outside `originals/` and `derived/`:
- Keys must match an anchored regex with a restricted character class, and the regex's prefix must equal the listed prefix.
- `existingPhotoIds` and `referencedKeys` have no `deletedAt` filter.
- Medium keys are always `derived/{rowId}-medium.webp`, both in `processImage` and in `resolveImageKey`, so checking by id covers the unstored medium path.
- An object with no LastModified is kept.
- Any listing or DB rejection propagates before phase 3, so nothing is deleted.
- `regen-thumbnails.ts` is the only other R2 writer, and it only overwrites keys of existing rows.

The remaining risk is operational. The sweep trusts that `DATABASE_URL` and `R2_BUCKET` describe the same dataset, and nothing in code enforces that (WR-02, WR-03). Its abort and failure signals are also close to invisible (WR-04).

**Transactions.** Moving the guarded publish and the cover clears into the membership transaction is correct for atomicity. It does introduce lock-order inversions that can deadlock, and the resulting error is not mapped (WR-01).

**Headers and env.** The `next.config.ts` split is correct under Next's matcher: `/` matches, `/api/images/placeholder/*` is excluded, and X-Frame-Options and the Report-Only CSP still apply to the placeholder. `REQUIRED_SERVER_ENV` derivation and `BETTER_AUTH_SECRET` `min(32)` behave as intended: the boot check throws on production and preview and only warns locally. I have no findings there.

## Warnings

### WR-01: Lock-order inversion between add and remove (and between two concurrent adds) can deadlock; the error is unmapped

**File:** `src/lib/collection-actions.ts:136-168`, `src/lib/collection-actions.ts:199-207`
**Issue:** `addPhotoToCollection` now locks rows in this order:
1. `Collection(target)` (FOR UPDATE)
2. `Photo(P)` (guarded publish)
3. every other album row whose `coverPhotoId = P` (cover-clear `updateMany`)
4. the `CollectionPhoto(*, P)` rows (exclusivity `deleteMany`)

`removePhotoFromCollection` locks in the opposite order: it deletes `CollectionPhoto(X, P)` first, then updates `Collection(X)`.

Two interleavings deadlock in Postgres:
- **remove(X, P) with add(P → Y), where X's cover is P.** Remove deletes CP(X,P). Add locks Y, then P, then X through the cover clear. Remove now waits on X, and add's `deleteMany` waits on CP(X,P).
- **add(P → X) with add(P → Y), where Y's cover is P.** A locks X and then P. B locks Y and waits on P. A's cover clear then waits on Y.

Before this phase the publish ran outside the transaction and remove was a single statement, so neither cycle existed. Postgres aborts one side (40P01, which Prisma surfaces as P2034). `prismaErrorCode` maps only P2002/P2003/P2025, so the action throws and the user sees the generic redacted failure. No data is corrupted because the transaction rolls back, but the result is a spurious failure.
**Fix:** Take every Collection lock up front in a deterministic order, and make remove use the same protocol as add and reorder:
```ts
// addPhotoToCollection, first statement in the tx
await tx.$queryRaw`
  SELECT 1 FROM "Collection"
  WHERE "id" = ${collectionId} OR ("kind" = 'album' AND "coverPhotoId" = ${photoId})
  ORDER BY "id" FOR UPDATE`;

// removePhotoFromCollection
await prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collectionId} FOR UPDATE`;
  await tx.collection.updateMany({ where: { id: collectionId, coverPhotoId: photoId }, data: { coverPhotoId: null } });
  await tx.collectionPhoto.delete({ where: { collectionId_photoId: { collectionId, photoId } } });
});
```
Also map `P2034` to a bounded retry, or at least to a typed `ActionResult` code, in both catches.

### WR-02: The sweep deletes from whatever bucket is configured, based on whatever database is configured; no production gate

**File:** `src/lib/r2-sweep.ts:106-215`, `src/app/api/cron/purge-trash/route.ts:65-77`
**Issue:** The only things standing between a mismatched DB/bucket pair and real deletes are `photoCount() > 0` and the 50% orphan ratio. Consider a deployment or a local `next dev` where `CRON_SECRET` is set, `DATABASE_URL` points at a Neon branch (the runbook's "Inspect first" path, a preview branch, or a stale dev branch), and `R2_*` points at the single production bucket. A call to `/api/cron/purge-trash` then permanently deletes production objects for every photo uploaded after the branch point and older than 48 h, as long as that is under half the scanned set. There is one bucket and no backups (owner decision), so the loss is unrecoverable. `CRON_SECRET` is documented as Production-only, but nothing enforces that, and `validateServerEnv` accepts it in any scope.
**Fix:** Gate real deletes in code, not only in docs:
```ts
// route.ts
const live = process.env.VERCEL_ENV === "production";
const r = await sweepOrphans(createR2SweepIO(), { dryRun: !live });
```
Optionally add a `SWEEP_DISABLED=1` kill switch checked by the route. That switch also serves WR-03.

### WR-03: Runbook restore guidance cannot be followed and still ends in file loss

**File:** `docs/recovery-runbook.md:47-49`, `docs/recovery-runbook.md:75`
**Issue:** The runbook says to disable the cron, "save any files you want to keep, then re-enable the cron." Nothing supports the save step:
- The dry run prints counts only, by design, so the owner cannot tell which objects belong to post-restore photos.
- There is no tool to re-create rows for those objects.
- Copying files elsewhere does not stop the sweep, which deletes the in-bucket copies as soon as the cron is back on.

In practice, after any point-in-time restore, re-enabling the cron destroys every post-restore-point photo older than 48 h. The only alternative is leaving the cron disabled indefinitely, which also stops the Trash purge. The "run the app on that branch" path (line 35) has the same exposure, and the warning only says "before restoring", which does not clearly cover switching `DATABASE_URL`.
**Fix:** Pick one of these:
- Add a restore-safe cutoff, such as an optional `SWEEP_KEEP_AFTER` ISO timestamp. The sweep would keep any object whose LastModified is later than it, and the owner sets it to the restore point.
- Add a local-only key-export mode that writes to a path outside the repo, so the files can actually be identified.

Either way, reword the runbook so it covers both restore paths and states the consequence of re-enabling.

### WR-04: Sweep aborts and delete failures are effectively invisible; an `orphan_ratio` abort never clears by itself

**File:** `src/app/api/cron/purge-trash/route.ts:66-79`, `src/lib/r2-sweep.ts:184-194`
**Issue:**
- **Abort and failures are logged at info level.** `aborted: "orphan_ratio" | "no_photos"` and `failed > 0` are only nested inside the `console.info("purge-trash", …)` object. Nothing goes to `console.warn` or `console.error`.
- **Error codes are dropped.** The route discards `r.errorCodes` from both the response and the log, so a partial DeleteObjects failure leaves no diagnostic code anywhere.
- **The ratio abort latches.** If orphans ever exceed 50% of eligible objects, the sweep aborts every day for good, because nothing reduces the orphan count. A realistic trigger is a large Trash purge during an R2 outage, where both cleanup attempts fail. The sweep is documented as "the durable fallback", yet it stalls in exactly the mass-failure case, silently.
**Fix:** In the route:
- Log `console.warn("purge-trash: orphan sweep aborted", { reason: r.aborted, candidates: r.candidates })` when `r.aborted` is set.
- Log `console.error("purge-trash: orphan sweep delete failures", { failed: r.failed, codes: r.errorCodes })` when `r.failed > 0`.
- Include `errorCodes` in the summary.

Then document the recovery for a ratio abort in the runbook: run the dry run to confirm, then do a one-off supervised run with the guard relaxed.

## Info

### IN-01: The scan restarts from the first key every run; objects beyond 20 pages per prefix are never examined

**File:** `src/lib/r2-sweep.ts:131-182`
**Issue:** There is no persisted cursor, and listing is lexicographic. Past 20,000 keys under `derived/` (about 10,000 photos), the same leading window is rescanned daily and later orphans are never reached. The only signal is `complete: false`.
**Fix:** Start each prefix at a rotating `StartAfter`, for example derived from the day number, or document the bound.

### IN-02: Cron test fixture does not match `SweepResult`

**File:** `src/__tests__/api/cron-purge-trash.test.ts` (`SWEEP_RESULT`)
**Issue:** `byPrefix: { 'originals/': 1 }` and `byAge: { old: 3 }` are not valid `SweepResult` shapes. The mock is untyped, so a future route change that reads those fields would be tested against impossible data.
**Fix:** Declare it as `const SWEEP_RESULT: SweepResult = { … byPrefix: { originals: 1, derived: 2 }, byAge: { "2d-7d": 0, "7d-30d": 0, "30d+": 3 } }`.

### IN-03: Route duplicates part of `SweepResult` by hand

**File:** `src/app/api/cron/purge-trash/route.ts:57-64`
**Fix:** `let sweep: Pick<SweepResult, "scanned" | "candidates" | "deleted" | "failed" | "complete" | "aborted"> | null = null;`

### IN-04: The compensating-delete failure log carries R2 object keys (pre-existing)

**File:** `src/app/api/photos/route.ts:295-306`
**Issue:** `keys: [originalPath, thumbnailPath, mediumPath]` is logged. That contradicts the T-47-34 "never log object keys" rule, which the rest of this phase (sweep, purge) carefully follows.
**Fix:** Drop `keys`. `photoId` is already logged, and the sweep now collects these orphans.

### IN-05: `errorSummary` keeps up to 200 characters of the Prisma message in the invite-finalize log

**File:** `src/lib/auth-hooks.ts:290-292`
**Issue:** This is an improvement over logging the raw error. However, Prisma validation-error messages render the invocation arguments, and here that includes `where: { token }`, so part of an invite token could reach logs in that error class.
**Fix:** Log `{ code: errorCode(err) }` only, as the cron route does.

### IN-06: `TOO_MANY_TO_REORDER` copy hardcodes 2,000 and suggests moving photos to another album

**File:** `src/lib/action-result.ts:55-57`
**Issue:**
- The suggestion does not apply to surface collections. The memorial accepts any number of photos and is not an album, so "Move some photos to another album" is not actionable there.
- The literal is kept in sync only by a test.

**Fix:** Use neutral copy such as "Too many photos to reorder at once (limit 2,000)." Alternatively, move `PHOTO_ID_LIST_MAX` into a dependency-free module (like `menu-limits.ts`) that both files can import.

### IN-07: Stored menus over 200 items are truncated on load, and the truncation is saved back without notice

**File:** `src/components/public/menu-provider.tsx:47-56`, `src/components/public/menu-provider.tsx:82-89`
**Issue:** The persist effect writes back the capped list right after hydration, so entries 201+ are permanently discarded without telling the user. This is acceptable under D-05 discretion, but it is a silent data drop.
**Fix:** Show the `MENU_FULL_MESSAGE` toast once when `loadFromStorage` truncates, or skip the write-back until the user changes the menu.

### IN-08: The sweep never runs when the purge throws

**File:** `src/app/api/cron/purge-trash/route.ts:51`
**Issue:** If `purgeExpiredTrash()` throws (for example, a DB error), the handler 500s before the sweep runs, and the error response lacks `NO_STORE_HEADERS`. The fallback depends on the primary path succeeding. The handler had this behavior before this phase, but the sweep raises its cost.
**Fix:** Wrap the purge in try/catch. Return `purge: null` with a sanitized code, still run the sweep, and always send `NO_STORE_HEADERS`.

---

_Reviewed: 2026-12-20T19:07:44Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
