---
phase: 44-http-hardening-exposure
plan: 01
subsystem: security
tags: [server-only, vitest, bun, branch, wave-0]
requires: []
provides:
  - "Branch phase/44-http-hardening-exposure"
  - "Vitest alias and Bun preload stub for server-only"
  - "server-only guards on prisma, images, auth, session, auth-hooks"
affects: [44-02, all later phase 44 plans]
tech-stack:
  added: []
  patterns: ["server-only via Next vendored alias; Vitest alias mock; Bun.plugin virtual module preload"]
key-files:
  created:
    - src/__tests__/mocks/server-only.ts
    - bunfig.toml
    - scripts/bun-server-only-stub.ts
    - src/__tests__/lib/server-only-guard.test.ts
  modified:
    - vitest.config.ts
    - src/lib/prisma.ts
    - src/lib/images.ts
    - src/lib/auth.ts
    - src/lib/session.ts
    - src/lib/auth-hooks.ts
key-decisions:
  - "No package installed; server-only resolved by Next internally, Vitest alias, Bun preload stub"
requirements-completed: [AUTHZ-08]
duration: short
completed: 2026-12-11
---

# Phase 44 Plan 01: server-only guards Summary

Branch created and the five server modules now start with `import "server-only";`. Tests and Bun scripts keep working through a Vitest alias and a Bun preload stub, with no package install.

## Commits
- 43e6bcd: chore(44-01) server-only test alias and bun preload stub
- 8d11af8: feat(44-01) server-only guards on five modules + guard test

## Branch
Created with `git switch -c` at 3c35e57e164739d433ab8c63bd6538067cf2b9d2. origin/main is an ancestor. The branch is 15 commits ahead of origin/main (Phase 43 wrap-up and Phase 44 planning commits ride along).

## Verification
- Stub check: `bun --cwd <repo> -e "await import('server-only'); console.log('stub-ok')"` printed `stub-ok`.
- Guard test: RED first (5 failed, 7 passed), GREEN after edits.
- Full vitest: 58 files, 976 tests passed. tsc --noEmit and eslint clean.
- Bun import of src/lib/images.ts printed `images-ok`.

## Deviations from Plan
None in substance. The commands were run through node_modules/.bin binaries with absolute paths (vitest --root, tsc -p, eslint on src and scripts) because compound shell commands were denied. This is equivalent to `bun run test/typecheck/lint`.

## Self-Check: PASSED
