---
phase: 41-auth-access-lockdown
plan: 07
subsystem: authorization-ui
tags: [ui, authorization, albums, action-result]

requires:
  - "41-02: permissions.ts (actorFromSession, canMutateCollection), action-result.ts (ActionResult, actionErrorMessage), collection actions returning ActionResult"
provides:
  - "SortablePhotoGrid readOnly prop: thumbnails only, no Sortable/handle/remove/layout select in the DOM"
  - "Grid, PhotoLibraryPicker, DeleteCollectionButton and CollectionForm read ActionResult; failures revert optimistic state and toast mapped or fixed copy"
  - "albums/[id]: surface-by-id owner gate, canManage-gated controls, owner-only Delete Collection, member-filtered picker library"
  - "albums list: Site Surfaces section owner-only"
  - "CollectionForm action prop type: (input) => Promise<ActionResult>"
affects: [41-08, 41-09]

tech-stack:
  added: []
  patterns:
    - "Client D-19 handler with optimistic revert: const prev = items; ...; if (!result.ok) { setItems(prev); toast.error(actionErrorMessage(result.error, FALLBACK)); return; } catch { setItems(prev); toast.error(FALLBACK) }"
    - "Server action wrapper returns the action's ActionResult; create path returns failures and redirects on success"

key-files:
  created:
    - src/__tests__/components/sortable-photo-grid.test.tsx
  modified:
    - src/components/dashboard/sortable-photo-grid.tsx
    - src/app/(dashboard)/dashboard/memorial/media/photo-library-picker.tsx
    - src/app/(dashboard)/dashboard/photos/albums/[id]/delete-collection-button.tsx
    - src/app/(dashboard)/dashboard/photos/albums/[id]/page.tsx
    - src/app/(dashboard)/dashboard/photos/albums/page.tsx
    - src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx
    - src/app/(dashboard)/dashboard/photos/albums/new/page.tsx

key-decisions:
  - "Album page header: surface -> '<title> (Surface)'; album + canManage -> 'Edit Collection'; album read-only -> collection title"
  - "Picker library is fetched only when the picker renders (album + canManage); members see only uncollected photos they uploaded, owner/admin unfiltered"
  - "handleReorder now captures prev before the optimistic set (previously reverted to the closure's items, same value) so returned and thrown failures revert identically"

requirements-completed: []  # AUTHZ-04 also carried by 41-08/41-09

duration: 4min
completed: 2026-12-07
---

# Phase 41 Plan 07: Album Page and Collections List Gating Summary

**Album pages now render management controls only for the creator, admins and the owner (others get a control-free read-only grid), surfaces reached by id are owner-only, Delete Collection is owner-only, members' Add-from-Library lists only their own uploads, Site Surfaces is owner-only in the list, and every remaining collection-action caller reads the returned ActionResult code instead of thrown messages.**

## Performance

- Duration: ~4 min
- Tasks: 2/2
- Files: 1 created, 7 modified

## Accomplishments

- `SortablePhotoGrid` `readOnly` mode: plain grid of thumbnail cards; no drag handles, remove buttons or layout selects in the DOM. Editable mode unchanged for the owner-only memorial/featured pages.
- Grid reorder/layout/remove, picker add, Delete Collection: D-19 result handling with fixed fallbacks ("Failed to save order", "Failed to update layout", "Failed to remove photo", "Failed to add photo", "Failed to delete"); `FEATURED_FULL` on the Featured picker shows "Featured is full (9 photos max)."; no `err.message` anywhere.
- `albums/[id]/page.tsx`: `requireRole` + `actorFromSession`; `if (collection.kind === "surface") await requireRole(["owner"])`; `canManage = canMutateCollection(actor, collection)` gates CollectionForm, picker and `readOnly={!canManage}`; `handleUpdate` returns `updateCollection(id, input)`.
- `albums/page.tsx`: Site Surfaces only when `actor.role === "owner"`.
- `albums/new/page.tsx` + `collection-form.tsx`: create/update failures (TITLE_REQUIRED, COVER_NOT_IN_COLLECTION, PERMISSION_DENIED) surface UI-SPEC copy in the existing destructive alert and toast; no success toast on failure; thrown errors show "Something went wrong".

## Task Commits

1. Task 1 RED: `4f3b406` test(41-07): add failing tests for read-only grid and result-code toasts
2. Task 1 GREEN: `ef72b41` feat(41-07): read-only photo grid and result-code toasts in grid, picker, delete
3. Task 2: `7dcc78b` feat(41-07): gate album page and collections list by role and ownership

## Verification

- `npx vitest run src/__tests__/components/sortable-photo-grid.test.tsx`: 7/7 pass (RED run against the pre-change grid: 3 failing)
- `npm test`: 32 files, 584 tests pass
- `npm run lint`: exit 0
- `npm run typecheck`: exit 0
- All acceptance-criteria greps match (3/1/1 `actionErrorMessage(result.error` in grid/picker/delete, 1 in collection-form, 0 `err.message` / `err instanceof Error` in all four files)

## TDD Gate Compliance

RED (`test(41-07)` 4f3b406) precedes GREEN (`feat(41-07)` ef72b41). No refactor commit needed.

## Deviations from Plan

None - plan executed exactly as written. (Minor: `handleReorder` now snapshots `prev` before the optimistic update, matching the other two handlers; behavior identical.)

## Known Stubs

None.

## Threat Flags

None - all surface covered by T-41-35..T-41-38 in the plan's threat model.

## Self-Check: PASSED

- FOUND: src/__tests__/components/sortable-photo-grid.test.tsx
- FOUND: 4f3b406, ef72b41, 7dcc78b

## Review Fixes

### Fixed

**1. [Rule 1 - Bug] A successful collection create showed "Something went wrong" (two reviewers reported this; both are fixed by the same change)**
- **Issue:** `new/page.tsx` `handleCreate` called `redirect()` after a successful `createCollection`. In Next 16.2.6, a server-action redirect rejects the client's awaited promise with NEXT_REDIRECT (`server-action-reducer.js` 215-233). So `CollectionForm` always fell into its catch block. It set the destructive alert and showed `toast.error("Something went wrong")`, and "Collection created" never appeared, even though the album had been created.
- **Fix:** `handleCreate` now returns the `ActionResult` from `createCollection` and no longer calls `redirect()`. `CollectionForm` takes an optional `successHref` and calls `router.push(successHref)` after the success toast, which matches `DeleteCollectionButton`. The new page passes `/dashboard/photos/albums`. The edit page passes no `successHref`, so it stays put and shows "Collection updated", which is unchanged.
- **Test:** `src/__tests__/components/collection-form.test.tsx` has 6 tests:
  - Create success shows the toast and navigates.
  - An error code shows the mapped copy, no success toast and no navigation.
  - A thrown error shows the generic copy and no navigation.
  - Update shows its toast and does not navigate.
  - The new page's action returns `{ ok: true }` and does not call `redirect`.
  - Error results pass through unchanged.
  The success test failed against the old form. The page-level test failed against the old page, which was checked by swapping the old page in temporarily.
- **Files:** `src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx`, `src/app/(dashboard)/dashboard/photos/albums/new/page.tsx`, `src/__tests__/components/collection-form.test.tsx`
- **Commit:** bea4aee

### Rejected

None.

### Gate

`npm test` passed: 33 files, 590 tests. `npm run lint` exited 0. `npm run typecheck` exited 0.
