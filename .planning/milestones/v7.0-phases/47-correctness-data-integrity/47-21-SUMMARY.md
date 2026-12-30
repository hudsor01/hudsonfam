---
phase: 47-correctness-data-integrity
plan: 21
subsystem: release
tags: [post-merge, production, cron, verification, checkpoint]
requires:
  - "47-20 (PR #37 merged, merge commit 0c8f3fd)"
provides:
  - "Phase 47 verified in production: deploy, canonical host, cron auth, no duplicate album positions"
key-decisions:
  - "Production checks were read-only; the one cron run was triggered by Claude on the owner's explicit request, with Trash empty"
---

# Phase 47 Plan 21: Production verification Summary

Phase 47 is live in production. The merge deployed cleanly, every public page and canonical-host check passes, the cron route rejects anonymous calls, and no album has duplicate positions.

## Production deploy (Task 1)
- Merge commit 0c8f3fd15a334d57a86cb202aab9f2feba936cc0: Vercel status success ("Deployment has completed").

| Check | Expected | Result |
|---|---|---|
| `/`, `/photos`, `/richard-hudson-sr` | 200 | 200, 200, 200 |
| Apex `https://thehudsonfam.com/` | 308 to www | 308 to `https://www.thehudsonfam.com/` |
| robots.txt sitemap line | www | `Sitemap: https://www.thehudsonfam.com/sitemap.xml` |
| sitemap.xml origins | www only | 1006 www URLs, 0 apex |
| Home page origins | www only | og:url `https://www.thehudsonfam.com`; 2 www references, 0 apex |
| Unauthenticated GET `/api/cron/purge-trash` | 401, no-store | 401, `cache-control: no-store` |
| Duplicate (collectionId, sortOrder) groups | 0 | 0 |
| Photos in Trash | record | 0 |
| GitHub workflows | no Backup | CI, Dependabot Updates only |

## Cron run (Task 2)
- Owner asked Claude to run it from the owner's signed-in Vercel tab ("vercel is open in chrome so use claude in chrome plugin to do it for me"). Trash held 0 photos beforehand, so the run could not delete anything.
- Vercel → hudsonfam → Cron Jobs → `/api/cron/purge-trash` → Run, at 2026-12-18T02:46:08Z.
- Function log: GET 200 OK, 311 ms, user agent `vercel-cron/1.0`, environment production, branch main, runtime nodejs26.x. Log line `purge-trash { purged: 0, failed: 0, remaining: 0 }`. Level info; 0 warnings or errors.
- This proves CRON_SECRET is set on the production deployment: the route logs counts only after the bearer check passes, and an anonymous GET still returns 401.

## Next scheduled run
- Daily at 06:17 UTC (`vercel.json`).

## Deviations
- The plan has the owner run the cron; the owner asked Claude to do it in their Vercel tab. Claude clicked Run once and read the log; nothing else in Vercel was changed.
- The home page has no `<link rel="canonical">`; og:url carries the www origin, which the plan accepts.
