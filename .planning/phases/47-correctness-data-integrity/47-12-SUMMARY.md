---
phase: 47-correctness-data-integrity
plan: 12
subsystem: database
tags: [deps, vercel-functions, pg-pool, fluid-compute, supply-chain, checkpoint]
requires:
  - "47-11 (public photo cache; DATA-08 first half)"
provides:
  - "@vercel/functions 3.13.0 as an exact dependency (owner-verified)"
  - "src/lib/prisma.ts: own pg Pool (max 10, min 0, idleTimeoutMillis 5_000) registered with attachDatabasePool(pool) and passed to new PrismaPg(pool, { onPoolError, onConnectionError })"
  - "src/__tests__/lib/prisma-pool.test.ts: DATA-08 static guard for the wiring and the exact pin"
affects: [47-19, 47-21]
tech-stack:
  added:
    - "@vercel/functions 3.13.0 (+ @vercel/oidc 5.1.0, @vercel/cli-exec 1.1.0, @vercel/cli-config 0.5.0 and 12 long-established third-party transitive packages)"
  patterns:
    - "prisma.ts owns the pg Pool: attachDatabasePool(pool) right after construction; PrismaPg receives the Pool, not a config object"
key-files:
  created:
    - src/__tests__/lib/prisma-pool.test.ts
  modified:
    - package.json
    - bun.lock
    - src/lib/prisma.ts
decisions:
  - "@vercel/functions pinned exactly at 3.13.0 (not dist-tags.latest 4.0.0, which needs Node >= 22 and pulls @vercel/oidc 6.0.0); owner approved this package/version and the documented 16-name tree (\"approved\", 2026-12-14T20:06:14Z)"
  - "Pool min 0 and idleTimeoutMillis 5_000 (was min 2 / 30_000) so attachDatabasePool's waitUntil does not pin a function on long-idle clients; max 10, connect timeout 5 s, maxLifetimeSeconds 1800, statement and idle-in-transaction timeouts and verify-full SSL unchanged"
  - "The real transitive tree is 16 new names, not the single @vercel/oidc the plan expected: @vercel/oidc 5.1.0 depends on @vercel/cli-exec (execa 5) and @vercel/cli-config (xdg-app-paths). All are >= 48h, have a repository, no install scripts and no advisories; bun pm untrusted stays 0"
  - "DATA-08 complete in code (cache half 47-11, pool half 47-12); production behavior confirmed on the 47-19 preview"
metrics:
  duration: 14min
  completed: 2026-12-14
  tasks: 3
  files: 4
---

# Phase 47 Plan 12: attachDatabasePool pool wiring Summary

`src/lib/prisma.ts` now builds its own pg `Pool`, registers it with `attachDatabasePool` from `@vercel/functions` 3.13.0, and hands that Pool to `PrismaPg`. The pool uses `min: 0` and a 5 s idle timeout so idle clients close before a Fluid compute instance suspends (DATA-08 second half, audit BUG-07). The new dependency was installed only after the owner approved the registry evidence below.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | none | Registry evidence only, no repo change |
| 2 | none | Owner approval gate |
| 3 | 7a51e9a | `feat(47-12): register the pg pool with attachDatabasePool` |

## Owner approval (Task 2)

Reply, verbatim: "approved". Received 2026-12-14T20:06:14Z. Scope: install @vercel/functions 3.13.0 exactly and wire attachDatabasePool per the plan. The approval covers only that package/version and the 16-name tree documented below.

## Registry evidence (Task 1, 2026-12-14T19:58Z)

Read with `curl -s https://registry.npmjs.org/<name>` (registry JSON, not `npm view`). Task 1 verify printed `100.1` and exited 0. `slopcheck` is not installed and was not run.

**@vercel/functions 3.13.0**

