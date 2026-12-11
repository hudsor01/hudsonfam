---
phase: 43
slug: upload-pipeline
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-11
---

# Phase 43 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1.2 (happy-dom default; `// @vitest-environment node` for real-sharp tests) + Testing Library + MSW |
| **Config file** | `vitest.config.ts` (`src/**/*.test.{ts,tsx}`, setup `src/__tests__/setup.ts`) |
| **Quick run command** | `bunx vitest run <touched test file>` |
| **Full suite command** | `bun run test && bun run lint && bun run typecheck` |
| **Estimated runtime** | ~60 seconds (full suite) / <10 s per file |

---

## Sampling Rate

- **After every task commit:** Run `bunx vitest run <touched test file>`
- **After every plan wave:** Run `bun run test && bun run lint && bun run typecheck`
- **Before `/gsd:verify-work`:** Full suite green + `npx prisma validate` + desktop UAT + owner iPhone UAT
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

Task IDs `43-NN-MM` (plan NN, task MM). Every auto task has an `<automated>` verify; checkpoint tasks carry a command check plus owner evidence.

| Task ID | Requirement / Decision | Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------------------------|----------|-----------|-------------------|-------------|--------|
| 43-01-01 | UPL-01, UPL-02 | constants + `sniffImageType` (jpeg/png/gif87a/89a/webp; heic/avif/svg/text/short -> null; real-sharp buffers) | unit (node) | `bunx vitest run src/__tests__/lib/image-sniff.test.ts` | ❌ W0 (created in task) | ⬜ pending |
| 43-01-02 | UPL-04, D-06, D-07 | `parseTakenAt` / `exifDateToTakenAt` tables (format, Feb 30, range 1900..now+1d) | unit | `bunx vitest run src/__tests__/lib/taken-at.test.ts` | ❌ W0 | ⬜ pending |
| 43-01-03 | UPL-03, D-08..D-10 | `chicagoDayStart` DST table, burst/daily/owner-exempt, count args | unit (node) | `bunx vitest run src/__tests__/lib/upload-limits.test.ts` | ❌ W0 | ⬜ pending |
| 43-02-01 | UPL-01, UPL-02, UPL-04 | Content-Length 413, 4 MiB 413, magic-byte 400, takenAt stored/null, 13 authz still pass | unit (route) | `bunx vitest run src/__tests__/api/photos-upload-validation.test.ts src/__tests__/api/photos-upload-authz.test.ts src/__tests__/production-bugs.test.ts` | ❌ W0 | ⬜ pending |
| 43-02-02 | UPL-03 | 429 `burst_limit`/`daily_limit` + Retry-After, owner exempt daily only, check order | unit (route) | `bunx vitest run src/__tests__/api/photos-upload-limits.test.ts` | ❌ W0 | ⬜ pending |
| 43-03-01 | UPL-02, UPL-05, D-02, D-03 | single decode, 40 MP limit, failOn, 2400 fit-inside/1200/800, no EXIF out, partial-put cleanup, buildThumbnail | unit (real sharp, node) | `bunx vitest run src/__tests__/lib/images.test.ts` | ✅ rewrite | ⬜ pending |
| 43-03-02 | UPL-02, config | prod-readiness single-decode guard; `serverActions.bodySizeLimit` removed | unit/static | `bunx vitest run src/__tests__/prod-readiness.test.ts src/__tests__/lib/next-config.test.ts` | ✅ update | ⬜ pending |
| 43-04-01 | UPL-05 | nested create, compensating `deleteImageFiles` + 500, decode error -> 400/413 | unit (route) | `bunx vitest run src/__tests__/api/photos-upload-atomic.test.ts src/__tests__/api/photos-upload-authz.test.ts` | ❌ W0 | ⬜ pending |
| 43-04-02 | UPL-05 | `deletePhoto` DB-first, R2 failure logged + ok + revalidate; P2003 -> COVER_NOT_IN_COLLECTION | unit | `bunx vitest run src/__tests__/lib/dashboard-actions.test.ts src/__tests__/lib/collection-actions.test.ts` | ✅ extend | ⬜ pending |
| 43-05-01 | UPL-05, D-10 | schema `onDelete: SetNull` + indexes; migration SQL equals the 3 verified statements; prisma validate | static + CLI | `bunx vitest run src/__tests__/lib/cover-photo-fk.test.ts && npx prisma validate` | ❌ W0 | ⬜ pending |
| 43-05-02 | UPL-04, D-06, D-01 | PROJECT.md rule, WR-04 removed, ROADMAP wording | static grep | see 43-05 Task 2 `<automated>` | n/a | ⬜ pending |
| 43-06-01..03 | UPL-05 | pre-check SELECT, owner apply, pg_constraint `n` + 2 indexes, `_prisma_migrations` row finished | owner-gated live (SELECT only) | Neon `run_sql` SELECTs; SUMMARY grep | n/a | ⬜ pending |
| 43-07-01 | D-04 gate | registry evidence + owner approval | checkpoint | `npm view heic-to@1.6.7 version && npm view exifr@7.1.3 version` | n/a | ⬜ pending |
| 43-07-02 | UPL-01, UPL-04 | only approved lines + bun.lock committed via index; owner package.json hunks unchanged; no install in repo | git/static | see 43-07 Task 2 `<automated>` (scratch-dir install, index commit, owner hunks unchanged) | n/a | ⬜ pending |
| 43-08-01 | UPL-01 | `computeTargetSize`, `isHeicBrand/Like`, `classifyResponse` (413 non-JSON), `reasonCopy` | unit (happy-dom) | `bunx vitest run src/__tests__/components/prepare-image.test.ts` | ❌ W0 | ⬜ pending |
| 43-08-02 | UPL-01, UPL-04, D-04 | `prepareFile` (EXIF first, lazy HEIC, from-image decode, JPEG size loop) with mocked browser APIs | unit (happy-dom) | `bunx vitest run src/__tests__/components/prepare-image.test.ts` | ❌ W0 | ⬜ pending |
| 43-09-01 | UPL-06, UPL-01 | one blob URL per file; revoke on change/batch end/unmount; FormData fields; sequential | component | `bunx vitest run src/__tests__/components/upload-form.test.tsx` | ❌ W0 | ⬜ pending |
| 43-09-02 | D-05, UPL-03 | failure reasons, Retry failed, daily stop, burst pause/resume (fake timers) | component | `bunx vitest run src/__tests__/components/upload-form.test.tsx` | ❌ W0 | ⬜ pending |
| 43-10-01 | D-03 | regen plan/run with injected I/O (dry run, apply, failures, no secrets in logs) | unit (node) | `bunx vitest run src/__tests__/lib/thumbnail-regen.test.ts` | ❌ W0 | ⬜ pending |
| 43-10-02 | D-03 | script wiring + production dry run | typecheck + live read-only | `bun run typecheck && bun run lint` | n/a | ⬜ pending |
| 43-11-01 | all | PR open, checks green, diff hygiene | CLI | `gh pr view phase/43-upload-pipeline --json state` | n/a | ⬜ pending |
| 43-11-02 | all | preview HUMAN-UAT (desktop + iPhone + FK + cleanup) | manual (HUMAN-UAT) | 43-HUMAN-UAT.md | n/a | ⬜ pending |
| 43-12-01..02 | all | owner go, merge, prod deploy, probes | CLI + checkpoint | `gh pr view phase/43-upload-pipeline --json state` | n/a | ⬜ pending |
| 43-13-01..02 | D-03 | owner-approved backfill apply + spot checks | owner-gated live | `bun run scripts/regen-thumbnails.ts` (dry run) | n/a | ⬜ pending |

