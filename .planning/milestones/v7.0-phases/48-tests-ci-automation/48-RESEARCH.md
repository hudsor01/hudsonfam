# Phase 48: Tests, CI & Automation - Research

**Researched:** 2026-12-18 (system date 2026-12-17; CONTEXT gathered 2026-12-18)
**Domain:** GitHub Actions CI hardening, `bun audit` gate, Vitest behavioural test gap-filling
**Confidence:** HIGH (nearly everything below was run or read in this session; items tagged [ASSUMED] are the exceptions)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Both gates are required. CI gains a hermetic `bunx prisma validate` plus `next build` with placeholder env only: no secrets, `DATABASE_URL` stays unset, and `DIRECT_DATABASE_URL` keeps its placeholder, as in the existing `ci.yml` comment. The Vercel preview deployment status is also a required check. Update the `ci.yml` header comment, which currently says CI deliberately does not build.
- **D-02:** Merges are actually blocked through branch protection on `main`: required status checks (the CI job or jobs plus the Vercel check) and no force pushes. This is a repo setting only the owner can change. Claude writes the exact settings (check names as GitHub shows them after the new jobs run once on a PR) and the owner applies them in GitHub Settings > Branches. Claude never changes repo settings.
- **D-03:** `actions/checkout` uses `persist-credentials: false` in every workflow. No CI step pushes, tags or comments.
- **D-04:** No Renovate. It was configured in Phase 30 (0602bfc) but the app was never installed and it never ran. The owner chose to drop it on 2026-12-18 rather than install the Mend app.
- **D-05:** DEPS-16 is changed by owner decision, recorded in REQUIREMENTS.md, ROADMAP.md success criterion 4 and STATE.md in the same way as the 2026-12-15 backup decision. Delete `renovate.json`. Security signalling comes from the `bun audit` gate (D-07, D-08) and GitHub's Dependabot alerts. Fixes stay manual: when the audit goes red, the package is bumped in a normal change, still respecting the Aikido 48 h minimum age.
- **D-06:** Dependabot stays as today: alerts on, no Dependabot PRs. `dependabot.yml` keeps `open-pull-requests-limit: 0`, and its header comment, which points at Renovate, is reworded to say the audit gate is the PR-side check.
- **D-07:** The gate fails on high and critical advisories only. Moderate and low ones appear in the log but don't block.
- **D-08:** The audit runs on every PR, and also daily on `main` from a scheduled workflow (with `workflow_dispatch` for manual runs). A failed scheduled run is the early warning that replaces Renovate; GitHub notifies the owner by email.
- **D-09:** Fix the current high advisory at the root. `effect` 3.20.0 (GHSA-7589-6fvf-x4pw, ReDoS) is pinned exactly by `@prisma/config` 7.10.1. Add a package.json `overrides` entry forcing `effect` 3.22.6, which is the same major and was released 2026-12-02, so it clears the 48 h age gate. Verify with `prisma generate`, `prisma validate`, the full suite and the hermetic build. Commit `package.json` and `bun.lock` together. No allowlist. Record the override and its removal condition (Prisma ships a fixed pin) in STATE.md. At phase close `bun audit` must show zero high or critical advisories.
- **D-10:** For each test that cannot fail, first write a behavioural test that exercises the real code path it was meant to protect, then delete the tautological test. No coverage is lost. Known targets are `src/__tests__/production-bugs.test.ts` (around :295-337, local copies of constants) and the source-regex checks in `src/__tests__/prod-readiness.test.ts` (around :115-120). The planner audits both files fully for others.
- **D-11:** Deliberate project-wide guardrail scans stay, for example no gradients, no hard-coded ids in `scripts/`, trashed-photo filters on every reader, and server-only imports. Only scans that stand in for a missing behavioural test get replaced.
- **D-12:** QUAL-01 covers five behavioural areas (image proxy; upload route; `requireRole`; auth hooks; recipe slug traversal guard `src/lib/recipes.ts:209`). Many tests already exist from Phases 41-47, so the plan covers gaps against the requirement text rather than rewriting.
- **D-13:** QUAL-03: the `localStorage is not available` warning is already absent. The plan confirms the cause is gone, not hidden (no flag or filter suppresses it), and adds a check that fails if the warning returns.
- **D-14:** Work continues on the existing local branch `phase/48-tests-ci-automation`. One PR to main at the end. Push, PR and merge each need the owner's explicit go. Before that merge, the owner confirms the production `CRON_SECRET` is at least 32 characters.

### Claude's Discretion
- How the CI jobs are split (one job or parallel jobs) and their names. Use action pins in the existing SHA-pinned style.
- The test file layout and mocking approach, following the existing `src/__tests__/api/*` and `src/__tests__/mocks/prisma.ts` patterns.
- The exact `bun audit` invocation and output handling for the severity threshold.

### Deferred Ideas (OUT OF SCOPE)
- Featured-limit race (two simultaneous adds can reach 10): accepted best effort. Revisit only if Featured gets more than one editor.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| QUAL-01 | Behavioural tests for image proxy, upload route, requireRole, auth hooks, recipe slug guard; tautological tests removed | Gap analysis (section "QUAL-01 Gap Analysis"): only the recipe slug guard has zero direct tests; the rest need small top-ups. Tautology audit lists every source-regex test to delete/replace/keep |
| QUAL-02 | CI blocks merge on `next build` / `prisma validate` failure; checkout does not persist credentials | Hermetic build verified locally (exit 0, 7-8 s, clean output with 5 placeholder vars). Existing classic branch protection found; exact new contexts listed |
| QUAL-03 | No `localStorage is not available` ExperimentalWarning, fixed at cause | Verified 0 occurrences; cause = Vitest 5.1.2 `populateGlobal` no longer invokes Node's lazy `localStorage` getter. Regression check designed and proven in a scratch clone |
| DEPS-16 | Changed by owner decision D-05 (Renovate dropped) | Files/lines to amend listed in "Docs Touched" |
| DEPS-17 | `bun audit` gate on PRs + daily; zero high/critical at close | Flags, exit codes, override behaviour all verified; workflow YAML below |
</phase_requirements>

## Summary

