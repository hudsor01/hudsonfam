---
phase: 46-remaining-dependency-targets
plan: 07
subsystem: deps
tags: [deps, eslint, typescript, peer-ranges, conditional-major]
requires:
  - phase: 46-06
    provides: "@types/node 26.6.12 + engines.node 26.x"
provides:
  - "DEPS-13 / DEPS-14 resolved as recorded blockers with registry peer evidence (2026-12-14T01:35Z)"
  - "STATE.md re-check rows for eslint 10.17.0 and typescript 7.0.2"
affects: [46-09, 48]
tech-stack:
  added: []
  patterns: ["conditional majors decided from live registry peerDependencies, not the research snapshot"]
key-files:
  created:
    - .planning/phases/46-remaining-dependency-targets/46-07-SUMMARY.md
  modified:
    - .planning/STATE.md
key-decisions:
  - "46-07: eslint 10.17.0 BLOCKED (eslint-plugin-react 7.37.5 / -import 2.32.0 / -jsx-a11y 6.10.2 cap eslint at ^9); eslint stays 9.39.4"
  - "46-07: typescript 7.0.2 BLOCKED (eslint-config-next 16.5.1 and typescript-eslint 8.75.0 peer typescript >=4.8.4 <6.1.0); typescript stays ^6.0.3"
requirements-completed: [DEPS-13, DEPS-14]
duration: ~10 min
completed: 2026-12-14
---

# Phase 46 Plan 07: eslint 10 / TypeScript 7 peer re-check Summary

Both conditional majors are still blocked by registry peer ranges read at execution time (2026-12-14T01:35:40Z). eslint stays 9.39.4 and typescript stays ^6.0.3. STATE.md now has a re-check row for each. No manifest or lockfile change was made.

## Commits

- 9d07c2e `docs(46-07): record eslint 10 / TypeScript 7 peer blockers` (.planning/STATE.md)

## Task 1: registry peer ranges (checked 2026-12-14T01:35:40Z UTC)

All values come from read-only `https://registry.npmjs.org/<name>` metadata GETs. Raw output: /private/tmp/claude-501/s/719011484484/scratchpad/peers-46-07.txt (script: /private/tmp/claude-501/s/719011484484/scratchpad/peers-46-07.cjs).

| Package | Version | Published (UTC) | eslint peer | typescript peer |
|---|---|---|---|---|
| eslint-config-next | 16.5.1 (latest) | 2026-12-07T12:54:05Z | `>=9.0.0` | `>=4.8.4 <6.1.0` |
| @next/eslint-plugin-next | 16.5.1 | 2026-12-07T12:55:15Z | none | none |
| eslint-plugin-react | 7.37.5 (latest) | 2025-04-03T20:01:15Z | `^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7 \|\| ^8 \|\| ^9.7` | none |
| eslint-plugin-import | 2.32.0 (latest) | 2025-06-20T21:59:09Z | `^2 \|\| ^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7.2.0 \|\| ^8 \|\| ^9` | none |
| eslint-plugin-jsx-a11y | 6.10.2 (latest) | 2024-10-26T04:45:18Z | `^3 \|\| ^4 \|\| ^5 \|\| ^6 \|\| ^7 \|\| ^8 \|\| ^9` | none |
| eslint-plugin-react-hooks | 7.1.1 (latest) | 2026-04-17T18:03:19Z | `... \|\| ^9.0.0 \|\| ^10.0.0` | none |
| typescript-eslint | 8.75.0 (latest) | 2026-12-07T17:06:21Z | `^8.57.0 \|\| ^9.0.0 \|\| ^10.0.0` | `>=4.8.4 <6.1.0` |

eslint-config-next 16.5.1 `dependencies`: `globals 16.4.0`, `typescript-eslint ^8.56.0`, `eslint-plugin-react ^7.37.0`, `eslint-plugin-import ^2.32.0`, `eslint-plugin-jsx-a11y ^6.10.0`, `@next/eslint-plugin-next 16.5.1`, `eslint-plugin-react-hooks ^7.1.0`, `eslint-import-resolver-node ^0.3.6`, `eslint-import-resolver-typescript ^3.5.2`. Those ranges resolve (newest non-prerelease) to the plugin versions in the table, plus eslint-import-resolver-node 0.3.10 (no eslint peer) and eslint-import-resolver-typescript 3.10.1 (eslint `*`).

