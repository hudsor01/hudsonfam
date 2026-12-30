# Phase 44: HTTP Hardening & Exposure - Context

**Gathered:** 2026-12-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Responses, caches and public data expose only what they should, and server-side checks are explicit instead of depending on the layout. Requirements: SEC-02, SEC-03, SEC-04, SEC-06, SEC-07, AUTHZ-07, AUTHZ-08.

In scope:
- **Security headers:** applied site-wide, plus a site-wide Report-Only CSP. The dormant `src/proxy.ts` is deleted.
- **Photo caching:** auth-required photos are sent `private, no-store`, and public photos are no longer marked `immutable`.
- **Public photo queries:** every one filters `published: true`, and client components get only the fields they render.
- **Recipe inbox:** the raw recipe inbox photos leave `public/`.
- **Indexing and titles:** robots, sitemap, `noindex` and page titles.
- **Server-side checks (AUTHZ-07):**
  - role checks on each owner-only page and query
  - zod validation in server actions and the upload route, with readable typed errors
- **AUTHZ-08:**
  - `server-only` guards
  - env-var validation at boot
  - Better Auth database rate limiting
  - Google tokens no longer stored, and existing values cleared

Not in scope:
- Counting failed upload attempts on `POST /api/photos` (Phase 43 WR-04). This needs its own requirement; AUTHZ-08 covers Better Auth endpoints only.
- `'use cache'` and tag invalidation for public photo data, and `attachDatabasePool` (DATA-08, Phase 47).
- Email verification and password reset (Phase 45).
- Enforcing the CSP. This phase ships it Report-Only; enforcement is a later step.

</domain>

<decisions>
## Implementation Decisions

### Carried forward (locked earlier; not re-asked)
- **Migrations and data changes:** Claude hand-authors them and the owner applies them. Claude never runs `prisma migrate` or `db push`. Neon SQL from Claude is SELECT-only unless the owner explicitly asks. Data fixes are written up for the owner to run, or run by Claude only on the owner's explicit go (41 D-08, 43).
- **Release:**
  - dedicated phase branch and a PR to `main`; Claude never pushes to `main`
  - merge only after green checks and the owner's go, with `gh pr merge --merge --match-head-commit <sha>`
  - Claude then watches the production deploy and re-probes (42 D-05/D-06)
  - local commits from the Phase 43 wrap-up (`7266a3b`, `5030564`, `acc023f`, …) ride along with this phase's PR
- **UAT:** Claude drives the owner's Chrome, one action at a time (42 D-08). Previews share the production Neon database and R2 bucket.
- **Typed errors:** expected failures in server actions return `{ ok: true } | { error: <code> }`, and clients map the codes to UI copy (41 D-19). Phase 44 extends this to every remaining action and adds server-side zod.
- **Owner files:** never stage, commit, stash or revert the owner's uncommitted `package.json`, `.gitignore` or `CLAUDE.md`. No package installs outside an approved plan; bun only; the Aikido 48h minimum age is never bypassed.

### Search indexing and titles (SEC-07)
- **D-01:** Public album pages stay indexable. `/photos` and each album stay in the sitemap. No `noindex` on public photo pages.
- **D-02:** The sitemap lists only albums with at least one published photo. Empty albums and albums with only unpublished photos are left out.
- **D-03:** The memorial page and the recipes stay indexable and in the sitemap.
- **D-04:** Published photos may appear in Google Images. `robots.txt` allows `/api/images/` while still disallowing the rest of `/api/`, plus `/dashboard` and `/admin`.
  - Responses that require auth (unpublished photos) carry `X-Robots-Tag: noindex` and are never cacheable.
  - The placeholder route is also excluded from indexing.
- **D-05:** Auth and utility pages are `noindex`: login, signup, forgot, reset, verify, `/my-menu` and the dashboard.
- **D-15 (added at planning, owner-confirmed 2026-12-11):** `/photos` keeps listing every album, including albums with no published photos. Only the sitemap applies the "at least one published photo" rule (D-02). Inside an album, only published photos are shown, per SEC-03.
- **D-06:** Titles use a single suffix, `"<Page> | The Hudson Family"`, from the root layout template. Pages drop their own section suffixes, such as `| Grandma Hudson's Recipes` and `| Photos`, so no title repeats the site name or adds a second suffix.