Everything in this phase is small and verifiable. The single high advisory (`effect` 3.20.0, GHSA-7589-6fvf-x4pw, patched in **3.22.1**) is cleared by a top-level `overrides` entry for `effect` 3.22.6; I proved in an isolated scratch project that bun 1.4.5 honours `overrides` for the exact pin `@prisma/config` 7.10.1 places on `effect` (resolved to 3.22.6, `bun audit` clean). `@prisma/config` uses only `Schema.Struct/optional/String/Boolean/Array/mutable/NonEmptyString/NullOr/Any`, `Schema.decodeUnknownEither`, `Either.*` and `pipe`, none touched by the 3.20.1 to 3.22.6 changelogs (Cron, RcMap, Graph, Mailbox, Stream, template-literal matcher fix). No newer stable `@prisma/config` exists (`latest` and `prev` are both 7.10.1, still pinning effect 3.20.0), so the override must be carried.

CI: the current `quality` job already feeds the existing classic branch protection on `main` (required context `lint · typecheck · test`, strict, enforce_admins on, force-push off). Keep that job name unchanged and add one parallel job for `prisma validate` + `next build`, plus one audit workflow (PR + daily cron + manual). A hermetic `bun run build` with `DIRECT_DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` placeholders and `DATABASE_URL` unset builds 1033/1033 pages in about 8 s locally with zero warnings except the Next "No build cache found" notice. I also proved the build gate is a real behavioural check: removing `await connection()` from the homepage makes the hermetic build fail (ECONNREFUSED prerender), which supersedes the `connection()` source-scan test.

Tests: QUAL-01 is mostly already satisfied by Phases 41-47. The one real gap is the recipe slug traversal guard (no direct test anywhere). The "local copies of constants" tests in `production-bugs.test.ts` were already removed in Phase 43 (commit 7da7815); what remains in the two files are source-regex scans that need classifying (table below). QUAL-03's cause is fixed upstream in Vitest 5.1.2; a `process.on('warning')` collector in `setup.ts` is a reliable regression check (verified in a scratch clone).

**Primary recommendation:** Add the `effect` override first (turns `bun audit` green), then add CI jobs `lint · typecheck · test` (unchanged) + `prisma validate · build` + a separate `audit.yml`; write the recipe-slug test and the small top-ups; replace/delete the source-regex tests per the classification table.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Merge blocking | GitHub repo settings (branch protection) | CI workflows produce the check contexts | Owner-only setting; workflows only supply status contexts |
| Build/prisma gate | CI runner (hermetic, no secrets) | Vercel preview (real env, separate required status) | Two independent builds: CI = fast hermetic, Vercel = real env |
| Dependency advisory gate | CI runner (`bun audit`, registry query) | GitHub Dependabot alerts (signalling only) | Audit reads `bun.lock`; no install needed |
| Behavioural security tests | Vitest (Node, happy-dom env, mocked Prisma/S3/auth) | Real-file fixtures for recipes | Route handlers and lib functions are directly importable |
| Warning regression check | Vitest `setup.ts` (test-process level) | CI log grep (optional) | The warning is a Node process event |

## Standard Stack

No new packages. Everything uses what is installed.

### Core
| Tool | Version | Purpose | Source |
|------|---------|---------|--------|
| bun | 1.4.5 | install, `bun audit`, script runner | [VERIFIED: `bun --version`] pinned in `ci.yml`, `packageManager` |
| Node | 26.15.0 locally, `26.x` in CI | runtime for eslint/tsc/vitest/next shebangs | [VERIFIED: `node --version`, package.json engines] |
| Vitest | 5.1.2 | test runner (happy-dom 21.0.4, msw 3.0.10) | [VERIFIED: node_modules package.json] |
| effect (override only) | 3.22.6 | patched transitive of `@prisma/config` | [VERIFIED: npm view, published 2026-12-02T03:20:01Z; advisory first_patched 3.22.1 via `gh api /advisories/GHSA-7589-6fvf-x4pw`] |

### Pinned Actions (SHA style, verified via `gh api`)
| Action | Pin in repo | Latest release seen | Note |
|--------|-------------|---------------------|------|
| actions/checkout | `df4cb1c069e1874edd31b4311f1884172cec0e10` # v6.0.3 | v7.0.1 | Keep v6.0.3 pin for consistency; bumping is out of scope. If the planner wants the newest, resolve the tag SHA via `gh api repos/actions/checkout/git/ref/tags/v7.0.1` first |
| oven-sh/setup-bun | `0c5077e51419868618aeaa5fe8019c62421857d6` # v2.2.0 | v2.2.0 | current |
| actions/setup-node | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` # v7.2.0 | v7.2.0 | current |
| actions/cache (only if caching is added; NOT recommended) | `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` # v6.1.0 | v6.1.0 | [VERIFIED: tag resolves to a commit object] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `overrides` | `resolutions` | Both are supported by bun; use `overrides` (npm-compatible, what D-09 says). Tested only `overrides`. |
| `bun audit --audit-level=high` (gate) | `bun audit --ignore GHSA-...` allowlist | D-09 forbids an allowlist |
| `.next/cache` caching | none | Build is ~8 s locally; `bun install` dominates. Skip caching (lean, one fewer pin). Cost: Next prints one benign "No build cache found" notice |

## Package Legitimacy Audit

No new packages are installed. The only dependency change is forcing an existing transitive (`effect`) to a newer same-major release of the same publisher.

| Package | Registry | Age | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-------------|-----------|-------------|
| effect 3.22.6 | npm | published 2026-12-02 (15 days; passes the 48 h Aikido gate); package since 2023 | github.com/Effect-TS/effect | not run (not a new package; same name already in `bun.lock` as 3.20.0) | Approved. Dependencies identical to 3.20.0 (`fast-check ^3.23.1`, `@standard-schema/spec ^1.0.0`); no `postinstall` script |

**Packages removed:** none. **Flagged suspicious:** none.

## Architecture Patterns

### CI layout (recommended)

```
PR / push main
 ├─ ci.yml  job "lint · typecheck · test"      (unchanged name; existing required context)
 ├─ ci.yml  job "prisma validate · build"      (new, parallel, hermetic env)
 ├─ audit.yml job "audit"                      (PR + daily schedule + manual)
 └─ Vercel preview status "Vercel"             (external commit status, real env)
