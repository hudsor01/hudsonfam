---
phase: 48-tests-ci-automation
plan: 01
subsystem: deps
tags: [deps, supply-chain, audit, effect]
requires: []
provides:
  - "overrides.effect = 3.22.6; bun audit clean (zero advisories)"
affects: [48-02]
tech-stack:
  added: []
  patterns: ["package.json overrides limited to effect, enforced by hygiene test"]
key-files:
  modified: [package.json, bun.lock, src/__tests__/lib/package-hygiene.test.ts]
key-decisions:
  - "effect overridden to 3.22.6 (exact) until @prisma/config ships effect >= 3.22.1"
requirements-completed: [DEPS-17]
duration: 10min
completed: 2026-12-17
---

# Phase 48 Plan 01: effect override Summary

Top-level `overrides.effect = "3.22.6"` clears GHSA-7589-6fvf-x4pw (the only high advisory); the hygiene test pins the overrides policy.

## Commits
- 2b8f07f fix(48-01): override effect to 3.22.6 (package.json, bun.lock)
- 16fc616 `test(48-01): pin the overrides policy to the patched effect (D-09)` (package-hygiene.test.ts)

## Evidence
- Registry pre-check: effect 3.22.6 published 2026-12-02T03:20:01Z (>48 h), not deprecated, no install scripts, deps `fast-check ^3.23.1` + `@standard-schema/spec ^1.0.0`. `@prisma/config` latest = 7.10.1, effect dep 3.20.0 (no Prisma bump available).
- bun audit before: 1 vulnerability (1 high, effect@3.20.0 via prisma > @prisma/config). After: "No vulnerabilities found (checked 940 packages)"; `--audit-level=high` exit 0. `bun pm untrusted`: none.
- Lockfile diff: only the `overrides` block and the effect entry (3.20.0 -> 3.22.6). Safe-Chain age gate not bypassed.
- Resolution: effect 3.22.6 at root and from @prisma/config's resolve path; 0 `effect@3.20.0`, 1 `effect@3.22.6`.
- prisma generate and validate: exit 0.
- Gate: lint 0 warnings, typecheck 0, tests 101 files / 1793 tests pass.
- Hermetic build (clone of HEAD, no .env files): exit 0, 1033/1033 static pages, no warn/error lines.
- RED/GREEN: with `overrides.effect` temporarily `^3.22.6` the new test failed (1 failed, 10 passed); restored, 11/11 passed; package.json clean.

## Deviations from Plan
None. Note: the first full-suite run after the install had 1 failing test (1791/1792; Resend 500 logs in output); an immediate re-run passed 1792/1792 and later 1793/1793, so it looks like a flaky test, unrelated to this change. Not investigated; worth watching.

## Self-Check: PASSED
