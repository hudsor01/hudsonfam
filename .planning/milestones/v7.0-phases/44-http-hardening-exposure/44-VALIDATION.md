---
phase: 44
slug: http-hardening-exposure
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-11
---

# Phase 44 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest + happy-dom. Use `// @vitest-environment node` for fs and config tests. |
| **Config file** | `vitest.config.ts` (add a `server-only` alias); setup in `src/__tests__/setup.ts` |
| **Quick run command** | `bunx vitest run <touched test file>` |
| **Full suite command** | `bun run lint && bun run typecheck && bun run test` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** run the touched test file(s) with `bunx vitest run <file>`
- **After every plan wave:** `bun run lint && bun run typecheck && bun run test`
- **Before `/gsd:verify-work`:** the full suite must be green, and a local `next build` with env unset must succeed (the `register()` guard)
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

Filled in by the planner and executor per task. Requirement → test mapping (from 44-RESEARCH.md §Validation Architecture):

| Requirement | Secure Behavior | Test Type | Test File | File Exists | Status |
|-------------|-----------------|-----------|-----------|-------------|--------|
| SEC-04 | `headers()` returns:<br>• nosniff<br>• XFO DENY<br>• Referrer-Policy<br>• Permissions-Policy<br>• enforced `frame-ancestors 'none'`<br>• Report-Only CSP<br><br>Also:<br>• no `unsafe-eval` outside dev<br>• `images.unoptimized` still true<br>• `src/proxy.ts` is absent | unit | `src/__tests__/lib/next-config.test.ts` | extend | ⬜ pending |
| SEC-02 | Headers on each image branch:<br>• published<br>• unpublished with a session<br>• 401, 404, 307<br>• original<br><br>Checks:<br>• no `immutable`<br>• no CDN header on the auth branch<br>• `X-Robots-Tag` set | unit | `src/__tests__/api/images-auth.test.ts`, `src/__tests__/lib/image-cache.test.ts` | extend / new | ⬜ pending |
| SEC-02 | Placeholder route headers (no `immutable`, noindex) | unit | `src/__tests__/api/placeholder-svg.test.ts` | extend | ⬜ pending |
| SEC-03 | Public queries pass `published: true` and select only the fields they render. No user IDs or R2 keys reach public client components. | unit + source scan | `src/__tests__/lib/photo-queries.test.ts`, `src/__tests__/lib/public-exposure.test.ts` | extend / new | ⬜ pending |
| SEC-06 | No EXIF/GPS/device metadata under `public/`. `_inbox` is gone from `public/`. The round-trip script has no `_inbox` reference. | unit (node) | `src/__tests__/lib/public-exif.test.ts` | new | ⬜ pending |
| SEC-07 | • robots allow/disallow arrays<br>• the sitemap includes only albums with published photos<br>• auth/dashboard layouts and my-menu are noindex<br>• titles have a single suffix | unit | `src/__tests__/lib/robots-sitemap.test.ts`, `src/__tests__/lib/page-titles.test.ts` | new / update | ⬜ pending |
| AUTHZ-07 | Every dashboard page checks the role before querying. Actions return typed codes for bad input. The upload route returns 400 for malformed fields. | unit + source scan | `src/__tests__/lib/dashboard-auth-checks.test.ts`, `collection-actions.test.ts`, `dashboard-actions.test.ts`, upload-route tests | new / extend | ⬜ pending |
| AUTHZ-08 | • token-stripping hook returns nulls<br>• `rateLimit.storage === "database"`<br>• the rate-limit model matches `getAuthTables` and the migration SQL<br>• env validation reports names only<br>• `server-only` is imported by prisma/images/auth | unit | `auth-hooks.test.ts`, `auth-config.test.ts`, `env.test.ts`, `rate-limit-schema.test.ts`, `server-only-guard.test.ts` | extend / new | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `vitest.config.ts` alias plus `src/__tests__/mocks/server-only.ts` (`export {};`), before any `import "server-only"` lands
- [ ] `bunfig.toml` plus a Bun preload stub, so the scripts that import `prisma`/`images` keep working
- [ ] The new test files listed above. No framework install is needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Report-Only CSP console is clean on the main pages | SEC-04 | Needs a real browser rendering the pages | Owner's Chrome. Check:<br>• home<br>• /photos<br>• an album<br>• recipes<br>• memorial<br>• login<br>• dashboard<br><br>Only HEIC noise on upload is expected. |
| Production response headers and CDN behavior | SEC-02, SEC-04 | Live Vercel edge | After the deploy, probe headers on a page and on a thumbnail. Expect:<br>• `public, max-age=300`<br>• no `immutable`<br>• security headers present<br>• the HSTS default present |
| Google tokens no longer stored | AUTHZ-08 | Needs a real Google OAuth round trip | One real Google sign-in. Then a SELECT on the token columns should show NULLs. Preview oAuthProxy sign-in still works. |
| DB rate limit trips on a real IP | AUTHZ-08 | Needs the Vercel edge and `x-forwarded-for` (A1) | A 4th rapid sign-in attempt returns 429, and the `rateLimit` row key is a real IP. |
| Vercel cache purge, then thumbnails at 800px | SEC-02 (D-12) | Owner dashboard action | Owner purges in the dashboard; Claude verifies the dimensions and headers. |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
