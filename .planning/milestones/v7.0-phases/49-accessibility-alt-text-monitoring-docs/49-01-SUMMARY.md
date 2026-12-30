---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 01
subsystem: ui
tags: [colors, tokens, satori, toasts]
requires: []
provides:
  - src/lib/theme-tokens.ts literal mirrors pinned to globals.css
affects: [no-raw-colors guard]
key-files:
  created: [src/lib/theme-tokens.ts, src/__tests__/lib/theme-tokens.test.ts]
  modified: [src/app/icon.tsx, "src/app/api/images/placeholder/[id]/route.ts", src/__tests__/lib/no-raw-colors.test.ts]
key-decisions:
  - "Color allowlist shrinks to theme-tokens.ts and email-templates.ts"
requirements-completed: [QUAL-04]
completed: 2026-12-18
---

# Phase 49 Plan 01: Theme token mirror Summary

Favicon and placeholder SVG now take colors from `src/lib/theme-tokens.ts`, pinned to globals.css `:root` by a test; the raw-color allowlist is down to two mirror files and sonner's light-theme contract is guarded.

## Commits
- 6f0123d feat(49-01): theme token mirror pinned to globals.css, toast regression test
- 7ba3870 refactor(49-01): favicon and placeholder SVG colors from the token mirror

## RED proofs
- Task 1: theme-tokens.test.ts failed with "Cannot find package '@/lib/theme-tokens'" (0 tests ran).
- Task 2: no-raw-colors.test.ts failed listing icon.tsx:9, icon.tsx:10 and the placeholder route lines 13 and 14 as literals (1 failed, 5 passed).

## Verification
- Targeted: theme-tokens, no-raw-colors, no-gradients, email-template-colors, no-constant-copies, placeholder-svg, images-auth, robots-sitemap: 7/7 files, 80/80 tests green (task 2 run); task 1 run 3 files, 23 tests green.
- Placeholder SVG bytes before/after diff: identical. `GET()` still argument-free. globals.css unchanged.
- Success-on-popover contrast test passes (>= 4.5).

## P-GATE
- lint --max-warnings=0: exit 0
- typecheck: exit 0
- test: 111 of 112 files passed, 1831 of 1832 tests passed. One failure, not re-run:

```
FAIL  src/__tests__/lib/neon-connection.test.ts > Neon runtime connection (CLOUD-01) > connects to Neon via PrismaPg pooled adapter and reads seed data
TestTimeoutError: Test timed out in 5000ms.
 ❯ src/__tests__/lib/neon-connection.test.ts:23:20
```
This is a live-database test (`it.skipIf(!hasDb)`) that timed out on the network call. It does not import any file changed here. Gate is therefore not fully green; flagged for the orchestrator.

## Notes
- QUAL-04's sonner sub-item was already satisfied before this phase; sonner.tsx was not edited. The guard already covered hex/rgb in .tsx, so "extend the guard" reduced to shrinking the allowlist.

## Deviations from Plan
None in code. P-GATE test step red due to the unrelated live-DB timeout above.

## Self-Check: PASSED
