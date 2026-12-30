---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 20
subsystem: monitoring
tags: [hydration, github-actions, qual-10]
requires: [49-19]
provides:
  - Hydration monitor green against production; alert open/close cycle exercised end to end
affects: []
key-files:
  created: []
  modified:
    - scripts/hydration-check.mjs
    - src/__tests__/lib/hydration-check.test.ts
    - .github/workflows/hydration.yml
metrics:
  tasks: 2
  files: 3
requirements-completed: []
---

# Phase 49 Plan 20: First hydration run Summary

The hydration monitor now passes against production. The first run uncovered a bug in the check itself, not in the site. That bug was fixed, shipped in PR 41 and verified, and the alert issue the failed run opened was closed automatically.

## Run 1 (owner go "go hydration")

- Before the run: 0 open alert issues, and the workflow was active with 0 runs.
- Conclusion: failure after 54 s. The Check step reported `Hydration check failed: window.__next_f missing or empty`. The alert step opened issue 40, and the fail step failed the job as designed.
- Root cause: Next 16.5 empties `window.__next_f` after its client runtime reads the inline RSC chunks (`next/dist/client/app-index.js` sets the length to 0). A healthy page therefore has an empty array whose `push` has been replaced by the runtime.
- Live probe in headless Chrome: the array held 5 entries before the runtime started and 0 afterwards. `push` had been replaced and `window.next.version` was 16.5.1.

## Fix (commit 64a3f85, PR 41)

- The check now asserts that the runtime started: `__next_f` is an array whose `push` is not `Array.prototype.push`, and `window.next.version` is a string. The failure message is "Next.js client runtime did not start". The rocketscript and title assertions are unchanged.
- I-7: the rewritten assertions were run RED first (4 failed, 13 passed). Then the implementation changed.
- Live check in headless Chrome: it passes on production and fails with JavaScript disabled.
- Gate: lint 0 warnings, typecheck 0, 128 files / 2085 tests passed.
- Owner go ("yes") covered pushing `phase/49-closeout`, opening one PR, merging it after checks, and one dispatch. All 4 required checks passed, the PR merged as 3d3584d, and the production deploy succeeded.

## Run 2

- Conclusion: success, on commit 3d3584d. The log reads "Hydration check passed", and the fail step was skipped.
- Issue 40 was closed by the alert step with one comment. Open alert issues afterwards: 0.

## Deviations

- The plan expected run 1 to succeed quietly. It did not, and the fix needed a code change on main. The owner approved that as a named PR cycle, which also carried the 49-19 SUMMARY to main.
- The close-out work continues on `phase/49-closeout-2`, cut from origin/main after PR 41. The owner created it, because a fast-forward command of mine was denied.
