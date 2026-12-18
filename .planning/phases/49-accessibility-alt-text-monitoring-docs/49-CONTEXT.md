# Phase 49: Accessibility, Alt Text, Monitoring & Docs - Context

**Gathered:** 2026-12-18
**Status:** Ready for planning

<domain>
## Phase Boundary

Finish v7.0 with UI consistency and accessibility, meaningful alt text on every photo, an external production hydration check, dead-code removal and docs that match the code. Requirements: QUAL-04 (token-only colors, light-theme toasts), QUAL-05 (TanStack Form + zod everywhere), QUAL-06 (auth labels, lightbox dialog, keyboard-reachable photo actions), QUAL-07 (dead code), QUAL-08 (docs sync), QUAL-09 (AI alt text + backfill), QUAL-10 (scheduled hydration check with alerting).

</domain>

<decisions>
## Implementation Decisions

### AI alt-text provider (QUAL-09)
- **D-01:** Vercel AI Gateway with a Claude vision model. On Vercel it authenticates through the project's OIDC token, so the owner creates no API key. No new secret is expected; if research finds one is unavoidable, stop and bring it back to the owner instead of adding it. Research must confirm the AI Gateway free monthly credit terms, whether any one-time dashboard step is needed (which would be an owner action on their go), and the exact gateway model id. Model choice is Claude's discretion: the cheapest current Claude model with good vision quality.
- **D-02:** Generation runs in the background right after upload, via `after()`, like the email sends. The upload response time is unchanged, and an AI failure, timeout or exhausted credit never fails or slows an upload. A failed generation leaves the photo without a suggestion and visible as "needs alt text" in the review filter (D-04).
- **D-03:** Backfill of existing photos (19 live today, all published, none with a caption) must run on Vercel, not from the owner's machine. No local keys or `vercel env pull` steps. Use an owner-triggered server action, e.g. a "Generate missing" control in the review filter. The same code path serves new uploads and the backfill, and "Try again" (D-06).

### Review flow (QUAL-09)
- **D-04:** Review lives in the Photos dashboard (`/dashboard/photos`). Each photo card shows a "Review alt text" badge until its suggestion is handled, and a filter shows only unreviewed photos or photos without alt text. One dialog per photo handles accept, edit and reject for both alt text and caption.
- **D-05:** Before review, the public site uses the AI suggestion as the alt text. It falls back to the current generic text only when no suggestion exists (generation failed or still pending).
- **D-06:** "Reject" opens the edit box empty so the reviewer writes their own, and every photo still ends with meaningful alt text. A "Try again" button requests a fresh AI suggestion. Rejecting never silently reverts to the generic text.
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
- `.planning/seeds/SEED-002-qwen-photo-captions.md`: original caption/alt idea. The provider is now Vercel AI Gateway (D-01), not Qwen.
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
- `src/lib/email.ts` `after()` pattern for background work after a response
- `src/lib/photo-queries.ts` public readers, which filter `published: true`, exclude trashed photos and return id-only shapes. Add alt text there deliberately.

### Established Patterns
- Public components receive `{ id }` only. Tests assert that title and caption never render publicly (album grid, lightbox).
- Server actions: `requireRole` → zod `safeParse` → `ActionResult` codes, and cache tags via `src/lib/cache-tags.ts`.
- Colors come only from `globals.css` `@theme`. A no-gradients test exists.

### Integration Points
- `src/app/api/photos/route.ts` (upload): schedule generation after the photo row is created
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
