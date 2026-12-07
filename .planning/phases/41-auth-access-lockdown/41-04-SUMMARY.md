---
phase: 41-auth-access-lockdown
plan: 04
subsystem: auth
tags: [roles, sessions, invites, members-ui, action-result]

requires:
  - "41-01: cookieCache removed (deleted session rows take effect next request), prismaMock inviteToken/user extensions"
  - "41-02: action-result.ts (ActionResult, actionOk, actionError, actionErrorMessage, INVITE_EMAIL_ERROR)"
provides:
  - "src/lib/session.ts: requireSession rejects banned users (session rows deleted, redirect /login?reason=banned); requireRole inherits it"
  - "src/lib/schemas.ts: inviteFormSchema, InviteFormValues, memberRoleSchema"
  - "src/lib/dashboard-actions.ts: updateUserRole/banUser/unbanUser return ActionResult with NOT_FOUND / SELF_ACCOUNT_LOCKED / OWNER_ACCOUNT_LOCKED / INVALID_INPUT; role change + ban revoke sessions in one $transaction; createInvite returns ActionResult<{ token }>, email required + lower-cased, role always member"
  - "Members UI: email-required member-only invite form (TanStack Form + zod), no controls on owner/self rows, ban dialog sign-out copy, code-mapped toasts"
affects: [41-05, 41-06, members page, login ?reason=banned, Phase 44 AUTHZ-07 deleteInvite]

tech-stack:
  added: []
  patterns:
    - "checkManageableUser(actorId, userId) guard returns an ActionErrorCode or null before any member write"
    - "Session revocation co-located with the user write: $transaction([user.update, session.deleteMany({ where: { userId } })])"
    - "Client server-action call shape: try { result; if (!result.ok) toast.error(actionErrorMessage(result.error, FALLBACK)) } catch { toast.error(FALLBACK) } — err.message never rendered"

key-files:
  created:
    - src/__tests__/lib/session.test.ts
    - src/__tests__/components/member-actions.test.tsx
  modified:
    - src/__tests__/mocks/prisma.ts
    - src/lib/session.ts
    - src/lib/schemas.ts
    - src/lib/dashboard-actions.ts
    - src/__tests__/lib/dashboard-actions.test.ts
    - src/__tests__/lib/schemas.test.ts
    - src/app/(dashboard)/dashboard/members/invite-form.tsx
    - src/app/(dashboard)/dashboard/members/member-actions.tsx
    - src/app/(dashboard)/dashboard/members/columns.tsx
    - src/app/(dashboard)/dashboard/members/page.tsx

key-decisions:
  - "updateUserRole validates the role before any DB read (INVALID_INPUT short-circuits), then checks NOT_FOUND, then self, then owner"
  - "Every role change (not just demotion) revokes the target's sessions so the new role is read fresh on next sign-in"
  - "Invite email helper/error rendered below the one-row flex (items-end) so the Create Invite button stays aligned with the input"
  - "Invite form shows INVITE_EMAIL_ERROR only after blur or a submit attempt; submit stays disabled until the email parses"

patterns-established:
  - "Owner/self guard via checkManageableUser for any future member-management action"

requirements-completed: [AUTHZ-05, AUTHZ-06]

duration: 9min
completed: 2026-12-07
---

# Phase 41 Plan 04: Owner Member Management Hardening Summary

**Member/admin-only role changes with owner/self guards, atomic session revocation on ban/role change, banned rejection in requireSession, and email-bound member-only invites — all returning typed ActionResult codes rendered as UI-SPEC copy in the Members UI.**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-12-07T15:04:00Z
- **Completed:** 2026-12-07T15:13:00Z
- **Tasks:** 3
- **Files modified:** 12

## Accomplishments
- `requireSession` deletes a banned user's session rows and redirects to `/login?reason=banned`; `requireRole` inherits the check before its role test.
- `updateUserRole` accepts only `member`/`admin`; owner, self and unknown targets return `OWNER_ACCOUNT_LOCKED` / `SELF_ACCOUNT_LOCKED` / `NOT_FOUND` with no write; role change and ban run `user.update` + `session.deleteMany` in one `$transaction`.
- `createInvite` requires a valid email (`INVITE_EMAIL_INVALID` otherwise), stores it lower-cased with role `member` (any submitted role ignored), and returns `{ ok: true, token }`.
- Members UI: invite form on `useZodForm` + `inviteFormSchema` with required Email, "They'll join as a member." helper, no role select; MemberActions hidden on owner and acting-user rows; ban dialog says "They will be signed out immediately."; all failures shown via `actionErrorMessage` codes or fixed fallbacks.

## Task Commits

1. **Task 1: Banned rejection in requireSession + session mock** — `438c80d` (test, RED), `c3a8e7a` (feat, GREEN)
2. **Task 2: Validated role changes, owner/self guards, session revocation, email-required invites** — `7952634` (test, RED), `25ac7a2` (feat, GREEN)
3. **Task 3: Members UI** — `efc784c` (test, RED), `69918e0` (feat, GREEN)