```

Parallel jobs, each does checkout + setup-bun + setup-node + `bun install --frozen-lockfile` (install is seconds). Rationale: a lint failure does not hide a build failure, and the existing required context name is preserved so branch protection never goes red-with-no-run during the transition. The audit job needs only checkout + setup-bun (no install, no Node): verified `bun audit` works against just `package.json` + `bun.lock`.

### ci.yml build job (verified commands)

```yaml
  build:
    name: prisma validate · build
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      # All values are inert placeholders, not secrets. DATABASE_URL stays UNSET
      # on purpose: any page that reads Prisma at prerender time then fails the
      # build (this is what enforces `await connection()` on DB pages).
      DIRECT_DATABASE_URL: postgresql://user:password@localhost:5432/db
      BETTER_AUTH_URL: http://localhost:3000
      BETTER_AUTH_SECRET: ci-placeholder-secret-0123456789abcdef
      GOOGLE_CLIENT_ID: ci-placeholder
      GOOGLE_CLIENT_SECRET: ci-placeholder
      NEXT_TELEMETRY_DISABLED: "1"
    steps:
      - name: Checkout
        uses: actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10 # v6.0.3
        with:
          persist-credentials: false
      # setup-bun, setup-node (same pins as quality job), then:
      - run: bun install --frozen-lockfile
      - name: Prisma validate
        run: bunx prisma validate
      - name: Build
        run: bun run build
```

Add `persist-credentials: false` to the existing `quality` job checkout too (D-03). Update the `ci.yml` header comment (it currently says "deliberately does NOT build" and that Vercel covers the build).

### audit.yml (verified behaviour; cron/notification facts from GitHub docs)

```yaml
name: Audit

# bun audit gate (DEPS-17). Fails on high/critical advisories only. Runs on every
# PR and daily on main; a red scheduled run is the early warning (replaces Renovate).
on:
  pull_request:
    branches: [main]
  schedule:
    - cron: "17 6 * * *"   # 06:17 UTC daily; off the top of the hour (GitHub delays :00 runs under load)
  workflow_dispatch:

concurrency:
  group: audit-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  audit:
    name: audit
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Checkout
        uses: actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10 # v6.0.3
        with:
          persist-credentials: false
      - name: Set up Bun
        uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0
        with:
          bun-version: 1.4.5
      # Informational: every severity in the log. Default mode exits 1 on ANY
      # advisory (incl. moderate), so it must not gate.
      - name: Audit (all severities, informational)
        run: bun audit || true
      # Gate: exits 1 only when a high or critical advisory exists.
      - name: Audit gate (high and critical)
        run: bun audit --audit-level=high
