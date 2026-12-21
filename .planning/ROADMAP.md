# Roadmap

## v1.0 — Core Site (Complete)

- Plan 1: Project scaffolding + auth ✅
- Plan 2: Public site (design system, homepage, blog) ✅
- Plan 3: Photos, events, family updates ✅
- Plan 4: Admin panel (CRUD, member management) ✅
- Plan 5: Homelab dashboard (Glance replacement) ✅
- Plan 6: K8s deployment + migration ✅
- Bug fixes + audit ✅
- Tests (274 passing) ✅
- Memorial page (Richard Hudson Sr.) ✅
- Quick wins (RSS, iCal, sitemap, SEO, favicon, 404, loading states) ✅

## v1.1 — UI Enhancement (Complete)

- Phase 1: Foundation (theme tokens, OKLCH, shadcn bridge) ✅
- Phase 2: Core shadcn components (sonner, avatar, alert-dialog, sheet, tooltip, skeleton, select, switch) ✅
- Phase 3: Dashboard overhaul (breadcrumbs, tabs, dropdown menus) ✅
- Phase 4: Public site polish (animations, separators, scroll area) ✅
- Phase 5: Advanced (command palette, photo effects) ✅

## v1.2 — Integration Solidification (Complete)

- Phase 6: Theme alignment — fix CSS variable naming to shadcn standard, hardcoded colors, cn() patterns ✅
- Phase 7: Tailwind v4 quick wins — text-balance, text-pretty, field-sizing, accent-color, caret-color, open/not-* variants ✅
- Phase 8: Tailwind v4 advanced — container queries, shadow colors, scroll snap, 3D effects, accessibility variants, logical properties ✅
- Phase 9: shadcn sidebar upgrade — replace static aside with full SidebarProvider, collapsible, mobile-responsive ✅
- Phase 10: TanStack Form — install @tanstack/react-form + zod, migrate all forms to client-side validation ✅
- Phase 10.5: TanStack Table — install @tanstack/react-table, replace manual admin list rendering with data tables ✅
- Phase 10.7: TanStack Query evaluation — deferred (server-first architecture, no clear benefit) ✅
- Phase 11: Component integration — wire Calendar, Dialog, Drawer, Pagination, Popover, Progress into actual pages ✅
- Phase 12: Ecosystem tooling — shadcn skills, radix migration, blocks evaluation, additional components ✅

## v1.3 — Services, Infra & Job Search (Complete)

- Family services page (/dashboard/services) with live health status ✅
- Google OAuth redirect fix (callbackURL) ✅
- Photo auto-compression (2400px WebP q85) ✅
- Production fixes: "use client" directives, NAS write permissions ✅
- Flux image automation: timestamp tags replacing alphabetical SHA ✅
- Redis auth: REDIS_URL with password for K8s ✅
- Prisma connection pooling + Redis error handling ✅
- Job Search Dashboard (/admin/jobs) — table + kanban views ✅
- .env.example updated with all required vars ✅ (retired in v7.0 Phase 45: private project, no env template; env var names are documented in CLAUDE.md)

## v1.4 — Admin Dashboard Production Readiness (Complete)

- 3 phases (13-15), 15/15 requirements, completed 2026-04-08 — [archive](milestones/v1.4-ROADMAP.md)

## v2.0 — Code Quality Enhancement (✅ Shipped 2026-04-08)

4 phases (16-19), 4 plans, 22 REQs. Systematically audited + fixed React/Next.js code smells: zero unnecessary useEffects, clean component architecture, no SSR/client mismatches, full loading.tsx + error.tsx coverage, 268+ tests pass.

→ Full archive: [milestones/v2.0-ROADMAP.md](milestones/v2.0-ROADMAP.md) · requirements: [v2.0-REQUIREMENTS.md](milestones/v2.0-REQUIREMENTS.md)

<details>
<summary>Phase one-liners (collapsed)</summary>

- Phase 16 (useEffect Audit): zero unnecessary useEffects — 1 plan, 8 REQs (EFFECT-01..08), 2026-04-08
- Phase 17 (Component Structure & State Patterns): no nested components, immutable updates, optimal "use client" — 1 plan, 7 REQs (COMP-01/02 + BOUNDARY-01..05), 2026-04-08
- Phase 18 (Server/Client Boundaries & Hydration): zero hydration mismatches; loading.tsx + error.tsx for every route group — 1 plan, 4 REQs (HYDRATION-01/02 + RESILIENCE-01/02), 2026-04-08
- Phase 19 (Verification & Production Deploy): clean build, 268+ tests pass, prod deploy without regressions — 1 plan, 3 REQs (VERIFY-01/02/03), 2026-04-08

</details>

## v3.0 — AI Integration (✅ Shipped 2026-04-23 code-complete · production-verified 2026-04-25 via v3.5-P4 retroactive UAT)

5 phases (20-24), ~14 plans, 24 REQs. Closed the rendering gap between the n8n Job Search pipeline's LLM output and `/admin/jobs`. HMAC + idempotency safety scaffolding shipped (n8n-side verify deferred to SEED-006).

→ Full archive: [milestones/v3.0-ROADMAP.md](milestones/v3.0-ROADMAP.md) · requirements: [v3.0-REQUIREMENTS.md](milestones/v3.0-REQUIREMENTS.md)

<details>
<summary>Phase one-liners (collapsed)</summary>

