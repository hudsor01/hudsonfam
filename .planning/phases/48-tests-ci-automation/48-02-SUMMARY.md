---
phase: 48-tests-ci-automation
plan: 02
subsystem: ci
tags: [ci, github-actions, audit, supply-chain]
requires: ["48-01"]
provides:
  - "ci.yml parallel hermetic `prisma validate · build` job; credential-free checkouts"
  - "audit.yml (PR + daily + manual, bun audit --audit-level=high)"
  - "Renovate removed; Dependabot alerts-only"
  - "workflow-hygiene.test.ts drift guard"
affects: [48-07]
key-files:
  created: [.github/workflows/audit.yml, src/__tests__/lib/workflow-hygiene.test.ts]
  modified: [.github/workflows/ci.yml, .github/dependabot.yml]
  deleted: [renovate.json]
requirements-completed: [QUAL-02, DEPS-16, DEPS-17]
completed: 2026-12-17
---

# Phase 48 Plan 02: CI build + audit gates Summary

CI now has a hermetic `prisma validate · build` job and an `Audit` workflow, every checkout drops its token, Renovate is gone, and a text-level guard test pins all of it.

## Commits
- e4b3ad9 ci(48-02): hermetic build job, persist-credentials false (ci.yml)
- 7e776ec ci(48-02): audit.yml, dependabot header, renovate.json deleted
- afc438a test(48-02): workflow-hygiene.test.ts

## Names GitHub will show
Check-run contexts: `lint · typecheck · test` (unchanged, already required), `prisma validate · build` (new), `audit` (new, workflow `Audit`). The owner adds the two new contexts to branch protection after they have reported once (48-07 checklist, D-02); `Vercel` is already a status.

## Evidence
- Hermetic rehearsal (clone of HEAD, 0 `.env*` files, DATABASE_URL unset), run after Task 1 and again after Task 3: exit=0, 1033/1033 static pages, no warn/error lines.
- `bun audit` and `bun audit --audit-level=high`: "No vulnerabilities found (checked 940 packages)", exit 0.
- RED proofs (transient, reverted with `git checkout`, `git diff --quiet .github` exit 0): dropping one `persist-credentials: false` failed "sets persist-credentials: false on every checkout"; renaming the build job to `build` failed "keeps the ci job names ...".
- Gate: lint 0 warnings, typecheck 0, tests 102 files / 1801 tests pass. package-hygiene (DEPS-12) green.

## Deviations from Plan
- The audit.yml header says "the old dependency bot" instead of naming Renovate, so `grep -ri renovate .github` prints nothing as the acceptance criterion requires.
- First RED attempt used a BSD-sed range that did not mutate the file (test passed, as expected for an unmutated tree); redone with python and failed correctly.

## Known Stubs
None.

## Self-Check: PASSED
