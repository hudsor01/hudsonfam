---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 15
subsystem: docs
tags: [docs, state, project, claude-md, drift-guard]
requires: [49-14]
provides:
  - PROJECT.md, STATE.md and globals.css comments matching the code (QUAL-08)
  - src/__tests__/lib/docs-sync.test.ts committed-doc drift guard
  - D-13 contrast residual and alt-text/monitoring operations recorded in STATE.md
affects: [49-18]
key-files:
  created:
    - src/__tests__/lib/docs-sync.test.ts
  modified:
    - .planning/PROJECT.md
    - .planning/STATE.md
    - src/styles/globals.css
metrics:
  tasks: 2
  files: 4
requirements-completed: []
---

# Phase 49 Plan 15: Docs match the code Summary

Committed docs now state the real versions, routes and operations, the D-13 contrast residual and the worker/monitor procedures are recorded, and a Vitest guard pins the facts. QUAL-08 is NOT marked complete: 49-18 also lists it.

## Commits

- 1b00edf docs(49-15): STATE, PROJECT and theme comments match the code; D-13 residual recorded (QUAL-08)
- fb2ab81 docs(49-15): PROJECT.md alt-text line matches the schema (QUAL-08)

## RED proof

`49-15-red.log`: docs-sync run before any doc change failed 12 of 15 assertions (versions, stale (admin), light/dark, Events nav, worker/monitor, D-13, worker ops, tsc row, job pipeline). The 3 that passed were the negative checks (no `/Users/`, in both docs).

## Gate

Final P-GATE: lint 0 warnings, typecheck 0, 128 files / 2085 tests passed. Task 1 targeted run (docs-sync, theme-globals, no-gradients): 3 files / 41 tests passed. globals.css diff is comment-only.

## What changed

- PROJECT.md: Next.js 16.5.1, Tailwind CSS v4.3.5, Prisma 7, 41 ui files, light-only, nav Home · Recipes · Photos · In Memory, no admin group, Resend, Playwright, alt-text worker, hydration monitor, CI workflows and the 60-day caveat, milestone progress through Phase 49, resolved tsc debt line, last-updated date. Historical v5.0/v4.0 lines annotated rather than rewritten.
- STATE.md: "What's Done"/"What's Next" updated; new "Known residuals" (D-13 four pairs, tokens unchanged by owner decision; open `mdx` unlisted-dependency item from 49-14, no dependency changed) and "Operations" (D-16 lag, 60-day disable for audit and hydration, worker clone/update/log/stop with `~` paths, `alt:plist --` separator, Bun auto-loading `.env.local` and the `env -i` smoke form, 48-01 note resolved by 92d7873 with the 30 s `LIVE_DB_TIMEOUT_MS`).
- globals.css: line-34 palette comment no longer mentions the job pipeline.

## Pruned STATE.md rows (premise checked)

- "6 tsc errors in nav-footer.test.ts": PRUNED. `bun run typecheck` exits 0 (log `49-15-tsc-pre.log`); typecheck is a CI gate.
- "43 WR-04" (failed upload attempts not counted): KEPT. `checkUploadLimits` in `src/lib/upload-limits.ts` still counts stored `Photo` rows only, so the premise is still true.
- Other deferred rows left alone (premises not disproved).

## Local CLAUDE.md (gitignored, never staged; `git check-ignore CLAUDE.md` prints it, `git status --porcelain CLAUDE.md` empty)

Facts changed: commands in bun form plus `typecheck` and `alt:generate`; Next.js 16.5.1; Tailwind CSS v4.3; react-table 9; ui count 41 files (39 shadcn plus `section-header`, `sortable`); public components 15; route tree (public, auth, dashboard, api); dashboard primitives list; `R2_PUBLIC_URL` line removed (no reference in src or scripts); `PublicPhoto` is `{ id, alt }`; test commands and CI workflows `{ci,audit,hydration}.yml`; new "Alt text" and "Monitoring" sections; "Current:" line now v7.0 Phase 49. Env list compared with `src/lib/env.ts`: names match. No `.env.example` added.

## Decisions

- Public alt: the schema shows `altText` is the public alt (AI suggestion until reviewed), so docs say that, not "reviewed only". First draft of PROJECT.md/CLAUDE.md said otherwise; corrected in fb2ab81 before close.

## Deviations from Plan

- [Rule 1 - Bug] Doc claim about reviewed-only public alt text contradicted `prisma/schema.prisma`; fixed (fb2ab81).
- The plan listed `.planning/STATE.md` progress frontmatter as gsd-sdk-owned; untouched in task commits.

## Open items for the owner

- fallow reports `mdx` as an unlisted dependency (resolves only via transitive `@types/mdx`); no change made.

## Known Stubs

None.

## Self-Check: PASSED
