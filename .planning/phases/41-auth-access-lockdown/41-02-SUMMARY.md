---
phase: 41-auth-access-lockdown
plan: 02
subsystem: authorization
tags: [authorization, prisma, migration, action-result, vitest]

requires: []
provides:
  - "prisma/schema.prisma: Collection.createdById String? + @@index([createdById])"
  - "prisma/migrations/20261206210000_add_collection_created_by/migration.sql: ADD COLUMN + owner backfill + index (NOT applied; owner applies in 41-08)"
  - "src/lib/permissions.ts: Role, Actor, toRole, actorFromSession, isAdminish, canMutateCollection, canEditPhoto, canAddPhotoToCollection, canDeletePhoto (pure, client-safe)"
  - "src/lib/action-result.ts: ACTION_ERROR_CODES, ActionErrorCode, ActionResult<T>, actionOk, actionError, PERMISSION_DENIED_MESSAGE, INVITE_EMAIL_ERROR, ACTION_ERROR_COPY, actionErrorMessage (pure, client-safe)"
  - "src/lib/featured.ts: FEATURED_FULL_MESSAGE"
  - "src/lib/collection-actions.ts: all 8 actions return Promise<ActionResult> with surface/ownership checks"
  - "src/lib/dashboard-actions.ts: deletePhoto returns Promise<ActionResult> (NOT_FOUND / ok)"
affects: [41-04, 41-05, 41-06, 41-07, 41-08]

tech-stack:
  added: []
  patterns:
    - "Server actions return ActionResult codes for expected failures; requireRole redirects and Prisma errors still throw"
    - "Clients map codes via actionErrorMessage(code, fallback); NOT_FOUND / INVALID_INPUT intentionally have no copy and use the caller fallback"
    - "Permission predicates are pure (no imports) so server actions, the upload route, and client components share one rule set"
    - "loadCollection(id) selects { kind, slug, createdById } before every collection write"

key-files:
  created:
    - prisma/migrations/20261206210000_add_collection_created_by/migration.sql
    - src/lib/permissions.ts
    - src/lib/action-result.ts
    - src/__tests__/lib/permissions.test.ts
    - src/__tests__/lib/action-result.test.ts
  modified:
    - prisma/schema.prisma
    - src/lib/featured.ts
    - src/lib/collection-actions.ts
    - src/lib/dashboard-actions.ts
    - src/__tests__/lib/collection-actions.test.ts
    - src/__tests__/lib/dashboard-actions.test.ts

key-decisions:
  - "actionErrorMessage uses an own-property check so prototype keys (toString, __proto__) can never resolve to copy and always fall back"
  - "setPhotoLayout validates the layout (INVALID_INPUT) before loading the collection, so a bad layout costs no DB read"
  - "deleteCollection maps the reserved-surface case to INVALID_INPUT (no dedicated code); owner-only authorization unchanged"
  - "deletePhoto: photo.originalPath accessed without optional chaining after the NOT_FOUND early return"

requirements-completed: []  # AUTHZ-04 server-action half done; upload route (41-05) + UI (41-06/07) still pending

duration: 6min
completed: 2026-12-07
---

# Phase 41 Plan 02: Collection Ownership and ActionResult Contract Summary

**Surface collections are owner-only, members are limited to albums they created and photos they uploaded, and every collection action plus deletePhoto returns typed `ActionResult` codes. Copy now comes from a shared code-to-copy map instead of thrown messages.**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-12-07T14:47Z
- **Completed:** 2026-12-07T14:53Z
- **Tasks:** 2 (both TDD: RED then GREEN)
- **Files modified:** 11

## Accomplishments

- `Collection.createdById` added to the schema, with a hand-written migration that backfills existing albums to the earliest owner account. Surfaces stay NULL. The migration has NOT been applied: no `migrate`/`db push` command was run. Only `prisma validate` and `prisma generate` ran.
- `src/lib/permissions.ts` holds the role/ownership rules for D-06, D-07 and D-09 as pure functions:
  - Surfaces are owner-only.
  - Admins and the owner can change any album.
  - Members can change an album only when `createdById === actor.id`. A null `createdById` counts as owner-created.
- `src/lib/action-result.ts` defines the D-19 contract: 9 error codes, `ActionResult<T>`, `actionOk`/`actionError`, the UI-SPEC copy map and `actionErrorMessage`. Raw codes never reach the UI.
- What each collection action now enforces:
  - `addPhotoToCollection`: checks collection and photo ownership for members, and returns `FEATURED_FULL` instead of throwing.
  - `removePhotoFromCollection` and `setPhotoLayout`: check collection permission before writing.
  - `reorderCollectionPhoto`: checks collection permission, then confirms every photo ID belongs to the collection (`count` vs unique IDs) before the `$transaction`.
  - `setPhotoPublished`: members can change only photos they uploaded.
  - `createCollection`: records `createdById`.
  - `updateCollection`: checks collection permission and that the cover photo is in the collection.
  - `deleteCollection`: returns `NOT_FOUND` or `INVALID_INPUT` instead of throwing.
- `deletePhoto` returns `NOT_FOUND` before any delete when the photo is missing, and `{ ok: true }` on success. A `requireRole` rejection still rejects, and production-bugs.test.ts still passes.

## Task Commits

1. **Task 1 RED:** `57afc30` test(41-02): add failing tests for permission predicates and ActionResult contract
2. **Task 1 GREEN:** `ae5ce7e` feat(41-02): add Collection.createdById, permission predicates, ActionResult contract
3. **Task 2 RED:** `55179a3` test(41-02): add failing tests for collection ownership rules and ActionResult returns
4. **Task 2 GREEN:** `15c4096` feat(41-02): enforce surface/ownership rules and typed ActionResult in collection actions

