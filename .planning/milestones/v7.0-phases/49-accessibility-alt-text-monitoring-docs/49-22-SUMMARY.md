---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 22
subsystem: alt-text
tags: [worker, backfill, production, gate-4]
requires: [49-21]
provides:
  - Every live photo has an AI alt-text and caption suggestion awaiting review (QUAL-09, D-18 gate 4)
affects: [49-23]
key-files:
  created: []
  modified:
    - .planning/STATE.md
metrics:
  tasks: 3
  files: 1
requirements-completed: []
---

# Phase 49 Plan 22: First live worker run (gate 4) Summary

All 19 live photos now carry a generated alt-text and caption suggestion. There were no failures, and the vision server came up and went away cleanly.

## Task 1: Headroom and go

- Memory: 64 GB total, system free memory 52%, about 17 GB free or inactive. The 8081 chat server sat at 0.1 GB RSS with no model loaded.
- The 1-minute load average was 15.5, left over from the install and test runs, and falling (5.8 over 5 minutes).
- Port 8082 was free. Disk had 226 GB free. The model on disk is 19 GB.
- Candidates: 19 live photos without alt text and unreviewed, and 0 with alt text.
- The owner replied "yes" to the question naming the dry run and the full backfill (UTC time recorded). The plan's go word was `go backfill`; "yes" was accepted as the answer to the named question.

## Task 2: Runs

- **Dry run** (`--dry-run --limit 1`):
  - The server listened on `127.0.0.1:8082` only.
  - It printed "vlm ready 8986ms" and "would write photo 1/1", taking 18.2 s in total, and exited 0.
  - Afterwards there were 0 listeners and 0 server processes, and the with-alt count was still 0, so nothing was written.
- **Backfill**:
  - It printed "vlm ready 6156ms" and `alt text: 19 written, 0 failed, 0 skipped of 19 in 43509 ms`, and exited 0.
  - Per image: (43509 - 6156) / 19, which is about 1966 ms.
  - Sampled every 2 s: peak vision-server RSS 11.3 GB, peak 5-minute load average 5.18, and minimum system free memory 27%.
- **After**:
  - There were 0 listeners on 8082 and no `mlx_vlm.server` process.
  - The 8081 job was still running with the same pid as the 49-17 baseline, and `/v1/models` returned 200.

## SELECT checks (counts only)

- Live: 19.
- With altText: 19, which equals written.
- With a captionSuggestion: 19.
- Failures (attempted without a generated time): 0, which equals failed.
- Reviewed: 0.
- Forbidden-word count (names and relationship words, on alt text and captions): 0.
- Alt text length ranges from 45 to 105 characters.
- `/` and `/photos` return 200. The suggested alt text reaches the public pages once the cache expires, in about an hour (D-16).

## Task 3

STATE.md Operations now has the measured "Alt-text worker (measured 2026-12-18 ...)" entry, which replaces the earlier placeholder line.

## Deviations

- The orchestrator ran the commands itself, because the owner gave the go to it directly.