| Field | Value |
|---|---|
| Published | 2026-12-10T15:52:53Z (100.1 h at check) |
| dist-tags.latest | 4.0.0 (not used: major, Node >= 22, pulls @vercel/oidc 6.0.0) |
| Repository | git+https://github.com/vercel/vercel.git (packages/functions) |
| License / engines | Apache-2.0 / node >= 20 (project 26.x) |
| Publisher | GitHub Actions, npm trusted publisher (github OIDC); maintainers matheuss, matt.straka, vercel-release-bot, zeit-bot |
| Install scripts | none (test, build, pretest, build:code, build:docs); hasInstallScript false |
| Deprecated | no |
| dist.attestations | absent (registry signatures present; trusted publishing) |
| Tarball sha512 | matches registry integrity (downloaded to the scratchpad, not executed) |
| Exports | `attachDatabasePool(dbPool: DbPool): void` from index.d.ts; active only when `VERCEL_URL` and `VERCEL_REGION` are set |
| CHANGELOG | 3.12.3 stops reading `Date.now()` on every checkout (Cache Components prerender fix); 3.13.0 adds postgres.js v4 support |
| Dependencies | @vercel/oidc 5.1.0 |
| Peers | `ws` >=8, `@aws-sdk/credential-provider-web-identity` * (both optional, not installed by bun; both already locked) |
| Weekly downloads | 15,752,851 (2026-12-07..13) |
| Advisories | npm bulk advisory API `{}` for every version below; GitHub advisories 0 for the @vercel packages, execa, xdg-app-paths, xdg-portable, os-paths |

**New names (predicted in Task 1, confirmed by P-LOCK)**

| Name | Version | Published (UTC) | Age at check (h) | Repository | Install scripts | Deprecated |
|---|---|---|---|---|---|---|
| @vercel/functions | 3.13.0 | 2026-12-10T15:52:53Z | 100.1 | github.com/vercel/vercel (packages/functions) | none | no |
| @vercel/oidc | 5.1.0 | 2026-12-10T12:16:14Z | 103.7 | github.com/vercel/vercel (packages/oidc) | none | no |
| @vercel/cli-exec | 1.1.0 | 2026-12-03T00:55:39Z | 283.0 | github.com/vercel/vercel (packages/cli-exec) | none | no |
| @vercel/cli-config | 0.5.0 | 2026-12-07T15:40:12Z | 172.3 | github.com/vercel/vercel (packages/cli-config) | none | no |
| execa | 5.1.1 | 2021-06-04 | 48459 | github.com/sindresorhus/execa | none | no |
| onetime | 5.1.2 | 2020-08-09 | 55631 | github.com/sindresorhus/onetime | none | no |
| mimic-fn | 2.1.0 | 2019-03-31 | 67562 | github.com/sindresorhus/mimic-fn | none | no |
| is-stream | 2.0.1 | 2021-07-26 | 47217 | github.com/sindresorhus/is-stream | none | no |
| get-stream | 6.0.1 | 2021-04-15 | 49671 | github.com/sindresorhus/get-stream | none | no |
| merge-stream | 2.0.0 | 2019-05-23 | 66294 | github.com/grncdr/merge-stream | none | no |
| npm-run-path | 4.0.1 | 2019-12-22 | 61174 | github.com/sindresorhus/npm-run-path | none | no |
| human-signals | 2.1.0 | 2020-03-14 | 59189 | github.com/ehmicky/human-signals | none | no |
| strip-final-newline | 2.0.0 | 2018-10-28 | 71267 | github.com/sindresorhus/strip-final-newline | none | no |
| xdg-app-paths | 5.1.0 | 2019-08-18 | 64199 | github.com/rivy/js.xdg-app-paths | none | no |
| xdg-portable | 7.3.0 | 2020-12-16 | 52551 | github.com/rivy/js.xdg-portable | none | no |
| os-paths | 4.4.0 | 2020-12-16 | 52551 | github.com/rivy/js.os-paths | none | no |

Reused from the existing lockfile: cross-spawn 7.1.2, path-key 3.1.1, zod 4.6.7, signal-exit 3.0.7.

## P-LOCK (after `bun add --exact @vercel/functions@3.13.0`)

- Safe-Chain was active; the install was not blocked and no bypass was used. Bun reported 17 packages installed.
- package.json: one added line, `"@vercel/functions": "3.13.0"`.
- bun.lock: 17 package keys added, 0 removed. 16 are the NEW NAMES above, each absent from `git show HEAD:bun.lock`, at exactly the predicted versions. The 17th is `execa/signal-exit` -> `signal-exit@3.0.7`, a nested copy of a version HEAD already locks (`proper-lockfile/signal-exit`); the hoisted signal-exit stays 4.1.0. No name outside the approved tree.
- The four @vercel integrity hashes in bun.lock match the registry values recorded in Task 1.
- `bun pm untrusted`: `Found 0 untrusted dependencies with scripts.`
- Lockfile diff: the session scratchpad `lockdiff-47-12.txt`.

