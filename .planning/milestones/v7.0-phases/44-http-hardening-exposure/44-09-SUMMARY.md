---
phase: 44-http-hardening-exposure
plan: 09
subsystem: seo
tags: [seo, robots, sitemap, noindex, titles]
requires: ["44-08"]
provides:
  - robots.txt allowing /api/images/ (excluding placeholder)
  - sitemap listing only albums with published photos
  - noindex on auth, dashboard, my-menu
  - single-suffix page titles
affects: [robots, sitemap, auth/dashboard layouts, album and recipe titles]
tech-stack:
  patterns: ["layout-level metadata robots noindex; source-scan tests"]
key-files:
  created:
    - src/__tests__/lib/robots-sitemap.test.ts
    - src/__tests__/lib/noindex-metadata.test.ts
  modified:
    - src/app/robots.ts
    - src/app/sitemap.ts
    - src/app/(auth)/layout.tsx
    - src/app/(dashboard)/layout.tsx
    - src/app/(public)/my-menu/page.tsx
    - src/app/(public)/recipes/[slug]/page.tsx
    - src/app/(public)/photos/[album]/page.tsx
    - src/__tests__/lib/page-titles.test.ts
    - src/__tests__/prod-readiness.test.ts
decisions:
  - "Followed D-01..D-06 exactly; memorial and recipes remain indexed."
metrics:
  completed: 2026-12-12
  tasks: 3
  files: 11
---

# Phase 44 Plan 09: Indexing policy Summary

robots/sitemap/noindex/titles now follow D-01..D-06 (SEC-07): Google Images may crawl `/api/images/` (placeholder excluded), the sitemap lists only albums with published photos, auth/dashboard/my-menu are noindex, and titles carry a single site suffix.

## Commits

- a884290: feat(44-09): robots allows /api/images, sitemap lists published albums only
- a9bdbc3: feat(44-09): noindex auth, dashboard and my-menu pages
- 53d05ce: fix(44-09): single site suffix in page titles

## Deviations from Plan

1. **[Rule 1 - Bug] prod-readiness robots assertion** - existing test expected `allow: "/"`; updated to `allow: ["/", "/api/images/"]` (committed with Task 3).
2. **[Orchestrator-requested addition]** `generateMetadata` in `src/app/(public)/photos/[album]/page.tsx` annotated `Promise<Metadata>` with `import type { Metadata } from "next"` (fixes TS plugin warning 71008), done in the title task.
3. TDD RED step was not run separately for Task 1 (test and implementation written before the first run); tests green afterward.

## Verification

Full vitest: 66 files pass after fix; tsc and eslint clean. `next build` not run.

## Self-Check: PASSED
