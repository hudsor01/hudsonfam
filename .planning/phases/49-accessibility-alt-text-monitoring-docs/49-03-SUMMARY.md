---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 03
subsystem: alt-text
tags: [alt-text, prompt, mlx-vlm, child-process, tdd]
requires: []
provides:
  - ALT_WORKER_INTERVAL_MINUTES, GENERIC_ALT, ALT_TEXT_MAX, ALT_CAPTION_MAX, ALT_COPY (src/lib/alt-text-config.ts)
  - D-08 prompt, buildChatRequest, parseModelContent (src/lib/alt-text-prompt.ts)
  - Loopback-only vision server lifecycle with injected IO (src/lib/alt-text-server.ts)
affects: [49-08, 49-11, 49-12, 49-13]
key-files:
  created:
    - src/lib/alt-text-config.ts
    - src/lib/alt-text-prompt.ts
    - src/lib/alt-text-server.ts
    - src/__tests__/lib/alt-text-prompt.test.ts
    - src/__tests__/lib/alt-text-server.test.ts
key-decisions:
  - "VLM_NOT_INSTALLED is raised when the injected spawn throws"
  - "stop() is memoized so a second call is a no-op; READY_TIMEOUT goes through stop() (SIGTERM, then SIGKILL after grace)"
  - "alt-text-server.ts has no node: imports at all; ChildHandle and ServerDeps are plain types"
requirements-completed: []
duration: ~10 min
completed: 2026-12-18
---

# Phase 49 Plan 03: Alt-text prompt, constants and vision-server lifecycle Summary

Three pure modules for QUAL-09: UI constants and copy keyed to one 15-minute interval constant, the D-08 no-names prompt with a schema-constrained request and tolerant reply parser, and a loopback-only mlx-vlm lifecycle (busy-port refusal, health wait, SIGTERM then SIGKILL stop) with all IO injected.

## Tasks

| Task | Commit | Notes |
|------|--------|-------|
| 1 RED | 9f9bb65 | prompt test, failed on missing modules (suite failed to import, no tests ran) |
| 1 GREEN | b8851ab | config and prompt modules; 37 tests green with no-constant-copies |
| 2 RED | 58a9011 | server test, failed on missing module |
| 2 GREEN | d8aaf97 | server module; 50 tests green across both files |

## Gates

- lint --max-warnings=0: exit 0
- typecheck: exit 0
- full test: 114 files, 1886 tests, all passed
- Acceptance greps: no `0.0.0.0`, `8081`, `DATABASE_URL|R2_` or `node:` imports in alt-text-server.ts; no `title` in alt-text-prompt.ts; no literal "within about 15 minutes" in alt-text-config.ts

## Deviations from Plan

None. The plan executed as written.

## Known Stubs

None.

## Threat Flags

None. T-49-06..T-49-11 mitigations are pinned by tests (prompt phrases, two-part user content, loopback args, four-key env, SIGTERM/SIGKILL stop).

## Self-Check: PASSED
