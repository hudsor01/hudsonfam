---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 05
subsystem: infra
tags: [deps, resolutions, postcss, vite, security, pr-a]
requires: [42-02, 42-03, 42-04]
provides:
  - "resolutions trimmed to { kysely: \"0.28.17\" }; vite/postcss/@hono/node-server/defu overrides removed"
  - "postcss 8.5.34 direct; bun.lock fully re-resolved (owner-accepted)"
  - "package-hygiene.test.ts pins the resolutions policy and direct postcss"
affects: [42-09]
tech-stack:
  added: []
  patterns: [subset-install protocol P1-P8 from 42-01, owner-accepted full lockfile re-resolve]
key-files:
  created: []
  modified: [package.json, bun.lock, src/__tests__/lib/package-hygiene.test.ts, .planning/STATE.md]
decisions:
  - "Resolutions are exactly { kysely: \"0.28.17\" }: a temporary exact pin for the better-auth 1.6.12 kysely-adapter, removed with better-auth 1.7.29 in 42-09"
  - "Full bun.lock re-resolve accepted by owner (2026-12-08); zod 4.6.7 landed in PR A"
  - "bun audit carry-forwards: happy-dom and vitest/@vitest/mocker go to Phase 46/48; effect stays the DEP-08 residual; better-auth <1.6.13 closes in PR B"
requirements-completed: [DEPS-04]
duration: ~10min
completed: 2026-12-08
---

# Phase 42 Plan 05: Resolutions trim + postcss 8.5.34 direct Summary

The vite, postcss, @hono/node-server and defu overrides are gone. postcss 8.5.34 is now a direct dependency, and the owner-accepted re-resolved bun.lock is committed. Only the temporary kysely 0.28.17 pin remains. bun audit reports no advisory for vite, postcss, @hono/node-server, defu, next or sharp.

## Commits

| Commit | Message | Files |
|---|---|---|
| 6b0f68e | fix(42-05): remove vulnerable resolutions; postcss 8.5.34 direct | package.json, bun.lock |
| cd7916c | test(42-05): pin resolutions policy and postcss 8.5.34 direct | src/__tests__/lib/package-hygiene.test.ts, .planning/STATE.md |

## Owner decisions (verbatim)

1. An earlier run showed that removing the overrides alone left vite 8.0.16 and nested postcss 8.5.15 in the lock. The owner chose **"Full re-resolve"**.
2. The re-resolve ran with Safe Chain on and no bypass. It stopped on the items flagged below, and the owner answered **"Accept as is (Recommended)"**: accept everything and commit once lint, typecheck, all tests and the build pass.

## Re-resolve change report

- Counts: **735 unchanged / 255 upgraded / 0 downgraded / 11 added / 56 removed**.
- Every changed version is older than 48h (the youngest is 50h). No new install scripts appeared and no package lost provenance.
- Flagged items, all accepted by the owner:
  - zod 4.4.3 -> 4.6.7 now lands in PR A.
  - Six new package names: `@isaacs/nonrecursive-glob-match`, `@rolldown/binding-android-arm-eabi`, `es-abstract-get`, `is-document.all`, `micromark-util-edit-map`, `napi-windows-process-start-time`.
  - Repository URL changes:
    - `@alloc/quick-lru` now points to aleclarson/quick-lru.
    - `use-sync-external-store` now points to react/react.
  - Publisher changes:
    - About 20 packages moved to GitHub Actions publishing.
    - tslib moved to microsoft1es.
    - yargs moved to shadowspawn.
- Added entries include `next/postcss@8.5.23`. The 56 removed entries are mostly nested duplicates of `@radix-ui/react-primitive@2.1.6` and wasm-runtime packages (`@emnapi/*`, `@napi-rs/wasm-runtime`, `@tybys/wasm-util`), plus `style-to-js`.
- Source files (scratchpad):
  - `/private/tmp/claude-501/s/719011484484/scratchpad/lockdiff-42-05.txt`
  - `/private/tmp/claude-501/s/719011484484/scratchpad/regcheck-42-05.json`
  - `/private/tmp/claude-501/s/719011484484/scratchpad/lock-before-42-05.txt`
  - `/private/tmp/claude-501/s/719011484484/scratchpad/lock-after-42-05.txt`

**zod note:** zod 4.6.7 is already resolved in PR A, though the manifest range stays `^4.4.3`. PR B's zod bump in 42-09 is now a change to the manifest range only.

## Task 1: Subset install (DEPS-04)

