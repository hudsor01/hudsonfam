---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 11
subsystem: auth
tags: [release, pr-b, preview, uat, claude-in-chrome, checkpoint]
requires: [42-10]
provides: [PR B open with green checks, preview D-09 member UAT, owner go for 42-12]
affects: [42-12]
key-files:
  created: [.planning/phases/42-security-dependency-upgrades-package-hygiene/42-11-SUMMARY.md]
  modified: []
decisions:
  - "42-11: <owner>+uat-a's password could not be recovered (no reset email until Phase 45; /admin/* disabled by D-12), so the owner chose to run the member check with the pending <owner>+uat-c invite. That also exercised invite sign-up on 1.7.29"
  - "42-11: owner gave the go to merge PR B"
status: complete
started: 2026-12-09T02:44:00Z
completed: 2026-12-09T22:02:30Z
---

# Phase 42 Plan 11: PR B release part 1 (preview + member UAT) Summary

PR B (#29) was opened with green CI and Vercel. The preview passed the D-13 probes and the member sign-in, role, and ban checks on Better Auth 1.7.29. The owner gave the go to merge.

## Task 1: PR B

- PR: #29, https://github.com/hudsor01/hudsonfam/pull/29, `phase/42b-better-auth-1-7` into `main`, opened 2026-12-09T02:50:21Z.
- Head SHA: `60f4d61` (after the 42-09 post-review fixes 4d636c0 and 60f4d61).
- Manifest delta (`9363619:package.json` against `60f4d61:package.json`), and nothing else:
  - `dependencies.better-auth` 1.6.12 -> 1.7.29
  - `dependencies.zod` ^4.4.3 -> ^4.6.7
  - `resolutions` `{"kysely":"0.28.17"}` -> removed. No overrides remain; kysely resolves to 0.28.17 naturally.
- Files (`git diff --name-only 9363619...60f4d61`):
  - Source: package.json, bun.lock, src/lib/auth.ts, src/lib/auth-hooks.ts, src/lib/auth-origins.ts.
  - Tests: src/__tests__/lib/auth-oauth-proxy.test.ts, auth-origins.test.ts, package-hygiene.test.ts, page-titles.test.ts.
  - Title fix (owner-approved for PR B in 42-08): src/app/(public)/photos/[album]/page.tsx, my-menu/page.tsx, recipes/page.tsx.
  - Docs: `.planning/` (ROADMAP, STATE, 42-08/09/10 summaries, deferred-items).
  - Forbidden files (.gitignore, CLAUDE.md, AGENTS.md, pnpm files): 0.
- Checks: CI run 48216246657 (`lint · typecheck · test`) success; Vercel success.
- Preview deployments of `60f4d61`, both built from the same commit:
  - `hudsonfam-domltonva-hudson-dev.vercel.app` (branch phase/42b-better-auth-1-7)
  - `hudsonfam-piz80oaxz-hudson-dev.vercel.app` (branch milestone/v7.0-hardening; the GitHub deployment record, used for the UAT)
- Build logs (`vercel inspect --logs`, both deployments) contain `bun install v1.3.14 (0d9b296a)`. `SCHEMA_MISMATCH` and `corepack`: 0 matches in each.
- Milestone branch: pushed to `60f4d61` (fast-forward). The piz80oaxz deployment cloned it at that commit.

## Task 2: Preview checks and D-09 UAT

Preview probes (piz80oaxz, anonymous):

| Probe | Result |
|---|---|
| /api/auth/oauth-proxy-callback | 404 (D-13) |
| /api/auth/callback/google/oauth-proxy | 400 (route enabled on previews; refused without state) |
| /api/auth/get-session | 200, no SCHEMA_MISMATCH |
| /api/auth/ok | 200 |
| /api/auth/sign-in/email with an unknown account | 401 INVALID_EMAIL_OR_PASSWORD (origin accepted, endpoint healthy) |

Deviation: the owner did not have <owner>+uat-a's password. Password reset sends no email until Phase 45, and `/admin/set-user-password` is disabled for every caller (D-12). The owner chose to use the Phase 41 pending invite for <owner>+uat-c instead. Claude filled in the name and the invite-locked email. The owner typed the password.

| # | Check | Result |
|---|---|---|
| 1 | Legacy /api/auth/oauth-proxy-callback on the preview | 404 |
| 2 | /api/auth/get-session on the preview | 200 (no 5xx) |
| 3 | Unban <owner>+uat-a on production /dashboard/members | banned=false, banReason null, 0 sessions (SELECT) |
| 4 | Email sign-up via invite on the preview (<owner>+uat-c) | Landed on /dashboard. DB: role member, invite usedAt set, usedById = the new user |
| 5 | Member session on the preview | get-session role member; 1 session row (SELECT) |
| 6 | Member sidebar on the preview | Overview, Photos only |
| 7 | /dashboard/members and /dashboard/memorial as member | Streamed redirect to `/`. The body has no member list, invite token or owner data, and only the member's own email (nav). |
| 8 | Ban <owner>+uat-c on production | banned=true, 0 sessions (SELECT) |
| 9 | Reload the preview /dashboard after the ban | Redirected to /login |
| 10 | Re-ban <owner>+uat-a on production | banned=true, 0 sessions (SELECT) |
| 11 | Console errors (preview and production tabs) | None |

- Before the unban, an attempt to sign in as <owner>+uat-a on production showed the branded "access removed" alert. That confirms the 1.6 ban block.
- Preview Google sign-in was not attempted (D-03). It ran in 42-12 after production moved to 1.7.
- Final state: <owner>+uat-a and <owner>+uat-c both banned with 0 sessions; the owner is unaffected. The Phase 41 "+uat-c invite expires 12/14" cleanup item is consumed: the invite is used and the account is banned.
- email_verified is false for the email sign-up. That is expected: there is no verification email until Phase 45.
- Claude ran only SELECT statements.

Owner checkpoint: "go".
