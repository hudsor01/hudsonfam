# thehudsonfam.com

## What This Is
Custom family website. Next.js 16.5.3 App Router with Tailwind CSS v4.3.5, shadcn/ui, Prisma 7, Better Auth, on managed cloud (Vercel + Neon + Cloudflare R2). The family content hub — Grandma Hudson's digitized 1,000-recipe collection with a full UX layer (search, checkboxes, print, breadcrumbs, build-your-own-menu), plus Photos and an In Memory page — under a light-only theme (nav: Home · Recipes · Photos · In Memory). Photo alt text is drafted by a local alt-text worker and reviewed in the dashboard, and a daily hydration monitor watches production. **Blog and Family Updates were removed entirely in v5.0** (the site was consolidated to what it has real content for); the job-search pipeline was removed in v4.0; homelab monitoring is parked until the cluster returns.

## Core Value
A single home for the Hudson family — content for everyone, and Grandma Hudson's recipes preserved and made readable for even the oldest relatives.

## Tech Stack
- Next.js 16.5.3 (App Router, Server Components)
- Tailwind CSS v4.3.5 + shadcn/ui (41 files in `src/components/ui`, incl. custom `section-header` and `sortable`), light-only theme
- TypeScript
- Prisma v7 + PostgreSQL on **Neon** (serverless, pooled + direct URLs)
- Better Auth + Google OAuth + email/password — **Postgres-backed sessions (Redis removed in v4.0)**
- TanStack Form + TanStack Table
- sharp (image processing — WebP 2400px cap) → **Cloudflare R2 storage** (proxied via `/api/images`)
- MDX (recipes content, file-based in `content/recipes/`)
- Vitest + MSW; Playwright (hydration monitor only)
- Resend (REST, hosted templates) for verify/reset/invite mail
- **Alt-text worker** — `bun run alt:generate` on the owner's Mac (mlx-vlm, launchd agent); drafts land in `altText` (public alt, AI suggestion until reviewed) and the dashboard review queue; caption suggestions stay dashboard-only until accepted
- **Daily check** — `.github/workflows/hydration.yml` (hydration with Playwright, certificates and trash cleanup against production; opens an issue on failure)
- CI: `.github/workflows/{ci,audit,hydration}.yml` (scheduled workflows are disabled by GitHub after 60 days without repository activity)

## Architecture
Single Next.js monolith with route groups:
- `(public)` — public site (homepage, **recipes**, photos, In Memory/memorial; My Menu contextual)
- `(auth)` — login, signup, forgot, reset, verify
- `(dashboard)` — content management for family (photos, albums, events, members, memorial)
- No admin route group: homelab monitoring was deleted in Phase 30 (`/admin` 404s; FUTURE-02). Job-search pipeline **removed** in v4.0; Blog/Family Updates **removed** in v5.0.

## Deployment
git push to `main` → Vercel builds + deploys → Cloudflare DNS routes `thehudsonfam.com` (apex 308→`www`) to Vercel.
Postgres on Neon; images on Cloudflare R2 (proxied through `/api/images/[...path]`). `R2_ENDPOINT` must be the account host only (no `/bucket` segment); `getR2Client` normalizes it at runtime as a guard.
_(Pre-v4.0 the app deployed via GitHub Actions → GHCR → Flux → K3s behind a Cloudflare Tunnel; that pipeline is retired.)_

## Current State

**Shipped:** **v7.0 Security & Dependency Hardening, closed 2026-12-29 (tag `v7.0`).** 61/61 requirements across 10 phases (41-50), live in production. _(Prior: v6.0 Photo Management Overhaul, closed 2026-06-27.)_

**Current milestone:** v8.0 Family Stories (below).
**Re-platform context:** K3s homelab offline indefinitely (flood; equipment in storage). Data is safe but disconnected — recoverable later via FUTURE-01.

## Current Milestone: v8.0 Family Stories

**Goal:** Make it easy for relatives to add photos and memories, and make what is already here tell its story: who, when and where.

**Target features:**
- The In Memory page shows all his photos and the memories relatives share
- Photos show who, when and where, and link to the family tree
- A "Share a photo or memory" button that needs no account; the owner approves everything first
- Ready to invite about five relatives, whose uploads also wait for approval
- A home page with the newest photos and memories, the tree and the In Memory page
- The smaller fixes from the 2026-12-30 audit: link previews, photo descriptions, faint text, recipes on a phone

Requirements: `.planning/REQUIREMENTS.md` (32). Phases continue from 51.

## Last Milestone: v7.0 Security & Dependency Hardening (shipped 2026-12-29)

