---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 08
subsystem: alt-text
tags: [alt-text, worker, tdd, injected-io]
requires: [49-02, 49-03]
provides:
  - runAltWorker, isCandidate, orderCandidates, missingAltEnv, ALT_BATCH_LIMIT, ALT_FAILURE_COOLDOWN_HOURS, ALT_REQUIRED_ENV (src/lib/alt-text-worker.ts)
  - AltCandidate, AltWorkerIO, AltRunSummary types
affects: [49-11]
key-files:
  created:
    - src/lib/alt-text-worker.ts
    - src/__tests__/lib/alt-text-worker.test.ts
key-decisions:
  - "A 4xx reply (400..499) triggers the single no-response_format fallback; the nudge retry keeps whichever response_format setting is active, so a photo costs at most 3 requests"
  - "Non-JSON or empty 2xx bodies are treated as unparsable content (nudge retry) rather than a thrown SyntaxError"
  - "Dry-run failures are logged and counted but never call markAttempted"
  - "Early-return paths (no candidates, server not started) skip the final summary line, so idle runs log nothing"
requirements-completed: []
duration: ~10 min
completed: 2026-12-18
---

# Phase 49 Plan 08: Alt-text worker core Summary

Pure worker logic for QUAL-09 over injected IO: candidate rule with the 6-hour failure cooldown, queued-first ordering, base64 WebP medium requests with 4xx fallback and one nudge retry, guarded writes (a false guard counts as skipped), failure marking, dry-run, server stop in `finally`, and index-only log lines. 49-11 wires the real IO.

## Tasks

| Task | Commit | Notes |
|------|--------|-------|
| 1 RED | 560ac92 | worker test; failed on the missing `@/lib/alt-text-worker` module (suite failed to import, no tests ran) |
| 2 GREEN | 536ad98 | worker module; 80 tests green across worker, prompt, server |

## Gates

- lint --max-warnings=0: exit 0
- typecheck: exit 0
- full test: 120 files, 1976 tests, all passed
- acceptance greps: forbidden imports 0, title/caption-assignment 0, `finally` 1

## Deviations from Plan

None in behaviour. The RED commit (test importing a missing module) cannot pass typecheck on its own; it was committed alone as the plan mandates, lint-clean, and the GREEN commit restores full green (same as 49-03).

## Threat coverage

T-49-25 (guard passed to writeSuggestion, false guard = skipped), T-49-26 (body built by buildChatRequest from image only; test asserts id absent), T-49-27 (test scans every log line), T-49-28 (one fallback plus one nudge, 120 s timeout, cooldown, batch limit), T-49-29 (stop in finally, no start on idle) are covered by tests. QUAL-09 stays open (finishes much later).

## Known Stubs

None.

## Self-Check: PASSED
