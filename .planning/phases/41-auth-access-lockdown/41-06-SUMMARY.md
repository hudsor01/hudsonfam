---
phase: 41-auth-access-lockdown
plan: 06
subsystem: authorization-ui
tags: [ui, authorization, photos]

requires:
  - "41-02: permissions.ts (actorFromSession, canAddPhotoToCollection, canMutateCollection, canDeletePhoto, Role), action-result.ts (ActionResult, actionErrorMessage, PERMISSION_DENIED_MESSAGE), collection/photo actions returning ActionResult"
  - "41-05: upload route enforces the same collection rule + Featured cap server-side"
provides:
  - "src/app/(dashboard)/dashboard/photos/photo-menu.ts: pure buildPhotoMenu({ role, isPhotoOwner, collections, canDelete }) -> { surfaceItems, albumItems, showCollections, showSeparatorBetweenGroups, showDelete }; MenuCollection type"
  - "PhotoActions props: { photoId, role, isPhotoOwner, collections: MenuCollection[], memberCollectionIds, deleteAction?: () => Promise<ActionResult> }"
  - "photos page: per-photo eligible collections via canAddPhotoToCollection, deleteAction only when canDeletePhoto, Manage Featured owner-only"
  - "upload page: collection list filtered by canMutateCollection; upload-form labels by title only"
affects: [41-07, 41-09]

tech-stack:
  added: []
  patterns:
    - "Pure menu model next to the client component; the server page filters first, the model mirrors the rule defensively"
    - "Optional server-action prop passed via conditional spread {...(canDelete && { deleteAction })}; absence hides the control"
    - "Client D-19 handler: const result = await action(); if (!result.ok) toast.error(actionErrorMessage(result.error, FALLBACK)); catch -> fixed FALLBACK"
    - "Radix DropdownMenu under happy-dom: open root with pointerDown only (button 0), open sub-menu with keyDown ArrowRight on the sub-trigger"

key-files:
  created:
    - src/app/(dashboard)/dashboard/photos/photo-menu.ts
    - src/__tests__/components/photo-actions.test.tsx
  modified:
    - src/app/(dashboard)/dashboard/photos/photo-actions.tsx
    - src/app/(dashboard)/dashboard/photos/page.tsx
    - src/app/(dashboard)/dashboard/photos/upload/page.tsx
    - src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx

key-decisions:
  - "Delete visibility is driven by the presence of deleteAction (server decides via canDeletePhoto) AND role owner/admin in the model; the AlertDialog is also removed from the DOM when Delete is hidden"
  - "Collection add/remove share one fallback ('Failed to update collection'); delete uses 'Failed to delete'; thrown errors never surface err.message"
  - "AUTHZ-04 left Pending in REQUIREMENTS.md: 41-07/08/09 also carry it (album pages, verification)"

requirements-completed: []  # AUTHZ-04 photos-grid/upload UI half done; album pages (41-07) and later plans still pending

duration: 4min
completed: 2026-12-07
---

# Phase 41 Plan 06: Role-Aware Photo Grid and Upload Selector Summary

**The photo grid's dropdown and the upload collection selector now offer only what the server would accept: Memorial/Featured only to the owner (labelled by their own title), albums per creator/admin rules, Delete only for owner/admin, Manage Featured only for the owner, and every menu failure toasts fixed UI-SPEC copy from the returned ActionResult code.**

## Performance

- Duration: ~4 min
- Tasks: 2/2
- Files: 2 created, 4 modified

## Accomplishments

- `buildPhotoMenu` pure model: surfaces only for `owner`; albums dropped for a member on someone else's photo; sub-menu hidden when empty; separator only when both groups exist; Delete only when `canDelete` and role is owner/admin.
- `PhotoActions`: consumes the model, removes the `(Memorial)` span, removes the pre-Delete separator, the Delete item and the AlertDialog from the DOM when hidden, and reads `ActionResult` for add/remove/delete (D-19). No `err.message` / `err instanceof Error` remains.
- `photos/page.tsx`: `requireRole` + `actorFromSession`; collections selected with `createdById`; each photo gets `canAddPhotoToCollection`-filtered collections, `isPhotoOwner`, `role`; the `deleteAction` closure (`return deletePhoto(photo.id)`) is passed only when `canDeletePhoto(actor)`; "Manage Featured" link gated by `actor.role === "owner"`.
- `upload/page.tsx`: collections filtered with `canMutateCollection` before reaching `UploadForm`; `upload-form.tsx` drops the legacy `(Memorial)` suffix.

