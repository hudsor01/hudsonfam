---
phase: 43
slug: upload-pipeline
status: draft
nyquist_compliant: false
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

Filled in by the planner (task IDs `43-NN-MM`). Requirement → test anchor map from 43-RESEARCH.md "Validation Architecture":

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| UPL-01 | 4 MB cap, Content-Length precheck → JSON 413, HEIC bytes → 400, no heic in allowed types | unit (route) | `bunx vitest run src/__tests__/api/photos-upload-validation.test.ts` | ❌ W0 | ⬜ pending |
| UPL-01 | `computeTargetSize`, `classifyResponse` (413 non-JSON → too large) | unit (pure) | `bunx vitest run src/__tests__/components/prepare-image.test.ts` | ❌ W0 | ⬜ pending |
| UPL-02 | `sniffImageType` jpeg/png/gif87a/gif89a/webp/heic/junk/short; renamed non-image rejected | unit | `bunx vitest run src/__tests__/lib/image-sniff.test.ts` | ❌ W0 | ⬜ pending |
| UPL-02 | `processImage` single decode, pixel limit, 2400 fit-inside / 1200 / 800 widths | unit (real sharp, node env) | `bunx vitest run src/__tests__/lib/images.test.ts` | ✅ rewrite | ⬜ pending |
| UPL-02 | prod-readiness single-decode guard | unit | `bunx vitest run src/__tests__/prod-readiness.test.ts` | ✅ update | ⬜ pending |
| UPL-03 | burst 30/min → 429 `burst_limit` + Retry-After; daily 300 → 429 `daily_limit`; owner exempt daily only; check order; Chicago day DST table | unit | `bunx vitest run src/__tests__/lib/upload-limits.test.ts src/__tests__/api/photos-upload-limits.test.ts` | ❌ W0 | ⬜ pending |
| UPL-04 | `parseTakenAt` / `exifDateToTakenAt`; route stores valid date, null on invalid; no server EXIF parse | unit | `bunx vitest run src/__tests__/lib/taken-at.test.ts` | ❌ W0 | ⬜ pending |
| UPL-05 | create failure → compensating `deleteImageFiles` + 500; processImage partial-put cleanup | unit | `bunx vitest run src/__tests__/api/photos-upload-atomic.test.ts` | ❌ W0 | ⬜ pending |
| UPL-05 | `deletePhoto` DB-first, R2 failure logged and still ok, revalidate always | unit | `bunx vitest run src/__tests__/lib/dashboard-actions.test.ts` | ✅ extend | ⬜ pending |
| UPL-05 | schema `coverPhoto` `onDelete: SetNull`; migration SQL FK + indexes | static + CLI | `bunx vitest run src/__tests__/lib/cover-photo-fk.test.ts && npx prisma validate` | ❌ W0 | ⬜ pending |
| UPL-06 | one blob URL per file; revoked on change/upload/unmount | component | `bunx vitest run src/__tests__/components/upload-form.test.tsx` | ❌ W0 | ⬜ pending |
| D-05 | failure reasons, Retry failed, daily stop, burst pause/resume (fake timers) | component | same file | ❌ W0 | ⬜ pending |
| config | `serverActions.bodySizeLimit` removed | unit | `bunx vitest run src/__tests__/lib/next-config.test.ts` | ✅ update | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/image-sniff.test.ts`, `taken-at.test.ts`, `upload-limits.test.ts`, `cover-photo-fk.test.ts`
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

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