Ordering precondition: HEAD 8824623 had `next` 16.5.0 and `@prisma/client` 7.10.1, so all four overrides could be removed. No D-11 floors were needed.

Preflight:
- The working tree was cmp-equal to overlay(HEAD 8824623, target).
- The target hashes to 0a08c23 and is cmp-equal to `owner-target-package.json`.

Install:
- The subset was built with `pkg-subset.cjs head target postcss --drop-resolution vite --drop-resolution postcss --drop-resolution @hono/node-server --drop-resolution defu`. The diff against HEAD is limited to postcss 8.5.15 -> 8.5.34 and the four removed resolution keys.
- The re-resolved lock was copied to `bun.lock` (sha1 2438b27), followed by `rm -rf node_modules` and `bun install --frozen-lockfile`. The install succeeded with 888 packages, and `bun.lock` stayed byte-identical.

Version checks:

| Package | Version |
|---|---|
| next | 16.5.0 |
| eslint-config-next | 16.5.0 |
| sharp | 0.35.6 |
| prisma / @prisma/client / @prisma/adapter-pg | 7.10.1 |
| @aws-sdk/client-s3 | 3.1185.0 |
| better-auth | 1.6.12 |
| kysely | 0.28.17 |
| postcss | 8.5.34 |
| zod | 4.6.7 |
| vite | **8.4.1** (only vite in the lock; >= 8.1.6) |
| defu | **6.1.7** (only defu in the lock) |

Name-filtered postcss scan:
```
8.5.23 node_modules/next/node_modules/postcss/package.json
8.5.34 node_modules/postcss/package.json
```
No 8.4.31. `grep -c '"hono"\|"@hono/node-server"' bun.lock` prints 0. The bun.lock overrides block is `{ "kysely": "0.28.17" }`.

### Resolved replacement per removed override

| Override removed | Was forced to | Now resolves to |
|---|---|---|
| vite | 8.0.16 | 8.4.1 |
| postcss | 8.5.15 | 8.5.34 direct, 8.5.23 nested under next |
| @hono/node-server | 1.19.13 | absent |
| defu | 6.1.7 | 6.1.7 |

## Gates (subset manifest in place)

- `bun run lint`: exit 0, 0 warnings.
- `bun run typecheck`: exit 0.
- `bun run test`: 44 files / 686 tests passed. After Task 2 it was 44 files / 688 tests. The 44 `localStorage` ExperimentalWarnings also appear in the 42-04 log, so they predate this plan.
- Theme guards and the next-config test (no-raw-colors, no-gradients, theme-globals, next-config): 4 files / 36 tests passed.
- `bun run build`: exit 0, with no warnings or errors in the log.
- `bun install --frozen-lockfile` after Task 2 reported no changes.

### bun audit (full output, byte-identical to the re-resolve audit)

```
better-auth  <1.6.13
  (direct dependency)
  high: Better Auth has stored XSS in the auth-server origin via javascript: redirect_uri in oidc-provider and mcp - https://github.com/advisories/GHSA-86j7-9j95-vpqj
  high: Better Auth: Account takeover via pre-account hijacking on magic-link and email-OTP sign-in - https://github.com/advisories/GHSA-qq9h-g4jm-xgf3
  high: better-auth: Device login approval does not show the requesting client or permissions - https://github.com/advisories/GHSA-q84f-53jg-9ppm
  high: better-auth: OAuth Proxy lets an attacker sign in as another user - https://github.com/advisories/GHSA-r4xp-prcw-77qf
  critical: better-auth: OAuth state can be used as a Magic Link to sign in as another user - https://github.com/advisories/GHSA-965c-763c-88jm

happy-dom  >=17.0.0 <=21.0.3
  (direct dependency)
  vitest › happy-dom
  high: Happy DOM: Incomplete fix for CVE-2026-33943: unsanitized import alias leads to host code execution - https://github.com/advisories/GHSA-834v-8h66-3h79
  high: Happy DOM: SSRF via iframe and link stylesheet when parsing untrusted HTML - https://github.com/advisories/GHSA-c8p4-j97h-3vg8

vitest  >=2.1.0 <4.1.11
  (direct dependency)
  better-auth › vitest
  moderate: Vitest: Path Traversal / Arbitrary File Read via @vitest/mocker Redirect Mock - https://github.com/advisories/GHSA-82fw-gwwq-j7x9

effect  <=3.22.0
  prisma › @prisma/config › effect
  high: Effect: ReDoS in Schema.TemplateLiteral compiled regex - https://github.com/advisories/GHSA-7589-6fvf-x4pw

@vitest/mocker  >=2.1.0 <4.1.11
  vitest › @vitest/mocker
  moderate: Vitest: Path Traversal / Arbitrary File Read via @vitest/mocker Redirect Mock - https://github.com/advisories/GHSA-82fw-gwwq-j7x9
  moderate: Vitest: Code injection via unauthenticated manual mock registration - https://github.com/advisories/GHSA-qxg6-89mg-rqv8

11 vulnerabilities (1 critical, 7 high, 3 moderate)
```

