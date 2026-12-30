---
phase: 46-remaining-dependency-targets
plan: 03
subsystem: deps
tags: [deps, tanstack-table, migration, react-table-v9]
requires:
  - phase: 46-02
    provides: bun 1.4.5
provides:
  - "@tanstack/react-table 9.3.1 with data table migrated to useTable + tableFeatures"
  - "Members data table regression test (6 tests) green on v8 and unchanged on v9"
affects: [46-06]
tech-stack:
  added: ["@tanstack/react-table 9.3.1", "@tanstack/table-core 9.3.1"]
  patterns: ["module-scope tableFeatures object shared by table and columns"]
key-files:
  created:
    - src/components/dashboard/data-table-features.ts
    - src/__tests__/components/data-table.test.tsx
  modified:
    - package.json
    - bun.lock
    - src/components/dashboard/data-table.tsx
    - src/app/(dashboard)/dashboard/members/columns.tsx
key-decisions:
  - "DataTable drops the TValue generic (ColumnDef<TFeatures, TData> with default TValue=unknown); v9 types reject the generic TValue form"
  - "row.getAllCells() replaces getVisibleCells(): no column visibility feature is registered, so they are equivalent"
requirements-completed: [DEPS-07]
duration: ~15 min
completed: 2026-12-13
---

# Phase 46 Plan 03: react-table 9.3.1 Summary

react-table 9.3.1 landed with DataTable moved to `useTable` and a module-scope `tableFeatures` (sorting, column filtering, pagination); the Wave 0 test passes byte-unchanged.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Wave 0 members data table test (green on v8) | 3cdf748 |
| 2 | Owner legitimacy check | none (checkpoint) |
| 3 | Install 9.3.1 + migrate | 4bc0c88 |

## Owner checkpoint (Task 2)

Owner reply, verbatim: "yes", received 2026-12-14T00:12:08Z (relayed by the orchestrator). Approved: @tanstack/react-table 9.3.1, @tanstack/table-core 9.3.1, @tanstack/react-store ^0.11.2 (reuses version already in bun.lock). P-AGE: both packages published 2026-10-12, age 1495.4h, CLEARED.

## P-LOCK

bun.lock diff: only `@tanstack/react-table` 8.21.3 -> 9.3.1 and `@tanstack/table-core` 8.21.3 -> 9.3.1 changed. `@tanstack/react-store` and `@tanstack/store` were already in the lockfile, so there are NO new package names. `bun pm untrusted`: 0 untrusted dependencies with scripts.

## Gate results

- `bun install --frozen-lockfile`: clean
- typecheck: pass
- lint: pass (0 warnings after removing the now-unused `react-hooks/incompatible-library` directive and its comment block)
- test: 79 files, 1355 tests passed (data-table test: 6/6, no failures at any point)
- build: pass
- `git diff 3cdf748 -- src/__tests__/components/data-table.test.tsx`: empty

## Deviations from Plan

**1. [Rule 3 - Blocking] v9 type constraints.** `TData` must extend `RowData`; `initialState.pagination` requires `pageIndex: 0`; the generic `TValue` form of `ColumnDef` is not assignable in v9 so the `TValue` generic was removed (only caller is MembersDataTable); `row.getVisibleCells()` does not exist without the column visibility feature, replaced by `row.getAllCells()` (equivalent here). Features slot names matched the plan exactly.

**2. Lint directive removed** as the plan allowed, since lint reported it unused.

Auto-fix attempts: typecheck iterated 3 times, within limit.

## Known Stubs

None.

## Threat Flags

None.

## Notes

Manual members-table UAT remains on the 46-06 preview.

## Self-Check: PASSED
