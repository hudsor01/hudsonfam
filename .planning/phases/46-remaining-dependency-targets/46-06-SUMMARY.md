---
phase: 46-remaining-dependency-targets
plan: 06
subsystem: deps
tags: [deps, types-node, runtime, vercel, preview, uat, owner-go]
requires:
  - phase: 46-05
    provides: msw 3.0.10
provides:
  - "@types/node 26.6.12 with engines.node 26.x; types/runtime major parity guard (DEPS-12)"
  - "First Vercel preview of the phase branch: Node 26 via engines, Vercel Bun installs the bun 1.4.5 lockfile"
affects: [46-09]
tech-stack:
  added: ["@types/node 26.6.12", "undici-types 8.9.0"]
  patterns: ["engines.node pins the Vercel runtime major; hygiene test keeps @types/node on the same major"]
key-files:
  created: []
  modified:
    - package.json
    - bun.lock
    - src/__tests__/lib/package-hygiene.test.ts
key-decisions:
  - "46-06: engines.node 26.x overrides the Vercel project Node setting (still 24.x); changing that setting to 26.x is an owner-side follow-up, Claude changed nothing on Vercel"
  - "46-06: Vercel installs with its own bun 1.3.14 and accepts the bun 1.4.5 lockfile (892 packages, no errors); no vercel.json installCommand needed"
requirements-completed: [DEPS-12]
duration: ~75 min (including owner checkpoints)
completed: 2026-12-14
---

# Phase 46 Plan 06: @types/node 26.6.12 + engines.node 26.x Summary

@types/node moved to 26.6.12 with `engines.node: "26.x"` and a parity test; the pushed branch built on Vercel with Node 26 and Vercel's Bun 1.3.14 installed the 1.4.5 lockfile. The owner approved the members-table UAT on the preview.

## Commits

- 7d44682 `chore(46-06): land @types/node 26.6.12 with engines.node 26.x` (package.json, bun.lock, src/__tests__/lib/package-hygiene.test.ts)

## Task 1: package change, P-LOCK, P-GATE

- package.json: `@types/node` `^25.9.1` -> `^26.6.12`; top-level `"engines": { "node": "26.x" }` added after `packageManager`.
- Hygiene test: `Node runtime parity (DEPS-12)` checks that `engines.node` is `26.x` and that the @types/node major equals the engines major.
- P-LOCK: `@types/node` 25.9.12 -> 26.6.12 and `undici-types` 7.24.6 -> 8.9.0. No packages added or removed. `bun pm untrusted`: 0. Lock diff: /private/tmp/claude-501/s/719011484484/scratchpad/lockdiff-46-06.txt
- P-GATE: `bun install --frozen-lockfile` reported no changes, typecheck and lint passed, tests passed (80 files, 1359 tests), and build exited 0. No source fixes were needed for Node 26 typings. Gate log: /private/tmp/claude-501/s/719011484484/scratchpad/g46-06.log

## Task 2: owner go for the push

- Owner gave an explicit go for this push at 2026-12-14T00:29:32Z (relayed by the orchestrator). The go covered the 46-06 push only and does not carry over to 46-09.

## Task 3: push and Vercel preview evidence (P-PUSH)

- Pushed branch `phase/46-remaining-dependency-targets` only (no force, no PR). The remote branch head is 7d4468258062081b6cacdd7b89b4bcd7b7f0f27e, matching local HEAD.
- origin/main before and after the push: 503a57491e5ffa831512fba667cf1ab4ef769444 (unchanged).
- Preview: https://hudsonfam-9l2fimr5d-hudson-dev.vercel.app. The deployment is Ready and the `Vercel` commit status on 7d44682 is `success`.
- Build log (read-only `vercel inspect --logs`): /private/tmp/claude-501/s/719011484484/scratchpad/preview-46-06.log
  - `Skipping build cache since Node.js version changed from "24.x" to "26.x"`
  - `Warning: Due to "engines": { "node": "26.x" } in your package.json file, the Node.js Version defined in your Project Settings ("24.x") will not apply, Node.js Version "26.x" will be used instead.`
  - `bun install v1.3.14 (0d9b296a)`: installed `@types/node@26.6.12`, `892 packages installed [8.56s]`, no errors.
  - `Running "bun run build"` then `Build Completed in /vercel/output [37s]` and `Deployment completed`.
- Classification: **NODE=26 confirmed** (via engines.node) and **BUN-INSTALL=ok**. Vercel's bun 1.3.14 accepted the bun 1.4.5 lockfile.
- CI did not run: ci.yml triggers only on pull_request and push to main. CI's Node stays at the runner default (orchestrator decision, unchanged).

## Task 4: owner UAT checkpoint record

- The owner checked the preview: User column sort A-Z and Z-A, filter including the "No results." state, pagination, opening and closing a row's actions menu, and that home and /dashboard load.
- Owner reply (verbatim), 2026-12-14T01:33:36Z: "approved"
- Final Vercel status for HEAD 7d44682: `success`.
- Deployed Node major: 26.

## Owner-side follow-up

- The Vercel project Node.js Version setting is still 24.x. engines.node 26.x overrides it, so every build warns that the project setting does not apply. The owner can change the setting (Vercel -> hudsonfam -> Settings -> Build and Deployment -> Node.js Version) to 26.x to remove the warning. Claude made no change on Vercel.

## Deviations from Plan

None. The plan executed as written.

## Known Stubs

None.

## Self-Check: PASSED

- Commit 7d44682 exists on the local branch and on origin.
- The preview is Ready and the Vercel commit status is success.
- The owner go (Task 2) and the UAT reply (Task 4) are recorded with timestamps.