vite, postcss, @hono/node-server, defu, next and sharp do not appear. zod no longer appears either, because 4.6.7 resolved it. The remaining entries:
- better-auth <1.6.13: closed by PR B (42-09).
- happy-dom and vitest/@vitest/mocker: carried forward to Phase 46/48.
- effect: the accepted DEP-08 residual.

## Task 2: Hygiene test, STATE note, overlay

- `package-hygiene.test.ts` has a new `describe('resolutions policy (DEPS-04)')` block:
  - `pkg.resolutions` deep-equals `{ kysely: '0.28.17' }`.
  - `pkg.dependencies.postcss === '8.5.34'`.
  - Its comment documents the kysely pin as temporary and removed in 42-09.
- RED evidence: HEAD~1's package.json (8824623 content) fails both assertions. Its resolutions have five keys and its postcss is 8.5.15.
- STATE.md `## Key Decisions (v7.0)` gained three bullets:
  - The 42-05 resolutions line required by the plan.
  - "Phase 42-05: full bun.lock re-resolve accepted by owner (2026-12-08); zod 4.6.7 landed in PR A".
  - The audit carry-forwards: happy-dom and vitest/@vitest/mocker to Phase 46/48.
- Overlay (P8):
  - `package.json` was restored to overlay(HEAD cd7916c, target), hash d6fb17b, and is cmp-verified.
  - The index is empty.
  - `git diff package.json` has 0 lines for postcss, vite, defu or @hono/node-server, and touches only dependency lines.
  - The hygiene test passes with the overlay in place (5/5).

## Must-haves (updated)

- The committed resolutions block is exactly `{ "kysely": "0.28.17" }`. The vite, postcss, @hono/node-server and defu overrides are gone. The `overrides` block in bun.lock matches this resolutions block, and `package-hygiene.test.ts` enforces it, so CI fails on any new forcing override. In 42-09 the policy changes to "resolutions absent".
- postcss 8.5.34 is direct. The only other copy is next's nested 8.5.23, and there is no 8.4.31.
- bun.lock has no hono entry, and vite is 8.4.1.
- The kysely pin is documented in STATE.md as temporary.
- bun audit shows no advisory for vite, postcss, @hono/node-server, defu, next or sharp.

## Deviations from Plan

1. **Owner-directed: full lockfile re-resolve.** The plan expected a plain `bun install`. That install left vite 8.0.16 and nested postcss 8.5.15 in the lock, so it could not meet the must-haves. The owner chose "Full re-resolve" and then "Accept as is (Recommended)". The owner-accepted lock was installed with `--frozen-lockfile` and stayed unchanged. As a result, the upgrade also carries 255 transitive bumps, including zod 4.6.7.
2. **Two commits instead of one.** The orchestrator asked for package.json and bun.lock to be committed first (6b0f68e), with Task 2's test and STATE note in a second commit (cd7916c). Across the two commits the same four files changed, and each commit passed the full gates. The plan's criterion "`git show --stat HEAD` lists exactly 4 files" is met across HEAD~1..HEAD rather than by HEAD alone.
3. **TDD RED was not a separate failing run.** Task 1 committed the manifest before the test existed. RED was shown instead by evaluating the same assertions against HEAD~1's package.json, where both failed.
4. **Expected audit residuals changed.** zod no longer appears in the audit because 4.6.7 resolved it. happy-dom and vitest/@vitest/mocker appear and are carried forward to Phase 46/48.

## Self-Check: PASSED

- Commits 6b0f68e and cd7916c exist on milestone/v7.0-hardening.
- `git show HEAD:package.json` resolutions equal `{ kysely: "0.28.17" }` and postcss is 8.5.34.
- `grep -c '42-05: resolutions trimmed to kysely 0.28.17' .planning/STATE.md` prints 1.
- The working-tree package.json is cmp-equal to overlay(HEAD, target).
