---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 06
subsystem: infra
tags: [security, next-image, config, pr-a]
requires: [42-05]
provides:
  - "next.config.ts images is exactly { unoptimized: true } (no remotePatterns, formats or images.unsplash.com)"
  - "next-config.test.ts SEC-05 guard (allows only the A1 fallback localPatterns: [])"
  - "self-hosted next start answers /_next/image with 404"
affects: [42-08]
tech-stack:
  added: []
  patterns: [config guard test alongside D-12 block]
key-files:
  created: []
  modified: [next.config.ts, src/__tests__/lib/next-config.test.ts]
decisions:
  - "SEC-05: images.unoptimized true with no remote sources; per-component unoptimized props kept (D-10, no component changes)"
requirements-completed: [SEC-05]
duration: ~6min
completed: 2026-12-08
---

# Phase 42 Plan 06: Disable /_next/image optimizer (SEC-05) Summary

The `images` block in `next.config.ts` is now `{ unoptimized: true }`. remotePatterns (thehudsonfam.com and the unused images.unsplash.com) and formats are gone. A guard test pins this shape, and a self-hosted `next start` answers `/_next/image` with 404.

## Commits

| Commit | Message | Files |
|---|---|---|
| 975e152 | fix(42-06): disable /_next/image optimizer (images.unoptimized) | next.config.ts, src/__tests__/lib/next-config.test.ts |

## Task 1: Config and guard test

- Preflight: the working-tree package.json was cmp-equal to overlay(HEAD a4dd88e, target), and target was cmp-equal to owner-target-package.json. Nothing was staged.
- RED: with the HEAD next.config.ts, Tests 4 (`unoptimized` is true) and 5 (no extra keys) failed, Test 6 passed vacuously (2 failed, 4 passed).
- GREEN: the `// Image optimization` block was replaced by `images: { unoptimized: true }` under the SEC-05 why-comment. 6/6 pass.
- Gates: `bun run lint` exits 0 with 0 warnings, `bun run typecheck` exits 0, and `bun run test` passes 44 files / 691 tests.
- Acceptance greps (comments excluded): `unoptimized: true` prints 1, and `remotePatterns|formats|unsplash` prints 0.
- `git show --stat HEAD` lists exactly the two files.

## Task 2: Source audit (D-10)

`grep -rln "from \"next/image\"\|from 'next/image'" src` lists 10 files with 13 `<Image>` elements. Every one already sets `unoptimized`, so none was ever routed through `/_next/image`, and SEC-05 changes nothing at render time. No component was changed.

| File | Line | src expression | `unoptimized` prop | Derivative |
|---|---|---|---|---|
| src/app/(public)/richard-hudson-sr/page.tsx | 192 | `` `/api/images/${heroPhoto.photo.id}?size=medium` `` | yes | medium (1200px) |
| src/app/(public)/photos/page.tsx | 63 | `` `/api/images/${coverPhotoId}?size=thumbnail` `` | yes | thumbnail (400px) |
| src/app/(dashboard)/dashboard/page.tsx | 95 | `` `/api/images/${photo.id}?size=thumbnail` `` | yes | thumbnail |
| src/app/(dashboard)/dashboard/memorial/media/photo-library-picker.tsx | 69 | `` `/api/images/${photo.id}?size=thumbnail` `` | yes | thumbnail |
| src/app/(dashboard)/dashboard/photos/page.tsx | 92 | `` `/api/images/${photo.id}?size=thumbnail` `` | yes | thumbnail |
| src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx | 148 | `URL.createObjectURL(file)` | yes | unchanged (per-component unoptimized); local blob preview |
| src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx | 211 | `r.thumbnailUrl` | yes | unchanged (per-component unoptimized); value is `` `/api/images/${photo.id}?size=thumbnail` `` from src/app/api/photos/route.ts:233 |
| src/components/dashboard/sortable-photo-grid.tsx | 122 | `` `/api/images/${item.photoId}?size=thumbnail` `` | yes | thumbnail |
| src/components/dashboard/sortable-photo-grid.tsx | 170 | `` `/api/images/${item.photoId}?size=thumbnail` `` | yes | thumbnail |
| src/components/dashboard/sortable-photo-grid.tsx | 209 | `` `/api/images/${String(value)}?size=thumbnail` `` | yes | thumbnail |
| src/components/public/lightbox.tsx | 182 | `` `/api/images/${photo.id}?size=medium` `` | yes | medium |
| src/components/public/album-photo-grid.tsx | 34 | `` `/api/images/${photo.id}?size=thumbnail` `` | yes | thumbnail |
| src/components/public/photo-grid-preview.tsx | 22 | `` `/api/images/${photo.id}?size=thumbnail` `` | yes | thumbnail |

There are no `<Image>` elements without `unoptimized` and no static assets served through next/image, so no D-10 deviation applies. `/api/images/[...path]/route.ts` accepts `thumbnail`, `medium` and `original` (default `medium`).

## Task 2: Build and self-hosted probe

- `bun run build`: exit 0. The log has no warning or error lines (scratchpad log `/private/tmp/claude-501/s/719011484484/scratchpad/build-42-06.log`). It ran on Next.js 16.5.0 with a read-only prerender against Neon, as in 42-02.
- `test ! -e AGENTS.md` passed.
- I started `bunx next start -p 3100` in the background; it was ready in 62ms. Readiness was confirmed with curl `--retry-connrefused` on `/login`, which returned 200.
- Probe: `curl -s -o /dev/null -w "%{http_code} %{content_type}" "http://localhost:3100/_next/image?url=%2Fapi%2Fimages%2Fprobe%3Fsize%3Dthumbnail&w=640&q=75"` printed, verbatim:

```
404 text/html; charset=utf-8
```

- Server stopped with SIGTERM (pid 59309, exit 143). `lsof -i :3100` then returned nothing (exit 1).
- The Vercel platform probe (A1) is still required on the PR A preview in 42-08, with `localPatterns: []` as the fallback.

## End state

- `git status --porcelain` shows only ` M .gitignore`, ` M CLAUDE.md`, ` M package.json` plus this SUMMARY.
- package.json is cmp-equal to overlay(HEAD 975e152, target). bun.lock matches HEAD.

## Deviations from Plan

1. **[Rule 1 - Lint] Test 5 uses `Object.keys` filtering instead of rest destructuring.** The first draft destructured `unoptimized`/`localPatterns` into unused bindings, which raised 2 `no-unused-vars` warnings. The rewrite asserts that the keys other than `unoptimized` and `localPatterns` equal `[]`, which is the same check. RED was re-run against the HEAD config and still failed Tests 4 and 5.
2. **Readiness wait.** No Monitor tool was available, and foreground sleep is blocked. Readiness used one `curl --retry 30 --retry-delay 1 --retry-connrefused` call instead.
3. **TDD single commit.** As the plan specifies, RED and GREEN landed in one `fix(42-06)` commit. RED was shown by running the new tests against the HEAD config before the change.

## Known Stubs

None.

## Self-Check: PASSED

- Commit 975e152 exists on milestone/v7.0-hardening.
- next.config.ts and src/__tests__/lib/next-config.test.ts are present. The probe line is recorded, port 3100 is free and AGENTS.md is absent.
