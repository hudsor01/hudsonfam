---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 02
subsystem: infra
tags: [deps, next, sharp, security, pr-a]
requires: [42-01]
provides:
  - next 16.5.0 + eslint-config-next 16.5.0 + sharp 0.35.6 committed and pinned in bun.lock
  - D-12 agent features off (agentRules false, experimental.agentUpgrade false)
  - next-config.test.ts config guard (42-06 adds SEC-05 to it)
affects: [42-06, 42-07, 42-08]
key-files:
  created: [src/__tests__/lib/next-config.test.ts, .planning/phases/42-security-dependency-upgrades-package-hygiene/deferred-items.md]
  modified: [package.json, bun.lock, next.config.ts, src/components/dashboard/app-sidebar.tsx, src/components/public/user-nav.tsx]
decisions:
  - "Sign-out handlers use window.location.replace('/login') instead of href assignment (new eslint-config-next 16.5 rule); keeps the hard reload and drops the authenticated page from history"
  - "partialPrefetching: false pinned in next.config.ts to clear the Next 16.5 build warning without changing prefetch behavior; adopting Partial Prefetching is a separate decision"
requirements-completed: [DEPS-02]
duration: ~12min
completed: 2026-12-08
---

# Phase 42 Plan 02: next 16.5.0 + sharp 0.35.6 + D-12 Summary

Landed next 16.5.0, eslint-config-next 16.5.0 and sharp 0.35.6 (one libvips 1.3.5) via subset install, turned off Next 16.5 agent features with a guard test, and cleared the two new 16.5 lint warnings and one build warning.

## Commits

| Commit | Message | Files |
|---|---|---|
| 98347a8 | fix(42-02): hard sign-out redirect via location.replace | app-sidebar.tsx, user-nav.tsx |
| 8062bd3 | fix(42-02): next 16.5.0 + eslint-config-next 16.5.0 + sharp 0.35.6 | package.json, bun.lock |
| accbf53 | chore(42-02): pin partialPrefetching false for Next 16.5 | next.config.ts |
| cb02698 | chore(42-02): disable Next 16.5 agent features (D-12) | next.config.ts, next-config.test.ts |

## Task 1: dependency landing

Preflight: target rebuilt from blob 8c60697 + diff, hash 0a08c23 (matches both scratchpad copies); working tree cmp-equal to overlay(HEAD, target). Helper scripts already matched the 42-01 P2 interface; P5 self-test cmp passed. P4 removed node_modules, .next, next-env.d.ts, tsconfig.tsbuildinfo.

`bun install` on the subset: 870 packages, 10.3s, Safe Chain did not block (it printed its standard "some versions suppressed due to minimum age" note; no bypass used).

Version gate (bun.lock and node_modules agree):
- `sharp@0.35.6` (equals 42-01 approved; `grep -c '"sharp@0.34' bun.lock` = 0)
- `next@16.5.0`
- `eslint-config-next@16.5.0`
- node_modules: `next@16.5.0 eslint-config-next@16.5.0 sharp@0.35.6`

New lockfile entries are platform binaries / transitives of the approved family only: @img/sharp-* 0.35.6, @img/sharp-libvips-* 1.3.5, @next/swc-* 16.5.0, @next/env, @next/eslint-plugin-next 16.5.0, @next/safe-image-optimization(-*) 0.0.5 (approved #12), @swc/helpers 0.5.24, @emnapi/runtime 1.11.3, semver 7.8.6.

Gates on the subset manifest, before the overlay, all exit 0:

| Gate | Result |
|---|---|
| bun install --frozen-lockfile | 0 (0.6s, no changes) |
| bun run lint | 0, 0 warnings (after 98347a8; 2 warnings before it) |
| bun run typecheck | 0 (3s) |
| bun run test | 0 (43 files, 683 tests, 2s) |
| theme guards + images (no-raw-colors, no-gradients, theme-globals, images) | 0 (4 files, 58 tests) |

P8 overlay: nothing staged; `git diff package.json` has 0 next/eslint-config-next/sharp lines and 0 packageManager/resolutions lines. Working-tree package.json still hashes e20ee1c (landed values equal target values).

## Task 2: D-12

Option names confirmed in `node_modules/next/dist/server/config-shared.d.ts` (16.5.0): top-level `agentRules?: boolean`, `experimental.agentUpgrade?: 'security' | 'latest' | 'experimental-future' | false`. No renames.

RED: next-config.test.ts 2 failed / 1 passed (bodySizeLimit guard). GREEN: 3/3. Full gates: lint 0 (0 warnings), typecheck 0, test 0 (44 files, 686 tests). `bun run build` exit 0 (6s); build banner lists `⨯ agentUpgrade` under Experiments; `test ! -e AGENTS.md` holds.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] New eslint-config-next 16.5 lint warnings**
- Found during: Task 1 gates
- Issue: `@next/next/no-location-assign-relative-destination` warned on `window.location.href = "/login"` in both sign-out handlers.
- Fix: `window.location.replace("/login")`. Still a full reload (clears client router cache with authenticated RSC payloads); also removes the authenticated page from history. `useRouter().push()` was rejected because a soft navigation keeps that cache.
- Files: src/components/dashboard/app-sidebar.tsx, src/components/public/user-nav.tsx
- Commit: 98347a8 (separate commit, before the dep commit, so 8062bd3 stays package.json + bun.lock only)

**2. [Rule 1 - Bug] New Next 16.5 build warning**
- Found during: Task 2 build
- Issue: `next build` warned that `cacheComponents` is enabled without `partialPrefetching`.
- Fix: `partialPrefetching: false`. Per the 16.5.0 type docs, false or omitted is the legacy behavior, so prefetching is unchanged. Enabling it changes `<Link>` prefetch semantics and needs its own UAT.
- Files: next.config.ts
- Commit: accbf53 (separate, before the D-12 commit, so cb02698 lists exactly the two planned files)

## Deferred Issues

- `[DEP0205] module.register() is deprecated` during `next build` on Node 26, traced to `@tailwindcss/node` 4.3.0 (pre-existing, out of scope). Logged in deferred-items.md.

## Requirement status note

DEPS-02 was marked complete via `requirements.mark-complete` per the plan frontmatter. Its wording also covers the upload round-trip and photo-surface verification, which run in 42-07 (verify:roundtrip, D-14) and 42-08 (preview upload, D-07). STATE.md was not edited (no parseable plan/progress fields); decisions are recorded above.

## Known Stubs

None.

## Self-Check: PASSED

Commits 98347a8, 8062bd3, accbf53, cb02698 exist; next-config.test.ts and deferred-items.md exist; final overlay cmp equal to overlay(cb02698, target); nothing staged.