## Files Created/Modified

- `prisma/schema.prisma`: `createdById String?` plus index on `Collection`
- `prisma/migrations/20261206210000_add_collection_created_by/migration.sql`: ADD COLUMN, owner backfill for `kind = 'album'`, CREATE INDEX
- `src/lib/permissions.ts`: pure permission predicates
- `src/lib/action-result.ts`: ActionResult contract and code-to-copy map
- `src/lib/featured.ts`: `FEATURED_FULL_MESSAGE` built from `FEATURED_MAX`
- `src/lib/collection-actions.ts`: hardened actions returning `ActionResult`
- `src/lib/dashboard-actions.ts`: only `deletePhoto` changed; the member and invite actions are left for 41-04
- `src/__tests__/lib/permissions.test.ts`, `src/__tests__/lib/action-result.test.ts`: new
- `src/__tests__/lib/collection-actions.test.ts`: tests that expected thrown errors now assert returned codes; added member/admin/owner tests for each action
- `src/__tests__/lib/dashboard-actions.test.ts`: `deletePhoto` describe block only (ok + NOT_FOUND)

## Decisions Made

See `key-decisions` in the frontmatter.

## Deviations from Plan

None. The plan ran as written.

The only adjustment: the Task 2 test file first used a shared `PERMISSION_DENIED` constant. Before the GREEN commit I replaced it with the literal `{ ok: false, error: 'PERMISSION_DENIED' }` so the acceptance grep (at least 8 literal matches) is met as written. The file now has 15.

## Issues Encountered

`requirements.mark-complete AUTHZ-04` was run and then reverted to Pending in REQUIREMENTS.md. AUTHZ-04 also covers the upload route (41-05) and hiding owner-only controls from members (41-06/07), so only the server-action half is done here.

## Known Stubs

None.

## Threat Coverage

- T-41-10: `canMutateCollection` blocks admins and members on surfaces before any write. Covered for add, remove, layout, reorder and update.
- T-41-11: members are limited to their own albums and photos, and a null `createdById` denies them.
- T-41-12: reorder checks that every photo ID belongs to the collection before the transaction.
- T-41-13: `updateCollection` returns `COVER_NOT_IN_COLLECTION` unless the cover photo is in the collection.
- T-41-14: migration not applied; owner applies it in 41-08.
- T-41-15: only fixed codes are returned; `actionErrorMessage` falls back for unknown codes and prototype keys.

## User Setup Required

The owner must apply `prisma/migrations/20261206210000_add_collection_created_by` to Neon (plan 41-08) before deploy. Until then the code treats every album as owner-created.

## Next Phase Readiness

- 41-04 can import `INVITE_EMAIL_ERROR`, `actionError("OWNER_ACCOUNT_LOCKED" | "SELF_ACCOUNT_LOCKED" | "INVITE_EMAIL_INVALID")` and `ActionResult` from `@/lib/action-result`.
- 41-05 (upload route) can reuse `canMutateCollection`, `actorFromSession` and `FEATURED_FULL_MESSAGE`.
- 41-06 and 41-07 need to switch callers (`photo-actions.tsx`, `sortable-photo-grid.tsx`, `photo-library-picker.tsx`, `delete-collection-button.tsx`, `albums/new/page.tsx`, `albums/[id]/page.tsx`, `photos/page.tsx`) to handle the result objects. They currently ignore the return value, so typecheck passes.

## Verification

- `npx prisma validate && npx prisma generate`: pass (client 7.8.0; `createdById` present in `generated/prisma/models/Collection.ts`)
- Targeted vitest (5 files): 169/169 pass
- `npm test`: 21 files, 425/425 pass. `npm run lint`: clean. `npm run typecheck`: clean.

## Self-Check: PASSED

- FOUND: prisma/migrations/20261206210000_add_collection_created_by/migration.sql
- FOUND: src/lib/permissions.ts
- FOUND: src/lib/action-result.ts
- FOUND: src/__tests__/lib/permissions.test.ts
- FOUND: src/__tests__/lib/action-result.test.ts
- FOUND commits: 57afc30, ae5ce7e, 55179a3, 15c4096

## Review Fixes

Both independent-review findings were confirmed against the code and fixed.

**1. [minor] updateCollection saved an empty title for whitespace-only input (commit f70c717)**
- Root cause: only `createCollection` enforced `TITLE_REQUIRED`. `updateCollection` used `input.title ? { title: input.title.trim() } : {}`, so `'   '` saved `""`, and `""` was silently skipped. The zod `collectionFormSchema` used `min(1)` without trimming.
- Fix: `updateCollection` trims a supplied title and returns `TITLE_REQUIRED` before any write when the result is empty. `collectionFormSchema.title` is now `z.string().trim().min(1, "Title is required")`, so the form shows the error itself.
- Tests: blank `'  '` and `''` both return `TITLE_REQUIRED` with no writes. A padded title is saved trimmed. An omitted title leaves `data` without a title. New `src/__tests__/lib/schemas.test.ts` rejects a whitespace-only title.

**2. [minor] No test checked which collection id the permission lookup used (commit 4acf546)**
- Fix: added an `expectCollectionLookup(id)` helper. It asserts `collection.findUnique` ran exactly once with `{ where: { id }, select: { kind: true, slug: true, createdById: true } }`. Applied to the allow and deny paths for add, remove, reorder, layout, and update.
- Mutation check: changing `removePhotoFromCollection` to `loadCollection(photoId)` fails 2 tests. Source restored afterward.

**Rejected:** none.

**Gate after fixes:** `npm test` passed 22 files, 431/431 tests. `npm run lint` and `npm run typecheck` were both clean.