Re-check hints: eslint-config-next canary 16.6.0-canary.18 (2026-12-13T23:48Z) still peers `typescript >=4.8.4 <6.1.0`. typescript-eslint canary 8.75.1-alpha.19 still peers `typescript >=4.8.4 <6.1.0`. eslint-plugin-react `next` is 7.8.0-rc.0, an old tag with no eslint 10 support.

Installed versions (node_modules / `bun pm ls --all`): eslint 9.39.4, typescript 6.0.3, eslint-config-next 16.5.1, @next/eslint-plugin-next 16.5.1, eslint-plugin-react 7.37.5, eslint-plugin-import 2.32.0, eslint-plugin-jsx-a11y 6.10.2, eslint-plugin-react-hooks 7.1.1, typescript-eslint 8.74.0 (registry peer `typescript >=4.8.4 <6.1.0`, same as 8.75.0), eslint-import-resolver-node 0.3.10, eslint-import-resolver-typescript 3.10.1. Every package has a single copy.

P-AGE (second gate, D-02): eslint 10.17.0 was published 2026-12-11T19:40:36Z, 53.9h before the check, so it is CLEARED. typescript 7.0.2 was published 2026-07-08T15:55:18Z, 3801.7h before the check, so it is CLEARED. Age does not block either one. Peer ranges do.

### Decisions (D-04)

- **ESLINT10: BLOCKED.** eslint 10.17.0 is outside three of the plugins that eslint-config-next 16.5.1 depends on:
  - eslint-plugin-react@7.37.5: `^3 || ^4 || ^5 || ^6 || ^7 || ^8 || ^9.7`
  - eslint-plugin-import@2.32.0: `^2 || ^3 || ^4 || ^5 || ^6 || ^7.2.0 || ^8 || ^9`
  - eslint-plugin-jsx-a11y@6.10.2: `^3 || ^4 || ^5 || ^6 || ^7 || ^8 || ^9`

  eslint-plugin-react-hooks 7.1.1, typescript-eslint 8.75.0, eslint-import-resolver-typescript 3.10.1 and eslint-config-next's own `>=9.0.0` peer all allow 10.
- **TS7: BLOCKED.** typescript 7.0.2 is outside eslint-config-next@16.5.1 `typescript >=4.8.4 <6.1.0` and outside typescript-eslint@8.75.0 `typescript >=4.8.4 <6.1.0` (installed 8.74.0 has the same range).

## Task 2: blocked path

- package.json keeps `"eslint": "9.39.4"`, `"typescript": "^6.0.3"` and `"eslint-config-next": "16.5.1"`. Installed versions are eslint 9.39.4 and typescript 6.0.3. package.json and bun.lock are unchanged (`git status --porcelain -- package.json bun.lock` printed nothing).
- No `resolutions`, `overrides` or `trustedDependencies` were added (check exits 0).
- STATE.md Deferred Items has two new `deps` rows, "Re-check eslint 10.17.0 ..." and "Re-check typescript 7.0.2 ...", each with the exact ranges above. Both have status "re-check before Phase 48 close (DEPS-17) or next milestone". Each phrase appears once in the grep check.
- P-GATE (manifest unchanged, run as the plan's verify step) exited 0. `bun install --frozen-lockfile` reported no changes (985 installs, 988 packages). Typecheck and lint passed. Tests passed (80 files, 1359 tests). Build passed (1031/1031 static pages). Gate log: /private/tmp/claude-501/s/719011484484/scratchpad/g46-07.log
- P-LOCK was not needed because bun.lock did not change. Nothing was pushed.

## Deviations from Plan

None. The plan executed as written on the blocked path.

## Known Stubs

None.

## Self-Check: PASSED

- 46-07-SUMMARY.md exists. Commit 9d07c2e exists on `phase/46-remaining-dependency-targets`.
- The peer evidence file is non-empty and has 21 lines that match `eslint-config-next`.
