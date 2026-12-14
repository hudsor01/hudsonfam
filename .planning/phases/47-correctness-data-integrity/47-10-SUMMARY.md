---
phase: 47-correctness-data-integrity
plan: 10
subsystem: trash
tags: [trash, ui, a11y, shadcn]
requires:
  - "47-03 (TRASHED, daysLeft, TRASH_RETENTION_DAYS in src/lib/soft-delete.ts)"
  - "47-08 (pagination helpers, DashboardPagination, plural)"
  - "47-09 (restorePhoto, purgePhoto, emptyTrash in src/lib/trash-actions.ts; owner-only trashed image proxy)"
provides:
  - "Badge variant destructive (bg-destructive/10 text-destructive border border-destructive/25)"
  - "src/lib/trash-copy.ts (pure, client-safe): daysLeftLabel, deletePermanentlyBody, emptyTrashBody, emptyTrashPartialMessage, formatDeletedDate"
  - "TrashGrid client component: Restore, Delete permanently, Empty Trash, empty state, focus moves"
  - "/dashboard/photos/trash: owner-only Trash page, 48 per page"
  - "Photos page: owner-only Trash / Trash (n) link and empty-library Trash hint"
affects: [47-11, 47-19, 47-21]
tech-stack:
  added: []
  patterns:
    - "Client mutation without optimistic removal: `startTransition(async () => { const r = await action(); ...; startTransition(() => router.refresh()) })`, so the card stays pending until the refreshed list renders"
    - "Focus after a list item leaves: record the index in a ref on success, apply it in `useEffect([items])` (same index, else previous, else the empty-state action)"
key-files:
  created:
    - src/lib/trash-copy.ts
    - src/app/(dashboard)/dashboard/photos/trash/page.tsx
    - src/app/(dashboard)/dashboard/photos/trash/trash-grid.tsx
    - src/__tests__/lib/trash-copy.test.ts
    - src/__tests__/components/trash-grid.test.tsx
    - src/__tests__/lib/trash-page.test.tsx
  modified:
    - src/components/ui/badge.tsx
    - src/app/(dashboard)/dashboard/photos/page.tsx
    - src/__tests__/lib/dashboard-photos-page.test.tsx
decisions:
  - "TrashItem carries a separate `alt` (caption || title || \"Deleted photo\") next to `name` (caption || title || \"photo\"), because the UI-SPEC uses different fallbacks for the thumbnail alt and the button names"
  - "Each card action runs in its own useTransition and calls router.refresh() inside it, so Restoring... (and the disabled buttons) last until the refreshed list drops the card; a failure ends the transition and the card is idle again"
  - "Delete permanently and Empty Trash use AlertDialogTrigger (controlled open), so Radix returns focus to the trigger on Cancel; Cancel and Escape are ignored while the action runs"
metrics:
  duration: 7min
  completed: 2026-12-14
  tasks: 3
  files: 9
---

# Phase 47 Plan 10: Trash view Summary

The owner can open `/dashboard/photos/trash` from a `Trash` / `Trash (n)` link on the Photos page and see trashed photos newest deletion first, 48 per page, each with `Deleted {Mon D, YYYY}` and a days-left badge that turns destructive at 3 days or fewer. Restore runs right away. Delete permanently and Empty Trash confirm first, in AlertDialogs that stay open while pending. Nothing is removed optimistically, and focus moves to a sensible neighbour when a card leaves (DATA-06, D-08, D-09, UI-SPEC Surface 1).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 12a8aee | `feat(47-10): destructive badge variant and Trash copy helpers` |
| 2 | 7cdd0e9 | `feat(47-10): Trash grid with restore, permanent delete and empty Trash` |
| 3 | 75f88cd | `feat(47-10): owner-only Trash page linked from Photos` |

## What changed

**badge.tsx**: new `destructive` variant `bg-destructive/10 text-destructive border border-destructive/25`. Used only for the urgent days-left badge.

**trash-copy.ts (new, pure)**
- `daysLeftLabel`: `Deletes today` / `1 day left` / `{n} days left`.
- `deletePermanentlyBody`: for n = 0, the sentence without "instead of", then the singular and plural day forms.
- `emptyTrashBody`: the single-photo sentence, or `All {n} photos ... restore them.`
- `emptyTrashPartialMessage`: `Deleted {plural}. {1 photo is | n photos are} still in Trash. Choose Empty Trash again to finish.`
- `formatDeletedDate`: en-US short month, America/Chicago.
- Every count goes through `plural`, and no literal `(s)` appears.

