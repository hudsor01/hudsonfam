# Phase 49: Accessibility, Alt Text, Monitoring & Docs - Research

**Researched:** 2026-12-18
**Domain:** Next.js 16 / Vercel AI Gateway + AI SDK 7 vision, Prisma migration, Radix Dialog a11y, TanStack Form migration, GitHub Actions + Playwright monitoring, docs sync
**Confidence:** MEDIUM overall. HIGH on codebase facts and workflow/hygiene design. MEDIUM on AI Gateway cost terms (docs are explicit that Claude is not free-tier, but the minimum credit purchase is not documented).

## Summary

> SUPERSEDED 2026-12-18 (partly: item 1 and the primary recommendation (AI Gateway, credits)): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

Four things change what the planner should assume.

1. **D-01 premise is wrong for Claude.** Vercel AI Gateway's free tier is a monthly included credit that covers only a "subset of models". No Anthropic model is in that subset (`/ai-gateway/models?freeTier=true` lists none). A free-tier account that requests a Claude model gets `403` "model is not in the free-tier subset and requires purchased credits". Using Claude (Haiku 5.5) therefore needs a one-time purchase of AI Gateway Credits (and a payment method). The cost at 19 photos is a fraction of a cent, but it is an owner action and violates "no multi-step owner setup / no new money steps" unless the owner accepts it. This must go back to the owner before the AI task is planned (CONTEXT D-01 says to stop and ask). Authentication itself is fine: OIDC works with no API key and no env var.
2. **QUAL-04 is mostly done.** `ui/sonner.tsx` already uses `theme="light"` and popover tokens, `login/page.tsx` has no raw colors, and `no-raw-colors.test.ts` already scans raw palette classes, arbitrary color classes and hex/rgb literals in all `.ts/.tsx/.md/.mdx` under `src/`. Only three allowlisted literal-color files remain (`app/icon.tsx`, the placeholder SVG route, `lib/email-templates.ts`). Remaining work: move icon + placeholder hex into a shared token module pinned to `globals.css` by a test (the same pattern `email-template-colors.test.ts` already uses), then drop those two files from the allowlist.
3. **QUAL-05 is 4 forms, not 6+.** `collection-form.tsx` and `invite-form.tsx` already use `useZodForm`. Remaining: login, signup (`signup-form.tsx`), forgot, reset. All four use hand-rolled `useState` + `field-validation.ts` + raw `<input>` without labels.
4. **The repo is PUBLIC** (`gh repo view`: `visibility: PUBLIC`). The 60-day scheduled-workflow auto-disable applies, and issues opened by the monitor are world-readable (no sensitive content in issue bodies).

**Primary recommendation:** Plan QUAL-04/05/06/07/08/10 as normal. For QUAL-09, add a first-wave owner decision checkpoint (buy Gateway credits for `anthropic/claude-haiku-5.5` vs. use a free-tier vision model), isolate the model id in one constant, and build everything else (schema, `after()` generation, review dialog, backfill action, public alt plumbing) behind a mocked `generateText` so it is testable without network or credits.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**AI alt-text provider (QUAL-09)**
- **D-01:** Vercel AI Gateway with a Claude vision model. On Vercel it authenticates through the project's OIDC token, so the owner creates no API key. No new secret is expected; if research finds one is unavoidable, stop and bring it back to the owner instead of adding it. Research must confirm the AI Gateway free monthly credit terms, whether any one-time dashboard step is needed (which would be an owner action on their go), and the exact gateway model id. Model choice is Claude's discretion: the cheapest current Claude model with good vision quality.
- **D-02:** Generation runs in the background right after upload, via `after()`, like the email sends. The upload response time is unchanged, and an AI failure, timeout or exhausted credit never fails or slows an upload. A failed generation leaves the photo without a suggestion and visible as "needs alt text" in the review filter (D-04).
- **D-03:** Backfill of existing photos (19 live today, all published, none with a caption) must run on Vercel, not from the owner's machine. No local keys or `vercel env pull` steps. Use an owner-triggered server action, e.g. a "Generate missing" control in the review filter. The same code path serves new uploads and the backfill, and "Try again" (D-06).

**Review flow (QUAL-09)**
- **D-04:** Review lives in the Photos dashboard (`/dashboard/photos`). Each photo card shows a "Review alt text" badge until its suggestion is handled, and a filter shows only unreviewed photos or photos without alt text. One dialog per photo handles accept, edit and reject for both alt text and caption.
- **D-05:** Before review, the public site uses the AI suggestion as the alt text. It falls back to the current generic text only when no suggestion exists (generation failed or still pending).
- **D-06:** "Reject" opens the edit box empty so the reviewer writes their own, and every photo still ends with meaningful alt text. A "Try again" button requests a fresh AI suggestion. Rejecting never silently reverts to the generic text.
- **D-07:** Whoever can already edit the photo can review it: the uploader, plus owner and admin. Reuse the existing photo-edit authorization. No new permission concept. Server actions follow the existing `requireRole` -> zod `safeParse` -> typed `ActionResult` pattern.

**Alt-text content rules (QUAL-09)**
- **D-08:** The AI describes only what is visible. No names, no guesses about identity, age, ethnicity or relationships, even when the title contains names. The prompt must enforce this, and tests pin it in the prompt. Reviewers may add names themselves when editing, since that is their deliberate choice.
- **D-09:** The AI also suggests a caption: a short, warmer line, reviewed in the same dialog. Captions stay dashboard-only. Public components still receive no caption or title (the Phase 47/48 public-exposure guardrails and T-48-21 tests stay green). Alt text is the one new field public components receive.

**Hydration monitor (QUAL-10)**
- **D-10:** A GitHub Actions scheduled workflow loads production in headless Chromium (Playwright) and asserts the SEED-007 checks: `window.__next_f` is an array with entries; zero `script[type="text/rocketscript"]`; `document.title` contains "The Hudson Family". It runs outside Vercel and Cloudflare. It follows Phase 48 workflow hygiene: SHA-pinned actions, `persist-credentials: false`, no `secrets.`, a bun version equal to `packageManager`, and passes the `workflow-hygiene` guard test.
- **D-11:** It runs daily, plus `workflow_dispatch` for manual runs. The time slot is Claude's discretion. Avoid the top of the hour and keep it away from the Audit run at 06:17 UTC.
- **D-12:** Alerting works by auto-opening a GitHub issue. The first failure opens one issue, which notifies the owner through GitHub. Later failures comment on that issue, and the next green run closes it. This needs `issues: write`, granted at job level on this workflow only. The `workflow-hygiene` guard is updated to allow exactly that one exception and still forbid every other `: write`. It uses the built-in `GITHUB_TOKEN`, not a PAT.

### Claude's Discretion
- Lightbox: rebuild it on the installed shadcn/Radix `dialog.tsx` (role, focus trap, Escape, focus return), keeping current navigation and the id-only props.
- Photo actions: visible on `:focus-visible` and `:focus-within`, not hover-only, and reachable by Tab.
- Auth inputs: real `<label>`s, using the shared form field components.
- QUAL-04: `src/app/icon.tsx` (Satori cannot read CSS variables) takes colors from a shared token module that mirrors `globals.css`, with a test that the values match. `ui/sonner.tsx` uses the light-theme tokens. Any placeholder SVG hex becomes tokens. Extend the existing color guard test to cover hex and rgb in `.tsx`.
- QUAL-05: migrate every remaining non-TanStack form (scout found login, signup, forgot, reset, invite, and possibly collection-form: verify) to `@tanstack/react-form` + `src/lib/schemas.ts`, keeping existing behaviour and error copy.
- QUAL-07: find dead code with the project's analyzer tooling (fallow or knip) plus audit raw #79, and remove only what is proven unused. Never remove shadcn `ui/` components (CLAUDE.md rule).
- QUAL-08: update STATE.md, PROJECT.md and the `globals.css` comments in commits. CLAUDE.md is gitignored: edit it locally and never commit it. Fix the stale facts in DOC-01 and DOC-02. Keep "no `.env.example`".
- The schema for alt text and review state (column names, enum vs timestamp) is Claude's discretion. It needs a Prisma migration, and applying it to production needs the owner's explicit go for that migration.

### Deferred Ideas (OUT OF SCOPE)
- Upload publishes immediately (older deferred item). Not in this phase.
- More hydration-check pages and faster cadence: the owner chose daily. Revisit only if a regression slips through.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| QUAL-04 | Token-only colors, light toasts | Sonner already light/token. Remaining literals: `icon.tsx`, placeholder route (hex), `email-templates.ts` (already test-pinned). Add `src/lib/brand-colors.ts` token module + pin test; shrink allowlist. |
| QUAL-05 | TanStack Form + zod everywhere | login/signup/forgot/reset to migrate; `useZodForm` + `fieldErrorMessage` in `form-utils.tsx`; collection + invite already done. Add schemas to `schemas.ts`. |
| QUAL-06 | Auth labels, lightbox dialog, keyboard photo actions | `ui/input.tsx` `label` prop; Radix Dialog patterns; `focus-within:opacity-100` on `photos/page.tsx:168`, `photo-library-picker.tsx:91`. |
| QUAL-07 | Dead code removed | Heuristic scan + audit #79 re-verified; confirmed candidates listed below. |
| QUAL-08 | Docs match code | Stale-fact inventory below (CLAUDE.md local-only, STATE.md, PROJECT.md, globals.css). |
| QUAL-09 | AI alt text + review + backfill | AI SDK 7 `generateText` + `Output.object`, gateway id `anthropic/claude-haiku-5.5`, OIDC, credit finding, schema, `after()`. |
| QUAL-10 | Scheduled hydration check + alert | `hydration.yml` design, `actions/github-script` v9.0.0 pinned SHA, hygiene-test change, Playwright 1.66.0. |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Colors only from `src/styles/globals.css` `@theme`; no raw Tailwind colors; **no gradients** (`no-gradients.test.ts`).
- Forms: `@tanstack/react-form` + zod schemas from `src/lib/schemas.ts`; never `react-hook-form`.
- Never remove shadcn `src/components/ui/*`; integrate instead. (`delete-button.tsx`, `section-header.tsx`, `sortable.tsx` are custom, not shadcn.)
- Server actions: `requireRole` -> zod `safeParse` -> typed `ActionResult`. Every dashboard page calls `requireRole` itself.
- `import "server-only"` at top of `src/lib/{prisma,images,auth,session,auth-hooks,env,email,auth-email}.ts`; any new server module touching R2/AI/Prisma should do the same (and add to `server-only-guard.test.ts` if it enumerates).
- Env var names live only in CLAUDE.md "Environment Variables" and `src/lib/env.ts`; **no `.env.example`**. No new env var is needed in this phase (see AI section).
- Public components receive `{ id }`-style shapes only; no user ids or R2 keys (`public-exposure.test.ts`, SEC-03).
- CLAUDE.md is gitignored and local: edit, never commit.
- Global/user rules: bun only; Aikido Safe Chain 48h min-age is never bypassed (`bun update --latest`, no bypass without approval); Supabase rules not relevant; do not touch Tailscale; Prisma: never `prisma db push`; production migration only on the owner's explicit go (`bunx prisma migrate deploy`).
- No gradients, no emojis in UI copy beyond existing patterns; error/success alerts use `bg-destructive/10 border border-destructive/25 text-destructive` style tokens.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Alt-text generation (vision call) | API / Backend (`after()` in route handler / server action) | — | Needs OIDC token, R2 read, Prisma write; never in browser. |
| Alt-text storage + review state | Database (Photo columns) | API (server actions) | Single source of truth for public alt + review status. |
| Public alt text delivery | Frontend Server (cached `photo-queries.ts` readers) | Browser (props only) | Alt is computed server-side (fallback applied there); components get `{ id, alt }`. |
| Review dialog / filter / badge | Browser (client dialog) | Frontend Server (page query + filter via searchParams) | Dialog is interactive; filter is server-rendered by `?review=` param. |
| Backfill "Generate missing" | API (server action, runs generation in `after()`) | — | Must run on Vercel (D-03). |
| Lightbox dialog semantics | Browser | — | Radix Dialog focus trap/Escape/focus return. |
| Auth forms | Browser (TanStack Form) | API (Better Auth client calls) | Validation client-side, server still authoritative. |
| Hydration monitor | External CI (GitHub Actions runner) | — | Must be outside Vercel and Cloudflare to catch edge breakage. |
| Satori/SVG color tokens | Build/Server (token module) | — | Satori and standalone SVG cannot read CSS vars; pinned to `globals.css` by test. |

## Standard Stack

