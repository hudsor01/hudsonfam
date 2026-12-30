# Phase 48: Tests, CI & Automation - Context

**Gathered:** 2026-12-18
**Status:** Ready for planning

<domain>
## Phase Boundary

Lock in the v7.0 security fixes with behavioural tests, make CI block regressions (lint, typecheck, tests, `prisma validate`, a hermetic `next build`, and a `bun audit` high/critical gate), and give the repo working security-update signalling. Requirements: QUAL-01, QUAL-02, QUAL-03, DEPS-16 (changed by owner decision D-05 below), DEPS-17.

</domain>

<decisions>
## Implementation Decisions

### Build gate in CI (QUAL-02)
- **D-01:** Both gates are required. CI gains a hermetic `bunx prisma validate` plus `next build` with placeholder env only: no secrets, `DATABASE_URL` stays unset, and `DIRECT_DATABASE_URL` keeps its placeholder, as in the existing `ci.yml` comment. The Vercel preview deployment status is also a required check. Update the `ci.yml` header comment, which currently says CI deliberately does not build.
- **D-02:** Merges are actually blocked through the existing classic branch protection on `main`. It already requires `lint · typecheck · test`, with strict mode, `enforce_admins` and no force pushes. The owner adds three required checks after they first run on the Phase 48 PR: `prisma validate · build`, `audit` and `Vercel`. The audit check is required, per the owner's 'PRs + daily' choice ('blocks PRs that add a high/critical advisory'). A newly published advisory therefore blocks merges until it is fixed, and that is intended. Claude writes the exact settings and the owner applies them in GitHub Settings > Branches. Claude never changes repo settings.
- **D-03:** `actions/checkout` uses `persist-credentials: false` in every workflow. No CI step pushes, tags or comments.

### Security update automation (DEPS-16, changed by owner decision)
- **D-04:** No Renovate. It was configured in Phase 30 (0602bfc) but the app was never installed and it never ran. The owner chose to drop it on 2026-12-18 rather than install the Mend app.
- **D-05:** DEPS-16 is changed by owner decision, recorded in REQUIREMENTS.md, ROADMAP.md success criterion 4 and STATE.md in the same way as the 2026-12-15 backup decision. Delete `renovate.json`. Security signalling comes from the `bun audit` gate (D-07, D-08) and GitHub's Dependabot alerts. Fixes stay manual: when the audit goes red, the package is bumped in a normal change, still respecting the Aikido 48 h minimum age.
- **D-06:** Dependabot stays as today: alerts on, no Dependabot PRs. `dependabot.yml` keeps `open-pull-requests-limit: 0`, and its header comment, which points at Renovate, is reworded to say the audit gate is the PR-side check.

### Audit gate (DEPS-17)
- **D-07:** The gate fails on high and critical advisories only. Moderate and low ones appear in the log but don't block.
- **D-08:** The audit runs on every PR, and also daily on `main` from a scheduled workflow (with `workflow_dispatch` for manual runs). A failed scheduled run is the early warning that replaces Renovate; GitHub notifies the owner by email.
- **D-09:** Fix the current high advisory at the root. `effect` 3.20.0 (GHSA-7589-6fvf-x4pw, ReDoS) is pinned exactly by `@prisma/config` 7.10.1. Add a package.json `overrides` entry forcing `effect` 3.22.6, which is the same major and was released 2026-12-02, so it clears the 48 h age gate. Verify with `prisma generate`, `prisma validate`, the full suite and the hermetic build. Commit `package.json` and `bun.lock` together. No allowlist. Record the override and its removal condition (Prisma ships a fixed pin) in STATE.md. At phase close `bun audit` must show zero high or critical advisories.

### Tests (QUAL-01, QUAL-03)
- **D-10:** For each test that cannot fail, first write a behavioural test that exercises the real code path it was meant to protect, then delete the tautological test. No coverage is lost. Known targets are `src/__tests__/production-bugs.test.ts` (around :295-337, local copies of constants) and the source-regex checks in `src/__tests__/prod-readiness.test.ts` (around :115-120). The planner audits both files fully for others.
- **D-11:** Deliberate project-wide guardrail scans stay, for example no gradients, no hard-coded ids in `scripts/`, trashed-photo filters on every reader, and server-only imports. Only scans that stand in for a missing behavioural test get replaced.
- **D-12:** QUAL-01 covers five behavioural areas. Many tests already exist from Phases 41-47, so the plan covers gaps against the requirement text rather than rewriting:
  - The image proxy: auth gate, cache headers per branch, and a missing object.
  - The upload route: 401, type and size rejection, and the collection and Featured rules.
  - `requireRole`.
  - The auth hooks: the invite gate and owner promotion.
  - The recipe slug traversal guard (`src/lib/recipes.ts:209`).
