---
phase: 47
slug: correctness-data-integrity
status: approved
nyquist_compliant: true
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

Task ID = `{plan}-{task}`. Test names are files under `src/__tests__/` (`lib/`, `components/`, `api/` or root). Every task has an `<automated>` verify in its plan.

| Task ID | Plan | Wave | Requirement | Threat Ref | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------|-------------------|-------------|--------|
| 47-01-01 | 47-01 | 1 | DATA-04/05/06 | T-47-01..06 | local rehearsal | docker psql fixture counts on `rehearsal_upgrade` (7 memberships, ghost usedById present) | new fixtures | ⬜ pending |
| 47-01-02 | 47-01 | 1 | DATA-04/05/06 | T-47-01..06 | local rehearsal | M4 re-run prints `INSERT 0 0`; 0 duplicate sortOrder groups; guard DB rollback; old-client probe all PASS | new SQL + probe | ⬜ pending |
| 47-01-03 | 47-01 | 1 | DATA-04/05 | T-47-01..06 | static + drift | `bunx vitest run schema-integrity cover-photo-fk` + `bunx prisma validate` + `migrate diff --exit-code` on both rehearsal DBs | schema-integrity ❌ W0 (created here) | ⬜ pending |
| 47-02-01 | 47-02 | 2 | DATA-09 | T-47-07..10 | static | `bunx vitest run scripts-guard` + package.json scripts check | ❌ created here | ⬜ pending |
| 47-02-02 | 47-02 | 2 | DATA-07 | T-47-07..10 | unit/static | `bunx vitest run site-url prod-readiness auth-origins` | site-url ❌ created here | ⬜ pending |
| 47-02-03 | 47-02 | 2 | DATA-07 | T-47-07..10 | unit/static | `bunx vitest run site-url robots-sitemap prod-readiness auth-origins` | ✅ extend | ⬜ pending |
| 47-03-01 | 47-03 | 3 | DATA-06 | T-47-11..14 | Wave 0 + unit | `bunx vitest run soft-delete collection-actions dashboard-actions production-bugs prod-readiness` | W0: mocks + next/cache stubs | ⬜ pending |
| 47-03-02 | 47-03 | 3 | DATA-06 | T-47-11..14 | unit/component | `bunx vitest run dashboard-actions photo-actions` | ✅ extend | ⬜ pending |
| 47-04-01 | 47-04 | 4 | DATA-06, DATA-01 | T-47-15..17 | unit | `bunx vitest run photo-queries` | ✅ extend | ⬜ pending |
| 47-04-02 | 47-04 | 4 | DATA-06 | T-47-15..17 | unit + typecheck | `bun run typecheck` + `bunx vitest run robots-sitemap dashboard-auth-checks` | ✅ extend | ⬜ pending |
| 47-05-01 | 47-05 | 5 | DATA-06, DATA-05 | T-47-18..20 | typecheck + copy grep | `bun run typecheck` + UI-SPEC copy greps on featured page | ✅ | ⬜ pending |
| 47-05-02 | 47-05 | 5 | DATA-06 | T-47-18..20 | static | `bunx vitest run soft-delete-filters` | ❌ created here | ⬜ pending |
| 47-06-01 | 47-06 | 6 | DATA-01, DATA-06 | T-47-21..24 | unit | `bunx vitest run sort-order collection-actions` (incl. FOR UPDATE lock order) | sort-order ❌ created here | ⬜ pending |
| 47-06-02 | 47-06 | 6 | DATA-01, DATA-06 | T-47-21..24 | unit | `bunx vitest run photos-upload-atomic photos-upload-authz soft-delete-filters` | ✅ extend | ⬜ pending |
| 47-06-03 | 47-06 | 6 | DATA-01 | T-47-21..24 | component | `bunx vitest run sortable-photo-grid` | ✅ extend | ⬜ pending |
| 47-07-01 | 47-07 | 7 | DATA-03 | T-47-25..28 | unit | `bunx vitest run slug` | ❌ created here | ⬜ pending |
| 47-07-02 | 47-07 | 7 | DATA-03 | T-47-25..28 | unit | `bunx vitest run collection-actions action-result` | ✅ extend | ⬜ pending |
| 47-07-03 | 47-07 | 7 | DATA-03 | T-47-25..28 | component | `bunx vitest run collection-form ui` | ✅ extend | ⬜ pending |
| 47-08-01 | 47-08 | 8 | DATA-02 | T-47-29..31 | unit/component | `bunx vitest run pagination plural dashboard-pagination` | ❌ created here | ⬜ pending |
| 47-08-02 | 47-08 | 8 | DATA-02 | T-47-29..31 | page | `bunx vitest run dashboard-photos-page soft-delete-filters` | dashboard-photos-page ❌ created here | ⬜ pending |
| 47-09-01 | 47-09 | 9 | DATA-06 | T-47-32..37 | unit | `bunx vitest run trash trash-actions server-only-guard` | ❌ created here | ⬜ pending |
| 47-09-02 | 47-09 | 9 | DATA-06 | T-47-32..37 | route + static | `bunx vitest run cron-purge-trash env` + vercel.json check | cron-purge-trash ❌ created here | ⬜ pending |
| 47-09-03 | 47-09 | 9 | DATA-06 | T-47-32..37 | route | `bunx vitest run images-auth image-cache soft-delete-filters` | ✅ extend | ⬜ pending |
| 47-10-01 | 47-10 | 10 | DATA-06 | T-47-38..41 | unit | `bunx vitest run trash-copy` | ❌ created here | ⬜ pending |
| 47-10-02 | 47-10 | 10 | DATA-06 | T-47-38..41 | component | `bunx vitest run trash-grid` | ❌ created here | ⬜ pending |
| 47-10-03 | 47-10 | 10 | DATA-06 | T-47-38..41 | page | `bunx vitest run trash-page dashboard-photos-page` | trash-page ❌ created here | ⬜ pending |
| 47-11-01 | 47-11 | 11 | DATA-08 | T-47-42..45 | unit + build | `bunx vitest run photo-queries` + `bun run build` | ✅ extend | ⬜ pending |
| 47-11-02 | 47-11 | 11 | DATA-08 | T-47-42..45 | unit | `bunx vitest run collection-actions dashboard-actions trash-actions` | ✅ extend | ⬜ pending |
| 47-11-03 | 47-11 | 11 | DATA-08 | T-47-42..45 | static + route + build | `bunx vitest run cache-tags photos-upload-atomic cron-purge-trash` + `bun run build` | cache-tags ❌ created here | ⬜ pending |
| 47-12-01 | 47-12 | 12 | DATA-08 | T-47-SC | registry evidence | curl registry age check (>= 48 h) | n/a | ⬜ pending |
| 47-12-02 | 47-12 | 12 | DATA-08 | T-47-SC | checkpoint:human-verify | package.json has no @vercel/functions before approval | n/a | ⬜ pending |
| 47-12-03 | 47-12 | 12 | DATA-08 | T-47-SC, T-47-46/47 | static + build | `bun install --frozen-lockfile` + `bunx vitest run prisma-pool server-only-guard` + `bun run build` | prisma-pool ❌ created here | ⬜ pending |
| 47-13-01 | 47-13 | 13 | DATA-06 | T-47-48..53 | static | `bunx vitest run backup-workflow` + YAML parse | ❌ created here | ➖ dropped (D-22, owner 2026-12-15) |
| 47-13-02 | 47-13 | 13 | DATA-06 | T-47-48..53 | static | `bunx vitest run backup-workflow` (runbook rules) + heading count | ✅ extend | ➖ dropped (D-22, owner 2026-12-15) |
| 47-14-01 | 47-14 | 14 | DATA-06, DATA-04 | T-47-54..56 | full gate + read-only | frozen install, typecheck, lint, test, build; Neon SELECT pre-check | n/a | ⬜ pending |
| 47-14-02 | 47-14 | 14 | DATA-04/06 | T-47-54 | checkpoint:decision | migration dir exists; owner go recorded | n/a | ⬜ pending |
| 47-14-03 | 47-14 | 14 | DATA-06 | T-47-54..56 | apply + read-only | P-APPLY; post-check SELECTs; scoped clean tree; SUMMARY commit | n/a | ⬜ pending |
| 47-15-01 | 47-15 | 15 | DATA-04 | T-47-57..59 | read-only | Neon SELECT re-check; scoped clean tree | n/a | ⬜ pending |
| 47-15-02 | 47-15 | 15 | DATA-04 | T-47-57 | checkpoint:decision | owner go recorded | n/a | ⬜ pending |
| 47-15-03 | 47-15 | 15 | DATA-04 | T-47-57..59 | apply + read-only + smoke | P-APPLY; enum/default/index post-checks; live 200s | n/a | ⬜ pending |
| 47-16-01 | 47-16 | 16 | DATA-04, DATA-01 | T-47-60..63 | read-only | Neon SELECT data-fix preview; guard inputs 0 | n/a | ⬜ pending |
| 47-16-02 | 47-16 | 16 | DATA-04 | T-47-60 | checkpoint:decision | owner go recorded | n/a | ⬜ pending |
| 47-16-03 | 47-16 | 16 | DATA-04, DATA-01 | T-47-60..63 | apply + read-only + smoke | P-APPLY; FK confdeltype, 0 orphans, 0 duplicate groups; live 200s | n/a | ⬜ pending |
| 47-17-01 | 47-17 | 17 | DATA-05 | T-47-64/65 | read-only | Neon SELECT surface rows | n/a | ⬜ pending |
| 47-17-02 | 47-17 | 17 | DATA-05 | T-47-64 | checkpoint:decision | owner go recorded | n/a | ⬜ pending |
| 47-17-03 | 47-17 | 17 | DATA-05, DATA-04 | T-47-64/65 | apply + drift | P-APPLY; `prisma migrate diff --exit-code` against production = 0 | n/a | ⬜ pending |
| 47-18-01 | 47-18 | 18 | DATA-06 | T-47-66/67/69 | checkpoint:human-action | `gh secret list` has the 8 names; backup_ro privilege SELECTs | n/a | ➖ dropped (D-22, owner 2026-12-15) |
| 47-18-02 | 47-18 | 18 | DATA-06 | T-47-68 | checkpoint:human-action | restore rehearsal counts match (owner-run) | n/a | ➖ dropped (D-22, owner 2026-12-15) |
| 47-18-03 | 47-18 | 18 | DATA-06 | T-47-66 | static + commit | `bunx vitest run backup-workflow` + commit file set | ✅ | ➖ dropped (D-22, owner 2026-12-15) |
| 47-19-01 | 47-19 | 19 | DATA-01..08 | T-47-70 | checkpoint:decision | scoped clean tree + branch check | n/a | ⬜ pending |
| 47-19-02 | 47-19 | 19 | DATA-01..08 | T-47-70/72 | deploy + curl | Vercel status success; preview curl checks | n/a | ⬜ pending |
| 47-19-03 | 47-19 | 19 | DATA-01/03/06/07/08 | T-47-71, T-47-78 | checkpoint:human-verify | owner UAT steps 1-11 with 4 dedicated test photos; SELECT-only before/after snapshot of non-UAT Photo/CollectionPhoto identical (DATA-02 paging covered by 47-08 tests) | n/a | ⬜ pending |
| 47-20-01 | 47-20 | 20 | DATA-01..09 | T-47-74 | checkpoint:decision | no PR exists yet | n/a | ⬜ pending |
| 47-20-02 | 47-20 | 20 | DATA-01..09 | T-47-73/74 | CI | `gh pr checks` all green | n/a | ⬜ pending |
| 47-20-03 | 47-20 | 20 | DATA-01..09 | T-47-73 | checkpoint:human-action | PR state MERGED | n/a | ⬜ pending |
| 47-21-01 | 47-21 | 21 | DATA-01/06/07/08 | T-47-75/77 | production read-only | cron 401; robots/sitemap on www; 0 duplicate groups | n/a | ⬜ pending |
| 47-21-02 | 47-21 | 21 | DATA-06 | T-47-75 | checkpoint:human-action | cron counts reported | n/a | ⬜ pending |
| 47-21-03 | 47-21 | 21 | DATA-06 | T-47-76 | commit | SUMMARYs committed on phase/48-tests-ci-automation | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Requirement coverage summary:

