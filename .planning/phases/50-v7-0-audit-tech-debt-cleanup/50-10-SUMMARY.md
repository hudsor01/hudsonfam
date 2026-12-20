---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 10
subsystem: r2-storage
tags: [r2, orphan-sweep, dry-run, DATA-06, D-09]
requires: ["50-03", "50-08"]
provides:
  - "scripts/sweep-orphans.ts dry-run-only entry point"
  - "recorded production dry-run counts (D-09 gate)"
affects: [merge decision, first real cron sweep]
tech-stack:
  added: []
  patterns: ["dry-run-only script pinned by a source guard test"]
key-files:
  created:
    - scripts/sweep-orphans.ts
  modified:
    - src/__tests__/lib/scripts-guard.test.ts
key-decisions:
  - "No options on the script; dryRun: true is hard-coded and any argument exits 1"
requirements-completed: [DATA-06]
duration: 20min
completed: 2026-12-20
---

# Phase 50 Plan 10: Orphan sweep dry run Summary

A dry-run-only sweep script exists, is pinned by a guard test, and the one production dry run found zero orphans, so the first real cron run would delete nothing.

## Task 1: script and guard test (commit 7edd1fc)
`scripts/sweep-orphans.ts` calls `sweepOrphans(createR2SweepIO(), { dryRun: true })` and prints counts only. Any argument exits 1 with the usage line; missing env exits 1 listing names only. The guard test pins `dryRun: true`, forbids `dryRun: false`, the apply flag and the delete function, and forbids logging an object key. Smoked hermetically without credentials. Typecheck and lint clean.

## Task 2: owner decision
Owner go: the owner answered "yes" in chat on 2026-12-20 to running the dry run once against production. The executor declined the first relayed go (an agent message cannot authorize production access); the orchestrator then ran it on the owner's direct go.

## Task 3: production dry run
Run once by the orchestrator (not the executor), exit 0, wall-clock about 5 s. Printed output:

| Line | Value |
|------|-------|
| Mode | dry run (counts only, deletes nothing) |
| scanned | 57 |
| kept | unparsed=0, younger_than_48h=0, live_photo_row=57, referenced_key=0 |
| orphan candidates | 0 |
| by prefix | originals=0, derived=0 |
| by age | 2d-7d=0, 7d-30d=0, 30d+=0 |
| complete | yes |
| aborted | none |

57 objects equal 19 photos times 3 sizes, all with live rows.

Flags: none (aborted none, complete yes, candidates 0, not above 100). Duration of 5 s is well within cron limits.

## Deviations from Plan
- Task 3 was run by the orchestrator rather than the executor, because the executor correctly declined a go relayed by an agent. Result recorded from the exact printed lines supplied. No code changed.

## Self-Check: PASSED
