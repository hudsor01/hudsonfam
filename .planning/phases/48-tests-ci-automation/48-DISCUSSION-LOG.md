# Phase 48: Tests, CI & Automation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-18
**Phase:** 48-tests-ci-automation
**Areas discussed:** Build gate in CI, Renovate behaviour, Audit gate + effect, Test cleanup scope

---

## Build gate in CI

| Option | Description | Selected |
|--------|-------------|----------|
| Hermetic CI build | `prisma validate` + `next build` in Actions with placeholder env | |
| Rely on Vercel preview | Vercel preview status as the build gate | |
| Both | Hermetic CI build and Vercel preview both required | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, owner turns on branch protection | Required status checks on main, set by the owner | ✓ |
| No branch protection | Red CI warns only | |

| Option | Description | Selected |
|--------|-------------|----------|
| Set `persist-credentials: false` | No CI step pushes | ✓ |
| Explain first | | |

---

## Renovate behaviour

| Option | Description | Selected |
|--------|-------------|----------|
| Automerge security PRs | After 48h + green checks | ✓ (moot after the next answer) |
| Wait for owner | | |

Install question: the owner replied "no i think we started this work by removing renovate". Claude checked: renovate.json was added in Phase 30 (0602bfc) and never ran (the app was not installed); there is no removal in the history. Follow-up question:

| Option | Description | Selected |
|--------|-------------|----------|
| Drop Renovate | Delete renovate.json; change DEPS-16 by owner decision; the audit gate plus Dependabot alerts carry security signalling | ✓ |
| Install Renovate app | Keep DEPS-16 as written | |

| Option | Description | Selected |
|--------|-------------|----------|
| Keep alerts, no Dependabot PRs | No change | ✓ |
| Remove dependabot.yml | | |

---

## Audit gate + effect

| Option | Description | Selected |
|--------|-------------|----------|
| Override effect to 3.22.6 | Same major, past the 48h gate; audit to zero | ✓ |
| Allowlist with a reason | Ignore GHSA-7589-6fvf-x4pw only | |

| Option | Description | Selected |
|--------|-------------|----------|
| PRs + daily on main | Scheduled run is the early warning | ✓ |
| PRs only | | |

| Option | Description | Selected |
|--------|-------------|----------|
| High and critical | Matches DEPS-17 | ✓ |
| Moderate and above | | |

---

## Test cleanup scope

| Option | Description | Selected |
|--------|-------------|----------|
| Replace, then delete | Behavioural replacement before deleting each tautological test | ✓ |
| Just delete | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Keep deliberate guardrails | Keep project-wide rule scans | ✓ |
| Replace all source scans | | |

## Claude's Discretion

- CI job split and names; test file layout and mocking; exact `bun audit` invocation.

## Deferred Ideas

- Featured-limit race (two simultaneous adds can reach 10): revisit only if Featured gets more editors.
