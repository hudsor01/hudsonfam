---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 02
subsystem: my-menu
tags: [menu, validation, localStorage, AUTHZ-07, 44-WR-04]
requires: []
provides:
  - "Shared menu bounds (src/lib/menu-limits.ts)"
  - "Element-wise getMenuRecipes validation"
  - "Bounded MenuProvider with isFull and full-menu toast"
affects: [my-menu, recipes]
tech-stack:
  added: []
  patterns: ["client-safe shared constants imported by server action and client provider"]
key-files:
  created:
    - src/lib/menu-limits.ts
    - src/__tests__/lib/menu-limits.test.ts
    - src/__tests__/components/menu-provider.test.tsx
  modified:
    - src/lib/schemas.ts
    - src/app/(public)/my-menu/actions.ts
    - src/components/public/menu-provider.tsx
    - src/components/public/add-to-menu-button.tsx
    - src/__tests__/lib/my-menu-actions.test.ts
    - src/__tests__/lib/schemas.test.ts
key-decisions:
  - "Full menu refuses the add with a toast and keeps existing items (not keep-newest)"
  - "menuSlugsSchema is shape-only (array of unknown, max 5000); filtering lives in sanitizeMenuSlugs"
requirements-completed: [AUTHZ-07]
duration: 10min
completed: 2026-12-20
---

# Phase 50 Plan 02: Menu slug validation Summary

One malformed or oversized localStorage entry no longer empties the printed menu: the server filters slugs element by element and the browser enforces the same 200-item / 200-char bounds.

## Commits
- 71e1b3b: shared bounds, element-wise `getMenuRecipes`, shape-only `menuSlugsSchema`, tests
- 300a69b: bounded `MenuProvider` (validate, dedupe, cap on load; `add()` guard; `isFull`), toast in `AddToMenuButton`, provider tests

## Deviations from Plan
- Tests use `fireEvent` instead of user-event (not installed; no new dependencies allowed). No behavior change.
- Probe in the provider test writes the context to a holder inside `useEffect` to satisfy the `react-hooks/globals` lint rule.

Otherwise executed as written.

## Verification
Full suite 133 files / 2228 tests pass hermetically; `bun run typecheck` and `bun run lint` clean.

## Known Stubs
None.

## Self-Check: PASSED