Wave gates: `bun run test && bun run lint && bun run typecheck` closes 43-02-02, 43-03-02, 43-04-02, 43-08-02 and 43-09-02.

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/image-sniff.test.ts`, `taken-at.test.ts`, `upload-limits.test.ts`, `cover-photo-fk.test.ts`, `thumbnail-regen.test.ts` (each created test-first inside its task)
- [ ] `src/__tests__/api/photos-upload-validation.test.ts`, `photos-upload-limits.test.ts`, `photos-upload-atomic.test.ts`
- [ ] `src/__tests__/components/prepare-image.test.ts`, `upload-form.test.tsx` (stub `URL.createObjectURL/revokeObjectURL`, `createImageBitmap`, canvas; `vi.mock` the `heic-to` / `exifr` dynamic imports)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real 12 MB JPEG + real iPhone HEIC upload, correct orientation, `takenAt` = camera clock | UPL-01, UPL-04 | Needs real browser decode (createImageBitmap, canvas, Worker/wasm) | Claude drives owner's Chrome with real files on preview; owner uploads from iPhone Safari |
| Oversized request shows size message | UPL-01 | Platform 413 only on Vercel | Upload a >4.5 MB body on preview (bypass client resize via fetch) and confirm UI copy |
| FK nulls cover on photo delete | UPL-05 | Needs migrated live DB | After owner applies migration: delete a cover photo in UAT, read-only SELECT shows `coverPhotoId` NULL |
| Thumbnails regenerated at 800px | D-03 | One-time owner-approved script on live R2 | Dry-run output reviewed, owner runs `--apply`, spot-check thumbnail width |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
