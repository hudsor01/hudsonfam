---
phase: 44-http-hardening-exposure
plan: 15
subsystem: release
tags: [release, merge, production, probes]
requires: [44-14]
provides: ["Phase 44 live in production, verified read-only"]
affects: [44-16]
metrics:
  tasks: 2
---

# Phase 44 Plan 15: Merge, production deploy, probes — Summary

## Task 1: Owner go

Before asking the owner, Claude pushed two `.planning/`-only commits (the 44-13 and 44-14 summaries and the UAT doc) to the PR ref as a fast-forward, 300e447 → 8ccb978. Checks were green again on 8ccb978: CI `lint · typecheck · test` passed in 55s (run 49030027155), and Vercel passed.

Owner go: "go"

## Task 2: Merge, deploy, probe, catch-up

### Merge

The first attempt used a mistyped full SHA (`8ccb978e0c…`), so `--match-head-commit` refused it with "Head branch was modified". Nothing merged. Claude re-read the head SHA from `gh pr view`, confirmed it equalled the local HEAD, and merged with that.

- Command: `gh pr merge 32 --merge --match-head-commit 8ccb97878bf88b8f8f15d09285fed9a9f9d6f511`
- PR #32 state: MERGED
- Merge commit: `cff1a5979b676ecd691fe5c96997cd51530a1c87`

### Deployment

Production deployment 8502617789 for `cff1a59` reached state `success`. Production booted, so env validation passed in the Production scope.

### Probes

All probes were read-only, sent to https://www.thehudsonfam.com with no cookies.

| Probe | Result |
|-------|--------|
| `GET /` | 200. nosniff, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, Permissions-Policy, CSP `frame-ancestors 'none'`, the Report-Only CSP, `strict-transport-security: max-age=63072000` (Vercel default). No `x-robots-tag` |
| Published thumbnail `a7421376-…?size=thumbnail`, 1st | 200 `image/webp`, `cache-control: public, max-age=300` (no `immutable`), `x-vercel-cache: MISS`. No `x-robots-tag` |
| Same, 2nd | 200, `public, max-age=300`, `x-vercel-cache: HIT`, age 6 |
| `GET /api/images/does-not-exist` | 404, `cache-control: no-store` |
| `/robots.txt` | `Allow: /`, `Allow: /api/images/`, `Disallow: /dashboard`, `/admin`, `/api/`, `/api/images/placeholder/`; Sitemap line present |
| `/login` | `<meta name="robots" content="noindex, nofollow"/>` |
| `/photos` | No robots meta. Title "Photos \| The Hudson Family" |
| `/images/recipes/_inbox/IMG_2716.jpeg` | 404 |
| `POST /api/photos` (no session) | 401 |

The preview-only `x-robots-tag: noindex` seen in 44-14 does not appear on production. This closes that follow-up.

### Branch catch-up

- `git fetch origin`, then `git merge --ff-only origin/main`: phase branch fast-forwarded 8ccb978 → cff1a59. No branch switch, no stash.
- `git branch -f milestone/v7.0-hardening origin/main`. The upstream was set back to `origin/milestone/v7.0-hardening`, because `branch -f` had set it to `origin/main`.
- `origin/milestone/v7.0-hardening` (c5625ed) is an ancestor of the local milestone ref, so the push would be a fast-forward. The push is pending the owner's go.
- Working tree: only the owner's ` M .gitignore`, ` M CLAUDE.md` and ` M package.json`.

## Self-Check: PASSED
