---
phase: 48
slug: tests-ci-automation
status: draft
nyquist_compliant: false
wave_0_complete: false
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

| Req | Behaviour | Test Type | Automated Command | File Exists | Status |
|-----|-----------|-----------|-------------------|-------------|--------|
| QUAL-01 | recipe slug traversal guard rejects bad slugs without fs access | unit | `bunx vitest run src/__tests__/lib/recipes-slug-guard.test.ts` | ❌ W0 | ⬜ pending |
| QUAL-01 | image proxy size fallback, NotFound/404 variants, content-type default | route | `bunx vitest run src/__tests__/api/images-auth.test.ts` | ✅ extend | ⬜ pending |
| QUAL-01 | upload route formData 400 / 201 body | route | `bunx vitest run src/__tests__/api/photos-upload-validation.test.ts` | ✅ extend | ⬜ pending |
| QUAL-01 | requireRole no-session redirect / unknown role | unit | `bunx vitest run src/__tests__/lib/session.test.ts` | ✅ extend | ⬜ pending |
| QUAL-01 | tautological tests replaced then deleted | suite | `bun run test` | edit | ⬜ pending |
| QUAL-02 | build + prisma validate gate; checkout without credentials | CI + static | hermetic rehearsal; `grep -c "persist-credentials: false" .github/workflows/*.yml` | new | ⬜ pending |
| QUAL-03 | no storage ExperimentalWarning, fails if it returns | meta-test | `bun run test 2>&1 \| grep -ci "localStorage is not available"` = 0 | edit setup.ts | ⬜ pending |
| DEPS-16 | renovate.json gone; docs amended | static | `test ! -e renovate.json` | edit | ⬜ pending |
| DEPS-17 | audit zero high/critical; gate workflow on PR + daily | CLI + CI | `bun audit --audit-level=high` | new audit.yml | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/recipes-slug-guard.test.ts` — QUAL-01 recipe guard
- [ ] memorial `generateMetadata` behavioural test (replaces SEO source scans)
- [ ] `src/__tests__/setup.ts` warning collector (QUAL-03)

No framework install needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| PR checks `prisma validate · build`, `audit`, `Vercel` green on the Phase 48 PR | QUAL-02, DEPS-17 | Needs a push (owner go) | Check `gh pr checks` after push |
| Required contexts added to `main` protection | QUAL-02 | Repo setting, owner-only | Owner adds contexts; Claude verifies read-only via `gh api repos/hudsor01/hudsonfam/branches/main/protection` |
| Daily scheduled audit runs on main | DEPS-17 | Only runs after merge | After merge, `workflow_dispatch` once (owner go) or wait for 06:17 UTC run |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
