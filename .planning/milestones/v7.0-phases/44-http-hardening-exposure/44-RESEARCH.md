# Phase 44: HTTP Hardening & Exposure - Research

**Researched:** 2026-12-11
**Domain:** Next.js 16.5 (Cache Components) on Vercel, Better Auth 1.7.29, Prisma 7, HTTP security headers / CDN caching, Vitest
**Confidence:** HIGH on code-derived findings (read from installed `node_modules` and `src/`); MEDIUM on CSP behavior and `register()` build-time behavior (docs + reasoning, verify at UAT/build)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Carried forward (locked earlier; not re-asked)**
- **Migrations and data changes:** Claude hand-authors them and the owner applies them. Claude never runs `prisma migrate` or `db push`. Neon SQL from Claude is SELECT-only unless the owner explicitly asks. Data fixes are written up for the owner to run, or run by Claude only on the owner's explicit go (41 D-08, 43).
- **Release:** dedicated phase branch and a PR to `main`; Claude never pushes to `main`; merge only after green checks and the owner's go, with `gh pr merge --merge --match-head-commit <sha>`; Claude then watches the production deploy and re-probes (42 D-05/D-06); local commits from the Phase 43 wrap-up (`7266a3b`, `5030564`, `acc023f`, ...) ride along with this phase's PR.
- **UAT:** Claude drives the owner's Chrome, one action at a time (42 D-08). Previews share the production Neon database and R2 bucket.
- **Typed errors:** expected failures in server actions return `{ ok: true } | { error: <code> }`, and clients map the codes to UI copy (41 D-19). Phase 44 extends this to every remaining action and adds server-side zod.
- **Owner files:** never stage, commit, stash or revert the owner's uncommitted `package.json`, `.gitignore` or `CLAUDE.md`. No package installs outside an approved plan; bun only; the Aikido 48h minimum age is never bypassed.

**Search indexing and titles (SEC-07)**
- **D-01:** Public album pages stay indexable. `/photos` and each album stay in the sitemap. No `noindex` on public photo pages.
- **D-02:** The sitemap lists only albums with at least one published photo. Empty albums and albums with only unpublished photos are left out.
- **D-03:** The memorial page and the recipes stay indexable and in the sitemap.
- **D-04:** Published photos may appear in Google Images. `robots.txt` allows `/api/images/` while still disallowing the rest of `/api/`, plus `/dashboard` and `/admin`. Responses that require auth (unpublished photos) carry `X-Robots-Tag: noindex` and are never cacheable. The placeholder route is also excluded from indexing.
- **D-05:** Auth and utility pages are `noindex`: login, signup, forgot, reset, verify, `/my-menu` and the dashboard.
- **D-06:** Titles use a single suffix, `"<Page> | The Hudson Family"`, from the root layout template. Pages drop their own section suffixes, such as `| Grandma Hudson's Recipes` and `| Photos`, so no title repeats the site name or adds a second suffix.

**Recipe inbox photos (SEC-06)**
- **D-07:** Move only; git history is not rewritten. (19 `_inbox` JPEGs: 0 of 19 have GPS, 19 of 19 carry device make/model and timestamps.)
- **D-08:** The raw photos move to a gitignored local folder outside the repo tree, for example `recipes-inbox/` at the repo root, and are removed from git tracking. The owner adds the `.gitignore` line themselves, because Claude never edits `.gitignore`. The plan must give the owner the exact line as a checkpoint. Update `content/recipes/README.md` (the inbox workflow) and `scripts/round-trip-verify.ts:39`, which reads `_inbox/IMG_2716.jpeg`, to use the new location. The script must skip or fail clearly when the folder is missing, for example on CI.
- **D-09:** No public asset may carry EXIF or location metadata. `public/images/recipes/_pages` and `public/images` are clean today. Add a test guard that fails if any image under `public/` has EXIF GPS or device metadata.

**Photo cache lifetime (SEC-02)**
- **D-10:** Public photos are cached for about an hour on the CDN, and for less in browsers. A delete or unpublish takes effect within about an hour. Drop `immutable`. The exact values, including any `stale-while-revalidate`, are Claude's discretion. The total staleness must stay around 1 hour. Originals follow the same bound.
- **D-11:** Photos that require auth get `Cache-Control: private, no-store` and no `CDN-Cache-Control`. The CDN never stores them.
- **D-12:** One-off Vercel cache purge when this phase ships. Claude gives the owner the exact dashboard clicks after the merge, then verifies that thumbnails serve at 800px with the new headers. Old browser copies from the one-year `immutable` era can't be purged from the server. Note this as residual and accept it.

**Leftover auth pieces (SEC-04, AUTHZ-08)**
- **D-13:** Delete `src/proxy.ts`. Site-wide headers and the Report-Only CSP go in `next.config.ts` `headers()`. A future admin, FUTURE-02, can restore the proxy from git history. Remove or update any tests that reference it. The CLAUDE.md "kept as dormant" note is now stale. Add it to the owner's CLAUDE.md edit list, because Claude doesn't edit CLAUDE.md.
- **D-14:** Google OAuth tokens: configure Better Auth to stop storing access, refresh and ID tokens, and clear the existing values. The columns stay, so there's no schema migration. The clear is a single UPDATE that the owner runs, or that Claude runs only on the owner's explicit go. Research must confirm the Better Auth 1.7 option for this, and that sign-in, linking and the preview `oAuthProxy` hand-off still work without the stored tokens.