```

Do not add a `paths:` filter to the PR trigger (if the audit check is ever made required, a skipped workflow would leave it pending forever). Scheduled runs execute on the default branch only.

### Anti-Patterns to Avoid
- **Renaming the existing job** `lint · typecheck · test`: it is the currently required context. Renaming makes every PR wait forever for a check nobody produces until the owner edits protection.
- **Requiring a new check before it has run once:** GitHub only offers contexts that have reported recently; the owner must apply settings after the first PR run.
- **Setting `DATABASE_URL` in the build job:** breaks the `neon-connection.test.ts` skip in the other job's env pattern and masks missing `connection()` calls.
- **`bunx --bun next build`:** runs Next under the bun runtime and printed a spurious `Error: Route "/verify" ... useSearchParams()` log in all 3 runs (exit still 0). `bun run build` (Node 26 via shebang) printed none. Use `bun run build`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Advisory severity threshold | JSON parsing/jq of `bun audit --json` | `bun audit --audit-level=high` | Native flag; exit 1 only at/above threshold (verified) |
| Transitive pin fix | Patch-package / vendoring / allowlist | package.json `overrides` | Verified working in bun 1.4.5 |
| Warning detection | Wrapping the vitest process / grepping logs in a spawned process | `process.on('warning')` in `setup.ts` | Runs in the worker where the warning fires |
| Path-traversal fixtures | Creating temp dirs of mdx | `vi.mock('fs/promises')` (as `recipes-fd-limit.test.ts` does) plus one real-file case | Existing pattern |

## Runtime State Inventory

Not a rename/refactor phase, but D-04/D-05 delete `renovate.json`:

| Category | Items Found | Action |
|----------|-------------|--------|
| Stored data | None | none |
| Live service config | Mend Renovate app was never installed (owner decision D-04). Dependabot: alerts on, security updates disabled (`dependabot_security_updates: disabled`), 0 open alerts (78 fixed) [VERIFIED: `gh api`] | none; no setting changes |
| OS-registered state | None | none |
| Secrets/env vars | None | none |
| Build artifacts | `renovate.json` at repo root; stale text in `.github/dependabot.yml` header; `.planning/PROJECT.md`, `MILESTONES.md` mention Renovate (historical, leave) | delete file, reword comment |

## Common Pitfalls

### Pitfall 1: `bun audit` default exit code
Default `bun audit` exits 1 on any advisory including moderate/low [VERIFIED]. `--audit-level=high` prints only >= high and exits 0 when only lower ones exist ("1 below --audit-level=critical" case verified). `--json` exits 1 on findings as well. Use two steps (informational with `|| true`, then gate).

### Pitfall 2: Audit flakiness from registry/network
A registry outage would turn the daily run red with a non-advisory failure. [ASSUMED] bun exits non-zero on network error. Mitigation: read the log before acting; `workflow_dispatch` to re-run.

### Pitfall 3: Scheduled workflow auto-disable and notification target
[CITED: docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows] "In a public repository, scheduled workflows are automatically disabled when no repository activity has occurred in 60 days." The repo is public [VERIFIED: `gh api`]; normal pushes keep it alive, but a long idle stretch silently stops the daily gate. Mitigation: owner sees the disable notice in the Actions tab; any push/re-enable restores it. [ASSUMED] GitHub also emails before disabling. Notifications for scheduled workflows go "to the user who last modified the cron syntax in the workflow file" [CITED, same page]: that will be hudsor01 (the committer of `audit.yml`). Changing the cron line later by another account moves the notification target. Also: schedule runs only on the default branch and can be delayed at the top of the hour.

### Pitfall 4: Branch-up-to-date requirement
Existing protection has `strict: true` (branch must be up to date before merge). A PR that fell behind shows "merging is blocked" until updated. No action, just awareness.

### Pitfall 5: Build notices from Better Auth
Without placeholders the build log has repeated `WARN [Better Auth]: Base URL is not set` and `You are using the default secret` errors (verified, runs 1); with only `BETTER_AUTH_URL` + `BETTER_AUTH_SECRET` the `Social provider google is missing clientId or clientSecret` warning remains (run 2). All four vars (URL, SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET) give a clean log (runs 3 and 5). `instrumentation.ts` skips env validation when `NEXT_PHASE === 'phase-production-build'`, so RESEND/R2 vars are not needed [VERIFIED by successful build].

### Pitfall 6: Tests that guard source text break on refactors, not on bugs
See tautology classification.

## Branch Protection (D-02), exact state and recommended settings

**Current state** [VERIFIED: `gh api repos/hudsor01/hudsonfam/branches/main/protection`; `gh api .../rulesets` returns `[]`]: classic branch protection exists.
- Required status checks: strict `true`; contexts: `lint · typecheck · test` (app_id 15368 = GitHub Actions)
- Required PR reviews: count 0, no code-owner, no stale dismissal
- `enforce_admins: true`, `allow_force_pushes: false`, `allow_deletions: false`, linear history off, signatures off, conversation resolution off

**Real context names** [VERIFIED via commit check-runs/status on PR #37 and #36 head SHAs]:
- GitHub Actions job: check-run name = job `name:` exactly, `lint · typecheck · test` (middle dot U+00B7 with spaces)
- Vercel: a **commit status** (not a check-run), context `Vercel`, state success, description "Deployment has completed". No other Vercel contexts appeared.

**Recommendation:** stay on classic protection (it exists, works, nothing is gained by migrating a solo repo to rulesets; rulesets would also have to be created fresh and the old rule removed). Owner steps (Settings > Branches > edit rule for `main`), after the first PR has run the new jobs:
1. Required status checks, keep "Require branches to be up to date" on.
2. Add: `prisma validate · build`, `Vercel` (keep `lint · typecheck · test`).
3. Optional (owner choice): add `audit`. Trade-off: required means a newly published advisory blocks unrelated merges until a bump lands; not required means a red audit is only a visible signal. Research recommendation: do NOT require `audit` (D-07/D-08 describe it as a signal; QUAL-02 only mandates build/prisma blocking).
4. Leave the rest as is (force pushes off, deletions off, enforce admins on).
Plan must contain this as an owner-action document, not a task that touches settings. Note the check name for the audit job is `audit` (job `name:`), workflow name `Audit`.

## QUAL-01 Gap Analysis (concrete gaps only)

Existing coverage was read test by test; most requirement clauses are already covered.

| Area | Already covered (evidence) | Concrete gaps |
|------|----------------------------|---------------|
| Image proxy `src/app/api/images/[...path]/route.ts` | `images-auth.test.ts`: 401 unpublished no session; banned revoke; published w/o session lookup; public/private/no-store header pairs; 401/404/400 no-store; NoSuchKey 307 no-store; empty Body 307; other R2 error 502 + log summary; trashed matrix (no session / member / admin / banned owner = 404, owner = private no-store noindex) | (1) `size` param: invalid/absent -> `medium`, valid sizes passed through (the mock `resolveImageKey` echoes size; assert key `...-medium` etc.); (2) not-found branches `name: 'NotFound'` and `$metadata.httpStatusCode: 404` (only `NoSuchKey` tested); (3) `ContentType` absent -> `image/webp` default, `Content-Length` set; (4) `Content-Type` passthrough. All are 4 small `it` cases in the existing file |
| Upload route `src/app/api/photos/route.ts` | 401, banned 403+revoke, member/admin into surface 403, Featured 409 (trashed not counted), album creator rules, unknown collection 404, 413 (header + file size, ordering vs collection checks), magic-byte rejection of HEIC/SVG/renamed text, zod field limits, takenAt, 429 limits, atomic sortOrder + FOR UPDATE, R2 compensation, error mapping, cache invalidation | Only trivial: `request.formData()` throwing -> 400 "Invalid form data" (no test greps this); a happy-path 201 body-shape assertion (`thumbnailUrl/mediumUrl/originalUrl`, no `uploadedById`/R2 keys leaked). Optional |
| `requireRole` `src/lib/session.ts` | `session.test.ts`: banned redirect before role check; allowed role returns; disallowed -> `/`; missing role = member | `requireRole` with no session -> `/login` (one case); unknown role string not in list -> `/`. Optional one-liners |
| Auth hooks `src/lib/auth-hooks.ts` | `auth-hooks.test.ts` (unit: gate, claim, mismatch, expired, used, owner bypass only if verified, finalize, ownerPromoteOnSession, stripOAuthTokens), `auth-integration.test.ts` (real Better Auth + memory adapter incl. ACCT-03 owner promotion), `auth-oauth-proxy.test.ts`, `auth-config.test.ts` | None required. (`auth-integration.test.ts` "src/lib/auth.ts wiring (source assertions)" is a source scan but is a deliberate wiring guard backed by the behavioural integration tests; keep) |
| Recipe slug traversal guard `src/lib/recipes.ts:208-230` | **Nothing.** `recipes.test.ts` covers normalizeFrontmatter/filter/neighbors/anchor/featured only; `my-menu-actions.test.ts` mocks `getRecipeBySlug`; `recipes-fd-limit.test.ts` covers fan-out only | **Real gap.** New `src/__tests__/lib/recipes-slug-guard.test.ts`: |

Recipe slug test design (follow `recipes-fd-limit.test.ts`: `vi.mock('fs/promises')` returning a fake `readFile`):
- Rejected, `readFile` never called, result `null`: `''`, `'../etc/passwd'`, `'..'`, `'a/b'`, `'a\\b'`, `'/etc/passwd'`, `'a..b'`, `'_TEMPLATE'`, `'_PROGRESS'`, `'..%2f..'` is not special (literal, no separator; assert it reaches `readFile` with a path inside `content/recipes` or returns null; do not assert either way unless chosen), NUL byte `'a\0b'` -> null (readFile throws, caught).
- Accepted: `'apple-pie'` calls `readFile` with exactly `path.join(process.cwd(),'content','recipes','apple-pie.mdx')`; returns parsed recipe; draft + `NODE_ENV=production` -> `null`, published returns the recipe (use `vi.stubEnv('NODE_ENV','production')`).
- One real-file case (no fs mock, separate `describe` in another file or `vi.importActual`): `getRecipeBySlug('almond-cookies')` resolves non-null with `slug` set (content dir is tracked in git).
- The second `startsWith(resolve(RECIPES_DIR)+sep)` check is unreachable once the first guard passes (defence in depth); do not try to cover it by contortion; note it in the test comment.

## Tautology Audit

Notes: the "local copies of constants" tests the audit cited at `production-bugs.test.ts:295-337` **are already gone** (removed in 7da7815, Phase 43; the `MAX_FILE_SIZE is 4 MiB` assertion now lives in `image-sniff.test.ts`, which imports the real constant). Remaining issues are source-regex scans.

### `src/__tests__/production-bugs.test.ts` (409 lines)

| Block | What it guards | Behavioural cover | Verdict |
|-------|----------------|-------------------|---------|
| Auth guard enforcement (5 tests, mock `requireRole` rejection) | actions do not write when auth fails; `updateUserRole` asks for `['owner']` | `dashboard-auth-checks.test.ts` and action tests | Real behaviour; keep (dedupe optional) |
| Invite token security (7 tests, real route) | validate route states/priority/leak | `invite-validate.test.ts` overlaps | Real behaviour; keep or dedupe, not tautological |
| Photo upload validation: `route validates bytes, not the declared MIME type or HEIC` (:297-311) | scans `route.ts` for banned strings `image/heic`, `ALLOWED_TYPES`, `file.type` | `photos-upload-validation.test.ts` "400 unreadable for HEIC bytes even with image/heic type", "text renamed to .jpg", "SVG" | **Delete** (behaviour already tested; scan is a stand-in) |
| `SVG, HEIC and script bytes are not accepted by the sniff` | `sniffImageType` rejects | real function call | Keep (or move into `image-sniff.test.ts`) |
| Database schema field alignment (`createInvite`) | invite create data fields | real action, mock prisma | Real; keep |
| Cache Components rendering: `opts into dynamic rendering via connection()` for 9 pages (:370-409) | pages with Prisma reads call `connection()` and no `force-dynamic` | **The hermetic `bun run build` job** (DATABASE_URL unset): verified that removing `await connection()` from `(public)/page.tsx` fails the build (`PrismaClientKnownRequestError ECONNREFUSED`, "Error occurred prerendering page /", exit 1) | **Delete once the build job exists** (build is the real check). Keep the `force-dynamic` negative only if the owner wants it (it is a legit build error under cacheComponents anyway). Silently `return`s on missing files, so it can also pass vacuously |

### `src/__tests__/prod-readiness.test.ts` (580 lines)

| Block | What it guards | Behavioural cover | Verdict |
|-------|----------------|-------------------|---------|
| `image processing decodes user input once and auto-orients it` (:100-118) | regex `sharp(buffer`/`.rotate()` in images.ts | `images.test.ts:146` processes an EXIF-orientation-6 JPEG and asserts 1200x2400 output (real sharp) | **Delete** (cover exists; maybe add assertion that thumbnail/medium derivatives are also upright if not already) |
| `image route gates visibility on published, not album membership` (:120-125) | regex `requiresAuth = !photo.published` | `images-auth.test.ts` (401/200 matrix by `published`) | **Delete** |
| Memorial page uses DB hero etc. (:127-146) | strings in page source (no unsplash, no gallery, scripture) | none | Replace or delete: content-string scan has no behavioural meaning. Cheapest: delete the negative-space ones; keep one behavioural test of `generateMetadata` (see next row) |
| `SEO -- Memorial Page` (7 tests) | metadata strings, canonical, OG, keywords, JSON-LD, twitter, robots index | none direct | **Replace** with one behavioural test: `import { generateMetadata } from '@/app/(public)/richard-hudson-sr/page'` with `vi.mock('@/lib/photo-queries')` + `next/server` `connection` mocked, assert `title`, `alternates.canonical === ${SITE_URL}/richard-hudson-sr`, `openGraph.type === 'profile'`, keywords include the three strings, `robots.index/follow true`, twitter card `summary_large_image` when a photo exists / `summary` when none. JSON-LD (`safeJsonLd`) is inside the page component; either export-and-test `safeJsonLd` (XSS-relevant) or leave a single deliberate scan. (`page-titles.test.ts` already shows the `generateMetadata` test pattern for the album page) |
| `SEO -- Sitemap` (2 tests: `0.95`, `catch` strings) | sitemap source text | `robots-sitemap.test.ts` runs `sitemap()` incl. DB-reject fallback and `/richard-hudson-sr` URL | **Delete** (only unique bit is `priority: 0.95`; add a `priority` assertion to `robots-sitemap.test.ts` if the owner cares) |
| `Auth -- Invite Token Flow` (5 tests, real route) | validate route | `invite-validate.test.ts` | Real behaviour, duplicate; delete or keep (not tautological). Recommend delete as pure duplicate |
| `Integration -- Page Rendering`: robots.txt x3 (:342-369) | source text of robots.ts | `robots-sitemap.test.ts` `toEqual` on `robots()` | **Delete** (`/admin` disallow and sitemap URL covered) |
| Hudson Digital Solutions backlink (`layout.tsx` source) | footer link attrs | none | Low value. Either replace with a render test of the layout footer or keep as a tiny deliberate content guard. Planner discretion; recommend delete or fold into `nav-footer.test.tsx` as a render assertion |
| v6.0 Phase 38 (6 tests) / Phase 39 (5 tests): page and component source contains/lacks identifiers | page wiring: homepage uses `getFeaturedPhotos`, `/photos` uses `getPublicUncollectedPhotos`/`getPublicAlbumCards`, grid/lightbox do not render titles, upload-form always sends `published=true`, no publish toggle, featured/albums pages reference components | Readers are behaviourally tested in `photo-queries.test.ts`; `photo-actions.test.tsx`/`upload-form.test.tsx` render the components | Mixed. Component ones are replaceable by render tests: lightbox/album grid alt text and no title (render `<Lightbox>`/`<AlbumPhotoGrid>` with titled photo, assert text absent and alt `The Hudson Family photo`), upload-form `published=true` (spy on `fetch` in `upload-form.test.tsx`), photo-actions no publish item (`buildPhotoMenu` test already exists). Server-component page wiring (`page.tsx` identifiers) has no cheap behavioural test; treat those as deliberate wiring guardrails or drop. Recommend: replace the component ones, delete the page-wiring ones that merely name an import (the data readers' own tests + the build cover them) |
| `v5.0 Prune Guard` | dead identifiers absent from `src/` | n/a | **Keep** (deliberate project-wide guardrail, D-11) |

Rule of thumb for the plan: each "Delete" row needs its covering test named in the commit; each "Replace" row = new test written first, then deleted source scan (D-10 ordering).

### Rest of `src/__tests__` (grep for the pattern)
Deliberate guardrails to keep (D-11): `no-gradients`, `no-raw-colors`, `no-deprecated-apis`, `scripts-guard`, `soft-delete-filters`, `server-only-guard`, `package-hygiene`, `schema-integrity`, `theme-globals`, `email-template-colors`, `noindex-metadata` (source scan of layout files; verify not a stand-in), `page-titles` (scans metadata strings; guardrail), `auth-integration` source-assertions block, `next-config.test.ts`, `rate-limit-schema`. Not audited line by line beyond names: `noindex-metadata.test.ts`, `next-config.test.ts`, `package-hygiene.test.ts`. The planner should skim those three; names suggest guardrails but I did not read them [ASSUMED].

## QUAL-03: warning is gone, and why

- Full run (`bun run test`): 101 files, 1792 tests passed, 3.8 s; `grep -ci "localStorage|ExperimentalWarning|warning"` on the combined stdout/stderr log = **0** [VERIFIED].
- The warning is still real in plain Node 26.15: `node -e "...localStorage.getItem..."` prints `ExperimentalWarning: localStorage is not available because --localstorage-file was not provided` [VERIFIED]. So it is not that Node stopped warning.
- Cause fixed upstream: Vitest 5.1.2 `populateGlobal` (`node_modules/vitest/dist/chunks/index.C7Nn66Gy.js:~1209`) captures the original descriptor "instead of invoking native lazy getters such as Node's `localStorage`, which warns when accessed without `--localstorage-file`" [VERIFIED by reading the source]. happy-dom 21.0.4 then provides the global `localStorage`, so MSW 3.0.10's CookieStore probe (`typeof localStorage` / `localStorage.getItem` in `msw/lib/_chunks/cookie-store.js:299-334`) hits happy-dom's implementation, not Node's. I could not run the older Vitest to prove it was the trigger (no installs); the attribution to Vitest 5 + happy-dom 21 is MEDIUM-HIGH, the absence is HIGH.
- Nothing suppresses it [VERIFIED]: `vitest.config.mts` has no `execArgv`/`poolOptions`/env tweaks; `package.json` scripts have no `NODE_OPTIONS`/`--no-warnings`/`--no-experimental-webstorage`; repo-wide grep for `removeAllListeners`/`no-warnings`/`webstorage` finds only unrelated app code (`localStorage` usage in my-menu) and a docs file.

**Regression check (proven in a scratch clone):** add to `src/__tests__/setup.ts`:

```ts
// QUAL-03: fail the run if Node's localStorage ExperimentalWarning returns.
const storageWarnings: string[] = [];
process.on('warning', (w) => {
  if (/localStorage|webstorage/i.test(w.message)) storageWarnings.push(w.message);
});
afterAll(async () => {
  await new Promise((r) => setImmediate(r)); // warnings are emitted on nextTick
  expect(storageWarnings).toEqual([]);
});
```

I verified in a scratch copy that (a) a `process.on('warning')` listener in a test file observes `process.emitWarning('localStorage is not available...', 'ExperimentalWarning')` inside the Vitest worker (the emission also prints to the run output, so a log grep would catch it too), and (b) the touch of `localStorage` in happy-dom does not emit. Restricting the regex to storage messages avoids false failures from unrelated experimental features. Optional belt-and-braces CI step in the `quality` job: `bun run test 2>&1 | tee test.log` then `! grep -E "localStorage is not available|ExperimentalWarning" test.log` (needs `set -o pipefail`, GitHub's default `bash -e` shell already uses pipefail for `run` with `shell: bash` default; with default shell on Linux it is `bash -e {0}` WITHOUT pipefail, so specify `shell: bash` explicitly if used). Recommendation: setup.ts collector only (simpler, runs locally too); mention the grep as not needed.

## `effect` override (D-09) verification

- Advisory: GHSA-7589-6fvf-x4pw, high, vulnerable `<= 3.22.0`, **first patched 3.22.1** [VERIFIED: `gh api /advisories/...`]. 3.22.6 is patched.
- `bun audit` today: 1 high, exit 1 [VERIFIED]; `--audit-level=critical`: "No vulnerabilities found", exit 0 [VERIFIED].
- Override mechanics [VERIFIED in scratch project `/private/tmp/.../scratchpad/ovr`, outside the repo]: `{"dependencies":{"@prisma/config":"7.10.1"},"overrides":{"effect":"3.22.6"}}` -> `bun install --ignore-scripts` resolves `effect@3.22.6`, `bun audit` = "No vulnerabilities found", node_modules effect = 3.22.6. So a top-level `overrides` entry beats the exact pin from `@prisma/config`. In the repo, add `"overrides": { "effect": "3.22.6" }` as a sibling of `dependencies`/`devDependencies` (package.json currently has none).
- API compatibility [VERIFIED by reading `node_modules/@prisma/config/dist/index.js` + GitHub release notes for effect@3.21.0, 3.22.0, 3.22.1]: prisma uses only `Schema.Struct/optional/String/Boolean/Array/mutable/NonEmptyString/NullOr/Any`, `Schema.decodeUnknownEither`, `Either.left/right/map/orElse/flatMap/isLeft`, `pipe`. Releases 3.20.1..3.22.6 are semver-minor/patch (Cron.prev, RcMap TTL fn, Graph.successors, Mailbox/Stream fixes, "Use a linear matcher when decoding template literals containing only string spans" = the ReDoS fix). Nothing relevant removed. Prisma loads `prisma.config.ts` through this code, so `prisma generate`/`validate` exercise it (D-09 verification list is right).
- No newer stable Prisma that bumps effect: `prisma`/`@prisma/config` `latest` = `prev` = 7.10.1 (still `effect: 3.20.0`); only `7.11.0-dev.*`/`8.1.0-dev.*` exist [VERIFIED: `npm view`]. Removal condition for STATE.md: "remove the override when `@prisma/config` ships with `effect >= 3.22.1` (check `npm view @prisma/config@latest dependencies.effect`)".
- Install must be run under Aikido (Safe-chain suppresses too-new versions; 3.22.6 is 15 days old so fine).
- Moderate/low advisories do not appear in `bun audit` today (only the one high), so nothing else to fix for the "zero high/critical at close".

## Docs Touched (Q8)

- `.github/dependabot.yml` lines 2-4 (header) says Renovate handles security updates: reword to "Security signalling = Dependabot alerts (on) + the `bun audit` gate (`.github/workflows/audit.yml`, PRs + daily on main). Dependabot PRs are off: `open-pull-requests-limit: 0`; fixes are manual and respect the 48 h minimum age." Keep the rest (the "Dependabot is intentionally disabled" paragraph can be tightened: alerts are on, security updates and PRs off [VERIFIED `dependabot_security_updates: disabled`]).
- `.github/workflows/ci.yml` header (lines 3-8): rewrite; it says CI deliberately does not build and that Vercel covers it. New text: CI = lint/typecheck/test + hermetic prisma validate + build with placeholder env, DATABASE_URL unset on purpose; Vercel preview is a second, real-env build and is a required status.
- Delete `renovate.json` (only code file referencing Renovate; other mentions are planning history).
- `.planning/REQUIREMENTS.md:52` DEPS-16 text and traceability row; `.planning/ROADMAP.md` line 261 (phase list entry mentions "Renovate"), success criterion 4 at :673, and "Owner decisions" at :677 (Renovate app install); `.planning/STATE.md` decision entry (D-05 style, mirror the 2026-12-15 backup decision wording). STATE.md also: the effect override + removal condition; residual risk statement (zero high/critical at close).
- `CLAUDE.md` is gitignored: do not plan edits as committed files. (Its Testing/CI wording is stale only locally; optional local edit by owner.)

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| bun | audit, install, scripts | yes | 1.4.5 | - |
| Node | vitest/next/eslint | yes | 26.15.0 | - |
| gh CLI (read-only) | check names, protection state | yes | - | - |
| Network to npm registry | `bun audit` | yes | - | - |
| GitHub Actions runner `ubuntu-latest` | CI | yes (existing workflow runs) | - | - |

Missing: none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2 + happy-dom 21.0.4 + Testing Library + MSW 3.0.10 |
| Config file | `vitest.config.mts`; setup `src/__tests__/setup.ts` |
| Quick run command | `bun run test src/__tests__/lib/recipes-slug-guard.test.ts` (or any single file; `bunx vitest run <file>`) |
| Full suite command | `bun run test` (101 files, 1792 tests, ~4 s) |
| Other gates | `bun run lint`, `bun run typecheck`, `DIRECT_DATABASE_URL=postgresql://u:p@localhost:5432/db bunx prisma validate`, hermetic `bun run build`, `bun audit --audit-level=high` |

### Phase Requirements to Test Map
| Req ID | Behaviour | Test Type | Automated Command | File Exists? |
|--------|-----------|-----------|-------------------|-------------|
| QUAL-01 image proxy | size param, NotFound/404 variants, content-type default | unit (route) | `bunx vitest run src/__tests__/api/images-auth.test.ts` | extend existing |
| QUAL-01 upload route | formData 400, 201 body shape (optional) | unit (route) | `bunx vitest run src/__tests__/api/photos-upload-validation.test.ts` | extend existing |
| QUAL-01 requireRole | no-session redirect, unknown role | unit | `bunx vitest run src/__tests__/lib/session.test.ts` | extend existing |
| QUAL-01 auth hooks | already covered | unit/integration | `bunx vitest run src/__tests__/lib/auth-hooks.test.ts src/__tests__/lib/auth-integration.test.ts` | exists |
| QUAL-01 recipe slug guard | traversal inputs rejected without fs access; valid slug read; draft hidden in production | unit | `bunx vitest run src/__tests__/lib/recipes-slug-guard.test.ts` | Wave 0 (new) |
| QUAL-01 tautology removal | deleted/replaced tests; covering tests green | suite | `bun run test` | edit `production-bugs.test.ts`, `prod-readiness.test.ts`, add memorial `generateMetadata` test |
| QUAL-02 build + prisma gate | hermetic build exit 0; `prisma validate` ok | CI job | local rehearsal: APFS-clone repo w/o `.env*`, run the job env + `bunx prisma validate && bun run build`; on GitHub the PR check `prisma validate · build` | new job |
| QUAL-02 persist-credentials | every `actions/checkout` has `persist-credentials: false` | static | `grep -c "persist-credentials: false" .github/workflows/*.yml` equals checkout count (or add a tiny vitest scan of workflow files) | new |
| QUAL-03 | no storage warning | meta-test in setup | `bun run test 2>&1 \| grep -ci "localStorage is not available"` = 0; collector assertion in `setup.ts` | edit `setup.ts` |
| DEPS-17 | audit green, gate behaviour | CLI | `bun audit --audit-level=high` exit 0 after override; PR run of `audit` job; `workflow_dispatch` run on branch is NOT possible until merged (schedule/dispatch need the file on default branch) | new `audit.yml` |
| DEPS-16 | renovate.json gone, docs amended | static | `test ! -e renovate.json && ! grep -ri renovate .github` | edit files |

### Sampling Rate
- **Per task commit:** the touched test file(s) via `bunx vitest run <file>`; after the override commit also `bunx prisma validate`, `bun run typecheck`.
- **Per wave merge:** `bun run lint && bun run typecheck && bun run test`, plus hermetic build rehearsal.
- **Phase gate:** full suite green, hermetic build green, `bun audit` shows zero high/critical, then PR checks green (both CI jobs + audit + Vercel) before the owner merges; owner applies branch-protection contexts after the first PR run and confirms `CRON_SECRET` >= 32 chars (D-14).

A proof that the gates can fail (recommend running once, not committing): (a) the `connection()` removal experiment (build exit 1) already done in the scratch clone; (b) `bun audit` is red before the override and green after.

### Wave 0 Gaps
- [ ] `src/__tests__/lib/recipes-slug-guard.test.ts`: QUAL-01 recipe guard
- [ ] memorial `generateMetadata` behavioural test (replaces 7 SEO source scans)
- [ ] `setup.ts` warning collector (QUAL-03)
- No framework install needed.

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V1 Architecture / V14 Config & supply chain | yes | `bun audit` gate, lockfile `--frozen-lockfile`, SHA-pinned actions, 48 h min age |
| V2/V3 Authn/Session | tested only | existing hook/session tests; no change |
| V4 Access Control | tested only | image proxy and upload authz tests |
| V5 Input Validation | tested | recipe slug guard, upload sniff/size |
| V6 Cryptography | no | none |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Persisted GITHUB_TOKEN in `.git/config` leaked by later steps | Information disclosure/Elevation | `persist-credentials: false` on every checkout; `permissions: contents: read` (both present/planned) |
| Untrusted PR code with secrets | Elevation | Use `pull_request` (not `pull_request_target`); no secrets in CI; build placeholders are inert |
| Compromised/mutable action tag | Tampering | Commit-SHA pins with version comment |
| Vulnerable transitive dependency | Tampering/DoS (ReDoS) | override + audit gate |
| Slug path traversal in recipe reader | Tampering/Info disclosure | guard + new tests |

Repo-level: Actions default workflow permission is `read`, `can_approve_pull_request_reviews: false` [VERIFIED `gh api`]; secret scanning features show `disabled` [VERIFIED]; not in scope, mention to owner if desired.

## State of the Art

| Old | Current | Impact |
|-----|---------|--------|
| Renovate security-only | `bun audit` gate + Dependabot alerts (D-04/D-05) | no bot PRs, owner bumps manually |
| QA-03 fix `test.execArgv: ["--no-experimental-webstorage"]` | not needed; Vitest 5 fixed it, and adding the flag would hide the signal | do not add the flag |
| Audit "CI does not build" | hermetic build in CI | header comments change |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `bun audit` exits non-zero on registry/network failure | Pitfall 2 | A daily red run could be an outage rather than an advisory; low impact |
| A2 | GitHub emails before auto-disabling an idle scheduled workflow | Pitfall 3 | The owner may not be warned; mitigation is activity or Actions tab check |
| A3 | `noindex-metadata`, `next-config`, `package-hygiene` tests are deliberate guardrails (not read line by line) | Tautology Audit | Planner should skim them; could contain another stand-in scan |
| A4 | Vitest 5.1.2 + happy-dom 21 is what removed the warning (older Vitest not run) | QUAL-03 | Only affects the narrative in STATE.md, not the regression check |
| A5 | GitHub Actions runner build time is a small multiple of the local 8 s | CI layout | `timeout-minutes: 15` has ample headroom |

## Open Questions

1. **Should `audit` be a required status check?**
   - Known: D-02 names "the CI job or jobs plus Vercel"; D-07/D-08 call the audit a signal.
   - Recommendation: not required (owner decision when applying settings; both options are documented above).
2. **Pre-existing `/verify` log noise under the bun runtime build**
   - `bunx --bun next build` prints `Route "/verify" ... useSearchParams() outside <Suspense>` (exit 0) in 3 of 3 runs; `bun run build` (Node) prints none. The page does wrap `VerifyContent` in Suspense. Not a Phase 48 blocker; just use `bun run build` in CI. Check the Vercel build log if curious.
3. **Dependabot shows 0 open alerts although `bun audit` flags `effect`.** Dependabot's bun.lock coverage is evidently incomplete; this is the reason the `bun audit` gate matters. No action.

## Sources

### Primary (HIGH)
- Local runs: `bun audit` (default, `--audit-level=high|critical`, `--json`, exit codes), scratch-project `overrides` experiment, `bun run test` (101 files / 1792 tests / 0 warnings), hermetic builds in an APFS-style clone without env (5 variants incl. mutation test), `bunx prisma validate` with/without `DIRECT_DATABASE_URL`, Vitest warning-collector experiment.
- `gh api`: `/advisories/GHSA-7589-6fvf-x4pw`, `repos/hudsor01/hudsonfam/branches/main/protection`, `/rulesets`, commit `check-runs` + `status` for PR head SHAs, `/dependabot/alerts`, `/actions/permissions/workflow`, release tags of actions.
- `npm view effect|@prisma/config|prisma` (versions, times, dist-tags, dependencies).
- GitHub release notes `effect@3.21.0`, `3.22.0`, `3.22.1` (Effect-TS/effect).
- docs.github.com events-that-trigger-workflows (schedule semantics, notification target, 60-day disable, 5 min minimum, UTC, default-branch only).
- Source read: `src/lib/env.ts`, `src/instrumentation.ts`, `prisma.config.ts`, `next.config.ts`, `src/lib/auth.ts`, image route, photos route, `recipes.ts`, all test files named in the task.

### Secondary / Tertiary
- None relied on.

## Metadata

**Confidence breakdown:**
- Standard stack / CI / audit: HIGH (executed locally and via read-only API)
- Branch protection names: HIGH (real API output)
- Gap analysis and tautology classification: HIGH for files read; MEDIUM for the three unread guard files (A3)
- QUAL-03 cause attribution: MEDIUM-HIGH (source comment read, older version not run)

**Research date:** 2026-12-18
**Valid until:** 2027-01-17 (30 days); re-check `npm view @prisma/config@latest dependencies.effect` and action release SHAs at execution time.
