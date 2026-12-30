---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 01
subsystem: infra
tags: [deps, bun, package-hygiene, legitimacy-gate, pr-a]
requires: []
provides:
  - packageManager bun@1.3.14 committed
  - package-hygiene.test.ts manifest guard
  - subset/overlay helper script interface (scratchpad only)
affects: [42-02, 42-03, 42-04, 42-05, 42-09]
key-files:
  created: [src/__tests__/lib/package-hygiene.test.ts]
  modified: [package.json, README.md]
decisions:
  - "Owner approved all 12 Phase 42 packages; prisma CLI and @aws-sdk/client-s3 lack npm provenance (accepted)"
requirements-completed: [DEPS-01]
duration: ~10min
completed: 2026-12-08
---

# Phase 42 Plan 01: bun-only re-baseline Summary

Committed `packageManager: bun@1.3.14` after `private`, removed stale pnpm state, added a manifest hygiene test and bun-only README commands, with bun.lock untouched.

Legitimacy: approved. Owner reply (verbatim): "Approve all 12 (Recommended)", given in chat with the note that prisma@7.10.1 and @aws-sdk/client-s3@3.1185.0 lack npm provenance (published by prismabot / aws-sdk-bot).

## Legitimacy evidence (checked 2026-12-08 UTC, all >48h, youngest @aws-sdk/client-s3 ~89h)

| # | Package@version | Purpose | Published (UTC) | Source | Provenance |
|---|---|---|---|---|---|
| 1 | next@16.5.0 | framework | 2026-12-02 16:09 | vercel/next.js | yes |
| 2 | eslint-config-next@16.5.0 | lint | 2026-12-02 15:57 | vercel/next.js | yes |
| 3 | sharp@0.35.6 | image processing | 2026-11-28 19:02 | lovell/sharp | yes |
| 4 | prisma@7.10.1 | CLI | 2026-10-15 19:25 | prisma/orm | no (prismabot) |
| 5 | @prisma/client@7.10.1 | runtime | 2026-10-15 19:24 | prisma/orm | yes |
| 6 | @prisma/adapter-pg@7.10.1 | pg adapter | 2026-10-15 19:17 | prisma/orm | yes |
| 7 | @aws-sdk/client-s3@3.1185.0 | R2 client | 2026-12-04 19:46 | aws/aws-sdk-js-v3 | no (aws-sdk-bot) |
| 8 | postcss@8.5.34 | CSS | 2026-11-27 09:27 | postcss/postcss | yes |
| 9 | better-auth@1.7.29 | auth | 2026-11-28 16:30 | better-auth/better-auth | yes |
| 10 | zod@4.6.7 | validation | 2026-10-12 16:29 | colinhacks/zod | yes |
| 11 | auth@1.7.29 | Better Auth CLI (bunx only, 42-10) | 2026-11-28 16:30 | better-auth/better-auth | yes |
| 12 | @next/safe-image-optimization@0.0.5 | new next transitive | 2026-11-30 23:31 | vercel-labs/next-safe-image-optimization | yes |

npmjs URL form: https://www.npmjs.com/package/<name>/v/<version>. Safe Chain suppressed the `time` field in `npm view` for some packages; dates came from a direct registry read. Nothing installed, no bypass.

## Task 2 results

Commit 4e198d7 (package.json, package-hygiene.test.ts, README.md only). bun.lock byte-identical to HEAD~1. Red test run failed 3/3 before the change, green after.

Gates on the subset manifest (HEAD + packageManager only), all exit 0:

| Gate | Duration |
|---|---|
| bun install --frozen-lockfile | 16s (867 packages, postinstall prisma generate) |
| bun run lint | 3s |
| bun run typecheck | 3s |
| bun run test | 3s (43 files, 683 tests; vitest 2.14s) |

Target manifest rebuilt from blob 8c60697 + diff, hash 0a08c23 verified before changes. Overlay restored afterwards: `git diff package.json` has only dependency lines (0 packageManager/resolutions hits), nothing staged, .gitignore and CLAUDE.md still uncommitted. The working-tree package.json now hashes e20ee1c (target plus the landed packageManager line), which is expected.

## Helper script interface (scratchpad, defined here as P2; recreate per plan)

- `pkg-subset.cjs <head.json> <target.json> [flags] [dep names...]`: copies target values for named deps into HEAD object (error exit 1 if in neither section). Flags: `--package-manager` (set bun@1.3.14 after `private`, no-op if present), `--drop-resolution <name>` (repeatable, exit 1 if absent), `--drop-resolutions-key` (after drops; exit 1 if non-empty), `--out <path>`; unknown `--` flag exits 1. Output `JSON.stringify(obj,null,2)+"\n"`. Self-test (no names/flags reproduces HEAD) passed byte-identical.
- `pkg-overlay.cjs <head.json> <target.json> [--out <path>]`: assigns all target dependencies/devDependencies over HEAD object, touches nothing else.

## Deviations from Plan

None. Plan executed as written. Task 1 gate was resolved by the owner in chat.

## Self-Check: PASSED

Commit 4e198d7 exists; test file and SUMMARY present; pnpm files absent.
