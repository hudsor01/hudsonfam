# thehudsonfam.com

## What This Is
Custom family website. Next.js 16.5.1 App Router with Tailwind CSS v4.3.5, shadcn/ui, Prisma 7, Better Auth, on managed cloud (Vercel + Neon + Cloudflare R2). The family content hub — Grandma Hudson's digitized 1,000-recipe collection with a full UX layer (search, checkboxes, print, breadcrumbs, build-your-own-menu), plus Photos and an In Memory page — under a light-only theme (nav: Home · Recipes · Photos · In Memory). Photo alt text is drafted by a local alt-text worker and reviewed in the dashboard, and a daily hydration monitor watches production. **Blog and Family Updates were removed entirely in v5.0** (the site was consolidated to what it has real content for); the job-search pipeline was removed in v4.0; homelab monitoring is parked until the cluster returns.

## Core Value
A single home for the Hudson family — content for everyone, and Grandma Hudson's recipes preserved and made readable for even the oldest relatives.

## Tech Stack
- Next.js 16.5.1 (App Router, Server Components)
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
- **Hydration monitor** — `.github/workflows/hydration.yml` (daily, Playwright against production; opens an issue on failure)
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

**Shipped:** **v6.0 Photo Management Overhaul — closed 2026-06-27.** Owner-curated photos: a 3×3 featured homepage grid driven by a `featured` surface collection (dashboard manager with live preview + drag + capped add-from-library), collections as the single organizing unit (a photo lives in ≤1 collection; everything else is "All Photos"), public /photos = collection cards + All Photos, no rendered filenames, and no publish step (every upload is public). 12/12 REQs across 4 phases (37–40). Shipped to production + gated live-DB setup (featured + 3 starter collections seeded, "Moving to Dallas" removed keeping its photos, all photos visible); verified live. _(Prior: v5.0 Site Consolidation — closed 2026-06-03, tag `v5.0`.)_

**Current milestone:** v7.0 Security & Dependency Hardening (started 2026-12-06) — see below. Progress: Phase 41 (auth lockdown) complete 2026-12-08; Phase 42 (security deps + bun-only hygiene: next 16.5.0, sharp 0.35.6, better-auth 1.7.29, zod 4.6.7, prisma 7.10.1, postcss 8.5.34, vulnerable overrides removed, image optimizer off) complete 2026-12-10; Phase 43 (upload pipeline) complete; Phase 44 (HTTP hardening & exposure: security headers + Report-Only CSP, bounded/private photo caching, published-only public queries, robots/sitemap/noindex, per-page role checks, zod-validated actions + upload fields, server-only guards, boot env validation, DB rate limiting, stored Google tokens stripped) complete 2026-12-12 — SEC-02/03/04/06/07, AUTHZ-07/08 validated. Phases 45-48 complete (account lifecycle and email, remaining dependency targets, data integrity with soft-delete Trash and a 30-day purge cron, tests/CI/automation with a bun audit gate). Phase 49 (accessibility, alt text, monitoring, docs) in progress: keyboard-visible photo actions, reviewed alt text (alt-text worker plus dashboard review queue), hydration monitor, dead-code removal, docs sync.
**Re-platform context:** K3s homelab offline indefinitely (flood; equipment in storage). Data is safe but disconnected — recoverable later via FUTURE-01.

## Last Milestone: v6.0 Photo Management Overhaul (shipped 2026-06-27)

**Goal:** Give the owner real control over the photo experience — a curated homepage grid, collection-based organization, and a friction-free dashboard — without re-uploading anything.

**Target features:**
- **Featured homepage grid** — a 3×3 (up to 9) curated set, managed in the dashboard with a live preview + add-from-library + drag-to-arrange (a "surface" collection drives it, mirroring how `memorial` works). Fewer than 9 → fewer tiles, no empty slots.
- **Collections as the organizing unit** — a photo belongs to at most one collection; adding it to one removes it from All Photos / any other. Per-collection manage page (add from library, reorder). Delete the "Moving to Dallas" collection (keep its photos); seed three empty starter collections ("Extending 1407 Judy Driveway", "Richard Jr's 38th Birthday Dinner", "Dad's Trips to Japan").
- **Public /photos = collections (cards) on top, then All Photos** (= photos in no collection). Homepage shows the featured grid only.
- **No publish step** — every uploaded photo is public (in All Photos or its collection); the homepage is controlled solely by the featured grid. Existing photos all set visible; new uploads default visible; the publish toggle UI is removed.
- **No filenames rendered publicly** anywhere (photos page, lightbox, homepage).

