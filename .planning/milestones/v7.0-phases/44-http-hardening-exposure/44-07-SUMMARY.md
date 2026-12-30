---
phase: 44-http-hardening-exposure
plan: 07
subsystem: http-headers
tags: [headers, csp, cache-control, cdn, images]
requires: [44-06]
provides: ["site-wide security headers", "image-cache header helpers", "bounded photo caching"]
affects: [44-09, 44-14, 44-15, 44-16]
requirements: [SEC-04, SEC-02]
key-files:
  created:
    - src/lib/image-cache.ts
    - src/__tests__/lib/image-cache.test.ts
  modified:
    - next.config.ts
    - src/__tests__/lib/next-config.test.ts
    - src/app/api/images/[...path]/route.ts
    - src/app/api/images/placeholder/[id]/route.ts
    - src/__tests__/api/images-auth.test.ts
    - src/__tests__/api/placeholder-svg.test.ts
  deleted:
    - src/proxy.ts
key-decisions:
  - "frame-ancestors enforced via its own CSP header; Report-Only CSP omits it (Chrome console error)"
  - "Cache headers chosen from photo.published, not session presence"
metrics:
  tasks: 3
  tests: "1030 passed (63 files)"
---

# Phase 44 Plan 07: Security headers and photo cache policy Summary

next.config headers() now sends nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, enforced `frame-ancestors 'none'` and a Report-Only CSP on every route; `src/proxy.ts` is deleted; photo responses use bounded public caching (300 s browser, 3300 s Vercel CDN), private no-store for unpublished photos, and no-store on all errors and redirects.

## Tasks

| Task | Commit | Result |
| ---- | ------ | ------ |
| 1. Security headers, delete proxy | c4841cb | headers() rule on `/:path*`, 4 new tests |
| 2. Image cache policy | c91141a | `src/lib/image-cache.ts`, route branches, 502 log via errorSummary, 15 new tests |
| 3. Placeholder SVG | 401cbf8 | bounded cache, noindex, frame-ancestors in own CSP |

## Verification

- vitest: 63 files, 1030 tests passed. tsc and eslint clean. `next build` succeeded.
- RED confirmed before implementation for Tasks 1, 2 and 3.

## Deviations from Plan

None in behavior. Commands used local binaries instead of `bun run`/`bunx`. The `proxy` grep hits remaining in src are Better Auth OAuth proxy code, unrelated.

## Notes

- Live header verification is deferred to 44-14 and 44-15.
- CLAUDE.md still mentions proxy.ts; left untouched (owner-edited file).
- No stubs, no new security surface beyond the threat model.

## Self-Check: PASSED

Commits c4841cb, c91141a, 401cbf8 exist; created files present; src/proxy.ts removed.
