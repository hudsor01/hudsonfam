---
phase: 46-remaining-dependency-targets
plan: 01
subsystem: dependencies
tags: [deps, bun, batch, removals, dotenv, age-gate]
requires: []
provides:
  - 46-TARGET-package.json (owner target reference copy)
  - minor/patch batch landed, unused deps removed, dotenv declared
affects: [46-02, 46-03, 46-04, 46-05, 46-06, 46-07, 46-08, 46-09]
tech-stack:
  added: [dotenv (declared devDependency, already resolved via c12)]
  patterns: [manifest hold-back with committed target reference]
key-files:
  created:
    - .planning/phases/46-remaining-dependency-targets/46-TARGET-package.json
  modified:
    - package.json
    - bun.lock
    - src/__tests__/lib/package-hygiene.test.ts
key-decisions:
  - "Young targets held at newest cleared version (D-02); 46-08 lands the targets"
requirements-completed: [DEPS-06, DEPS-15]
duration: ~15min
completed: 2026-12-13
---

# Phase 46 Plan 01: Minor/patch batch, removals, dotenv Summary

Landed the owner's minor/patch targets (react 19.3.1, next 16.5.1, better-auth 1.7.30, radix-ui 1.8.4, tailwind 4.3.5, etc.), removed motion/date-fns/@tanstack/zod-form-adapter, declared dotenv ^17.4.2, with a DEPS-15 guard test; full gate green.

## Commits
- 62258a4 docs(46-01): save owner target manifest for phase 46
- ede8a1f chore(46-01): land minor/patch batch, remove unused deps, declare dotenv

## Baselines (before install)
- TARGET sha256: f1d455dbca007bd777621580cd7e7c974ec86fed0b1b7911056731f3b4773b89
- bun audit: 1 vulnerability (1 high): effect <=3.22.0 via prisma > @prisma/config > effect (GHSA-7589-6fvf-x4pw), the accepted residual
- bun pm untrusted: Found 0 untrusted dependencies with scripts (before and after)
- typecheck, lint green; tests 78 files / 1347 tests
- After: 78 files / 1349 tests (+2 DEPS-15)

## Age check (hours at execution, 2026-12-13)
All installed targets CLEARED (react 1447, next 154.9, better-auth 158.2, radix-ui 147.7, @aws-sdk/client-s3 76.2, postcss 55.2, dotenv 5887, others older).
YOUNG, held at newest cleared (D-02):
- lucide-react 1.91.0 (41.7h) -> ^1.90.0
- react-resizable-panels 4.27.3 (35.6h) -> ^4.27.2
- react-day-picker 10.0.3 (12.1h) -> ^10.0.2
Full table: scratchpad ages-46-01.tsv.

## Manifest diff vs TARGET (P-DIFF)
packageManager (bun@1.3.14 held, 46-02), @tanstack/react-table ^8.21.3 (46-03), jest-dom ^6.9.1, vitest 4.1.12 (46-04), msw ^2.14.6 (46-05), @types/node ^25.9.1 (46-06), eslint 9.39.4 and typescript ^6.0.3 (46-07), dotenv added, motion/date-fns/zod-form-adapter removed, three young holds above. Nothing else.

## Resolved versions
react/react-dom 19.3.1, next/eslint-config-next 16.5.1, better-auth 1.7.30, radix-ui 1.8.4, postcss 8.5.35, @aws-sdk/client-s3 3.1189.0, tailwindcss 4.3.5, lucide-react 1.90.0, react-resizable-panels 4.27.2, react-day-picker 10.0.2, dotenv 17.4.2, vitest 4.1.12, msw 2.15.0 (caret), typescript 6.0.3, eslint 9.39.4, react-table 8.21.3, @types/node 25.9.12 (caret), jest-dom 6.10.0 (caret).

## Lockfile review (P-LOCK)
- NEW NAME: only @radix-ui/utils 0.0.5 (published 147.8h ago, CLEARED, repository present: radix-ui/primitives). Other "new" keys are nested copies of existing names.
- Removed from lock: @tanstack/zod-form-adapter, motion, motion-dom, motion-utils, framer-motion, @radix-ui/number, @radix-ui/rect, @radix-ui/react-use-rect. date-fns stays (react-day-picker dependency).
- bun pm untrusted: 0.

## Gate
bun install --frozen-lockfile, typecheck, lint, test (1349 pass), next build all green. No source files needed changes.

## Deviations from Plan
None. (Task 3 hygiene test written after the manifest edit, so it passed on first run rather than RED; the plan specified this ordering.)

## Known Stubs
None.

## Self-Check: PASSED
Both commits present; TARGET file, package.json, bun.lock, hygiene test exist.
