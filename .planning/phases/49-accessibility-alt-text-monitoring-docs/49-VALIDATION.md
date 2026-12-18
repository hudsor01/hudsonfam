---
phase: 49
slug: accessibility-alt-text-monitoring-docs
status: planned
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-18
---

# Phase 49 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source: `49-RESEARCH.md` `## Validation Architecture`, with the QUAL-09 rows replaced by addendum A7 (self-hosted vision worker). No `ai` package, no `vi.mock("ai")`, no upload-route `after()` tests.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1.2 + happy-dom 21 + Testing Library 16 + MSW 3 |
| **Config file** | `vitest.config.ts` (include `src/**/*.test.{ts,tsx}`; setup `src/__tests__/setup.ts`; default env happy-dom, `// @vitest-environment node` per file for fs/prisma-ish tests) |
| **Quick run command** | `bun run test -- <file>` (e.g. `bun run test -- src/__tests__/lib/workflow-hygiene.test.ts`) |
| **Full suite command** | `bun run lint && bun run typecheck && bun run test` |
| **Other gates** | `bunx prisma validate`; hermetic `bun run build` (no `.env*`, placeholder env) |
| **Estimated runtime** | ~4 s suite (measured 2026-12-18: 3.9 s, 111 files); ~10 s build |

---

## Sampling Rate

- **After every task commit:** the task's `bun run test -- <file>` command from the map below
- **After every plan wave:** `bun run lint && bun run typecheck && bun run test`
- **Before `/gsd:verify-work`:** full suite green, plus `bunx prisma validate` and hermetic `bun run build`
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

