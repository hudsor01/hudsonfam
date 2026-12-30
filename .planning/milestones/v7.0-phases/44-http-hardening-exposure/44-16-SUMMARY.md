---
phase: 44-http-hardening-exposure
plan: 16
subsystem: ops
tags: [post-merge, oauth-tokens, cdn-purge]
requires: [44-15]
provides: ["D-14 and D-12 closed in production"]
affects: []
key-files:
  created: []
  modified: [.planning/STATE.md]
metrics:
  tasks: 3
---

# Phase 44 Plan 16: Token clear, CDN purge, owner to-do — Summary

## Task 1: Stored Google tokens

Production deployment 8502617789 (merge `cff1a59`) succeeded in 44-15, so the hooks that strip tokens are live.

Tokens before: 0. A read-only count of Google `account` rows with any non-NULL token or expiry returned 0. There is 1 Google row in total.

Owner tokens: no UPDATE was needed and none was run. The only Google account row was rewritten through the new `account.update.before` hook during the 44-14 UAT sign-in, which cleared every token column (see 44-HUMAN-UAT step 6). Claude sent no write.

## Task 2: Vercel CDN purge

Owner purge: "im on the caches page, do the rest for me".

The owner opened Vercel → hudsonfam → CDN → Caches and asked Claude to finish the purge, which Claude did in the owner's Chrome. The current dashboard differs from the RESEARCH steps: there is no "Cache Tag `*`". The options were Cache Tag, Source Image and All content. Claude chose:

- Content: **All content**.
- Cache layer: **CDN, ISR, and Image Cache**. The Runtime and Data caches were left alone.

The **Purge** confirm dialog read "Delete All CDN + ISR + Image Cache". Vercel then reported "CDN cache deleted" and "This project was last purged Just now".

## Task 3: Verification

Tokens after: 0 (a read-only count of Google rows still holding a token or expiry).

Thumbnails were fetched from production after the purge, with no cookies. Width was measured with `sips -g pixelWidth`.

| Photo id | Original width | Expected | Thumbnail width | cache-control | x-vercel-cache |
|----------|----------------|----------|-----------------|---------------|----------------|
| f77dbd54-1b1d-4c8f-9d11-16eb1b6a0def | 1080 | 800 | 800 | `public, max-age=300` | MISS |
| 70233841-5c7f-4321-a8e4-0684bbea729e | 800 | 800 | 800 | `public, max-age=300` | MISS |
| 7a6c4975-ae4c-4d81-b294-471d3a7e85e8 | 800 | 800 | 800 | `public, max-age=300` | MISS |

No response carries `immutable`. Every first fetch after the purge was a MISS, which confirms the CDN served fresh copies.

## Residual (accepted, D-12)

Browsers that cached thumbnails under the old one-year `immutable` header keep those copies until they expire. The server cannot purge them.

## Owner to-do (CLAUDE.md; Claude does not edit it)

1. Remove the `src/proxy.ts` dormant CSP note and the proxy bullets in the FUTURE-02 block. The file was deleted in 44-07, and the headers now live in `next.config.ts` `headers()`.
2. Update the Photo Upload Pipeline section: 800px thumbnails, originals under `originals/unassigned/`, browser-side resize, single decode.
3. Note that the recipe inbox now lives in the gitignored `recipes-inbox/`. Commit the `/recipes-inbox/` `.gitignore` line whenever you choose.
4. Note that `bunfig.toml` preloads `scripts/bun-server-only-stub.ts` for Bun scripts.
5. Note that `src/instrumentation.ts` validates the required env vars at boot, and throws on production and preview.
6. Note that Better Auth rate limiting uses the `rateLimit` table.
7. Document the photo cache policy: published photos get 5 min in the browser and 55 min on the CDN; unpublished photos get `private, no-store`.

## STATE.md

Deferred Items:
- Closed the "old 400px thumbnails in caches" row.
- Added CSP enforcement and heic-to/csp.
- Added the accepted browser-cache residual.
- Added the two pre-existing quick tasks: the doubled collection-form error, and `priority` on the memorial page.
- Updated the milestone-ref push row (c5625ed → cff1a59, owner go pending).

The 44-14 run recorded no A1 failure, so there is no rate-limit IP gap row.

## Self-Check: PASSED