## Files Created/Modified
- `src/lib/session.ts` — banned check + session row deletion in `requireSession`
- `src/lib/schemas.ts` — `inviteFormSchema` (trim + `z.email(INVITE_EMAIL_ERROR)`), `memberRoleSchema`
- `src/lib/dashboard-actions.ts` — `checkManageableUser`, ActionResult returns, transactional revocation, member-only invites
- `src/app/(dashboard)/dashboard/members/invite-form.tsx` — TanStack Form + zod, shadcn `Input`, no role choice
- `src/app/(dashboard)/dashboard/members/member-actions.tsx` — `isSelf` prop, code-mapped toasts, ban copy
- `src/app/(dashboard)/dashboard/members/columns.tsx` / `page.tsx` — `isSelf` computed from `session.user.id`
- `src/__tests__/mocks/prisma.ts` — `session.deleteMany`
- Tests: `session.test.ts` (11), `dashboard-actions.test.ts` (rewritten member/invite blocks), `schemas.test.ts` (+10), `member-actions.test.tsx` (14)

## Decisions Made
See key-decisions frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Test coverage] Added inviteFormSchema / memberRoleSchema cases to schemas.test.ts**
- **Found during:** Task 2
- **Issue:** The plan's file list had no direct test asserting that `""`/whitespace/invalid emails yield exactly `INVITE_EMAIL_ERROR` from the schema (the copy the form renders).
- **Fix:** Appended schema cases to the existing `src/__tests__/lib/schemas.test.ts`.
- **Committed in:** `7952634`

**2. [Rule 2 - Test coverage] Auth-enforcement test extended to banUser/unbanUser/createInvite**
- **Found during:** Task 2
- **Fix:** The existing `rejects` case now covers all four owner-only member actions and asserts no `$transaction`/`session.deleteMany`/`inviteToken.create`.
- **Committed in:** `7952634`

**3. [Layout] Invite helper/error placed below the `flex items-end gap-4` row instead of inside the email block**
- **Found during:** Task 3
- **Issue:** Helper text inside the `flex-1` block with `items-end` would bottom-align the button with the helper line, not the input.
- **Fix:** Row holds input + button; helper/error render directly beneath (still under the field, `text-xs text-text-dim` / `text-xs text-destructive`).
- **Committed in:** `69918e0`

**4. [Test harness] Radix Select stubbed in member-actions.test.tsx**
- Radix Select's portal/pointer handling is not drivable in happy-dom; a minimal context-based stub keeps options and `onValueChange` observable. AlertDialog uses the real component.

---

**Total deviations:** 4 (2 Rule 2 test additions, 1 layout placement, 1 test-harness choice)
**Impact on plan:** No scope creep; behavior matches plan and UI-SPEC.

## Issues Encountered
None.

## Verification
- `npx vitest run src/__tests__/lib/session.test.ts src/__tests__/lib/dashboard-actions.test.ts src/__tests__/components/member-actions.test.tsx src/__tests__/production-bugs.test.ts` — pass
- `npm test` — 26 files / 525 tests pass; `npm run lint` clean; `npm run typecheck` clean
- All task acceptance greps re-run and pass.

## TDD Gate Compliance
RED (`test(41-04)`) commits precede GREEN (`feat(41-04)`) commits for all three tasks; each RED run was confirmed failing (4, 24 and 11 failures respectively) before implementation was committed.

## User Setup Required
None.

## Next Phase Readiness
- `/login?reason=banned` is emitted by `requireSession`; 41-03 already renders the banned alert for it.
- `deleteInvite` still throws/returns void (unchanged by design; Phase 44 AUTHZ-07).

## Self-Check: PASSED

## Review Fixes

One finding from independent review was checked against the code. It was real: a failing test confirmed it (banned session on an unpublished photo returned 200).

### Fixed

1. **The unpublished-photo route accepted a banned user's leftover session** (minor, `a160d48`). `GET /api/images/[...path]` checked only that a session existed. A banned user whose session predates the ban-deletes-sessions change, or was created while the ban transaction was committing, could keep fetching unpublished photos without ever hitting `requireSession`. `src/lib/session.ts` now exports `isBannedSession()` and `getActiveSession()`. `getActiveSession()` returns null for no session or a banned user and deletes the banned user's session rows, using the same revocation as `requireSession`. The images route uses it, so a banned session gets 401 and its rows are removed on first use (D-14/D-15). Tests: new `src/__tests__/api/images-auth.test.ts` covers no session (401), banned (401, rows deleted, R2 not called), banned false/null/undefined (200), and published (session never consulted). `session.test.ts` adds `getActiveSession` and `isBannedSession` cases. `/api/photos` POST is unchanged here: 41-05 Task 1 owns its banned check (403 `PERMISSION_DENIED_MESSAGE`) and can use `isBannedSession`.

### Rejected

None.

### Gate after fixes

`npm test` (27 files, 540 tests), `npm run lint`, and `npm run typecheck` all pass.