### Recipe inbox photos (SEC-06)
- **D-07:** Move only; git history is not rewritten. I checked all 19 `_inbox` JPEGs: 0 of 19 have GPS, and 19 of 19 carry the device make/model and timestamps. A history rewrite plus force-push on a public repo isn't worth it for that.
- **D-08:** The raw photos move to a gitignored local folder outside the repo tree, for example `recipes-inbox/` at the repo root, and are removed from git tracking.
  - The owner adds the `.gitignore` line themselves, because Claude never edits `.gitignore`. The plan must give the owner the exact line as a checkpoint.
  - Update `content/recipes/README.md` (the inbox workflow) and `scripts/round-trip-verify.ts:39`, which reads `_inbox/IMG_2716.jpeg`, to use the new location.
  - The script must skip or fail clearly when the folder is missing, for example on CI.
- **D-09:** No public asset may carry EXIF or location metadata. `public/images/recipes/_pages` and `public/images` are clean today. Add a test guard that fails if any image under `public/` has EXIF GPS or device metadata.

### Photo cache lifetime (SEC-02)
- **D-10:** Public photos are cached for about an hour on the CDN, and for less in browsers. A delete or unpublish takes effect within about an hour.
  - Drop `immutable`.
  - The exact values, including any `stale-while-revalidate`, are Claude's discretion. The total staleness must stay around 1 hour.
  - Originals follow the same bound.
- **D-11:** Photos that require auth get `Cache-Control: private, no-store` and no `CDN-Cache-Control`. The CDN never stores them.
- **D-12:** One-off Vercel cache purge when this phase ships. Claude gives the owner the exact dashboard clicks after the merge, then verifies that thumbnails serve at 800px with the new headers.
  - Old browser copies from the one-year `immutable` era can't be purged from the server. Note this as residual and accept it.

### Leftover auth pieces (SEC-04, AUTHZ-08)
- **D-13:** Delete `src/proxy.ts`. Site-wide headers and the Report-Only CSP go in `next.config.ts` `headers()`.
  - A future admin, FUTURE-02, can restore the proxy from git history.
  - Remove or update any tests that reference it.
  - The CLAUDE.md "kept as dormant" note is now stale. Add it to the owner's CLAUDE.md edit list, because Claude doesn't edit CLAUDE.md.
- **D-14:** Google OAuth tokens: configure Better Auth to stop storing access, refresh and ID tokens, and clear the existing values.
  - The columns stay, so there's no schema migration.
  - The clear is a single UPDATE that the owner runs, or that Claude runs only on the owner's explicit go.
  - Research must confirm the Better Auth 1.7 option for this, and that sign-in, linking and the preview `oAuthProxy` hand-off still work without the stored tokens.

### Claude's Discretion
- **Headers:**
  - exact header values, with nosniff, `X-Frame-Options: DENY` plus `frame-ancestors 'none'`, `Referrer-Policy: strict-origin-when-cross-origin` and a minimal Permissions-Policy as the baseline
  - CSP directives
  - where Report-Only violations are reported: browser console only, or a small report endpoint; whichever is simpler and doesn't widen the attack surface
  - HSTS `includeSubDomains`, only if safe for the domain setup
- **"No violations on main pages":** verified in the owner's Chrome during UAT, covering home, photos, an album, recipes, the memorial, login and the dashboard.
- **Exact cache-header values** within D-10 and D-11.
- **zod schemas:** where they live, reusing `src/lib/schemas.ts`, and the typed error codes and copy, following the 41 D-19 / UI-SPEC style.
- **Role checks:** how per-page and per-query checks are structured. They must not depend on the layout.
- **Boot-time env validation:** the shape of the zod env schema. It must not break CI, which has a placeholder `DIRECT_DATABASE_URL` and `DATABASE_URL` unset; or local tests; or preview builds.
- **Prop shaping:** which fields public client components get. Never user IDs or R2 object keys.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope and requirements
- `.planning/ROADMAP.md` §"Phase 44: HTTP Hardening & Exposure": goal, success criteria, owner decisions
- `.planning/REQUIREMENTS.md`: SEC-02, SEC-03, SEC-04, SEC-06, SEC-07, AUTHZ-07, AUTHZ-08
- `.planning/v7.0-AUDIT.md`
  - §SEC-07 (auth defense-in-depth)
  - §SEC-08 (cache and published filter)
  - §SEC-09 (headers)
  - §SEC-11 (inbox EXIF)
  - §PRIV-01 (indexing)
  - QA-07 row (titles and noindex)