Test file names follow the UI-SPEC and plans (`theme-tokens`, `photo-alt-actions`, `alt-text-review`, `alt-text-launchd`, `alt-text-server`), replacing the draft names `brand-colors`, `alt-text-actions`, `alt-text-dialog` and `alt-text-plist`.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 49-01-T1 | 01 | 1 | QUAL-04 | T-49-01 | token mirror equals globals.css :root; regression test for the already-compliant sonner.tsx (not edited); success on popover >= 4.5 | unit (node) | `bun run test -- src/__tests__/lib/theme-tokens.test.ts` | new (RED first) | ⬜ pending |
| 49-01-T2 | 01 | 1 | QUAL-04 | T-49-02 | icon + placeholder colors from tokens; allowlist shrunk; SVG bytes unchanged | unit | `bun run test -- src/__tests__/lib/no-raw-colors.test.ts src/__tests__/lib/theme-tokens.test.ts` | edit | ⬜ pending |
| 49-02-T1 | 02 | 1 | QUAL-09 | T-49-03 | six nullable columns; additive single ALTER; header gate text | unit (node) | `bun run test -- src/__tests__/lib/schema-integrity.test.ts` | edit (RED first) | ⬜ pending |
| 49-02-T2 | 02 | 1 | QUAL-09 | T-49-03 | migration equals prisma migrate diff; prisma validate; client regenerated | CLI | `bunx prisma validate` | n/a | ⬜ pending |
| 49-03-T1 | 03 | 1 | QUAL-09 | T-49-06, T-49-07, T-49-08 | D-08 prompt pins; request has image + fixed text only; thinking off; schema-constrained; parser tolerant + capped | unit (node) | `bun run test -- src/__tests__/lib/alt-text-prompt.test.ts` | new (RED first) | ⬜ pending |
| 49-03-T2 | 03 | 1 | QUAL-09 | T-49-09, T-49-10, T-49-11 | --host 127.0.0.1 --port 8082; four-key env; busy-port refusal; health poll; SIGTERM then SIGKILL | unit (node) | `bun run test -- src/__tests__/lib/alt-text-server.test.ts` | new (RED first) | ⬜ pending |
| 49-04-T1 | 04 | 1 | QUAL-05 | — | auth zod schemas, one message per failing field | unit | `bun run test -- src/__tests__/lib/schemas.test.ts` | edit (RED first) | ⬜ pending |
| 49-04-T2 | 04 | 1 | QUAL-05, QUAL-06 | T-49-13 | login on TanStack Form; labels; focus first invalid; every auth branch copy | component | `bun run test -- src/__tests__/components/login-page.test.tsx` | new (RED first) | ⬜ pending |
| 49-04-T3 | 04 | 1 | QUAL-05, QUAL-06 | T-49-12 | forgot on TanStack Form; enumeration-safe copy kept; success alert text-foreground | component | `bun run test -- src/__tests__/components/forgot-page.test.tsx src/__tests__/components/auth-alert.test.tsx` | edit (RED first) | ⬜ pending |
| 49-05-T1 | 05 | 1 | QUAL-06 | T-49-15 | actions wrapper focus-within/open/touch visible; trigger named per photo; Tab reaches it | component | `bun run test -- src/__tests__/lib/dashboard-photos-page.test.tsx src/__tests__/components/photo-actions.test.tsx` | edit (RED first) | ⬜ pending |
| 49-05-T2 | 05 | 1 | QUAL-06 | — | picker Add and sortable controls visible on focus | component | `bun run test -- src/__tests__/components/photo-library-picker.test.tsx src/__tests__/components/sortable-photo-grid.test.tsx` | new + edit | ⬜ pending |
| 49-06-T1 | 06 | 1 | QUAL-10 | T-49-SC | playwright legitimacy verified by owner before install | checkpoint | `test -z "$(git status --porcelain -- package.json bun.lock)"` | n/a | ⬜ pending |
| 49-06-T2 | 06 | 1 | QUAL-10 | T-49-18, T-49-19 | evaluate() cases; alert decision + exact issue bodies; label fallback | unit (node) | `bun run test -- src/__tests__/lib/hydration-check.test.ts` | new (RED first) | ⬜ pending |
| 49-06-T3 | 06 | 1 | QUAL-10 | T-49-16, T-49-17 | hydration.yml pinned, no secrets, one job-level issues: write | unit (node) | `bun run test -- src/__tests__/lib/workflow-hygiene.test.ts` | edit (RED first) | ⬜ pending |
| 49-07-T1 | 07 | 2 | QUAL-05, QUAL-06 | T-49-22, T-49-23 | signup on TanStack Form; labels; invite step order; server password errors | component | `bun run test -- src/__tests__/components/signup-form.test.tsx` | new (RED first) | ⬜ pending |
| 49-07-T2 | 07 | 2 | QUAL-05, QUAL-06 | — | reset migrated; field-validation.ts and FieldError gone | component | `bun run test -- src/__tests__/components/reset-page.test.tsx src/__tests__/components/auth-alert.test.tsx` | edit (RED first) | ⬜ pending |
| 49-07-T3 | 07 | 2 | QUAL-05, QUAL-06 | T-49-24 | forms guard (every <form> uses useZodForm, no raw inputs, no react-hook-form); ban reason + invite labels | unit (node) + component | `bun run test -- src/__tests__/lib/forms-guard.test.ts src/__tests__/components/member-actions.test.tsx` | new (RED first) | ⬜ pending |
| 49-08-T1/T2 | 08 | 2 | QUAL-09 | T-49-25..T-49-29 | candidate selection + cooldown; quiet idle; request from image only; retries; guarded writes; index-only logs; stop in finally | unit (node) | `bun run test -- src/__tests__/lib/alt-text-worker.test.ts` | new (RED commit first) | ⬜ pending |
| 49-09-T1 | 09 | 2 | QUAL-09 | T-49-32 | review state + filters; altTextReviewSchema | unit | `bun run test -- src/__tests__/lib/alt-text-state.test.ts src/__tests__/lib/schemas.test.ts` | new (RED first) | ⬜ pending |
| 49-09-T2 | 09 | 2 | QUAL-09 | T-49-30, T-49-31, T-49-33, T-49-34 | review/retry/queue actions: requireRole, canEditPhoto/isAdminish, zod, ActionResult, NOT_DELETED, updateTag on review | unit | `bun run test -- src/__tests__/lib/photo-alt-actions.test.ts src/__tests__/lib/cache-tags.test.ts` | new (RED first) | ⬜ pending |
| 49-10-T1 | 10 | 2 | QUAL-09 | T-49-36 | public readers return {id, alt}; exposure guard forbids title/caption/captionSuggestion | unit | `bun run test -- src/__tests__/lib/photo-queries.test.ts src/__tests__/lib/public-exposure.test.ts` | edit (RED first) | ⬜ pending |
| 49-10-T2 | 10 | 2 | QUAL-06, QUAL-09 | T-49-38 | Radix lightbox: name, description, focus, Escape, return focus, arrows, disabled ends, alt fallback | component | `bun run test -- src/__tests__/components/lightbox.test.tsx src/__tests__/components/album-photo-grid.test.tsx` | new + edit (RED first) | ⬜ pending |
| 49-10-T3 | 10 | 2 | QUAL-09 | T-49-47 | memorial reader ignores Photo.caption; memorial OG/twitter alt from alt text with the memorial fallback (D-19) | unit + page | `bun run test -- src/__tests__/lib/photo-queries.test.ts src/__tests__/lib/memorial-page.test.tsx` | edit (RED first) | ⬜ pending |
| 49-11-T1 | 11 | 3 | QUAL-09 | T-49-43 | generated plist: label, 900 s, Interactive, RunAtLoad false, no KeepAlive, absolute paths, escaped | unit | `bun run test -- src/__tests__/lib/alt-text-launchd.test.ts` | new (RED first) | ⬜ pending |
| 49-11-T2 | 11 | 3 | QUAL-09 | T-49-39..T-49-42 | addendum guard: no ai/@ai-sdk/AI_GATEWAY, upload route untouched, worker select/where guards, no 0.0.0.0/8081 | unit (node) | `bun run test -- src/__tests__/lib/alt-text-worker-guard.test.ts src/__tests__/lib/scripts-guard.test.ts` | new (RED first) | ⬜ pending |
| 49-12-T1/T2 | 12 | 3 | QUAL-09 | T-49-45, T-49-47 | badge states and names; dialog states, buttons, focus, validation, toasts | component | `bun run test -- src/__tests__/components/alt-text-review.test.tsx` | new (RED commit first) | ⬜ pending |
| 49-13-T1 | 13 | 4 | QUAL-09 | T-49-48 | filter-aware pageHref; Queue missing button states | unit + component | `bun run test -- src/__tests__/lib/pagination.test.ts src/__tests__/components/queue-missing-button.test.tsx` | edit + new (RED first) | ⬜ pending |
| 49-13-T2 | 13 | 4 | QUAL-09 | T-49-49 | filter nav, counts, scoped where, badges for editors only, empty states | component | `bun run test -- src/__tests__/lib/dashboard-photos-page.test.tsx` | edit (RED first) | ⬜ pending |
| 49-14-T1..T3 | 14 | 5 | QUAL-07 | T-49-51, T-49-52 | analyzer + grep proof; removals; shadcn intact | tsc + suite | `bun run typecheck && bun run test` | edit | ⬜ pending |
| 49-15-T1 | 15 | 6 | QUAL-08 | T-49-54 | committed docs match code; D-13 residual; no /Users/ paths | unit (node) | `bun run test -- src/__tests__/lib/docs-sync.test.ts` | new (RED first) | ⬜ pending |
| 49-15-T2 | 15 | 6 | QUAL-08 | T-49-55 | CLAUDE.md updated locally, ignored by git | CLI | `git check-ignore -q CLAUDE.md` | n/a | ⬜ pending |
| 49-16-T1..T3 | 16 | 7 | QUAL-09 | T-49-56..T-49-59 | P-GATE + P-HERMETIC; read-only pre-check; gate-1 go; migrate deploy; SELECT post-check | gate + SQL (SELECT) | `bun run lint --max-warnings=0 && bun run typecheck && bun run test` | n/a | ⬜ pending |
| 49-17-T1/T2 | 17 | 8 | QUAL-09 | T-49-SC, T-49-60 | mlx-vlm install after go; --help smoke; WebP; 8081 unchanged | manual-gated CLI | `~/mlx-vlm-venv/bin/python -m mlx_vlm.server --help` | n/a | ⬜ pending |
| 49-18-T1/T2 | 18 | 9 | QUAL-09, QUAL-10 | T-49-62..T-49-64 | push + PR after go; all checks green; preview checks | CI | `gh pr checks <n> --watch` | n/a | ⬜ pending |
| 49-19-T1/T2 | 19 | 10 | QUAL-09, QUAL-10 | T-49-65, T-49-66 | merge after go; production deploy + hydration markers | CLI | `curl -s https://thehudsonfam.com/ | grep -q self.__next_f` | n/a | ⬜ pending |
| 49-20-T1/T2 | 20 | 11 | QUAL-10 | T-49-67, T-49-68 | first dispatch green, no issue opened | CI | `gh run list --workflow hydration.yml --limit 1` | n/a | ⬜ pending |
| 49-21-T1/T2 | 21 | 12 | QUAL-09 | T-49-69, T-49-70 | worker clone on main, frozen install, no .env | CLI | `git -C ~/Developer/hudsonfam-worker status --porcelain` | n/a | ⬜ pending |
| 49-22-T1..T3 | 22 | 13 | QUAL-09 | T-49-71..T-49-74 | headroom; dry run; backfill; 127.0.0.1 only; SELECT counts; STATE numbers | manual-gated live run | `lsof -nP -iTCP:8082 -sTCP:LISTEN` | n/a | ⬜ pending |
| 49-23-T1..T3 | 23 | 14 | QUAL-09 | T-49-75..T-49-77 | plist lint; gate-5 install; quiet kickstart | manual-gated CLI | `launchctl print gui/$(id -u)/com.thehudsonfam.alt-text-worker` | n/a | ⬜ pending |
| every plan | all | all | ALL | — | full gate (P-GATE) | suite | `bun run lint --max-warnings=0 && bun run typecheck && bun run test` | existing | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

