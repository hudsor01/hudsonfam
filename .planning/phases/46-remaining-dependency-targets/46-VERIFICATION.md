---
phase: 46-remaining-dependency-targets
verified: 2026-12-14T15:47:18Z
status: passed
score: 7/7 must-haves verified (5/5 roadmap success criteria; the MSW Resend invariant gap was closed by b5f4938)
gap_closed: 2026-12-14 b5f4938
overrides_applied: 0
gaps:
  - truth: "The MSW harness keeps the default Resend 500 handler effective after the msw 3 upgrade, so no test sends a request to the real api.resend.com (46-CONTEXT code_context: 'msw 3 and vitest 5 migrations must keep the default Resend 500 handler (Phase 45 T-45-12)'; handlers.ts: 'This default handler guarantees no test ever sends real email')"
    status: closed (b5f4938)
    reason: "On msw 3.0.10, a Resend send from the default happy-dom environment is not answered by the POST 500 handler. happy-dom's fetch first sends a CORS preflight (origin http://localhost:3000). MSW intercepts `OPTIONS https://api.resend.com/emails`, finds no handler, warns, and passes it to the real network. Resend answers 401 and happy-dom blocks the POST. So the full local suite makes 2 real network calls to api.resend.com (src/__tests__/production-bugs.test.ts, createInvite -> sendInviteEmail with the .env.local RESEND_API_KEY loaded by setup.ts). No email goes out only because Resend's CORS response rejects the preflight, not because of the harness. Regression introduced by 46-05: gate logs g46-03/g46-04 (msw 2) show 0 such lines, and g46-06..g46-09 plus this run (msw 3) show 2. CI is unaffected because it has no RESEND_API_KEY (missing_key path, no fetch)."
    artifacts:
      - path: "src/__tests__/mocks/handlers.ts"
        issue: "Only `http.post('https://api.resend.com/emails')` is handled; the happy-dom preflight (OPTIONS) and any other method/path on the Resend origin fall through to the real network under msw 3"
      - path: "src/__tests__/lib/msw-harness.test.ts"
        issue: "Guard runs only in `@vitest-environment node`, so it cannot see the happy-dom path, which is the project's default test environment (vitest.config.mts environment: 'happy-dom')"
      - path: "src/__tests__/production-bugs.test.ts"
        issue: "createInvite runs unmocked sendInviteEmail in happy-dom and hits the real api.resend.com preflight when RESEND_API_KEY is present"
    missing:
      - "Cover every method on the Resend origin in the default handler (e.g. `http.all('https://api.resend.com/*', ...)` returning the unmocked_in_tests 500) so the preflight never leaves the process"
      - "Add a happy-dom variant of the harness guard: a Resend send from the default environment produces no MSW unhandled warning and no real network call"
      - "Optionally mock '@/lib/email' in production-bugs.test.ts (it only asserts the inviteToken.create shape)"
human_verification:
  - test: "Open the phase PR and confirm the first GitHub Actions CI run (lint · typecheck · test) passes with the new SHA-pinned actions/setup-node v7.2.0 step and node-version 26.x"
    expected: "Set up Node installs 26.x; bun install --frozen-lockfile, lint, typecheck and test all pass"
    why_human: "ci.yml only triggers on pull_request/push to main, so the setup-node step added in e88b837 has never run on GitHub. Local checks only prove the SHA matches the v7.2.0 tag"
  - test: "On the 5f18118 preview, briefly re-check /dashboard/members (sort, filter to 'No results.', paginate, actions menu)"
    expected: "Same behavior as the 46-06 UAT"
    why_human: "The owner UAT ran on 7d44682. DataTable later changed (WR-02..WR-04: function registry, aria-labels). Tests cover those changes, but there has been no visual re-check on the final preview"
---

# Phase 46: Remaining Dependency Targets Verification Report

