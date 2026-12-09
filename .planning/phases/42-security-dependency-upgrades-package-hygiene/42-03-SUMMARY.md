---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 03
subsystem: infra
tags: [deps, prisma, security, pr-a]
requires: [42-02]
provides:
  - prisma, @prisma/client and @prisma/adapter-pg 7.10.1 committed and pinned in bun.lock
  - no hono / @hono/node-server package entries in bun.lock (unblocks the 42-05 resolution cleanup)
  - STATE.md notes for the effect 3.20.0 residual and prisma CLI provenance
affects: [42-04, 42-05, 42-07]
key-files:
  created: []
  modified: [package.json, bun.lock, .planning/STATE.md]
decisions:
  - "effect 3.20.0 (GHSA-7589) stays as the accepted DEP-08 residual; @prisma/config 7.10.1 pins it exactly"
  - "prisma CLI 7.10.x lacks npm provenance (prismabot); owner-approved in 42-01, re-check on the next Prisma bump"
requirements-completed: [DEPS-05]
duration: ~8min
completed: 2026-12-08
---

# Phase 42 Plan 03: Prisma 7.10.1 Summary

Landed the Prisma family at 7.10.1 via subset install and regenerated the client. `@prisma/dev` 0.24.17 removes hono 4.12.24 (22 OSV advisories) and `@hono/node-server`. There is no schema change and no migration.

## Commits

| Commit | Message | Files |
|---|---|---|
| 1d23743 | fix(42-03): prisma 7.10.1 (drops transitive hono advisories) | package.json, bun.lock |
| b4ff4e4 | docs(42-03): record effect residual and prisma provenance note | .planning/STATE.md |

## Task 1: dependency landing

Preflight (P1): the target, rebuilt from blob 8c60697 plus the diff, hashes to 0a08c23, matching both scratchpad copies. The working tree was cmp-equal to overlay(HEAD 370bf49, target). The existing scratchpad helpers match the 42-01 P2 interface, and the self-test cmp passed.

Precondition: 42-01 `Legitimacy:` approves prisma, @prisma/client and @prisma/adapter-pg 7.10.1 (rows 4-6).

`bun install` on the subset installed 79 packages in 10.1s. Postinstall printed `Generated Prisma Client (7.10.1) to ./generated/prisma`. Safe Chain did not block: it printed its standard "some versions suppressed due to minimum age" note, and no bypass was used.

Version gate. bun.lock grep output:
```
@prisma/adapter-pg@7.10.1
@prisma/client@7.10.1
prisma@7.10.1
```
node_modules printed `prisma@7.10.1 @prisma/client@7.10.1 @prisma/adapter-pg@7.10.1`. The CLI, client and adapter all equal the 42-01-approved 7.10.1, so no checkpoint was needed.

Lockfile delta (transitives of the approved family only):
- **Prisma internals moved to 7.10.1:** @prisma/config, debug, engines, fetch-engine, get-platform, client-runtime-utils and driver-adapter-utils. @prisma/engines-version is now 8.1.0-1.d1b3f377.
- **Other Prisma-family bumps:** @prisma/dev 0.24.3 -> 0.24.17, @prisma/studio-core 0.27.3 -> 0.33.0, @prisma/streams-local 0.1.11, and pglite 0.4.3.
- **Studio-core transitives added:** @visx/* 4.0.1-alpha, d3-*, lodash, find-my-way, mysql2 3.24.4 and valibot 1.4.2.
- **Removed:** hono 4.12.24, @hono/node-server 1.19.13, http-status-codes, chart.js and @kurkle/color.

The effect 3.20.0 entry is unchanged. It is still pinned by @prisma/config 7.10.1.

Gates on the subset manifest, all run before the overlay:

| Gate | Result |
|---|---|
| bun install --frozen-lockfile | exit 0 (0.4s, no changes) |
| bunx prisma validate | exit 0, "The schema at prisma/schema.prisma is valid". 7.10.1 rejects `--no-hints` (exit 1, unknown option), so it was run without the flag as the plan allows |
| git diff --quiet -- prisma/ | exit 0 |
| grep -c '"hono@' bun.lock | 0 |
| grep -c '"@hono/node-server@' bun.lock | 0 |
| bun run lint | exit 0 (2s), 0 warnings |
| bun run typecheck | exit 0 (2s) |
| bun run test | exit 0 (2s): 44 files, 686 tests |
| images, images-auth and prod-readiness tests | exit 0 (1s): 3 files, 66 tests |

No `prisma migrate` or `db push` was run. The `@hono/node-server` 1.19.13 entry in `resolutions` is still present and stays until 42-05.

P8 overlay: nothing is staged, and `git diff package.json` shows 0 prisma-family lines and 0 packageManager or resolutions lines. The working tree is cmp-equal to overlay(1d23743, target) and still hashes e20ee1c, because the landed values equal the target values. The plan's automated verify block passed.

## Task 2: STATE.md

Two bullets were appended under `## Key Decisions (v7.0)`:
- `42-03: effect 3.20.0 ...`
- `42-03: prisma CLI 7.10.x ...`

Each grep count is 1. `## Blockers` stays `(none)` because the family was not held.

## Deviations from Plan

None. The plan executed as written. The `--no-hints` fallback is part of the plan.

## Requirement status note

`requirements.mark-complete DEPS-05` ran as the plan specifies. The DEPS-05 wording also covers `@aws-sdk/client-s3` 3.1185.0, which lands in 42-04 (that plan says DEPS-05 is complete only together with 42-03). The checkbox is ahead of the work until 42-04 lands. STATE.md has no parseable plan or progress fields, so only the two decision bullets were added.

## Known Stubs

None.

## Self-Check: PASSED

- Commits 1d23743 and b4ff4e4 exist.
- `git show HEAD~1:package.json` has `@prisma/client` 7.10.1, `@prisma/adapter-pg` 7.10.1 and `prisma` ^7.10.1.
- The final overlay is cmp-equal to overlay(new HEAD, target), and nothing is staged.
