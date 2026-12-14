---
phase: 47-correctness-data-integrity
plan: 02
subsystem: ops-seo
tags: [scripts, ops, seo, canonical-host]
requires:
  - "47-01 (Photo.uploadedById FK that prisma/seed-content.ts would have violated)"
provides:
  - "src/lib/site.ts SITE_URL = https://www.thehudsonfam.com, the single canonical origin (D-01)"
  - "layout metadata, memorial canonical/OG/JSON-LD, sitemap and robots all built from SITE_URL"
  - "scripts-guard test: the three one-off scripts stay deleted, no verify:db / seed:content, no UUID or cuid literal in scripts/*.ts or prisma/*.ts"
  - "site-url test: SITE_URL is www, auth-origins PRODUCTION_URL stays apex, no apex literal in any .ts/.tsx under src/app or src/components"
affects: [47-21]
tech-stack:
  added: []
  patterns:
    - "Runtime metadata assertions (import layout metadata / memorial generateMetadata with providers, next/server and photo-queries mocked) alongside static source scans"
key-files:
  created:
    - src/lib/site.ts
    - src/__tests__/lib/scripts-guard.test.ts
    - src/__tests__/lib/site-url.test.ts
  modified:
    - package.json
    - scripts/regen-thumbnails.ts
    - scripts/scaffold-recipe.ts
    - src/app/layout.tsx
    - src/app/(public)/richard-hudson-sr/page.tsx
    - src/app/sitemap.ts
    - src/app/robots.ts
    - src/__tests__/lib/robots-sitemap.test.ts
    - src/__tests__/prod-readiness.test.ts
  deleted:
    - scripts/fix-photo-data.ts
    - scripts/verify-db-state.ts
    - prisma/seed-content.ts
decisions:
  - "SITE_URL lives in a plain module (no server-only) so metadata, route handlers and client code can share it; auth-origins PRODUCTION_URL stays on the apex (Google OAuth redirect origin)"
  - "The two prod-readiness tests that validated Unsplash URLs inside prisma/seed-content.ts were removed with the file (their only subject)"
metrics:
  duration: 6min
  completed: 2026-12-14
  tasks: 3
  files: 15
---

# Phase 47 Plan 02: Production one-off scripts removed; one canonical www origin Summary

The id-bearing and FK-violating one-off scripts are deleted and a test blocks new hard-coded ids under `scripts/` and `prisma/` (DATA-09). Every URL the site emits about itself now comes from one `SITE_URL = "https://www.thehudsonfam.com"` constant, and a whole-tree test forbids the apex literal under `src/app` and `src/components` (DATA-07, D-01, closes 44 WR-01). `auth-origins.ts` `PRODUCTION_URL` is unchanged on the apex.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | ceb53ff | `chore(47-02): remove production one-off scripts and guard scripts/ against hard-coded ids` |
| 2 | 16cae35 | `fix(47-02): canonical www origin for layout metadata and the memorial page` |
| 3 | 6da0744 | `fix(47-02): canonical www origin for sitemap and robots` |

## Scripts audit (DATA-09)

| Script | Hard-coded ids found | Decision |
|--------|----------------------|----------|
| `scripts/fix-photo-data.ts` | Yes: photo UUIDs and an album cuid; deletes/updates the live DB | Deleted (git history keeps it) |
| `scripts/verify-db-state.ts` | Yes: same ids | Deleted; `verify:db` script removed |
| `prisma/seed-content.ts` | No ids, but writes `uploadedById: "seed"` (violates the new FK) to `DIRECT_DATABASE_URL` | Deleted; `seed:content` script removed |
| `scripts/round-trip-verify.ts` | None (random UUIDs generated at runtime) | Keep (`verify:roundtrip`) |
| `scripts/regen-thumbnails.ts` | None; `--apply` guard | Keep; stale "immutable 1 year" header corrected to the current 5 min browser / 55 min CDN policy |
| `scripts/optimize-scan.ts`, `recipes-status.ts`, `scaffold-recipe.ts`, `bun-server-only-stub.ts` | None | Keep (`scaffold-recipe.ts` header: stale `seed:content` reference dropped) |
| `prisma/seed.ts` | None (read-only owner check) | Keep |

`grep -nE "<uuid>|<cuid>" scripts/*.ts prisma/*.ts` prints nothing after the deletions.

## Canonical host (DATA-07)

