---
phase: 49-accessibility-alt-text-monitoring-docs
verified: 2026-12-19T19:00:00Z
status: passed
score: 5/5 roadmap success criteria verified; 112 plan truths checked (106 verified as written, 5 superseded by review-fix deviations that serve the goal better, 1 pending merge)
overrides_applied: 0
human_verification:
  - test: "Keyboard and screen-reader pass of the album lightbox (VoiceOver + Safari, and Chrome): open a thumbnail, Tab around, ArrowLeft/ArrowRight, Escape, backdrop click"
    expected: "Announced as dialog 'Photo viewer' with its description; focus starts on Close and stays inside; the counter is announced; Previous and Next at the ends are announced as dimmed and keep focus; Escape and a backdrop click close and focus returns to the opening thumbnail, whose name reads 'Photo i of n: <alt text>'"
    why_human: "jsdom/happy-dom tests prove the wiring; real AT announcement and focus-ring visibility need a person"
  - test: "Photos dashboard on a real touch device (phone or iPad) and with keyboard only on desktop"
    expected: "Actions menu, picker Add, sortable drag handle and remove controls are visible without hover on touch and appear on Tab focus on desktop; focus rings are visible"
    why_human: "[@media(hover:none)] and focus-within visibility are visual; Claude-in-Chrome cannot emulate real touch"
  - test: "Alt-text review dialog end to end on the preview or production after the close-out PR merges: Accept, edit then Save changes, Reject, Use suggestion, Try again, Edit alt text on a reviewed photo, Queue missing"
    expected: "Accept stores the shown text; Reject empties alt text and keeps an owner-written caption (CR-B01); Try again shows the queued notice; reviewed photos show 'Edit alt text' with only Cancel and Save; public page alt changes immediately after a review; Queue missing toasts the count"
    why_human: "Logic flagged 'requires human verification' by the fixer (CR-B01, WR-B02, WR-B07); needs a real session against the live DB"
  - test: "Read the 19 backfilled alt texts and caption suggestions in /dashboard/photos"
    expected: "Each is a meaningful, accurate description of the photo with no names or relationship words"
    why_human: "Meaningfulness and accuracy of AI text is a judgment call; the forbidden-word count only proves absence of listed words"
  - test: "Visual check of toasts (success, error, default) and of the new input-border edge on auth and dashboard forms"
    expected: "Light theme toasts on the popover surface with warm shadow; input edges clearly visible; nothing looks off-brand"
    why_human: "Visual appearance"
  - test: "After the close-out PR merges, watch ~/Library/Logs/hudsonfam-alt-worker/worker.log across two scheduled runs"
    expected: "One 'alt-worker-run: updated 0547b8d -> <merge>' line, then idle runs add nothing (the --quiet fix)"
    why_human: "Depends on the merge and on launchd timing; the installed clone still runs pre-fix code (it logged 2 lines on each of its 3 idle runs so far)"
  - test: "Logic review of WR-A01 (altCandidateWhere vs isCandidate) and WR-A02 (infrastructure-failure batch stop) in src/lib/alt-text-worker.ts"
    expected: "Cooled-down failures cannot starve queued photos; a dead vision server does not consume queued Try again requests"
    why_human: "Fixer marked both 'needs a human to check the logic'"
---

# Phase 49: Accessibility, Alt Text, Monitoring & Docs Verification Report