**Phase Goal:** Every remaining changed entry in the owner's `package.json` is landed or explicitly resolved, one major at a time
**Verified:** 2026-12-14T15:47:18Z
**Status:** gaps_found
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: All minor/patch targets are installed, and the app builds and renders | VERIFIED | package.json, bun.lock workspace block and node_modules all agree for every DEPS-06 entry: react/react-dom 19.3.1, @types/react 19.3.3, @types/react-dom 19.3.0, radix-ui 1.8.4, tailwindcss and @tailwindcss/postcss 4.3.5, @tanstack/react-form 1.33.6, lucide-react 1.91.0, pg and @types/pg 8.23.1, react-day-picker 10.0.3, react-resizable-panels 4.27.3, sonner 2.0.8, tailwind-merge 3.7.3, @vitejs/plugin-react 6.3.1, @testing-library/dom 10.4.2, @testing-library/react 16.3.3, better-auth 1.7.30, next and eslint-config-next 16.5.1, @aws-sdk/client-s3 3.1189.0, postcss 8.5.35. packageManager is bun@1.4.5 and the local bun is 1.4.5. CI setup-bun pins bun-version 1.4.5 (action SHA = v2.2.0 tag, checked via gh api). Local `bun run build` exits 0 (Next 16.5.1, 1031 pages). GitHub status on 5f18118 is `Vercel success`. Owner UAT on the 46-06 preview covered home, /dashboard and the members table |
| 2 | SC2: @tanstack/react-table 9.3.1, data-table.tsx and columns migrated, members table working | VERIFIED | Installed and locked at 9.3.1. `data-table.tsx` calls `useTable({ features: dataTableFeatures, ... })` with no selector, so `table.state` subscribes to the full state (checked against useTable.d.ts). `data-table-features.ts` defines a module-scope `tableFeatures(...)` with the full v8 filter/sort registry. `columns.tsx` uses `ColumnDef<DataTableFeatures, MemberRow>`. No `useReactTable`, `get*RowModel(` or `/legacy` imports remain. Wiring: page.tsx -> MembersDataTable -> DataTable. data-table.test.tsx (155 lines) passes, including the async page-reset cases |
| 3 | SC3: vitest 5.1.2, msw 3.0.10, jest-dom 8.0.0 and happy-dom 21.0.4 installed (one plan per major), full suite passes | VERIFIED | All four installed and locked at those versions. setup.ts keeps `@testing-library/jest-dom/vitest` and uses `server.listen({ onUnhandledFrame: 'warn' })`. Local `bun run test`: 80 files, 1364 tests passed. See truth 7 for the msw 3 harness regression |
| 4 | SC4: @types/node 26.6.12 installed and the Vercel Node runtime major matches | VERIFIED | @types/node 26.6.12 installed and locked. `engines.node: "26.x"` is set. The DEPS-12 hygiene test enforces major parity and a SHA-pinned setup-node with node-version equal to engines.node (setup-node SHA = v7.2.0 tag via gh api). The 46-06 and 46-09 preview logs record Vercel's "engines ... Node.js Version 26.x will be used". The Vercel project setting is still 24.x but is overridden (owner follow-up, not a gap) |
| 5 | SC5: eslint 10 / TS 7 landed or blocked with exact peer ranges, current version kept and a re-check note in STATE; motion/date-fns/zod-form-adapter removed and dotenv declared | VERIFIED (accepted deviation D-04/D-03) | Peer ranges re-read from installed manifests match the recorded blockers: eslint-plugin-react@7.37.5 `^9.7` max, eslint-plugin-import@2.32.0 `^9` max, eslint-plugin-jsx-a11y@6.10.2 `^9` max; eslint-config-next@16.5.1 and typescript-eslint@8.74.0 have `typescript >=4.8.4 <6.1.0`. package.json keeps eslint 9.39.4 and typescript ^6.0.3, and both are installed. STATE.md Deferred Items rows 70-71 hold the re-check notes. motion, date-fns and @tanstack/zod-form-adapter are absent from package.json and the bun.lock workspace block; date-fns stays only as a react-day-picker transitive. No imports of the removed packages exist. dotenv ^17.4.2 is declared and imported by prisma.config.ts and src/__tests__/setup.ts |
| 6 | Manifest reconciliation: committed package.json differs from 46-TARGET-package.json only by decision-backed entries | VERIFIED | Direct diff: motion, date-fns and @tanstack/zod-form-adapter removed, dotenv added (D-03), engines added (D-06), and eslint/typescript held (D-04). That is 7 differences and nothing else. The target was committed in 62258a4 (sha256 f1d455db..., same as recorded in STATE) |
| 7 | Phase-context invariant (46-CONTEXT, T-45-12): msw 3 migration keeps the default Resend 500 handler effective, so no test reaches real api.resend.com | FAILED (BLOCKER) | Reproduced with a scratch happy-dom probe that used the repo's setup.ts and wrote nothing to the repo. The fetch fails with NetworkError "Cross-Origin Request Blocked". MSW prints `[MSW] Warning: intercepted a request without a matching request handler: OPTIONS https://api.resend.com/emails`, and happy-dom logs `OPTIONS https://api.resend.com/emails 401 (Unauthorized)`, which is a real Resend response. In the full suite, production-bugs.test.ts triggers it twice. Gate logs show 0 occurrences before 46-05 (msw 2) and 2 occurrences from 46-06 onward. The node-env harness test (msw-harness.test.ts) passes but does not cover the default happy-dom environment |

