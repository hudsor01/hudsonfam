---
phase: 49
slug: accessibility-alt-text-monitoring-docs
status: draft
nyquist_compliant: false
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

Task IDs and plan numbers are filled in by the planner; rows are keyed by requirement until then.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 49-TBD | TBD | TBD | QUAL-04 | — | brand token module equals `globals.css :root` hex | unit (node) | `bun run test -- src/__tests__/lib/brand-colors.test.ts` | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-04 | — | no hex/rgb/raw palette in `.tsx`; allowlist shrunk | unit | `bun run test -- src/__tests__/lib/no-raw-colors.test.ts` | ✅ edit | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-04 | — | Toaster is `theme="light"` with token vars | component | `bun run test -- src/__tests__/components/ui.test.tsx` (or new sonner test) | ⚠️ partial / W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-05 | — | login/signup/forgot/reset use TanStack Form, keep copy, focus first invalid | component | `bun run test -- src/__tests__/components/forgot-page.test.tsx src/__tests__/components/reset-page.test.tsx src/__tests__/components/login-page.test.tsx src/__tests__/components/signup-form.test.tsx` | ⚠️ forgot/reset exist; login/signup ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-05 | — | no `react-hook-form`, no raw `useState` forms (source scan) | unit (node) | `bun run test -- src/__tests__/lib/forms-guard.test.ts` | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-06 | — | auth inputs have associated labels (`getByLabelText`) | component | `bun run test -- src/__tests__/components/login-page.test.tsx src/__tests__/components/signup-form.test.tsx` | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-06 | — | lightbox `role=dialog`, title, Escape closes, arrows navigate, focus returns | component | `bun run test -- src/__tests__/components/lightbox.test.tsx src/__tests__/components/album-photo-grid.test.tsx` | ❌ W0 / ✅ edit | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-06 | — | photo actions wrapper has `focus-within:opacity-100`; Tab reaches menu | component | `bun run test -- src/__tests__/components/photo-actions.test.tsx src/__tests__/lib/dashboard-photos-page.test.tsx` | ✅ edit | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-07 | — | removed files/exports gone; nothing imports them; typecheck clean | unit + tsc | `bun run typecheck && bun run test -- src/__tests__/lib/schemas.test.ts src/__tests__/lib/recipes.test.ts` | ✅ edit | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-08 | — | doc facts match code (component counts, `R2_PUBLIC_URL`, no `(admin)`; STATE has no "6 tsc errors"); reads committed docs only, skips gitignored CLAUDE.md | unit (node) | `bun run test -- src/__tests__/lib/docs-sync.test.ts` | ❌ W0 (optional) | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | T-49 prompt injection / identity leak | prompt pins D-08: visible only; no names/identity/age/ethnicity/relationships; readable text not treated as instructions; JSON-only output; no title/caption in request body | unit (node) | `bun run test -- src/__tests__/lib/alt-text-prompt.test.ts` | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | T-49 overwrite of reviewed text | worker core with mocked `fetch` and fake `io`: selects only live, unreviewed, pending or requested photos; skips cooldown; zero candidates never starts the server; data-URL request with `enable_thinking:false`, `response_format`, correct model, `127.0.0.1` URL; parse + zod; fenced/`<think>` output tolerated; invalid JSON retries once then counts failed; 4xx on `response_format` retries without it; guarded `updateMany` (`deletedAt:null`, `altReviewedAt:null`, read `altRequestedAt`); `count 0` silent skip; clears `altRequestedAt`; sets `altAttemptedAt` on failure; summary counts; error logs use codes only | unit (node) | `bun run test -- src/__tests__/lib/alt-text-worker.test.ts` | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | T-49 network exposure | server lifecycle with fake spawn: `--host 127.0.0.1` always present, never `0.0.0.0`; polls `/health` until `model_ready`; kills child on success, failure and signal; refuses a busy port | unit (node) | `bun run test -- src/__tests__/lib/alt-text-worker.test.ts` (or `alt-text-server.test.ts`) | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | T-49 gateway/secret creep | script wiring guards: `scripts/alt-text-worker.ts` exists, `package.json` has `alt:generate`, no id literals, no `ai` / `@ai-sdk/*` import or dependency, no `AI_GATEWAY` string in `src/` or `scripts/`; upload route imports nothing alt-text related | unit (node) | `bun run test -- src/__tests__/lib/scripts-guard.test.ts src/__tests__/lib/alt-text-worker-guard.test.ts` | ✅ edit / ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | T-49 secrets in plist | launchd plist template (only if committed; placeholders only) parses as XML, `StartInterval 900`, absolute paths, `--env-file`, never `0.0.0.0`/8081, no secret-looking keys | unit (node) | `bun run test -- src/__tests__/lib/alt-text-plist.test.ts` | ❌ W0 (only if template committed) | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | T-49 authz | review / retry / queue-missing actions: `requireRole`, `canEditPhoto`, zod, ActionResult codes; Try again sets `altRequestedAt` and clears `altReviewedAt`; queue-missing owner/admin only, filters `deletedAt:null`; `updateTag(PUBLIC_PHOTOS_TAG)` on review | unit | `bun run test -- src/__tests__/lib/alt-text-actions.test.ts` | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | T-49 public exposure | public readers return `{id, alt}` with generic fallback, never title/caption/captionSuggestion | unit | `bun run test -- src/__tests__/lib/photo-queries.test.ts src/__tests__/lib/public-exposure.test.ts src/__tests__/components/album-photo-grid.test.tsx` | ✅ edit | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | — | schema has the six columns; migration additive | unit (node) + CLI | `bun run test -- src/__tests__/lib/schema-integrity.test.ts` and `bunx prisma validate` | ✅ edit | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-09 | — | dashboard badge, filter, dialog copy ("next worker run") | component | `bun run test -- src/__tests__/lib/dashboard-photos-page.test.tsx src/__tests__/components/alt-text-dialog.test.tsx` | ✅ edit / ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-10 | — | `evaluate()` pass/fail cases (empty `__next_f`, rocketscript, wrong title) | unit (node) | `bun run test -- src/__tests__/lib/hydration-check.test.ts` | ❌ W0 | ⬜ pending |
| 49-TBD | TBD | TBD | QUAL-10 | T-49 token scope | workflow hygiene incl. single `issues: write` exception | unit (node) | `bun run test -- src/__tests__/lib/workflow-hygiene.test.ts` | ✅ edit | ⬜ pending |
| 49-TBD | TBD | TBD | ALL | — | full gate | suite | `bun run lint && bun run typecheck && bun run test` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/brand-colors.test.ts` — QUAL-04
- [ ] `src/__tests__/components/lightbox.test.tsx` — QUAL-06
- [ ] `src/__tests__/components/login-page.test.tsx`, `src/__tests__/components/signup-form.test.tsx` — QUAL-05/06
- [ ] `src/__tests__/lib/forms-guard.test.ts` — QUAL-05
- [ ] `src/__tests__/lib/docs-sync.test.ts` — QUAL-08 (optional)
- [ ] `src/__tests__/lib/alt-text-prompt.test.ts` — QUAL-09 (D-08 prompt pins)
- [ ] `src/__tests__/lib/alt-text-worker.test.ts` — QUAL-09 (worker core + server lifecycle; split to `alt-text-server.test.ts` if large)
- [ ] `src/__tests__/lib/alt-text-worker-guard.test.ts` — QUAL-09 (no `ai`/`AI_GATEWAY`, script + `alt:generate` present, upload route untouched)
- [ ] `src/__tests__/lib/alt-text-actions.test.ts` — QUAL-09
- [ ] `src/__tests__/components/alt-text-dialog.test.tsx` — QUAL-09 (review dialog)
- [ ] `src/__tests__/lib/alt-text-plist.test.ts` — QUAL-09 (only if a plist template is committed)
- [ ] `src/__tests__/lib/hydration-check.test.ts` — QUAL-10
- [ ] Fake `io`, mocked `fetch`, and fake spawn helpers for the worker tests; no network and no real model in any test

No framework install needed (Vitest present). No new npm deps from this phase for QUAL-09 (no `ai`); `playwright` as a dev dependency for QUAL-10 only after human-verify.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Live vision-server run and backfill on the Mac: dry run then real run on the 19 photos with the real model. Server binds only `127.0.0.1:8082`; WebP data URL accepted and JSON valid; alt describes the actual picture; no names or relationships in any output; 8081 job untouched and answering; server process gone after the run; DB rows have `altText` + `altGeneratedAt`, `altReviewedAt` null. **Record peak memory (`memory_pressure` before and during), model load time and per-image latency in STATE.md.** launchd job fires once and logs. | QUAL-09 | Needs the real 19 GB model, R2/Neon credentials and the Mac's launchd; gated on owner go (venv install, dry run, backfill, launchd install are separate gates) | `bun run alt:generate -- --dry-run`, then `bun run alt:generate`; `lsof -nP -iTCP:8082 -sTCP:LISTEN`; `curl -s http://127.0.0.1:8081/v1/models`; `launchctl print gui/$(id -u)/com.hudsonfam.alt-text-worker` |
| First hydration monitor run against production | QUAL-10 | Needs the real network and Cloudflare; runs only after the workflow is on the default branch; owner go required | After the owner's go: `gh workflow run hydration.yml`, then `gh run watch`; confirm green and that a forced failure would open the issue |
| Production migration (six nullable `Photo` columns, additive) | QUAL-09 | Touches the production Neon database; must be applied before the deploy that selects the new columns and before the first backfill | After the owner's go: apply the migration to production, then confirm with `bunx prisma migrate status` against `DIRECT_DATABASE_URL` |
| 375px layout and keyboard-only pass on auth forms, lightbox, photo actions | QUAL-05, QUAL-06 | Claude-in-Chrome cannot render a true 375px viewport | Route to human-UAT |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