**Reuse:** `Collection`/`CollectionPhoto` (surface vs album `kind`), `SortablePhotoGrid` + `PhotoLibraryPicker` (dashboard memorial/media pattern), `AlbumPhotoGrid` + `Lightbox`. Migrations are deliberate, owner-confirmed steps (not auto-applied on deploy).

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

## Current Milestone: v7.0 Security & Dependency Hardening

**Goal:** Close every issue found by the 2026-12-06 codebase audit (`.planning/v7.0-AUDIT.md` — 47 canonical issues: 1 critical, 6 high) and land every dependency version in the owner-edited `package.json` target manifest, without regressing the live site.

**Target features:**
- **Auth & access lockdown** — server-side invite-gated signup (atomic token consume, invite role/email applied), Better Auth admin-plugin endpoints locked to owner, owner-only surface collections (memorial/featured) incl. upload path + FEATURED_MAX, role/ban validation with session revocation, placeholder SVG XSS removed.
- **Security dependency upgrades** — next 16.5.0, sharp 0.35.6, better-auth 1.7.29, zod 4.6.7, postcss 8.5.34; vulnerable `resolutions` pins removed; bun-only package-manager hygiene; working Renovate security automation + CI `bun audit` gate.
- **Upload pipeline** — browser-side resize/re-encode before upload (fixes Vercel 4.5 MB limit + HEIC), magic-byte sniffing, pixel limits, single decode, per-user rate limit, EXIF `takenAt` actually extracted, atomic upload/delete.
- **HTTP hardening & exposure** — site-wide security headers + Report-Only CSP, private caching for auth-gated photos, `published` filter on every public query, unused Image Optimizer disabled, raw recipe `_inbox` photos out of `public/`.
- **Account lifecycle** — email verification + password reset via an email provider; OWNER_EMAIL promotion only on verified email; account linking; branded auth errors.
- **Remaining dependency targets** — every minor/patch and major in `package.json` (react 19.3, radix-ui 1.8.3, prisma 7.10.1, @tanstack/react-table 9, vitest 5, msw 3, jest-dom 8, happy-dom 21, @types/node 26, eslint 10, TypeScript 7) landed one-per-plan, or explicitly deferred if peer deps still block; unused `motion`/`date-fns`/`@tanstack/zod-form-adapter` removed.
- **Correctness & data integrity** — sortOrder collisions, dashboard pagination, collection form errors/slugs, FK + enum schema hygiene, surface collections seeded by migration, soft-delete, recovery runbook, canonical host, `'use cache'` on public queries.
- **Quality, a11y, tests, CI, docs** — behavioral tests for security-critical paths, build + `prisma validate` CI gates, token-only colors, TanStack Form everywhere, accessibility fixes, AI-generated photo alt text (SEED-002), hydration synthetic check (SEED-007), docs drift fixed.

**Constraints:** `package.json` stays as the target manifest (owner directive) — each phase commits `package.json` + `bun.lock` together for the packages it lands; Aikido Safe Chain 48h min-age is never bypassed; bun is the only package manager. Owner decisions locked at scoping: remove unused `motion`/`date-fns`/`@tanstack/zod-form-adapter`; fix uploads with browser-side resize (not presigned R2).

**Carried forward (FUTURE backlog):**
- **FUTURE-01:** Restore homelab Postgres → migrate data into Neon once equipment is back online (data safe but disconnected).
- **FUTURE-02:** Re-enable live homelab monitoring (un-park the CLOUD-04 admin dashboard) when the cluster returns. (`src/proxy.ts` deleted in Phase 44; site-wide headers now live in `next.config.ts` `headers()`.)
- **FUTURE-03:** Remaining recipe back-matter from the physical book — Menu Making prose, the ~100-menu Menus section (pairs with build-your-own-menu), Table Service.
- **FUTURE-04:** Recipe full-text search across ingredients/steps (search is name-only).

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
- **(v7.0, Phase 44)** CSP ships Report-Only first; enforcement (with the heic-to/csp entry) is a later step
- **(v7.0, Phase 44)** Google OAuth tokens are never stored (account create/update hooks null them); rate limiting is DB-backed via the `rateLimit` table
- **(v7.0, Phase 44)** Published photos cache `public, max-age=300` (CDN 55 min), never `immutable`; unpublished photos are `private, no-store`
- **(v7.0, Phase 45)** No `.env.example`. This is a private family project, not open source, so no env template is kept. The env var names are documented in the CLAUDE.md "Environment Variables" section, and values live only in `.env.local` and Vercel. New env vars (e.g. `RESEND_API_KEY`) are added to CLAUDE.md and `src/lib/env.ts`, never to a template file.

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

Last updated: 2026-12-18 — Phase 49 docs sync (QUAL-08); v7.0 phases 41-48 complete, Phase 49 in progress
