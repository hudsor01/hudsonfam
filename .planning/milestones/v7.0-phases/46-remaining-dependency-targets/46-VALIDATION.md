---
phase: 46
slug: remaining-dependency-targets
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-13
---

# Phase 46 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.12 -> 5.1.2; happy-dom 21.0.4; Testing Library; MSW 2.x -> 3.0.10 |
| **Config file** | `vitest.config.ts`, setup `src/__tests__/setup.ts` |
| **Quick run command** | `bunx tsc --noEmit && bun run lint && bunx vitest run <touched test file>` |
| **Full suite command** | `bun install --frozen-lockfile && bunx tsc --noEmit && bun run lint && bun run test && bun run build` |
| **Estimated runtime** | ~120 seconds (full suite + build) |

---

## Sampling Rate

- **After every task commit:** Run the quick run command
- **After every plan (each upgrade step, D-07):** Run the full suite command — every step must be green before the next starts
- **Before `/gsd:verify-work`:** Full suite green, `bun audit` shows no new advisories beyond the accepted `effect` residual, Vercel preview build green
- **Max feedback latency:** 120 seconds

---

## Per-Task Verification Map

| Req | Behavior | Test Type | Automated Command | File Exists | Status |
|-----|----------|-----------|-------------------|-------------|--------|
| DEPS-06 | App builds and suite passes on the minor/patch batch | build + suite | `bun run build && bun run test` | ✅ | ⬜ pending |
| DEPS-06 | lucide icons resolve | tsc | `bunx tsc --noEmit` | ✅ | ⬜ pending |
| DEPS-07 | Members table sort / filter / paginate / empty state | component | `bunx vitest run src/__tests__/components/data-table.test.tsx` | ❌ W0 | ⬜ pending |
| DEPS-08 | Full suite passes on vitest 5 | full suite | `bun run test` | ✅ | ⬜ pending |
| DEPS-09 | MSW 3 handlers load; Resend default 500 handler still blocks real sends | unit | `bunx vitest run src/__tests__/lib/email.test.ts` + full suite | ✅ | ⬜ pending |
| DEPS-10 | jest-dom matchers typed and working | tsc + suite | `bunx tsc --noEmit && bun run test` | ✅ | ⬜ pending |
| DEPS-11 | happy-dom 21.0.4 resolved | check | `bun pm ls \| grep happy-dom` | ✅ | ⬜ pending |
| DEPS-12 | @types/node 26 matches runtime | tsc + build + preview | `bunx tsc --noEmit && bun run build`; preview Node major check | partial (manual) | ⬜ pending |
| DEPS-13/14 | Blockers recorded; eslint 9.39.4 and typescript 6.0.x kept | check | `bun pm ls \| grep -E "eslint@\|typescript@"`; STATE.md re-check note present | n/a | ⬜ pending |
| DEPS-15 | motion / date-fns / zod-form-adapter absent; dotenv declared | check | `grep -nE '"(motion\|date-fns\|@tanstack/zod-form-adapter)"' package.json` (no match); `grep '"dotenv"' package.json` | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/components/data-table.test.tsx` — DEPS-07 regression test (sort toggle, filter input, pagination with rows > pageSize, empty state). Written and green against react-table v8 before the v9 migration; must stay green after.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Members table works on a preview | DEPS-07 | Real browser + auth session | Open `/dashboard/members` on the preview as owner: sort a column, type in the filter, page through, open a row's actions menu |
| Vercel runtime is Node 26 | DEPS-12 | Vercel project setting / build log | Preview build log shows Node 26.x; dashboard setting changed only on owner go |
| CI installs bun 1.4.5 | D-05 | First CI run on the branch | CI log `setup-bun` step reports 1.4.5 and `bun install --frozen-lockfile` passes |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