**Phase Goal:** The UI is consistent and accessible, every photo has meaningful alt text, production hydration is monitored, and docs match reality
**Verified:** 2026-12-19
**Status:** passed (human items approved by the owner 2026-12-20)
**Re-verification:** No (initial verification)
**Branch verified:** phase/49-closeout-3 at 6fc280d (50 commits ahead of origin/main 0547b8d; the 49-REVIEW fixes are local, not yet pushed or merged)

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | No `.tsx` file contains hardcoded color names or hex/rgb values, toasts use light-theme tokens, and every form uses `@tanstack/react-form` with schemas from `src/lib/schemas.ts` | VERIFIED | `grep` over `src/**/*.tsx` (non-test) for `#hex`, `rgb(`, `hsl(`, `oklch(` and raw Tailwind palette utilities: 0 hits. `src/app/icon.tsx` takes `PRIMARY`/`PRIMARY_FOREGROUND` from `src/lib/theme-tokens.ts` (pinned to globals.css by theme-tokens.test.ts); placeholder SVG route uses `MUTED`/`TEXT_DIM`. `ui/sonner.tsx`: `theme="light"`, every `--*-bg/text/border` is `var(--…)`. All 7 files containing a `<form>` (login, forgot, reset, signup-form, invite-form, alt-text-review, collection-form) call `useZodForm(` (→ `useForm` from @tanstack/react-form in `src/lib/form-utils.tsx`) with a schema imported from `@/lib/schemas`. No `react-hook-form` anywhere. Guards: no-raw-colors, forms-guard, theme-tokens tests pass. |
| 2 | Auth inputs have labels, the lightbox is an accessible dialog (role, focus trap, Escape), and photo actions are keyboard-reachable and visible on focus | VERIFIED | Every auth input has `<Label htmlFor>` matching its `id` (login-email/password, forgot-email, reset-password, signup-name/email/password, invite-email); `Input` wires `aria-invalid` + `aria-describedby` to the error id. `src/components/public/lightbox.tsx` is a Radix `Dialog` with `DialogTitle` "Photo viewer", `DialogDescription`, focus to Close on open, focus return to the opener via `onCloseAutoFocus`, 44px named controls, arrow-key navigation. lightbox.test.tsx covers Escape + focus return and Tab trap. Photos page actions wrapper: `group-focus-within:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:opacity-100`; trigger `aria-label="Actions for {name}"`, id `photo-actions-{id}`. Picker Add and sortable handle/remove use the same focus/touch visibility; no hover-only opacity remains on dashboard photo controls. |
| 3 | New uploads receive an AI caption and alt text the owner can accept, edit or reject, and existing photos are backfilled so every photo has alt text | VERIFIED (human checks listed) | Schema: 6 nullable Photo columns + additive migration `20261218120000_photo_alt_text` (applied in production per orchestrator). Worker: `scripts/alt-text-worker.ts` + `src/lib/alt-text-worker.ts` (candidate query, guarded `updateMany` that never overwrites reviewed text), `alt-text-prompt.ts` (D-08 no-names rules, schema-constrained, control/bidi stripped), `alt-text-server.ts` (127.0.0.1:8082, 4-key env). LaunchAgent `com.thehudsonfam.alt-text-worker` is loaded (`launchctl print`: run interval 900 s, runs = 3, last exit 0, RunAtLoad false) and runs from the clone at 0547b8d on main. Review: `alt-text-review.tsx` dialog (Accept / Save changes / Reject / Try again / Use suggestion / Edit alt text) → `src/lib/photo-alt-actions.ts` (`requireRole` → zod `safeParse` → `ActionResult`, `canEditPhoto`, `updateTag(PUBLIC_PHOTOS_TAG)`). Dashboard filter `?alt=`, counts and Queue missing on `/dashboard/photos`. Public data flow: `photo-queries.ts` selects `{ id, altText }` only → `toPublicPhoto` → `alt={photo.alt ?? GENERIC_ALT}` in album grid, homepage preview and lightbox. Backfill: 19/19 live photos have suggestions (orchestrator production fact). |
| 4 | A scheduled external check confirms production hydrates (`window.__next_f`, no `text/rocketscript`, correct title) and alerts the owner on failure | VERIFIED | `.github/workflows/hydration.yml`: cron `41 7 * * *` + `workflow_dispatch`, SHA-pinned actions, `persist-credentials: false`, bun 1.4.5 = packageManager, `issues: write` at job level only. `scripts/hydration-check.mjs` `evaluate()` spot-checked: clean snapshot → `[]`; bad snapshot → runtime-not-started, hydration error, rocketscript found, title missing. The `__next_f` assertion is "array whose push was replaced by the Next runtime" rather than "has entries", because Next 16.5 empties `__next_f` after consuming it; this is stricter, not weaker. `scripts/hydration-alert.cjs` opens/comments/closes one issue. Production: run 2 succeeded and closed issue 40 (orchestrator fact), which also proves the open path. |
| 5 | Audit-identified dead code is removed, and `CLAUDE.md`, `STATE.md`, `PROJECT.md` and `globals.css` comments match the codebase | VERIFIED (one minor drift noted) | Gone: `featured-recipes.ts`, `ui/delete-button.tsx`, `metric-card.tsx`, `widget-card.tsx`, `field-validation.ts`, `postFormSchema`/`updateFormSchema`, `setPhotoPublished`, `deleteInvite`, `publishedFlagSchema`. `src/components/ui` = 41 files, `src/components/public` = 15, matching CLAUDE.md and PROJECT.md. PROJECT.md versions (Next 16.5.1, Tailwind 4.3.5) match package.json; light-only theme and alt-text worker/hydration monitor documented. STATE.md has the D-13 residual (four measured pairs), D-16 lag, 60-day disable note. globals.css: no dark-theme or job-pipeline comments. docs-sync.test.ts passes. Drift: local CLAUDE.md "Custom tokens" does not list the new `input-border` alias added by WR-C09 (warning below). |

