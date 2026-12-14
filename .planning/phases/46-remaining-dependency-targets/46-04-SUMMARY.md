---
phase: 46-remaining-dependency-targets
plan: 04
subsystem: deps
tags: [deps, vitest, jest-dom, happy-dom, test-infra]
requires:
  - phase: 46-03
    provides: react-table 9.3.1
provides:
  - "vitest 5.1.2 + @testing-library/jest-dom 8.0.0 in one commit; happy-dom 21.0.4 verified"
affects: [46-05]
tech-stack:
  added: ["vitest 5.1.2", "@testing-library/jest-dom 8.0.0"]
  patterns: []
key-files:
  modified:
    - package.json
    - bun.lock
key-decisions:
  - "No test, vitest.config.ts or setup.ts edits were required: suite green on vitest 5 with clearMocks at its default"
requirements-completed: [DEPS-08, DEPS-10, DEPS-11]
duration: ~10 min
completed: 2026-12-13
---

# Phase 46 Plan 04: vitest 5.1.2 + jest-dom 8.0.0 Summary

vitest 5.1.2 and jest-dom 8.0.0 landed together in commit 9dedd41 (package.json + bun.lock only); the full suite passed first try with no test or config changes.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Install both + run suite | 9dedd41 |
| 2 | Full gate + commit | 9dedd41 |

## Checks

- P-AGE: vitest 5.1.2 published 2026-11-25 (444.4h, CLEARED); jest-dom 8.0.0 published 2026-11-19 (597.1h, CLEARED).
- Pre-scan (all empty): `toThrow('')`, `vitest/coverage|environments|node` imports, indented `vi.mock/unmock/hoisted`.
- Installed: vitest 5.1.2, jest-dom 8.0.0, happy-dom 21.0.4 (`bun pm ls` confirms; manifest entry unchanged).

## P-LOCK

- Added/changed: vitest 5.1.2, @testing-library/jest-dom 8.0.0, @vitest/mocker 5.1.2, @vitest/spy 5.1.2, magic-string 0.30.21 -> 1.4.5 (hoisted; drops the @tailwindcss/node nested copy), obug 2.2.1 -> 3.0.0, tinybench 2.9.0 -> 6.2.5, why-is-node-running 2.3.0 -> 3.2.1, nested @testing-library/jest-dom/aria-query 5.3.2.
- Removed: @vitest/expect, @vitest/pretty-format, @vitest/runner, @vitest/snapshot, @vitest/utils, siginfo, stackback, tinyrainbow 3.2.1 top-level entry (as listed in lock diff).
- NEW NAMES (not in HEAD bun.lock): none. No age/repository check needed.
- `bun pm untrusted`: `Found 0 untrusted dependencies with scripts.`

## Test results

- Before (46-03): 79 files, 1355 tests. After: 79 files, 1355 tests (no drop).
- P-GATE: `bun install --frozen-lockfile` ok, typecheck ok, lint ok (no output), test 79/1355 passed (run twice, no failures, no flaky failure seen), build exit 0.
- No failing test at any point, so nothing to identify. The pre-existing Node `localStorage` ExperimentalWarning appears in 46-03's log too (79 occurrences), unchanged.

## Test/config changes

None. `clearMocks` not set in vitest.config.ts (0 matches); `onUnhandledRequest: 'warn'` and handlers.ts untouched; Resend default 500 handler intact; no skip/todo added.

## P-DIFF

`manifest-diff package.json vs 46-TARGET-package.json` no longer lists vitest or @testing-library/jest-dom. Remaining differences belong to other plans (lucide-react, react-day-picker, react-resizable-panels, @types/node, msw, eslint/typescript blockers, removals/dotenv per D-03/D-04).

## Deviations from Plan

None - plan executed exactly as written.

## Self-Check: PASSED

Commit 9dedd41 exists; package.json and bun.lock committed together.
