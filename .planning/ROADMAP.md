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

## v6.0 — Photo Management Overhaul (✅ Shipped 2026-06-27)

4 phases (37-40), 8 plans, 12/12 REQs. Curated 3×3 featured homepage grid, collections as the single organizing unit, public /photos as collection cards plus All Photos, and no publish step.

→ Full archive: [milestones/v6.0-ROADMAP.md](milestones/v6.0-ROADMAP.md) · requirements: [v6.0-REQUIREMENTS.md](milestones/v6.0-REQUIREMENTS.md)

## v7.0 — Security & Dependency Hardening (✅ Shipped 2026-12-29)

10 phases (41-50), 133 plans, 61/61 REQs. Closed the open-signup and privilege-escalation holes, hardened uploads, HTTP exposure, account lifecycle and data integrity, and put tests, builds and `bun audit` behind required checks. Tag `v7.0`.

→ Full archive: [milestones/v7.0-ROADMAP.md](milestones/v7.0-ROADMAP.md) · requirements: [v7.0-REQUIREMENTS.md](milestones/v7.0-REQUIREMENTS.md) · audit: [v7.0-MILESTONE-AUDIT.md](milestones/v7.0-MILESTONE-AUDIT.md)

<details>
<summary>Phases (collapsed)</summary>

- [x] Phase 41: Auth & Access Lockdown (9/9 plans), completed 2026-12-08
- [x] Phase 42: Security Dependency Upgrades & Package Hygiene (12/12 plans), completed 2026-12-10
- [x] Phase 43: Upload Pipeline (13/13 plans), completed 2026-12-11
- [x] Phase 44: HTTP Hardening & Exposure (16/16 plans), completed 2026-12-12
- [x] Phase 45: Account Lifecycle & Email (12/12 plans), completed 2026-12-13
- [x] Phase 46: Remaining Dependency Targets (9/9 plans), completed 2026-12-14
- [x] Phase 47: Correctness & Data Integrity (21/21 plans), completed 2026-12-18
- [x] Phase 48: Tests, CI & Automation (7/7 plans), completed 2026-12-18
- [x] Phase 49: Accessibility, Alt Text, Monitoring & Docs (23/23 plans), completed 2026-12-20
- [x] Phase 50: v7.0 Audit Tech Debt Cleanup (11/11 plans), completed 2026-12-21

</details>

## v8.0 — Family Stories (In progress, started 2026-12-30)

**Milestone Goal:** Make it easy for relatives to add photos and memories, and make what is already here tell its story: who, when and where.

**Phases:** 51-55 (5 phases)
**Requirements:** 32 (MEM-01..04, STORY-01..06, SHARE-01..05, REVIEW-01..05, INVITE-01..04, HOME-04..05, FIX-01..06)
**Branches:** one per phase, starting with `phase/51-in-memory-and-fixes`
**Source:** site audit 2026-12-30. Details: `.planning/REQUIREMENTS.md`

**Milestone-wide rules (apply to every phase):**

- Nothing sent in by anyone but the owner becomes public until the owner approves it.
- No contact details are asked for or shown.
- The family tree rules in CLAUDE.md stand. `people.ts`, the chart's layout and its constants are not changed.
- No new paid service, no third-party CAPTCHA, no extra setup for the owner.
- Every production database change needs its own go from the owner before it runs.
- Pages work for older relatives: readable text, large tap targets, plain words, usable from 375 px wide.
- Every phase ends green (lint, typecheck, test, build, `bun audit`), is checked in a browser at desktop and phone size, and ships as its own pull request.

### Phases

- [ ] **Phase 51: In Memory Gallery and Audit Fixes** - All his photos on the In Memory page, links to and from the family tree, and the six smaller fixes. No database change
- [x] **Phase 52: Photo Stories** - Photos show who, when and where, and link to the family tree. Database change
- [x] **Phase 53: Sharing and Owner Approval** - Anyone can send a photo or memory without an account, and the owner approves it first. Database change
- [x] **Phase 54: Home Page** - The newest photos and memories, with direct links to the family tree and the In Memory page
- [ ] **Phase 55: Inviting Relatives** - An invited relative can add a first photo on a phone without help, and it waits for approval

### Phase Details

### Phase 51: In Memory Gallery and Audit Fixes

**Goal**: The In Memory page shows all his photos, and the public pages are easier to read, use and share
**Depends on**: Nothing (first phase of v8.0)
**Requirements**: MEM-01, MEM-04, FIX-01, FIX-02, FIX-03, FIX-04, FIX-05, FIX-06
**Success Criteria** (what must be TRUE):

  1. A visitor to the In Memory page sees the portrait first, then every other photo the owner added, and can open each one full size. With only the portrait there, no empty gallery appears. A screen reader and a link preview describe the portrait by his name
  2. A visitor can go from the In Memory page to his entry in the family tree, and from his entry back to the In Memory page
  3. A link to any public page sent by text or social media shows a picture and that page's own title and description, and the text that is faint gold or pale grey today has at least 4.5:1 contrast on the public and sign-in pages. Button and link colours are unchanged
  4. On a phone, a visitor sees the recipes page as a short list of categories that expand, and search, category links and search engines still reach every recipe. A recipe written as one long paragraph shows as numbered steps, on screen and in print, with every word the same
  5. The owner can go through the 19 AI-drafted photo descriptions in one sitting and correct each one, and none stays marked as not reviewed