- **D-13:** QUAL-03: the `localStorage is not available` warning is already absent. A full Vitest run on 2026-12-18 had 0 occurrences, most likely since the Phase 46 MSW 3, happy-dom and Node 26 upgrades. The plan confirms the cause is gone, not hidden (no flag or filter suppresses it), and adds a check that fails if the warning returns.

### Delivery
- **D-14:** Work continues on the existing local branch `phase/48-tests-ci-automation`. That branch already carries the Phase 47 close-out docs and two Phase 47 fixes: 48482a9, which also raises the `CRON_SECRET` minimum to 32, and 7ee2ecb. There is one PR to main at the end. Push, PR and merge each need the owner's explicit go. Before that merge, the owner confirms the production `CRON_SECRET` is at least 32 characters.

### Claude's Discretion
- How the CI jobs are split (one job or parallel jobs) and their names. Use action pins in the existing SHA-pinned style.
- The test file layout and mocking approach, following the existing `src/__tests__/api/*` and `src/__tests__/mocks/prisma.ts` patterns.
- The exact `bun audit` invocation and output handling for the severity threshold.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope and audit
- `.planning/REQUIREMENTS.md`: QUAL-01..03, DEPS-16, DEPS-17 (DEPS-16 to be amended per D-05)
- `.planning/ROADMAP.md` § "Phase 48: Tests, CI & Automation": goal and success criteria
- `.planning/v7.0-AUDIT.md` rows QA-01, QA-02, QA-03 and the DEP-07/DEP-08 notes (around :152-153, :181-183)

### CI and automation
- `.github/workflows/ci.yml`: current quality job (SHA-pinned actions, bun 1.4.5, Node 26, placeholder `DIRECT_DATABASE_URL`, `DATABASE_URL` unset)
- `.github/dependabot.yml`: alerts on, PRs off
- `renovate.json`: to delete (D-05)
- `package.json` / `bun.lock`: the `effect` override (D-09)

### Tests
- `src/__tests__/production-bugs.test.ts`, `src/__tests__/prod-readiness.test.ts`: tautological and source-regex tests (D-10)
- `src/__tests__/api/images-auth.test.ts`, `src/__tests__/api/photos-upload-*.test.ts`, `src/__tests__/lib/session.test.ts`, `src/__tests__/lib/auth-hooks.test.ts`, `src/__tests__/lib/recipes.test.ts`: existing coverage to extend (D-12)
- `src/__tests__/setup.ts`, `vitest.config.ts`: test environment (D-13)

### Prior decisions
- `.planning/phases/47-correctness-data-integrity/47-CONTEXT.md` D-22: the precedent for changing a requirement by owner decision
- `.planning/phases/46-remaining-dependency-targets/46-CONTEXT.md` D-02: Aikido 48 h minimum age, bun only

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/__tests__/mocks/prisma.ts`: Prisma mock used by every route and action test.
- `src/__tests__/api/images-auth.test.ts` (15 tests), `photos-upload-{authz,validation,limits,atomic}.test.ts`, `cron-purge-trash.test.ts`: the route-test patterns to copy.
- `src/__tests__/lib/scripts-guard.test.ts`, `no-gradients.test.ts`, `soft-delete-filters.test.ts`, `server-only-guard.test.ts`: deliberate guardrail scans to keep (D-11).

### Established Patterns
- CI env: `prisma generate` runs at postinstall and needs only a placeholder `DIRECT_DATABASE_URL`. `DATABASE_URL` must stay unset so `neon-connection.test.ts` skips.
- The local hermetic build (APFS clone without `.env*`, placeholder `DIRECT_DATABASE_URL`) builds 1033/1033 pages. Without env it prints Better Auth "Base URL is not set" and "default secret" notices, so the CI build step should set placeholder `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` or otherwise keep its output clean. `instrumentation.ts` skips env validation during `next build`.
- Actions are pinned by commit SHA with a version comment.

### Integration Points
- Required check names must match the job `name:` values in `ci.yml`, and the Vercel check context is `Vercel`.
- `bun audit` exits non-zero on findings. Today it reports 1 high (`effect` via `prisma > @prisma/config`).

</code_context>

<specifics>
## Specific Ideas

- The owner wants no installs or recurring owner chores beyond the one-time branch-protection setting. Keep the site lean, as with the backup decision.
- The daily audit failing on `main` is the signal; there is no bot that opens PRs.

</specifics>

<deferred>
## Deferred Ideas

- Featured-limit race (two simultaneous adds can reach 10), noted in 47-VERIFICATION as info: already accepted as best effort (see the comment in `src/app/api/photos/route.ts`). Revisit only if Featured gets more than one editor.

</deferred>

---

*Phase: 48-tests-ci-automation*
*Context gathered: 2026-12-18*