| Requirement | Plans | Primary automated evidence |
|-------------|-------|----------------------------|
| DATA-01 | 47-04, 47-06, 47-16, 47-21 | collection-actions, sort-order, photos-upload-atomic, sortable-photo-grid; M3 renumber post-check; post-merge duplicate count |
| DATA-02 | 47-08 | pagination, dashboard-pagination, dashboard-photos-page |
| DATA-03 | 47-07 | slug, collection-actions, collection-form |
| DATA-04 | 47-01, 47-14..47-17 | schema-integrity + local drift diff; production post-checks + drift diff |
| DATA-05 | 47-01, 47-05, 47-17 | M4 `INSERT 0 0` re-run; fresh-DB surface rows; production post-check |
| DATA-06 | 47-01, 47-03..47-05, 47-09, 47-10, 47-21 | soft-delete, soft-delete-filters, trash, trash-actions, cron-purge-trash, images-auth, trash-grid, trash-page; first cron run (backup-workflow, restore rehearsal and first backup run dropped, D-22) |
| DATA-07 | 47-02, 47-21 | site-url, robots-sitemap, prod-readiness; production curl |
| DATA-08 | 47-11, 47-12 | cache-tags, photo-queries, prisma-pool; `bun run build` |
| DATA-09 | 47-02 | scripts-guard |

