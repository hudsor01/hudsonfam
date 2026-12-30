---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 06
subsystem: infra
tags: [playwright, github-actions, hydration, monitoring, seed-007]

requires: []
provides:
  - Daily (07:41 UTC) and manual hydration monitor workflow for production
  - Pure, unit-tested check (evaluate) and issue-alert (runAlert) logic
  - Workflow-hygiene guard allowing exactly one job-level `issues: write`
affects: [49-15, 49-20]

tech-stack:
  added: [playwright 1.66.0 (devDependency, exact pin)]
  patterns: [pure logic modules wired by a thin workflow; github-script requires a repo CommonJS module]

key-files:
  created:
    - scripts/hydration-check.mjs
    - scripts/hydration-alert.cjs
    - src/__tests__/lib/hydration-check.test.ts
    - .github/workflows/hydration.yml
  modified:
    - package.json
    - bun.lock
    - src/__tests__/lib/workflow-hygiene.test.ts

key-decisions:
  - "Report-file-missing yields the failure list 'the check did not finish (see the run log)' so a crash still alerts (planner addition)"
  - "Hygiene advisory-ignore ban made a lookahead regex so the safe --ignore-scripts install flag passes"

requirements-completed: []  # QUAL-10 continues in 49-18..49-20; deliberately not marked complete here

duration: 45min
completed: 2026-12-18
---

# Phase 49 Plan 06: Hydration monitor Summary

**Daily external Playwright hydration check of production with a single auto-managed GitHub issue for alerting, guarded by a one-exception workflow-hygiene rule.**

## Accomplishments

- `evaluate()` asserts window.__next_f populated, zero rocketscript scripts, title contains the site name; `main()` imports playwright lazily, retries once after 10 s, writes a `{ failures }` report.
- `runAlert()` opens, comments on, or comments-and-closes one issue by exact title (pull requests excluded), retries the create without labels on 403/422. Bodies equal the UI-SPEC strings exactly.
- `hydration.yml`: cron `41 7 * * *` plus dispatch, `issues: write` at job level only, SHA-pinned actions, github-script step of 4 lines, final step fails the job when the check failed.
- workflow-hygiene: hydration.yml in the list; exactly one `: write` across all workflows (hydration, job level, next to `contents: read`); new hydration test.

## Task Commits

1. Task 1 (checkpoint): owner go for `bun add -d -E playwright@1.66.0`. The owner gave the go directly to the orchestrator in chat (reply "yes", relayed 2026-12-18); the orchestrator ran the install itself (exit 0, 2 packages, `bun pm untrusted` none). Registry facts: 1.66.0 published 2026-12-10 (about 191 h old), no install scripts, Microsoft maintainers, depends only on playwright-core 1.66.0. I ran no install. Diffs verified: package.json adds only `"playwright": "1.66.0"` in devDependencies; bun.lock +5 lines (3 `"playwright` matches).
2. Task 2: `c3d2243` feat(49-06) check and alert logic with the dependency.
3. Task 3: `92a19a8` ci(49-06) workflow and guard.

## RED proofs

- `49-06-red.log`: hydration-check.test.ts failed to import the missing scripts (no tests ran).
- `49-06-red3.log`: 3 failed (hydration.yml not in list, one-write rule found 0, missing workflow).

## Gate

Final P-GATE: lint 0 warnings, typecheck clean, 117 files / 1928 tests passed. YAML parses. `grep -v '^\s*#' .github/workflows/*.yml | grep -c ": write"` prints 1.

## Deviations from Plan

**1. [Rule 3 - Blocking] ESLint no-require-imports on hydration-alert.cjs**
- Fix: `process.getBuiltinModule("node:fs")` instead of `require` (no suppression).

**2. [Rule 1 - Bug] Banned-list `--ignore` matched `--ignore-scripts`**
- Found during Task 3: the plan requires `bun install --frozen-lockfile --ignore-scripts` yet keeps the `--ignore` ban "as is"; the two conflict.
- Fix: the entry is now `--ignore(?!-scripts)`; the intent (no advisory ignores) is unchanged. Commit 92a19a8.

**3. [Process] Checkpoint go relayed and install run by orchestrator** (see Task 1). I first stopped because the reply was relayed and said "yes" rather than "approved"; the orchestrator then confirmed it holds the owner's direct go.

## Known Stubs

None.

## Next

First live dispatch is 49-20 after merge (owner go). Forced-failure behaviour is covered by the runAlert unit tests. Remaining Safe Chain/60-day auto-disable note goes to STATE.md in 49-15.

## Self-Check: PASSED

Files exist (scripts x2, test, workflow); commits c3d2243 and 92a19a8 exist.