**Score:** 6/7 truths verified (all 5 roadmap success criteria verified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `46-TARGET-package.json` | Owner target manifest | VERIFIED | Committed 62258a4; contains `"@tanstack/react-table": "^9.3.1"` |
| `package.json` | Landed manifest, packageManager bun@1.4.5, engines 26.x, dotenv | VERIFIED | Matches target except 7 decision-backed entries |
| `bun.lock` | Matches package.json | VERIFIED | `bun install --frozen-lockfile`: "no changes", lockfile byte-identical before and after |
| `.github/workflows/ci.yml` | bun 1.4.5 + Node 26 | VERIFIED (not yet run on GitHub) | setup-bun v2.2.0 SHA, bun-version 1.4.5; setup-node v7.2.0 SHA, node-version 26.x |
| `src/__tests__/lib/package-hygiene.test.ts` | DEPS-01/04/12/15 guards | VERIFIED | Contains DEPS-15, DEPS-12, `[1, 4, 5]` floor; passes |
| `src/components/dashboard/data-table-features.ts` | Module-scope tableFeatures | VERIFIED | Imported by data-table.tsx and columns.tsx |
| `src/components/dashboard/data-table.tsx` | DataTable on v9 | VERIFIED | `useTable(`; used by members-data-table.tsx |
| `src/app/(dashboard)/dashboard/members/columns.tsx` | v9-typed columns | VERIFIED | `ColumnDef<DataTableFeatures, MemberRow>` |
| `src/__tests__/components/data-table.test.tsx` | DEPS-07 regression test (>=60 lines) | VERIFIED | 155 lines, passing |
| `src/__tests__/lib/msw-harness.test.ts` | Resend 500 + unhandled warn guard | PARTIAL | Exists and passes, but runs only in the node environment and misses the happy-dom preflight egress (gap) |
| `src/__tests__/setup.ts` | jest-dom/vitest entry, onUnhandledFrame warn, dotenv | VERIFIED | All present |
| `.planning/STATE.md` | eslint 10 / TS 7 re-check notes | VERIFIED | Deferred Items rows 70-71 |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| package.json | bun.lock | `bun install --frozen-lockfile` | WIRED | Passes locally under bun 1.4.5; CI uses the same command |
| prisma.config.ts, setup.ts | dotenv | declared devDependency | WIRED | `import { config as loadEnv } from "dotenv"` in both files; dotenv 17.4.2 installed |
| columns.tsx | data-table-features.ts | `import type DataTableFeatures` | WIRED | |
| data-table.tsx | @tanstack/react-table useTable | `useTable({ features: dataTableFeatures })` | WIRED | |
| members/page.tsx | DataTable | MembersDataTable | WIRED | `<MembersDataTable data={memberRows} />` |
| setup.ts | mocks/server.ts | `server.listen({ onUnhandledFrame: 'warn' })` | WIRED | |
| handlers.ts | api.resend.com/emails | default 500 handler | PARTIAL | POST only, so the happy-dom OPTIONS preflight escapes to the real network (gap) |
| package.json engines.node | Vercel runtime | engines override | WIRED | Preview logs show Node 26.x is used |
| engines.node | ci.yml setup-node | hygiene test parity | WIRED | Test asserts node-version == engines.node |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| DataTable (members) | `data` / `table.getRowModel()` | members/page.tsx `memberRows` (server query) -> MembersDataTable prop | Yes (unchanged by phase; v9 row models registered) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Lockfile in sync | `bun install --frozen-lockfile` + `cmp` | no changes, lock identical | PASS |
| Typecheck | `bun run typecheck` (Node 26.15.0) | exit 0 | PASS |
| Lint | `bun run lint` | exit 0 | PASS |
| Full suite | `bun run test` | 80 files / 1364 tests passed; 2 real Resend preflights logged | PASS (with gap 7) |
| Production build | `bun run build` | exit 0, Next 16.5.1, 1031 pages, no warnings/errors | PASS |
| Audit | `bun audit` | 1 high: effect@3.20.0 via prisma > @prisma/config (accepted DEP-08 residual) | PASS |
| Final preview | `gh api .../commits/5f18118/status` | `success` (Vercel) | PASS |
| Action pins | `gh api .../git/ref/tags/v7.2.0`, `v2.2.0` | SHAs match ci.yml | PASS |
| happy-dom Resend send under MSW | scratch probe test (outside repo, repo setup.ts) | NetworkError CORS; MSW unhandled OPTIONS; real 401 | FAIL |

### Probe Execution

Step 7c: no `scripts/*/tests/probe-*.sh` declared or present for this phase, so it was skipped.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| DEPS-06 | 46-01, 02, 08 | Minor/patch targets + bun 1.4.5 | SATISFIED | Truth 1 |
| DEPS-07 | 46-03 | react-table 9.3.1 migrated | SATISFIED | Truth 2 |
| DEPS-08 | 46-04 | vitest 5.1.2, suite passes | SATISFIED | Truth 3 |
| DEPS-09 | 46-05 | msw 3.0.10, handlers migrated | PARTIAL | msw 3.0.10 landed. The handler set was not adapted to msw 3's pass-through of the happy-dom preflight (gap 7) |
| DEPS-10 | 46-04 | jest-dom 8.0.0, setup migrated | SATISFIED | Truth 3 |
| DEPS-11 | 46-04 | happy-dom 21.0.4 | SATISFIED | Truth 3 |
| DEPS-12 | 46-06 | @types/node 26.6.12, runtime major matches | SATISFIED | Truth 4 |
| DEPS-13 | 46-07 | eslint 10 or recorded blocker | SATISFIED (blocked, recorded) | Truth 5 |
| DEPS-14 | 46-07 | TS 7 or recorded blocker | SATISFIED (blocked, recorded) | Truth 5 |
| DEPS-15 | 46-01 | Unused deps removed, dotenv declared | SATISFIED | Truth 5 |

No orphaned requirements: REQUIREMENTS.md maps exactly DEPS-06..15 to Phase 46, and every one is claimed by a plan.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (all phase-modified source files) | - | TBD/FIXME/XXX/TODO/HACK | none found | - |
| src/__tests__/mocks/handlers.ts | 14-21 | Method-specific guard for an external service | Blocker (gap 7) | Real network egress from tests under msw 3 + happy-dom |
| local node_modules | - | Stale `motion` / `@tanstack/zod-form-adapter` dirs (bun does not prune) | Info | Local only. No imports exist; CI and Vercel install fresh |

### Human Verification Required

1. **First CI run on the PR.** Open the phase PR and confirm `lint · typecheck · test` passes with the new SHA-pinned `actions/setup-node` (26.x). Expected: green. Why human: the workflow only triggers on PR/main, so this step has never run on GitHub.
2. **Final-preview members table re-check.** On the 5f18118 preview, check sort, filter to "No results.", paginate and the actions menu. Expected: same as the 46-06 UAT. Why human: DataTable changed after the UAT (WR-02..04). Tests cover the change, but there has been no visual re-check.

### Gaps Summary

Every roadmap success criterion is met. Every changed entry in the owner's manifest is landed or explicitly resolved, and only the accepted deviations remain (eslint/TS peer blockers, D-03 removals, dotenv, engines, react-day-picker owner-approved age bypass). The full local gate is green on Node 26.15.0 / bun 1.4.5, and the final preview is green.

One regression blocks a clean pass. The msw 3 upgrade (46-05) broke the Resend test-harness guarantee in the project's default happy-dom environment. happy-dom's CORS preflight (`OPTIONS https://api.resend.com/emails`) does not match the POST-only default handler, and msw 3 passes it to the real network. Every local suite run now reaches real api.resend.com, with the real RESEND_API_KEY loaded from .env.local. Only Resend's 401 on the preflight stops the authenticated POST. This was not present on msw 2 (46-03/46-04 gate logs). The node-env harness test added in 46-05 cannot detect it. The fix is small and local to the test harness: an all-methods Resend handler plus a happy-dom guard test. No later phase covers it: Phase 48 SC3 only addresses the localStorage warning.

---

_Verified: 2026-12-14T15:47:18Z_
_Verifier: Claude (gsd-verifier)_


## Gap Closure (2026-12-14, b5f4938)

- `src/__tests__/mocks/handlers.ts`: the default handlers now answer `OPTIONS https://api.resend.com/*` with a permissive 204 (so happy-dom's preflight never leaves the process) and every other method/path on the Resend origin with the `unmocked_in_tests` 500.
- `src/__tests__/lib/msw-harness-dom.test.ts` (new, default happy-dom environment): a preflighted, credentialed JSON POST to Resend returns the 500 and produces no Resend unhandled warning. It failed before the handler change (CORS NetworkError from the real preflight) and passes after.
- Full gate after the fix: typecheck, lint, test (81 files / 1365 tests), build all exit 0. The gate log has 0 `OPTIONS`/`401`/unhandled lines; the only Resend lines are the mocked `POST ... 500` responses (the new guard and the two `createInvite` sends).
- The optional `@/lib/email` mock in production-bugs.test.ts was not applied: with the guard closed, that test exercises the real send path against the mocked 500, which is the intended harness behavior.

Remaining: the two human_verification items above (first CI run on the PR; members-table re-check on a preview).

## Human Verification Results (2026-12-14)

1. **First CI run (PR #36):** passed. Set up Node resolved 26.13.1 via the SHA-pinned `actions/setup-node` v7.2.0; `lint · typecheck · test` passed in 56s (80 files passed, 1 DB-gated file skipped as expected without DATABASE_URL). Vercel check passed.
2. **Members table on the PR #36 preview (7bfedb1):** owner replied verbatim "approved" at 2026-12-14T16:10:28Z.

Remaining before merge: re-check react-day-picker 10.0.3 (deprecation, unpublish, advisory) after its 48h window closes at 2026-12-15T11:48:41Z (46-SECURITY.md AR-46-03).
