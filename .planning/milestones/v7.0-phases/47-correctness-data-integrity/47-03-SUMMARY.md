---
phase: 47-correctness-data-integrity
plan: 03
subsystem: photos-data
tags: [soft-delete, trash, test-infra, wave-0]
requires:
  - "47-01 (Photo.deletedAt / deletedById columns with the SetNull FK, migration committed but unapplied)"
provides:
  - "src/lib/soft-delete.ts: NOT_DELETED, PUBLIC_PHOTO, TRASHED, TRASH_RETENTION_DAYS (30), trashCutoff(), daysLeft(), client-safe"
  - "prismaMock: photo.updateMany/deleteMany/aggregate, collectionPhoto.aggregate, passthroughTransaction() helper"
  - "updateTag/revalidateTag stubs in the four suites that replace next/cache wholesale"
  - "deletePhoto = conditional soft delete (Move to Trash), no R2 call"
  - "Move to Trash dialog copy (owner vs admin) with a visible pending state"
affects: [47-04, 47-05, 47-06, 47-09, 47-10, 47-11]
tech-stack:
  added: []
  patterns:
    - "Conditional updateMany (where id + deletedAt null) so a repeat or concurrent delete returns NOT_FOUND and never rewrites the original deletion time"
    - "AlertDialogAction onClick preventDefault + close in finally, so the dialog stays open while the action is pending"
key-files:
  created:
    - src/lib/soft-delete.ts
    - src/__tests__/lib/soft-delete.test.ts
  modified:
    - src/__tests__/mocks/prisma.ts
    - src/__tests__/lib/collection-actions.test.ts
    - src/__tests__/lib/dashboard-actions.test.ts
    - src/__tests__/production-bugs.test.ts
    - src/__tests__/prod-readiness.test.ts
    - src/lib/dashboard-actions.ts
    - src/app/(dashboard)/dashboard/photos/photo-actions.tsx
    - src/__tests__/components/photo-actions.test.tsx
decisions:
  - "deletePhoto is one conditional prisma.photo.updateMany ({ id, deletedAt: null } -> deletedAt now, deletedById session user); count 0 -> NOT_FOUND. The row, CollectionPhoto rows and R2 objects stay; permanent deletion belongs to the 47-09 purge"
  - "Delete rights unchanged: requireRole([owner, admin]) first, canDeletePhoto untouched (D-08 correction)"
  - "The soft-delete filters stay explicit constants, no Prisma extension (nested relation filters bypass extensions)"
metrics:
  duration: 4min
  completed: 2026-12-14
  tasks: 2
  files: 10
---

# Phase 47 Plan 03: Wave 0 test infrastructure, soft-delete module, Move to Trash Summary

Deleting a photo from the dashboard is now recoverable. `deletePhoto` makes one conditional `photo.updateMany` that sets `deletedAt` and `deletedById`, with no row delete and no R2 call. The dialog says "Move to Trash", and its copy differs for owner and admin. The shared filters and 30-day helpers live in the client-safe `src/lib/soft-delete.ts`. The Wave 0 mock extensions and `next/cache` stubs are in place for the later plans (DATA-06, D-06/D-07).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | f01e7cc | `test(47-03): extend Prisma mock and next/cache stubs, add soft-delete module` |
| 2 | 9073051 | `feat(47-03): deleting a photo moves it to Trash (soft delete)` |

## What changed

**Wave 0 (47-03-01)**
- `src/__tests__/mocks/prisma.ts`:
  - `photo` gains `updateMany`, `deleteMany` and `aggregate`. `collectionPhoto` gains `aggregate`.
  - `$transaction` stays a bare `vi.fn()`.
  - New `passthroughTransaction()` helper. A test opts in to run the callback form against `prismaMock` and to resolve the array form with `Promise.all`.
- The four suites that replace `next/cache` wholesale now stub `updateTag` and `revalidateTag` through `mockUpdateTag` / `mockRevalidateTag`: collection-actions, dashboard-actions, production-bugs and prod-readiness. No assertions changed.
- `src/lib/soft-delete.ts` exports:
  - `NOT_DELETED` = `{ deletedAt: null }`
  - `PUBLIC_PHOTO` = `{ published: true, deletedAt: null }`
  - `TRASHED` = `{ deletedAt: { not: null } }`
  - `TRASH_RETENTION_DAYS = 30`
  - `trashCutoff(now)`
  - `daysLeft(deletedAt, now)`, which returns `max(0, ceil(...))`
  - The module has no server-only import, no `"use server"` and no Prisma import.

