# Requirements: thehudsonfam.com — v7.0 Security & Dependency Hardening

**Defined:** 2026-12-06
**Core Value:** A single home for the Hudson family — content for everyone, and Grandma Hudson's recipes preserved and made readable for even the oldest relatives.
**Source:** `.planning/v7.0-AUDIT.md` (47 canonical issues, verified multi-agent audit) · raw evidence `.planning/research/v7.0-audit-raw.json` · dependency targets `.planning/research/v7.0-package-json-targets.diff`

**Milestone-wide constraints**
- `package.json` (owner-edited, uncommitted at milestone start) is the **target manifest**. Every one of its 37 changed entries is landed or explicitly resolved by a DEPS requirement below. Never revert it wholesale; each phase commits `package.json` + `bun.lock` together for the packages it lands.
- Aikido Safe Chain 48h minimum package age is never bypassed. bun is the only package manager.
- Every phase ends green: `bun run lint`, `bun run typecheck`, `bun run test`, and a successful Vercel preview build.

## v7.0 Requirements

### Auth & Access Control — AUTHZ

- [x] **AUTHZ-01**: A visitor without a valid, unused, unexpired invite cannot create an account by any path (the `/api/auth/sign-up/email` API, or Google OAuth started from `/login` or `/signup`). This is enforced on the server, not in the browser. _(audit SEC-01)_
- [x] **AUTHZ-02**: Signing up with an invite consumes it atomically: it works once, and two concurrent signups with the same token can't both succeed. The new account gets the invite's role, and signup is rejected if the invite names a different email. _(audit SEC-01)_
- [x] **AUTHZ-03**: An admin or member who calls Better Auth admin-plugin endpoints (set-role, impersonate, set-user-password, remove-user, ban, list-users) gets 403. An admin can't promote themselves to owner, impersonate the owner, or reset the owner's password. _(audit SEC-03)_
- [x] **AUTHZ-04**: Only the owner can add, remove or reorder photos in surface collections (memorial, featured). This applies to server actions and to the upload route. Uploading into Featured respects the 9-photo cap. Members see no owner-only controls, and surface collections are labelled by their own name. _(audit SEC-04)_
- [x] **AUTHZ-05**: Role changes accept only valid roles (`owner`/`admin`/`member`) and can't target the owner or the acting user. _(audit SEC-05)_
- [x] **AUTHZ-06**: Banning or demoting a user immediately revokes their existing sessions, and `requireRole` rejects banned users. _(audit SEC-05)_
- [x] **AUTHZ-07**: Every owner-only dashboard page and query runs its own role check, not just the layout's. Server actions and the upload route validate input on the server with zod and return readable errors instead of generic production-redacted throws. _(audit SEC-07)_
- [x] **AUTHZ-08**: Server-only modules (`prisma`, `images`, `auth`) are guarded with `server-only`. Required env vars are validated at boot. Better Auth rate limiting uses database storage, which works on serverless. Unused Google OAuth access, refresh and ID tokens are no longer stored in plaintext. _(audit SEC-07)_

### Data Exposure & HTTP Hardening — SEC

- [x] **SEC-01**: `/api/images/placeholder/[id]` can't reflect attacker-controlled markup. A request with a `<script>` payload returns safe output, and the response carries `X-Content-Type-Options: nosniff` and a restrictive CSP. _(audit SEC-02)_
- [x] **SEC-02**: Photo responses that require auth are sent `private, no-store` with no CDN cache header. Public photo responses aren't `immutable`, so delete and unpublish take effect within a bounded time. _(audit SEC-08)_
- [x] **SEC-03**: Every public photo query filters `published: true`. Public client components receive only the fields they render: no user IDs and no R2 object keys. _(audit SEC-08)_
- [x] **SEC-04**: Every response carries `X-Content-Type-Options`, `X-Frame-Options: DENY` / `frame-ancestors 'none'`, `Referrer-Policy` and `Permissions-Policy`. A site-wide CSP runs in Report-Only mode with no violations on the main pages, and the dormant `src/proxy.ts` is either deleted or wired up deliberately. _(audit SEC-09)_
- [x] **SEC-05**: The `/_next/image` optimizer is disabled (`images.unoptimized`, with no `remotePatterns` or `formats`), and every photo still renders. _(audit SEC-10)_
- [x] **SEC-06**: The raw recipe-source photos are no longer served from `public/`, and no public asset carries EXIF or location metadata. _(audit SEC-11)_
- [x] **SEC-07**: Search indexing of family photo pages follows the owner's decision, and robots and sitemap reflect it. Auth and utility pages are `noindex`, and page titles don't repeat the site name. _(audit PRIV-01, QA-07)_