- **Access locked down:** invite-only signup enforced on the server, Better Auth admin endpoints blocked, Memorial and Featured owner-only, and bans or role changes end sessions at once.
- **Uploads that work from a phone:** HEIC conversion and resize in the browser, file-type and size validation, rate limits, and atomic upload and delete.
- **Safer responses:** security headers with a Report-Only CSP, private caching for unpublished photos, published-only public queries, and environment checks at startup.
- **Account lifecycle:** email verification, password reset and emailed invites through Resend; owner promotion requires a verified email.
- **Data integrity:** foreign keys and enums, a 30-day Trash with daily purge and R2 orphan sweep, and album locking verified on real Postgres.
- **Quality gates:** lint, typecheck, tests, build and `bun audit` required on main, plus a daily production hydration check and reviewed AI alt text.

Details: `.planning/milestones/v7.0-ROADMAP.md`.

### Validated (all milestones)
- v1.0: Core site, auth, CRUD, homelab dashboard, K8s deployment, memorial
- v1.1: Theme tokens, 28→41 shadcn components, animations, command palette
- v1.2: Theme alignment, TW4 features, sidebar, TanStack Form/Table, component integration
- v1.3: Services page, infra hardening, job search dashboard, photo compression, color consolidation
- v1.4: Jobs dashboard production deployment, 15/15 requirements verified, exhaustive browser UAT
- v2.0: useEffect audit, component structure cleanup, server/client boundaries, hydration fixes
- v3.0: Freshness + Zod safeParse at DB boundary, empty-state/link-out polish, salary defensive render, HMAC-signed owner-triggered webhooks, generalized regenerate pattern. 23 REQs; 564/564 tests green.
- v3.5: Migrated deploy from Forgejo+Woodpecker to GitHub Actions + GHCR + Flux; 13 CICD REQs. _(Pipeline retired in v4.0's cloud move.)_
- Recipes digitization (superpowers track): 1,000 recipes typed from the 1924 Modern Priscilla Cook Book into `content/recipes/`, categorized in book order, text-only, public.
- **v4.0 (2026-06-02):** Cloud re-platform (Vercel + Neon + Cloudflare R2; Redis dropped) · job-search + homelab admin deleted · recipes UX layer · global theme (light-only since v5.0) · 21/21 REQs, audit PASSED.
- **v5.0 (2026-06-03):** Blog + Family Updates pruned end-to-end (routes, MDX, `BlogPost`/`FamilyUpdate` models + migration, dashboard CRUD, redirects, prune-guard test) · recipes-first homepage · R2 photo pipeline fixed (album-less auth-gate D-01 data fix + `R2_ENDPOINT` normalization) · navbar/footer rebuilt to surviving IA (Home, Recipes, Photos, Events, In Memory at the time; Events was removed later) with active-route + a11y · quality gate (lint 0, 233 tests, build 1036 pages). 24/24 REQs (PRUNE/HOME/PHOTO/NAV/FOOT/DASH/QUAL). Shipped + verified live.
- **v6.0 (2026-06-27):** Photo Management Overhaul — `featured` surface collection drives a 3×3 homepage grid curated from a dashboard manager (live preview + drag + max-9 add-from-library); collections are the single organizing unit (album-exclusive membership, "All Photos" = uncollected); public /photos = collection cards + All Photos; no rendered filenames; no publish step (all uploads public). 3 starter collections seeded, "Moving to Dallas" removed (photos kept). 12/12 REQs (FEAT/COLL/PHOTOS/VIS) across phases 37–40. Shipped + verified live. _(Note: the Events feature and the theme switcher were also removed in standalone work between v5.0 and v6.0; nav is now Home · Recipes · Photos · In Memory, light-only.)_
- **v7.0 (2026-12-29):** Security & Dependency Hardening: invite-only signup and role lockdown, upload pipeline, HTTP hardening, account email lifecycle, data integrity with Trash, required CI and audit gates, accessibility and AI alt text. 61/61 REQs (AUTHZ/SEC/DEPS/UPL/ACCT/DATA/QUAL) across phases 41-50. Shipped + verified live.

## Backlog

**Carried forward (FUTURE backlog):**
- **FUTURE-01:** Restore homelab Postgres → migrate data into Neon once equipment is back online (data safe but disconnected).
- **FUTURE-02:** Re-enable live homelab monitoring (un-park the CLOUD-04 admin dashboard) when the cluster returns. (`src/proxy.ts` deleted in Phase 44; site-wide headers now live in `next.config.ts` `headers()`.)
- **FUTURE-03:** Closed 2026-12-30 by the owner: the 1,000 recipes are enough. No Menu Making, Menus or Table Service pages.
- **FUTURE-04:** Recipe full-text search across ingredients/steps. Done 2026-12-29.

**Tech debt / deferred (from v5.0 close):**
- (resolved) the old `tsc --noEmit` errors in test files are gone; `bun run typecheck` is clean and runs as a CI gate.
- Original NAS-era seed photo `d9c2e950…` was deleted (D-01); re-add via FUTURE-01 when the NAS data returns.

**Canonical refs:** `.planning/ROADMAP.md`, `.planning/milestones/v5.0-*.md`, `.planning/MILESTONES.md`, CLAUDE.md.

## Key Decisions
- TanStack Form (NOT react-hook-form) for all forms
- TanStack Table for admin data tables
- Never remove unused shadcn components — integrate instead
- All colors via globals.css @theme tokens — zero hardcoded Tailwind colors
- Single PR branch per milestone, merge only when complete
- **(v4.0)** Host on Vercel; Postgres on Neon; images on Cloudflare R2 — all free tier, no self-hosted dependency
- **(v4.0)** Sessions via better-auth on Postgres — Redis dropped entirely
- **(v4.0)** Job-search pipeline removed; homelab monitoring parked until cluster returns
- **(v4.0)** Recipes are file-based MDX in `content/recipes/`, text-only, public — no DB, no login
- **(v5.0)** YAGNI — removed Blog + Family Updates entirely rather than maintain empty surfaces; a permanent prune-guard test prevents re-introduction
- **(v5.0)** Surviving public IA: Home · Recipes · Photos · In Memory (My Menu stays contextual, not top-level nav). Events was dropped before v6.0
- **(v5.0)** Album-less photos are intentionally private (auth-gated); the photo-render fix assigns photos to albums rather than weakening the gate
- **(v5.0)** `R2_ENDPOINT` is the account host only; `getR2Client` strips a trailing `/<bucket>` at runtime as a defensive guard
- useMemo for derived state, not useEffect prop-to-state sync
- Explicit timezone (America/Chicago) on all date formatters to prevent hydration mismatch
- Photo capture date (Phase 43, D-06/D-07): `takenAt` is the camera wall-clock time from EXIF DateTimeOriginal, read in the browser before re-encode, with no timezone conversion (OffsetTimeOriginal ignored). It is stored as a UTC-labelled value in the tz-less column, so any display must format with `timeZone: 'UTC'` (not America/Chicago). Photos without a camera date keep `takenAt` null; existing photos cannot be backfilled.
- First registered user auto-promoted to owner via databaseHooks
- **(v7.0)** Invite gate enforced server-side in Better Auth `databaseHooks.user.create.before` — never client-only
- **(v7.0)** Unused deps are removed rather than upgraded (motion, date-fns, @tanstack/zod-form-adapter)
- **(v7.0)** Uploads resized/re-encoded in the browser before POST to stay under Vercel's 4.5 MB body limit
- **(v7.0, Phase 44)** CSP shipped Report-Only first; enforced since 2026-12-29 (with the heic-to/csp entry and zod `jitless`)
- **(v7.0, Phase 44)** Google OAuth tokens are never stored (account create/update hooks null them); rate limiting is DB-backed via the `rateLimit` table
- **(v7.0, Phase 44)** Published photos cache `public, max-age=300` (CDN 55 min), never `immutable`; unpublished photos are `private, no-store`
- **(v7.0, Phase 45)** No `.env.example`. This is a private family project, not open source, so no env template is kept. The env var names are documented in the CLAUDE.md "Environment Variables" section, and values live only in `.env.local` and Vercel. New env vars (e.g. `RESEND_API_KEY`) are added to CLAUDE.md and `src/lib/env.ts`, never to a template file.
- **(v7.0, close)** Stay on Prisma 7 for now (2026-12-29): Prisma 8 needs a full data-layer rewrite, and 8.0.1 fails `bun audit` through `tar` 7.5.24. Prisma 7 is maintained until 2028-06-22. Until a stable 7.x ships a patched `mysql2`, an owner-approved override pins it to 3.27.0
- **(v8.0)** Anything sent in by someone other than the owner waits for the owner's approval before it is public
- **(v8.0)** Faint gold and grey text is darkened to 4.5:1. This changes the Phase 49 D-13 decision for that text only; button and link colours stay

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition:**
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions

**After each milestone:**
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

Last updated: 2026-12-30, milestone v8.0 started