No separate Wave 0 plan: every new test file is created RED inside the plan that implements it (Phase 48 D-10 / procedure I-7), before the implementation commit.

- [ ] `src/__tests__/lib/theme-tokens.test.ts` (49-01)
- [ ] `src/__tests__/lib/alt-text-prompt.test.ts`, `alt-text-server.test.ts` (49-03)
- [ ] `src/__tests__/components/login-page.test.tsx` (49-04)
- [ ] `src/__tests__/components/photo-library-picker.test.tsx` (49-05)
- [ ] `src/__tests__/lib/hydration-check.test.ts` (49-06)
- [ ] `src/__tests__/components/signup-form.test.tsx`, `src/__tests__/lib/forms-guard.test.ts` (49-07)
- [ ] `src/__tests__/lib/alt-text-worker.test.ts` (49-08)
- [ ] `src/__tests__/lib/alt-text-state.test.ts`, `photo-alt-actions.test.ts` (49-09)
- [ ] `src/__tests__/components/lightbox.test.tsx` (49-10)
- [ ] `src/__tests__/lib/alt-text-launchd.test.ts`, `alt-text-worker-guard.test.ts` (49-11)
- [ ] `src/__tests__/components/alt-text-review.test.tsx` (49-12)
- [ ] `src/__tests__/components/queue-missing-button.test.tsx` (49-13)
- [ ] `src/__tests__/lib/docs-sync.test.ts` (49-15)
- [ ] Fake `io`, mocked `fetch` and fake spawn helpers live inside the worker/server tests; no network and no real model in any test

