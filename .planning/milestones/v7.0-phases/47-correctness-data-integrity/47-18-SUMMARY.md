---
phase: 47-correctness-data-integrity
plan: 18
subsystem: backup
tags: [backup, dropped, owner-decision]
requires:
  - "47-17 (all four migrations live)"
provides:
  - "Plan closed without execution: external backups dropped by owner decision (D-22)"
affects: [47-19, 47-20, 47-21]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - docs/recovery-runbook.md
  modified: []
decisions:
  - "D-22 (owner, 2026-12-15): no external backups. No backup bucket, R2 tokens, backup_ro role, GitHub secrets or restore rehearsal. Recovery is the 30-day Trash plus Neon's 6-hour point-in-time restore; a purge is final"
---

# Phase 47 Plan 18: Owner backup setup and restore rehearsal (dropped) Summary

The plan was not executed. At its first checkpoint the owner decided against external backups. They add a monthly bill and more things to track on a simple family site.

## What changed instead (00847f3)
- Removed `.github/workflows/backup.yml` and `src/__tests__/lib/backup-workflow.test.ts`
- `docs/backup-restore-runbook.md` became `docs/recovery-runbook.md`. It covers the Trash, Neon point-in-time restore and the `CRON_SECRET` setup only, and it states that a purge is final.
- Gate after the removal: typecheck and lint exit 0; tests 100 files / 1783 passed (down 1 file / 15 tests, the removed backup-workflow test)

## Planning updates
- 47-CONTEXT.md D-22 supersedes D-11, D-12 (nightly dumps), D-13, D-15 and D-19, and narrows D-14
- REQUIREMENTS DATA-06 and ROADMAP success criterion 4 now say "recovery runbook (Trash plus Neon PITR)"
- 47-20 PR body and 47-21 post-merge checks no longer include backup items; 47-VALIDATION rows marked dropped
- STATE.md: tech-debt row 43 IN-03 marked resolved (M2 dropped `Photo_uploadedById_idx` in production, 47-15). 47-18 Task 3 would have done this.

## Owner action still needed before the merge
- `CRON_SECRET` in Vercel Production only. Until it is set, the purge route rejects every call and nothing is purged.

## Deviations from Plan
**1. [Owner decision] The whole plan was dropped (D-22)**
- Tasks 1-3 (infrastructure, rehearsal, record) did not run. No database or bucket was touched.

## Self-Check: PASSED