**Plans**: 1/1 built (51-01), merged as #62; waiting for the owner's FIX-03 review
**Notes**: No database change, so this can go live first. FIX-03 is only done once the owner has gone through the 19 descriptions. Recipe files are not edited.
**UI hint**: yes

### Phase 52: Photo Stories

**Goal**: A photo tells who is in it, when it was taken and where, and links to those people in the family tree
**Depends on**: Phase 51
**Requirements**: STORY-01, STORY-02, STORY-03, STORY-04, STORY-05, STORY-06
**Success Criteria** (what must be TRUE):

  1. The owner can add a caption, a place and a date to any photo, and the date can be approximate, such as "about 1985" or "Summer 1992"
  2. The owner can say who is in a photo by picking people from the family tree, or by typing a name for someone who isn't in it
  3. A visitor sees the caption, date, place and people in the photo viewer, and a photo with no details shows no empty labels
  4. A visitor can choose a person in a photo to open their family tree entry, and sees that person's photos in the entry
  5. After the owner edits, deletes or undoes a change to a person in the tree, every photo still opens and no photo shows a wrong name

**Plans**: 1/1 complete (52-01), merged as #63; migration run in production 2026-12-30
**Notes**: Database change; needs its own go from the owner before it runs in production. Previews use the production database, so the change must not break the live site before the merge.
**UI hint**: yes

### Phase 53: Sharing and Owner Approval

**Goal**: Anyone in the family can send a photo or memory without an account, and nothing appears until the owner approves it
**Depends on**: Phase 52 (approval edits who, when and where), Phase 51 (In Memory gallery)
**Requirements**: SHARE-01, SHARE-02, SHARE-03, SHARE-04, SHARE-05, REVIEW-01, REVIEW-02, REVIEW-03, REVIEW-04, REVIEW-05, MEM-02, MEM-03
**Success Criteria** (what must be TRUE):

  1. A visitor can find "Share a photo or memory" on the home, photos and In Memory pages and in the menu, and send photos (iPhone photos included), a written memory or both without signing in. From the In Memory page the form is already set to him
  2. After sending, the visitor sees a thank-you that says it will be looked at first. If sending fails, what they typed is still there and the message says what to do. Too many sends are refused, and a flood can't fill storage or block signed-in family
  3. Nobody but the owner can see a waiting item, including other signed-in people, a direct link, the image address or the sitemap
  4. The owner sees how many items are waiting when the dashboard opens, and gets at most one email a day, only when something is waiting. From one list the owner can correct an item, choose where it goes and approve it, and it appears on the site within a minute. A declined item goes to the Trash for 30 days and is then erased, files included
  5. A visitor can read approved memories on the In Memory page, each with the name of the person who shared it, and the owner can edit or take one down at any time

**Plans**: 1/1 complete (53-01), merged as #64; migration run in production 2026-12-30
**Notes**: Database change; needs its own go from the owner before it runs in production. Two things today don't fit and must be settled in planning: every photo must belong to a user account, and any signed-in person can open an unpublished photo by its address. The daily email must not need extra setup from the owner.
**UI hint**: yes

### Phase 54: Home Page

**Goal**: The home page shows what is new and leads straight to the family's story
**Depends on**: Phase 53
**Requirements**: HOME-04, HOME-05
**Success Criteria** (what must be TRUE):

  1. A visitor sees the newest approved photos and memories on the home page, and never sees one that is waiting, declined or taken down
  2. With no new photos or memories to show, a visitor sees no empty section or heading
  3. A visitor can go from the home page to the family tree and to the In Memory page without opening the menu, on a phone and on a computer

**Plans**: 1/1 live (54-01, #65, 2026-12-30)
**Notes**: The "Share a photo or memory" button added to the home page in Phase 53 stays.
**UI hint**: yes

### Phase 55: Inviting Relatives

**Goal**: An invited relative can add photos and their stories without help, and the owner approves them first
**Depends on**: Phase 52 (photo details), Phase 53 (approval list)
**Requirements**: INVITE-01, INVITE-02, INVITE-03, INVITE-04
**Success Criteria** (what must be TRUE):

  1. A new member can go from the invite email to their first photo on a phone without help, and the whole path has been tested as a new member
  2. A signed-in relative lands on a page that says in plain words what they can do, and sees no controls they can't use
  3. A signed-in relative sees "Waiting for approval" on their own photos, and can add a caption, date, place and people to them before the owner approves them
  4. The owner finds photos from every other signed-in person in the same approval list, and none is public before it is approved

**Plans**: 1/1 built (55-01); waiting for the owner to merge
**Notes**: Until this phase is live, a signed-in relative's upload is public straight away, so the owner sends the invites after it.
**UI hint**: yes

### Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 51. In Memory Gallery and Audit Fixes | 1/1 | Live, owner review pending (FIX-03) | - |
| 52. Photo Stories | 1/1 | Live (#63) | 2026-12-30 |
| 53. Sharing and Owner Approval | 1/1 | Live (#64) | 2026-12-30 |
| 54. Home Page | 1/1 | Live (#65) | 2026-12-30 |
| 55. Inviting Relatives | 1/1 | Built, waiting for the merge | - |