**trash-grid.tsx (new, "use client")**
- Action row `flex gap-3 mt-4 mb-6`, shown only when total > 0. It holds the outline Empty Trash button (`gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive`, Trash2 icon).
- The grid is `ul aria-label="Photos in Trash"`, with the Photos-grid breakpoints and `gap-3`.
- Each card, per the UI-SPEC tree:
  - a proxy thumbnail (`unoptimized`, 400x400, lazy, full opacity)
  - `<time dateTime>`
  - the badge
  - `Restore` (outline sm, `flex-1 gap-2`, RotateCcw)
  - a ghost `icon-sm` Delete permanently button with the `Delete permanently` tooltip
- Accessible names are `Restore {name}` and `Delete {name} permanently`. While pending, the Restore button reads `Restoring...` and its accessible name is `Restoring {name}`. Both card buttons are disabled, and the `li` has `aria-busy="true"` and `opacity-60`.
- Dialogs:
  - `Delete this photo permanently?` with `deletePermanentlyBody(daysLeft)`; pending label `Deleting...`
  - `Empty Trash?` with `emptyTrashBody(total)`; pending label `Emptying...`
  - The confirm uses `e.preventDefault(); void run();`, and the dialog closes when the action settles.
- Toasts:
  - success: `Photo restored`, `Photo deleted permanently`, `Trash emptied`
  - partial Empty Trash: `toast.error(emptyTrashPartialMessage(...))`
  - failures: `actionErrorMessage(code, ACTION_FALLBACK_MESSAGE)`; a thrown action gets the fallback copy
- Focus: after a successful removal, focus goes to the Restore button at the same index, else the previous card, else the empty state's `Back to Photos`.
- Empty state: `Card padding="lg"` with `Trash is empty.`, the 30-day line and an outline sm `Back to Photos` link.

**trash/page.tsx (new, server)**
- `connection()`, then `requireRole(["owner"])`, then the `?page=` parse.
- Queries: `photo.count(TRASHED)`, then a redirect when the page is past the end, then `findMany` on TRASHED ordered by `deletedAt desc, id desc`, with skip/take 48 and `select { id, title, caption, deletedAt }`.
- Breadcrumbs: Photos > Trash. `SectionHeader title="Trash"` has no `action`. The subtitle is `{plural} · Photos here are deleted for good after 30 days.`, or the retention note alone when the Trash is empty.
- Each item's name, alt, ISO date, `Deleted {date}` and `daysLeft` are computed with a single `now`.
- `DashboardPagination` at base path `/dashboard/photos/trash`.

**photos/page.tsx**
- The owner gets a `Trash` / `Trash ({n})` link after Manage Featured, with identical classes.
- `photo.count({ where: TRASHED })` runs inside the existing `Promise.all`, and only when the role is owner. Admins and members get `0` with no query.
- When the library is empty and the Trash is not, the owner's empty-state card adds `{plural(n,"photo")} in Trash.` (`text-sm text-muted-foreground mt-1`) and an outline sm `Open Trash` button (`mt-4`). The existing copy is unchanged.

## Verification

| Gate | Result |
|------|--------|
| Baseline (end of 47-09) | 95 files / 1652 tests |
| Task 1 RED | trash-copy suite failed to import the missing `@/lib/trash-copy` |
| Task 1 verify (trash-copy) | 18/18 |
| Task 1 P-GATE | typecheck clean, lint clean, 96 files / 1670 tests |
| Task 2 verify (trash-grid) | 21/21 |
| Task 2 mutation check | removing the focus calls and the pending aria-label made 6 tests fail; restoring the file made all 21 pass |
| Task 2 P-GATE | typecheck clean, lint clean, 97 files / 1691 tests |
| Task 3 verify (trash-page, dashboard-photos-page) | 32/32 (first run: 1 trash-page assertion failed because `BreadcrumbPage` renders `role="link"` with no href; I fixed the test to filter by href) |
| Task 3 P-GATE | typecheck clean, lint clean, 98 files / 1710 tests |
| Final gate with this SUMMARY present | typecheck clean, lint clean, 98 files / 1710 tests |