**Score:** 5/5 roadmap success criteria verified.

### Plan must-have truths (49-01 .. 49-23)

All 112 plan truths were checked against the code, the hermetic test run, `launchctl print`, the worker clone and the orchestrator's production facts. Deviations:

| Plan truth | Current behavior | Judgment |
|------------|------------------|----------|
| 49-10: Previous/Next are `disabled` at the ends | `aria-disabled` (WR-B03) | Better: a focused disabled button drops focus to `<body>` and breaks the trap and arrow keys |
| 49-10: thumbnails named "View photo {i} of {n}" | Name from content: "Photo i of n: {alt}" (WR-B06) | Better: the aria-label hid the alt text the phase exists to deliver |
| 49-12: Reject clears both fields | Reject clears alt text; an owner-written caption is kept (CR-B01) | Consistent with D-06 (reject never silently loses reviewed content); alt text still must be written before Save |
| 49-13: Queue missing pending state `disabled` | `aria-disabled` + `aria-busy` (WR-B05) | Better: keeps focus |
| 49-11: VLM log in the OS temp dir | `~/Library/Logs/hudsonfam-alt-worker/vlm.log`, O_NOFOLLOW, 0600, rotated (IN-A03) | Better: not a shared temp dir |
| 49-08 / 49-23: idle run logs nothing | Code on this branch: `--quiet` passed by `alt-worker-run.sh`; `altRunReport` returns no lines for 0 candidates. Installed clone (0547b8d) predates it and logged 2 lines on each of 3 runs | Pending merge; the clone self-updates on the next run after merge (warning) |

