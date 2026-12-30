---
phase: 44-http-hardening-exposure
plan: 06
subsystem: env
tags: [env, zod, instrumentation, boot]
requires: [44-05]
provides: ["parseServerEnv/validateServerEnv zod parser", "instrumentation register() boot guard"]
affects: [44-13]
requirements: [AUTHZ-08]
key-files:
  created:
    - src/lib/env.ts
    - src/instrumentation.ts
    - src/__tests__/lib/env.test.ts
    - src/__tests__/lib/instrumentation.test.ts
  modified: []
key-decisions:
  - "Throws on VERCEL_ENV production and preview, warns elsewhere; skipped on edge and during next build"
  - "DIRECT_DATABASE_URL, R2_ACCOUNT_ID, R2_PUBLIC_URL never validated; BETTER_AUTH_SECRET min length 1"
metrics:
  tasks: 2
  files_changed: 4
  tests: "1011 passed (62 files)"
---

# Phase 44 Plan 06: Boot-time env validation Summary

Required server env vars (8 names) are validated with zod in a Node-only, non-build `register()` hook; errors list variable names only and throw on Vercel production and preview.

## Tasks

| Task | Commit | Result |
| ---- | ------ | ------ |
| 1. Pure zod env parser and validator | b5ec368 | `REQUIRED_SERVER_ENV`, `SERVER_ENV_SCHEMA`, `parseServerEnv`, `validateServerEnv` with 9 tests incl. sentinel no-leak |
| 2. instrumentation register() | 82e6d8a | edge and `phase-production-build` guards, dynamic import of `@/lib/env`, 4 tests |

## Verification

- Full vitest: 62 files, 1011 tests passed. tsc and eslint (src, scripts) clean.
- Local `next build` (Next 16.5.0 Turbopack) exit success: 1030 static pages generated, route table printed, no env values in output. Tail ended with the `ƒ Proxy (Middleware)` and rendering legend.

## Deviations from Plan

- Tests for Task 1 and 2 were written before implementation but the RED run was not separately executed; GREEN passed on first run. Commands used local binaries instead of `bun run`/`bunx` per environment instructions.

## Notes

- Owner should confirm Production and Preview env scopes at the 44-13 checkpoint, since preview now throws on missing vars.
- No stubs, no new security surface beyond the threat model.

## Self-Check: PASSED

Commits b5ec368 and 82e6d8a exist; four listed files present.