No framework install needed (Vitest present). The only dependency added by this phase is `playwright` (dev, exact 1.66.0) in 49-06 after a blocking owner verification.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| (49-22, 49-23) Live vision-server run and backfill on the Mac: dry run then real run on the 19 photos with the real model. Server binds only `127.0.0.1:8082`; WebP data URL accepted and JSON valid; alt describes the actual picture; no names or relationships in any output; 8081 job untouched and answering; server process gone after the run; DB rows have `altText` + `altGeneratedAt`, `altReviewedAt` null. **Record peak memory (`memory_pressure` before and during), model load time and per-image latency in STATE.md.** launchd job fires once and logs. | QUAL-09 | Needs the real 19 GB model, R2/Neon credentials and the Mac's launchd; gated on owner go (venv install, dry run, backfill, launchd install are separate gates) | `bun run alt:generate -- --dry-run`, then `bun run alt:generate`; `lsof -nP -iTCP:8082 -sTCP:LISTEN`; `curl -s http://127.0.0.1:8081/v1/models`; `launchctl print gui/$(id -u)/com.thehudsonfam.alt-text-worker` |
| (49-20) First hydration monitor run against production | QUAL-10 | Needs the real network and Cloudflare; runs only after the workflow is on the default branch; owner go required | After the owner's go: `gh workflow run hydration.yml`, then `gh run watch`; confirm green and no issue opened; forced-failure behaviour is covered by the `runAlert` unit tests (49-06) |
| (49-16) Production migration (six nullable `Photo` columns, additive) | QUAL-09 | Touches the production Neon database; must be applied before the deploy that selects the new columns and before the first backfill | After the owner's go: apply the migration to production, then confirm with SELECT-only `information_schema.columns` and `_prisma_migrations` queries via the Neon MCP |
| 375px layout and keyboard-only pass on auth forms, lightbox, photo actions | QUAL-05, QUAL-06 | Claude-in-Chrome cannot render a true 375px viewport | Route to human-UAT |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (created RED in-plan)
- [x] No watch-mode flags (`gh pr checks --watch` waits on CI; it is not a test watch mode)
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** planner sign-off 2026-12-18; pending plan-checker
