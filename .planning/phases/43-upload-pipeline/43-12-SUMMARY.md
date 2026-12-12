---
phase: 43-upload-pipeline
plan: 12
status: complete
---

# 43-12 SUMMARY: merge PR #31 and verify production

## Task 1: owner go

Presented before the reply:
- PR #31, head 1be5e179081aa0e7199b6d6459a2ce2ba4902ba8 (the commits after code head 4b53f8e touch `.planning/` only)
- Checks green: CI "lint · typecheck · test" pass, Vercel pass
- HUMAN-UAT verdict "passed"
- Migration applied in 43-06

Owner go: "go"

## Task 2: merge, deploy, probes, milestone

- **Merge:** `gh pr merge 31 --merge --match-head-commit 1be5e179081aa0e7199b6d6459a2ce2ba4902ba8`, merge commit c5625eddc77d856756ebb0e64984eb7c6eead7df. State MERGED.
- **Production deployment:** 8480201975 for c5625ed, state `success`.
- **Probes** (read-only, no sign-in, against www.thehudsonfam.com):
  - `POST /api/photos`: **401** `application/json`.
  - `GET /dashboard/photos/upload`: **200** carrying a streamed redirect to `/login`. The body holds `NEXT_REDIRECT;replace;/login;307` plus `<meta http-equiv="refresh" content="1;url=/login">`, and no upload UI ("Upload Photos" or a file input) is rendered.
    - Why 200 and not the planned 307: since the Cache Components change, the dashboard layout runs `requireRole` inside a `<Suspense>` boundary, so the auth redirect arrives in the stream after the 200 status line.
    - This predates Phase 43; this phase did not change it. Protected content is never served, but the plan's "307" expectation was wrong for the current architecture.
  - `GET /api/images/a7421376-…?size=thumbnail`: **200** `image/webp`.
- **Milestone catch-up:** the fast-forward command (`git fetch origin && git merge --ff-only origin/main && git branch -f milestone/v7.0-hardening origin/main`) was **denied by the permission check** when Claude ran it. Per the standing rule it was not retried, and the owner was asked to run it. Its result goes below.
- **iPhone step:** step 10 ran on the preview in 43-11, so no production repeat was needed.
- **Milestone catch-up, run by the owner:** `git fetch origin && git merge --ff-only origin/main && git branch -f milestone/v7.0-hardening origin/main`.
  - The phase branch fast-forwarded 1be5e17..c5625ed.
  - HEAD, origin/main and milestone/v7.0-hardening all equal c5625eddc77d856756ebb0e64984eb7c6eead7df.
  - The remote `origin/milestone/v7.0-hardening` (38d3442) has no commits outside main, so a push would fast-forward.
  - Side effect: `git branch -f` set the local milestone branch to track origin/main. It is harmless under push.default=simple.
- **Milestone push:** pending the owner's go (see below).
- **Owner files:** `.gitignore`, `CLAUDE.md` and `package.json` are still modified and untouched.
