# Phase 49: Accessibility, Alt Text, Monitoring & Docs - Context

**Gathered:** 2026-12-18
**Status:** Ready for planning

<domain>
## Phase Boundary

Finish v7.0 with UI consistency and accessibility, meaningful alt text on every photo, an external production hydration check, dead-code removal and docs that match the code. Requirements: QUAL-04 (token-only colors, light-theme toasts), QUAL-05 (TanStack Form + zod everywhere), QUAL-06 (auth labels, lightbox dialog, keyboard-reachable photo actions), QUAL-07 (dead code), QUAL-08 (docs sync), QUAL-09 (AI alt text + backfill), QUAL-10 (scheduled hydration check with alerting).

</domain>

<decisions>
## Implementation Decisions

### AI alt-text provider (QUAL-09) — revised 2026-12-18 after research
- **D-01 (revised):** The model is the owner's self-hosted `mlx-community/Qwen3.6-35B-A3B-4bit` on this Mac, which has vision weights. Research showed Claude is not in the Vercel AI Gateway free tier: requests get a 403, and credits must be purchased. The owner chose self-hosting. The existing `com.mlx.general-chat` launchd server on port 8081 runs `mlx_lm`, which is text-only and drops images. So a separate vision server (`mlx-vlm` or equivalent, OpenAI-compatible) serves the same model on a new localhost-only port, e.g. 127.0.0.1:8082.
  - Claude sets it up as a plan step, with the owner's explicit go for each install. The 8081 server, its launchd job and Tailscale stay untouched.
  - It must not keep a second ~19 GB copy of the model resident all the time. The Mac has 64 GB. Start it on demand per worker run, or use another bounded approach; research decides.
  - The owner deleted the unused Qwen3.5-27B and Qwen2.5-7B caches on 2026-12-18. Only Qwen3.6-35B-A3B remains.
  - No AI Gateway, no `ai` package unless research shows it is needed, and no new Vercel env var or secret.