## Task Commits

1. Task 1 RED: `fde1230` test(41-06): add failing tests for role-aware photo menu model and result-code toasts
2. Task 1 GREEN: `a64dbc0` feat(41-06): role-aware photo menu with result-code toasts (AUTHZ-04)
3. Task 2: `5a35fc2` feat(41-06): upload collection selector follows collection permissions

## Test Limitations

Rendered dropdown assertions ran under happy-dom. None were dropped. All 8 rendered `PhotoActions` cases run against the real Radix `DropdownMenu` and `AlertDialog`: owner labels exactly `Memorial`, `Featured`, `Album A` with no `(Memorial)`; member-on-other's-photo shows only View Full Size (no Add to collection, Delete or separator); FEATURED_FULL, PERMISSION_DENIED and rejected-add toasts with no success toast; successful add; delete NOT_FOUND -> "Failed to delete" with no "Photo deleted"; successful delete -> "Photo deleted".

One change from the plan's suggested open sequence: the plan said to fire `pointerDown` then `keyDown Enter` on the trigger. A probe showed that sequence opens the menu and then toggles it closed again (Radix treats Enter on the trigger as a toggle). The tests fire `pointerDown` alone to open the root menu and `keyDown ArrowRight` on the sub-trigger to open "Add to collection".

## Deviations from Plan

**1. [Rule 3 - Blocking] Radix menu open sequence in tests**
- **Found during:** Task 1 GREEN
- **Issue:** The plan's `pointerDown` + `keyDown Enter` sequence leaves the menu closed under happy-dom (Enter toggles it shut again), so the rendered assertions could not find menu items.
- **Fix:** Open the root with `pointerDown` only and the sub-menu with `ArrowRight`, confirmed with a throwaway probe test (deleted, never committed). All rendered assertions are kept; the plan's fallback (model-only tests) was not needed.
- **Files modified:** src/__tests__/components/photo-actions.test.tsx
- **Commit:** a64dbc0

## Verification

- `npx vitest run src/__tests__/components/photo-actions.test.tsx`: 14/14 passed (6 model + 8 rendered)
- `npm test`: 30 files, 575 tests passed; `npm run lint`: exit 0; `npm run typecheck`: exit 0
- All acceptance greps pass: no `(Memorial)` in photo-actions.tsx or upload-form.tsx; `buildPhotoMenu(` in photo-actions; `canAddPhotoToCollection(`, `canDeletePhoto(`, `actor.role === "owner"` and `return deletePhoto(photo.id)` in photos/page.tsx; 2 occurrences of `actionErrorMessage(result.error`; `Promise<ActionResult>` prop type; `canMutateCollection(` and `createdById: true` in upload/page.tsx

## Threat Model

- T-41-32 (mitigate): UI filtering is defense-in-depth only; the 41-02 actions and 41-05 upload route still re-check every mutation.
- T-41-33 (mitigate): Toasts come only from `actionErrorMessage` or fixed fallbacks. A test asserts that a thrown "secret server detail" never reaches `toast.error`.
- T-41-34 (accept): No change.

## Known Stubs

None.

## Next Phase Readiness

41-07 (album pages) can reuse `actorFromSession` + `canMutateCollection` the same way, and can reuse the Radix happy-dom open pattern for any dropdown tests.

## Self-Check: PASSED

All 3 created/summary files exist; commits fde1230, a64dbc0, 5a35fc2 are in git log.

## Review Fixes

**Fixed**

- **[minor] Dead `kind` prop on UploadForm** (commit 1d7286a). After the `(Memorial)` suffix was removed, `UploadForm` no longer read `kind`, but the upload page still sent it to the client. `upload/page.tsx` now maps eligible collections to `{ id, title }`. The Prisma `select` still includes `kind` because `canMutateCollection` needs it on the server. The `kind` field was removed from the `Collection` interface in `upload-form.tsx`. New test `src/__tests__/components/upload-page.test.tsx` renders `UploadPage` as owner and as member. It checks that the props passed to `UploadForm` are role-filtered (members get only their own albums, and surfaces are hidden) and contain only `id` and `title`.

**Rejected**

None.

**Gate after fixes:** `npm test` 31 files / 577 tests passed; `npm run lint` exit 0; `npm run typecheck` exit 0.
