---
phase: 41
slug: auth-access-lockdown
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-06
---

# Phase 41 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `41-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (happy-dom, globals) + Testing Library + MSW |
| **Config file** | `vitest.config.ts` (setup `src/__tests__/setup.ts`) |
| **Quick run command** | `npx vitest run <touched test files>` (e.g. `src/__tests__/lib/auth-hooks.test.ts src/__tests__/lib/collection-actions.test.ts src/__tests__/lib/dashboard-actions.test.ts`) |
| **Full suite command** | `npm test && npm run lint && npm run typecheck` |
| **Estimated runtime** | ~5 seconds (suite ran in ~1.2s at audit; lint + typecheck add a few seconds) |

---

## Sampling Rate

- **After every task commit:** Run the quick command over the test files the task touched
- **After every plan wave:** Run the full suite command
- **Before `/gsd:verify-work`:** Full suite green and Vercel preview build green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

Task IDs are assigned by the planner. Each requirement row below must map to at least one task whose `<automated>` verify runs the listed command.

| Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| AUTHZ-01 | Open signup (Elevation) | No cookie, unknown, expired or used token → `APIError` with a space-free code. `ctx` null fails closed. `/sign-up/email` without a cookie is rejected in `hooks.before` before the existence check | unit | `npx vitest run src/__tests__/lib/auth-hooks.test.ts` | ❌ W0 | ⬜ pending |
| AUTHZ-02 | Invite replay/race (Tampering) | Single-statement conditional `updateMany` claim, where count 0 → `INVITE_USED`. Email mismatch is rejected before the claim. Role is forced to `member`. The after hook sets `usedById` | unit | `npx vitest run src/__tests__/lib/auth-hooks.test.ts` | ❌ W0 | ⬜ pending |
| AUTHZ-03 | Admin-plugin escalation (Elevation) | Any `/admin/*` path throws FORBIDDEN; non-admin auth paths pass | unit (+ optional memory-adapter integration) | `npx vitest run src/__tests__/lib/auth-hooks.test.ts` | ❌ W0 | ⬜ pending |
| AUTHZ-04 | IDOR on collections/photos (Elevation) | Surface mutations are owner-only. Members change only their own photos and albums they created. Null `createdById` counts as the owner's. FEATURED_MAX is enforced in actions and on upload. Upload rejects before `processImage` | unit + route + component | `npx vitest run src/__tests__/lib/collection-actions.test.ts src/__tests__/api/photos-upload-authz.test.ts src/__tests__/components/photo-actions.test.tsx` | partial (actions exists) | ⬜ pending |
| AUTHZ-05 | Role tampering (Elevation) | `updateUserRole` accepts only member/admin and rejects owner, bogus roles, an owner target, and self | unit | `npx vitest run src/__tests__/lib/dashboard-actions.test.ts` | ✅ extend | ⬜ pending |
| AUTHZ-06 | Stale session after ban (Elevation) | Ban/demote runs `session.deleteMany` in a `$transaction`. `requireSession` on a banned user → deletes rows, redirects `/login?reason=banned`. No `cookieCache` in `auth.ts` | unit | `npx vitest run src/__tests__/lib/session.test.ts src/__tests__/lib/dashboard-actions.test.ts` | ❌ W0 (session.test.ts) | ⬜ pending |
| SEC-01 | Reflected SVG XSS (Tampering) | A `<script>` id is never echoed. Response has `nosniff` and `default-src 'none'; style-src 'unsafe-inline'; sandbox` | unit (route) | `npx vitest run src/__tests__/api/placeholder-svg.test.ts` | ❌ W0 | ⬜ pending |
| D-02/D-03/D-10/D-13 | Info disclosure / tampering | The invite action sets an httpOnly, lax, `/api/auth`-scoped cookie with maxAge ≤3600 only for valid invites. `createInvite` requires an email and always grants member. Error codes map to the UI-SPEC copy, with unknown codes → generic | unit / component | `npx vitest run src/__tests__/lib/invite.test.ts src/__tests__/components/auth-errors.test.tsx src/__tests__/lib/dashboard-actions.test.ts` | ❌ W0 | ⬜ pending |
| D-16 | Unverified owner claim (Elevation) | OWNER_EMAIL bypasses the invite only when `emailVerified === true`. Promotion hooks require `emailVerified` | unit | `npx vitest run src/__tests__/lib/auth-hooks.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/auth-hooks.test.ts`: invite gate, admin-path block, owner bypass (hooks called directly with fake ctx; never import `@/lib/auth`)
- [ ] `src/__tests__/lib/session.test.ts`: banned redirect + session deletion (mock `@/lib/auth`, `next/headers`, `next/navigation`)
- [ ] `src/__tests__/api/photos-upload-authz.test.ts`: mock `@/lib/auth`, `@/lib/images`
- [ ] `src/__tests__/api/placeholder-svg.test.ts`
- [ ] `src/__tests__/components/photo-actions.test.tsx`, `src/__tests__/components/auth-errors.test.tsx`
- [ ] `src/__tests__/lib/invite.test.ts`
- [ ] Extend `src/__tests__/mocks/prisma.ts` with `inviteToken.updateMany`, `session.deleteMany`
- No framework install needed

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Google sign-up round trip with the invite cookie; a refused Google user lands on the branded `/login` | AUTHZ-01, D-17 | Real OAuth redirect plus a browser cookie jar | On a Vercel preview: create an invite, open `/signup?token=…`, Continue with Google using a matching account → account created as member. Repeat with no invite via `/login` → branded invite-only alert |
| `Collection.createdById` migration applied | D-08 | Owner-confirmed migration; never auto-applied | Owner reviews `migration.sql`, runs `npx prisma migrate deploy` against Neon, then verifies existing albums are backfilled to the owner id |
| Post-deploy production user audit | D-01 | Production data check | Read-only query: users = owner + any users invited during the phase; report anything unexpected to the owner |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