D-15's "owner updates the clone by hand" was superseded on main by PR #42 (self-updating wrapper with Safe Chain and rollback); STATE.md and the script header document the new procedure.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/theme-tokens.ts` | Literal token mirror | VERIFIED | Used by icon.tsx and placeholder route; pinned by test |
| `prisma/migrations/20261218120000_photo_alt_text/migration.sql` | Additive 6-column migration | VERIFIED | One ALTER TABLE ADD COLUMN; no schema change on the branch since |
| `src/lib/alt-text-{config,prompt,server,state,worker,launchd,vlm-log}.ts` | Worker core | VERIFIED | Imported by the script, dashboard and actions |
| `scripts/alt-text-worker.ts`, `scripts/alt-worker-run.sh`, `scripts/render-alt-worker-plist.ts` | CLI, launchd wrapper, plist renderer | VERIFIED | Hermetic smoke: `--bogus` prints usage, exit 1; no env lists missing names only, exit 1; plist renders, `plutil -lint` OK, StartInterval 900, RunAtLoad false, ProcessType Interactive |
| `src/lib/photo-alt-actions.ts` | Review/retry/queue actions | VERIFIED | Wired from alt-text-review.tsx and queue-missing-button.tsx |
| `src/app/(dashboard)/dashboard/photos/{alt-text-review,queue-missing-button}.tsx` | Review UI | VERIFIED | Rendered per card on page.tsx gated by `canEditPhoto`; Queue missing for admins |
| `src/components/public/lightbox.tsx` | Radix dialog lightbox | VERIFIED | Used by album-photo-grid.tsx |
| `.github/workflows/hydration.yml`, `scripts/hydration-check.mjs`, `scripts/hydration-alert.cjs` | Monitor | VERIFIED | Run 2 green in production |
| `src/__tests__/lib/{no-raw-colors,forms-guard,docs-sync,workflow-hygiene,alt-text-worker-guard,theme-tokens,theme-globals}.test.ts` | Drift guards | VERIFIED | All pass |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| photo-queries.ts | public components | `select { id, altText }` → `toPublicPhoto` → `photo.alt` | WIRED |
| alt-text-review.tsx | photo-alt-actions.ts | `reviewAltText` / `retryAltText` imports + calls | WIRED |
| photo-alt-actions.ts | public cache | `updateTag(PUBLIC_PHOTOS_TAG)` + `revalidatePath` | WIRED |
| photos/page.tsx | alt-text-state.ts | `altFilterWhere(filter)` for list and counts | WIRED |
| worker script | Prisma / R2 / vision server | `altCandidateWhere`, guarded `updateMany`, `GetObjectCommand` medium key, `startVisionServer` | WIRED |
| LaunchAgent | worker clone | `/bin/sh alt-worker-run.sh bun <main>/.env.local`, cwd = clone | WIRED (loaded, 3 runs, exit 0) |
| hydration.yml | hydration-check.mjs → hydration-alert.cjs | report file + `CHECK_OUTCOME` | WIRED |
| auth forms | schemas.ts | `useZodForm({ schema: <x>FormSchema })` | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| album-photo-grid / lightbox / photo-grid-preview | `photo.alt` | `Photo.altText` via photo-queries (published, not deleted) | Yes: 19/19 backfilled | FLOWING |
| Photos dashboard badges/filter | `altReviewState(row)`, counts | Prisma counts with `altFilterWhere` | Yes | FLOWING |
| Memorial OG alt | `firstPhoto.alt` | `getPublicMemorialPhotos` (`CollectionPhoto.caption` only, D-19) | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full suite, no env file | `env -i PATH HOME bun --no-env-file x vitest run` | 131 files, 2207 tests passed | PASS |
| Typecheck | `bun run typecheck` | exit 0 | PASS |
| Lint | `bun run lint --max-warnings=0` | exit 0 | PASS |
| Hydration evaluate | `node -e` import `evaluate` with clean and broken snapshots | `[]` and 4 named failures; `#418` detected | PASS |
| Plist renderer | `bun --no-env-file scripts/render-alt-worker-plist.ts ...` + `plutil -lint` | OK, 900 s interval | PASS |
| Worker CLI | `--bogus`; no env | usage exit 1; names-only missing env exit 1 | PASS |
| LaunchAgent | `launchctl print gui/$UID/com.thehudsonfam.alt-text-worker` | loaded, interval 900, runs 3, last exit 0 | PASS |

### Probe Execution

Step 7c: no `scripts/*/tests/probe-*.sh` exist and no plan declares a probe. SKIPPED.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| QUAL-04 | 49-01 | Token-only colors, light toasts | SATISFIED | SC 1 |
| QUAL-05 | 49-04, 49-07 | TanStack Form + schemas.ts | SATISFIED | SC 1 |
| QUAL-06 | 49-04, 49-05, 49-07, 49-10 | Auth labels, lightbox dialog, keyboard photo actions | SATISFIED (AT check is human) | SC 2 |
| QUAL-07 | 49-14 | Dead code removed | SATISFIED | SC 5 |
| QUAL-08 | 49-15 | Docs match code | SATISFIED (one minor local CLAUDE.md drift) | SC 5 |
| QUAL-09 | 49-02, 03, 08-13, 16, 17, 21-23 | AI alt text + review + backfill | SATISFIED (meaningfulness is human) | SC 3 |
| QUAL-10 | 49-06, 18-20 | Scheduled hydration check + alert | SATISFIED | SC 4 |

