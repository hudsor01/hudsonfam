---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 05
subsystem: dashboard-a11y
tags: [a11y, keyboard, focus-within, dashboard]
requires: []
provides:
  - keyboard-visible photo actions on Photos grid, memorial picker and sortable grid
  - "PhotoActions trigger named per photo, stable id photo-actions-{photoId} (focus fallback for 49-12)"
affects: [49-12]
key-files:
  modified:
    - src/app/(dashboard)/dashboard/photos/page.tsx
    - src/app/(dashboard)/dashboard/photos/photo-actions.tsx
    - src/app/(dashboard)/dashboard/memorial/media/photo-library-picker.tsx
    - src/components/dashboard/sortable-photo-grid.tsx
  created:
    - src/__tests__/components/photo-library-picker.test.tsx
decisions:
  - "Picker Add button gets aria-label only in the idle state; Adding.../Cap reached keep the visible text as the name (WCAG 2.5.3)"
  - "No user-event dependency: focusability asserted via tabindex != -1 plus element.focus()"
metrics:
  tasks: 2
  completed: 2026-12-18
requirements: [QUAL-06]
---

# Phase 49 Plan 05: Keyboard-visible photo actions Summary

Photo actions on the Photos grid, the memorial library picker and the sortable grid now appear on keyboard focus, while a menu is open, and on touch devices, instead of only on hover. The actions trigger is named per photo.

## Commits
- 72ae98c fix(49-05): photo actions visible on keyboard focus and named per photo (QUAL-06)
- 8c95feb fix(49-05): picker and sortable controls visible on keyboard focus (QUAL-06)

## RED proofs
- 49-05-red1: 2 failed, 43 passed (wrapper `data-slot="photo-actions"` missing, length 0 vs 2; trigger name "Actions for IMG_1.jpg" not found).
- 49-05-red2: 4 failed, 12 passed (picker names/classes/click lookup, sortable class assertions).

## Gate (P-GATE)
lint 0 warnings, typecheck exit 0, test 116 files / 1911 tests passed. Acceptance greps: wrapper class chain count 1, old `aria-label="Photo actions"` count 0, `group-focus-within:opacity-100` count 2 in sortable grid and 1 in picker, no hover-only opacity left in dashboard.

## Deviations from Plan

**1. [Rule 1 - Bug] Duplicate `photoName` props in photo-actions.test.tsx**
- Found during: Task 2 gate (lint react/jsx-no-duplicate-props, TS17001 at 2 sites).
- Issue: my Task 1 bulk replace doubled the prop in two renders; the Task 1 commit therefore did not pass lint/typecheck on its own (vitest still passed).
- Fix: removed duplicates; included photo-actions.test.tsx in the Task 2 commit (a fifth file beyond the plan's list for that task).
- Commit: 8c95feb

Otherwise none.

## Known Stubs
None.

## Threat Flags
None (presentation-only; T-49-15 accepted).

## Self-Check: PASSED
