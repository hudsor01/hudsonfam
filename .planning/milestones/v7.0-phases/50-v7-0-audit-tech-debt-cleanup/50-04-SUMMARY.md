---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 04
subsystem: lint-gate-and-headers
tags: [lint, csp, headers, QUAL-02, SEC-04, D-10, D-11]
requires: []
provides:
  - "lint script eslint --max-warnings=0 (local and CI share one rule)"
  - "headers() split so the placeholder route keeps its own sandbox CSP under next start/dev"
affects: [CLAUDE.md wording (plan 50-11)]
tech-stack:
  added: []
  patterns: ["config header tests use Next's own getPathMatch with the options Next uses"]
key-files:
  modified:
    - package.json
    - src/__tests__/lib/package-hygiene.test.ts
    - next.config.ts
    - src/__tests__/lib/next-config.test.ts
key-decisions:
  - "Enforced CSP rule source is /:path((?!api/images/placeholder/).*); all other headers stay on /:path*"
requirements-completed: [QUAL-02, SEC-04]
duration: 15min
completed: 2026-12-20
---

# Phase 50 Plan 04: Lint gate and placeholder CSP Summary

`bun run lint` now fails on any warning (`eslint --max-warnings=0`, pinned by test along with the CI `run: bun run lint` step), and next.config.ts splits the headers so the enforced `frame-ancestors 'none'` CSP no longer matches `/api/images/placeholder/:id`, letting the route's own sandbox CSP win under `next start`/`next dev`.

## Commits
- ce3b8b9 chore(50-04): make lint fail on any warning
- 413ec37 fix(50-04): keep placeholder's own CSP under next start/dev

## Verification
- `bun run lint` (max-warnings=0): clean, no code fixes needed. bun.lock unchanged.
- package-hygiene (14 tests), next-config and placeholder-svg tests (19): pass. Typecheck clean.
- Live check under `bun run start -p 3105` after `bun run build` (CSP lines only):
  - `/api/images/placeholder/abc`: `content-security-policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox`
  - `/`: `Content-Security-Policy: frame-ancestors 'none'`
- Server stopped (only the process on port 3105 that I started).

## Deviations from Plan

**1. [Rule 1 - Test assumption] `/:path*` does not match bare `/` under Next's strict matcher**
- **Found during:** Task 2 test run. The plan expected rule A to match "/" with `getPathMatch(..., { strict: true, removeUnnamedParams: true })`; on next 16.5.1 it returns false for "/" (true for "/photos/x" and the placeholder). The live curl confirms real Next still serves `/` with all headers.
- **Fix:** tests use "/photos" as the representative path for the site-wide union and the rule-A match assertions; a comment records why. Rule B matches "/" as planned.
- **Files modified:** src/__tests__/lib/next-config.test.ts

## Known Stubs
None.

## Threat Flags
None.

## Self-Check: PASSED