- Phase 20 (Foundation): isStale util, Zod safeParse at jobs-db boundary, CSP on /admin/*, tailored resume rendered, schema-drift CI guardrail — 2026-04-21
- Phase 21 (Polish): Copy-to-clipboard with sonner toast, PDF download, empty-state copy, external-link icon, quality-score badge — 2026-04-22 (prod UAT 2026-04-25 = 5/5 PASS via CICD-12)
- Phase 22 (Salary Intelligence): SalaryIntelligenceSection with null-branch defensive render + provenance tags + LEFT JOIN LATERAL skeleton — 2026-04-22
- Phase 23 (Owner-Triggered Workflows): sendSignedWebhook primitive (HMAC + X-Idempotency-Key) + 4-sentinel error union + Research/Regenerate buttons — 2026-04-23
- Phase 24 (Regenerate Expansion): Generalized RegenerateButton + Resume/Salary Server Actions + silent-success warning state (4th variant) — 2026-04-23

</details>

## v3.5 — CI/CD Hardening (✅ Shipped 2026-04-25)

4 phases (25-28), 5 plans, 13/13 CICD REQs satisfied. Tag `v3.5-complete` (`f02440c`). 6-moving-part Forgejo+Woodpecker pipeline → 2-moving-part GitHub Actions + GHCR (per CLAUDE.md original intent). v3.0 prod-UAT debt cleared via Phase 28 retroactive UAT.

→ Full archive: [milestones/v3.5-ROADMAP.md](milestones/v3.5-ROADMAP.md) · summary: [v3.5-MILESTONE-SUMMARY.md](milestones/v3.5-cicd-hardening/v3.5-MILESTONE-SUMMARY.md) · audit: [v3.5-MILESTONE-AUDIT.md](milestones/v3.5-MILESTONE-AUDIT.md)

<details>
<summary>Phase one-liners (collapsed)</summary>

- Phase 25 (v3.5-P1 Pipeline Build): `.github/workflows/build-and-push.yml` shipped + first GHCR build green; warm-cache 2-6 min vs 10-min budget — 1 plan, 3 REQs, 2026-04-23
- Phase 26 (v3.5-P2 Flux Reconfig): Pod live on `ghcr.io/hudsor01/hudsonfam:20260424023904`; first templated ExternalSecret in homelab — 2 plans, 3 REQs, 2026-04-24
- Phase 27 (v3.5-P3 Decommission): 6 destructive ops across 4 systems retired the Forgejo+Woodpecker rollback safety net; pod stayed `ready=true restarts=0` — 1 plan, 3 REQs, 2026-04-25
- Phase 28 (v3.5-P4 Smoke + Retroactive UAT): 11m13s end-to-end smoke; CLAUDE.md §Deployment rewrite; Plan 21-08 + Phase 22/23/24 retroactive UAT closed v3.0 prod-UAT debt — 1 plan, 4 REQs, 2026-04-25

</details>

## v4.0 — Cloud Re-platform & Recipes Experience (✅ Shipped 2026-06-02)

3 phases (29-31), 8 plans, 21/21 REQs. Took thehudsonfam.com off the flooded K3s homelab onto managed cloud (Vercel + Neon + Cloudflare R2, no self-hosted dependency), deleted the job-search subsystem and homelab-monitoring admin entirely, and shipped the recipes UX layer (search, checkboxes, print, breadcrumbs+prev/next, build-your-own-menu) over the 1,000-recipe collection. Milestone audit PASSED. Tag `v4.0`.

→ Full archive: [milestones/v4.0-ROADMAP.md](milestones/v4.0-ROADMAP.md) · requirements: [v4.0-REQUIREMENTS.md](milestones/v4.0-REQUIREMENTS.md) · audit: [v4.0-MILESTONE-AUDIT.md](milestones/v4.0-MILESTONE-AUDIT.md)

<details>
<summary>Phase one-liners (collapsed)</summary>

- Phase 29 (Decommission Job Pipeline): job admin UI + API + lib + tests + schema-drift tooling + env deleted; build + suite green — 2 plans, 7 REQs (JOB-01..07), 2026-06-01
- Phase 30 (Cloud Re-platform): Prisma→Neon, Redis dropped, images→Cloudflare R2, homelab admin removed (`/admin` 404s), deps aged-pinned, K8s/Flux/Docker deleted, Vercel deploy + Cloudflare DNS cut over valid HTTPS — 3 plans, 9 REQs (CLOUD-01..09), 2026-06-02
- Phase 31 (Recipes Experience): cmdk search + breadcrumbs/prev-next, localStorage checkboxes, print/kitchen view, build-your-own-menu (`/my-menu`) — 3 plans, 5 REQs (RECIPE-01..05), 2026-06-02
- Post-100% enhancements: global light/dark theme (Ivory & Terracotta default / navy dark, next-themes), full-recipe menu printout, photo-thumbnail proxy fix

</details>

---

## v5.0 — Site Consolidation & Navigation Redesign (✅ Shipped 2026-06-03)

5 phases (32-36), 11 plans, 24/24 REQs. Consolidated the site to its real surface — removed Blog + Family Updates end-to-end (routes, content, Prisma models, dashboard CRUD, 308 redirects), made the homepage recipes-first, fixed the broken R2 photo pipeline (two root-cause bugs), rebuilt the navbar/footer to the surviving IA with active-route + a11y, and closed a clean quality gate. Shipped + verified live on thehudsonfam.com. Tag `v5.0`.

→ Full archive: [milestones/v5.0-ROADMAP.md](milestones/v5.0-ROADMAP.md) · requirements: [v5.0-REQUIREMENTS.md](milestones/v5.0-REQUIREMENTS.md)

<details>
<summary>Phase one-liners (collapsed)</summary>

- Phase 32 (Prune & Dashboard Cleanup): Blog + Family Updates removed end-to-end (public routes, MDX content, BlogPost/FamilyUpdate Prisma models, dashboard CRUD, 308 redirects); dashboard consolidated to surviving areas — 3 plans, 8 REQs (PRUNE-01..05, DASH-01..03), 2026-06-02
- Phase 33 (Homepage Restructure): recipes-first homepage — Hero (Browse Recipes CTA + RecipeSearch), 6 featured cards, live Photos + Events sections, Sidebar + WeatherWidget retired — 1 plan, 3 REQs (HOME-01..03), 2026-06-02
- Phase 34 (Photo Pipeline Fix): two root-cause bugs fixed — album-less auth-gate (D-01 data fix: delete orphan, assign album) + R2_ENDPOINT bucket-suffix normalization in getR2Client; photos render end-to-end, verified live in prod (200/image/webp) — 3 plans, 4 REQs (PHOTO-01..04), 2026-06-03
- Phase 35 (Navbar & Footer IA): navbar = Home·Recipes·Photos·Events·In Memory with active-route (nav-link.tsx + usePathname + aria-current, shared isNavActive helper) + mobile drawer; footer matches IA — 2 plans, 5 REQs (NAV-01..03, FOOT-01..02), 2026-06-03
- Phase 36 (Quality Gate): build/test/lint clean (lint 0, 233 tests, build 1036 pages), permanent v5.0 prune-guard regression test, 8-page console sweep (0 errors) + 375px human-UAT — 2 plans, 4 REQs (QUAL-01..04), 2026-06-03

</details>

---

## v6.0 — Photo Management Overhaul (🚧 In Progress)

**Milestone Goal:** Give the owner real control over the photo experience — a curated homepage grid, collection-based organization, and a friction-free dashboard — without re-uploading anything.

**Phases:** 37-40 (4 phases)
**Requirements:** 12 (FEAT-01..04, COLL-01..03, PHOTOS-01..03, VIS-01..02)
**Branch:** `milestone/v6.0-photos`

## Phases

- [x] **Phase 37: Data Model & Actions Foundation** — Single-collection enforcement, All-Photos query, `featured` surface collection model, visibility defaults applied (completed 2026-06-27)
- [x] **Phase 38: Public Surfaces** — Homepage 3×3 featured grid, /photos = collection cards + All Photos section, filenames suppressed everywhere public (completed 2026-06-27)
- [x] **Phase 39: Dashboard Management** — Featured manager (live preview + add-from-library + drag, max 9), per-collection manage page (add + reorder), publish toggle removed (completed 2026-06-27)
- [x] **Phase 40: Data Setup & Quality Gate** — Delete "Moving to Dallas" / keep photos, seed 3 starter collections + featured surface collection, verify live, lint/test/build green (completed 2026-06-27)

## Phase Details

### Phase 37: Data Model & Actions Foundation

**Goal**: The data layer enforces collection exclusivity and exposes the queries public and dashboard surfaces need — a photo can belong to at most one collection, "All Photos" returns uncollected photos, and a `featured` surface collection exists to drive the homepage grid
**Depends on**: Nothing (first phase of v6.0; builds on v5.0 baseline)
**Requirements**: COLL-01, FEAT-04, VIS-01, VIS-02
**Success Criteria** (what must be TRUE):

  1. Assigning a photo to a collection via any server action removes it from any previous collection in the same operation (no photo appears in two collections)
  2. The "All Photos" query returns exactly the photos with no `collectionId` — adding a photo to a collection removes it from this set, removing it from a collection returns it here
  3. A `featured` surface collection (kind=surface, name=featured) row exists in the database and its `CollectionPhoto` join rows drive the homepage grid (same pattern as `memorial`)
  4. All existing photos have `published=true` in the database; newly uploaded photos default to `published=true`; no owner action is required to publish

**Plans**: 2 plans

- [x] 37-01-PLAN.md — Album exclusivity (COLL-01) + max-9 featured guard (FEAT-04) in addPhotoToCollection + tests
- [x] 37-02-PLAN.md — getUncollectedPhotos() All-Photos helper + upload default published:true (VIS-01/VIS-02) + tests

### Phase 38: Public Surfaces

**Goal**: Visitors see a curated 3×3 featured grid on the homepage and a reorganized /photos page — collection cards on top, uncollected photos below — with no filenames rendered anywhere
**Depends on**: Phase 37
**Requirements**: FEAT-01, PHOTOS-01, PHOTOS-02, PHOTOS-03
**Success Criteria** (what must be TRUE):

  1. The homepage shows up to 9 featured photos in a grid; if fewer than 9 are in the featured set, only those tiles render (no empty placeholders)
  2. Visiting /photos shows every collection as a card at the top of the page
  3. Below the collection cards, /photos shows an "All Photos" section containing every photo that is in no collection
  4. No photo filename, file path, or title text is visible anywhere on the public site — not on the homepage grid, not on /photos, not inside the lightbox

**Plans**: 2 plans

- [x] 38-01-PLAN.md — getFeaturedPhotos() query + unit tests; homepage 3×3 featured grid (no placeholder tiles, graceful empty) [FEAT-01]
- [x] 38-02-PLAN.md — /photos All Photos via getUncollectedPhotos() + keep collection cards; strip title/caption overlays from album grid & lightbox; prod-readiness assertions [PHOTOS-01/02/03]

**UI hint**: yes

### Phase 39: Dashboard Management

**Goal**: The owner can curate the featured homepage grid (live preview, add from library, drag to reorder, max 9) and manage each collection's photos (add from library, reorder) — all from the dashboard — with the publish toggle gone
**Depends on**: Phase 37
**Requirements**: FEAT-02, FEAT-03, COLL-02
**Success Criteria** (what must be TRUE):

  1. The owner opens the featured manager and sees a live preview that mirrors how the homepage grid will appear, including the current order of featured photos
  2. The owner can add any photo from the full library to the featured set and drag to reorder; the set enforces a maximum of 9 with no duplicates
  3. The owner can open a per-collection manage page, add photos from the library (which removes them from any other collection), and drag to reorder photos within the collection
  4. No publish toggle, publish button, or publish-related UI element appears anywhere in the dashboard photo or upload flows

**Plans**: 3 plans

- [x] 39-01-PLAN.md — Featured manager (/dashboard/photos/featured): live 3×3 preview + SortablePhotoGrid reorder + add-from-library, max-9 surfaced, graceful when featured collection absent; generalize PhotoLibraryPicker [FEAT-02, FEAT-03]
- [x] 39-02-PLAN.md — Per-collection manage page: add-from-library (getUncollectedPhotos → addPhotoToCollection album-exclusive) alongside existing reorder grid [COLL-02]
- [x] 39-03-PLAN.md — Remove publish toggle (photo-actions Switch + upload checkbox → always published:true), quiet status label instead of filename + Featured link on photos page, source-level regression tests [crit-4 / VIS-02 UI]

**UI hint**: yes

### Phase 40: Data Setup & Quality Gate

**Goal**: Live data matches the intended state — "Moving to Dallas" collection removed (photos preserved), three starter collections exist, the featured surface collection is seeded — and the build is clean
**Depends on**: Phase 38, Phase 39
**Requirements**: COLL-03
**Success Criteria** (what must be TRUE):

  1. The "Moving to Dallas" collection no longer exists; photos that were in it appear in the "All Photos" section on /photos (no photos deleted)
  2. Three collections exist in the live database: "Extending 1407 Judy Driveway", "Richard Jr's 38th Birthday Dinner", "Dad's Trips to Japan"
  3. The featured surface collection exists and the homepage featured grid renders correctly on thehudsonfam.com
  4. `npm run lint`, `npm test`, and `npm run build` all exit 0 with no new errors or warnings

**Plans**: TBD

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 37. Data Model & Actions Foundation | 2/2 | Complete    | 2026-06-27 |
| 38. Public Surfaces | 2/2 | Complete    | 2026-06-27 |
| 39. Dashboard Management | 3/3 | Complete    | 2026-06-27 |
| 40. Data Setup & Quality Gate | 1/1 | Complete    | 2026-06-27 |

---

## v7.0 — Security & Dependency Hardening (🚧 In Progress)

**Milestone Goal:** Close every exploitable hole found by the v7.0 audit (open signup, admin-plugin privilege escalation, surface-collection access, placeholder XSS), land the owner's target dependency manifest, and harden uploads, HTTP exposure, account lifecycle, data integrity and quality gates.

**Phases:** 41-50 (10 phases), ordered by exploitability; Phase 50 closes the milestone audit's tech debt
**Requirements:** 61 (AUTHZ-01..08, SEC-01..07, DEPS-01..17, UPL-01..06, ACCT-01..04, DATA-01..09, QUAL-01..10)
**Branch:** `milestone/v7.0-hardening`
**Source:** `.planning/v7.0-AUDIT.md`

**Milestone-wide rules (apply to every phase):**

- Every phase ends with `bun run lint`, `bun run typecheck`, `bun run test` green and a successful Vercel preview build.
- Packages landed in a phase commit `package.json` + `bun.lock` together. The owner-edited `package.json` is the target manifest: never reverted wholesale.
- Aikido 48h min-age is never bypassed; bun is the only package manager.
- Migrations are deliberate, owner-confirmed steps and are never auto-applied.

### Phases

- [x] **Phase 41: Auth & Access Lockdown** - Invite-only signup enforced on the server, admin-plugin escalation closed, surface collections owner-only, role/ban hardening, placeholder XSS fixed (completed 2026-12-08)
- [x] **Phase 42: Security Dependency Upgrades & Package Hygiene** - bun-only re-baseline, next/sharp/better-auth/zod/prisma/aws-sdk security upgrades, vulnerable overrides removed, image optimizer disabled (completed 2026-12-10)
- [x] **Phase 43: Upload Pipeline** - Phone/HEIC uploads work via browser resize, magic-byte validation, rate limits, EXIF date, atomic upload/delete (completed 2026-12-11)
- [x] **Phase 44: HTTP Hardening & Exposure** - Security headers + CSP report-only, photo cache/published fixes, recipe-source photos off public/, indexing policy, owner-only page checks, server-only guards, env validation (completed 2026-12-12)
- [x] **Phase 45: Account Lifecycle & Email** - Password reset, email verification, verified-only owner promotion, account linking (completed 2026-12-13)
- [x] **Phase 46: Remaining Dependency Targets** - Minor/patch bumps and one plan per major (react-table, vitest, msw, jest-dom, happy-dom, @types/node, eslint 10 / TS 7 conditional), unused deps removed (completed 2026-12-14, PR #36)
- [x] **Phase 47: Correctness & Data Integrity** - sortOrder/pagination/slug bugs, schema FKs + enums, seed migration, soft delete + recovery runbook, canonical host, caching, script cleanup (completed 2026-12-18)
- [x] **Phase 48: Tests, CI & Automation** - Behavioral security tests, build/prisma CI gates, localStorage warning fix, Dependabot alerts + daily/PR bun audit gate (Renovate dropped by owner decision 2026-12-18) and final zero-reachable-high audit (completed 2026-12-18)
- [x] **Phase 49: Accessibility, Alt Text, Monitoring & Docs** - Token-only colors, tanstack forms everywhere, a11y fixes, AI alt text, hydration canary, dead code removal, docs sync (completed 2026-12-19)
- [x] **Phase 50: v7.0 Audit Tech Debt Cleanup** - Close the code, CI and process items from `.planning/v7.0-MILESTONE-AUDIT.md` before the milestone closes (completed 2026-12-20)

### Phase Details

### Phase 41: Auth & Access Lockdown

**Goal**: Only invited people can create accounts, and no non-owner can escalate privileges or touch owner-only surface collections
**Depends on**: Nothing (first phase of v7.0; critical open-signup fix ships first)
**Requirements**: AUTHZ-01, AUTHZ-02, AUTHZ-03, AUTHZ-04, AUTHZ-05, AUTHZ-06, SEC-01
**Success Criteria** (what must be TRUE):

  1. A POST to `/api/auth/sign-up/email` or a Google OAuth sign-in with no valid, unused, unexpired invite is rejected on the server and creates no user
  2. An invite works exactly once: two concurrent signups with the same token cannot both succeed; the new user gets the invite's role; a mismatched invite email is rejected
  3. An admin or member calling set-role, impersonate, set-user-password, remove-user, ban or list-users gets 403, and an admin cannot promote themselves to owner or act on the owner
  4. A member cannot add, remove or reorder photos in memorial/featured (actions or upload route), Featured respects the 9-photo cap, and members see no owner-only controls
  5. Banning or demoting a user revokes their sessions immediately, role changes accept only valid roles and cannot target the owner or self, and `/api/images/placeholder/[id]` with a `<script>` payload returns safe output with `nosniff` and a restrictive CSP

**Plans**: 9 plans
Plans:
**Wave 1**

- [x] 41-01-PLAN.md — Better Auth invite gate (user.create.before, atomic claim), /admin/* block, cookieCache removed, error-code/copy module
- [x] 41-02-PLAN.md — Collection.createdById schema + hand-authored migration (unapplied), permission helpers, typed ActionResult contract + code→copy map (D-19), surface/ownership rules in collection actions

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 41-03-PLAN.md — Invite cookie server action, server-validated /signup, branded /login refusal/banned alerts, mark-used POST removed
- [x] 41-04-PLAN.md — Role validation, owner/self guards, session revocation on ban/role change, banned requireSession, email-required member-only invites, typed action results + Members UI
- [x] 41-05-PLAN.md — Upload route surface/Featured-cap/album-ownership checks before processing; placeholder SVG XSS fix (SEC-01)
- [x] 41-06-PLAN.md — Role-aware photo actions menu (result-code toasts), photos page and upload selector (no owner-only controls for members)
- [x] 41-07-PLAN.md — Album page/collections list gating, read-only photo grid, result-code toasts in grid/picker/collection form

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 41-08-PLAN.md — [BLOCKING] owner applies D-08 migration; build gate; branch push + Vercel preview

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 41-09-PLAN.md — Human UAT of Google invite round trip on preview (D-17); dedicated Phase 41 PR to main, owner-merged (D-18); post-deploy production user audit (D-01)

**Owner decisions**: none
**Notes**: May need a deliberate migration step for invite consumption if schema changes; owner-confirmed, never auto-applied.
**UI hint**: yes

### Phase 42: Security Dependency Upgrades & Package Hygiene

**Goal**: The repo builds on bun only and the exploitable dependency advisories are closed, with the image optimizer attack surface removed
**Depends on**: Phase 41
**Requirements**: DEPS-01, DEPS-02, DEPS-03, DEPS-04, DEPS-05, SEC-05
**Success Criteria** (what must be TRUE):

  1. `pnpm-lock.yaml` and `pnpm-workspace.yaml` are gone, `packageManager` is `bun@1.3.14`, and a clean `bun install --frozen-lockfile` plus lint, typecheck and test pass on the real tree (first plan)
  2. next/eslint-config-next 16.5.0 and sharp 0.35.6 are installed, and an upload round-trip plus every photo surface still work
  3. better-auth 1.7.29 and zod 4.6.7 are installed, Google and email sign-in work on a Vercel preview, and any `@better-auth/cli generate` schema changes are migrated with owner confirmation
  4. The vite, postcss, @hono/node-server, defu and kysely overrides are removed (postcss 8.5.34 direct), and prisma/@prisma/client/adapter-pg 7.10.1 and @aws-sdk/client-s3 3.1185.0 are installed with a regenerated client
  5. `/_next/image` is disabled via `images.unoptimized` and every photo still renders

**Plans**: TBD
**Owner decisions**: none (DEPS-01 plan must be first). Respects Aikido 48h age; wait rather than bypass.
**Notes**: Better Auth schema migration (if any) is an owner-confirmed step. The better-auth 1.6 -> 1.7 upgrade is coupled to production (41 D-20): the oAuthProxy state/profile encryption and hand-off path differ between versions, so preview Google sign-in fails while preview and production run different versions. Test 1.7 previews with email/password only until 1.7 is on production, re-verify `guardOAuthProxyCallback` against the 1.7 plugin (`/callback/:id/oauth-proxy`, hashed verification identifiers), and update the 1.6.x version tripwire in `src/__tests__/lib/auth-oauth-proxy.test.ts`.

### Phase 43: Upload Pipeline

**Goal**: Family members can upload real phone photos reliably and safely, and uploads and deletes never leave orphans
**Depends on**: Phase 42 (sharp 0.35.6, zod 4.6.7)
**Requirements**: UPL-01, UPL-02, UPL-03, UPL-04, UPL-05, UPL-06
**Success Criteria** (what must be TRUE):

  1. A 12 MB phone JPEG and an iPhone HEIC photo both upload successfully from the dashboard; the browser resizes to about 2400px first, the server rejects HEIC/HEIF, and an oversized request shows a clear message
  2. A file whose magic bytes are not JPEG/PNG/WebP/GIF is rejected regardless of declared type, and sharp runs with an input-pixel limit and a single full-resolution decode
  3. Exceeding the per-user rate limit or daily cap returns a clear error
  4. Uploaded photos record `takenAt` from EXIF under the documented timezone rule
  5. A failed upload or delete leaves no orphaned R2 objects or DB rows, deleting an album cover photo clears `coverPhotoId` via FK, and the preview creates and revokes one blob URL per file

**Plans**: 13 plans

Plans:
**Wave 1**

- [x] 43-01-PLAN.md — Phase branch + pure helpers: upload constants/copy, magic-byte sniff, takenAt rule, Chicago-day burst/daily limits

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 43-02-PLAN.md — Route: header-only Content-Length precheck + 4 MiB 413, magic-byte 400, burst/daily 429 with code, takenAt field

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 43-03-PLAN.md — Single-decode sharp (40 MP limit, failOn), 2400 fit-inside, 800px thumbs, partial-write cleanup; drop 10mb Server Action limit

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 43-04-PLAN.md — Atomic upload (nested create + compensating R2 delete), DB-first delete, FK-safe cover update

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 43-05-PLAN.md — coverPhotoId FK (SetNull) + count index migration (unapplied, statements pinned by static test); D-06 docs, WR-04 closed, ROADMAP D-01 wording

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 43-06-PLAN.md — [BLOCKING] Owner applies migration; read-only pre-check and `_prisma_migrations`/pg_constraint verification

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 43-07-PLAN.md — Owner-gated heic-to + exifr (libheif-js fallback): scratch-dir install, index-only commit, owner package.json untouched

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 43-08-PLAN.md — Browser prepareFile: EXIF date, lazy HEIC conversion, oriented 2400 resize, JPEG size loop, response classification

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 43-09-PLAN.md — Upload form rewrite per UI-SPEC: blob URL lifecycle, per-file states, failure reasons, Retry failed, daily stop, burst pause

**Wave 10** *(blocked on Wave 9 completion)*

- [x] 43-10-PLAN.md — Thumbnail regen core + script; production dry run

**Wave 11** *(blocked on Wave 10 completion)*

- [x] 43-11-PLAN.md — PR + preview HUMAN-UAT (desktop Chrome runs, owner iPhone, FK check, round-trip cleanup)

**Wave 12** *(blocked on Wave 11 completion)*

- [x] 43-12-PLAN.md — Owner go, merge, production deploy watch, phase-branch fast-forward + milestone ref move (no branch switch)

**Wave 13** *(blocked on Wave 12 completion)*

- [x] 43-13-PLAN.md — Owner-approved thumbnail backfill --apply on production R2 + spot checks

**Owner decisions**: Upload architecture (client resize chosen; presigned deferred to UPL-F1); EXIF timezone semantics (closes WR-04); originals are the browser-shrunk 2400px upload re-encoded to WebP (D-01); keeping full-resolution camera files is deferred to UPL-F1 / DATA-06.
**Notes**: FK for `coverPhotoId` is a deliberate, owner-confirmed migration.
**UI hint**: yes

### Phase 44: HTTP Hardening & Exposure

**Goal**: Responses, caches and public data expose only what they should, and server-side checks are explicit rather than layout-dependent
**Depends on**: Phase 42 (next 16.5.0), Phase 43 (stable photo upload surfaces)
**Requirements**: SEC-02, SEC-03, SEC-04, SEC-06, SEC-07, AUTHZ-07, AUTHZ-08
**Success Criteria** (what must be TRUE):

  1. Every response carries `X-Content-Type-Options`, `X-Frame-Options: DENY`/`frame-ancestors 'none'`, `Referrer-Policy` and `Permissions-Policy`, and a site-wide Report-Only CSP shows no violations on main pages; `src/proxy.ts` is deleted or deliberately wired
  2. Auth-required photo responses are `private, no-store` and public ones are not `immutable`; every public photo query filters `published: true` and public client components receive no user IDs or R2 keys
  3. Raw recipe-source photos are no longer served from `public/` and no public asset carries EXIF/location data
  4. Photo page indexing follows the owner's decision, auth/utility pages are `noindex`, and titles do not repeat the site name
  5. Every owner-only dashboard page and query runs its own role check; server actions and the upload route validate with zod and return readable errors; `server-only` guards, boot-time env validation, DB-backed rate limiting and removal of stored OAuth tokens are in place

**Plans**: 16 plans

Plans:
**Wave 1**

- [x] 44-01-PLAN.md — Phase branch; Wave 0 server-only plumbing (Vitest alias, Bun preload stub); server-only guards on prisma/images/auth/session/auth-hooks

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 44-02-PLAN.md — Better Auth rateLimit Prisma model + hand-authored unapplied migration + parity test

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 44-03-PLAN.md — [BLOCKING] Owner applies the rateLimit migration; read-only verification (before any rate-limit code or push)

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 44-04-PLAN.md — Owner adds /recipes-inbox/ to .gitignore; raw inbox photos moved out of public/; README + round-trip script; public/ EXIF guard

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 44-05-PLAN.md — Better Auth: strip Google tokens via account hooks (D-14), database rate limiting, 429 alert on login/signup/forgot

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 44-06-PLAN.md — Boot-time zod env validation (instrumentation register, names only); local next build

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 44-07-PLAN.md — Security headers + Report-Only CSP in next.config, delete src/proxy.ts; bounded public photo cache, private no-store auth branch, placeholder headers

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 44-08-PLAN.md — Published-only public photo queries; public components receive { id } only; D-15 album listing

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 44-09-PLAN.md — robots/sitemap per D-01..D-04, noindex on auth/dashboard/my-menu, single title suffix

**Wave 10** *(blocked on Wave 9 completion)*

- [x] 44-10-PLAN.md — Per-page dashboard role checks; shared zod primitives and typed-error copy

**Wave 11** *(blocked on Wave 10 completion)*

- [x] 44-11-PLAN.md — Zod-validated collection and dashboard actions with typed Prisma errors; UI-SPEC toast fallback

**Wave 12** *(blocked on Wave 11 completion)*

- [x] 44-12-PLAN.md — Upload route field validation (invalid_fields 400 + form copy); my-menu, signup and invite-validate input validation

**Wave 13** *(blocked on Wave 12 completion)*

- [x] 44-13-PLAN.md — Phase gate; owner confirms Vercel env scopes and approves push; PR + CI + preview

**Wave 14** *(blocked on Wave 13 completion)*

- [x] 44-14-PLAN.md — Preview HUMAN-UAT in the owner's Chrome (CSP console, headers, OAuth token stripping, rate limit, cleanup)

**Wave 15** *(blocked on Wave 14 completion)*

- [x] 44-15-PLAN.md — Owner go; merge --match-head-commit; production deploy watch and read-only probes

**Wave 16** *(blocked on Wave 15 completion)*

- [x] 44-16-PLAN.md — Post-merge: owner token-clear UPDATE, Vercel CDN purge + 800px thumbnail verification, owner CLAUDE.md to-do

**Owner decisions**: Search indexing of family photos; raw `_inbox` photos (move only vs purge from git history).
**Notes**: Dropping stored OAuth token columns/data is an owner-confirmed migration step.

### Phase 45: Account Lifecycle & Email

**Goal**: Users can recover and verify accounts by email, and owner promotion and OAuth linking are safe
**Depends on**: Phase 41, Phase 42 (better-auth 1.7.29)
**Requirements**: ACCT-01, ACCT-02, ACCT-03, ACCT-04
**Success Criteria** (what must be TRUE):

  1. A user can reset a forgotten password via an emailed link, and the forgot-password page shows real errors without revealing whether an account exists
  2. A new email/password account cannot sign in until the email is verified
  3. `OWNER_EMAIL` auto-promotion only happens for a verified email
  4. A user who signed up with email/password can sign in with Google on the same account (and vice versa), and OAuth errors land on a branded page

**Plans**: 12 plans, 8 waves (45-12 added during UAT) (run one after another on the main tree)
**Owner decisions**: Email provider resolved: Resend Pro via REST, sender `The Hudson Family <hello@thehudsonfam.com>` (45-CONTEXT D-01..D-03).
**UI hint**: yes

- [x] 45-01-PLAN.md — Email template contract, template HTML sources, hex-to-globals.css pin test
- [x] 45-02-PLAN.md — Resend fetch helper, per-recipient cap (rateLimit table), RESEND_API_KEY required at boot
- [x] 45-03-PLAN.md — auth-errors copy and codes, AuthAlert success variant
- [x] 45-04-PLAN.md — Better Auth email config, auth-email adapter, after() background sends, dist parity, lifecycle tests
- [x] 45-05-PLAN.md — /verify page, resend control, /verify/complete route, signup handoff
- [x] 45-06-PLAN.md — /login, /forgot, /reset states (closes 44 WR-03/WR-06)
- [x] 45-07-PLAN.md — ACCT-03 owner-promotion tests, full gate, VALIDATION sign-off
- [x] 45-08-PLAN.md — Owner: Resend domain + DNS (Claude in Chrome only on go), owner creates the API key
- [x] 45-09-PLAN.md — Claude builds and publishes the Resend templates in Chrome; owner reviews
- [x] 45-10-PLAN.md — Owner pushes; preview smoke checks, DKIM/DMARC header check, full preview UAT
- [x] 45-11-PLAN.md — Delete UAT test accounts (owner, or Claude on go), STATE update, owner CLAUDE.md to-do
- [x] 45-12-PLAN.md — Invite email from the Members page (added during UAT, D-29..D-32)

### Phase 46: Remaining Dependency Targets

**Goal**: Every remaining changed entry in the owner's `package.json` is landed or explicitly resolved, one major at a time
**Depends on**: Phase 42
**Requirements**: DEPS-06, DEPS-07, DEPS-08, DEPS-09, DEPS-10, DEPS-11, DEPS-12, DEPS-13, DEPS-14, DEPS-15
**Success Criteria** (what must be TRUE):

  1. All listed minor/patch targets (react 19.3.1, radix-ui, tailwindcss 4.3.5, tanstack form, lucide, pg, and the rest) are installed and the app builds and renders correctly
  2. `@tanstack/react-table` 9.3.1 is installed with `data-table.tsx` and column definitions migrated and the members table working
  3. vitest 5.1.2, msw 3.0.10, jest-dom 8.0.0 and happy-dom 21.0.4 are installed (one plan per major) and the full suite passes
  4. `@types/node` 26.6.12 is installed and the Vercel Node runtime major matches
  5. eslint 10.17.0 and TypeScript 7.0.2 are installed if peer ranges allow, otherwise the exact peer-range blocker is recorded, `package.json` keeps the current version for that entry, and a re-check note is in STATE.md; `motion`, `date-fns` and `@tanstack/zod-form-adapter` are removed and `dotenv` is declared

**Plans**: 9 plans
Plans:
**Wave 1**

- [x] 46-01-PLAN.md — Save owner target manifest; minor/patch batch (React 19.3.1, Next 16.5.1, better-auth 1.7.30 and the rest), remove motion/date-fns/zod-form-adapter, declare dotenv; bun audit baseline

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 46-02-PLAN.md — bun 1.4.5: verified local binary, packageManager, CI setup-bun pin, lockfile regen, hygiene floor

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 46-03-PLAN.md — Members data table test (green on v8), owner legitimacy gate, @tanstack/react-table 9.3.1 migration (useTable + tableFeatures)

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 46-04-PLAN.md — vitest 5.1.2 + @testing-library/jest-dom 8.0.0 in one atomic commit; happy-dom 21.0.4 verified

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 46-05-PLAN.md — MSW harness guard test, then msw 3.0.10 (onUnhandledFrame)

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 46-06-PLAN.md — @types/node 26.6.12 + engines.node 26.x + parity test; branch push, Vercel preview (Node 26, Vercel Bun), owner members-table UAT

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 46-07-PLAN.md — eslint 10 / TypeScript 7 peer re-check at execution; record blockers + STATE.md re-check notes (or land if unblocked)

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 46-08-PLAN.md — Age-gate catch-up: lucide-react 1.91.0, react-resizable-panels 4.27.3, react-day-picker 10.0.3 (hold and record if still under 48h) — COMPLETE 2026-12-14: lucide-react + react-resizable-panels landed after the 48h gate (b64bf52); react-day-picker 10.0.3 landed via a one-time owner-approved age-gate bypass (3ea9d08)

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 46-09-PLAN.md — Manifest reconciliation vs target, bun audit after, final preview, REQUIREMENTS/ROADMAP/STATE sync (no PR) — COMPLETE 2026-12-14: reconciliation (7 decision-backed differences), bun audit after (effect residual only), doc sync (5f18118); final head 5f18118 pushed on the owner's go, Vercel preview success on Node 26

**Owner decisions**: `motion` removal (already decided: remove, not upgrade).
**Notes**: eslint 10 and TypeScript 7 are conditional on peer support at execution time. One plan per major.

### Phase 47: Correctness & Data Integrity

**Goal**: Photo and collection data behaves correctly, the schema enforces integrity, and deleted photos are recoverable
**Depends on**: Phase 43 (upload/delete atomicity and FKs), Phase 46
**Requirements**: DATA-01, DATA-02, DATA-03, DATA-04, DATA-05, DATA-06, DATA-07, DATA-08, DATA-09
**Success Criteria** (what must be TRUE):

  1. Adding photos after removals never produces duplicate `sortOrder`, the sortable grid reflects server order after refresh, and the owner can page through every photo with no 60-photo cap
  2. The collection form shows readable validation messages and empty, duplicate or reserved slugs give a clear error or a unique slug
  3. The schema enforces user-reference FKs and enums for role, collection kind and invite role, and a fresh Neon branch has `memorial` and `featured` via an idempotent migration
  4. A deleted photo can be recovered within a defined window, and a recovery runbook (Trash plus Neon PITR) is documented (external backup copy dropped by owner decision 2026-12-15)
  5. Metadata, sitemap, robots and canonical URLs use one canonical host; public photo data uses `'use cache'` with tags invalidated by every mutation; the pg pool uses `attachDatabasePool`; hard-coded prod-ID scripts are deleted or guarded

**Plans**: 21 plans
Plans:
**Wave 1**

- [x] 47-01-PLAN.md — Hand-authored migrations M1-M4 + schema.prisma, rehearsed on local Docker Postgres 18 (upgrade/fresh/guard paths, old/new client probes)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 47-02-PLAN.md — Delete prod-ID scripts (DATA-09); canonical www origin in metadata, sitemap, robots, canonicals (DATA-07)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 47-03-PLAN.md — Wave 0 test infra, soft-delete module, Move to Trash in deletePhoto + dialog

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 47-04-PLAN.md — Trashed photos hidden on public readers and main dashboard readers; id tiebreak ordering

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 47-05-PLAN.md — Memorial/Featured manager filters (D-21 count) + source-scan test for every photo read path

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 47-06-PLAN.md — sortOrder max+1 in transactions, slot-preserving reorder, upload route, SortablePhotoGrid prop sync

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 47-07-PLAN.md — Slug module (reserved, unique, retries) + readable collection form errors

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 47-08-PLAN.md — Dashboard Photos pagination (48/page) with shadcn Pagination

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 47-09-PLAN.md — Trash server: restore/purge actions, CRON_SECRET daily purge cron, owner-only trashed image proxy

**Wave 10** *(blocked on Wave 9 completion)*

- [x] 47-10-PLAN.md — Owner-only Trash page and grid UI; Trash link on Photos page

**Wave 11** *(blocked on Wave 10 completion)*

- [x] 47-11-PLAN.md — 'use cache: remote' public readers + updateTag/revalidateTag invalidation at every mutation

**Wave 12** *(blocked on Wave 11 completion)*

- [x] 47-12-PLAN.md — @vercel/functions 3.13.0 (owner-verified) + attachDatabasePool pool wiring

**Wave 13** *(blocked on Wave 12 completion)*

- [x] 47-13-PLAN.md — Nightly backup GitHub Action (pg_dump + R2 rclone copy) + backup/restore runbook (workflow removed later, dropped by owner decision 2026-12-15; runbook is now docs/recovery-runbook.md)

**Wave 14** *(blocked on Wave 13 completion)*

- [x] 47-14-PLAN.md — Final gate, live pre-check, apply M1 soft-delete migration on owner go

**Wave 15** *(blocked on Wave 14 completion)*

- [x] 47-15-PLAN.md — Apply M2 enums + redundant index drops on owner go

**Wave 16** *(blocked on Wave 15 completion)*

- [x] 47-16-PLAN.md — Apply M3 user FKs + D-20 data fixes on owner go

**Wave 17** *(blocked on Wave 16 completion)*

- [x] 47-17-PLAN.md — Apply M4 surface seed on owner go + production drift check

**Wave 18** *(blocked on Wave 17 completion)*

- [x] 47-18-PLAN.md — Owner backup infra setup + one-time restore rehearsal recorded (dropped by owner decision 2026-12-15; closed by its SUMMARY without execution)

**Wave 19** *(blocked on Wave 18 completion)*

- [x] 47-19-PLAN.md — Push on owner go, Vercel preview, owner preview UAT

**Wave 20** *(blocked on Wave 19 completion)*

- [x] 47-20-PLAN.md — Single phase PR on owner go, CI green, owner merges

**Wave 21** *(blocked on Wave 20 completion)*

- [x] 47-21-PLAN.md — Post-merge production checks, first cron run

**Owner decisions**: Canonical host apex vs www; whether to keep full-resolution originals (UPL-F1, deferred from Phase 43 D-01) informs soft-delete/trash design.
**Notes**: Contains migrations (FKs, enums, surface-collection seed, soft-delete). Each is an owner-confirmed step, never auto-applied.
**UI hint**: yes

### Phase 48: Tests, CI & Automation

**Goal**: The security fixes are locked in by behavioral tests, CI blocks regressions and vulnerable dependencies, and update automation runs
**Depends on**: Phase 41-47 (all fixes and upgrades landed)
**Requirements**: QUAL-01, QUAL-02, QUAL-03, DEPS-16, DEPS-17
**Success Criteria** (what must be TRUE):

  1. Behavioral tests cover the image proxy, upload route, `requireRole`, auth hooks and recipe slug traversal guard, and tests asserting their own constants are removed
  2. CI blocks merges on `next build` or `prisma validate` failure and checkout does not persist credentials
  3. Test output has no `localStorage is not available` ExperimentalWarning, fixed at the cause
  4. Security update signalling runs without a bot: Dependabot alerts are on with PRs off, the per-PR and daily `bun audit` gate is the early warning, and `renovate.json` is gone (Renovate dropped by owner decision 2026-12-18)
  5. CI fails on new high/critical advisories via a `bun audit` gate, and at close `bun audit` shows zero reachable high/critical advisories with residual risk (e.g. `effect` via `@prisma/config`) recorded in STATE.md

**Plans**: 7 plans, 7 waves (run one after another on the main tree)
Plans:

**Wave 1**

- [x] 48-01-PLAN.md — `effect` 3.22.6 override clears GHSA-7589 (D-09); overrides policy in package-hygiene

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 48-02-PLAN.md — CI `prisma validate · build` hermetic job, persist-credentials false, `Audit` workflow (PR + daily + manual), Renovate removed, workflow-hygiene guard

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 48-03-PLAN.md — Recipe slug guard tests, image proxy/requireRole/upload top-ups (QUAL-01); localStorage warning regression check (QUAL-03)

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 48-04-PLAN.md — Memorial metadata/render, image orientation + single decode, sitemap priority tests replace prod-readiness scans

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 48-05-PLAN.md — Homepage, /photos, grid/lightbox and footer render tests replace the Phase 38 and backlink scans

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 48-06-PLAN.md — Dashboard page and noindex behaviour tests; production-bugs scans removed after a build-gate mutation proof; constant-copy guard

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 48-07-PLAN.md — Final gate, DEPS-16 owner decision in REQUIREMENTS/ROADMAP/STATE, residual risk, owner checklist

**Owner decisions**: Owner adds the required checks `prisma validate · build`, `audit` and `Vercel` to `main` branch protection after their first PR run, confirms the production `CRON_SECRET` is at least 32 characters before merge, and gives the push, PR and merge go (D-02, D-14). Renovate dropped by owner decision 2026-12-18 (D-04, D-05).

### Phase 49: Accessibility, Alt Text, Monitoring & Docs

**Goal**: The UI is consistent and accessible, every photo has meaningful alt text, production hydration is monitored, and docs match reality
**Depends on**: Phase 46, Phase 47, Phase 48
**Requirements**: QUAL-04, QUAL-05, QUAL-06, QUAL-07, QUAL-08, QUAL-09, QUAL-10
**Success Criteria** (what must be TRUE):

  1. No `.tsx` file contains hardcoded color names or hex/rgb values, toasts use light-theme tokens, and every form uses `@tanstack/react-form` with schemas from `src/lib/schemas.ts`
  2. Auth inputs have labels, the lightbox is an accessible dialog (role, focus trap, Escape), and photo actions are keyboard-reachable and visible on focus
  3. New uploads receive an AI caption and alt text the owner can accept, edit or reject, and existing photos are backfilled so every photo has alt text
  4. A scheduled external check confirms production hydrates (`window.__next_f`, no `text/rocketscript`, correct title) and alerts the owner on failure
  5. Audit-identified dead code is removed, and `CLAUDE.md`, `STATE.md`, `PROJECT.md` and `globals.css` comments match the codebase

**Plans**: 23 plans

Plans:
**Wave 1**

- [x] 49-01-PLAN.md — Theme token mirror for favicon and placeholder SVG plus shrunk color allowlist; sonner.tsx already compliant, regression test only (QUAL-04)
- [x] 49-02-PLAN.md — Photo alt-text columns and additive migration, unapplied (QUAL-09, D-17)
- [x] 49-03-PLAN.md — Alt-text constants/copy, D-08 prompt and parser, loopback mlx-vlm lifecycle (QUAL-09)
- [x] 49-04-PLAN.md — Auth schemas; login and forgot on TanStack Form with labels; success alert AA (QUAL-05/06)
- [x] 49-05-PLAN.md — Keyboard-visible photo actions, picker and sortable controls (QUAL-06)
- [x] 49-06-PLAN.md — Hydration monitor: playwright check, issue alerting, workflow + guard (QUAL-10)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 49-07-PLAN.md — Signup and reset migrated; ban/invite labels; forms guard (QUAL-05/06)
- [x] 49-08-PLAN.md — Alt-text worker core over injected IO (QUAL-09)
- [x] 49-09-PLAN.md — Review state model, review schema, review/retry/queue actions (QUAL-09)
- [x] 49-10-PLAN.md — Public alt from altText; accessible Radix lightbox; memorial drops the Photo.caption fallback, OG alt from alt text (QUAL-06/09, D-19)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 49-11-PLAN.md — Worker script, launchd plist renderer, addendum guardrails (QUAL-09)
- [x] 49-12-PLAN.md — Alt-text review badge and dialog (QUAL-09)

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 49-13-PLAN.md — Photos dashboard filter, counts, badges, Queue missing (QUAL-09)

**Wave 5** *(blocked on Wave 4 completion)*

- [x] 49-14-PLAN.md — Dead code removal with analyzer proof (QUAL-07)

**Wave 6** *(blocked on Wave 5 completion)*

- [x] 49-15-PLAN.md — Docs match code; D-13 residual; docs-sync guard (QUAL-08)

**Wave 7** *(blocked on Wave 6 completion)*

- [x] 49-16-PLAN.md — Final gate, gate 1: production migration on owner go

**Wave 8** *(blocked on Wave 7 completion)*

- [x] 49-17-PLAN.md — Gate 2: mlx-vlm 0.8.5 install on owner go

**Wave 9** *(blocked on Wave 8 completion)*

- [x] 49-18-PLAN.md — Push the branch and open one PR on one owner go naming both; all checks green

**Wave 10** *(blocked on Wave 9 completion)*

- [x] 49-19-PLAN.md — Push the 49-18 summary commit and merge on one owner go naming both; production verified

**Wave 11** *(blocked on Wave 10 completion)*

- [x] 49-20-PLAN.md — First hydration dispatch on owner go

**Wave 12** *(blocked on Wave 11 completion)*

- [x] 49-21-PLAN.md — Gate 3: worker clone on owner go

**Wave 13** *(blocked on Wave 12 completion)*

- [x] 49-22-PLAN.md — Gate 4: first live backfill with measurements

**Wave 14** *(blocked on Wave 13 completion)*

- [x] 49-23-PLAN.md — Gate 5: LaunchAgent install on owner go

**Owner decisions**: AI alt-text provider decided (D-01 revised: self-hosted Qwen3.6 via mlx-vlm on the owner's Mac); execution gates D-18.
**UI hint**: yes

### Phase 50: v7.0 Audit Tech Debt Cleanup

**Goal**: Every code, CI and process item the v7.0 milestone audit left open is fixed at the root or explicitly resolved, so v7.0 closes with no known defects
**Depends on**: Phase 49
**Requirements**: none new (tech debt from `.planning/v7.0-MILESTONE-AUDIT.md`)
**Scope** (from the audit, each verified in code 2026-12-20):

  1. 44 WR-02: removing a photo from an album, or moving it to another album, clears a cover pointer that names it; public album cards never show a non-member cover
  2. 44 WR-04: `getMenuRecipes` filters bad slugs and caps the list instead of returning nothing
  3. `addPhotoToCollection` publishes inside the membership transaction, guarded against trashed photos
  4. `purgePhotos`: a failed R2 cleanup is retried on a later run, not left behind for good
  5. CI lint fails on warnings (`--max-warnings=0`)
  6. 44 IN-01..IN-07 resolved (placeholder CSP under next start, env list derived from the schema, `BETTER_AUTH_SECRET` minimum length, long upload filenames, upload route comment, reorder bound, invite-finalize error logging)
  7. Dead code: `ALT_REVIEW_SELECT`; orphan `GET /api/invite/validate` removed or justified; stale Better Auth version comment
  8. SECURITY.md for phases 41, 42 and 44; STATE.md Phase 42 follow-up wording checked against main

**Plans**: 11 plans

Plans:
**Wave 1**

- [x] 50-01-PLAN.md — Album cover cleared when membership ends, membership-checked public cover, publish inside the membership transaction (D-01..D-03, D-06)
- [x] 50-02-PLAN.md — Menu slugs validated per element with shared bounds; bounded MenuProvider and full-menu toast (D-04, D-05)
- [x] 50-03-PLAN.md — R2 orphan sweep core and R2/Prisma adapter with age, prefix, id, row and wrong-database guards (D-07)
- [x] 50-04-PLAN.md — Lint fails on warnings; placeholder keeps its own CSP under next start/dev (D-10, D-11)
- [x] 50-05-PLAN.md — REQUIRED_SERVER_ENV derived from the schema; BETTER_AUTH_SECRET min(32) with owner gate (D-12, D-13)
- [x] 50-06-PLAN.md — Long upload filenames, upload route comment, invite-finalize errorSummary, version-free comments, ALT_REVIEW_SELECT removed (D-14, D-15, D-17, D-18, D-20)
- [x] 50-07-PLAN.md — GET /api/invite/validate deleted, coverage moved onto classifyInvite, permanence guard (D-19)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 50-08-PLAN.md — purgePhotos retries R2 cleanup once; daily cron runs the orphan sweep and reports counts (D-07, D-08)
- [x] 50-09-PLAN.md — Reorder past 2000 ids returns TOO_MANY_TO_REORDER with honest copy (D-16)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 50-10-PLAN.md — Dry-run script and the owner-gated production dry run (D-09)

**Wave 4** *(blocked on Wave 3 completion)*

- [x] 50-11-PLAN.md — STATE.md Phase 42 wording, audit tech_debt resolved with commit refs, runbook and local CLAUDE.md (D-22, D-23)

D-21 (SECURITY.md for phases 41, 42, 44) runs through the orchestrator's gsd-secure-phase workflow, not an executor plan.

### Progress (v7.0)

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 41. Auth & Access Lockdown | 9/9 | Complete    | 2026-12-08 |
| 42. Security Dependency Upgrades & Package Hygiene | 12/12 | Complete    | 2026-12-10 |
| 43. Upload Pipeline | 13/13 | Complete   | 2026-12-11 |
| 44. HTTP Hardening & Exposure | 16/16 | Complete    | 2026-12-12 |
| 45. Account Lifecycle & Email | 12/12 | Complete    | 2026-12-13 |
| 46. Remaining Dependency Targets | 9/9 | Complete    | 2026-12-14 |
| 47. Correctness & Data Integrity | 21/21 | Complete    | 2026-12-18 |
| 48. Tests, CI & Automation | 7/7 | Complete    | 2026-12-18 |
| 49. Accessibility, Alt Text, Monitoring & Docs | 23/23 | Complete    | 2026-12-20 |
| 50. v7.0 Audit Tech Debt Cleanup | 11/11 | Complete    | 2026-12-21 |
