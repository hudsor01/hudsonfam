---
phase: 46-remaining-dependency-targets
plan: 08
subsystem: deps
tags: [deps, age-gate, catch-up, lucide, react-day-picker, react-resizable-panels]
status: partial (2 of 3 landed; react-day-picker blocked (age gate))
requires:
  - phase: 46-07
    provides: "eslint 10 / TypeScript 7 peer blockers recorded"
provides:
  - "lucide-react ^1.91.0 and react-resizable-panels ^4.27.3 at their TARGET values"
  - "STATE.md Deferred Items hold row for react-day-picker 10.0.3 (clears 2026-12-15T11:48:41Z)"
affects: [46-09]
tech-stack:
  added: []
  patterns: ["execution-time P-AGE decides LAND/HOLD per package; held packages re-run the same plan after clears-at"]
key-files:
  created:
    - .planning/phases/46-remaining-dependency-targets/46-08-SUMMARY.md
  modified:
    - package.json
    - bun.lock
    - .planning/STATE.md
key-decisions:
  - "46-08: lucide-react 1.91.0 (56.6h) and react-resizable-panels 4.27.3 (50.5h) LANDED after the 48h age gate"
  - "46-08: react-day-picker 10.0.3 HELD (27.1h at 2026-12-14T14:52:55Z); stays ^10.0.2 (installed 10.0.2); clears 2026-12-15T11:48:41Z; re-run 46-08 after clears-at"
requirements-completed: []
duration: ~6 min
completed: 2026-12-14 (partial)
---

# Phase 46 Plan 08: Age-gate catch-up Summary

lucide-react ^1.91.0 and react-resizable-panels ^4.27.3 are landed with the full gate green. react-day-picker 10.0.3 is still under Aikido's 48h minimum age, so it stays at ^10.0.2 and has a STATE.md hold row. **Status: partial. react-day-picker is blocked (age gate).** Re-run 46-08 after 2026-12-15T11:48:41Z to land it. Nothing was bypassed and nothing was pushed.

## Commits

- b64bf52 `chore(46-08): land lucide-react@1.91.0 react-resizable-panels@4.27.3 after the 48h age gate` (package.json, bun.lock)
- d154792 `docs(46-08): record age-gated hold for react-day-picker` (.planning/STATE.md)

## Task 1: decision table (checked 2026-12-14T14:52:55Z UTC)

P-AGE (`/private/tmp/claude-501/s/719011484484/scratchpad/age-check.cjs`) reads `time[<version>]` from read-only registry metadata.

| Package | Committed (46-01) | Target | Published (UTC) | Age (h) | Decision | Clears at (UTC) |
|---|---|---|---|---|---|---|
| lucide-react | ^1.90.0 | ^1.91.0 | 2026-12-12T06:14:49Z | 56.6 | LAND | 2026-12-14T06:14:49Z (already cleared) |
| react-resizable-panels | ^4.27.2 | ^4.27.3 | 2026-12-12T12:23:16Z | 50.5 | LAND | 2026-12-14T12:23:16Z (already cleared) |
| react-day-picker | ^10.0.2 | ^10.0.3 | 2026-12-13T11:48:41Z | 27.1 | HOLD (blocked, age gate) | 2026-12-15T11:48:41Z |

P-AGE reported `newest-cleared=10.0.2` for react-day-picker, and that version is already installed.

## Task 2: land, lock, gate

- package.json: two entries edited to the exact TARGET strings, `"lucide-react": "^1.91.0"` and `"react-resizable-panels": "^4.27.3"`. `bun install` reported `+ lucide-react@1.91.0` and `+ react-resizable-panels@4.27.3` (2 packages installed).
- Installed versions (node_modules): lucide-react 1.91.0, react-resizable-panels 4.27.3, react-day-picker 10.0.2.
- P-LOCK (`/private/tmp/claude-501/s/719011484484/scratchpad/lockdiff-46-08.txt`): the lockfile has 4 changed lines. Two are the workspace ranges and two are the package entries (lucide-react 1.90.0 -> 1.91.0, react-resizable-panels 4.27.2 -> 4.27.3, new integrity hashes, peer ranges unchanged). Nothing was added or removed, and there are **no NEW NAMES**. `bun pm untrusted`: `Found 0 untrusted dependencies with scripts.` (matches the 46-01 baseline).
- P-GATE exited 0 (log: `/private/tmp/claude-501/s/719011484484/scratchpad/g46-08.log`):
  - `bun install --frozen-lockfile`: 985 installs across 988 packages, no changes
  - `bun run typecheck`: pass
  - `bun run lint`: pass
  - `bun run test`: 80 files, 1359 tests passed
  - `bun run build`: pass, 1031/1031 static pages
- No call sites needed fixes. The lucide icons, `src/components/ui/resizable.tsx` and `src/components/ui/calendar.tsx` all compile and build without changes.
- Hold: STATE.md Deferred Items now has the row `deps | react-day-picker 10.0.3 held by the 48h minimum age on 2026-12-14T14:52:55Z; installed 10.0.2; clears 2026-12-15T11:48:41Z; land with a package.json edit + bun install + full gate | re-run 46-08 after clears-at`. The grep count is 1.
- Final P-DIFF against 46-TARGET-package.json:

```
engines engines {"node":"26.x"} -
dependencies @tanstack/zod-form-adapter - ^0.42.1
dependencies date-fns - ^4.4.0
dependencies motion - 15.0.2
dependencies react-day-picker ^10.0.2 ^10.0.3
devDependencies dotenv ^17.4.2 -
devDependencies eslint 9.39.4 10.17.0
devDependencies typescript ^6.0.3 ^7.0.2
```

  lucide-react and react-resizable-panels no longer differ. react-day-picker is the hold. Every other line was already decided in an earlier plan: engines (46-06), the removals and dotenv (46-01), eslint and typescript (46-07).

## Follow-up (to complete this plan)

After 2026-12-15T11:48:41Z, re-run 46-08. P-AGE should then show react-day-picker 10.0.3 CLEARED. Edit `"react-day-picker": "^10.0.3"`, then run `bun install`, P-LOCK, P-GATE and commit `package.json bun.lock`. Finally, remove or close the STATE.md hold row and tick 46-08 in ROADMAP.md.

## Deviations from Plan

None. The plan executed as written on the mixed LAND/HOLD path. As the orchestrator directed, ROADMAP 46-08 stays unchecked (annotated as partial) and `state.advance-plan` was not run.

## Known Stubs

None.

## Self-Check: PASSED

- 46-08-SUMMARY.md exists. Commits b64bf52 and d154792 exist on `phase/46-remaining-dependency-targets`.
- package.json has lucide-react ^1.91.0 and react-resizable-panels ^4.27.3. The STATE.md hold row is present once.