---

## Wave 0 Requirements

Wave 0 runs in plan 47-03 Task 1 (mocks and stubs); each new test file is created test-first inside the task that needs it (`tdd="true"`), listed below with its owning task. Unchecked until execution.

- [ ] `src/__tests__/mocks/prisma.ts` — `photo.updateMany/deleteMany/aggregate`, `collectionPhoto.aggregate`, `passthroughTransaction()` for `$transaction` (callback + array); `$queryRaw` already present (47-03-01)
- [ ] Tests that mock `next/cache` wholesale gain `updateTag`/`revalidateTag` stubs (47-03-01)
- [ ] New test files: `schema-integrity` (47-01-03), `scripts-guard` (47-02-01), `site-url` (47-02-02), `soft-delete` (47-03-01), `soft-delete-filters` (47-05-02), `sort-order` (47-06-01), `slug` (47-07-01), `pagination`, `plural`, `dashboard-pagination` (47-08-01), `dashboard-photos-page` (47-08-02), `trash`, `trash-actions` (47-09-01), `api/cron-purge-trash` (47-09-02), `trash-copy` (47-10-01), `trash-grid` (47-10-02), `trash-page` (47-10-03), `cache-tags` (47-11-03), `prisma-pool` (47-12-03), `backup-workflow` (47-13-01; removed with the workflow, D-22)
- [x] Framework install: none (Vitest present)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Each migration applied to production | DATA-04/05/06 | Owner-confirmed step (D-16) | Owner go per migration; `prisma migrate deploy`; post-apply SELECT checks |
| ~~Restore rehearsal recorded~~ (dropped, D-22) | DATA-06 | Needs Neon, R2, owner-created secrets | Runbook procedure on a throwaway Neon branch + scratch R2 prefix; record result in `docs/` |
| ~~First nightly backup run~~ (dropped, D-22) | DATA-06 | GitHub schedule + owner secrets; `workflow_dispatch` needs the workflow on main | After the merge (47-21): owner triggers `workflow_dispatch`; Claude confirms the run and summary with `gh run view` |
| First cron purge run | DATA-06 | Vercel Cron runs on production only | After the merge (47-21): owner presses Run in Vercel Cron Jobs; counts recorded |
| Cache invalidation + Trash UI on preview | DATA-06/08 | Cross-instance cache behavior | 47-19 UAT: trash/restore/purge dedicated non-personal test photos only on the preview; public preview pages update; before/after snapshot proves no existing photo changed |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (all 58 tasks, checkpoints included)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (mocks/stubs in 47-03-01; every new test file is created in its owning task, listed above)
- [x] No watch-mode flags (`bunx vitest run` everywhere)
- [x] Feedback latency < 10s for per-task test commands (`bun run build` and the full gate run only at the plan-end/production gates)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-14 (planner revision after plan check)
