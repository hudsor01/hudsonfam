---
phase: 50-v7-0-audit-tech-debt-cleanup
fixed_at: 2026-12-20T19:40:00Z
review_path: .planning/phases/50-v7-0-audit-tech-debt-cleanup/50-REVIEW.md
iteration: 1
findings_in_scope: 12
fixed: 12
skipped: 0
status: all_fixed
---

# Phase 50: Code Review Fix Report

**Fixed at:** 2026-12-20T19:40:00Z
**Source review:** .planning/phases/50-v7-0-audit-tech-debt-cleanup/50-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 12 (4 warning, 8 info)
- Fixed: 12
- Skipped: 0

Final gates, run hermetically (`env -i PATH="$PATH" HOME="$HOME" bun --no-env-file x vitest run`): 133 files and 2341 tests pass. `bun run typecheck` and `bun run lint` (`--max-warnings=0`) are clean. Nothing here touched a live database, R2 or the cron. Fixes were applied on `milestone/v7.0-audit` in the main working tree, as the orchestrator instructed (no worktree).

## Fixed Issues

### WR-01: Lock-order inversion between add and remove can deadlock; the error is unmapped

**Files modified:** `src/lib/collection-actions.ts`, `src/lib/prisma-errors.ts`, `src/lib/action-result.ts`, `src/__tests__/lib/collection-actions.test.ts`, `src/__tests__/lib/prisma-errors.test.ts`, `src/__tests__/lib/action-result.test.ts`
**Commit:** 988cca8
**Status:** fixed: requires human verification (the lock protocol is a logic change; the mocks pin the statement and its order but cannot run Postgres locking)
**Applied fix:**
- When the target is an album, `addPhotoToCollection` now starts its transaction with one `SELECT 1 FROM "Collection" ... ORDER BY "id" FOR UPDATE`. That statement locks the target plus every album that has the photo as its cover or as a member, and it runs before the Photo row is locked. A surface target still locks only its own row.
- `removePhotoFromCollection` now locks its Collection row first, the same protocol that add and reorder use.
- New `isTransactionConflict()` returns true for P2034, and for P2010 from a raw query when the driver adapter cause is `TransactionWriteConflict`, 40P01 or 40001.
- Add, remove and reorder map that error to a new `CONCURRENT_CHANGE` ActionResult code. Its copy: "Another change to these photos was saving at the same moment, so this one didn't go through. Try again."

### WR-02: The sweep deletes from whatever bucket is configured; no production gate

**Files modified:** `src/app/api/cron/purge-trash/route.ts`, `src/__tests__/api/cron-purge-trash.test.ts`
**Commit:** b69c4bc
**Applied fix:**
- The route calls `sweepOrphans(io, { dryRun: VERCEL_ENV !== "production" })`, so real deletes happen only on the production deployment. Preview, `next dev` and `next start` run a counting-only sweep.
- The sweep summary carries `dryRun`.
- Tests cover production (real) and four non-production values (dry run): preview, development, unset, and a case-mismatched value.
- No new env var and no kill switch.

### WR-03: Runbook restore guidance cannot be followed and still ends in file loss

**Files modified:** `docs/recovery-runbook.md`
**Commit:** e1f4be9
**Applied fix:** A single "Before any restore or database switch" procedure now covers three cases: restoring in place, pointing Production `DATABASE_URL` at a branch, and switching back. Both restore paths link to it, and so does the closing note in the orphan sweep section. It says:
- Disable the cron before the restore or switch, and keep it disabled. The Trash purge also stops while it is off.
- Files without rows cannot be shown or reattached.
- Once re-enabled, the cron deletes those files when they are 48 hours old, and there is no other copy.
- Re-upload any wanted photos from the device that took them before re-enabling.

No key-export tool was added.

### WR-04: Sweep aborts and delete failures are effectively invisible

**Files modified:** `src/app/api/cron/purge-trash/route.ts`, `src/__tests__/api/cron-purge-trash.test.ts`, `docs/recovery-runbook.md`
**Commit:** 922cf9c
**Applied fix:**
- The route logs `console.error("purge-trash: orphan sweep aborted", { reason, candidates, scanned, dryRun })` and `console.error("purge-trash: orphan sweep delete failures", { failed, deleted, errorCodes })`. These carry counts and sanitized codes only.
- `errorCodes` is now in the response and in the info log.
- The runbook explains that an `orphan_ratio` abort repeats every day, and gives the steps: dry run first; fix `DATABASE_URL` if it is wrong; otherwise run a reviewed, supervised one-off with the guard relaxed. No setting relaxes the guard.

### IN-01: The scan restarts from the first key every run