- `src/lib/site.ts`: `export const SITE_URL = "https://www.thehudsonfam.com";`
- `layout.tsx`: `metadataBase: new URL(SITE_URL)`, `openGraph.url: SITE_URL`
- `richard-hudson-sr/page.tsx`: local apex const removed; canonical, OG url, Person and WebPage JSON-LD urls and both breadcrumb items use `SITE_URL` / `` `${SITE_URL}/richard-hudson-sr` ``; `toAbsoluteUrl` now resolves relative OG image paths against www too
- `sitemap.ts`: local apex const replaced by the import; `robots.ts`: `` sitemap: `${SITE_URL}/sitemap.xml` ``
- `grep -rn "https://thehudsonfam.com" src/app src/components` prints nothing; `src/lib/auth-origins.ts` has no diff in this plan (`PRODUCTION_URL = "https://thehudsonfam.com"` count 1)
- Untouched by design: `auth-origins.ts` trusted-origins list (both hosts), `email-templates.ts` (email domain / display text)

## Gate results (P-GATE)

| After | typecheck | lint | test |
|-------|-----------|------|------|
| Baseline (47-01 end) | - | - | 82 files / 1395 |
| Task 1 | exit 0 | exit 0 | 83 files / 1405 (+12 scripts-guard, -2 removed seed tests) |
| Task 2 | exit 0 | exit 0 | 84 files / 1412 (+7 site-url) |
| Task 3 | exit 0 | exit 0 | 84 files / 1416 (+4 site-url whole-tree/import checks) |

Plan verify commands: scripts-guard 12/12 plus the package.json node check; site-url + prod-readiness + auth-origins 57/57 (Task 2); site-url + robots-sitemap + prod-readiness + auth-origins 65/65 (Task 3). RED confirmed for scripts-guard before the deletions (6 failures: 3 files present, package scripts, 2 id-bearing files).

## Deviations from Plan

**1. [Rule 3 - Blocking] Removed two prod-readiness tests that read the deleted seed file**
- **Found during:** Task 1 step 3 (live-reference grep)
- **Issue:** `src/__tests__/prod-readiness.test.ts` had "photo seed data uses direct Unsplash CDN URLs" and "all seed photo URLs are valid Unsplash CDN format", both reading `prisma/seed-content.ts`; they would fail with ENOENT once the file was deleted.
- **Fix:** both tests removed in the Task 1 commit (their only subject is gone). prod-readiness.test.ts was otherwise a Task 2/3 file.
- **Commit:** ceb53ff

**2. [Rule 1 - Stale reference] scripts/scaffold-recipe.ts header**
- **Found during:** Task 1 step 3
- **Issue:** its doc comment said "same as seed:content", a script that no longer exists.
- **Fix:** reworded to "(bun runtime)". Comment only. Added to the Task 1 commit.
- **Commit:** ceb53ff

**3. [Note] Step 3 grep is not literally empty**
- The remaining hits are historical `.planning/**` and `docs/superpowers/**` mentions (kept by the plan) and `src/__tests__/lib/scripts-guard.test.ts` itself, which has to name the deleted files and scripts to assert their absence. No live code or config references remain.
- The plan's `grep -v "^./.planning\|^./docs/superpowers"` filter does not match on this machine because grep prints paths without the `./` prefix; the hits were reviewed by hand.

**4. [Tooling] STATE.md edited by hand** (state.* handlers do not parse this layout, as in 47-01); `roadmap.update-plan-progress 47` used for ROADMAP. REQUIREMENTS: DATA-09 marked complete; DATA-07 left pending because its "matches the production redirect target" clause is verified by the 47-21 production check after deploy.

## Known Stubs

None.

## Threat Flags

None. No endpoints, auth paths or schema changes; the threat register items T-47-07..T-47-10 are mitigated as planned (deletions + scripts-guard; PRODUCTION_URL asserted apex; SITE_URL + whole-tree apex guard). Committed files contain no ids, hosts beyond the public site origin, or secrets.

## Self-Check: PASSED

- FOUND: src/lib/site.ts, src/__tests__/lib/scripts-guard.test.ts, src/__tests__/lib/site-url.test.ts
- ABSENT (as intended): scripts/fix-photo-data.ts, scripts/verify-db-state.ts, prisma/seed-content.ts
- FOUND: commits ceb53ff, 16cae35, 6da0744
- No Prisma CLI, migration or Neon call made in this plan