### Claude's Discretion
- **Headers:** exact header values, with nosniff, `X-Frame-Options: DENY` plus `frame-ancestors 'none'`, `Referrer-Policy: strict-origin-when-cross-origin` and a minimal Permissions-Policy as the baseline; CSP directives; where Report-Only violations are reported (browser console only, or a small report endpoint; whichever is simpler and doesn't widen the attack surface); HSTS `includeSubDomains`, only if safe for the domain setup.
- **"No violations on main pages":** verified in the owner's Chrome during UAT, covering home, photos, an album, recipes, the memorial, login and the dashboard.
- **Exact cache-header values** within D-10 and D-11.
- **zod schemas:** where they live, reusing `src/lib/schemas.ts`, and the typed error codes and copy, following the 41 D-19 / UI-SPEC style.
- **Role checks:** how per-page and per-query checks are structured. They must not depend on the layout.
- **Boot-time env validation:** the shape of the zod env schema. It must not break CI (placeholder `DIRECT_DATABASE_URL`, `DATABASE_URL` unset), local tests, or preview builds.
- **Prop shaping:** which fields public client components get. Never user IDs or R2 object keys.

### Deferred Ideas (OUT OF SCOPE)
- Enforcing the CSP after a clean Report-Only period: a later phase or backlog item.
- Counting failed upload attempts (43 WR-04): needs its own requirement (AUTHZ-08 covers Better Auth endpoints only).
- `'use cache'` / tag invalidation for public photo data and `attachDatabasePool` (DATA-08, Phase 47).
- Email verification and password reset (Phase 45).
- Purging the `_inbox` photos from git history: declined (D-07).
- CLAUDE.md updates for the owner ("Photo Upload Pipeline" section; `src/proxy.ts` dormant note).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SEC-02 | Auth photo responses `private, no-store` with no CDN header; public not `immutable` | Section "Photo cache headers": concrete per-branch header table, Vercel CDN semantics (cited) |
| SEC-03 | Every public photo query filters `published: true`; public client comps get no user IDs / R2 keys | Inventory table "Public photo exposure"; `PublicPhoto = { id }` shape |
| SEC-04 | Security headers on every response + Report-Only CSP; `src/proxy.ts` deleted | "Headers and CSP" recipe; `headers()` coexists with Cache Components |
| SEC-06 | Recipe inbox out of `public/`; no public asset with EXIF | Inbox move plan + exifr guard validated by a real scan |
| SEC-07 | robots/sitemap per owner decision, noindex on auth/utility, single title suffix | robots/sitemap code, title inventory, noindex placement |
| AUTHZ-07 | Page/query role checks; server-side zod + readable errors | Inventory of missing checks and unvalidated action inputs (file:line) |
| AUTHZ-08 | `server-only`; env validation; DB rate limit; no stored Google tokens | Exact BA 1.7.29 options (read from source); `server-only` resolution; env validation pattern |
</phase_requirements>

## Summary

Everything in this phase can be done with **no new packages**. `server-only` is resolved by Next itself (compiler aliases), typed by Next's own `global.d.ts`, and only needs a Vitest alias and a Bun preload stub for scripts. Better Auth 1.7.29 has **no option to skip storing OAuth tokens**; the supported mechanism is `databaseHooks.account.create.before` / `update.before` returning nulls (hooks run for sign-in, link, and the oAuthProxy hand-off because they all go through `internalAdapter` `createWithHooks`/`updateWithHooks`). DB-backed rate limiting needs **one new table** (`rateLimit`: `id`, `key` unique, `count`, `lastRequest` bigint) and therefore an owner-applied migration that must land **before** the code reaches any environment (previews share the production Neon DB).

The CSP must be static (`next.config.ts headers()`), not nonce-based: Next docs say nonces force dynamic rendering and are incompatible with PPR. So the Report-Only policy needs `script-src 'self' 'unsafe-inline'`. Report to the browser console only (no endpoint). Enforce only `frame-ancestors 'none'` (separate header) next to `X-Frame-Options: DENY`. Vercel already sends `Strict-Transport-Security: max-age=63072000` on custom domains; do not add `includeSubDomains`/`preload`.

For photo caching, use `Cache-Control: public, max-age=300` plus `Vercel-CDN-Cache-Control: public, max-age=3300` (no SWR) on the published branch (worst-case staleness about 3600s), and `private, no-store` + `X-Robots-Tag: noindex` with no CDN header on the auth branch. Every error and redirect branch must also be explicitly `no-store`.

**Primary recommendation:** One plan wave for pure-code changes (headers, cache, queries, titles, robots/sitemap, zod, role checks, env, server-only, token hook), a separate owner-gated step for the `rateLimit` migration that must precede the first deploy of the rate-limit config, and a post-merge step for token-clear SQL + CDN purge.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Security headers / Report-Only CSP | CDN / Static (Vercel routing from `next.config.ts`) | Browser (enforces/reports) | Static header list applied at the edge by routing manifest; no per-request logic |
| Photo cache headers | API / Backend (route handler) | CDN (honors `Vercel-CDN-Cache-Control`) | Branch (published vs auth) is only known after the DB read |
| Published-photo filtering | Database / Storage (Prisma `where`) | API (query helpers) | Filter must be in the query, not in React |
| Prop shaping for client comps | Frontend Server (RSC page maps rows to `{id}`) | Browser | Server component boundary decides what is serialized |
| Role checks on dashboard pages | Frontend Server (page `requireRole` before any query) | API (actions re-check) | Layout auth is inside Suspense; children render concurrently |
| Server-side zod on actions/upload | API / Backend | Browser (client zod stays for UX) | Client validation is advisory only |
| Rate limiting (auth endpoints) | API / Backend (Better Auth) | Database (`rateLimit` table) | Serverless: memory storage is per-instance |
| Env validation at boot | API / Backend (`instrumentation.ts register`) | -- | Runs once per server instance start |
| robots/sitemap/noindex | Frontend Server (metadata routes, layout metadata) | CDN | Next metadata API |
| EXIF guard | Test (Vitest, build-time) | -- | Repo-content invariant |

## Standard Stack

No new packages. Everything uses installed versions.

| Library | Installed | Purpose | Notes |
|---------|-----------|---------|-------|
| next | 16.5.0 [VERIFIED: node_modules/next/package.json] | headers(), metadata routes, instrumentation, `server-only` alias | `server-only` resolved internally, see below |
| better-auth | 1.7.29 [VERIFIED: node_modules] | rateLimit database storage, databaseHooks.account | Prisma adapter is `@better-auth/prisma-adapter` 1.7.29 |
| zod | 4.6.7 [VERIFIED: node_modules] | action/upload/env validation | already used in `src/lib/schemas.ts` |
| exifr | 7.1.3 [VERIFIED: node_modules] | EXIF guard test | use the **full** build (`import exifr from "exifr"`), not `lite` |
| vitest | 4.1.7 installed (package.json says 5.1.2) [VERIFIED] | tests | installed `node_modules` lags the owner's uncommitted `package.json`; `typescript` installed 6.0.3 vs declared ^7.0.2. Do not depend on version-specific behavior |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| No install of `server-only` | Install `server-only@0.0.1` | Unneeded: Next vendors it. Installing would still require a Vitest alias (its default export throws) and `bun --conditions react-server` for scripts. Owner gate applies if ever chosen. |
| Static CSP | Nonce CSP via proxy | Nonces force dynamic rendering and break PPR (Next docs). Rejected; also D-13 deletes the proxy. |
| report-uri endpoint | Console-only Report-Only | Endpoint = new unauthenticated POST surface. Console-only is simpler and sufficient for UAT. |

**Installation:** none.

## Package Legitimacy Audit

No external packages are installed or recommended in this phase. `server-only` is deliberately NOT installed (Next resolves it internally). slopcheck not run (nothing to check).

**Packages removed:** none. **Packages flagged [SUS]:** none.

## Architecture Patterns

### Data flow

```
Browser ──GET /api/images/{id}?size=…──► Vercel CDN ──(MISS / auth)──► route handler
                                          ▲  Vercel-CDN-Cache-Control                │ prisma.photo.findUnique(published?)
                                          │  (public branch only)                    ├─ published → R2 GetObject → 200
                                          │                                          │      Cache-Control: public, max-age=300
                                          │                                          │      Vercel-CDN-Cache-Control: public, max-age=3300
                                          │                                          ├─ !published → getActiveSession
                                          │                                          │      none → 401 no-store
                                          │                                          │      ok   → 200 private, no-store + X-Robots-Tag: noindex
                                          │                                          └─ NoSuchKey → 307 placeholder (no-store)
Any request ──► next.config headers() ──► nosniff / XFO / Referrer / Permissions / CSP-Report-Only / CSP frame-ancestors
Dashboard request ─► layout <Suspense>(requireRole) ∥ page (requireRole BEFORE any query)
Server start ─► instrumentation.register() ─► validateServerEnv(process.env) (skip at build; throw on Vercel prod/preview)
Better Auth request ─► /api/auth/* ─► rateLimit(storage:"database") ─► rateLimit table
OAuth sign-in/link/proxy hand-off ─► internalAdapter.createAccount/linkAccount/updateAccount ─► databaseHooks.account.*.before (nulls tokens)
```

### Recommended structure (additions)
```
next.config.ts                     # + async headers()
src/instrumentation.ts             # register() -> validateServerEnv
src/lib/env.ts                     # zod schema + parseServerEnv(env) (pure) + validateServerEnv
src/lib/public-photo.ts            # type PublicPhoto = { id: string } + mappers
src/lib/photo-queries.ts           # + getPublicUncollectedPhotos / published filters
src/lib/auth-hooks.ts              # + stripOAuthTokens (pure)
src/lib/schemas.ts                 # + action/upload zod schemas
bunfig.toml + scripts/bun-server-only-stub.ts   # scripts only
vitest.config.ts                   # + alias "server-only" -> src/__tests__/mocks/server-only.ts
prisma/migrations/<ts>_rate_limit/migration.sql # hand-authored, owner-applied
```

### Pattern: `server-only` (Q3) [VERIFIED: source read]
- Next maps `server-only` internally: `node_modules/next/dist/build/create-compiler-aliases.js:250-258` aliases `server-only$` to `next/dist/compiled/server-only/empty` (server layers) or `/index` (throws, client layers). Webpack config also errors on client imports of server-only. Turbopack path uses the same alias table. **No package install.** (`ls node_modules/server-only` = absent today.)
- TypeScript: bare `tsc` fails with TS2882 on `import "server-only"` (reproduced in scratch with TS 6.0.3). The project's `tsconfig.json` includes `next-env.d.ts` which references `next` types; `node_modules/next/types/global.d.ts:57` declares `module 'server-only'`, so `bun run typecheck` is fine. No custom `.d.ts` needed.
- Vitest: without an alias it fails with `Cannot find package 'server-only'` (reproduced). With `resolve.alias` pointing at an empty module it passes (reproduced). Add to `vitest.config.ts` both `resolve.alias` and `test.alias` entries (the file already duplicates `@` in both):
  ```ts
  // vitest.config.ts
  'server-only': path.resolve(__dirname, './src/__tests__/mocks/server-only.ts'), // file: export {};
  ```
- Bun scripts (`scripts/regen-thumbnails.ts`, `verify-db-state.ts`, `fix-photo-data.ts`, `round-trip-verify.ts` import `src/lib/prisma` / `images`): they will break once `server-only` is imported. Fix with a Bun preload stub, tested in scratch (virtual module wins over a throwing real package):
  ```ts
  // scripts/bun-server-only-stub.ts
  import { plugin } from "bun";
  plugin({ name: "server-only-noop", setup(b) { b.module("server-only", () => ({ exports: {}, loader: "object" })); } });
  ```
  ```toml
  # bunfig.toml (new, repo root)
  preload = ["./scripts/bun-server-only-stub.ts"]
  ```
  `bun --conditions react-server` is NOT usable (needs the package installed). bunfig preload only affects `bun` executions, not `next` (runs under Node).
- Where to add: `src/lib/prisma.ts`, `src/lib/images.ts`, `src/lib/auth.ts` (per CONTEXT). Also reasonable: `src/lib/session.ts`, `src/lib/auth-hooks.ts`, `src/lib/env.ts`. Verified no `"use client"` file imports `@/lib/prisma|images|auth|session`. Do NOT add to `src/lib/auth-client.ts`, `schemas.ts`, `action-result.ts`, `upload-constants.ts` (client-imported).
- Anti-pattern: do not add it to files imported by `scripts/` that must run under plain Node.

### Pattern: Better Auth stop storing tokens (Q1, D-14) [VERIFIED: source read, 1.7.29]
There is no `account.storeTokens`/`disableTokenStorage` option. Existing options: `account.encryptOAuthTokens` (encrypts, still stores), `account.updateAccountOnSignIn`, `storeAccountCookie`. Use hooks. `createAccount`, `linkAccount` and `updateAccount` all go through `createWithHooks`/`updateWithHooks` (`dist/db/internal-adapter.mjs:218,675,775`; `dist/db/with-hooks.mjs:7-43`), and a `before` result of the form `{ data }` is spread over the data (nulls override).

```ts
// src/lib/auth-hooks.ts (pure, unit-testable)
export const NULL_OAUTH_TOKENS = {
  accessToken: null, refreshToken: null, idToken: null,
  accessTokenExpiresAt: null, refreshTokenExpiresAt: null,
} as const;
export async function stripOAuthTokens() { return { data: { ...NULL_OAUTH_TOKENS } }; }

// src/lib/auth.ts databaseHooks
account: {
  create: { before: stripOAuthTokens },
  update: { before: stripOAuthTokens },
},
```
Types: hook `data` is `Optional<Account> & Record<string, any>` where token fields are `string | null | undefined`, so `null` type-checks. Keep `scope` (not secret) and `password` (credential accounts) untouched.

Dependence audit:
- Sign-in / account link: callback exchanges the code in memory; `handleOAuthUserInfo` and `link-account.mjs` only *write* tokens (lines 80-93, 197-199, 247-251, 307-311); nothing in sign-in reads them back.
- oAuthProxy hand-off: tokens travel inside the encrypted profile payload (`plugins/oauth-proxy/index.mjs:302-305`) and are written on the preview via `handleOAuthUserInfo`, so the same account hooks run there. `guardOAuthProxyCallback` reads only the state cookie and `verification` rows.
- Only token consumers are `/get-access-token`, `/refresh-token`, `/account-info` (`api/routes/account.mjs:362-494`). `grep` shows nothing in `src/` calls them or reads `account.accessToken|refreshToken|idToken`.
- Confidence: HIGH (code read); still verify with one real Google sign-in in UAT, then `SELECT count(*) FROM "account" WHERE "providerId"='google' AND ("accessToken" IS NOT NULL OR "refreshToken" IS NOT NULL OR "idToken" IS NOT NULL)` returns 0 for the signed-in account.

### Pattern: Better Auth DB rate limit (Q2) [VERIFIED: source read]
- Config: `rateLimit: { storage: "database", customRules: { "/get-session": false } }`. Do not set `enabled` (default `isProduction`, i.e. `NODE_ENV === "production"`: on for Vercel production AND previews, off in local dev/tests). Defaults: window 10 s, max 100. Special built-in rules: `/sign-in*`, `/sign-up*`, `/change-password*`, `/change-email*` = 3 per 10 s; `/request-password-reset`, `/send-verification-email`, `/forget-password*` = 3 per 60 s (`dist/api/rate-limiter/index.mjs`, `getDefaultSpecialRules`). Key = `<ip>|<path>`.
- `/get-session` exemption recommended: with DB storage every limited request costs a read plus an update; the app uses `auth.api.getSession` server-side (not limited, direct API call), but any client `useSession` polling would otherwise write a row each time. `false` for a path is the documented `customRules` form. [CITED: better-auth.com/docs/concepts/rate-limit]
- IP: default header `x-forwarded-for`, trusted only when it has a single value (multi-value returns null unless `trustedProxies`) (`@better-auth/core/dist/utils/ip.mjs`). Vercel supplies a single client IP [ASSUMED: Vercel overwrites XFF; confirm at UAT by tripping a 429 and checking the `rateLimit` row key is a real IP, not `no-trusted-ip`]. If no IP resolves, BA logs a warning and uses one shared bucket per path.
- **Schema required.** Table is added only when `storage === "database"` (`@better-auth/core/dist/db/get-tables.mjs:33-56`): model `rateLimit` with `key` string unique required, `count` number required, `lastRequest` bigint required; every BA model also gets a string `id` primary key. Prisma delegate name must be `prisma.rateLimit` (adapter lowercases the first letter of the model name):
  ```prisma
  model RateLimit {
    id          String @id
    key         String @unique
    count       Int
    lastRequest BigInt

    @@map("rateLimit")
  }
  ```
  Migration SQL (hand-authored, owner applies):
  ```sql
  CREATE TABLE "rateLimit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL,
    CONSTRAINT "rateLimit_pkey" PRIMARY KEY ("id")
  );
  CREATE UNIQUE INDEX "rateLimit_key_key" ON "rateLimit"("key");
  ```
  The adapter passes `lastRequest` as a JS number (Prisma BigInt accepts it) and reads it back with `Number()`. `incrementOne` is implemented natively by the Prisma adapter. The BA docs page has no Prisma example (CLI `auth generate` is the official route); the above is derived from `getAuthTables` and is the thing to unit-test.
- **Sequencing hazard:** previews and production share one Neon DB. If the code with `storage: "database"` runs before the table exists, every `/api/auth/*` call fails (login outage, including UAT on the preview). The owner must apply the migration BEFORE the first push of that code is deployed/previewed. The migration is additive and harmless to the currently-deployed code. (Phase 43 precedent: `20261211120000_cover_photo_fk_upload_index`.)
- Test the schema statically: `getAuthTables({ rateLimit: { storage: "database" } }).rateLimit.fields` keys are exactly `key,count,lastRequest`; `schema.prisma` contains `model RateLimit` with matching columns; migration folder exists and creates `"rateLimit"`.

### Pattern: headers() with Cache Components (Q4) [CITED: nextjs.org/docs/app/guides/content-security-policy, lastUpdated 2026-11-16]
- `async headers()` in `next.config.ts` is part of the routing manifest, not rendering. It does not interact with PPR or `cacheComponents`. Only nonce-based CSP does ("PPR is incompatible with nonce-based CSP"). Keep the existing `redirects()` and `images.unoptimized` untouched.
- Next docs' no-nonce CSP uses `script-src 'self' 'unsafe-inline'` (+ `'unsafe-eval'` only when `NODE_ENV === 'development'`).
- Route handler `Cache-Control` set in the handler wins over `next.config` `Cache-Control` [CITED: vercel.com/docs/caching/cache-control-headers]; this phase sets no cache headers in config, only security headers.

Recommended config (single source in `next.config.ts`; export the arrays so tests can assert):
```ts
const isDev = process.env.NODE_ENV === "development";
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

async headers() {
  return [{
    source: "/:path*",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },          // enforced, matches XFO
      { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
    ],
  }];
}
```
Rationale per directive (all derived from the codebase, no analytics scripts present):
- No `@vercel/analytics`/`speed-insights` in `package.json`; no `next/script`; no external fonts (`globals.css` uses system stacks); no external `<img>` hosts (`user.image` unused); only inline script is JSON-LD `application/ld+json` (data block, not governed by `script-src`).
- `'unsafe-inline'` scripts: required by Next's inline bootstrap without nonces. `style-src 'unsafe-inline'`: Tailwind/shadcn/radix/sonner/motion inline styles.
- `blob:`/`data:` in `img-src`: upload form `URL.createObjectURL` previews. `worker-src blob:` is precautionary for heic-to.
- `'wasm-unsafe-eval'` and dev-only `'unsafe-eval'`: the dashboard upload page lazy-loads `heic-to` (libheif). The default `heic-to` entry likely needs `eval`; the package ships a `heic-to/csp` export (`node_modules/heic-to/package.json` exports). Expect Report-Only console entries only when a HEIC file is chosen; record as a known item for the enforcement follow-up (switch `prepare-image.ts:238` to `heic-to/csp`). Do not change it in this phase.
- Vercel preview toolbar/feedback scripts (`vercel.live`) will show violations on previews only; ignore or add to notes for UAT. [ASSUMED]
- Report destination: console only. No `report-uri`/`report-to`, no endpoint (no new attack surface). UAT reads `[Report Only]` console messages in the owner's Chrome. Recommend console-only.
- Enforced `frame-ancestors 'none'` as a separate header: `frame-ancestors` is the CSP twin of XFO DENY and is safe to enforce now; everything else stays Report-Only. The placeholder route's own enforced CSP (`default-src 'none'; ... sandbox`) coexists (browsers apply all CSP headers).
- HSTS: Vercel already adds `Strict-Transport-Security: max-age=63072000` on custom domains, scoped to that host with no `includeSubDomains`/`preload` [CITED: vercel.com/docs/encryption; secondary: Vercel response-headers reference]. **Do not add HSTS to `next.config.ts`.** `includeSubDomains` would affect any other subdomain of `thehudsonfam.com` (the homelab/Cloudflare-Tunnel era subdomains may still exist in DNS; unknown) and is irreversible for max-age; skip unless the owner confirms every subdomain is HTTPS-only. I could not probe live headers (curl denied); verify with `curl -sI` in UAT.

### Pattern: photo cache headers (Q5) [CITED: vercel.com/docs/caching/cache-control-headers, /cdn-cache; last_updated 2026-09]
Facts:
- Priority: `Vercel-CDN-Cache-Control` > `CDN-Cache-Control` > `Cache-Control` for Vercel's CDN. `Vercel-CDN-Cache-Control` is consumed by Vercel and **not** forwarded to the browser or other CDNs. `CDN-Cache-Control` (and `Cache-Control`) are forwarded as-is when present.
- If only `Cache-Control` is set, Vercel strips `s-maxage`/`stale-while-revalidate` before the browser sees it, and uses them for the CDN.
- Cacheable by the CDN only if: GET/HEAD, request has no `Authorization` header, status 200/404/410/301/302/307/308, no `Set-Cookie`, and no `private|no-cache|no-store`. A `Cookie` request header does NOT prevent caching (only a `Vary: Cookie` response does), so the branch decision must live in response headers.
- Cache key is method + URL (query included for functions) + host + **deployment URL** + scheme. Each new deployment has fresh cache entries, so the D-12 purge is probably redundant for CDN entries after the merge deploy, but harmless; the real residual is browser copies.
- `stale-while-revalidate` lets stale be served for an extra Z seconds; omit it so total staleness stays bounded.

| Branch | Headers |
|--------|---------|
| Published, any size (thumbnail/medium/original) | `Cache-Control: public, max-age=300`; `Vercel-CDN-Cache-Control: public, max-age=3300`. Worst case browser(300) + CDN(3300) = about 1 h. No SWR, no `immutable`. |
| Unpublished + active session (auth branch) | `Cache-Control: private, no-store`; `X-Robots-Tag: noindex`; NO `CDN-Cache-Control`, NO `Vercel-CDN-Cache-Control` |
| 401 / 404 / 400 / 502 JSON | `Cache-Control: no-store` (404 is CDN-cacheable if any directive appears; be explicit) |
| 307 to placeholder (NoSuchKey or empty body) | `Cache-Control: no-store` (a derivative may be regenerated by `scripts/regen-thumbnails.ts`) |
| `/api/images/placeholder/[id]` 200 | currently `public, max-age=31536000, immutable`; change to the same published-branch pair, keep `nosniff` + sandbox CSP, add `X-Robots-Tag: noindex` |

Implement via a small pure helper in `src/lib/image-cache.ts` (`publicImageHeaders()`, `authImageHeaders()`, `noStoreHeaders()`), imported by both routes, so tests assert exact strings. Read the existing handler first (`src/app/api/images/[...path]/route.ts:141-149` builds one `cacheControl` for both headers, and error branches use `NextResponse.json` with no cache headers).

### Pattern: env validation at boot (Q6)
- `src/lib/env.ts`: zod schema + **pure** `parseServerEnv(env: Record<string, string | undefined>)` returning `{ ok, missing: string[] }`; never log values, names only.
- Required (names actually read in code, from grep): `DATABASE_URL`, `BETTER_AUTH_SECRET` (min length), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `R2_ENDPOINT` (url), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Optional: `OWNER_EMAIL` (code handles absence), `BETTER_AUTH_URL` (only local), `R2_ACCOUNT_ID`/`R2_PUBLIC_URL` (not read by code; CLAUDE.md lists them). `DIRECT_DATABASE_URL` is a prisma-CLI-only var: never validate it at runtime.
- Invoke from `src/instrumentation.ts`:
  ```ts
  export async function register() {
    if (process.env.NEXT_RUNTIME !== "nodejs") return;
    if (process.env.NEXT_PHASE === "phase-production-build") return; // build, CI, previews' build step
    const { validateServerEnv } = await import("@/lib/env");
    validateServerEnv(process.env);
  }
  ```
  `validateServerEnv` throws (listing variable names) when `VERCEL_ENV` is `production` or `preview`; otherwise `console.warn`. Throwing on preview means a misconfigured Production scope is caught on the PR preview before merge (UAT happens there), not first in production. Vitest/CI never call `register()`, so `DATABASE_URL` unset and the placeholder `DIRECT_DATABASE_URL` are untouched; unit tests call `parseServerEnv` directly with a fabricated object.
- Next docs: `register` runs once per server instance start, must finish before requests are served [CITED: nextjs.org/docs/app/guides/instrumentation]. Whether it also runs inside `next build` workers is not documented there: the `NEXT_PHASE` guard makes this a non-issue. Verify with a local `next build` with env vars unset (must not throw). [ASSUMED for build behavior; guard makes it safe either way]
- Do NOT validate at module top level of `prisma.ts`/`auth.ts`: `next build` imports route modules to collect page data and would fail on previews/CI.

### Pattern: robots + sitemap (Q8)
`MetadataRoute.Robots` accepts `rules: Rule | Rule[]`, each with `userAgent`, `allow?: string | string[]`, `disallow?: string | string[]`. Google applies the **longest matching path**; ties go to the less restrictive rule, so `Allow: /api/images/` beats `Disallow: /api/`, and `Disallow: /api/images/placeholder/` (longer) beats the allow.
```ts
rules: [{
  userAgent: "*",
  allow: ["/", "/api/images/"],
  disallow: ["/dashboard", "/admin", "/api/", "/api/images/placeholder/"],
}],
sitemap: "https://thehudsonfam.com/sitemap.xml",
```
Sitemap album query (D-02) using the relation names in `schema.prisma` (`Collection.photos` -> `CollectionPhoto.photo`):
```ts
prisma.collection.findMany({
  where: { kind: "album", photos: { some: { photo: { published: true } } } },
  select: { slug: true, createdAt: true },
})
```
Keep the existing try/catch for DB-less builds. Memorial, recipes and `/photos` stay.

### Pattern: noindex and titles (Q7)
- noindex via layout metadata (auth pages are `"use client"` and cannot export metadata): add `export const metadata: Metadata = { robots: { index: false, follow: false } }` to `src/app/(auth)/layout.tsx` and `src/app/(dashboard)/layout.tsx` (both server components), and to `src/app/(public)/my-menu/page.tsx` (existing `metadata`). Covers login, signup, forgot, reset, verify, dashboard/*, my-menu. (`/admin` 404s.)
- Titles double-suffixing offenders (D-06):
  - `src/app/(public)/recipes/[slug]/page.tsx:41` -> `title: frontmatter.title`
  - `src/app/(public)/photos/[album]/page.tsx:32` -> `title` (no ` | Photos`)
  - `src/app/(public)/recipes/page.tsx:16` `"Grandma Hudson's Recipes"` is fine (single template suffix).
  - Memorial `"Richard Hudson Sr. — In Loving Memory"` fine.
  - `src/__tests__/lib/page-titles.test.ts` currently asserts `'Dads Trips To Japan | Photos'`; update to `'Dads Trips To Japan'` and extend the regex scan to forbid any ` | ` section suffix in child titles.

### Anti-Patterns to Avoid
- Nonce CSP or a proxy for CSP: breaks PPR and conflicts with D-13.
- `s-maxage` on the auth branch, or any `CDN-Cache-Control` there (D-11).
- Passing `include: { photo: true }` rows to client components.
- Relying on the dashboard layout for authorization (children render concurrently inside the Suspense; unauthenticated requests get 200 with a streamed redirect).
- Validating env at import time.
- Writing the `X-Robots-Tag` only in `robots.txt` (a disallowed URL never shows its header).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Rate limiting | Custom counter table/middleware | Better Auth `rateLimit.storage: "database"` | Atomic `incrementOne`, pruning, special rules built in |
| Token suppression | Post-hoc cleanup job | `databaseHooks.account.*.before` | Covers create, link, update, proxy path |
| `server-only` | Custom guard module | Next's built-in alias + `import "server-only"` | Compiler-level error when a client imports it |
| EXIF detection | Own byte parser | `exifr` (full build) | Already a dependency; validated against the repo's files |
| Env parsing | Manual `if (!process.env.X)` chains | zod schema + pure parse fn | Names-only error list, testable |
| robots/sitemap | Static `public/robots.txt` | `src/app/robots.ts` / `sitemap.ts` | Already in place |

## Runtime State Inventory

Not a rename/migration phase, but data/state items exist:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `account` rows for Google users hold `accessToken`/`refreshToken`/`idToken` (plaintext) and expiry columns | Owner-run one-off UPDATE (see Owner Checkpoints) after the hook code is live |
| Live service config | Vercel CDN holds photo responses cached under `immutable` (400px-era thumbnails); Vercel Production/Preview env var scope must contain all required names | Dashboard purge after merge (D-12); owner confirms env scopes before merge |
| OS-registered state | None -- verified (Vercel-hosted, no local daemons) | None |
| Secrets/env vars | No renames. Env validation only reads existing names | None |
| Build artifacts | `public/images/recipes/_inbox/*.jpeg` (19 tracked files) | `git rm` from tracking after move; history keeps them (D-07) |

## Common Pitfalls

### Pitfall 1: Rate-limit config deployed before the table exists
**What goes wrong:** every `/api/auth/*` request errors (login outage), including on the PR preview (shared DB).
**How to avoid:** owner applies the `rateLimit` migration first; plan orders: (1) author schema + SQL, (2) owner applies, (3) only then push/deploy the `auth.ts` change. A unit test cannot catch this; make it an explicit checkpoint with a post-apply `SELECT to_regclass('"rateLimit"')`.

### Pitfall 2: `server-only` breaks Vitest and Bun scripts
**What goes wrong:** `Cannot find package 'server-only'` in tests that import real `prisma`/`images`/`auth`; scripts crash.
**How to avoid:** Vitest alias + `bunfig.toml` preload (both verified in scratch). Add the import in the same plan as the alias, and run the full suite.

### Pitfall 3: Cacheable error/redirect branches
**What goes wrong:** 404/307 from the image route cached at CDN or browser (e.g., a placeholder redirect sticks after the derivative is regenerated).
**How to avoid:** explicit `no-store` on every non-200 branch; test each.

### Pitfall 4: `Vary: Cookie` or `Authorization`-style leaks
**What goes wrong:** adding `Vary: Cookie` makes the public branch uncacheable. Do not set `Vary`.

### Pitfall 5: Unpublished photos leaking through collection joins
**What goes wrong:** `include: { photo: true }` returns unpublished photos in albums (`setPhotoPublished(false)` leaves membership rows), counts include them, cover may be unpublished.
**How to avoid:** filter in the `where` of the relation, select only `id`.

### Pitfall 6: Missing page-level role check lets queries run unauthenticated
Layout auth is awaited inside a `<Suspense>`; the page element is rendered in parallel. Put `await requireRole(...)` as the first statement of each page, before `connection()`-dependent queries.

### Pitfall 7: `formData.get()` returns `File | string | null`
`as string | null` casts hide type confusion: a `File` in `collectionId` reaches `prisma.collection.findUnique` and 500s. Parse with zod first.

### Pitfall 8: Prisma errors thrown from actions are production-redacted
`removePhotoFromCollection` (`prisma.collectionPhoto.delete`), `setPhotoLayout`, `deleteInvite`, `createCollection` (slug `@unique` P2002, or non-Latin titles that slugify to `""`) throw generic redacted errors. Return typed codes (`NOT_FOUND`, `INVALID_INPUT`, a new `SLUG_TAKEN`-style code if desired).

### Pitfall 9: Installed vs declared versions
Installed `vitest` 4.1.7 / `typescript` 6.0.3 vs `package.json` 5.1.2 / ^7.0.2 (owner's uncommitted bumps). Keep test code version-agnostic; do not touch `package.json`.

## Inventories (Q7)

### AUTHZ-07: role checks
All owner-only pages already call `requireRole(["owner"])` before queries: `dashboard/members/page.tsx:13`, `dashboard/memorial/page.tsx:9`, `dashboard/memorial/media/page.tsx:12`, `dashboard/photos/featured/page.tsx:14`. Albums `[id]` re-checks owner for surfaces (`:41`). **Pages lacking their own check (rely on layout only):**
| File | Gap |
|------|-----|
| `src/app/(dashboard)/dashboard/page.tsx` | no `requireRole`; runs `prisma.photo.count/findMany` immediately (lines 12-24) |
| `src/app/(dashboard)/dashboard/photos/albums/new/page.tsx` | no `requireRole`; renders form (the inline `handleCreate` action delegates to `createCollection`, which does check) |
Recommended: `await requireRole(["owner","admin","member"])` first line in both; add a source-scan test that every `src/app/(dashboard)/**/page.tsx` contains `requireRole(` or `requireSession(` before the first `prisma.` (regex on file text). Optional: wrap `getSession` in React `cache()` to dedupe the layout+page lookup per request. Server actions: all `collection-actions.ts`/`dashboard-actions.ts` already call `requireRole` first.

### AUTHZ-07: server-side validation gaps
| Location | Input handled without zod |
|----------|---------------------------|
| `src/app/api/photos/route.ts:116-121` | `formData.get(...) as File/string` casts for file, collectionId, published, title, caption, takenAt (no length caps; `title || null`) |
| `src/lib/dashboard-actions.ts:28` `updateUserRole(userId)`, `:41` `banUser(userId, reason)` (reason unbounded), `:58` `unbanUser`, `:82` `deletePhoto(id)`, `:123-127` `createInvite(formData)` (zod on email but `get("email") ?? ""` not type-narrowed), `:147` `deleteInvite(id)` (void return; throws P2025) |
| `src/lib/collection-actions.ts:55` `addPhotoToCollection`, `:108` `removePhotoFromCollection`, `:126` `reorderCollectionPhoto` (unbounded `photoIds[]`), `:156` `setPhotoLayout` (manual `LAYOUTS` check), `:177` `setPhotoPublished` (`published` unchecked), `:198` `createCollection` (title/description length, empty slug, slug collision), `:222` `updateCollection`, `:264` `deleteCollection` |
| `src/app/(public)/my-menu/actions.ts:27` `getMenuRecipes(slugs)` | array/element type and length assumed (`slice(0,200)` only) |
| `src/app/(auth)/signup/actions.ts` `startInviteSignup(token)` | `typeof` check only |
| `src/app/api/invite/validate/route.ts:10` | query token unchecked (returns "No token" for empty) |
Pattern: shared zod primitives in `src/lib/schemas.ts` (`idSchema = z.string().min(1).max(64)`, `titleSchema`, `captionSchema`, `uploadFieldsSchema`), `safeParse` -> `actionError("INVALID_INPUT")` or a field-specific code. For the upload route, parse field *types* (400 `UPLOAD_COPY` style JSON `{ error, code }`) right after `request.formData()` succeeds and before the collection lookup, then keep the existing D-19 ordering for the semantic 404/403/409 checks. Extend `ACTION_ERROR_CODES` only as needed; each new code needs an `ACTION_ERROR_COPY` entry or a deliberate fallback.

### SEC-03: public photo exposure
| Location | Problem |
|----------|---------|
| `src/lib/photo-queries.ts:42-52` `getFeaturedPhotos` | `include: { photo: true }` (no `published`), returns full rows (incl. `uploadedById`, R2 keys) |
| `src/lib/photo-queries.ts:59` `getUncollectedPhotos` | no `published: true`; also used by dashboard (`albums/[id]/page.tsx`, needs `uploadedById`) -> add `getPublicUncollectedPhotos()` (published + `select { id }`) and keep the dashboard one |
| `src/app/(public)/photos/page.tsx:18-30` | album cards: `_count.photos` counts unpublished; cover from `photos[0]` or `coverPhotoId` may be unpublished; `include: { photo: true }`; passes full `allPhotos` rows to client `AlbumPhotoGrid` |
| `src/app/(public)/photos/[album]/page.tsx:43-65` | `include: { photo: true }` with no published filter; maps `thumbnailPath`, `originalPath`, `takenAt` into the client grid |
| `src/app/(public)/richard-hudson-sr/page.tsx:31-35` `getMemorialPhotos` | no `photo.published` filter |
| `src/app/(public)/page.tsx` | passes `getFeaturedPhotos()` rows to `PhotoGridPreview` (server component, but keep shaped) |
| `src/app/sitemap.ts:48` | album query lacks published filter (D-02) |
Client components: `src/components/public/album-photo-grid.tsx` and `lightbox.tsx` declare `thumbnailPath/originalPath/width/height/takenAt/title/caption` but render only `photo.id` (`/api/images/${photo.id}?size=...`; confirmed by grep: only `photo.id` is read in `lightbox.tsx`). Shape: `type PublicPhoto = { id: string }` (add `caption` only if rendered). Use Prisma relation filters, e.g. `photos: { where: { photo: { published: true } }, orderBy: { sortOrder: "asc" }, select: { photo: { select: { id: true } } } }` and `_count: { select: { photos: { where: { photo: { published: true } } } } }`; cover = `coverPhoto` only when `published`, else first published photo. Dashboard queries stay unfiltered (they are auth-gated). Open Q: whether `/photos` should also hide empty albums (D-02 only mandates the sitemap).

### D-05/D-06: see "noindex and titles" above.

## Code Examples

### Cache headers helper (tested by exact string)
```ts
// src/lib/image-cache.ts (no "server-only": pure, imported by tests)
export const PUBLIC_IMAGE_HEADERS = {
  "Cache-Control": "public, max-age=300",
  "Vercel-CDN-Cache-Control": "public, max-age=3300",
} as const;
export const AUTH_IMAGE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
} as const;
export const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
```
Route: build headers from `photo.published` (not from the session), so a signed-in viewer of a published photo still gets the public pair.

### EXIF guard (validated: flags all 19 `_inbox` files, passes `_pages`)
```ts
// @vitest-environment node
import exifr from "exifr"; // full build; lite is not used
const BAD = /^(Make|Model|latitude|longitude|GPS.*|DateTimeOriginal|CreateDate|Software|LensModel)$/i;
const r = await exifr.parse(buf, { tiff: true, ifd0: true, exif: true, gps: true, xmp: true, iptc: true, mergeOutput: true });
const hits = r ? Object.keys(r).filter((k) => BAD.test(k)) : [];
expect(hits).toEqual([]);
```
Walk `public/` for `.jpe?g|png|webp|heic|tiff?|avif`; fail with the file path list. Current state: `_pages` 4 files, 0 with metadata.

### Round-trip script sample image
Use a tracked, EXIF-free sample so CI and fresh clones work: `public/images/recipes/_pages/p23-fruit-beverages.jpeg` (exists, tracked). Guard with `existsSync` and a clear `console.error` + `process.exit(1)` naming the missing path; do not reference `recipes-inbox/` at all. `content/recipes/README.md` lines 40 and 66: inbox workflow -> `recipes-inbox/` (gitignored).

## State of the Art

| Old | Current | Impact |
|-----|---------|--------|
| `middleware.ts` | `proxy.ts` (Next 16) | irrelevant: file deleted (D-13) |
| Nonce CSP default advice | no-nonce static CSP or experimental SRI for PPR sites | static header, Report-Only |
| Memory rate limit | `storage: "database"` / secondary storage | serverless-safe |
| `CDN-Cache-Control` | `Vercel-CDN-Cache-Control` for Vercel-only control (not forwarded to browser) | cleaner response headers |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Vercel overwrites `x-forwarded-for` with a single client IP, so BA's single-value IP rule resolves a real IP | rate limit | all clients share one bucket (`no-trusted-ip`), 3 sign-ins per 10 s site-wide; confirm at UAT, else set `advanced.ipAddress.ipAddressHeaders` |
| A2 | `register()` skipped at `phase-production-build` via `NEXT_PHASE`; build-time invocation not documented | env validation | a throw during build on previews; mitigated by guard + local `next build` check |
| A3 | `heic-to` default entry needs `eval` (so Report-Only logs on HEIC upload) | CSP | only noise in console; no behavior change |
| A4 | Vercel preview toolbar scripts add Report-Only noise on previews | CSP | UAT confusion only |
| A5 | Other subdomains of the apex may exist (homelab-era), making `includeSubDomains` unsafe | HSTS | we do not set it, so no risk |
| A6 | `@@map("rateLimit")` naming (matches BA default table name) | rate limit | none functionally; adapter uses the Prisma model delegate |
| A7 | Fresh CDN cache keys per deployment make the purge largely redundant | cache | purge is still done (D-12), no harm |

## Open Questions (RESOLVED)

1. **Hide empty/unpublished-only albums on `/photos` too?** D-02 covers only the sitemap. Recommendation: leave the page listing unchanged except counts/covers filtered to published; owner can decide later. RESOLVED: owner chose to keep listing every album on `/photos` (CONTEXT D-15); only the sitemap applies the published rule.
2. **Enforce `frame-ancestors 'none'` now?** Recommended (matches XFO DENY, zero page impact); if the owner prefers strictly Report-Only, drop that one header and rely on XFO. RESOLVED: enforced via its own header alongside XFO DENY (plan 44-07); omitted from the Report-Only policy.
3. **Throw on preview for env validation?** Recommended (surfaces misconfig before merge); confirm the Preview scope has all required names or the preview will not boot. RESOLVED: throw on production and preview (plan 44-06), with the owner confirming Production + Preview env scopes before the first push (plan 44-13).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| bun | scripts, tests | yes | 1.3.14 | -- |
| node_modules (next, better-auth, exifr, zod, vitest) | all | yes | see Standard Stack | -- |
| `server-only` npm package | none | no (not needed) | -- | Next internal alias |
| Live site `curl` | verifying live HSTS/cache | denied in this session | -- | do at UAT via owner's Chrome / Claude-in-Chrome |
| Neon (read-only SQL) | pre/post SELECT checks | MCP available (SELECT only unless owner says) | -- | -- |

No missing blocking dependency.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (happy-dom default; use `// @vitest-environment node` for fs/config tests) |
| Config file | `vitest.config.ts` (add `server-only` alias); setup `src/__tests__/setup.ts` |
| Quick run | `bunx vitest run src/__tests__/lib/<file>.test.ts` |
| Full suite | `bun run test` (plus `bun run lint`, `bun run typecheck`) |

### Phase Requirements -> Test Map
| Req | Behavior | Type | Command / File | Exists? |
|-----|----------|------|----------------|---------|
| SEC-04 | `nextConfig.headers()` returns nosniff, XFO DENY, Referrer, Permissions-Policy, enforced `frame-ancestors 'none'`, Report-Only CSP; no `unsafe-eval` outside dev; `images.unoptimized` still true; `src/proxy.ts` absent | unit | `src/__tests__/lib/next-config.test.ts` (extend) | extend |
| SEC-02 | per-branch image headers (published, unpublished+session, 401, 404, 307, size=original), no `immutable`, no CDN header on auth branch, `X-Robots-Tag` | unit | `src/__tests__/api/images-auth.test.ts` (extend) + `src/__tests__/lib/image-cache.test.ts` (new) | extend/new |
| SEC-02 | placeholder route headers | unit | `src/__tests__/api/placeholder-svg.test.ts` (extend) | extend |
| SEC-03 | public queries pass `published: true` and select only `id`; no `uploadedById/originalPath/thumbnailPath` in public client component source or page props | unit + source scan | `src/__tests__/lib/photo-queries.test.ts` (extend), `src/__tests__/lib/public-exposure.test.ts` (new) | extend/new |
| SEC-06 | no EXIF/GPS/device metadata under `public/`; `_inbox` gone from `public/`; round-trip script has no `_inbox` reference and sample file exists | unit (node) | `src/__tests__/lib/public-exif.test.ts` (new) | new |
| SEC-07 | `robots()` allow/disallow arrays; sitemap query has `kind:"album"` + published `some`; auth/dashboard layouts and my-menu export `robots.index=false`; titles single suffix | unit | `src/__tests__/lib/robots-sitemap.test.ts` (new), `page-titles.test.ts` (update) | new/update |
| AUTHZ-07 | every dashboard `page.tsx` calls `requireRole/requireSession` before first `prisma.`; each action rejects bad input with a typed code (no throw) and the upload route returns 400 for File-in-string-field | unit | `src/__tests__/lib/dashboard-auth-checks.test.ts` (new), `collection-actions.test.ts`, `dashboard-actions.test.ts`, `photos-upload-validation.test.ts` (extend) | new/extend |
| AUTHZ-08 | `stripOAuthTokens` returns all-null token fields; `auth.ts` config wires `account` hooks and `rateLimit.storage === "database"`; `getAuthTables` rateLimit fields match `schema.prisma` and migration SQL; `parseServerEnv` reports missing names only (no values), accepts CI shape; `server-only` imported by prisma/images/auth | unit | `src/__tests__/lib/auth-hooks.test.ts`, `auth-config.test.ts` (extend), `env.test.ts` (new), `rate-limit-schema.test.ts` (new), `server-only-guard.test.ts` (new) | extend/new |

### Sampling Rate
- Per task commit: the touched test file(s) via `bunx vitest run <file>`
- Per wave merge: `bun run lint && bun run typecheck && bun run test`
- Phase gate: full suite green + `next build` succeeds locally with env unset for `register()` + UAT checklist

### Manual / UAT (cannot be automated)
- Report-Only CSP console clean on home, photos, an album, recipes, memorial, login, dashboard (owner's Chrome; expect HEIC-only noise on upload).
- `curl -sI` on production after deploy: security headers present, `x-vercel-cache` behavior on a thumbnail, `Cache-Control: public, max-age=300`, no `immutable`.
- One real Google sign-in, then token-column SELECT shows NULLs; preview oAuthProxy sign-in works.
- 429 on a 4th rapid `/api/auth/sign-in/email` from one IP; `rateLimit` row key is a real IP.

### Wave 0 Gaps
- [ ] `vitest.config.ts` alias + `src/__tests__/mocks/server-only.ts` (`export {};`) BEFORE any `import "server-only"` lands
- [ ] `bunfig.toml` + `scripts/bun-server-only-stub.ts`
- [ ] new test files listed above (no framework install needed)

## Security Domain

### Applicable ASVS Categories
| ASVS | Applies | Control |
|------|---------|---------|
| V2 Authentication | yes | Better Auth DB rate limiting; token minimization |
| V3 Session Management | yes | unchanged; no cookie cache |
| V4 Access Control | yes | page-level `requireRole`, published filters, auth photo branch |
| V5 Input Validation | yes | zod on actions and upload route |
| V6 Cryptography | yes | no new crypto; stop persisting OAuth tokens |
| V14 Config | yes | security headers, CSP Report-Only, env validation |

### Known Threat Patterns
| Pattern | STRIDE | Mitigation |
|---------|--------|------------|
| Clickjacking | Tampering | XFO DENY + enforced `frame-ancestors 'none'` |
| MIME sniffing | Tampering | `nosniff` on all responses |
| Stale cache of unpublished/deleted photo | Info disclosure | no `immutable`, 1 h bound, `private, no-store` for auth branch |
| Unpublished photo ids/keys in RSC payload | Info disclosure | relation `where published`, `select { id }` |
| Credential stuffing on auth endpoints | Spoofing | DB-backed rate limit (3 per 10 s on sign-in) |
| Plaintext OAuth tokens at rest | Info disclosure | hook nulls + owner UPDATE |
| Unauthenticated dashboard data in streamed RSC | Info disclosure | per-page `requireRole` before queries |
| Type confusion via `FormData` casts | Tampering | zod parse before DB use |
| Indexing of private/auth responses | Info disclosure | `X-Robots-Tag`, layout `noindex`, robots disallow |

## Owner Checkpoints (Q10) -- no Prisma schema change except the rate-limit model

1. **Apply `rateLimit` migration** (hand-authored SQL above, new folder under `prisma/migrations/`): owner runs `npx prisma migrate deploy`; must happen BEFORE the `auth.ts` rate-limit change is deployed or previewed. Verify: `SELECT to_regclass('"rateLimit"');` non-null. Claude edits `schema.prisma` and writes the SQL; never runs it.
2. **Token clear** (after the hook code is live in production, so nothing re-stores them). Pre-check (Claude may run, SELECT only): `SELECT count(*) FROM "account" WHERE "providerId"='google' AND ("accessToken" IS NOT NULL OR "refreshToken" IS NOT NULL OR "idToken" IS NOT NULL);`. Then owner (or Claude on explicit go):
   `UPDATE "account" SET "accessToken"=NULL, "refreshToken"=NULL, "idToken"=NULL, "accessTokenExpiresAt"=NULL, "refreshTokenExpiresAt"=NULL WHERE "providerId"='google';`
   Re-run the SELECT: expect 0.
3. **`.gitignore` line (owner adds):** `/recipes-inbox/`. Must be in place before the move so the files never show as untracked/stageable. Claude then moves files and runs `git rm` on exact tracked paths (never `git add -A`; owner's `package.json`, `.gitignore`, `CLAUDE.md` stay unstaged).
4. **CLAUDE.md edits (owner):** remove/replace the `src/proxy.ts` dormant note (and the "proxy.ts" bullets in the FUTURE-02 block); update "Photo Upload Pipeline" (400px thumbnails, `originals/{albumId}`); mention `recipes-inbox/`, `bunfig.toml`, `src/instrumentation.ts`, env validation.
5. **Vercel purge after merge:** project -> **CDN** -> **Caches** -> "Purge cache" -> **Delete** (or Invalidate; Delete forces foreground refetch, fine for this small site) -> dropdown **Cache Tag** -> enter `*` -> **Purge** [CITED: vercel.com/docs/caching/cdn-cache/purge]. Then Claude verifies thumbnails serve at 800px with the new headers. Residual: browser copies from the one-year `immutable` era persist until they expire (accepted, D-12).
6. **Pre-merge env check (owner):** Vercel Production AND Preview scopes contain all required names listed in the env section (env validation throws on both).
7. No package installs. `package.json`/`bun.lock` are not touched by this phase.

## Sources

### Primary (HIGH)
- Installed source: `node_modules/better-auth/dist/{api/rate-limiter/index.mjs,context/create-context.mjs,db/internal-adapter.mjs,db/with-hooks.mjs,oauth2/link-account.mjs,plugins/oauth-proxy}`, `@better-auth/core/dist/{db/get-tables.mjs,utils/ip.mjs,types/init-options.d.mts}`, `@better-auth/prisma-adapter/dist/index.mjs`
- `node_modules/next/dist/build/create-compiler-aliases.js`, `webpack-config.js`, `types/global.d.ts`, `dist/compiled/server-only/*`
- Scratch reproductions: tsc TS2882, vitest alias pass/fail, bun preload stub, exifr scan of `public/`
- https://nextjs.org/docs/app/guides/content-security-policy (lastUpdated 2026-11-16)
- https://nextjs.org/docs/app/guides/instrumentation (lastUpdated 2026-08-06)
- https://vercel.com/docs/caching/cache-control-headers (last_updated 2026-09-14)
- https://vercel.com/docs/caching/cdn-cache (last_updated 2026-09-14)
- https://vercel.com/docs/caching/cdn-cache/purge (last_updated 2026-09-03)

### Secondary (MEDIUM)
- https://better-auth.com/docs/concepts/rate-limit (no Prisma schema in page; schema derived from source)
- https://vercel.com/docs/encryption (HSTS default, via search summary)

### Tertiary (LOW)
- Behavior of `register()` during `next build`; Vercel XFF overwrite; preview-toolbar CSP noise (all flagged [ASSUMED])

## Project Constraints (from CLAUDE.md)
- bun only; no installs outside an approved plan; Aikido 48h age never bypassed; never edit `.gitignore`, `CLAUDE.md`, `package.json`, `src/proxy.ts` edits are limited to deleting it (D-13).
- No gradients, no raw Tailwind colors in `.tsx` (tests `no-gradients`, `no-raw-colors` enforce); use theme tokens for any new UI copy/alerts.
- Forms use `@tanstack/react-form` + zod from `src/lib/schemas.ts`; never `react-hook-form`.
- Server Actions use `"use server"`; client components first line `"use client"`; never pass event handlers from server to client props.
- Better Auth: `getAll`/`setAll` cookie methods only (n/a here); never import `auth-helpers-nextjs`.
- Prisma output `./generated/prisma/`; migrations use `DIRECT_DATABASE_URL`, owner-applied here.
- Typed action errors `{ ok } | { ok:false, error }` (41 D-19); never log raw errors (`errorSummary`).
- CLAUDE.md "Photo Upload Pipeline" and proxy notes are stale (owner edits).
- Do not write emails, R2 endpoints/account ids or secrets into planning files (public repo); this document contains none.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (no new packages; versions read from `node_modules`)
- Better Auth token/rate-limit mechanics: HIGH (source-read), UAT-confirm A1
- CSP / headers / Vercel cache semantics: MEDIUM-HIGH (official docs, dated 2026)
- Env-at-boot build behavior: MEDIUM (guarded)
- Inventories: HIGH (grep + file reads)

**Research date:** 2026-12-11
**Valid until:** 2027-01-10 (Vercel/Next docs move fast; re-check if Next or Better Auth versions change)
