---
phase: 41
plan: 09
subsystem: release / UAT
tags: [uat, production, checkpoint, d-01, d-17, d-18, d-20]
requirements-completed: [AUTHZ-01, AUTHZ-02, AUTHZ-03, AUTHZ-04, AUTHZ-05, AUTHZ-06, SEC-01]
completed: 2026-12-07
---

# Phase 41 Plan 09: Preview probes, production PR, production UAT + D-01 audit Summary

Phase 41 shipped to production through PR #27 (merge commit `bf2a3cf`), and all 10 signed-in checks passed on https://www.thehudsonfam.com against the production Neon database.

## Deviation from plan: UAT moved from preview to production (D-20)

Signed-in UAT could not run on the preview. The owner account is Google-only, and preview Google sign-in goes through the oAuthProxy hand-off, which needs the D-20 code in production first. The owner chose "Probe preview, then ship": signed-out probes on the preview, then the signed-in checklist on production right after merge, with revert as the rollback.

## Task 1: Preview probes (signed out)

Preview `hudsonfam-git-milestone-v70-hardening-hudson-dev.vercel.app` (Vercel SSO passed via the owner's Chrome):

| Probe | Result |
|---|---|
| `POST /api/auth/sign-up/email` with no invite | 403 `INVITE_REQUIRED`, no user created |
| `GET /api/auth/admin/list-users` | 403 `ADMIN_ENDPOINTS_DISABLED` |
| `GET /api/images/placeholder/<script…>` | `nosniff` and `default-src 'none'; style-src 'unsafe-inline'; sandbox`, no markup echoed |
| `/signup` (no token), `/login?error=INVITE_REQUIRED`, `/login?reason=banned` | Branded copy shown |

## Work added in the PR before merge (owner requests)

- **Google button** (`src/app/(auth)/google-button.tsx`, shared by /login and /signup):
  - Was cream on cream; now uses card surface, theme border and `shadow-subtle`.
  - Logo colors come from `--color-google-*` tokens.
  - `cn()` knows the theme shadows (`src/lib/utils.ts`).
- **Theme base layer** (`globals.css`):
  - Borders default to `--border`; outlines default to a full-strength `--ring` (≥3:1).
  - `body` gets the theme background and text; `::selection` uses `primary/20`; buttons get the pointer cursor.
  - The Tailwind shadow scale is aliased to the warm theme shadows.
  - This fixed the dark-brown currentColor borders on outline buttons, popovers, dialogs, the sidebar and sheets.
- **Raw colors replaced with theme tokens:** text-white, bg-black scrims, bg-white thumbs, the dark sonner theme, dead `ring-offset-bg`, the invalid sidebar `hsl()` shadow, and the favicon colors.
- **Gradients removed everywhere** (logo tiles, 404/memorial icon circles). A `no-gradients` test enforces it.
- **Alert:** the destructive variant now uses `bg-destructive/10 border-destructive/25 text-destructive`.
- **New tests:** `theme-globals`, `no-raw-colors`, `no-gradients`, `alert`, `sonner`, `utils-cn` and `google-button`. 680 tests pass; lint and typecheck are clean.

## Task 2: Production PR (D-18)

- PR #27 `phase/41-auth-access-lockdown` → `main`. The final head `5ee2539` had CI (lint · typecheck · test) and Vercel green, merge state CLEAN.
- `package.json`, `bun.lock` and `.gitignore` were not in the diff.
- The owner authorized Claude in chat to merge: `gh pr merge 27 --merge --match-head-commit 5ee2539…` → merge commit `bf2a3cf4bb16e44854540eb6f1225b5b77db5cbe`.
- Side effect: draft PR #26 (milestone → main) was auto-marked MERGED, because every milestone commit was now in main. The repo's `delete_branch_on_merge=true` then deleted `milestone/v7.0-hardening` and `phase/41-auth-access-lockdown`. Nothing was lost. The owner recreated the milestone branch at `bf2a3cf` with `git merge --ff-only origin/main && git push`. A new draft milestone PR opens with Phase 42's first commit. Recommended to the owner: turn off "Automatically delete head branches".

## Task 3: Production deploy, milestone continuation, UAT, D-01 audit

- **Production deployment** of `bf2a3cf`: `success` (https://hudsonfam-48phzogy7-hudson-dev.vercel.app).
- **Milestone branch:** fast-forwarded to `bf2a3cf`. No rebase and no force push.
- **Production signed-out probes:**
  - Apex 308 → www; `/login` 200.
  - `admin/list-users` 403 `ADMIN_ENDPOINTS_DISABLED`.
  - `oauth-proxy-callback` 404 (disabled in production).
  - Email sign-up with no invite 403 `INVITE_REQUIRED`.
  - Placeholder sends `nosniff` and the sandbox CSP.
- **Database identity check:** the owner's first production Google sign-in created a session in Neon `restless-glade-75250160` (branch `production`, the only branch). So production uses the audited and migrated database.

### Signed-in UAT on production

The owner has a single Google account, so the test member used email sign-up with the plus-address `<owner>+uat-a@…`. The invite gate is the same `user.create.before` hook for email and Google. Claude drove the owner's Chrome; the owner did the Google sign-ins and typed the test password.

| # | Check | Result |
|---|---|---|
| 1 | Owner Google sign-in | ✅ `/dashboard`; new session in production DB |
| 2 | Create invite | ✅ Email field only, no role choice, "They'll join as a member."; link generated, no email sent |
| 3 | Invited sign-up | ✅ Email prefilled and read-only; account created as `member`; invite marked used; lands on `/dashboard`. Email path; the Google path is covered by `auth-integration` / `auth-oauth-proxy` tests |
| 4 | Reuse invite | ✅ "This invite has already been used…", no form |
| 5 | Invite email mismatch | ⚪ Not reproducible in the UI: the email field is read-only, and the owner's only Google account already exists, so the create hook doesn't run. Covered by the integration tests |
| 6 | Uninvited Google account | ⚪ Needs a second Google account. Covered by the integration tests through the proxy. Refusal copy verified on the preview; uninvited email sign-up returns 403 on production |
| 7 | `/signup` with no token | ✅ Invite-only alert, no form, Sign in link |
| 8 | Member restrictions | ✅ All of these hold: <br>• No "Manage Featured" <br>• Photo menus on others' photos list only "View Full Size" (no Delete, Memorial or Featured) <br>• Owner album "Dad's Trips to Japan" has no inputs, drag handles or edit buttons <br>• Sidebar shows only Overview and Photos <br>• `/dashboard/members` shows no invite form or controls |
| 9 | Ban | ✅ Dialog says "They will be signed out immediately."; user `banned=true` with 0 sessions; signing in as the banned user shows "Your access to the family dashboard has been removed." |
| 10 | Owner row and role options | ✅ No controls on the owner row; role select offers only member and admin |

Owner replied "approved" after the run.

### D-01 production user audit (SELECT only)

| email | role | banned | sessions | classification |
|---|---|---|---|---|
| owner (OWNER_EMAIL) | owner | false | 4 | owner |
| <owner>+uat-a@… | member | true | 0 | invited (UAT test account) |

| invite email | used | expires |
|---|---|---|
| <owner>+uat-a@… | yes | 2026-12-14 |
| <owner>+uat-c@… | no (step 5 not runnable) | 2026-12-14 |

No UNEXPECTED accounts. Claude ran only SELECT statements and deleted nothing. Whether to keep or remove the banned UAT account and the unused invite is the owner's decision.
