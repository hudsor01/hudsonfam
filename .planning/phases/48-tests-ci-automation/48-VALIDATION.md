---
phase: 48
slug: tests-ci-automation
status: approved
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-18
---

# Phase 48 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1.2 + happy-dom 21 + Testing Library + MSW 3 |
| **Config file** | `vitest.config.mts`; setup `src/__tests__/setup.ts` |
| **Quick run command** | `bunx vitest run <touched test file>` |
| **Full suite command** | `bun run lint && bun run typecheck && bun run test` |
| **Other gates** | `DIRECT_DATABASE_URL=postgresql://u:p@localhost:5432/db bunx prisma validate`; hermetic `bun run build` (no `.env*`, placeholder env per RESEARCH); `bun audit --audit-level=high` |
| **Estimated runtime** | ~4 s suite; ~10 s build |

---

## Sampling Rate

- **After every task commit:** the touched test file(s) via `bunx vitest run <file>`; after the override commit also `bunx prisma validate` and `bun run typecheck`
- **After every plan wave:** full suite command plus the hermetic build rehearsal
- **Before `/gsd:verify-work`:** full suite green, hermetic build green, `bun audit --audit-level=high` exit 0
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Plan | Req | Behaviour | Test Type | Automated Command | File Exists | Status |
|------|-----|-----------|-----------|-------------------|-------------|--------|
| 48-03 | QUAL-01 | recipe slug traversal guard rejects bad slugs without fs access | unit | `bunx vitest run src/__tests__/lib/recipes-slug-guard.test.ts` | ❌ W0 | ✅ green (recipes-slug-guard tests pass in the 111-file suite) |
| 48-03 | QUAL-01 | image proxy size fallback, NotFound/404 variants, content-type default | route | `bunx vitest run src/__tests__/api/images-auth.test.ts` | ✅ extend | ✅ green (images-auth extended; full suite 1820/1820) |
| 48-03 | QUAL-01 | upload route formData 400 / 201 body | route | `bunx vitest run src/__tests__/api/photos-upload-validation.test.ts` | ✅ extend | ✅ green (photos-upload-validation extended) |
| 48-03 | QUAL-01 | requireRole no-session redirect / unknown role | unit | `bunx vitest run src/__tests__/lib/session.test.ts` | ✅ extend | ✅ green (session.test.ts extended) |
| 48-04..48-06 | QUAL-01 | tautological tests replaced then deleted | suite | `bun run test` | edit | ✅ green (scans replaced by behavioural tests and deleted) |
| 48-02 | QUAL-02 | build + prisma validate gate; checkout without credentials | CI + static | hermetic rehearsal; `grep -c "persist-credentials: false" .github/workflows/*.yml` | new | ✅ green (hermetic build exit 0, 1033/1033 pages; persist-credentials guard in workflow-hygiene.test.ts; PR run pending owner go) |
| 48-03 | QUAL-03 | no storage ExperimentalWarning, fails if it returns | meta-test | `bun run test 2>&1 \| grep -ci "localStorage is not available"` = 0 | ✅ green (0 storage warnings in the full log; setup.ts fails files that emit it) | ⬜ pending |
| 48-02 | DEPS-16 | renovate.json gone; docs amended | static | `test ! -e renovate.json` | edit | ✅ green (`test ! -e renovate.json`; REQUIREMENTS and ROADMAP amended 2026-12-18) |
| 48-01, 48-02 | DEPS-17 | audit zero high/critical; gate workflow on PR + daily | CLI + CI | `bun audit --audit-level=high` | new audit.yml | ✅ green locally (`bun audit` clean, `--audit-level=high` exit 0); CI run pending owner go |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `src/__tests__/lib/recipes-slug-guard.test.ts` — QUAL-01 recipe guard
- [x] memorial `generateMetadata` behavioural test (replaces SEO source scans)
- [x] `src/__tests__/setup.ts` warning collector (QUAL-03)

No framework install needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| PR checks `prisma validate · build`, `audit`, `Vercel` green on the Phase 48 PR | QUAL-02, DEPS-17 | Needs a push (owner go) | Check `gh pr checks` after push. Pending: see `48-OWNER-CHECKLIST.md` steps 1-3 |
| Required contexts added to `main` protection | QUAL-02 | Repo setting, owner-only | Owner adds contexts; Claude verifies read-only via `gh api repos/hudsor01/hudsonfam/branches/main/protection`. Pending: `48-OWNER-CHECKLIST.md` steps 3-4 |
| Daily scheduled audit runs on main | DEPS-17 | Only runs after merge | After merge, `workflow_dispatch` once (owner go) or wait for 06:17 UTC run. Pending: `48-OWNER-CHECKLIST.md` step 7 |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-18 (automated rows green; manual-only rows pending the owner, see `48-OWNER-CHECKLIST.md`)