All seven IDs appear in plan frontmatter; no orphaned Phase 49 requirement. REQUIREMENTS.md still shows QUAL-04, 06, 08, 09, 10 as `[ ]` / Pending; the orchestrator updates that at phase close.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (138 files changed since 2026-12-17) | - | TBD/FIXME/XXX | none | Only prose hits in an old docs/superpowers plan, not code |
| `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx` | 317, 341 | `<label>` with no `htmlFor`; the Collection Select trigger and the file input are not named by their visible labels | Warning | Dashboard a11y gap outside the QUAL-06 wording (auth inputs, lightbox, photo actions); file not touched this phase |
| `src/components/dashboard/data-table.tsx` | 69 | Members "Filter members..." `Input` has a placeholder but no label or aria-label | Warning | Same class as above; not in QUAL-06 scope |
| local `CLAUDE.md` (untracked) | Color System | `input-border` alias (WR-C09) missing from "Custom tokens" | Info | One-line local edit; fixer already flagged it |

### Human Verification Required

1. **Lightbox with a screen reader and keyboard.** Open an album thumbnail, Tab around, use the arrows, Escape, click the backdrop. Expected: announced as "Photo viewer" with its description, focus trapped, ends announced as dimmed, focus returns to the "Photo i of n: alt" thumbnail. Why human: real AT output and visible focus.
2. **Photos dashboard on real touch and keyboard.** Expected: actions, Add, drag handle and remove visible without hover on touch and on Tab focus on desktop. Why human: visual; no real touch emulation.
3. **Review dialog end to end after merge.** Accept, Save changes, Reject (owner caption kept), Use suggestion, Try again, Edit alt text, Queue missing. Why human: CR-B01, WR-B02 and WR-B07 logic flagged for a human; needs the live DB.
4. **Read the 19 backfilled alt texts and caption suggestions.** Expected: accurate, meaningful, no names or relationship words. Why human: judging quality.
5. **Toasts and the input edge, visually.** Expected: light popover toasts and clearly visible on-brand input borders. Why human: visual.
6. **Worker log after merge.** Expected: one `updated 0547b8d -> <merge>` line, then silent idle runs. Why human: depends on the merge and launchd timing.
7. **Logic review of WR-A01 and WR-A02** in `src/lib/alt-text-worker.ts`. Why human: flagged by the fixer.

### Gaps Summary

No blocking gaps. All five roadmap success criteria and all seven requirement IDs are backed by real, wired code, and the guard tests pass in a hermetic run (131 files, 2207 tests; typecheck and lint clean). The 49-REVIEW fixes that depart from UI-SPEC (CR-B01, WR-B03, WR-B05, WR-B06, IN-A03) serve the goal better than the original spec.

Open items, none blocking:
- The 50 review-fix commits on phase/49-closeout-3 are not yet in production or in the worker clone. Until they merge, production runs the pre-review dialog, which can replace or erase an owner caption (CR-B01), and each idle worker run logs two lines.
- Two unlabeled dashboard controls (upload form, members filter) sit outside the QUAL-06 wording but count against "the UI is accessible". They are a cheap follow-up.
- The local CLAUDE.md is missing the `input-border` token.

---

_Verified: 2026-12-19_
_Verifier: Claude (gsd-verifier)_

## Orchestrator follow-up (after this report)

- The two unlabeled dashboard controls in "Warnings" are fixed in fabfb63. The upload form's Collection select and file input now have shadcn `Label htmlFor` tied by id. The DataTable filter has an `aria-label` ("Filter members"). Both have tests, and no raw `<label>` remains outside `components/ui`.
- The local CLAUDE.md custom-token list now names `input-border`. The file is untracked, so this was not committed.
- REQUIREMENTS.md: QUAL-04, 06, 08, 09 and 10 get marked Complete when the phase completes, after the owner approves the human items.
- 2026-12-20: PR #43 merged as 4bcddbc and deployed to production; the worker clone self-updated and its next idle run logged nothing. The owner approved all seven human verification items; status moves to passed.