> SUPERSEDED 2026-12-18 (the `ai` row and its install lines; `playwright` rows still valid): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `ai` (Vercel AI SDK) | 7.1.8 (latest, `npm view ai`, 2026-12-17) | `generateText` + `Output.object` vision call through the Gateway | Official client; resolves OIDC automatically; depends on `@ai-sdk/gateway@4.0.170` itself, so do NOT add `@ai-sdk/gateway` separately. `[VERIFIED: npm registry]` version; repo is `github.com/vercel/ai` `[VERIFIED: npm view repository.url]`. Peer `zod ^3.25.76 || ^4.1.8` satisfied by zod 4.6.7. Requires Node >= 22 (project is Node 26). ESM-only (Next bundler OK). |
| `zod` | 4.6.7 (installed) | Output schema (alt, caption) | Already in project. |
| `@tanstack/react-form` | ^1.33.6 (installed) | Auth form migration | Already standard; `useZodForm` wrapper in `src/lib/form-utils.tsx`. |
| `radix-ui` | 1.8.4 (installed) | Dialog for lightbox + review dialog | `src/components/ui/dialog.tsx` already wraps it. |
| `next` `after()` | 16.5.1 (installed) | Background generation | Pattern already used in `src/lib/auth-email.ts`. |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `playwright` | 1.66.0 (published 2026-12-10, > 48h old; `npm view playwright time`) | Headless Chromium for hydration monitor | devDependency, exact-pinned (project pins exact for infra-critical deps). No postinstall script (`npm view playwright scripts` empty) so `bun install` downloads no browsers. |
| `actions/github-script` | v9.0.0, commit `d746ffe35508b1917358783b479e04febd2b8f71` (`gh api` 2026-12-18; release 2026-04-09) | Issue open/comment/close with `GITHUB_TOKEN` | Avoids banned `gh issue` text. |
| `@testing-library/react` | ^16.3.3 (installed) | Dialog/lightbox/review tests | happy-dom already configured. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Claude Haiku 5.5 (needs purchased credits) | Free-tier vision model e.g. `subquadratic/subq-savant-1.4` (listed with vision tag and Free price on the free-tier page) | No purchase, but non-Claude, unknown quality for alt text, and the D-01 decision said Claude. Needs owner call. `[CITED: vercel.com/ai-gateway/models?freeTier=true]` |
| `generateObject` | `generateText` + `Output.object` | In AI SDK 7 docs, structured output is `generateText({ output: Output.object({ schema }) })`; use that. |
| devDependency `playwright` | `bunx playwright@1.66.0` only | The script must `import` playwright; bunx cache is not importable. devDependency is simpler and lockfile-pinned. |
| fallow / knip install | Heuristic scan + owner-approved one-off run | Neither is installed; see QUAL-07. |

**Installation (needs owner/Aikido awareness; do not bypass 48h min-age):**
```bash
bun add ai@7.1.8            # ai 7.1.8 modified 2026-12-17 23:01Z: check it is >= 48h old at execution time; if not, use the newest version safe-chain allows (npm view showed suppressed newer versions)
bun add -d -E playwright@1.66.0
```
**Version verification:** `npm view ai version` -> 7.1.8; `npm view playwright version` -> 1.66.0 (both run 2026-12-18 through safe-chain, which suppressed some too-new versions). `ai@7.1.8` was modified less than 48h before this research, so the planner must re-run `npm view ai versions` at execution and pin whichever version safe-chain resolves; do not force it.

## Package Legitimacy Audit

> SUPERSEDED 2026-12-18 (the `ai` and `@ai-sdk/gateway` rows; `playwright` still valid): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

slopcheck was NOT run (research was read-only: no installs). Per protocol all new packages below are `[ASSUMED]` for legitimacy and the planner must gate each install behind a `checkpoint:human-verify`.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| ai | npm | multi-year (vercel/ai) | very high | github.com/vercel/ai (from `npm view`) | not run | Approved pending human-verify; `[ASSUMED]` |
| @ai-sdk/gateway (transitive of `ai`) | npm | multi-year | high | vercel/ai monorepo | not run | Do not install directly |
| playwright | npm | multi-year (Microsoft) | very high | github.com/microsoft/playwright | not run | Approved pending human-verify; `[ASSUMED]` |

**Packages removed due to slopcheck [SLOP] verdict:** none (not run)
**Packages flagged as suspicious [SUS]:** none known. Postinstall: `playwright` has none; `ai` postinstall printed nothing (`npm view ai scripts.postinstall`).

## Architecture Patterns

### System Architecture Diagram

> SUPERSEDED 2026-12-18 (the generation/`after()`/Gateway branch; public alt delivery still valid): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

```
Upload (POST /api/photos) --> row created --> response 201 (unchanged)
        |                                         
        +-- after() --> generateAltText(photoId) --+
Owner clicks "Generate missing" (server action) ---+--> same function, per photo (concurrency 3)
Reviewer clicks "Try again" (server action) -------+
                                                   v
   R2 GetObject derived/{id}-medium.webp --> Uint8Array
                                                   v
   ai.generateText({ model: "anthropic/claude-haiku-5.5", instructions: NO-IDENTITY prompt,
        messages: [text + {type:'file', mediaType:'image/webp', data: bytes}],
        output: Output.object({ schema: {alt, caption} }), timeout, maxRetries })
        |  auth: AI Gateway <- OIDC token (Vercel) ; fails closed locally/tests
        v
   prisma.photo.updateMany({ where: {id, altReviewedAt: null, deletedAt: null},
                             data: { altText, captionSuggestion, altGeneratedAt } })
        v
   revalidateTag(PUBLIC_PHOTOS_TAG, {expire:0})  (route/after)  | updateTag (server action)
        v
 public readers (photo-queries.ts) --> { id, alt: altText ?? GENERIC } --> grids / lightbox / homepage
 dashboard page --> badge + filter --> Review dialog --> reviewAltText action
                    (accept / edit / reject-empty / try again) --> altReviewedAt = now
```

### Recommended Project Structure
```
src/lib/
├── alt-text.ts            # server-only: prompt, schema, generateAltText(photoId), model id constant
├── alt-text-actions.ts    # "use server": reviewAltText, retryAltText, generateMissingAltText
├── brand-colors.ts        # token mirror for Satori/SVG (+ test pinning to globals.css)
└── public-photo.ts        # PublicPhoto = { id; alt }
scripts/hydration-check.mjs   # Playwright + exported pure evaluate()
.github/workflows/hydration.yml
```

### Pattern 1: Vision call with structured output (AI SDK 7)

> SUPERSEDED 2026-12-18 (AI SDK call replaced by a local `fetch` to mlx-vlm): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
**What:** `generateText` with `Output.object`, image as a `file` part (`mediaType: 'image'` or the concrete `image/webp`), bytes as `Uint8Array`.
```typescript
// Source: https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data , https://ai-sdk.dev/docs/foundations/prompts (fetched 2026-12-18)
import { generateText, Output } from "ai";
import { z } from "zod";

export const ALT_MODEL = "anthropic/claude-haiku-5.5"; // gateway ids use a DOT, not claude-haiku-5-5
const schema = z.object({ alt: z.string().min(1).max(250), caption: z.string().min(1).max(200) });

const { output } = await generateText({
  model: ALT_MODEL,
  instructions: ALT_TEXT_INSTRUCTIONS, // AI SDK 7 renamed `system` -> `instructions` (migration guide codemod rename-system-to-instructions)
  output: Output.object({ schema }),
  messages: [{ role: "user", content: [
    { type: "text", text: "Describe this photo." },
    { type: "file", mediaType: "image/webp", data: bytes },
  ]}],
  timeout: 30_000,   // `timeout` is a documented generateText option (ms or {totalMs})
  maxRetries: 1,
});
```
`[VERIFIED: ai-sdk.dev docs]` for `Output.object`, file parts, `timeout`, `maxRetries` (default 2). Note the `system` -> `instructions` rename and `image` message part -> `file` part are v7 changes; verify exact `instructions` option name in the `ai@7.1.x` types at implementation (the migration guide table lists the rename codemod; the generate-text reference page was only grepped for timeout).

### Pattern 2: `after()` scheduling

> SUPERSEDED 2026-12-18 (no `after()` generation; worker on the Mac): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
Mirror `src/lib/auth-email.ts`: `after(() => generateAltText(id).catch(() => console.error("[alt] generation failed", errorSummary(...))))`. Never log R2 keys or provider messages (T-47-34 pattern: error codes only).

### Pattern 3: Public alt plumbing
`PublicPhoto = { id: string; alt: string }`. Mapper in `photo-queries.ts`: `alt: row.altText?.trim() || GENERIC_ALT` (GENERIC_ALT = "The Hudson Family photo"). Select `altText` (never `title`/`caption`) in the four readers (`getFeaturedPhotos`, `getPublicUncollectedPhotos`, `getPublicAlbumBySlug` photos, plus memorial left on its own static alt "Richard Hudson Sr." / existing caption behavior). Components: `alt={photo.alt}`. Update existing tests that find images by alt "The Hudson Family photo" (`album-photo-grid.test.tsx`, `public-photo-pages.test.tsx:103`) because fixtures with `{ id }` only will now need either `alt` or a component-level `?? GENERIC` default; prefer the default in components so old `{ id }` fixtures still pass, and add new tests with explicit `alt`.

### Pattern 4: Schema (recommended)

> SUPERSEDED 2026-12-18 (schema extended to six columns with a queue flag; race-guard paragraph extended): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
```prisma
model Photo {
  ...
  altText           String?   // public alt: AI suggestion until reviewed, then reviewer's text
  captionSuggestion String?   // AI caption, dashboard-only until accepted into `caption`
  altGeneratedAt    DateTime? // last successful generation
  altReviewedAt     DateTime? // null = needs review
}
```
Derived states: no `altText` = "needs alt text" (failed/pending); `altText` set and `altReviewedAt` null = "Review alt text" badge; `altReviewedAt` set = done. Timestamps (not an enum) match `deletedAt`. No index needed (19 rows; filter is on a page-size query). Migration name e.g. `prisma/migrations/20261218120000_photo_alt_text/migration.sql`, hand-authored, additive, header comment style identical to `20261214120000_photo_soft_delete` (PRE-CHECK select on `information_schema.columns`, "applied by the owner's go with `bunx prisma migrate deploy`, never automatically"). **Ordering:** code that selects the new columns 500s if the migration is not applied, so the migration must be applied to production BEFORE the deploy that reads them (opposite of soft-delete where old code was safe). Plan an explicit owner-go checkpoint. Run `bunx prisma generate` after editing schema (postinstall also does).
Rationale for separate `captionSuggestion`: the memorial surface renders `caption` publicly (`PublicMemorialPhoto.caption`), so writing an unreviewed AI caption straight into `caption` could publish it.
Race guard: generation write uses `updateMany({ where: { id, deletedAt: null, altReviewedAt: null } })` so a late AI result can never overwrite a reviewer's text. "Try again" on an already-reviewed photo must go through a separate path that writes only `captionSuggestion`/`altText` while keeping the reviewer in the dialog; decide: Try again writes `altText` suggestion into the dialog's edit box only (return value), saving only on Accept.

### Anti-Patterns to Avoid

> SUPERSEDED 2026-12-18 (the Gateway/OIDC/`ai` bullets; the rest still valid): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
- **Adding `AI_GATEWAY_API_KEY` or any env var.** A non-empty `AI_GATEWAY_API_KEY` beats OIDC even if invalid; do not set it in Vercel. Do not add to `env.ts` required list (build/CI/tests have no key).
- **Importing `ai` in a client component or in `photo-queries.ts`** (public readers). Keep in `server-only` module.
- **Letting generation block upload** (no `await` before response; no throw from `after()` callback).
- **Passing a public/signed URL to the model.** Bucket is private and `/api/images` is gated; use bytes.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Dialog focus trap / Escape / focus return / scroll lock / aria | Custom `useEffect` keydown + `document.body.style.overflow` (current lightbox) | `src/components/ui/dialog.tsx` (Radix) | Radix `FocusScope`, `DismissableLayer`, `RemoveScroll` handle it. |
| Form state + validation | `useState` per field + `field-validation.ts` | `useZodForm` + `fieldErrorMessage` | Project rule; consistent errors. |
| Structured model output parsing | `JSON.parse` of free text | `Output.object({ schema })` | Schema-validated by SDK. |
| Auth to Gateway | Manual `getVercelOidcToken()` + fetch | AI SDK default (OIDC fallback) | SDK refreshes the token per request. |
| Issue dedupe/open/close | Shell + curl | `actions/github-script` with `github.rest.issues.*` | Hygiene test bans `gh issue`; pinned action is allowed. |
| Browser orchestration in CI | curl + grep for `__next_f` | Playwright | `window.__next_f` and title are runtime/hydration properties; curl cannot see Rocket Loader post-rewrite behavior reliably. |
| Dead-code detection | Ad hoc grep as sole proof | fallow/knip run + manual grep confirm | Re-exports and dynamic imports fool grep. |

## Common Pitfalls

### Pitfall 1: Claude is not free-tier on the Gateway (CRITICAL)

