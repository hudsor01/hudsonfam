---
phase: 41
slug: auth-access-lockdown
status: approved
nyquist_compliant: true
wave_0_complete: true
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

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 41-01-01 | 01 | 1 | AUTHZ-01, D-13 | Info disclosure | Error codes are space-free; code→copy map, unknown → generic; `classifyInvite` | unit (tdd) | `npx vitest run src/__tests__/lib/auth-errors.test.ts src/__tests__/lib/invite.test.ts` | ❌ W0 (created in task) | ⬜ pending |
| 41-01-02 | 01 | 1 | AUTHZ-01, AUTHZ-02, AUTHZ-03, D-16 | Open signup / replay / admin escalation / owner claim | Gate fails closed; atomic claim; email match before claim; role forced to member; `/admin/*` blocked; owner bypass only if verified | unit (tdd) | `npx vitest run src/__tests__/lib/auth-hooks.test.ts` | ❌ W0 (created in task) | ⬜ pending |
| 41-01-03 | 01 | 1 | AUTHZ-01, AUTHZ-03, AUTHZ-06 | Open signup / admin escalation / stale session | End-to-end 403s via memory adapter; no `cookieCache` | integration (tdd) | `npx vitest run src/__tests__/lib/auth-integration.test.ts src/__tests__/lib/auth-hooks.test.ts && npm run typecheck && npm run lint` | ❌ W0 (created in task) | ⬜ pending |
| 41-02-01 | 02 | 1 | AUTHZ-04, D-08, D-19 | IDOR / Info disclosure | Permission helpers; null `createdById` = owner; schema valid; `ActionResult` contract + code→UI-SPEC copy map, unknown/NOT_FOUND/INVALID_INPUT → fallback, raw code never returned | unit (tdd) | `npx prisma validate && npx prisma generate && npx vitest run src/__tests__/lib/permissions.test.ts src/__tests__/lib/action-result.test.ts && npm run typecheck` | ❌ W0 (created in task) | ⬜ pending |
| 41-02-02 | 02 | 1 | AUTHZ-04, D-19 | IDOR | Surface owner-only; ownership on every collection action; FEATURED_MAX; every collection action + `deletePhoto` returns codes (PERMISSION_DENIED, FEATURED_FULL, NOT_FOUND, INVALID_INPUT, TITLE_REQUIRED, COVER_NOT_IN_COLLECTION) instead of throwing; tests assert returned codes, requireRole failures still reject | unit (tdd) | `npx vitest run src/__tests__/lib/collection-actions.test.ts src/__tests__/lib/permissions.test.ts src/__tests__/lib/action-result.test.ts src/__tests__/lib/dashboard-actions.test.ts src/__tests__/production-bugs.test.ts && npm test && npm run lint && npm run typecheck` | ✅ extend | ⬜ pending |
| 41-03-01 | 03 | 2 | AUTHZ-01, AUTHZ-02, D-02 | Tampering | Cookie httpOnly/lax/`/api/auth`/maxAge ≤3600 only for valid invites; validate route drops role | unit (tdd) | `npx vitest run src/__tests__/lib/signup-actions.test.ts src/__tests__/api/invite-validate.test.ts` | ❌ W0 (created in task) | ⬜ pending |
| 41-03-02 | 03 | 2 | AUTHZ-01, AUTHZ-06, D-13, D-15 | Info disclosure | Branded refusal/banned alerts; no account enumeration | component (tdd) | `npx vitest run src/__tests__/components/auth-errors.test.tsx src/__tests__/lib/signup-actions.test.ts && npm test && npm run lint && npm run typecheck` | ❌ W0 (created in task) | ⬜ pending |
| 41-04-01 | 04 | 2 | AUTHZ-06 | Stale session | `requireSession` banned → delete rows + `/login?reason=banned` | unit (tdd) | `npx vitest run src/__tests__/lib/session.test.ts` | ❌ W0 (created in task) | ⬜ pending |
| 41-04-02 | 04 | 2 | AUTHZ-05, AUTHZ-06, D-03, D-10, D-19 | Role tampering / stale session | member/admin enum (INVALID_INPUT); owner/self target → OWNER_ACCOUNT_LOCKED / SELF_ACCOUNT_LOCKED; `$transaction` session revoke; invite email required (INVITE_EMAIL_INVALID), always member, `{ ok: true, token }`; no `throw new Error` in dashboard-actions | unit (tdd) | `npx vitest run src/__tests__/lib/dashboard-actions.test.ts src/__tests__/lib/session.test.ts src/__tests__/production-bugs.test.ts` | ✅ extend | ⬜ pending |
| 41-04-03 | 04 | 2 | AUTHZ-05, D-19 | Elevation (UI) / Info disclosure | Owner/self rows render no controls; invite form has no role; returned codes toast UI-SPEC copy, thrown errors toast fixed fallbacks (never `err.message`) | component (tdd) | `npx vitest run src/__tests__/components/member-actions.test.tsx && npm test && npm run lint && npm run typecheck` | ❌ W0 (created in task) | ⬜ pending |
| 41-05-01 | 05 | 2 | AUTHZ-04 | IDOR / orphaned R2 | Upload checks role, banned, surface, Featured cap (409), album ownership before `processImage` | route (tdd) | `npx vitest run src/__tests__/api/photos-upload-authz.test.ts src/__tests__/api/photos-published-default.test.ts` | ❌ W0 (created in task) | ⬜ pending |
| 41-05-02 | 05 | 2 | SEC-01 | Reflected XSS | Constant SVG; nosniff + sandbox CSP | route (tdd) | `npx vitest run src/__tests__/api/placeholder-svg.test.ts && npm test && npm run lint && npm run typecheck` | ❌ W0 (created in task) | ⬜ pending |
| 41-06-01 | 06 | 2 | AUTHZ-04, D-19 | Elevation (UI) / Info disclosure | `buildPhotoMenu` hides surfaces/delete per role; titles only; add/remove/delete read `ActionResult` (PERMISSION_DENIED / FEATURED_FULL copy, fallbacks otherwise). Rendered-menu assertions may be closed-state only under happy-dom: 41-06-SUMMARY.md MUST have a `## Test Limitations` section stating whether they ran or listing each dropped assertion + substitute coverage | component (tdd) | `npx vitest run src/__tests__/components/photo-actions.test.tsx && npm run typecheck` | ❌ W0 (created in task) | ⬜ pending |
| 41-06-02 | 06 | 2 | AUTHZ-04 | Elevation (UI) | Upload selector lists only permitted collections | suite | `npm test && npm run lint && npm run typecheck` | ✅ | ⬜ pending |
| 41-07-01 | 07 | 2 | AUTHZ-04, D-19 | Elevation (UI) / Info disclosure | `readOnly` grid; grid, library picker and Delete Collection read `ActionResult` (permission copy on PERMISSION_DENIED, fallbacks otherwise, optimistic revert on returned failure) | component (tdd) | `npx vitest run src/__tests__/components/sortable-photo-grid.test.tsx` | ❌ W0 (created in task) | ⬜ pending |
| 41-07-02 | 07 | 2 | AUTHZ-04, D-19 | IDOR | Album page surfaces owner-only; controls only when allowed; collection create/edit form shows returned-code copy (handleCreate/handleUpdate return `ActionResult`) | suite | `npm test && npm run lint && npm run typecheck` | ✅ | ⬜ pending |
| 41-08-01 | 08 | 3 | AUTHZ-04, D-08 | — | Owner applies migration (human) | manual + CLI | `npx prisma migrate status` | n/a | ⬜ pending |
| 41-08-02 | 08 | 3 | AUTHZ-04 | — | Backfill verified (SELECT); build gate; preview build green | suite + build | `npx prisma migrate status && npm test && npm run lint && npm run typecheck && npm run build` | n/a | ⬜ pending |
| 41-09-01 | 09 | 4 | AUTHZ-01..06, SEC-01, D-17 | All | Preview probes (403 on uninvited signup) + human Google invite round trip | manual + curl | `curl … /api/auth/sign-up/email … \| grep -q 403` | n/a | ⬜ pending |
| 41-09-02 | 09 | 4 | D-18 | Tampering / unreviewed deploy | Dedicated PR phase/41-auth-access-lockdown → main; diff excludes package.json/bun.lock/.gitignore; prod `_prisma_migrations` gate; CI green; owner merges (Claude never merges) | manual + CLI | `test "$(git diff --name-only origin/main...origin/phase/41-auth-access-lockdown \| grep -cE '^(package\.json\|bun\.lock\|\.gitignore)$')" = "0"` | n/a | ⬜ pending |
| 41-09-03 | 09 | 4 | D-01, D-18 | — | Production deployment SHA = PR merge SHA (success); milestone branch continues from main; read-only production user audit | manual + CLI | `test "$(gh api …/deployments?environment=Production&per_page=1 --jq '.[0].sha')" = "$(gh pr view phase/41-auth-access-lockdown --json mergeCommit --jq .mergeCommit.oid)"` | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/auth-hooks.test.ts`: invite gate, admin-path block, owner bypass (hooks called directly with fake ctx; never import `@/lib/auth`)
- [ ] `src/__tests__/lib/session.test.ts`: banned redirect + session deletion (mock `@/lib/auth`, `next/headers`, `next/navigation`)
- [ ] `src/__tests__/api/photos-upload-authz.test.ts`: mock `@/lib/auth`, `@/lib/images`
- [ ] `src/__tests__/api/placeholder-svg.test.ts`
- [ ] `src/__tests__/components/photo-actions.test.tsx`, `src/__tests__/components/auth-errors.test.tsx`
- [ ] `src/__tests__/lib/invite.test.ts`
- [ ] `src/__tests__/lib/action-result.test.ts`: D-19 code→copy map (41-02)
- [ ] `src/__tests__/components/member-actions.test.tsx`, `src/__tests__/components/sortable-photo-grid.test.tsx`: result-code toasts
- [ ] Extend `src/__tests__/mocks/prisma.ts` with `inviteToken.updateMany`, `session.deleteMany`
- No framework install needed

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Google sign-up round trip with the invite cookie; a refused Google user lands on the branded `/login` | AUTHZ-01, D-17 | Real OAuth redirect plus a browser cookie jar | On a Vercel preview: create an invite, open `/signup?token=…`, Continue with Google using a matching account → account created as member. Repeat with no invite via `/login` → branded invite-only alert |
| `Collection.createdById` migration applied | D-08 | Owner-confirmed migration; never auto-applied | Owner reviews `migration.sql`, runs `npx prisma migrate deploy` against Neon, then verifies existing albums are backfilled to the owner id |
| Phase 41 production PR merge | D-18 | Owner-only merge gate | Claude opens PR phase/41-auth-access-lockdown → main after D-17 passes (diff gate + prod migration gate + green CI); owner reviews and merges with a merge commit; package.json/.gitignore stay uncommitted |
| Post-deploy production user audit | D-01 | Production data check | Right after the D-18 production deploy (deployment SHA = merge SHA): read-only query, users = owner + any users invited during the phase; report anything unexpected to the owner |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-06