The 47-05 soft-delete scan stays green. The new Trash page reads photos through `TRASHED`, and the Photos page still references `NOT_DELETED`.

Acceptance greps:
- `destructive` in badge.tsx: 2. `(s)` in trash-copy.ts: 0.
- trash-grid.tsx: line 1 is `"use client";`. `Delete this photo permanently?|Empty Trash?`: 2. `router.refresh()`: 3.
- trash/page.tsx: `requireRole(["owner"])` 1, `action=` 0. `/dashboard/photos/trash` in photos/page.tsx: 1.

## Deviations from Plan

**1. [Rule 2 - Correctness] TrashItem has an `alt` field next to `name`**
- **Issue:** the interfaces block lists the item fields as `{ id, name, deletedAtIso, deletedLabel, daysLeft }`, with `name = caption || title || "photo"`. The UI-SPEC wants the thumbnail alt to be `caption || title || "Deleted photo"`, and the client cannot rebuild that from `name` without confusing a photo titled "photo" with an untitled one.
- **Fix:** the server also computes `alt`. This only adds a field; every listed field is unchanged.
- **Commit:** 7cdd0e9, 75f88cd

**2. [Rule 2 - Correctness] Cancel and Escape are ignored while a confirm action runs**
- **Issue:** the UI-SPEC says the dialog "stays open while pending". With Cancel and Escape left live, the owner could close it mid-purge, and the result toast would arrive with no visible context.
- **Fix:** `AlertDialogCancel disabled={pending}`, and `onOpenChange` ignores changes while the action runs.
- **Commit:** 7cdd0e9

**3. [Rule 1 - Correctness] The card stays pending through the refresh**
- **Issue:** if the pending state ended as soon as the action returned, the card would show `Restore` again, enabled, until the refresh dropped it. A second click would then get NOT_FOUND.
- **Fix:** `router.refresh()` runs inside the card's transition. A failure still ends the transition right away, so the card is idle again, as specified.
- **Commit:** 7cdd0e9

Placement detail (not a deviation): the plan does not order the owner's empty-library Trash hint against the existing upload link. It renders as: `No photos uploaded yet.`, then `{n} photos in Trash.` as the second line (UI-SPEC "second line"), then the unchanged `Upload your first photo` link, then the `Open Trash` button at `mt-4` (16px, from the declared spacing scale).

## TDD Gate Compliance

The plan prescribes one commit per task (three commits), so there are no separate `test(...)` commits. Task 1's RED was proven by running the new suite before `trash-copy.ts` existed. For Task 2 the component and its tests were written together, and the mutation check above shows the focus and pending-name assertions fail without the behavior. Task 3's tests were written together with the page and passed on first run, apart from the one test-side breadcrumb assertion above.

## Test flakes

None. Every `bun run test` run exited 0.

## Known Stubs

None.

## Threat Flags

None. Mitigated as planned:
- T-47-38: the page calls `requireRole(["owner"])` itself, before any query. A test covers both the call order and the case where a redirecting gate leaves zero queries. The actions re-check the owner (47-09).
- T-47-39: the Trash link and the TRASHED count are rendered and queried only for the owner. Tests check that admins and members never get the count call.
- T-47-40: AlertDialog confirmations on Delete permanently and Empty Trash, and no optimistic removal.
- T-47-41: thumbnails use `/api/images/{id}?size=thumbnail`, which serves trashed photos only to the owner (47-09).

## Owner check (47-19)

The visual and interaction check happens on the preview in 47-19. Local dev would hit the production database before the migrations are applied.

## State updates

I edited STATE.md by hand (position 10/21, plus the 47-10 decision) and ran `roadmap.update-plan-progress 47`. DATA-06 stays Pending in REQUIREMENTS.md, because 47-13, 47-18 and 47-21 still contribute to it.

## Self-Check: PASSED

- FOUND: src/lib/trash-copy.ts, src/app/(dashboard)/dashboard/photos/trash/page.tsx, src/app/(dashboard)/dashboard/photos/trash/trash-grid.tsx, src/__tests__/lib/trash-copy.test.ts, src/__tests__/components/trash-grid.test.tsx, src/__tests__/lib/trash-page.test.tsx
- FOUND: 12a8aee, 7cdd0e9, 75f88cd