**Move to Trash (47-03-02)**
- `deletePhoto`:
  - `const session = await requireRole(["owner","admin"])` still runs first, then the `idSchema` check.
  - Then `updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), deletedById: session.user.id } })`. A count of 0 returns `NOT_FOUND`.
  - It revalidates `/dashboard/photos`, `/dashboard/photos/trash` and `/photos`.
  - The `deleteImageFiles` and `errorSummary` imports are removed; nothing else in the file used them.
- `photo-actions.tsx` uses the UI-SPEC Surface 2 copy:
  - Menu item `Move to Trash`. Title `Move this photo to Trash?`.
  - The dialog body is the owner text when `role === "owner"` and the admin text otherwise.
  - Confirm reads `Move to Trash`, and `Moving...` while pending.
  - The success toast is `Photo moved to Trash`. Failures still map through `actionErrorMessage`.
  - The confirm's `onClick` calls `e.preventDefault()` and then `void handleDelete()`, and `finally` closes the dialog. So the pending label is now actually visible.

## Verification

| Gate | Result |
|------|--------|
| Baseline (before 47-03) | 84 files / 1416 tests |
| Task 1 verify (`soft-delete collection-actions dashboard-actions production-bugs prod-readiness`) | 5 files / 245 tests passed |
| Task 1 P-GATE | typecheck clean, lint clean, 85 files / 1425 tests (+9 soft-delete) |
| Task 2 verify (`dashboard-actions photo-actions`) | 2 files / 70 tests passed |
| Task 2 P-GATE | typecheck clean, lint clean, 85 files / 1430 tests |

Acceptance greps:
- `passthroughTransaction` appears 1 time in the mock, and `aggregate: vi.fn()` 2 times.
- `updateTag:` appears in each of the 4 suites.
- `server-only|use server` in soft-delete.ts: 0.
- `prisma.photo.delete(` in dashboard-actions.ts: none. `photo.updateMany`: 1.
- `Move this photo to Trash?`: 1. `permanently delete`: 0.
- `return isAdminish(actor)` in permissions.ts is 2 before and after; the file is untouched.

Mutation check: with `e.preventDefault()` removed, the pending-state test fails (the dialog closes at once). The file was restored afterwards.

## Deviations from Plan

**1. [Style match] The next/cache stub mocks are plain `const`, not `vi.hoisted`**
- The plan says to declare them "via `vi.hoisted` (match how each file declares `mockRevalidatePath`)". All four files declare `mockRevalidatePath` as a plain top-level `const`, so the new mocks follow that existing style.
- This works because the factories reference them inside arrow functions, which only run at call time.

**2. [Doc wording] The soft-delete.ts header avoids the literal words `server-only` / `use server`**
- The first draft said the module had no "use server" and no server-only import. That tripped the plan's own `grep -c` acceptance check, which expects 0.
- The comment was reworded before the commit. There is no behaviour change.

Not done here, by plan scope: cache-tag invalidation in `deletePhoto` (`updateTag(PUBLIC_PHOTOS_TAG)`). PATTERNS mentions it, but it lands in 47-11. Until then the existing `revalidatePath` calls stand.

The obsolete deletePhoto tests (R2 ordering, R2 failure logging, the findUnique/P2025 race) were replaced by soft-delete equivalents. The id-validation test now also asserts that `photo.updateMany` is not called.

## Known Stubs

- `revalidatePath("/dashboard/photos/trash")` in `src/lib/dashboard-actions.ts` points at a route that plan 47-10 creates. Until then the call is a harmless no-op.
- The read paths do not yet filter `deletedAt`, so a trashed photo stays visible until 47-04/47-05 apply `NOT_DELETED` / `PUBLIC_PHOTO`. This is intentional wave ordering. Production is unaffected because migration M1 (the `deletedAt` column) is unapplied until 47-14.

## Threat Flags

None. T-47-11..14 are mitigated as planned:
- `requireRole` runs first.
- zod validates the input before any query.
- The conditional `updateMany` handles repeat and concurrent deletes.
- `deletedById` records who deleted the photo.
- No R2 or row deletion happens.

## Self-Check: PASSED

- FOUND: src/lib/soft-delete.ts, src/__tests__/lib/soft-delete.test.ts
- FOUND: f01e7cc, 9073051