### Dependencies & Supply Chain — DEPS

- [x] **DEPS-01**: The local environment is re-baselined on bun only: `pnpm-lock.yaml` and `pnpm-workspace.yaml` removed, `"packageManager": "bun@1.3.14"` declared, a clean `bun install --frozen-lockfile`, and lint, typecheck and test re-run on the real tree. _(audit DEP-06)_
- [x] **DEPS-02**: `next` and `eslint-config-next` 16.5.0 and `sharp` 0.35.6 are landed, and the upload round-trip plus every photo surface are verified. _(audit DEP-01)_
- [x] **DEPS-03**: `better-auth` 1.7.29 and `zod` 4.6.7 are landed. Any schema changes from `@better-auth/cli generate` are migrated, Google and email sign-in are verified on a Vercel preview, and the `kysely` resolution is removed. _(audit DEP-01, DEP-02)_
- [x] **DEPS-04**: `resolutions` no longer force vulnerable versions: the `vite`, `postcss`, `@hono/node-server` and `defu` overrides are removed, and `postcss` 8.5.34 is a direct dependency. Any override that remains is a floor with a removal note. _(audit DEP-02)_
- [x] **DEPS-05**: `prisma`, `@prisma/client` and `@prisma/adapter-pg` 7.10.1 and `@aws-sdk/client-s3` 3.1185.0 are landed, and the client is regenerated. _(audit DEP-03)_
- [x] **DEPS-06**: Every minor and patch target is landed: `react`/`react-dom` 19.3.1, `@types/react` 19.3.3, `@types/react-dom` 19.3.0, `radix-ui` 1.8.4, `tailwindcss` and `@tailwindcss/postcss` 4.3.5, `@tanstack/react-form` 1.33.6, `lucide-react` 1.91.0, `pg` 8.23.1, `@types/pg` 8.23.1, `react-day-picker` 10.0.3, `react-resizable-panels` 4.27.3, `sonner` 2.0.8, `tailwind-merge` 3.7.3, `@vitejs/plugin-react` 6.3.1, `@testing-library/dom` 10.4.2, `@testing-library/react` 16.3.3, `better-auth` 1.7.30, `next` and `eslint-config-next` 16.5.1, `@aws-sdk/client-s3` 3.1189.0 and `postcss` 8.5.35; `packageManager` is bun 1.4.5. _(audit DEP-03; versions per the owner's package.json, Phase 46 D-01)_
- [x] **DEPS-07**: `@tanstack/react-table` 9.3.1 is landed, with `data-table.tsx` and its column definitions migrated and the members table working. _(audit DEP-04)_
- [x] **DEPS-08**: `vitest` 5.1.2 is landed and the full suite passes. _(audit DEP-04)_
- [x] **DEPS-09**: `msw` 3.0.10 is landed and the handlers are migrated. _(audit DEP-04)_
- [x] **DEPS-10**: `@testing-library/jest-dom` 8.0.0 is landed and the test setup is migrated. _(audit DEP-04)_
- [x] **DEPS-11**: `happy-dom` 21.0.4 is landed. _(audit DEP-04)_
- [x] **DEPS-12**: `@types/node` 26.6.12 is landed, and the Vercel project's Node runtime major matches it. _(audit DEP-04)_
- [x] **DEPS-13**: `eslint` 10.17.0 is landed if every plugin `eslint-config-next` depends on supports it at execution time. Otherwise the blocker is recorded with exact peer ranges, `package.json` keeps 9.39.4 for that entry, and a re-check note goes into STATE.md. _(audit DEP-04)_ Blocked 2026-12-14: eslint-plugin-react@7.37.5 `eslint ^3 || ^4 || ^5 || ^6 || ^7 || ^8 || ^9.7`, eslint-plugin-import@2.32.0 `eslint ^2 || ^3 || ^4 || ^5 || ^6 || ^7.2.0 || ^8 || ^9` and eslint-plugin-jsx-a11y@6.10.2 `eslint ^3 || ^4 || ^5 || ^6 || ^7 || ^8 || ^9` (all via eslint-config-next 16.5.1); eslint stays 9.39.4 / typescript stays ^6.0.3; re-check note in STATE.md.
- [x] **DEPS-14**: `typescript` 7.0.2 is landed if `eslint-config-next` and `typescript-eslint` peer ranges allow it at execution time. Otherwise the blocker is recorded with exact peer ranges, `package.json` keeps 6.0.x for that entry, and a re-check note goes into STATE.md. _(audit DEP-04)_ Blocked 2026-12-14: eslint-config-next@16.5.1 `typescript >=4.8.4 <6.1.0` and typescript-eslint@8.75.0 `typescript >=4.8.4 <6.1.0`; eslint stays 9.39.4 / typescript stays ^6.0.3; re-check note in STATE.md.
- [x] **DEPS-15**: The unused `motion`, `date-fns` and `@tanstack/zod-form-adapter` are removed (removing `motion` stands in for its 15.0.1 target, by owner decision), and the phantom `dotenv` import is declared. _(audit DEP-05)_
- [x] **DEPS-16**: Security update signalling works without a bot: GitHub Dependabot alerts stay on with Dependabot PRs off (`open-pull-requests-limit: 0`), the `bun audit` gate (DEPS-17) runs on every PR and daily on `main` and is the early warning, and fixes are manual bumps that respect the 48 h minimum package age. `renovate.json` is removed. _(audit DEP-07; changed by owner decision 2026-12-18: Renovate dropped, its GitHub app was never installed and it never ran)_
- [x] **DEPS-17**: CI fails on new high or critical advisories (a `bun audit` gate). At milestone close, `bun audit` shows zero reachable high or critical advisories, and any remaining risk (e.g. `effect` pinned by `@prisma/config`) is recorded in STATE.md. _(audit DEP-07, DEP-08)_

### Upload Pipeline — UPL

- [x] **UPL-01**: A family member can upload a 12 MB phone JPEG and a photo taken on an iPhone (HEIC source) from the dashboard, and both succeed. The browser resizes and re-encodes to about 2400px before upload, the server no longer accepts HEIC/HEIF, and an oversized request shows a clear message instead of "Upload failed". _(audit UPL-01)_
- [x] **UPL-02**: The upload route rejects files whose magic bytes aren't JPEG, PNG, WebP or GIF, whatever type the client declares. sharp runs with an input-pixel limit, and each upload decodes the full-resolution input once. _(audit UPL-02)_
- [x] **UPL-03**: Uploads are rate-limited per user and capped per user per day, and going over returns a clear error. _(audit UPL-02)_
- [x] **UPL-04**: Uploaded photos record their EXIF capture date (`takenAt`) using a defined timezone rule, which closes the old WR-04 timezone issue. _(audit UPL-03)_
- [x] **UPL-05**: Upload and delete are atomic. A failure leaves no orphaned R2 objects or DB rows, and deleting a photo used as an album cover clears `coverPhotoId` through a foreign key. _(audit UPL-04)_
- [x] **UPL-06**: The upload preview creates one blob URL per file and revokes it on cleanup. _(audit UPL-05)_

### Account Lifecycle — ACCT

- [x] **ACCT-01**: A user can reset a forgotten password through an emailed link. The forgot-password page shows real errors without revealing whether an account exists. _(audit SEC-06)_
- [x] **ACCT-02**: A new email/password account must verify its email before it can sign in. _(audit SEC-06)_
- [x] **ACCT-03**: `OWNER_EMAIL` auto-promotion happens only for a verified email. _(audit SEC-06)_
- [x] **ACCT-04**: A user who signed up with email and password can sign in with Google on the same account, and vice versa. OAuth errors land on a branded page. _(audit SEC-06)_

### Correctness & Data Integrity — DATA

- [x] **DATA-01**: Adding photos after removing some never produces a duplicate `sortOrder`, and the sortable grid shows the server's order after a refresh. _(audit BUG-01)_
- [x] **DATA-02**: The owner can page through every photo in the dashboard; there is no longer a 60-photo cap. _(audit BUG-02)_
- [x] **DATA-03**: The collection form shows readable validation messages and can't submit invalid input. Creating a collection with an empty, duplicate or reserved slug gives a clear error or a unique slug. _(audit BUG-03, BUG-04)_
- [x] **DATA-04**: The schema enforces foreign keys on user-reference columns, drops the redundant index, and uses enums for role, collection kind and invite role. _(audit DATA-01)_
- [x] **DATA-05**: The `memorial` and `featured` surface collections are created by an idempotent migration, so a fresh Neon branch has them. _(audit DATA-02)_
- [x] **DATA-06**: A deleted photo can be recovered within a defined window (soft delete or a trash prefix), and a recovery runbook (Trash plus the Neon PITR window) is documented. _(audit DATA-02; the external backup copy and its restore test were dropped by owner decision 2026-12-15: no second bucket, dump job or rehearsal)_
- [x] **DATA-07**: Metadata, sitemap, robots and canonical URLs all use one canonical host, which matches the production redirect target. _(audit BUG-05)_
- [x] **DATA-08**: Public photo data is cached with `'use cache'` and tags and invalidated by every photo or collection mutation. The pg pool is registered with `attachDatabasePool` on Vercel. _(audit BUG-06, BUG-07)_
- [x] **DATA-09**: One-off scripts with hard-coded IDs that run against the production database are deleted or archived with a guard. _(audit OPS-01)_

### Quality, Accessibility, Testing & Docs — QUAL

- [x] **QUAL-01**: Behavioral tests cover the image proxy (auth gate, cache headers per branch, missing object), the upload route (401, type and size rejection, collection and featured rules), `requireRole`, the auth hooks (invite gate, owner promotion) and the recipe slug traversal guard. The tests that assert on their own copies of constants are removed. _(audit QA-01)_
- [x] **QUAL-02**: CI blocks a merge when `next build` or `prisma validate` fails, and checkout doesn't persist credentials. _(audit QA-02)_
- [x] **QUAL-03**: Test output no longer contains the `localStorage is not available` ExperimentalWarning; the cause is fixed rather than the warning suppressed. _(audit QA-03)_
- [x] **QUAL-04**: No `.tsx` file uses hardcoded color names or hex/rgb values (`globals.css` tokens only), and toasts use the light theme tokens. _(audit QA-04)_
- [x] **QUAL-05**: Every form uses `@tanstack/react-form` with zod schemas from `src/lib/schemas.ts`. _(audit QA-05)_
- [x] **QUAL-06**: Auth inputs have labels, the lightbox is an accessible dialog (role, focus trap, Escape to close), and photo actions can be reached by keyboard and are visible on focus, not just on hover. _(audit QA-06)_
- [x] **QUAL-07**: Dead code and unused exports found by the audit are removed. _(audit QA-08)_
- [x] **QUAL-08**: `CLAUDE.md`, `STATE.md`, `PROJECT.md` (tech stack) and the `globals.css` comments match the codebase: component counts, routes, current milestone, env vars and theme. _(audit DOC-01, DOC-02)_
- [x] **QUAL-09**: Every photo has meaningful alt text. New uploads get an AI-generated caption and alt text that the owner can accept, edit or reject, and existing photos are backfilled. The provider is decided in discuss-phase, since the homelab Qwen stack is offline. _(SEED-002, audit QA-06)_
- [x] **QUAL-10**: A scheduled external check confirms production hydrates (`window.__next_f` populated, no `text/rocketscript` scripts, correct title) and alerts the owner on failure. _(SEED-007)_

## Future Requirements

Deferred — tracked, not in this milestone.

- **UPL-F1**: Direct-to-R2 upload with a presigned URL plus a finalize endpoint (handles any size; could keep full-resolution originals). Not chosen at scoping; browser-side resize covers the immediate need.
- **DEPS-F1**: `prisma` 8.x (pre-release `8.0.0-rc.40` at audit time). Revisit once it's GA.
- **FUTURE-01..04**: Carried forward unchanged (homelab Postgres restore, homelab monitoring, recipe back-matter, recipe full-text search).

## Out of Scope

| Feature | Reason |
|---------|--------|
| Upgrading `motion` to 15.0.1 | It's unused; the owner chose to remove it (DEPS-15) instead of upgrading |
| Presigned direct-to-R2 uploads | The owner chose browser-side resize for this milestone (UPL-F1) |
| Private-photo tier | v6.0 made every upload public; SEC-02/SEC-03 only harden the existing `published` gate |
| Bypassing the Aikido 48h age gate to land a fresh version | Supply-chain policy; wait for the version to age |
| Broader synthetic monitoring (TLS, DNS, uptime) | SEED-007 covers only the hydration canary |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTHZ-01 | Phase 41 | Complete |
| AUTHZ-02 | Phase 41 | Complete |
| AUTHZ-03 | Phase 41 | Complete |
| AUTHZ-04 | Phase 41 | Complete |
| AUTHZ-05 | Phase 41 | Complete |
| AUTHZ-06 | Phase 41 | Complete |
| SEC-01 | Phase 41 | Complete |
| DEPS-01 | Phase 42 | Complete |
| DEPS-02 | Phase 42 | Complete |
| DEPS-03 | Phase 42 | Complete |
| DEPS-04 | Phase 42 | Complete |
| DEPS-05 | Phase 42 | Complete |
| SEC-05 | Phase 42 | Complete |
| UPL-01 | Phase 43 | Complete |
| UPL-02 | Phase 43 | Complete |
| UPL-03 | Phase 43 | Complete |
| UPL-04 | Phase 43 | Complete |
| UPL-05 | Phase 43 | Complete |
| UPL-06 | Phase 43 | Complete |
| SEC-02 | Phase 44 | Complete |
| SEC-03 | Phase 44 | Complete |
| SEC-04 | Phase 44 | Complete |
| SEC-06 | Phase 44 | Complete |
| SEC-07 | Phase 44 | Complete |
| AUTHZ-07 | Phase 44 | Complete |
| AUTHZ-08 | Phase 44 | Complete |
| ACCT-01 | Phase 45 | Complete |
| ACCT-02 | Phase 45 | Complete |
| ACCT-03 | Phase 45 | Complete |
| ACCT-04 | Phase 45 | Complete |
| DEPS-06 | Phase 46 | Complete |
| DEPS-07 | Phase 46 | Complete |
| DEPS-08 | Phase 46 | Complete |
| DEPS-09 | Phase 46 | Complete |
| DEPS-10 | Phase 46 | Complete |
| DEPS-11 | Phase 46 | Complete |
| DEPS-12 | Phase 46 | Complete |
| DEPS-13 | Phase 46 | Complete |
| DEPS-14 | Phase 46 | Complete |
| DEPS-15 | Phase 46 | Complete |
| DATA-01 | Phase 47 | Complete |
| DATA-02 | Phase 47 | Complete |
| DATA-03 | Phase 47 | Complete |
| DATA-04 | Phase 47 | Complete |
| DATA-05 | Phase 47 | Complete |
| DATA-06 | Phase 47 | Complete |
| DATA-07 | Phase 47 | Complete |
| DATA-08 | Phase 47 | Complete |
| DATA-09 | Phase 47 | Complete |
| QUAL-01 | Phase 48 | Complete |
| QUAL-02 | Phase 48 | Complete |
| QUAL-03 | Phase 48 | Complete |
| DEPS-16 | Phase 48 | Complete |
| DEPS-17 | Phase 48 | Complete |
| QUAL-04 | Phase 49 | Complete |
| QUAL-05 | Phase 49 | Complete |
| QUAL-06 | Phase 49 | Complete |
| QUAL-07 | Phase 49 | Complete |
| QUAL-08 | Phase 49 | Complete |
| QUAL-09 | Phase 49 | Complete |
| QUAL-10 | Phase 49 | Complete |

Coverage: 61/61 mapped, no orphans.

---
*Requirements defined: 2026-12-06*
*Last updated: 2026-12-18 (DEPS-16 changed by owner decision: Renovate dropped, Phase 48 D-04/D-05)*