## What changed

- `src/lib/prisma.ts`: imports `Pool` from "pg" and `attachDatabasePool` from "@vercel/functions" after `import "server-only";`. `createPrismaClient` builds `new Pool({ connectionString: withStrictSsl(process.env.DATABASE_URL), max: 10, min: 0, connectionTimeoutMillis: 5_000, idleTimeoutMillis: 5_000, maxLifetimeSeconds: 1800, statement_timeout: 30_000, idle_in_transaction_session_timeout: 60_000 })`, calls `attachDatabasePool(pool)`, and returns a client on `new PrismaPg(pool, { onPoolError, onConnectionError })` with both callbacks verbatim. A comment records why min and the idle timeout changed. The singleton logic is unchanged.
- `@prisma/adapter-pg` 7.10.1 accepts a `pg.Pool` and still attaches the `onPoolError` listener to an external pool (dist/index.js ~812-824); it does not end an external pool unless `disposeExternalPool` is set.
- `src/__tests__/lib/prisma-pool.test.ts` (6 tests): first import, both imports, one `attachDatabasePool(pool)`, `new Pool(` and `new PrismaPg(pool`, min 0 / idle 5_000 and absence of min 2 / 30_000, max / connect / statement / idle-in-transaction / `withStrictSsl(process.env.DATABASE_URL)`, both callbacks, exact pin 3.13.0. It ran RED (4 failed, 2 passed) before the install and rewrite.

## Gate

| Step | Result |
|------|--------|
| `bun install --frozen-lockfile` | exit 0 |
| `bun run typecheck` | exit 0 |
| `bun run lint` | exit 0 |
| `bun run test` | 100 files, 1783 tests passed |
| `bun run build` (hermetic) | exit 0; compiled, 1033/1033 static pages; no module-not-found or bundling warning |
| `node -p "require('./package.json').dependencies['@vercel/functions']"` | 3.13.0 |
| `grep -c "attachDatabasePool(pool)" src/lib/prisma.ts` | 1 |
| `grep -c "min: 2\|idleTimeoutMillis: 30_000" src/lib/prisma.ts` | 0 |
| `git log -1 --name-only` | bun.lock, package.json, src/__tests__/lib/prisma-pool.test.ts, src/lib/prisma.ts |

The build ran as in 47-11: an APFS clone of the working tree in the session scratchpad without `.git`, `.next` or any `.env*` file, with `DATABASE_URL` unset and CI's placeholder `DIRECT_DATABASE_URL`. The only warnings are the Better Auth missing-secret / base-URL lines caused by the absent env, the same as the 47-11 baseline.

## Deviations from Plan

**1. [Evidence] Transitive tree larger than the plan's interfaces note**
- **Found during:** Task 1
- **Issue:** The plan expected one new transitive name (@vercel/oidc 5.1.0). @vercel/oidc 5.1.0 itself depends on @vercel/cli-exec 1.1.0 (execa 5.1.1 and its tree) and @vercel/cli-config 0.5.0 (xdg-app-paths and its tree), so the install adds 16 new names.
- **Handling:** All 16 were documented in the Task 2 checkpoint before install, and the owner's approval explicitly covers that tree. P-LOCK confirmed no name outside it.

**2. [Process] Single Task 3 commit, no separate RED commit**
- The plan specifies one commit for Task 3; the test was run RED before the install and rewrite but committed together with the implementation.

**3. [Process] Build ran in the hermetic clone**
- The plan's verify line runs `bun run build` in the working tree; it ran in the env-free clone instead (same sources), as in 47-11.

## Known Stubs

None.

## Threat Flags

None. No new endpoints or auth paths. T-47-SC (registry evidence, owner gate, exact pin, P-LOCK, untrusted 0), T-47-46 (min 0, 5 s idle, max 10) and T-47-47 (withStrictSsl kept) are in place. The @vercel/functions index re-exports its OIDC helpers, which can spawn the Vercel CLI through execa when called; this code imports and calls only `attachDatabasePool`.

## Self-Check: PASSED

- FOUND: src/lib/prisma.ts, src/__tests__/lib/prisma-pool.test.ts, package.json, bun.lock
- FOUND commit: 7a51e9a
