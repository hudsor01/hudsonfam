---
phase: 46-remaining-dependency-targets
plan: 02
subsystem: dependencies
tags: [deps, bun, ci, package-manager, owner-go]
requires: [46-01]
provides:
  - bun 1.4.5 local binary (checksum-verified)
  - packageManager bun@1.4.5, CI bun-version 1.4.5, hygiene floor [1, 4, 5]
affects: [46-03, 46-06]
key-files:
  modified:
    - package.json
    - .github/workflows/ci.yml
    - src/__tests__/lib/package-hygiene.test.ts
key-decisions:
  - "bun 1.4.5 declared and pinned in CI; setup-bun action SHA unchanged (D-05)"
requirements-completed: [DEPS-06]
completed: 2026-12-13
---

# Phase 46 Plan 02: bun 1.4.5 Summary

Local bun, packageManager, CI pin and hygiene test floor moved to bun 1.4.5; bun.lock was unchanged by 1.4.5 and the full gate is green.

## Commits
- c4d32c4 chore(46-02): move to bun 1.4.5 (packageManager, CI pin, lockfile)

## Owner go (Task 1)
- Reply, verbatim: "yes"
- Received 2026-12-14T00:02:42Z (relayed by the orchestrator). Covered exactly the download and replacement described.

## Task 2: binary install
- Source: GitHub release oven-sh/bun tag bun-v1.4.5, `bun-darwin-aarch64.zip` (39,827,261 bytes) + `SHASUMS256.txt` in /private/tmp/claude-501/s/719011484484/scratchpad/bun-1.4.5
- `shasum -a 256 -c`: `bun-darwin-aarch64.zip: OK`
- Extracted binary printed 1.4.5
- Backup of 1.3.14: /private/tmp/claude-501/s/719011484484/scratchpad/bun-1.3.14/bun
- Replaced /Users/richard/.bun/bin/bun via cp. `bun --version` and `bunx --version` print 1.4.5; `vercel` still resolves at /Users/richard/.bun/bin/vercel. No repo changes from this task.

## Task 3
- package.json packageManager bun@1.4.5; ci.yml `bun-version: 1.4.5` (action SHA 0c5077e... unchanged); hygiene test comment/name/floor `[1, 4, 5]`.
- `bun install` under 1.4.5: "Checked 997 installs across 1002 packages (no changes)"; bun.lock unchanged, so no P-LOCK new names or version changes. `bun pm untrusted`: 0 untrusted dependencies with scripts.
- Gate under 1.4.5: frozen-lockfile OK, typecheck OK, lint OK, test 78 files / 1349 tests pass, build OK.
- manifest-diff vs target no longer lists packageManager (remaining lines are other plans' targets).

## Deviations from Plan
None for the plan itself.

## Issues
- The first `bun run test` run showed 1 failed test (1 file) out of 1349; the test was not identified. Five subsequent full runs all passed 1349/1349. Likely a pre-existing flaky test, not caused by this change; worth watching.
- Vercel uses its own container Bun; verified on the 46-06 preview, not here.

## Self-Check: PASSED
c4d32c4 exists; edited files present; bun 1.4.5 active.