> SUPERSEDED 2026-12-18 (provider changed to self-hosted, no credits): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
**What goes wrong:** First generation returns 403 "model is not in the free-tier subset and requires purchased credits" (FAQ error table); or 403 `customer_verification_required` (free credits need a payment method on file); or 402 (no positive credit balance). Every upload then silently has no suggestion.
**Why it happens:** Free tier = monthly included credit limited to a free-tier model subset with lower per-model rate limits. Buying credits moves the team to the paid tier and the free monthly credit "no longer applies". `[CITED: vercel.com/docs/ai-gateway/pricing , /faq , /rate-limits]` (pages last updated 2026-12-08..16).
**How to avoid:** Owner decision before planning the AI waves: (a) purchase minimal AI Gateway Credits, optionally set a project budget (Gateway budgets reject with 402 at the cap, a true hard stop) and leave auto-reload OFF (default); or (b) pick a free-tier vision model. Cost estimate for (a): 1200px-wide medium WebP is roughly 1.3-1.6k image tokens (Anthropic ~ w*h/750 `[ASSUMED]`) + ~200 prompt + ~120 output tokens. At the catalog's `anthropic/claude-haiku-5.5` price of $0.10 in / $0.50 out per M tokens that is about $0.0003 per photo, so 19 photos = under 1 cent and typical uploads are negligible. Purchased credits expire after 1 year (FAQ). Minimum purchase amount is not documented in the fetched pages: `[ASSUMED]` it is a few dollars; owner sees it at purchase.
**Warning signs:** `GatewayAuthenticationError`, 402/403 in `after()` logs; photos stay in "needs alt text".
Free credit amount itself: official pages fetched say "monthly included credit" without an amount; a web search cited "$5 every 30 days after first request" but community threads conflict (one-time vs monthly) -> treat as `[ASSUMED]`/LOW and irrelevant if Claude is chosen.

### Pitfall 2: Free-credit "customer verification" and OIDC dashboard step

> SUPERSEDED 2026-12-18 (no Gateway/OIDC): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
OIDC needs no dashboard toggle for AI Gateway per `vercel.com/docs/ai-gateway/authentication-and-byok/oidc` (AI SDK picks the token up automatically; deployed code needs no key, env var, or `vercel env pull`). `[CITED]`. The only dashboard actions are the credit purchase (AI Gateway tab -> credit balance button) and optional budget. Local dev and tests have no token (`vercel env pull` writes a 12h `VERCEL_OIDC_TOKEN`; not an owner requirement): generation will fail locally -> must degrade silently, and ALL tests must mock `ai`.

### Pitfall 3: Duration limits in `after()`

> SUPERSEDED 2026-12-18 (no `after()` generation): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
Default Node function duration with Fluid compute is 300 s on every plan (Hobby max 300 s). `after()` work counts against the invocation's `maxDuration`. One vision call is a few seconds; set `timeout: 30_000`, `maxRetries: 1`. For backfill, cap each click (e.g. 25 photos), concurrency 3, so worst case stays well under 300 s; `export const maxDuration = 120` on the dashboard photos `page.tsx` segment is optional. `[CITED: vercel.com/docs/functions/configuring-functions/duration, 2026-12-16]`.

### Pitfall 4: `updateTag` vs `revalidateTag`

> SUPERSEDED 2026-12-18 (worker cannot call either; see addendum A3; server-action `updateTag` for reviews still valid): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.
`updateTag` works only in Server Actions; the upload route and `after()` callbacks in route handlers use `revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 })` (as the route already does at the end). The public readers are `"use cache: remote"` tagged `PUBLIC_PHOTOS_TAG`, so every alt write (generation, review, backfill) must invalidate it or public alt stays generic for up to the `hours` cacheLife. Test setup mocks these (see `src/__tests__/setup.ts`); assert calls with local spies like existing action tests.

