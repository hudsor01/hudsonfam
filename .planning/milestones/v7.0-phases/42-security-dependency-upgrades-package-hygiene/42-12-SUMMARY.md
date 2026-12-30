---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 12
subsystem: auth
tags: [release, pr-b, production, oauth-proxy, checkpoint]
requires: [42-11]
provides: [DEPS-03 on production, preview Google hand-off verified on 1.7]
affects: []
key-files:
  created: [.planning/phases/42-security-dependency-upgrades-package-hygiene/42-12-SUMMARY.md]
  modified: []
decisions:
  - "42-12: PR B merged (merge commit 3935f67). Production Google sign-in and preview Google hand-off both pass on 1.7.29. No revert needed"
status: complete
started: 2026-12-09T22:02:30Z
completed: 2026-12-09T22:19:00Z
duration: 17min
---

# Phase 42 Plan 12: PR B release part 2 (merge, production, preview Google hand-off) Summary

PR B is on production. A fresh owner Google sign-in on production worked, and a Google sign-in on the PR B preview completed the 1.7 oAuthProxy hand-off through production. No revert was needed.

## Evidence

### Task 1: Merge, deploy, probes, milestone branch

- Head alignment: no local commits after the PR head `60f4d61` before the merge. `gh pr view 29` showed head 60f4d61, both checks SUCCESS, mergeStateStatus CLEAN.
- Merge: `gh pr merge 29 --merge --match-head-commit <head>`.
  - The first attempt passed a mistyped full SHA. GitHub refused it ("Head branch was modified"), so the guard held.
  - The retry used the real head `60f4d61e9a56ee821f677af1ac6ee0a7234a83b5` and merged.
  - Merge commit `3935f67`, state MERGED, 2026-12-09T22:03:08Z.
- Production deployment: id 8424207626, sha 3935f67 (equal to the merge SHA), state success. CI on main for 3935f67: success.
- Production probes (anonymous curl):

| Probe | Code |
|---|---|
| /api/auth/oauth-proxy-callback | 404 |
| /api/auth/callback/google/oauth-proxy | 404 |
| /api/auth/get-session | 200 |
| /login | 200 |
| /api/auth/ok | 200 |

- SEC-05 re-check on the new production build:
  - `/_next/image` returns 400 INVALID_IMAGE_OPTIMIZE_REQUEST for both a real photo and an external URL.
  - A nonexistent `/api/images/x` returns 404 "Bad status code from upstream image". Vercel's optimizer fetches the upstream before refusing, so nothing is optimized or served.
  - `/api/images/<id>?size=thumbnail` returns 200 image/webp.
- Milestone branch: present on origin at `60f4d61`. `git log HEAD..origin/main` shows only the merge commit 3935f67, and `git diff 60f4d61 origin/main` is empty (identical trees). The agent's `git merge --ff-only origin/main` was permission-denied by the harness. Handed to the owner (D-06 command below).

### Task 2: Owner Google sign-ins

Production:
- Baseline: the owner's latest session `createdAt` before the sign-in was 2026-12-09 01:05:03.739. A pre-existing owner session kept working across the deploy (1.7 reads 1.6 sessions; owner role, no console errors).
- The owner signed out, then signed in with Google on https://www.thehudsonfam.com/login.
- Landed on /dashboard with no console errors. New session `createdAt` 2026-12-09 22:05:14.553 is later than the baseline. The Google account row was updated at 22:05:14.539.

Preview (DEPS-03):
- Preview: `hudsonfam-piz80oaxz-hudson-dev.vercel.app`, deployment sha 60f4d61. It runs the same tree as merge commit 3935f67.
- The owner clicked Continue with Google on the preview /login. The sign-in went through production's /callback/google and came back to the preview's /callback/google/oauth-proxy.
- Landing: preview host, `/dashboard`, no `error=` parameter, no console errors.
- `fetch('/api/auth/get-session')`: 200, non-null session, role owner.
- Owner's latest session `createdAt` 2026-12-09 22:18:12.638, later than the production sign-in's 22:05:14.553.

Milestone branch (D-06), owner action: `git merge --ff-only origin/main && git push origin milestone/v7.0-hardening`. These summary commits come after 60f4d61, so after them the owner command is `git merge --no-edit origin/main && git push origin milestone/v7.0-hardening` (as after PR A).

### Task 3

No revert needed.
Preview Google hand-off: PASS

Claude ran only SELECT statements.
