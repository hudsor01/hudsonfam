---
phase: 47
slug: correctness-data-integrity
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-14
---

# Phase 47 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 47-RESEARCH.md "Validation Architecture".

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1.2 + happy-dom + Testing Library + MSW 3 |
| **Config file** | `vitest.config.mts`; global mocks in `src/__tests__/setup.ts` |
| **Quick run command** | `bun run test <changed test files>` |
| **Full suite command** | `bun run test && bun run typecheck && bun run lint` (+ `bun run build` at plan end) |
| **Estimated runtime** | ~5 seconds (tests), ~60 seconds with build |

---

## Sampling Rate

- **After every task commit:** Run the quick command for the task's test files
- **After every plan wave:** Run the full suite command
- **Before `/gsd:verify-work`:** Full suite + `bun run build` green; local Docker migration rehearsal green
- **Max feedback latency:** 10 seconds (tests)

---

## Per-Task Verification Map

Filled by the planner per task. Requirement → test map:

| Requirement | Test Type | Automated Command | File Exists | Status |
|-------------|-----------|-------------------|-------------|--------|
| DATA-01 | unit/component | `bun run test src/__tests__/lib/collection-actions.test.ts src/__tests__/components/sortable-photo-grid.test.tsx src/__tests__/api/photos-upload-atomic.test.ts` | ✅ extend | ⬜ pending |
| DATA-02 | unit/component | `bun run test src/__tests__/lib/dashboard-photos-page.test.tsx` | ❌ W0 | ⬜ pending |
| DATA-03 | unit/component | `bun run test src/__tests__/lib/slug.test.ts src/__tests__/components/collection-form.test.tsx src/__tests__/lib/collection-actions.test.ts` | slug ❌ W0 | ⬜ pending |
| DATA-04 | static + local rehearsal | `bun run test src/__tests__/lib/schema-integrity.test.ts` + `prisma migrate diff --exit-code` (local Docker PG18) | ❌ W0 | ⬜ pending |
| DATA-05 | static + local rehearsal | `bun run test src/__tests__/lib/schema-integrity.test.ts` (second apply inserts 0 rows on Docker) | ❌ W0 | ⬜ pending |
| DATA-06 | unit/static | `bun run test src/__tests__/lib/dashboard-actions.test.ts src/__tests__/lib/trash-actions.test.ts src/__tests__/api/cron-purge-trash.test.ts src/__tests__/api/images-auth.test.ts src/__tests__/lib/soft-delete-filters.test.ts src/__tests__/lib/backup-workflow.test.ts` | partly ❌ W0 | ⬜ pending |
| DATA-07 | unit/static | `bun run test src/__tests__/lib/robots-sitemap.test.ts src/__tests__/prod-readiness.test.ts src/__tests__/lib/site-url.test.ts src/__tests__/lib/auth-origins.test.ts` | site-url ❌ W0 | ⬜ pending |
| DATA-08 | unit/static + build | `bun run test src/__tests__/lib/cache-tags.test.ts src/__tests__/lib/prisma-pool.test.ts` + `bun run build` | ❌ W0 | ⬜ pending |
| DATA-09 | static | `bun run test src/__tests__/lib/scripts-guard.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/mocks/prisma.ts` — `photo.updateMany/deleteMany/aggregate`, `collectionPhoto.aggregate`, `$transaction` (callback + array)
- [ ] New test files: `slug`, `trash-actions`, `soft-delete-filters`, `schema-integrity`, `cache-tags`, `site-url`, `scripts-guard`, `backup-workflow`, `prisma-pool`, `dashboard-photos-page`, `api/cron-purge-trash`
- [ ] Tests that mock `next/cache` wholesale gain `updateTag`/`revalidateTag` stubs
- [ ] Framework install: none (Vitest present)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Each migration applied to production | DATA-04/05/06 | Owner-confirmed step (D-16) | Owner go per migration; `prisma migrate deploy`; post-apply SELECT checks |
| Restore rehearsal recorded | DATA-06 | Needs Neon, R2, owner-created secrets | Runbook procedure on a throwaway Neon branch + scratch R2 prefix; record result in `docs/` |
| First nightly backup run | DATA-06 | GitHub schedule + owner secrets | Trigger `workflow_dispatch`; confirm dump + R2 copy in backup bucket |
| First cron purge run | DATA-06 | Vercel Cron Jobs log | Check Vercel Cron log after deploy |
| Cache invalidation + Trash UI on preview | DATA-06/08 | Cross-instance cache behavior | Delete/restore a test photo on preview; public pages update |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