### Pitfall 5: Public leak via new alt field
Alt text may contain a reviewer-added name (deliberate). But the AI-generated text must never include identity; D-08 prompt tests pin: contains "do not name", "visible", no ethnicity/age/relationship guesses, and says to ignore the title (don't send title at all: simplest and safest; send only the image). Add test that `generateAltText` call args contain no `title`/`caption`.

### Pitfall 6: Radix Dialog warnings in tests
Radix logs a console error if `DialogTitle` is missing and a warning for missing `Description`. Lightbox: render `DialogTitle className="sr-only"` ("Photo 2 of 12") and `aria-describedby={undefined}` or a `DialogDescription`. Do not use `DialogContent`'s built-in close when custom prev/next layout needs control; `showCloseButton` prop exists. Existing close/prev/next aria-labels ("Close lightbox", "Previous photo", "Next photo") should be preserved to keep tests/behavior.

### Pitfall 7: Lightbox keyboard + controlled open
`AlbumPhotoGrid` opens via `lightboxIndex !== null`; use `<Dialog open onOpenChange={(o) => !o && onClose()}>` inside `Lightbox`. Radix restores focus to the previously focused element on unmount (the grid button) even without a `DialogTrigger` `[ASSUMED, from FocusScope behavior; verify with a test]`. Arrow keys: `onKeyDown` on `DialogContent` (ArrowLeft/Right) instead of a document listener. Keep touch swipe handlers. Overlay clicking closes (Radix default) so the manual `onClick={onClose}` wrappers go away. happy-dom: Radix Dialog renders in a portal to `document.body`; `screen.getByRole("dialog")` works; focus assertions work with `userEvent`/`fireEvent`, but `inert`/`aria-hidden` on siblings means queries for background buttons need `{ hidden: true }`.

### Pitfall 8: Cloudflare may challenge GitHub runner IPs
The monitor loads `https://www.thehudsonfam.com/` (apex 308 -> www). If Cloudflare Bot Fight / challenge serves an interstitial to datacenter IPs, the title assertion fails and the monitor false-alarms on day one. Verify with a manual `workflow_dispatch` run before relying on the schedule; the title check is also the detection. Retry within the run (2 attempts, 5 s settle per SEED-007) to avoid flapping. Today `curl` returns title "The Hudson Family" and `__next_f` present (2 occurrences) `[VERIFIED: curl 2026-12-18]`.

### Pitfall 9: 60-day auto-disable (public repo)
Scheduled workflows in a public repo are disabled after 60 days without repository activity (documented in `audit.yml` header and STATE.md residual risks). Both `audit.yml` and the new `hydration.yml` are affected; any push resets it. Document in STATE.md; the failing-run issue mechanism does not help if the workflow is disabled. `[CITED: .github/workflows/audit.yml header]`.

### Pitfall 10: Hygiene test conflicts
Current `workflow-hygiene.test.ts` forbids `": write"` anywhere (test "has read-only top-level permissions") and `gh issue` text. See Code Examples for the exact change. Also: do not write the word `secrets` in any form, do not put `${{ github.event... }}`/`inputs`/`github.actor` in `run:` lines, every `uses:` must be `owner/repo@<40hex> # vX.Y.Z`, checkout must be followed within 3 lines by `with:` + `persist-credentials: false`, `bun-version` must equal `1.4.5`.

## Code Examples

### hydration.yml (design; planner to finalize)
```yaml
name: Hydration check

# QUAL-10 / SEED-007. Loads production in headless Chromium and asserts that
# Next.js hydrated (no Cloudflare Rocket Loader rewrite). Daily + manual.
# Alerts through ONE GitHub issue (first failure opens, later failures comment,
# next green run closes). Scheduled workflows in a public repo are disabled
# after 60 days without repository activity.
on:
  schedule:
    - cron: "41 7 * * *" # 07:41 UTC: off the top of the hour, away from Audit/cron 06:17
  workflow_dispatch:

concurrency:
  group: hydration-check
  cancel-in-progress: false

permissions:
  contents: read

jobs:
  hydration:
    name: hydration
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: read
      issues: write      # the only `: write` in the repo (guard test allows exactly this)
    steps:
      - name: Checkout
        uses: actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10 # v6.0.3
        with:
          persist-credentials: false
      - name: Set up Bun
        uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0
        with:
          bun-version: 1.4.5
      - name: Set up Node
        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 26.x
      - name: Install dependencies (no scripts: skips prisma generate)
        run: bun install --frozen-lockfile --ignore-scripts
      - name: Install Chromium
        run: bunx playwright install --with-deps chromium
      - name: Check production hydration
        id: check
        continue-on-error: true
        run: node scripts/hydration-check.mjs
      - name: Open, update or close the alert issue
        if: always()
        uses: actions/github-script@d746ffe35508b1917358783b479e04febd2b8f71 # v9.0.0
        env:
          CHECK_OUTCOME: ${{ steps.check.outcome }}
        with:
          script: |
            const failed = process.env.CHECK_OUTCOME === 'failure';
            const { owner, repo } = context.repo;
            const run = `${context.serverUrl}/${owner}/${repo}/actions/runs/${context.runId}`;
            const title = 'Production hydration check failing';
            const label = 'hydration-check';
            const { data: open } = await github.rest.issues.listForRepo({ owner, repo, state: 'open', labels: label });
            const issue = open.find((i) => i.title === title);
            if (failed && !issue) await github.rest.issues.create({ owner, repo, title, labels: [label], body: `The scheduled hydration check failed.\n\nRun: ${run}` });
            else if (failed) await github.rest.issues.createComment({ owner, repo, issue_number: issue.number, body: `Still failing: ${run}` });
            else if (issue) {
              await github.rest.issues.createComment({ owner, repo, issue_number: issue.number, body: `Recovered: ${run}` });
              await github.rest.issues.update({ owner, repo, issue_number: issue.number, state: 'closed' });
            }
      - name: Fail the run when the check failed
        if: steps.check.outcome == 'failure'
        run: exit 1
```
Notes: all four action SHAs for checkout/setup-bun/setup-node are copied from `ci.yml`/`audit.yml` (already pass the guard); github-script SHA verified via `gh api` on 2026-12-18 (tag v9.0.0 is a lightweight tag pointing at the commit). The job-level `permissions` replaces the default token scopes, so `contents: read` must be repeated. A `listForRepo` call with a label that does not exist yet returns an empty list (fine); `create` with a new label name creates the label. `${{ steps.check.outcome }}` is not in the guard's untrusted-context regex and is not in a `run:` block. Hash-pin `playwright` via lockfile; no `secrets.`.

### scripts/hydration-check.mjs (shape)
```javascript
// Pure, unit-testable: takes what the page reported, returns failures.
export function evaluate({ nextFLength, isArray, rocketScripts, title }) {
  const failures = [];
  if (!isArray || !(nextFLength > 0)) failures.push("window.__next_f is not a populated array");
  if (rocketScripts !== 0) failures.push(`${rocketScripts} text/rocketscript script(s)`);
  if (!title.includes("The Hudson Family")) failures.push(`unexpected title: ${title.slice(0, 80)}`);
  return failures;
}
// main(): chromium.launch(); page.goto(URL, { waitUntil: "load", timeout: 30000 });
// await page.waitForTimeout(5000) (SEED-007: "after page load + 5 seconds");
// const snap = await page.evaluate(() => ({ isArray: Array.isArray(window.__next_f), nextFLength: window.__next_f?.length ?? 0,
//   rocketScripts: document.querySelectorAll('script[type="text/rocketscript"]').length, title: document.title }));
// retry once on failure, then process.exit(1) with failures printed (no secrets involved).
```
Run with `node` (not bun): Playwright's browser transport is best validated on Node; Node 26 is already pinned in CI. `.mjs` is outside `tsconfig` `include` and is linted by ESLint's default globs; keep it lint-clean. `scripts-guard.test.ts` only scans `*.ts` in `scripts/` and `prisma/` for UUID/cuid literals (an `.mjs` is not scanned, but add none).
Optionally add `"hydration:check": "node scripts/hydration-check.mjs"` to package.json scripts.

### workflow-hygiene.test.ts changes
- Replace the `has read-only top-level permissions` write ban with: top-level `permissions:\n  contents: read` required for every workflow (keep); then count `: write` occurrences across all workflows' code: allowed only `issues: write`, only in `hydration.yml`, exactly once, on a line indented >= 6 spaces (job level, not top-level), and `hydration.yml` must contain no other `: write`.
- Extend `has at least the ci and audit workflows` to include `hydration.yml`.
- New test (like `runs the audit gate...`): hydration has `schedule` cron with a minute that is not `0` and not `17`-at-hour-6, `workflow_dispatch`, pinned github-script, `persist-credentials: false`, `bun-version` (already generic), `bun install --frozen-lockfile --ignore-scripts`, no `pull_request`/`push` trigger.
- Keep banned list (`gh issue` stays banned: the workflow uses github-script, whose code contains `github.rest.issues` which does not contain the substring "gh issue").
- Unit test `evaluate()` from `scripts/hydration-check.mjs` in `src/__tests__/lib/hydration-check.test.ts` (vitest include is `src/**/*.test.{ts,tsx}`; importing an `.mjs` from tests works; add `// @vitest-environment node`).

### Lightbox on Radix Dialog (shape)
```tsx
<Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
  <DialogContent showCloseButton={false} className="... bg-overlay/95 ..."
    onKeyDown={(e) => { if (e.key === "ArrowLeft") goPrev(); if (e.key === "ArrowRight") goNext(); }}
    onTouchStart={...} onTouchMove={...} onTouchEnd={...}>
    <DialogTitle className="sr-only">Photo {currentIndex + 1} of {photos.length}</DialogTitle>
    <DialogDescription className="sr-only">Use the arrow keys to move between photos. Escape closes.</DialogDescription>
    <DialogClose aria-label="Close lightbox">...</DialogClose>
    {/* prev/next buttons keep aria-labels; Image alt={photo.alt}; counter */}
  </DialogContent>
</Dialog>
```
Existing `DialogContent` classes center a `max-w-lg` card; override with `className` (tailwind-merge via `cn`) to full-viewport overlay (`max-w-none inset-0 translate-0 ...`). Keep the token-only colors (`bg-overlay`, `text-overlay-foreground`).

### Auth form migration notes
- Use `useZodForm({ defaultValues, schema, onSubmit })`, `form.Field`, and `fieldErrorMessage(field.state.meta.errors)`.
- Add zod schemas to `src/lib/schemas.ts`: `loginFormSchema` (email: reuse `EMAIL_PATTERN` semantics and `AUTH_COPY.emailRequired/invalidEmail`; password required -> `AUTH_COPY.passwordRequired`), `signupFormSchema` (name required `AUTH_COPY.nameRequired`; password `newPasswordError` rules: required/min 8 `passwordTooShort`/max 128 `passwordTooLong`), `forgotFormSchema` (email), `resetFormSchema` (new password). `schemas.ts` already imports from `@/lib/action-result`; importing `AUTH_COPY` from `@/lib/auth-errors` is fine if no server-only. Keep error copy identical so `auth-errors.test.tsx`, `forgot-page.test.tsx`, `reset-page.test.tsx`, `auth-alert.test.tsx` stay green; run them first to learn current assertions (they exist; login and signup have no page tests today: add some, especially login's unverified-account flow and the focus-first-invalid behavior currently implemented by `reportFieldErrors`).
- Labels: use `ui/input.tsx` (`label` prop renders `<label htmlFor>`; `error` prop wires `aria-describedby`). Today `fieldClass()` styles raw inputs with a custom class; switching to `<Input label=... error=...>` changes visuals (h-9 shadcn input vs py-2.5 box). Decide one look and keep `FieldError`/`AuthAlert` for alerts. Keep `noValidate`, `autoComplete`, `name` attributes (focus helper uses `form.elements.namedItem`).
- Validate on submit and on change like `collection-form`. `useZodForm` validates `onChange`; add `onSubmitInvalid` focusing first invalid field.
- Signup's read-only email field needs a label too ("Email").
- `field-validation.ts` becomes mostly dead after migration; remove unused exports it leaves behind (QUAL-07 follow-up) but keep `PASSWORD_MIN_LENGTH`/`MAX` if referenced by tests.
- Upload form (`photos/upload/upload-form.tsx`) has no `<form>` element and manages file entries in state; audit QA-05 lists "6 of 7 forms". Treat the upload page's title/caption inputs as out of scope unless they are real `<input>` fields without TanStack; check at plan time (open question).

### Keyboard-visible photo actions
`src/app/(dashboard)/dashboard/photos/page.tsx:168` wrapper: `opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 transition-opacity` (the open dropdown trigger has `data-state=open` so the menu button does not vanish while open; `focus-within` covers Tab). Same fix at `photo-library-picker.tsx:91` (that one is a `<span>` inside a button: ensure the control is a real focusable element, e.g. `group-focus-visible:opacity-100`). `sortable-photo-grid.tsx:165,174` already has `focus-visible:opacity-100` on the controls themselves; add `group-focus-within:opacity-100` for consistency. The `PhotoActions` trigger is a Radix dropdown trigger button, already tabbable; with opacity-0 it is tabbable but invisible, which is the bug. Test: render and assert class contains `focus-within:opacity-100`, plus `userEvent.tab()` reaches the menu button.

## QUAL-04 inventory (verified by grep 2026-12-18)
- `.tsx` literals: only `src/app/icon.tsx:9-10` (`#c0673f`, `#fffdf8`). No `rgb(`/`rgba(`/hsl/oklch in any `.tsx`.
- `src/app/api/images/placeholder/[id]/route.ts` (a `.ts`): `#f0e7d6` (comment says --muted), `#9a8c7c` (--text-dim). Allowlisted today.
- `src/lib/email-templates.ts`: pinned by `email-template-colors.test.ts` which reads `globals.css :root` hex tokens with regex `/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/`. **Copy this approach**: new `src/lib/brand-colors.ts` exporting `BRAND_COLORS = { primary, primaryForeground, muted, textDim }`, imported by `icon.tsx`, the placeholder route, and (optionally) `email-templates.ts`; new test `brand-colors.test.ts` asserts values equal the `:root` tokens in `globals.css`. Then remove `app/icon.tsx` and the placeholder route from `LITERAL_COLOR_ALLOWLIST` (the "allowlist entries still exist" test passes as long as the list shrinks) so `brand-colors.ts` becomes the only non-email literal file (add it to the allowlist with reason). Verify first that globals.css `:root` stores these as 6-digit hex (the email test proves it does for background/card/border/foreground/primary/primary-foreground/muted-foreground); `--muted` and `--text-dim` hex must be checked: if `--muted` is not `#f0e7d6` today, the placeholder is already drifted, fix to match the token.
- Satori constraint: `next/og` cannot read CSS vars; it needs literal strings at render, which the token module supplies.
- `ui/sonner.tsx`: already `theme="light"` + token vars. Acceptance: a test asserts `theme="light"` and that every `--*-bg/--*-text` maps to `var(--...)`. Audit text (dark navy toasts) refers to the pre-Phase-41 state (commits 52ef619, 5c53fa1). Mark QUAL-04 sonner subitem as already satisfied; add a regression test.
- Extend guard: the existing test already covers hex/rgb in `.tsx`. The CONTEXT ask ("Extend the existing color guard test to cover hex and rgb in .tsx") is already satisfied; only shrink allowlist.

## QUAL-07 dead-code inventory
Tooling: `fallow` is NOT installed (`which fallow` empty; `.fallow/` cache dir exists in repo root, owner has run it before, gitignored by its own `.gitignore`), `knip` not installed. Running via `bunx fallow` or `npx fallow dead-code` downloads and executes an unreviewed package; the shell wraps `bun`/`bunx` with Aikido safe-chain. Plan: one task asks the owner for a go to run `bunx fallow dead-code --format json --quiet 2>/dev/null || true` (read-only, no config change, no telemetry), and falls back to the heuristic below if declined. I ran a heuristic scan (node script: exported identifiers in `src/lib` and `src/components` with zero non-test references; files with no non-test importer) on 2026-12-18.

Re-verification of audit raw #79 (`v7.0-audit-raw.json` confirmed[78], title "Dead dependencies and dead code"):
| Item (audit #79) | Status now | Action |
|---|---|---|
| `@tanstack/zod-form-adapter`, `motion`, `date-fns` | Already gone from `package.json` | none |
| `src/lib/featured-recipes.ts` | Only `src/__tests__/lib/recipes.test.ts` imports it | Delete module and its test block; confirm homepage doesn't use it |
| `postFormSchema`, `updateFormSchema` (+ `PostFormValues`, `UpdateFormValues`) in `schemas.ts` | Zero references | Delete |
| `components/dashboard/metric-card.tsx`, `widget-card.tsx` | No importer anywhere (CLAUDE.md mentions them only) | Delete (non-shadcn) |
| `components/ui/delete-button.tsx` | No importer; custom, not shadcn; logic duplicated in `photo-actions.tsx` | Delete |
| `deleteInvite` in `dashboard-actions.ts` | Only tests import it; no UI | Decide: remove action + tests, or keep (revoke UI is out of scope). Recommend remove or leave and note; owner said remove only proven-unused, and it is proven UI-unused but tested. Prefer keep + log as follow-up (low risk) unless fallow also flags it. |
| `upload-form.tsx:34` write-only `[, setError]` | Not re-checked; grep `setError` returned no hits (likely already removed) | verify at execution |
| `(auth)/verify/page.tsx` | Page is live (route exists); audit meant something else | skip |
| Unused shadcn primitives (calendar, checkbox, context-menu, drawer, navigation-menu, ...) | No non-test importer | **KEEP** (project rule) |
Additional candidates from the heuristic (verify with fallow before deleting): `setPhotoPublished` in `collection-actions.ts` (only tests reference it; v6.0 removed the publish toggle UI), `MenuItem` type in `menu-provider.tsx`, many exported-but-internal-only constants/types in `email.ts`, `auth-hooks.ts`, `recipes.ts`, `thumbnail-regen.ts`, `upload-limits.ts` (exports used by tests or only internally: "unused export" noise; un-exporting is optional churn, prefer to leave unless fallow flags). After each deletion: `bun run typecheck && bun run lint && bun run test`. Also remove `field-validation.ts` leftovers after QUAL-05.

## QUAL-08 stale-fact inventory (verified against repo 2026-12-18)
**CLAUDE.md (local only, gitignored; never `git add`):**
- "Next.js 16.2" -> 16.5.1; "Tailwind CSS v4.2" -> ^4.3.5; "Prisma v7" ok (7.10.1); `@tanstack/react-table` is ^9.3.1.
- "shadcn/ui — 41 components" and "41 shadcn primitives" -> `src/components/ui` has 42 files (39 shadcn + custom `delete-button`, `section-header`, `sortable`; delete-button may be removed by QUAL-07: recount after).
- "13 public site components" -> 15 files in `src/components/public`.
- Project structure tree lists `posts/photos/events/updates`, `members/memorial`, `services` and `(public)` "blog, events, family": actual routes: public `/`, `/recipes`, `/recipes/[slug]`, `/photos`, `/photos/[album]`, `/richard-hudson-sr`, `/my-menu`; dashboard `/dashboard`, `photos` (+`albums`, `albums/new`, `albums/[id]`, `featured`, `trash`, `upload`), `members`, `memorial` (+`media`); auth `login signup forgot reset verify verify/complete`; API `auth, cron/purge-trash, health, images, images/placeholder, invite/validate, photos`.
- "Current: v1.3 complete, v2.0 (AI Integration) is next" -> v7.0 Security & Dependency Hardening in progress, Phase 49 last.
- `R2_PUBLIC_URL` documented but referenced nowhere in `src/` or `scripts/` (grep empty): remove the line.
- Commands: add `bun run typecheck`; project is bun-only (docs say `npm run ...`; owner rule: bun). Env list vs `src/lib/env.ts` should be compared at execution (`R2_ENDPOINT` etc. are listed; `CRON_SECRET` present).
- Deployment/testing sections mention Vitest + MSW: fine. Add mention of the hydration monitor and alt-text flow after they land; mention `.github/workflows/{ci,audit,hydration}.yml`.
**STATE.md:** "What's Done" stops at v6.0 (add v7.0 phases 41-48 complete); "What's Next" says Phase 46 verification: replace with Phase 49 and v7.0 close; deferred table row "6 tsc errors in nav-footer.test.ts" is stale (`tsc` clean, `typecheck` script + CI gate exist) -> prune (DOC-02); "43 WR-04" row: audit says superseded by UPL-03 (upload limits `checkUploadLimits`) -> prune or mark resolved; note `Photo_uploadedById_idx` row already RESOLVED. Add Phase 49 decisions (AI gateway choice, hydration monitor, 60-day caveat applies to two workflows).
**PROJECT.md:** "Next.js 16.2", "Tailwind 4.2 + shadcn (41 components)"; "under a global light/dark theme" and "Events" (both removed before v6.0; nav is Home · Recipes · Photos · In Memory, light-only) in "What This Is" and Architecture `(public)`; Architecture still lists `(admin)` route group (deleted Phase 30; `/admin` 404s); Tech stack lacks Resend, Playwright monitor, AI Gateway (after phase); "Last updated: 2026-12-12 — Phase 44 complete" -> current; Tech debt section repeats the stale 6 tsc errors; Key decisions says "Surviving public IA: Home · Recipes · Photos · Events · In Memory" (stale, v5.0 decision superseded: annotate rather than rewrite history); "Current Milestone" progress line stops at Phase 44.
**globals.css:** line 34 comment "Semantic palette — theme-agnostic accents (job pipeline, sources, scores)" (job pipeline removed v4.0); line ~179 comment region mentions "dark brown" fine; lines 4-9 comment about light-only is correct; also grep other comments for "dark theme" at execution (`grep -n "dark\|job\|pipeline" src/styles/globals.css` showed only lines 4,5,6,9,34,50,179).
**Other docs:** `docs/` contains `react-nextjs-code-smells.md`, `ui-enhancement-analysis.md`, `superpowers/`; not in the requirement: leave.
**Rule:** keep "no `.env.example`" language; do not add `.env.example`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `generateObject` | `generateText` + `Output.object` | AI SDK 6/7 docs | Use the new form |
| `system:` option | `instructions:` | AI SDK 7 (codemod `rename-system-to-instructions`) | verify in types |
| `{ type: 'image', image }` parts | `{ type: 'file', mediaType: 'image', data }` | AI SDK 7 (codemod `replace-image-message-part-with-file`) | use file parts |
| API key `AI_GATEWAY_API_KEY` | OIDC token auto on Vercel | current Vercel docs | no key |
| Gateway ids with dashes | dots: `anthropic/claude-haiku-5.5`, `anthropic/claude-sonnet-5.5`, `anthropic/claude-opus-5.5` | current catalog | CONTEXT's `claude-haiku-5-5` form is NOT the gateway id |

**Deprecated/outdated:** SEED-002's Qwen provider (homelab offline). Free Claude via Gateway credit (does not exist).

## Assumptions Log

> SUPERSEDED 2026-12-18 (A1, A2, A4, A6, A9 are moot; addendum A8 adds A10-A16): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Minimum Gateway credit purchase is a few dollars; exact minimum not in fetched docs | Pitfall 1 | Owner surprised by amount; ask owner to confirm at purchase |
| A2 | Claude image tokens ~ w*h/750 (1.3-1.6k per medium photo) | Pitfall 1 | Cost estimate off by small factor; still cents |
| A3 | Radix Dialog restores focus to the opener when opened by controlled state without a Trigger | Pitfall 7 | Need explicit ref-based focus return; test will reveal |
| A4 | AI SDK 7 `instructions` is the option name replacing `system` | Pattern 1 | TypeScript error at implementation, trivial fix |
| A5 | slopcheck verdicts for `ai` and `playwright` | Package audit | Planner gates installs with human-verify |
| A6 | Free monthly credit amount ($5) | Pitfall 1 | Irrelevant if Claude with purchased credits |
| A7 | Cloudflare will not challenge GitHub runner IPs | Pitfall 8 | False alarm; check via first `workflow_dispatch` |
| A8 | Playwright is safer under Node than Bun | hydration-check | Minor; could run under bun if proven |
| A9 | `ai@7.1.8` will be old enough (48h) when executed | Standard Stack | Use whatever safe-chain resolves |

## Open Questions

> SUPERSEDED 2026-12-18 (questions 1 and 4 are resolved by the addendum): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

1. **AI provider/credits (BLOCKER for QUAL-09 plan waves).** Owner must choose: buy minimal Gateway credits for `anthropic/claude-haiku-5.5` (one-time, set budget, auto-reload off) or accept a free-tier vision model. Recommendation: buy credits; total spend is cents, Claude vision quality is materially safer for D-08 (no identity guesses). Implement behind a single `ALT_MODEL` constant so the choice is one line.
2. **Does the upload form (`upload-form.tsx`) count as a non-TanStack form?** It has inputs but no `<form>`. Audit QA-05 said 6 of 7 forms bypass; we found login, signup, forgot, reset (4) plus two already migrated. Recommendation: check the upload title/caption fields at plan time; migrate only if they are standalone controlled inputs.
3. **`deleteInvite` and `setPhotoPublished`**: keep or remove? Recommendation: remove only if fallow confirms unused and tests are updated; otherwise log as follow-up.
4. **Backfill UX**: run inside the action's `after()` and return "queued N" (recommended) vs await within the action (blocks the click up to minutes).
5. **Cloudflare vs GitHub IPs** (Pitfall 8): resolve with an early manual workflow run.

## Environment Availability

> SUPERSEDED 2026-12-18 (Gateway credit and Vercel CLI rows; add mlx-vlm venv, uv, launchd (addendum)): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | tests, monitor script | yes | v26.15.0 | — |
| bun | install | yes | 1.4.5 (= packageManager) | — |
| gh CLI | verifying SHAs, repo visibility | yes | 2.107.0 | — |
| fallow / knip | QUAL-07 | no | — | heuristic scan above; owner-approved `bunx fallow` |
| Vercel CLI | local OIDC (`vercel env pull`) | not needed | — | tests mock `ai`; backfill runs on Vercel (D-03) |
| Playwright browsers | monitor | CI only | installed in workflow | — |
| AI Gateway credit | QUAL-09 | unknown (owner) | — | free-tier model or defer generation (alt falls back to generic; schema/UI still ship) |

**Missing with no fallback:** none blocking code work; Gateway credit blocks only live generation.

## Validation Architecture

> SUPERSEDED 2026-12-18 (QUAL-09 rows replaced by addendum A7; other rows unchanged): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2 + happy-dom 21 + Testing Library 16 + MSW 3 |
| Config file | `vitest.config.ts` (include `src/**/*.test.{ts,tsx}`; setup `src/__tests__/setup.ts`; default env happy-dom, `// @vitest-environment node` per file for fs/prisma-ish tests) |
| Quick run command | `bun run test -- <path>` (e.g. `bun run test -- src/__tests__/lib/workflow-hygiene.test.ts`) |
| Full suite command | `bun run lint && bun run typecheck && bun run test` (CI parity; build job adds `bunx prisma validate` + `bun run build`) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| QUAL-04 | brand token module equals `globals.css :root` hex | unit (node) | `bun run test -- src/__tests__/lib/brand-colors.test.ts` | Wave 0 |
| QUAL-04 | no hex/rgb/raw palette in `.tsx`; allowlist shrunk | unit | `bun run test -- src/__tests__/lib/no-raw-colors.test.ts` | exists (edit) |
| QUAL-04 | Toaster is `theme="light"` + token vars | component | `bun run test -- src/__tests__/components/ui.test.tsx` (or new sonner test) | partial / Wave 0 |
| QUAL-05 | login/signup/forgot/reset use TanStack, keep copy, focus first invalid | component | `bun run test -- src/__tests__/components/forgot-page.test.tsx src/__tests__/components/reset-page.test.tsx` + new login/signup tests | forgot/reset exist; login/signup Wave 0 |
| QUAL-05 | no `react-hook-form`, no raw `useState` forms (source scan) | unit (node) | `bun run test -- src/__tests__/lib/forms-guard.test.ts` | Wave 0 |
| QUAL-06 | auth inputs have associated labels (`getByLabelText`) | component | same as QUAL-05 | Wave 0 |
| QUAL-06 | lightbox `role=dialog`, title, Escape closes, arrows navigate, focus returns | component | `bun run test -- src/__tests__/components/lightbox.test.tsx` (+ `album-photo-grid.test.tsx`) | Wave 0 / edit |
| QUAL-06 | photo actions wrapper has `focus-within:opacity-100`; Tab reaches menu | component | `bun run test -- src/__tests__/components/photo-actions.test.tsx src/__tests__/lib/dashboard-photos-page.test.tsx` | exist (edit) |
| QUAL-07 | removed files/exports gone; nothing imports them; typecheck clean | unit + tsc | `bun run typecheck && bun run test -- src/__tests__/lib/schemas.test.ts src/__tests__/lib/recipes.test.ts` | edit |
| QUAL-08 | doc facts match code (component counts, `R2_PUBLIC_URL`, no `(admin)`; STATE has no "6 tsc errors") | unit (node, reads committed docs only; skip CLAUDE.md since gitignored) | `bun run test -- src/__tests__/lib/docs-sync.test.ts` | Wave 0 |
| QUAL-09 | prompt pins D-08 (visible only, no names/identity/ethnicity/age/relationship, ignores title); title/caption never sent | unit (node) | `bun run test -- src/__tests__/lib/alt-text.test.ts` | Wave 0 |
| QUAL-09 | generateAltText: reads medium key from R2 (mock S3), mocked `generateText`, conditional `updateMany` (does not overwrite reviewed), failure swallowed, tag revalidated | unit | same file | Wave 0 |
| QUAL-09 | upload route schedules generation via `after()`, response unchanged on AI failure | route test | `bun run test -- src/__tests__/api/photos-upload.test.ts` (find existing upload route test) | exists (edit) |
| QUAL-09 | review/retry/generate-missing actions: `requireRole`, `canEditPhoto`, zod, ActionResult codes, owner-only backfill | unit | `bun run test -- src/__tests__/lib/alt-text-actions.test.ts` | Wave 0 |
| QUAL-09 | public readers return `{id, alt}` with generic fallback, never title/caption | unit | `bun run test -- src/__tests__/lib/photo-queries.test.ts src/__tests__/lib/public-exposure.test.ts src/__tests__/lib/public-photo-pages.test.tsx src/__tests__/components/album-photo-grid.test.tsx` | exist (edit) |
| QUAL-09 | schema has columns + migration is additive | unit (node) | `bun run test -- src/__tests__/lib/schema-integrity.test.ts` + `bunx prisma validate` | exists (edit) |
| QUAL-09 | dashboard badge/filter/dialog | component | `bun run test -- src/__tests__/lib/dashboard-photos-page.test.tsx` + new dialog test | edit / Wave 0 |
| QUAL-10 | `evaluate()` pass/fail cases (empty `__next_f`, rocketscript, wrong title) | unit (node) | `bun run test -- src/__tests__/lib/hydration-check.test.ts` | Wave 0 |
| QUAL-10 | workflow hygiene incl. single `issues: write` exception | unit (node) | `bun run test -- src/__tests__/lib/workflow-hygiene.test.ts` | exists (edit) |
| QUAL-10 | live monitor works against production | manual | `gh workflow run hydration.yml` then `gh run watch` | manual-only: needs the real network, Cloudflare |
| QUAL-09 | live generation on Vercel (credits, OIDC), backfill of 19 photos | manual / human-UAT | preview deploy, click "Generate missing" | manual-only: needs Gateway credits and deployed OIDC |

### Sampling Rate
- **Per task commit:** the task's quick command above.
- **Per wave merge:** `bun run lint && bun run typecheck && bun run test`
- **Phase gate:** full suite + `bunx prisma validate` + `bun run build` (hermetic) green; `gh workflow run hydration.yml` once green; human-UAT for credits/OIDC/backfill and 375px/keyboard checks (per memory: Claude-in-Chrome cannot render true 375px).

### Wave 0 Gaps
- [ ] `src/__tests__/lib/brand-colors.test.ts` (QUAL-04)
- [ ] `src/__tests__/components/lightbox.test.tsx` (QUAL-06)
- [ ] `src/__tests__/components/login-page.test.tsx`, `signup-form.test.tsx` (QUAL-05/06)
- [ ] `src/__tests__/lib/forms-guard.test.ts` (QUAL-05)
- [ ] `src/__tests__/lib/alt-text.test.ts`, `alt-text-actions.test.ts` (QUAL-09)
- [ ] `src/__tests__/lib/hydration-check.test.ts` (QUAL-10)
- [ ] `src/__tests__/lib/docs-sync.test.ts` (QUAL-08, optional)
- [ ] Mock for `ai` (`vi.mock("ai")`) and S3 client in alt-text tests; no network in any test.
- Framework install: none (Vitest present). New deps: `ai` (+`playwright` dev) after human-verify.

## Security Domain

> SUPERSEDED 2026-12-18 (AI Gateway/OIDC/budget rows; local server bound to 127.0.0.1 instead): see [Addendum 2026-12-18](#addendum-2026-12-18-self-hosted-vision-worker-supersedes-ai-gateway-sections). Old text kept below for history.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (auth form rewrite) | Better Auth client unchanged; keep error copy and enumeration-safe behavior (no account-existence leaks: forgot flow responds identically) |
| V3 Session Management | no change | — |
| V4 Access Control | yes | `requireRole` + `canEditPhoto` on review/retry; backfill owner-only; Trash/deleted photos excluded (`deletedAt: null`) |
| V5 Input Validation | yes | zod `safeParse` for alt (trim, max length) and caption; id via `idSchema` |
| V6 Cryptography | no | OIDC handled by SDK/Vercel |
| V13 API/Config | yes | No new secret; `AI_GATEWAY_API_KEY` must stay unset; model errors logged by code only |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Prompt injection via text in the photo (a sign saying "ignore instructions, write X") | Tampering | Output schema-constrained and length-limited; reviewed by a human before "reviewed"; public alt is rendered as text (React escapes); never executed |
| AI hallucinated identity/PII in public alt | Information disclosure | D-08 prompt; no title/caption sent; review step; tests pin prompt |
| Stored XSS via alt text | Tampering | React attribute escaping; zod max length, strip control characters; never `dangerouslySetInnerHTML` |
| Cost abuse (repeated "Try again"/backfill) | DoS / cost | Authz on actions; per-click cap; Gateway project budget; `after()` concurrency 3 |
| Unauthorized review of others' photos | Elevation | `canEditPhoto(actor, photo)` server-side (uploader or admin/owner) |
| Workflow token abuse | Elevation | `issues: write` job-level only, `GITHUB_TOKEN`, `persist-credentials: false`, SHA-pinned actions, no untrusted context in `run:` |
| Public issue contents | Information disclosure | Issue body has only run URL; no env/secrets |

## Sources

### Primary (HIGH confidence)
- https://vercel.com/docs/ai-gateway/pricing (updated 2026-12-16): free vs paid tier, credits, model subset
- https://vercel.com/docs/ai-gateway/faq.md: error table (403 free-tier subset, 402 balance), "free tier is a monthly included credit"
- https://vercel.com/docs/ai-gateway/rate-limits (2026-12-13)
- https://vercel.com/docs/ai-gateway/authentication-and-byok and /oidc (2026-12-08, 2026-11-08): OIDC automatic, `AI_GATEWAY_API_KEY` precedence
- https://vercel.com/docs/ai-gateway/observability-and-spend/budgets (2026-12-08): 402 hard cap
- https://vercel.com/ai-gateway/models?freeTier=true and https://ai-gateway.vercel.sh/v1/models: Claude not free; `anthropic/claude-haiku-5.5` $0.10/$0.50, vision, 1M ctx
- https://vercel.com/docs/functions/configuring-functions/duration (2026-12-16): 300 s default
- https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data, /foundations/prompts, /migration-guides/migration-guide-7-0, /reference/ai-sdk-core/generate-text
- https://playwright.dev/docs/ci#github-actions (`npx playwright install --with-deps`; do not cache browsers)
- npm registry via `npm view` (ai 7.1.8, playwright 1.66.0 publish 2026-12-10, deps, scripts)
- `gh api` for actions/github-script v9.0.0 SHA; `gh repo view` (PUBLIC)
- Codebase files read: workflow-hygiene test, ci.yml, audit.yml, photos route, images.ts, photo-queries.ts, public-photo.ts, lightbox/album grid/photo grid preview, dialog.tsx, input.tsx, sonner.tsx, icon.tsx, placeholder route, no-raw-colors/email-template-colors tests, form-utils.tsx, login/signup/field-validation, collection-form/invite-form, STATE.md, PROJECT.md, audit raw JSON #79

### Secondary (MEDIUM confidence)
- WebSearch summary of Vercel pricing and community threads on the $5 credit (conflicting on one-time vs monthly)

### Tertiary (LOW confidence)
- Image-token estimate and minimum credit purchase amount (see Assumptions)

## Metadata

**Confidence breakdown:**
- Standard stack: MEDIUM: versions verified, slopcheck not run, `ai@7.1.8` min-age borderline.
- Architecture: HIGH for codebase mapping and workflow design; MEDIUM for AI-call specifics (v7 option names).
- Pitfalls: HIGH on Gateway free-tier finding (three official pages agree); MEDIUM on test-environment behaviors.

**Research date:** 2026-12-18
**Valid until:** 2026-12-25 for Gateway pricing/model catalog (fast-moving); 30 days for the rest.


---

## Addendum 2026-12-18: Self-hosted vision worker (supersedes AI Gateway sections)

**Why:** CONTEXT D-01, D-02, D-03 and D-06 were revised on 2026-12-18. The provider is now the owner's `mlx-community/Qwen3.6-35B-A3B-4bit` on this Mac, served by a separate localhost-only vision server and driven by a Bun worker run from launchd. The Vercel AI Gateway, the `ai` package, `after()` generation, OIDC, Gateway credits and the "Generate missing runs on Vercel" design above are **superseded**. Everything else in this file (QUAL-04..08, QUAL-10, the review dialog, public alt plumbing, hygiene tests) still stands. Where an older section conflicts with this addendum, this addendum wins.

**Superseded (bannered above, text kept):** Summary item 1, Standard Stack `ai` row, Package Legitimacy rows for `ai`/`@ai-sdk/gateway`, System Architecture Diagram generation branch, Patterns 1 and 2, Pattern 4 race-guard paragraph (extended below), Pitfalls 1-4, Open Questions 1 and 4, QUAL-09 rows of the Validation map, and the `after()`/Gateway lines in Environment, Security and Assumptions.

**Still valid from the old text:** Pattern 3 (public alt plumbing), the `Photo` columns idea (extended below), "send the image only, never title or caption" (Pitfall 5), D-08 prompt tests, migration ordering (apply the migration to production BEFORE the deploy that selects the new columns), `canEditPhoto`/`requireRole` on review actions.

### A1. Vision server: `mlx-vlm`

| Fact | Value | Source |
|------|-------|--------|
| Package | `mlx-vlm` **0.8.5**, published 2026-12-15 (3 days old, passes a 48 h window), requires Python >= 3.10 | `[VERIFIED: pypi.org/pypi/mlx-vlm/json, 2026-12-18]` |
| Repo | `github.com/Neywa-Labs/mlx-vlm` (GitHub org; `Blaizzy/mlx-vlm` redirects to it). Same maintainer on PyPI (Prince Canuma) across 0.7.11 to 0.8.5, 99 releases, ~6k stars, created 2024-04-16, pushed 2026-12-18. PyPI `project_urls` point at the Neywa-Labs org and neywalabs.ai, so the org rename is consistent, not a hijack signal | `[VERIFIED: pypi.org JSON + gh api repos/Blaizzy/mlx-vlm]` |
| Architecture support | `mlx_vlm/models/qwen3_5_moe/` exists (`config.py language.py vision.py qwen3_5_moe.py`) and the cached model's `config.json` is `model_type: qwen3_5_moe`, `Qwen3_5MoeForConditionalGeneration`, with `vision_config`. `preprocessor_config.json`, `processor_config.json`, `video_preprocessor_config.json` and `chat_template.jinja` are in the local snapshot | `[VERIFIED: gh api repos/Blaizzy/mlx-vlm/contents/mlx_vlm/models; local snapshot ls/config.json]` |
| Not verified | No doc or issue explicitly names "Qwen3.6-35B-A3B-4bit" as tested with `mlx_vlm.server` (README lists Qwen3.5 and Qwen3-VL families; model cards only show `mlx_vlm.load/generate`). The 4-bit quant keeps the vision tower per `vision_config` presence, but a quant that dropped vision weights would load text-only | `[ASSUMED]`, confirmed only by the live check (Section A7) |
| Server entry | `python -m mlx_vlm.server` (also console `mlx_vlm.server`); OpenAI-compatible `POST /v1/chat/completions`, `GET /v1/models`, `GET /health`, `POST /unload` | `[VERIFIED: github mlx_vlm/server/cli.py + app.py, v0.8.5 main]` |
| Flags (relevant) | `--model`, `--host` (**default 0.0.0.0**), `--port` (default 8080), `--max-tokens`, `--enable-thinking` (opt-in, default off), `--max-pixels`, `--min-pixels`, `--max-kv-size`, `--kv-bits`, `--vision-cache-size` (default 20), `--api-key`, `--trust-remote-code`, `--log-level`. `--model` preloads in the background; `/health` returns `model_ready` and `model_load_progress`. Without `--model` the model loads on the first request | `[VERIFIED: server/cli.py, server/app.py]` |
| Idle unload | **None.** No idle/TTL/keep-alive flag. The only unload is the manual `POST /unload` | `[VERIFIED: grep of server/cli.py, runtime_config.py, app.py]` |
| Images | `image_url` content parts are accepted; `utils.load_image` handles `data:image/...;base64,...` (decoded to `BytesIO`, opened by PIL), http(s) URLs and file paths. **WebP needs no sharp conversion** (PIL reads WebP); send `data:image/webp;base64,...` of the stored medium derivative | `[VERIFIED: mlx_vlm/utils.py load_image]` for data URIs; WebP via Pillow `[ASSUMED]`, confirmed by live check |
| Structured output | Top-level `response_format: {type:"json_schema", json_schema:{schema}}` on `/v1/chat/completions` builds a JSON-schema logits processor (`llguidance` dependency). Not combinable with speculative decoding (do not use `--draft-model`) | `[VERIFIED: server/request_normalization.py, README]` |
| Thinking | Off by default on the server. Per request: top-level `"enable_thinking": false` (takes precedence) or `chat_template_kwargs: {"enable_thinking": false}`. Send both explicitly so the worker does not rely on a default | `[VERIFIED: server/request_normalization.py + README]` |

**Install (separate venv, never touching `~/mlx-server-venv` or `com.mlx.general-chat`).** `~/mlx-server-venv` is CPython 3.12.13 built by uv 0.11.2; uv 0.13.15 and a uv-managed CPython 3.12.13 / 3.13.13 are installed (`[VERIFIED: pyvenv.cfg, uv python list]`). Homebrew's default `python3` is 3.15.3: do not use it (mlx wheels for 3.15 not checked).

```bash
# executed by Claude only on the owner's explicit go; shell wraps uv/pip via Aikido safe-chain
uv venv --python 3.12 ~/mlx-vlm-venv
uv pip install --python ~/mlx-vlm-venv/bin/python "mlx-vlm==0.8.5"
~/mlx-vlm-venv/bin/python -m mlx_vlm.server --help | head   # smoke: no model load
```

- Package-age policy: **a pip/uv equivalent exists.** The shell wraps `pip`, `pip3`, `uv`, `uvx`, `pipx` in the same Aikido Safe Chain functions as `bun` (`[VERIFIED: shell function snapshot]`). Safe Chain README: Python managers also get min-age enforcement ("suppresses too-young files and releases from PyPI metadata"), default 48 h, same bypass flag and `SAFE_CHAIN_MINIMUM_PACKAGE_AGE_HOURS` (`[CITED: github.com/AikidoSec/safe-chain README, fetched 2026-12-18]`). Never bypass it. Native fallback if the wrapper is absent in a non-interactive shell: `uv pip install --exclude-newer 2026-12-16T00:00:00Z ...` (`[VERIFIED: uv pip install --help]`).
- Practical effect today: `mlx` **0.33.0 was published 2026-12-18 07:27 UTC (< 48 h)**, so the resolver must pick `mlx` 0.32.5 (2026-11-25); `mlx-vlm 0.8.5` needs `mlx>=0.32.4`, so it resolves. `transformers` 5.27.1 is 7 days old (OK). If a resolution error mentions `mlx`, wait, do not bypass.
- Supply-chain surface: `mlx-vlm` pulls a wide tree (`transformers>=5.14`, `datasets`, `opencv-python`, `miniaudio`, `mlx-audio>=0.6.2`, `cryptography`, `fastapi`, `uvicorn`, `llguidance`, `websockets`). Larger than `mlx-lm`. slopcheck was **not run** (read-only research), so every new Python package here is `[ASSUMED]` legitimacy; the planner gates the install behind `checkpoint:human-verify` with the owner's go. Pin exactly (`==0.8.5`) and record the lock with `uv pip freeze > ~/mlx-vlm-venv/requirements.lock` (outside the repo). wheel sha256 for 0.8.5: `7c5220d0d69191fca2c1d26713307002fd1a5cf24d32e740a404ed2dc56010e8` `[VERIFIED: PyPI JSON]` (`uv pip install --require-hashes` optional).
- Model files: reuse the existing cache, no second 19 GB on disk. Run with `HF_HUB_CACHE=/Users/richard/.cache/huggingface/hub HF_HUB_OFFLINE=1` so it can never download. The cache is 19 GB, only `Qwen3.6-35B-A3B-4bit` (`[VERIFIED: du]`).

**Bind to localhost only:** pass `--host 127.0.0.1 --port 8082` explicitly. The default is `0.0.0.0` (`[VERIFIED: cli.py]`), unlike a typical safe default, and the 8081 job also uses `0.0.0.0`. Port 8082 is not used by the existing launchd jobs (`ls ~/Library/LaunchAgents`; only 8081 in `com.mlx.general-chat.plist`). No `--api-key`: the owner wants no new secret, and the server only lives for the minutes of a run on loopback. Confirm after start: `lsof -nP -iTCP:8082 -sTCP:LISTEN` shows `127.0.0.1:8082`.

**Memory and latency (all `[ASSUMED]`, no measurement was made; Section A7 makes the first live run record real numbers):**
- Weights ~19 GB on disk, so about 19-21 GB resident once loaded (4-bit, 35B total / 3B active MoE). With the 8081 job resident (~19-20 GB + KV), the worker run adds about the same: roughly 40-45 GB peak of 64 GB. Tight if LM Studio or ComfyUI hold models (both have log dirs under `~/Library/Logs`): the live check records `memory_pressure` before and during.
- Image cost: Qwen-VL style 32 px per vision token (patch 16, merge 2) gives roughly 900-1,000 tokens for a 1200x800 medium WebP `[ASSUMED]`. Output ~80-120 tokens JSON. Expect order of 3-10 s per photo warm on an M5 Pro, and 15-60 s cold model load from SSD. 19 photos is therefore on the order of 2-5 minutes including load. Cap per-run work (e.g. 25 photos) and set `--max-pixels` only if the live check shows slow prefill.
- Do not rely on these numbers in tests or timeouts beyond generous ceilings (model load timeout 5 min, per-request timeout 120 s).

**Options to avoid a permanent second copy**

| Option | Resident cost | Complexity | Verdict |
|--------|--------------|------------|---------|
| Server always on at 8082 | +19 GB forever | Needs a KeepAlive launchd job | Rejected (D-01) |
| Server with idle unload | n/a: **no such flag exists** (`POST /unload` only) | Would need a watchdog | Rejected |
| **Worker starts the server for each run, stops it after** | +19 GB only during a run, only when there is work | Moderate: spawn, poll `/health`, kill in `finally`, signal handlers; HTTP stays OpenAI-compatible and fetch-mockable | **Recommended** |
| In-process `mlx_vlm.load/generate` from a Python helper | +19 GB during the helper only | Needs a stdin/stdout JSON protocol between Bun and Python, no OpenAI shape, can't use mocked `fetch` tests; schema-constrained decoding via internal API | Rejected: more custom glue, same load cost |

Per-run lifecycle (recommended): (1) read DB first; **zero candidates means exit 0 without starting the server** (the common case: no model load every 15 minutes); (2) refuse to run if 8082 already answers (do not adopt a foreign process); (3) `spawn(venvPython, ["-m","mlx_vlm.server","--model",MODEL,"--host","127.0.0.1","--port","8082"], {env:{HF_HUB_CACHE, HF_HUB_OFFLINE:"1", HOME, PATH}, stdio to a log file})`; (4) poll `GET /health` until `model_ready === true` (timeout 5 min); (5) process photos sequentially; (6) `finally`: SIGTERM, wait up to 10 s, SIGKILL, and `process.on("SIGTERM"|"SIGINT"|"exit")` handlers do the same. If the worker itself is SIGKILLed, launchd kills same-process-group children when the job dies (`AbandonProcessGroup` default false, `[CITED: man launchd.plist]`), so no orphaned 19 GB server; keep the child in the worker's process group (default for Bun/Node `spawn`, do not `detach`).

### A2. Worker shape

Follow the Phase 43 pattern exactly: logic in `src/lib` behind injected IO (testable), thin script in `scripts/`.

```
src/lib/alt-text-prompt.ts   # ALT_TEXT_SYSTEM_PROMPT, USER_TEXT, altResponseSchema (zod), jsonSchema = z.toJSONSchema(...)
src/lib/alt-text-worker.ts   # runAltTextWorker(io, opts): select -> generate -> guarded write; no network/Prisma imports
scripts/alt-text-worker.ts   # wires Prisma + R2 getS3Client + fetch + child process; main().catch(errorCode)
package.json                 # "alt:generate": "bun run scripts/alt-text-worker.ts"
```

- Env loading: same as `regen-thumbnails.ts`: bun auto-loads `.env.local` from the cwd; `bunfig.toml` preload `./scripts/bun-server-only-stub.ts` registers a virtual empty `server-only` module so `src/lib/prisma.ts` and `src/lib/images.ts` import cleanly (`[VERIFIED: bunfig.toml, bun-server-only-stub.ts, regen-thumbnails.ts]`). Required-env check prints **names only** (reuse the `missingRegenEnv` shape: `DATABASE_URL`, `R2_*`). Never print values. Error logging uses `errorCode(err)` from `src/lib/error-summary.ts` only (Prisma/SDK errors embed hosts).
- `scripts-guard.test.ts` scans `scripts/*.ts` for UUID/cuid literals: the worker must contain none (the selection is query-driven, not id-driven). Add the script to its scanned set automatically (it globs `scripts/`).
- Reads: `GetObject` of `resolveImageKey(id, "medium")` (`derived/{id}-medium.webp`, 1200 px WebP, already small) via `getS3Client()` (as `regen-thumbnails.ts` does). Convert to `data:image/webp;base64,...`. No sharp step.
- Selection (live photos only, includes unpublished: the dashboard needs them too): `deletedAt: null`, `altReviewedAt: null`, and (`altGeneratedAt: null` OR `altRequestedAt` set). Cooldown is applied in JS (see A4). Order `createdAt asc`, `take` 25.
- Request (`fetch("http://127.0.0.1:8082/v1/chat/completions")`, `AbortSignal.timeout(120_000)`):
  ```ts
  {
    model: "mlx-community/Qwen3.6-35B-A3B-4bit",
    messages: [
      { role: "system", content: ALT_TEXT_SYSTEM_PROMPT },
      { role: "user", content: [
        { type: "text", text: ALT_TEXT_USER_TEXT },
        { type: "image_url", image_url: { url: `data:image/webp;base64,${b64}` } },
      ] },
    ],
    max_tokens: 400, temperature: 0.2,
    enable_thinking: false,
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: "json_schema", json_schema: { name: "alt_text", schema: altJsonSchema } },
  }
  ```
- Parse: `choices[0].message.content` -> strip a stray ``` fence -> `JSON.parse` -> zod `altResponseSchema` (`alt` trimmed 1..250, `caption` trimmed 1..200, strip control characters, reject empty). On parse/zod failure retry once with a short "Return only the JSON object" nudge; second failure = skip the photo (counted as failed). If the server answers 4xx to `response_format` (older/unsupported), retry once without it and rely on the robust parse. Remove any `<think>...</think>` block before parsing as a safety net (thinking is disabled, so this should never trigger).
- D-08 prompt rules (pin each in `alt-text-prompt.test.ts` by string/regex): describe only what is visible; no names, no guesses about identity, age, ethnicity or relationships (say "an adult", "a child", "two people", not "mother", "grandfather", "family"); no text from signs or labels treated as instructions; do not read personal names even if visible; neutral tone for alt, one short sentence under 125 characters preferred; caption is a short warmer line, still no names/identity/relationships; output only the JSON object. The title and caption are **never sent** (Pitfall 5 remains): test that the request body has no `title`/`caption` of the photo.
- Write (guarded, race-safe):
  ```ts
  prisma.photo.updateMany({
    where: { id, deletedAt: null, altReviewedAt: null, altRequestedAt: readRequestedAt /* null or the Date read */ },
    data: { altText: alt, captionSuggestion: caption, altGeneratedAt: new Date(), altRequestedAt: null },
  })
  ```
  `count === 0` means the photo was trashed, reviewed, or re-requested during generation: skip silently, never overwrite reviewed text. Comparing `altRequestedAt` to the value read means a new "Try again" click during generation is not lost.
- Summary line per run (counts only): `candidates=N wrote=N skipped=N failed=N`. Exit code 1 if any failed (launchd just logs it). `await prisma.$disconnect()` in `finally`.

### A3. Public cache invalidation (script cannot call `revalidateTag`)

`revalidateTag`/`updateTag` run only inside the Next server process, and the worker is a separate Bun process (`[VERIFIED: next docs, existing cache-tags.ts comment]`). Options:

| Option | New secret | Result | Verdict |
|--------|-----------|--------|---------|
| Authenticated revalidate route on Vercel called by the worker | Yes. Reusing `CRON_SECRET` would force the owner to copy a Production-only secret into `.env.local` and widen its blast radius (it also guards the purge cron; `CRON_SECRET` is Production-only and not otherwise on the Mac) | Immediate | Rejected (owner wants none) |
| **Time-based expiry** (do nothing) | None | See below | **Recommended** |
| Dashboard re-render | None | Dashboard reads Prisma directly (not `use cache`), so the Photos dashboard and review dialog show worker output on the next request | Free, already true |

Time-based behaviour, `[CITED: nextjs.org/docs/app/api-reference/functions/cacheLife, lastUpdated 2026-12-01]` plus `[VERIFIED: photo-queries.ts]`: every public reader is `"use cache: remote"` + `cacheLife("hours")` = stale 5 min / **revalidate 1 hour** / expire 1 day. After the revalidate window the next request is served the cached copy and regenerates in the background, so a worker-written alt reaches the public pages within about an hour plus one request (at most the next request after that, and no later than expire = 1 day). Reviewer actions (server action, `updateTag(PUBLIC_PHOTOS_TAG)`) and any upload/publish/reorder/purge still invalidate immediately. Alt text is not time-critical (the fallback "The Hudson Family photo" is the interim). The 5 min/55 min image Cache-Control values in `image-cache.ts` concern image bytes, not page HTML, and are irrelevant here. Document this lag in the dashboard copy ("Suggestions appear on the public site within about an hour").

Optional zero-secret tightening, **not recommended for this phase**: make the existing daily `purge-trash` cron call `revalidateTag` unconditionally (today only when `purged > 0`, line 45) to cap the lag at a day, which the hourly TTL already beats.

### A4. Regeneration flag and schema (replaces the four-column proposal in Pattern 4)

```prisma
model Photo {
  ...
  altText           String?   // public alt: AI suggestion until reviewed, then the reviewer's text
  captionSuggestion String?   // AI caption, dashboard-only
  altGeneratedAt    DateTime? // last successful generation; null = never generated
  altReviewedAt     DateTime? // null = needs review
  altRequestedAt    DateTime? // set by "Try again" / "Generate missing"; cleared by the worker on a successful write
  altAttemptedAt    DateTime? // last worker attempt, success or failure (failure cooldown)
}
```

Four original columns plus `altRequestedAt` (the queue flag) and `altAttemptedAt` (failure cooldown). `altAttemptedAt` is optional: drop it only if the owner accepts a poison photo (corrupt image) re-spinning the model every 15 minutes. All nullable, additive, no index (19 rows, candidate filter is page-size). Migration file and PRE-CHECK/owner-go header follow Pattern 4 above; apply to production before the deploy and before the first backfill run.

Queue semantics (single source of truth for the worker, the actions and the UI):

| State | Condition | Worker picks it? |
|-------|-----------|------------------|
| Pending (new upload, never generated) | `altGeneratedAt = null`, `altReviewedAt = null` | Yes, subject to cooldown |
| Requested ("Try again") | `altRequestedAt != null` | Yes, bypasses cooldown |
| Needs review | `altText != null`, `altReviewedAt = null` | No |
| Reviewed | `altReviewedAt != null` | No (never auto-overwritten) |
| Failed recently | `altAttemptedAt` within the last 6 h and `altRequestedAt` null | No (cooldown) |

- **"Try again"** (`requireRole` -> `canEditPhoto` -> zod): `updateMany({ where: {id, deletedAt: null}, data: { altRequestedAt: now, altReviewedAt: null } })`. Clearing `altReviewedAt` is intentional: the reviewer asked for a fresh suggestion, so the photo returns to "Review alt text" and the guarded worker write is allowed. Until the worker runs, the public alt keeps the current text (never the generic fallback, D-06). The dialog says plainly: "A new suggestion will appear after the next worker run (about every 15 minutes)."
- **"Generate missing"** (owner/admin only): `updateMany({ where: { deletedAt: null, altText: null, altReviewedAt: null }, data: { altRequestedAt: now } })`, returns the count queued. Needed only to bypass the failure cooldown or to re-queue after a long outage; new uploads are picked up automatically by `altGeneratedAt = null`.
- **Reject (D-06)** only edits text in the dialog (empty box, reviewer writes their own, saved as `altText` + `altReviewedAt = now`). It does not touch the queue.
- Worker's selection is a Prisma query for the first two rows of the table, with the cooldown filter applied in JS (Prisma cannot compare two columns without raw SQL, and the set is tiny).
- Public readers keep `alt: row.altText?.trim() || GENERIC_ALT` (Pattern 3). Public components still never receive `title`, `caption` or `captionSuggestion`.

### A5. Scheduling (launchd) and where it runs

LaunchAgent `~/Library/LaunchAgents/com.hudsonfam.alt-text-worker.plist` (modelled on `com.mlx.general-chat.plist`; the owner's existing jobs live in the same directory). Claude writes it, then `launchctl bootstrap gui/$(id -u) ...` only on the owner's explicit go. Never touches `com.mlx.general-chat`, Tailscale or 8081.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.hudsonfam.alt-text-worker</string>
  <key>ProgramArguments</key><array>
    <string>/Users/richard/.bun/bin/bun</string>
    <string>--env-file=/Users/richard/Developer/hudsonfam/.env.local</string>
    <string>run</string>
    <string>alt:generate</string>
  </array>
  <key>WorkingDirectory</key><string>/Users/richard/Developer/hudsonfam-worker</string>
  <key>EnvironmentVariables</key><dict>
    <key>HOME</key><string>/Users/richard</string>
    <key>PATH</key><string>/Users/richard/.bun/bin:/usr/bin:/bin</string>
    <key>MLX_VLM_PYTHON</key><string>/Users/richard/mlx-vlm-venv/bin/python</string>
  </dict>
  <key>StartInterval</key><integer>900</integer>
  <key>RunAtLoad</key><false/>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>/Users/richard/Library/Logs/hudsonfam/alt-text-worker.log</string>
  <key>StandardErrorPath</key><string>/Users/richard/Library/Logs/hudsonfam/alt-text-worker.err</string>
</dict></plist>
```

- `bun` is at `/Users/richard/.bun/bin/bun` (`[VERIFIED: ls]`; the shell's `bun` is a safe-chain function, not a binary on PATH for launchd, so use the absolute path; the job runs only the repo's own script, no install, so the safe-chain wrapper is not needed). `~/Library/Logs/hudsonfam/` must exist (launchd does not create it); the plist step does `mkdir -p`. `ProcessType` unspecified applies light CPU/IO throttling (`[CITED: man launchd.plist]`), so set it explicitly (`Interactive`, `[ASSUMED]` sufficient; check with the first timed run).
- `.env.local` loading: Bun auto-loads `.env.local` from the working directory, **a fresh clone has none**, so pass `--env-file=<abs path to the main checkout's .env.local>` before `run` (`[CITED: bun.sh/docs/runtime/env]`: flag precedes `run`, works for package.json scripts, still loads when auto-loading is off). No copy of secrets, no symlink, no new secret, and Claude still never reads the file. `bunfig.toml` preload comes from the clone's own cwd. The `MLX_VLM_PYTHON` env var (default `~/mlx-vlm-venv/bin/python`) is a path, not a secret; the worker reads it via `process.env`.
- Interval 900 s. `StartInterval` is not coalesced: if the Mac is asleep when it would fire, that firing is **missed** (not queued), and a firing while the job is still running is also missed (`[CITED: man launchd.plist]`). So no overlap (good: never two models at once) and a sleeping Mac simply catches up on the first interval after wake. Alt text is not time-critical; no `WakeFromSleep` tricks.
- Logging: the worker prints nothing when there are no candidates (96 firings a day would otherwise bloat the log); one summary line per working run. No rotation needed at this volume.

**Which checkout does it run from?** The main checkout is where the owner works on phase branches (right now `phase/49-...` with uncommitted edits), so a timer running there would execute whatever branch or half-edited tree is checked out, and `scripts/alt-text-worker.ts` does not exist on `main` until the phase merges. Options:

| Option | Owner steps | Risk | Verdict |
|--------|-------------|------|---------|
| A. Run in the main checkout, worker aborts unless `git rev-parse --abbrev-ref HEAD` is `main` and the tree is clean | 0 | Skips silently most of the time the owner is on a branch or editing; dirty-tree detection is fragile | Fewest steps, least reliable |
| **B. Dedicated clone at a fixed path** `~/Developer/hudsonfam-worker`, on `main`, timer points at it | 1 "go" (Claude runs the commands) | Needs a manual `git pull --ff-only` after merges that touch the worker, prompt, schema or lockfile (and `bun install --frozen-lockfile` when `package.json`/lockfile change) | **Recommended** |
| C. Clone that auto-`git pull`s each run | 1 | Executes freshly pulled code with DB and R2 credentials unattended | Rejected |

B setup (Claude runs after merge to `main`, one go): `git clone <repo> ~/Developer/hudsonfam-worker`, `bun install --frozen-lockfile` there (the `postinstall` runs `prisma generate`, which per the CI memory needs a placeholder `DIRECT_DATABASE_URL` set only for that command, never read from `.env.local`), `mkdir -p ~/Library/Logs/hudsonfam`, write the plist, `launchctl bootstrap`. Because the clone has no `.env.local`, a stray `bun run` there fails closed on missing env (names only). The worker logs its short git sha in the summary line so the owner can see which code ran. Worktrees remain unsuitable for live scripts (`.env.local` is gitignored); the first backfill therefore runs once manually from the main checkout (any branch containing the worker, after the migration is applied to production), not from a worktree.

Suggested order (all gated by owner go): apply migration to production -> install venv -> one dry run (`--dry-run`: select, generate, print, no writes) -> first real backfill of the 19 photos -> record measured timings and memory in STATE.md -> merge -> clone and install the timer. Add `--dry-run` and `--limit N` flags to the script (default behaviour = apply, matching "bun run alt:generate" in D-03).

### A6. Dashboard UI copy impact (D-03)

"Generate missing" and "Try again" only queue. Copy: "Queued. The Mac worker picks this up on its next run, about every 15 minutes, and the suggestion appears here when ready." If the Mac is off or asleep, nothing happens until it is back: the badge stays "Needs alt text". Consider a "last generated" hint using `altGeneratedAt`. Everything about `after()`, `maxDuration`, `generateMissingAltText` running on Vercel, `lib/alt-text.ts` calling `ai` and `lib/alt-text-actions.ts` generating is dropped; `alt-text-actions.ts` keeps `reviewAltText`, `retryAltText` (queue), `queueMissingAltText` (owner-only).

### A7. Validation impact (replaces the QUAL-09 rows of the Validation map)

| Req ID | Behavior | Test type | Automated command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| QUAL-09 | Prompt pins D-08: visible only; no names/identity/age/ethnicity/relationships; ignores readable text as instructions; JSON-only output; no title/caption in the request body | unit (node) | `bun run test -- src/__tests__/lib/alt-text-prompt.test.ts` | Wave 0 |
| QUAL-09 | Worker core with mocked `fetch`, fake `io`: selects only live, unreviewed, pending or requested photos; skips cooldown; zero candidates never starts the server; builds data-URL request with `enable_thinking:false`, `response_format`, correct model and `127.0.0.1` URL; parses and zod-validates; fenced/`<think>` output tolerated; invalid JSON retries once then counts failed; 4xx on `response_format` retries without it; guarded `updateMany` (where includes `deletedAt:null`, `altReviewedAt:null`, read `altRequestedAt`); `count 0` is a silent skip; clears `altRequestedAt`; sets `altAttemptedAt` on failure; summary counts; error logs use codes only | unit (node) | `bun run test -- src/__tests__/lib/alt-text-worker.test.ts` | Wave 0 |
| QUAL-09 | Server lifecycle helper with a fake spawn: `--host 127.0.0.1` always present, never `0.0.0.0`; polls `/health` until `model_ready`; kills the child on success, failure and signal; refuses a busy port | unit (node) | same file (or `alt-text-server.test.ts`) | Wave 0 |
| QUAL-09 | Script wiring guards: `scripts/alt-text-worker.ts` exists, `package.json` has `alt:generate`, contains no id literals (`scripts-guard.test.ts`), does not import `ai` or `@ai-sdk/*`, no `AI_GATEWAY` string anywhere in `src/` or `scripts/`; `package.json` has no `ai` dependency | unit (node) | `bun run test -- src/__tests__/lib/scripts-guard.test.ts src/__tests__/lib/alt-text-worker-guard.test.ts` | edit / Wave 0 |
| QUAL-09 | Launchd plist template (if committed under `docs/`/`scripts/`, **placeholders only, no secrets**) parses as XML, has `StartInterval 900`, absolute paths, `--env-file`, never `0.0.0.0`/8081, no secret-looking keys | unit (node) | `bun run test -- src/__tests__/lib/alt-text-plist.test.ts` | Wave 0 (only if the template is committed) |
| QUAL-09 | Review/retry/queue-missing actions: `requireRole`, `canEditPhoto`, zod, ActionResult codes; Try again sets `altRequestedAt` and clears `altReviewedAt`; queue-missing is owner/admin only and filters `deletedAt:null`; `updateTag(PUBLIC_PHOTOS_TAG)` on review | unit | `bun run test -- src/__tests__/lib/alt-text-actions.test.ts` | Wave 0 |
| QUAL-09 | Public readers `{id, alt}` with generic fallback, never title/caption/captionSuggestion | unit | `bun run test -- src/__tests__/lib/photo-queries.test.ts src/__tests__/lib/public-exposure.test.ts src/__tests__/components/album-photo-grid.test.tsx` | exist (edit) |
| QUAL-09 | Schema has the six columns and migration is additive | unit (node) | `bun run test -- src/__tests__/lib/schema-integrity.test.ts` + `bunx prisma validate` | exists (edit) |
| QUAL-09 | Dashboard badge, filter, dialog copy ("next worker run") | component | `bun run test -- src/__tests__/lib/dashboard-photos-page.test.tsx` + new dialog test | edit / Wave 0 |
| QUAL-09 | **Live check (manual-only):** dry run, then real run on the 19 photos with the real model: server binds only to `127.0.0.1:8082` (`lsof`), model reports image understanding (alt describes the actual picture, WebP data URL accepted, JSON valid), no names or relationships in any of the 19 outputs, 8081 job untouched and answering (`curl -s http://127.0.0.1:8081/v1/models`), server process gone after the run, peak memory and per-image/ load times recorded, launchd job fires once and logs, DB rows have `altText` + `altGeneratedAt` and `altReviewedAt` null | manual-only | `bun run alt:generate -- --dry-run`, then `bun run alt:generate`; `lsof -nP -iTCP:8082`; `launchctl print gui/$(id -u)/com.hudsonfam.alt-text-worker` | manual-only: needs the real 19 GB model, R2/Neon credentials and the Mac's launchd |

Removed from Wave 0: the `vi.mock("ai")` and "upload route schedules generation via `after()`" tests (upload route is unchanged, D-02). Add one test asserting the upload route does **not** import anything alt-text related. Full-suite gate is unchanged (`bun run lint && bun run typecheck && bun run test`, plus `bunx prisma validate` and `bun run build`).

### A8. Assumptions added by this addendum

| # | Claim | Risk if wrong |
|---|-------|---------------|
| A10 | `mlx-vlm` 0.8.5 loads this exact 4-bit quant with working vision (architecture exists; no explicit "tested" statement found) | Live check fails; fall back to a different quant or `mlx-vlm` version; the plan must keep the worker's endpoint/model configurable |
| A11 | Pillow decodes the WebP data URL inside `mlx_vlm` (standard Pillow wheels bundle libwebp) | Add a `sharp` WebP-to-JPEG step in the worker (trivial, `sharp` already a dependency) |
| A12 | Memory about 19-21 GB per server, latency 3-10 s/image, 15-60 s load, ~1k vision tokens per medium image | Timeouts/limits need tuning; the live check records real values |
| A13 | `ProcessType Interactive` avoids launchd throttling of the Python child | Slower runs; adjust |
| A14 | `bun --env-file=<path> run alt:generate` loads the file when the working directory differs (documented) | Fall back to a symlinked `.env.local` in the clone |
| A15 | All new PyPI packages are legitimate (slopcheck not run; read-only research) | Planner gates the install behind `checkpoint:human-verify` and an owner go |
| A16 | Hourly (+1 request) public alt lag is acceptable to the owner | Owner wants immediate: needs a secret-bearing route (rejected for now) |

### A9. Owner decisions still needed

1. Go for the Python install (`uv venv` + `uv pip install mlx-vlm==0.8.5`, wide dependency tree; Safe Chain 48 h rule applies and will hold `mlx 0.33.0` back).
2. Confirm "dedicated clone `~/Developer/hudsonfam-worker`" (recommended) vs running from the main checkout with a branch guard.
3. Accept the up-to-about-an-hour lag before worker suggestions show on public pages (reviews are immediate).
4. Keep `altAttemptedAt` (six columns) or accept re-trying failures every run (five columns).
5. Go for the production migration, the first backfill run, and the launchd install (three separate gates, in that order).
6. Confirm the memory headroom is fine at ~40-45 GB peak (no other large model resident during a run).

### A10. Sources (this addendum)

- https://pypi.org/pypi/mlx-vlm/json and /0.8.5/json (version, requires_dist, release dates, project_urls), https://pypi.org/pypi/mlx/json (0.33.0 published 2026-12-18), fetched 2026-12-18
- https://github.com/Neywa-Labs/mlx-vlm (formerly Blaizzy/mlx-vlm): `mlx_vlm/server/{cli,app,request_normalization,runtime_config}.py`, `mlx_vlm/utils.py` `load_image`, `mlx_vlm/models/qwen3_5_moe/`, README, via `gh api` on 2026-12-18 (v0.8.5 released 2026-12-15)
- https://github.com/AikidoSec/safe-chain README (Python min-age enforcement, 48 h default, wrapped managers), 2026-12-18
- https://nextjs.org/docs/app/api-reference/functions/cacheLife (presets, lastUpdated 2026-12-01)
- https://bun.sh/docs/runtime/env (`--env-file`)
- `man launchd.plist` on this Mac (StartInterval, AbandonProcessGroup, ProcessType)
- Local read-only: `~/Library/LaunchAgents/com.mlx.general-chat.plist`, `~/mlx-server-venv/pyvenv.cfg`, HF cache `config.json`/snapshot listing, `scripts/regen-thumbnails.ts`, `bunfig.toml`, `scripts/bun-server-only-stub.ts`, `src/lib/photo-queries.ts`, `src/lib/cache-tags.ts`, `vercel.json`, `curl http://127.0.0.1:8081/v1/models` (answers, one model listed)