**Files modified:** `src/lib/r2-sweep.ts`, `src/__tests__/lib/r2-sweep.test.ts`, `docs/recovery-runbook.md`
**Commit:** cf2c983
**Status:** fixed: requires human verification (the scan-coverage logic is new)
**Applied fix:**
- A table that fits in one run's page budget is scanned exactly as before: from the first key, with no start-key lookup.
- When `photoCount` exceeds that budget, `sweepStartOffset()` picks a Photo offset that moves half a window per UTC day and wraps at `photoCount`.
- `SweepIO.startKeyAt()` turns that offset into a start key: the offset-th `originalPath` for `originals/`, or `derived/{id}` ordered by id for `derived/`. Trashed rows are included.
- Each prefix is listed from that key (`StartAfter`) to the end, then from the start up to and including that key. One page cap is shared across both passes.
- Uses no new storage.
- Deletion guards are unchanged, and a test shows the ratio guard still aborts a rotated scan. A `startKeyAt` failure rejects with zero deletes.

### IN-02: Cron test fixture does not match `SweepResult`

**Files modified:** `src/__tests__/api/cron-purge-trash.test.ts`
**Commit:** 9e0c489
**Applied fix:** `SWEEP_RESULT` is declared as `SweepResult`, with valid `byPrefix` and `byAge` shapes.

### IN-03: Route duplicates part of `SweepResult` by hand

**Files modified:** `src/app/api/cron/purge-trash/route.ts`
**Commit:** 3384ece
**Applied fix:** The summary type is now `Pick<SweepResult, "dryRun" | "scanned" | "candidates" | "deleted" | "failed" | "errorCodes" | "complete" | "aborted">`.

### IN-04: The compensating-delete failure log carries R2 object keys

**Files modified:** `src/app/api/photos/route.ts`, `src/__tests__/api/photos-upload-atomic.test.ts`
**Commit:** 00290a1
**Applied fix:**
- `keys` is gone from the orphan log.
- Both logs in the save-failure catch now log `{ photoId, code: errorCode(err) }` and no message, because a Prisma message can include the create arguments, which hold the keys.
- Tests check that no key appears in any error log.

### IN-05: `errorSummary` keeps part of the Prisma message in the invite-finalize log

**Files modified:** `src/lib/auth-hooks.ts`, `src/__tests__/lib/auth-hooks.test.ts`
**Commit:** 40ead0e
**Applied fix:** The log is now `{ code: errorCode(err) }`. A test passes a Prisma-style message that contains the token and asserts the token is absent from the log.

### IN-06: `TOO_MANY_TO_REORDER` copy hardcodes 2,000 and gives album-only advice

**Files modified:** `src/lib/photo-limits.ts` (new), `src/lib/schemas.ts`, `src/lib/action-result.ts`, `src/__tests__/lib/action-result.test.ts`
**Commit:** 3fc7ec8
**Applied fix:**
- `PHOTO_ID_LIST_MAX` moved to a new leaf module, `src/lib/photo-limits.ts`, which has no imports and no directive. `schemas.ts` re-exports it, so existing imports still work.
- `action-result.ts` builds the copy from the constant, with no import cycle: "There are more than 2,000 photos here, which is too many to reorder at once." The wording is correct for both albums and the memorial.
- A test checks that the leaf module has no imports.

### IN-07: Stored menus over 200 items are truncated on load without notice

**Files modified:** `src/components/public/menu-provider.tsx`, `src/lib/menu-limits.ts`, `src/__tests__/components/menu-provider.test.tsx`, `src/__tests__/lib/menu-limits.test.ts`
**Commit:** 829e2d1
**Applied fix:**
- `loadFromStorage` reports when distinct valid items past `MENU_MAX_ITEMS` were dropped.
- The provider then shows `toast.warning(MENU_TRIMMED_MESSAGE, { id: "menu-trimmed" })`. The fixed id means React Strict Mode's double effect still shows one toast. The toast uses the Toaster's normal popover tokens.
- The trimmed list is saved back, so the notice appears once. Tests confirm no notice on the next load, or when only duplicates and invalid entries were removed.

### IN-08: The sweep never runs when the purge throws

**Files modified:** `src/app/api/cron/purge-trash/route.ts`, `src/__tests__/api/cron-purge-trash.test.ts`, `src/__tests__/lib/cache-tags.test.ts`
**Commits:** 41a72ad, b331532 (updates the cache-tags source check to match the new failure path)
**Applied fix:** When the purge throws, the route:
- catches the error and logs a sanitized code;
- expires the public photo cache, because rows may already be gone;
- still runs the sweep;
- returns `500 { error: "Purge failed", code, sweep }` with `NO_STORE_HEADERS`.

Running the sweep at that point is safe. It re-reads the database itself and deletes nothing unless every one of its own reads succeeds. Rows the purge removed before failing leave exactly the orphans the sweep exists to remove. This is documented in the route header.

---

_Fixed: 2026-12-20T19:40:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