### Prior decisions
- `.planning/phases/41-auth-access-lockdown/41-CONTEXT.md`
  - D-19: the typed-error pattern
  - D-20: `oAuthProxy`, `PRODUCTION_URL` and `disabledPaths`; must keep working after D-14
- `.planning/phases/42-security-dependency-upgrades-package-hygiene/42-CONTEXT.md`: Better Auth 1.7 and zod 4 versions; release and UAT process
- `.planning/phases/43-upload-pipeline/43-CONTEXT.md`, `43-SECURITY.md`: the upload route's current validation and check order; WR-04 deferral
- `.planning/STATE.md` §Deferred Items: the 400px stale-cache note (closed by D-12)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/lib/schemas.ts`: zod schemas currently used client-side only; reuse them on the server.
- `src/lib/error-summary.ts`: `errorSummary()` / `errorCode()` for logs; never log raw errors.
- `src/lib/session.ts`: `requireRole()` / `requireSession()`, which reject banned users (Phase 41).
- `src/lib/upload-constants.ts`: `UPLOAD_COPY`, the pattern for user-facing error copy.

### Established Patterns
- `src/app/api/images/[...path]/route.ts:141-149` sets one `cacheControl` for both `Cache-Control` and `CDN-Cache-Control`:
  - originals: `max-age=86400, s-maxage=604800`
  - derivatives: one-year `immutable`

  It needs branch-specific headers (D-10, D-11).
- `src/app/layout.tsx:6-9`: the title template `"%s | The Hudson Family"`. Pages that add their own suffix:
  - recipe pages: `| Grandma Hudson's Recipes`
  - album pages: `| Photos`
- `src/app/robots.ts`: disallows `/dashboard`, `/admin` and `/api/`.
- `src/app/sitemap.ts`: lists every `kind: "album"` collection with no published filter (D-02).
- Public photo queries in `src/lib/photo-queries.ts` (audit lines 41-73) lack `published: true` and return full rows to client components (SEC-03).
- Dashboard auth runs inside `<Suspense>` (Cache Components). An unauthenticated dashboard request returns 200 with a streamed redirect, so per-page and per-query role checks matter (AUTHZ-07).
- `src/proxy.ts`: an 85-line dormant CSP-nonce proxy matching `/admin/*` only, to be deleted (D-13).
- `Account` model (`prisma/schema.prisma`): `accessToken`, `refreshToken` and `idToken` are nullable strings; nothing in `src/` reads them (D-14).

### Integration Points
- `next.config.ts`: add `async headers()` for `/:path*`. The `images.unoptimized` setting from Phase 42 must stay.
- `src/lib/auth.ts`: Better Auth `rateLimit: { storage: "database" }`, which may need a rate-limit table and therefore an owner-applied migration (research to confirm); token-storage option (D-14).
- `src/lib/prisma.ts`, `src/lib/images.ts`, `src/lib/auth.ts`: add the `server-only` import.
  - `server-only` is **not** in `package.json` today. Research whether Next 16 resolves it internally with no install, and how TypeScript and Vitest resolve it; Vitest needs a mock or alias.
  - If a package install is needed, it follows the 42-01/43-07 gate: provenance and install-script evidence, the owner's OK, exact pin, Aikido age respected, and `package.json` + `bun.lock` committed with only that entry.
- `scripts/round-trip-verify.ts`, `content/recipes/README.md`: inbox path (D-08).

</code_context>

<specifics>
## Specific Ideas

- The owner wants the family albums to be findable, including in Google Images. Privacy comes from published/unpublished, not from hiding public pages.
- One purge plus a verification pass right after the merge (D-12), with the same "Claude gives exact clicks" style as earlier UATs.

</specifics>

<deferred>
## Deferred Ideas

- Enforcing the CSP after a clean Report-Only period: a later phase or backlog item.
- Counting failed upload attempts (43 WR-04): needs its own requirement.
- Purging the `_inbox` photos from git history: declined (D-07); revisit only if location-bearing files are found.
- CLAUDE.md updates for the owner:
  - "Photo Upload Pipeline" section: 400px thumbnails, `originals/{albumId}`
  - `src/proxy.ts` dormant note, now deleted

</deferred>

---

*Phase: 44-http-hardening-exposure*
*Context gathered: 2026-12-11*