- **D-02 (revised):** The upload route is unchanged. No AI call at upload and no `after()` hook for AI. A new photo has no suggestion until the worker runs, and shows as needing alt text (D-04).
- **D-03 (revised):** Generation runs in a worker on this Mac. It is a project script that:
  - selects live photos that need a suggestion (no suggestion yet, or regeneration requested);
  - reads the medium WebP from R2;
  - calls the local vision server;
  - writes the suggestion to the database. The write must never overwrite reviewed text.

  It uses `.env.local` for database and R2 credentials. Claude never reads or prints the values. It is scheduled by a launchd timer, about every 15 minutes (interval is Claude's discretion), and runs on demand with `bun run alt:generate`.
  - The first run is the backfill of the 19 live photos.
  - Installing the launchd timer on the Mac is a plan step that needs the owner's go.
  - Worktrees cannot run live DB/R2 scripts, so these steps run sequentially on the main checkout.
  - The dashboard "Generate missing" control and the dialog's "Try again" cannot call the model from Vercel. They only mark photos for regeneration, and the worker does the work on its next run. The UI says so plainly.

### Review flow (QUAL-09)
- **D-04:** Review lives in the Photos dashboard (`/dashboard/photos`). Each photo card shows a "Review alt text" badge until its suggestion is handled, and a filter shows only unreviewed photos or photos without alt text. One dialog per photo handles accept, edit and reject for both alt text and caption.
- **D-05:** Before review, the public site uses the AI suggestion as the alt text. It falls back to the current generic text only when no suggestion exists (generation failed or still pending).
- **D-06:** "Reject" opens the edit box empty so the reviewer writes their own, and every photo still ends with meaningful alt text. "Try again" queues a fresh AI suggestion, which the worker (D-03) generates on its next run. Rejecting never silently reverts to the generic text.
- **D-07:** Whoever can already edit the photo can review it: the uploader, plus owner and admin. Reuse the existing photo-edit authorization. No new permission concept. Server actions follow the existing `requireRole` → zod `safeParse` → typed `ActionResult` pattern.

### Alt-text content rules (QUAL-09)
- **D-08:** The AI describes only what is visible. No names, no guesses about identity, age, ethnicity or relationships, even when the title contains names. The prompt must enforce this, and tests pin it in the prompt. Reviewers may add names themselves when editing, since that is their deliberate choice.
- **D-09:** The AI also suggests a caption: a short, warmer line, reviewed in the same dialog. Captions stay dashboard-only. Public components still receive no caption or title (the Phase 47/48 public-exposure guardrails and T-48-21 tests stay green). Alt text is the one new field public components receive.

### Hydration monitor (QUAL-10)
- **D-10:** A GitHub Actions scheduled workflow loads production in headless Chromium (Playwright) and asserts the SEED-007 checks:
  - `window.__next_f` is an array with entries.
  - There are zero `script[type="text/rocketscript"]`.
  - `document.title` contains "The Hudson Family".
  It runs outside Vercel and Cloudflare. It follows Phase 48 workflow hygiene: SHA-pinned actions, `persist-credentials: false`, no `secrets.`, a bun version equal to `packageManager`, and passes the `workflow-hygiene` guard test.
- **D-11:** It runs daily, plus `workflow_dispatch` for manual runs. The time slot is Claude's discretion. Avoid the top of the hour and keep it away from the Audit run at 06:17 UTC.
- **D-12:** Alerting works by auto-opening a GitHub issue. The first failure opens one issue, which notifies the owner through GitHub. Later failures comment on that issue, and the next green run closes it. This needs `issues: write`, granted at job level on this workflow only. The `workflow-hygiene` guard is updated to allow exactly that one exception and still forbid every other `: write`. It uses the built-in `GITHUB_TOKEN`, not a PAT.

### Theme contrast (owner decision 2026-12-18)
- **D-13:** Keep the current brand colors. Measured WCAG AA shortfalls for normal text: `primary-foreground` on `primary` 3.93:1 and `primary` text on linen 3.65:1, `text-dim` 2.99-3.22:1, and `success` on linen 4.38:1 (4.71:1 on card). The owner chose not to darken them. Record them as a known residual in STATE.md. Do not change these token values in this phase. New UI must not add new failing pairings: use `foreground` or `muted-foreground` for new body text, and keep `text-dim` to the existing metadata uses.

### Worker details (settled after the research addendum, 2026-12-18; Claude's recommendations, owner-visible)
- **D-14:** The vision server is `mlx-vlm` 0.8.5 in its own venv, `~/mlx-vlm-venv` (uv, Python 3.12), bound to `127.0.0.1:8082`, with `HF_HUB_CACHE` set to the existing cache and `HF_HUB_OFFLINE=1`, so it reuses the one cached model. The worker starts the server per run and stops it after:
  - it exits before loading anything when there is no work;
  - it refuses to start if port 8082 is busy;
  - it stops the server in `finally` and on signals.

  The Safe Chain 48 h minimum age applies to the uv/pip install, as it does to bun. The install is a checkpoint that needs the owner's go.
- **D-15:** The worker runs from a dedicated clone at `~/Developer/hudsonfam-worker` on `main`, so phase branches in the main checkout never affect it. Bun runs with `--env-file` pointing at the main checkout's `.env.local`, so no secrets are copied. The owner updates the clone by hand with `git pull --ff-only` after merges; there is no auto-pull. The launchd plist uses `StartInterval` equal to `ALT_WORKER_INTERVAL_MINUTES` × 60, plus `ProcessType Interactive`. A test pins the plist interval to the constant. Creating the clone and installing the launchd job are separate checkpoints, each needing the owner's go.
- **D-16:** Worker-written suggestions reach public pages through the existing public cache expiry, within about an hour. There is no revalidate route and no secret on the Mac. Reviewer actions (accept, edit, reject) still invalidate immediately with `updateTag`. The dashboard reads directly, so worker output shows there at once.
- **D-17:** The schema adds six nullable `Photo` columns: `altText`, `captionSuggestion`, `altGeneratedAt`, `altReviewedAt`, `altRequestedAt` (the queue flag) and `altAttemptedAt` (failure cooldown, so a failing photo is not retried every run). `caption` stays the owner-reviewed field. The memorial page renders `caption` publicly, so an AI caption lives in `captionSuggestion` until accepted. The worker write is guarded so it never overwrites reviewed text.
- **D-18:** Execution gates, in order, each needing a separate owner go:
  1. the production migration (`bunx prisma migrate deploy`, never `db push`), before deploying the code that reads the columns;
  2. the uv install of `mlx-vlm`;
  3. creating the worker clone;
  4. the first live run, which is the backfill. Before it, check memory headroom (about 40-45 GB peak with the 8081 job; no other large model resident) and record the real numbers;
  5. the launchd install.

### Memorial captions (orchestrator decision 2026-12-18, after plan check)
- **D-19:** The memorial shows only memorial-specific captions: the memorial reader returns the memorial's own `CollectionPhoto.caption` and no longer falls back to `Photo.caption`. Photo captions are dashboard-only, so the UI-SPEC caption helper "Only shown in the dashboard." is true and stays verbatim. The memorial OG and twitter image alt uses the photo's reviewed or suggested alt text (the same `{ id, alt }` value public pages get), falling back to "In loving memory of Richard Hudson Sr."; it never uses a caption. Live data on 2026-12-18 has 0 photos with a `caption`, so nothing visible changes. This supersedes the D-17 remark that the memorial page renders `caption` publicly; `captionSuggestion` stays separate from `caption` regardless. Planned in 49-10 Task 3 (T-49-47 mitigated).

### Claude's Discretion
- Lightbox: rebuild it on the installed shadcn/Radix `dialog.tsx` (role, focus trap, Escape, focus return), keeping current navigation and the id-only props.
- Photo actions: visible on `:focus-visible` and `:focus-within`, not hover-only, and reachable by Tab.
- Auth inputs: real `<label>`s, using the shared form field components.
- QUAL-04: `src/app/icon.tsx` (Satori cannot read CSS variables) takes colors from a shared token module that mirrors `globals.css`, with a test that the values match. `ui/sonner.tsx` uses the light-theme tokens. Any placeholder SVG hex becomes tokens. Extend the existing color guard test to cover hex and rgb in `.tsx`.
- QUAL-05: migrate every remaining non-TanStack form (scout found login, signup, forgot, reset, invite, and possibly collection-form: verify) to `@tanstack/react-form` + `src/lib/schemas.ts`, keeping existing behaviour and error copy.
- QUAL-07: find dead code with the project's analyzer tooling (fallow or knip) plus audit raw #79, and remove only what is proven unused. Never remove shadcn `ui/` components (CLAUDE.md rule).
- QUAL-08: update STATE.md, PROJECT.md and the `globals.css` comments in commits. CLAUDE.md is gitignored: edit it locally and never commit it. Fix the stale facts in DOC-01 and DOC-02. Keep "no `.env.example`".
- The schema for alt text and review state (column names, enum vs timestamp) is Claude's discretion. It needs a Prisma migration, and applying it to production needs the owner's explicit go for that migration.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and audit
- `.planning/REQUIREMENTS.md` (QUAL-04..QUAL-10): requirement text
- `.planning/ROADMAP.md` §"Phase 49": goal and success criteria 1-5
- `.planning/v7.0-AUDIT.md` rows QA-04, QA-05, QA-06, QA-07, QA-08, DOC-01, DOC-02: audit findings and file pointers
- `.planning/research/v7.0-audit-raw.json`: raw audit data (#79 lists the dead code)

### Seeds
- `.planning/seeds/SEED-002-qwen-photo-captions.md`: original caption/alt idea. The provider is the self-hosted Qwen3.6-35B-A3B on this Mac (revised D-01), with a vision server and a Mac-side worker.
- `.planning/seeds/SEED-007-cloudflare-rocket-loader-synthetic.md`: hydration check spec and history. The alert channel is now a GitHub issue (D-12), not ntfy.

### Prior phase decisions that constrain this phase
- `.planning/phases/48-tests-ci-automation/48-CONTEXT.md`: workflow hygiene (D-03 persist-credentials, SHA pins, permissions) and the audit gate
- `src/__tests__/lib/workflow-hygiene.test.ts`: guard to extend for the hydration workflow's `issues: write`
- `.planning/phases/47-correctness-data-integrity/47-CONTEXT.md`: soft delete, photo queries, public id-only props
- `.planning/STATE.md`: recorded decisions, residual risks (60-day scheduled-workflow auto-disable)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/components/ui/dialog.tsx` (Radix) for the lightbox and the alt-text review dialog
- `src/lib/form-utils.tsx` plus the existing TanStack forms (e.g. upload, collection) as the migration pattern
- `scripts/` Bun scripts with `.env.local` (e.g. `scripts/regen-thumbnails.ts`) as the pattern for the Mac-side worker. `scripts-guard.test.ts` forbids hard-coded ids in `scripts/`.
- `src/lib/photo-queries.ts` public readers, which filter `published: true`, exclude trashed photos and return id-only shapes. Add alt text there deliberately.

### Established Patterns
- Public components receive `{ id }` only. Tests assert that title and caption never render publicly (album grid, lightbox).
- Server actions: `requireRole` → zod `safeParse` → `ActionResult` codes, and cache tags via `src/lib/cache-tags.ts`.
- Colors come only from `globals.css` `@theme`. A no-gradients test exists.

### Integration Points
- `src/app/api/photos/route.ts` (upload): unchanged by D-02. New rows simply start without a suggestion.
- `src/lib/images.ts`: the medium derivative is the natural input image for the model (small, already WebP)
- `src/app/(dashboard)/dashboard/photos/page.tsx`, `photo-actions.tsx`: badge, filter, review dialog
- Public alt sites: `album-photo-grid.tsx`, `photo-grid-preview.tsx`, `lightbox.tsx` (each currently uses "The Hudson Family photo")
- `src/components/ui/sonner.tsx`, `src/app/icon.tsx`: QUAL-04
- `prisma/schema.prisma` `Photo`: has `title` and `caption`, no alt text field

</code_context>

<specifics>
## Specific Ideas

- Example alt text: "Two adults and a child laughing on a beach at sunset". It is descriptive and has no names.
- Monitor assertions follow SEED-007 exactly.
- Owner constraints: no recurring cost beyond the free tier, no multi-step owner setup, no new secrets.

</specifics>

<deferred>
## Deferred Ideas

- Upload publishes immediately (older deferred item). Not in this phase.
- More hydration-check pages and faster cadence: the owner chose daily. Revisit only if a regression slips through.

</deferred>

---

*Phase: 49-accessibility-alt-text-monitoring-docs*
*Context gathered: 2026-12-18*
