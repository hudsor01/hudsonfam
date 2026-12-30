# Phase 42: Security Dependency Upgrades & Package Hygiene - Research

**Researched:** 2026-12-08
**Domain:** bun-only package hygiene, Next.js 16.5 / sharp 0.35 / Prisma 7.10 / AWS SDK upgrades, Better Auth 1.6 → 1.7 (oAuthProxy coupling), `/_next/image` removal
**Confidence:** HIGH for versions, publish dates and Better Auth 1.7.29 internals (read from the published tarballs); MEDIUM for Vercel-side behavior (docs plus preview verification)

## Summary

All ten Phase 42 target versions exist, come from their official repos, and were published more than 48h before 2026-12-08. The newest is `@aws-sdk/client-s3` 3.1185.0 (2026-12-04T19:46Z). The Aikido gate does not block any plan. None of the target versions has an OSV advisory (next 16.5.0, eslint-config-next 16.5.0, sharp 0.35.6 and better-auth 1.7.29 all return 0). The versions being removed do have advisories: next 16.2.6 (25, including image-optimizer RCE GHSA-2464/-2xp9, image-optimizer SSRF GHSA-cjq9 and a Proxy bypass GHSA-6gpp), sharp 0.34.5 (3: libvips GHSA-f88m, libheif GHSA-rgj7, librsvg GHSA-wq5f), vite 8.0.16 (5), postcss 8.5.15 (2), @hono/node-server 1.19.13 (3), better-auth 1.6.12 (5), zod 4.4.3 (1). The largest single exposure is the transitive `hono` 4.12.24 (22), pulled only by `@prisma/dev` 0.24.3; no override covers it, and it leaves the tree with the Prisma 7.10.1 bump (42-03), not with the resolution cleanup. DEPS-02 is therefore a security upgrade, not just hygiene. [VERIFIED: npm registry + api.osv.dev]

**PR A (next, sharp, Prisma, AWS SDK, resolution cleanup, image optimizer)** is low risk. None of these releases has breaking changes in the APIs this app uses. Two order dependencies matter:
- `next@16.5.0` pins `postcss` 8.5.23 exactly, and Prisma 7.10.1 (`@prisma/dev` 0.24.17) no longer depends on `hono` or `@hono/node-server`. Removing the `postcss` and `@hono/node-server` resolutions before the next and Prisma bumps would leave next 16.2.6's nested `postcss` 8.4.31 (4 advisories) and `@prisma/dev`'s `@hono/node-server` 1.19.11 (4 advisories) in the tree. The resolution-cleanup plan therefore runs after the next and Prisma plans.
- `next@16.5.0` lists `sharp ^0.35.6` as an optional dependency. next and sharp move in the same plan so only one libvips gets installed.

**PR B (Better Auth 1.7.29) is the risky half.** Better Auth 1.7.29 changes four things this app relies on:
1. The OAuth proxy hand-off moves to `/callback/:id/oauth-proxy`. `/oauth-proxy-callback` still exists but is deprecated and scheduled for removal.
2. All proxy ciphertexts use HKDF purpose-derived keys instead of the raw secret.
3. OAuth state verification rows are keyed `auth-state:<state>`. Storage is plain by default, not hashed.
4. The Prisma adapter validates the generated client's data model against the expected auth schema at runtime, and rejects every auth request on a mismatch.

`guardOAuthProxyCallback` must be rewritten. As written it matches only the old path, decrypts with the raw secret, and looks up the raw state, so in 1.7 it would silently stop guarding.

The 1.7 plugin now consumes the state (single use) itself. It still skips the browser-binding (state cookie) check (`skipStateCookieCheck: true`), so the guard is still needed. Production's `disabledPaths` must add `/callback/google/oauth-proxy`. Most of the 1.6-specific assertions in `auth-oauth-proxy.test.ts` must change: paths, derived keys, `auth-state:` identifiers, and the new `error_description` query parameter. The current schema matches what 1.7.29 expects, so no Prisma migration is expected. Confirm with `bunx auth@1.7.29 check` and a `generate` diff run against a scratch **copy** of `prisma/schema.prisma` (see §Schema / CLI). Before PR B merges, the owner also runs the 1.7 upgrade guide's read-only duplicate `(providerId, accountId)` check (see §Better Auth 1.7 pre-merge checks).

**Primary recommendation:**
- Run every plan sequentially on the main working tree. Never use worktrees: the owner's target `package.json` and `.env.local` exist only there.
- Build each plan's `package.json` from `HEAD`, adding only that plan's target entries, then `bun install`, then `bun install --frozen-lockfile`, then run the gates, then commit `package.json` and `bun.lock` only, then re-overlay the owner's target entries.
- The owner's target is recoverable at any time from the committed `.planning/research/v7.0-package-json-targets.diff`. It reproduces the working-tree file byte for byte (blob `0a08c23`) [VERIFIED: patch + cmp in this session].

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Carried forward (locked at milestone scoping; not re-asked)
- The owner-edited `package.json` is the target manifest and is never reverted wholesale. Each plan commits `package.json` and `bun.lock` together, for the packages it lands only. Unlanded entries keep showing as uncommitted working-tree changes.
- bun is the only package manager.
- The Aikido Safe Chain 48h minimum package age is never bypassed: wait for the window to pass.
- The DEPS-01 bun re-baseline is the first plan.
- Database schema changes are applied by the owner. Claude never runs `prisma migrate` or `db push`.
- Claude never pushes to `main`.

#### Release order and PRs
- **D-01:** Phase 42 ships to production in two PRs.
  - **PR A** covers DEPS-01, DEPS-02, DEPS-04 (minus the `kysely` resolution), DEPS-05 and SEC-05: bun-only, next/eslint-config-next/sharp, the resolution cleanup, Prisma, the AWS SDK and the image optimizer.
  - **PR B** covers DEPS-03: better-auth 1.7.29, zod 4.6.7, and removing the `kysely` resolution.
- **D-02:** PR A is tested on a Vercel preview, including Google sign-in. Preview and production both stay on Better Auth 1.6.x during PR A, so the Phase 41 oAuthProxy hand-off still works.
- **D-03:** PR B is tested on its preview with email/password sign-in only. Preview Google sign-in fails while preview runs 1.7 and production runs 1.6 (41 D-20).
  - Right after merge, the owner does a Google sign-in on production. Revert the PR if it fails.
  - PR B must re-verify `guardOAuthProxyCallback` against the 1.7 plugin: `/callback/:id/oauth-proxy` and hashed verification identifiers.
  - PR B must update the 1.6.x version tripwire in `src/__tests__/lib/auth-oauth-proxy.test.ts`.
  - Any `@better-auth/cli generate` schema change is migrated by the owner before merge, as in 41-08.
- **D-04:** PR A merges before PR B is opened. PR B's preview then differs from production only in Better Auth and zod.
- **D-05:** Claude merges each production PR after its checks are green and the owner says go. It uses `gh pr merge --merge --match-head-commit <sha>` (a merge commit, never squash or rebase), then watches the production deployment of the merge SHA. Same procedure as PR #27.
- **D-06:** Both PRs use dedicated phase branches cut from `milestone/v7.0-hardening` (e.g. `phase/42a-…`, `phase/42b-…`).
  - GitHub's "Automatically delete head branches" is on. A phase merge that brings `main` level with the milestone branch auto-merges and deletes `milestone/v7.0-hardening`, as happened after PR #27.
  - After each merge, check that `origin/milestone/v7.0-hardening` still exists. If it doesn't, the owner recreates it with `git merge --ff-only origin/main && git push origin milestone/v7.0-hardening`; Claude's own fast-forward was permission-denied in Phase 41.

#### Testing on shared data
- **D-07:** Previews share the production Neon database (`restless-glade-75250160`, single `production` branch) and the production R2 bucket. The PR A upload round-trip runs on the preview:
  1. Create a temporary album named `UAT – delete me`.
  2. Upload one test photo into it.
  3. Check every photo surface: dashboard grid, album grid, public photos page and album, lightbox (medium), homepage preview, and the memorial hero/media picker as owner.
  4. Delete the photo and the album through the app.
  5. Confirm cleanup with read-only SELECTs (no Photo or Collection rows left), and that R2 holds no objects under the photo's keys. Use an R2 list/head check; delete nothing outside the app.
- **D-08:** Claude drives the owner's Chrome (Claude in Chrome) for the UAT steps and gives the owner one action at a time: Google sign-ins and passwords are the owner's. The owner asked for this after finding the Phase 41 checklist hard to follow.
- **D-09:** For PR B's email sign-in check, reuse the Phase 41 test member `<owner>+uat-a`:
  1. Claude unbans it from the Members page.
  2. The owner types its password.
  3. Claude bans it again after the check.
  - Never write the owner's email or its aliases into committed files: the repo is PUBLIC.

#### Image optimizer (SEC-05)
- **D-10:** Config-only change in `next.config.ts`: set `images.unoptimized: true` and remove `remotePatterns`, `formats` and the unused `images.unsplash.com` entry.
  - Every surface already requests a pre-made derivative (`?size=thumbnail` 400px, `?size=medium` 1200px), so no component changes are planned.
  - Confirm every photo surface renders the same sizes.
  - Larger or sharper thumbnails belong to the Phase 43 upload pipeline.

#### Blocked upgrades
- **D-11:** If a target version breaks the build, lint, typecheck, tests or a page:
  1. First fix our code to work with it.
  2. If the cause is upstream, keep the last working version for that package, record the exact blocker plus a re-check note in STATE.md, and carry it to the final dependency phase.
  3. Leave that entry's target in the working-tree `package.json` uncommitted; don't overwrite the owner's target.
  - If a target is under 48h old when its plan runs, wait. Never bypass.

### Claude's Discretion
- Plan split inside each PR (one package group per plan is preferred), and the order of plans after DEPS-01.
- How to verify the R2 cleanup read-only (a list/head via the existing R2 client in a throwaway script, or an S3 API call).
- Whether `@better-auth/cli generate` is run via `bunx` and how its diff is presented for owner confirmation.

### Deferred Ideas (OUT OF SCOPE)
- **A separate preview database and storage bucket** (a Neon branch plus an R2 bucket for Vercel previews), so preview testing never touches live data. New infrastructure; candidate for a future phase or backlog.
- **Larger or sharper grid thumbnails on retina screens:** Phase 43 (upload pipeline).
- **Cleanup of the Phase 41 test data** (the banned `+uat-a` account, kept for D-09, and the unused `+uat-c` invite): the owner decides. Claude deletes nothing.
- **Turning off GitHub "Automatically delete head branches":** owner repo setting; recommended.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DEPS-01 | bun-only re-baseline: pnpm files removed, `packageManager: bun@1.3.14`, clean `bun install --frozen-lockfile`, lint/typecheck/test re-run | §Subset-install mechanism, §DEPS-01 steps. pnpm files are untracked and already gitignored. Adding `packageManager` does not touch `bun.lock`. |
| DEPS-02 | next + eslint-config-next 16.5.0, sharp 0.35.6, upload round-trip + photo surfaces verified | §Next 16.5, §sharp 0.35. No API break in `src/lib/images.ts`. next and sharp go in the same plan. |
| DEPS-03 | better-auth 1.7.29 + zod 4.6.7, schema diff migrated, sign-in verified, kysely resolution removed | §Better Auth 1.7.29 (guard rewrite, disabledPaths, runtime schema check, CLI is `auth@1.7.29`), §kysely, §zod |
| DEPS-04 | vite/postcss/@hono/node-server/defu overrides removed, postcss 8.5.34 direct, leftovers are floors with notes | §Resolutions: why each exists and when it becomes safe to remove. Ordering: after the next and Prisma plans. |
| DEPS-05 | prisma/@prisma/client/@prisma/adapter-pg 7.10.1 + @aws-sdk/client-s3 3.1185.0, client regenerated | §Prisma 7.10.1 (no migration, config unchanged), §AWS SDK (checksum defaults unchanged) |
| SEC-05 | `/_next/image` disabled via `images.unoptimized`, no remotePatterns/formats, every photo renders | §SEC-05. All 13 `<Image>` already pass `unoptimized`. Self-hosted `next start` 404s `/_next/image` under `images.unoptimized` (already true in 16.2.6, so SEC-05 does not depend on the next bump). On Vercel the outcome depends on the build path (see A1), so the preview probe is required. |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- bun is the package manager (`bun.lock` is the canonical lockfile). Never commit `pnpm-lock.yaml`.
- Commands: `npm run dev|build|test|lint`, `npx prisma generate`. In practice: `bun run lint`, `bun run typecheck`, `bun run test`.
- Prisma v7: `@prisma/adapter-pg` with a `pg` Pool (max 10, 5s timeout). Output goes to `./generated/prisma/` (gitignored). Migrations use `DIRECT_DATABASE_URL` via `prisma.config.ts`.
- Better Auth: Google OAuth plus email/password, Postgres-backed sessions, `callbackURL: "/dashboard"` on OAuth sign-in, roles `owner`/`admin`/`member`.
- Color system: zero raw Tailwind colors and no gradients, enforced by the `no-raw-colors`, `no-gradients` and `theme-globals` tests. These must stay green through the next/PostCSS bumps.
- Forms use TanStack Form + zod; never react-hook-form.
- Deploy: push to `main` → Vercel. PRs get preview builds. No Docker.
- Images go through `/api/images/[...path]` from R2 (no public bucket URL).
- Global CLAUDE.md: Supabase rules are not applicable here. Follow instructions exactly, prefer a single recommendation, and fetch official docs.
- Memory, dependency pins: `kysely` 0.28.17 (Better Auth 1.6 kysely-adapter import) and `eslint` 9.39.4. Use bun only and never bypass the Safe Chain min-age.
- Memory, execution: sequential-on-main for live DB/R2 work (no worktrees). Claude-in-Chrome cannot render a true 375px viewport.
- Memory, CI: CI needs a placeholder `DIRECT_DATABASE_URL`, and `DATABASE_URL` must stay unset.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Dependency resolution / lockfile | Build tooling (bun, local + CI) | Vercel build (`bun install`) | `bun.lock` is the single install source. CI enforces `--frozen-lockfile`. Vercel runs plain `bun install`. |
| Image derivatives (sharp) | API / Backend (`src/lib/images.ts`, upload route) | Storage (R2) | sharp runs server-side at upload only. |
| Image delivery | API / Backend (`/api/images/[...path]`) | CDN (Vercel edge cache headers) | `/_next/image` is disabled. The proxy route is the only image path. |
| `next/image` rendering | Frontend Server (SSR) + Browser | — | Global `images.unoptimized` emits `src` as-is. No srcset or optimizer URL. |
| OAuth proxy hand-off / guard | API / Backend (Better Auth handler + `hooks.before`) | Database (verification rows) | The state lives in Neon (`verification`). Binding is checked against the signed state cookie. |
| Auth schema validation | API / Backend (Better Auth 1.7 runtime check over Prisma DMMF) | Database (owner-applied migrations) | 1.7 compares the generated client data model, not the live DB. |
| Object storage I/O | API / Backend (`@aws-sdk/client-s3` → R2) | — | PutObject/GetObject/DeleteObjects only. |

## Standard Stack

### Core (Phase 42 targets, all from the owner's target manifest)
| Library | From → To | Published (UTC) | Purpose | Notes |
|---------|-----------|-----------------|---------|-------|
| next | 16.2.6 → **16.5.0** | 2026-12-02T16:09 | Framework | peer `react ^18.2 \|\| ^19`; deps pin `postcss 8.5.23`; optional `sharp ^0.35.6`; new dep `@next/safe-image-optimization 0.0.5` (vercel-labs) [VERIFIED: npm registry] |
| eslint-config-next | 16.2.6 → **16.5.0** | 2026-12-02T15:57 | Lint preset | peer `eslint >=9`, `typescript >=4.8.4 <6.1.0`; the locked TS 6.0.3 / typescript-eslint 8.61.0 / react-hooks 7.1.1 / globals 16.4.0 already satisfy it, so PR A (TS 6.0.3, eslint 9.39.4) is fine. The TS peer is **new** in 16.5.0 (16.2.6 had `typescript >=3.3.1`). Together with typescript-eslint 8.x (`typescript <6.1.0`) and eslint-plugin-react 7.37.5 (latest; peer `eslint … \|\| ^9.7`, a direct dep of this config), it **blocks the owner's later TypeScript `^7.0.2` / ESLint `10.16.0` targets** [VERIFIED: npm registry + bun.lock] |
| sharp | ^0.34.5 → **^0.35.6** | 2026-11-28T19:02 | Image processing | Node ≥20.9.0, libvips via `@img/sharp-libvips-*` 1.3.5, no install script (a missing prebuilt falls back to WebAssembly or a manual build; nothing compiles during install). linux-x64 prebuilts (`@img/sharp-linux-x64@0.35.6`, `@img/sharp-libvips-linux-x64@1.3.5`) need **glibc ≥2.28** (up from ≥2.26 in the locked libvips 1.2.4) [VERIFIED: npm registry `config.glibc`/`libc`; CITED: sharp changelog v0.35.0] |
| prisma / @prisma/client / @prisma/adapter-pg | 7.8.0 → **7.10.1** | 2026-10-15 | ORM | Node `^20.19 \|\| ^22.12 \|\| >=24`; `@prisma/dev` 0.24.17 drops hono [VERIFIED: npm registry] |
| @aws-sdk/client-s3 | 3.1057.0 → **3.1185.0** | 2026-12-04T19:46 | R2 client | Node ≥20; checksum defaults unchanged (see below) [VERIFIED: npm tarball] |
| postcss (direct) | 8.5.15 → **8.5.34** | 2026-11-27T09:27 | Tailwind v4 PostCSS | OSV: none [VERIFIED] |
| better-auth | 1.6.12 → **1.7.29** | 2026-11-28T16:30 | Auth | deps `kysely ^0.28.17 \|\| ^0.29.0`, `zod ^4.5.4`, `defu ^6.1.4`, `better-call 1.4.6` [VERIFIED: npm registry] |
| zod | ^4.4.3 → **^4.6.7** | 2026-10-12T16:29 | Validation | 4.5.0 and 4.6.0 carry flagged (⚠️) soundness/behavior changes, not only additions (see §zod); 4.6.7 is a version-only release [VERIFIED: GitHub releases] |

### Supporting / tooling
| Tool | Version | Purpose | When |
|------|---------|---------|------|
| `auth` CLI (Better Auth's renamed CLI, repo better-auth/better-auth) | **1.7.29** (pin it) | `auth check` (schema check), `auth generate --output` | PR B only. Requires Node ≥22.12 (local is 26.13.1). Don't use `@better-auth/cli`: its `latest` tag is 1.4.21 [VERIFIED: npm registry; CITED: better-auth.com 1.7 upgrade guide] |
| bun | 1.3.14 (local and CI) | Install, run | All plans [VERIFIED: `bun --version`] |

### Caret-target resolution check (what `bun install` will actually pick)
`^0.35.6` → 0.35.6, `^4.6.7` → 4.6.7, `^7.10.1` → 7.10.1. No newer aged version in those ranges exists today. Note that the `latest` dist-tag of **`prisma` is `8.0.0-rc.40`**. `^7.10.1` excludes it, but `bun update --latest` or `bun add prisma` would jump to the Prisma 8 RC. [VERIFIED: npm dist-tags]

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Re-implementing purpose-key HKDF in the guard | Dropping `guardOAuthProxyCallback` because 1.7 now enforces single use | Rejected. 1.7.29 still skips the state-cookie binding (`skipStateCookieCheck: true`), so login-CSRF protection would be lost. D-03 also requires re-verifying the guard. |
| `auth generate` writing `prisma/schema.prisma` in place | Copy `prisma/schema.prisma` to a scratch file first, run `generate --output <that copy> --yes` (the CLI merges into the file it is given), then `prisma migrate diff` between the two files | Use the scratch copy, so nothing touches the tracked schema without owner review. `--output` pointing at a **non-existent** file or a directory produces an auth-only schema, not a merge (see §Schema / CLI). |

**Installation:** never run `bun add` or `bun update`. Edit `package.json` with the exact target specifier strings (see the subset mechanism), then run `bun install`.

## Package Legitimacy Audit

slopcheck could not be installed: the environment's auto-mode classifier denied the pip install. Per protocol, every package below is therefore `[ASSUMED]` for the slopcheck column. All of them are **existing dependencies** being version-bumped. None is a new package name, apart from transitive packages pulled in by their own maintainers.

| Package | Registry | Age | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-------------|-----------|-------------|
| next | npm | 10+ yrs | github.com/vercel/next.js | [ASSUMED] | Approved (existing dep) |
| eslint-config-next | npm | 8+ yrs | github.com/vercel/next.js | [ASSUMED] | Approved (existing dep) |
| sharp | npm | 10+ yrs | github.com/lovell/sharp | [ASSUMED] | Approved (existing dep) |
| prisma, @prisma/client, @prisma/adapter-pg | npm | 5+ yrs | github.com/prisma/orm (renamed from prisma/prisma; the GitHub API redirects, and 7.10.1 manifests point at `prisma/orm.git`) | [ASSUMED] | Approved (existing deps). `prisma` has a preinstall script (`node scripts/preinstall-entry.js`) and `@prisma/engines` has a postinstall script; both already present at 7.8. **Provenance note:** `prisma@7.10.0` and `prisma@7.10.1` (the CLI, the package with the preinstall script) were published by npm user `prismabot` (sole listed maintainer) with **no** `dist.attestations`, unlike `prisma@7.8.0` and `@prisma/client`/`@prisma/adapter-pg`/`@prisma/config` 7.10.1 (published by GitHub Actions with provenance). The `integration` dist-tag `7.10.0-integration-fix-prisma-publish-token.1` suggests a publish-pipeline issue. Tarball check: `scripts/preinstall-entry.js` is byte-identical to 7.8.0 and `preinstall/index.js` is the same size (26559 bytes). Judged legitimate; record the missing provenance |
| @aws-sdk/client-s3 | npm | 5+ yrs | github.com/aws/aws-sdk-js-v3 | [ASSUMED] | Approved (existing dep) |
| postcss | npm | 10+ yrs | github.com/postcss/postcss | [ASSUMED] | Approved (already a direct dep) |
| better-auth | npm | 2+ yrs | github.com/better-auth/better-auth | [ASSUMED] | Approved (existing dep) |
| zod | npm | 6+ yrs | github.com/colinhacks/zod | [ASSUMED] | Approved (existing dep). The 4.6.6 notes disclose that malicious commits were reverted and never published; 4.6.7 is clean per OSV |
| auth (CLI, run via `bunx`) | npm | name since 2012, now better-auth maintainers | github.com/better-auth/better-auth | [ASSUMED] | Flagged: not installed into the project. Gate the first `bunx auth@1.7.29` behind a human-verify checkpoint |
| @next/safe-image-optimization (transitive of next) | npm | created 2026-10-30 | github.com/vercel-labs/next-safe-image-optimization | [ASSUMED] | Transitive only. No install scripts, platform optional deps |

**Packages removed due to slopcheck [SLOP] verdict:** none (slopcheck unavailable)
**Packages flagged as suspicious [SUS]:** none. Gate the `auth` CLI because it is a one-off tool fetch.

## Architecture Patterns

### Plan pipeline (data flow of one dependency plan)

```
owner target package.json (working tree, blob 0a08c23)
   │  (backup: committed .planning/research/v7.0-package-json-targets.diff reproduces it exactly)
   ▼
[1] save target → scratch copy + verify `git hash-object` (0a08c23 on the first plan)
   ▼
[2] build SUBSET = git show HEAD:package.json + only this plan's target entries + structural edits
   │        (packageManager / resolutions deletions)            ─────► write package.json
   ▼
[3] bun install (Safe Chain wrapped; 48h gate on direct + transitive)  ──► bun.lock + node_modules
   │        postinstall: prisma generate → generated/prisma (gitignored)
   ▼
[4] bun install --frozen-lockfile  (proves package.json ⇄ bun.lock agree, exactly as CI)
   ▼
[5] gates: bun run lint · bun run typecheck · bun run test  (+ plan-specific checks)
   │        fail → D-11: fix our code, or revert this plan's entries in SUBSET and record the blocker
   ▼
[6] git add package.json bun.lock (+ plan source files) — NEVER -A / -a; never .gitignore / CLAUDE.md
   │   git commit
   ▼
[7] OVERLAY: committed package.json + every target dependencies/devDependencies value → working tree
   ▼
[8] verify: git diff package.json shows ONLY the still-unlanded target entries
```

### Pattern 1: Subset install without losing the owner's target (answer to Q1)

**What:** each plan writes a `package.json` that equals `HEAD` plus only its own target entries, installs, commits, then re-overlays the owner's targets.

**Why it is safe:**
- `JSON.stringify(obj, null, 2) + "\n"` reproduces both `HEAD:package.json` and the target file byte for byte, so key order and formatting are preserved [VERIFIED: round-trip test this session].
- The target can always be rebuilt from the committed diff. `8c60697` is a **blob** (the pre-target `package.json`), not a commit, so `git show 8c60697:package.json` fails (exit 128). Use `git cat-file blob 8c60697 > "$SCR/package.target.json"` (or `git show 8af592f:package.json > …`; 8af592f is the last commit whose `package.json` is blob 8c60697), then `patch "$SCR/package.target.json" .planning/research/v7.0-package-json-targets.diff` [VERIFIED: both routes produce blob 0a08c23 and `cmp`-match the working tree]. `HEAD:package.json` stops working as a source once the first plan commits.
- The target keeps the same `resolutions` block as `HEAD`, so the overlay copies only `dependencies`/`devDependencies`. Structural edits (`packageManager`, removed resolutions) come from the committed file.

**`bun install --frozen-lockfile` behavior:** the current docs say "The install fails when an edit to `package.json` adds a package, removes one or changes a version. The error names the first dependency that changed." Those docs track bun latest (1.4.5 on npm). On **bun 1.3.14** (local and CI) the check compares the whole lockfile (`lockfile.eql(...)`) and fails with the generic `error: lockfile had changes, but lockfile is frozen` plus "try re-running without --frozen-lockfile…"; it does **not** name the dependency, and the docs' "edits that keep locked versions are fine" behavior is not guaranteed [VERIFIED: oven-sh/bun tag bun-v1.3.14 `src/install/PackageManager/install_with_manager.zig:772-787`]. Treat any frozen failure before the overlay as real lockfile drift. `bun install --frozen-lockfile --dry-run` checks without installing. Bun does not enable frozen mode in CI by itself [CITED: bun.com/docs/pm/cli/install]. So:
- Run frozen verification **before** the overlay (step 4). After the overlay, a local `bun install --frozen-lockfile` is expected to fail.
- **Never run a plain `bun install` while the overlay is in place.** It would try to resolve all 37 targets, including eslint 10 and TypeScript 7, and rewrite `bun.lock`.

`packageManager` does not appear in `bun.lock`, so DEPS-01's commit leaves `bun.lock` byte-identical [VERIFIED: bun.lock workspace section lists only deps/devDeps/overrides].

**`packageManager` handling:**
- Bun's docs don't mention the field [CITED: bun.com/docs/pm/cli/install].
- Vercel picks Bun 1 from `bun.lock`. It honors `packageManager` only when Corepack is enabled (`ENABLE_EXPERIMENTAL_COREPACK`) and runs a plain `bun install` [CITED: vercel.com/docs/package-managers].
- `oven-sh/setup-bun` reads `packageManager` only when no `bun-version` is given. CI pins `bun-version: 1.3.14`, which stays authoritative [CITED: github.com/oven-sh/setup-bun README].

### Pattern 2: Order inside PR A (Claude's discretion; recommended)
1. **42-01 DEPS-01**: re-baseline. Adds `packageManager` only.
2. **42-02 DEPS-02**: `next`, `eslint-config-next` 16.5.0 and `sharp ^0.35.6` in one plan, because next declares `sharp ^0.35.6` as an optional dependency.
3. **42-03 DEPS-05a**: `prisma`, `@prisma/client`, `@prisma/adapter-pg` 7.10.1. This also removes the transitive `hono` 4.12.24 (22 OSV advisories, via `@prisma/dev` 0.24.3). Verify: `grep '"hono"' bun.lock` → no match after 42-03.
4. **42-04 DEPS-05b**: `@aws-sdk/client-s3` 3.1185.0.
5. **42-05 DEPS-04**: delete the `vite`, `postcss`, `@hono/node-server` and `defu` resolutions, and land `postcss` 8.5.34. **Keep `kysely`** until PR B. It must come after 42-02 and 42-03 (see Pitfall 3).
6. **42-06 SEC-05**: the `next.config.ts` images change plus a config test. It is independent and can run any time after 42-01.
7. **42-07**: PR A. Preview UAT (D-07/D-08, Google sign-in per D-02), merge (D-05), milestone-branch check (D-06).

**PR B:**
8. **42-08 DEPS-03**: better-auth 1.7.29, zod ^4.6.7, delete the `kysely` resolution (and the now-empty `resolutions` key), guard/origins/test rewrite, `auth check` and the generate diff.
9. **42-09**: PR B. Preview email UAT (D-09), owner migration if any, merge, production Google sign-in, revert plan.

### Pattern 3: Better Auth 1.7.29 oAuthProxy: what changed (read from the published dist)
Source: `better-auth@1.7.29/dist/plugins/oauth-proxy/index.mjs`, `dist/state.mjs`, `dist/crypto/purpose.mjs` [VERIFIED: npm tarball]

| Aspect | 1.6.12 (current guard assumes) | 1.7.29 |
|---|---|---|
| Hand-off endpoint | `/oauth-proxy-callback` | `/callback/:id/oauth-proxy`. Hooks see `ctx.path === "/callback/:id/oauth-proxy"`, the route template from `endpoint.path`. Concrete URL `/api/auth/callback/google/oauth-proxy?callbackURL=…&profile=…`. The legacy `/oauth-proxy-callback` still exists, is `@deprecated`, "will be removed in the next minor release", and internally calls the completion endpoint with `params.id = "oauth-proxy"` |
| Profile / package / state-cookie encryption key | raw `opts.secret ?? secretConfig` (this app sets no `opts.secret`, so in practice the raw `secretConfig`) [VERIFIED: 1.6.12 `plugins/oauth-proxy/index.mjs:27`] | `derivePurposeKey(opts.secret ?? secretConfig, purpose)` with purposes `oauth-proxy-profile`, `oauth-proxy-package`, `oauth-proxy-state`. HKDF-SHA256, salt `better-auth:oauth-encryption:v1`, info `better-auth:<purpose>:v1`, 32 bytes, hex. `derivePurposeKey` is **not** exported publicly |
| State verification identifier | `state` | `auth-state:${state}` via `getAuthStateVerificationIdentifier` (exported from the `better-auth` root). Storage is **plain** by default (`verification.storeIdentifier` default `"plain"`), so the roadmap's "hashed" applies only if configured |
| Single use | swallowed "already used" | completion calls `parseGenericState(ctx, state, { skipStateCookieCheck: true })`, which deletes the verification row, so a sequential second use fails with `state_mismatch`. Consumption is **not atomic** (`findVerificationValue` then `deleteVerificationByIdentifier`, `dist/state.mjs:122/141`), so two concurrent requests could both read the row; single use is best-effort against concurrent replays. Risk stays low because the guard also requires the browser's signed `state` cookie |
| Browser binding (signed `state` cookie == payload.state) | skipped | **still skipped**. This is the gap the guard must keep closing |
| Provider check | none | the new path rejects when `params.id !== payload.account.providerId` (`provider_mismatch`) |
| Error redirect (invite-gate `databaseHooks` APIError) | `?error=INVITE_REQUIRED`: `handleOAuthUserInfo` caught the APIError and returned `{ error: e.message }`, which the callback redirected with no description (`oauth2/link-account.mjs` ~106) | `?error=INVITE_REQUIRED&error_description=INVITE_REQUIRED`: 1.7 rethrows APIErrors from `handleOAuthUserInfo` (`if (isAPIError(e)) throw e`, `link-account.mjs` 159/217/349), and both the proxy completion (`index.mjs:141`) and core `callback.mjs:121/164` redirect with `(e.body.code, e.body.message)`. The redirect helper's semantics did not change: 1.6.12's `redirectOnError` already set `error_description` whenever a description was passed |
| Mixed versions | — | "Mixed versions cannot exchange proxy state packages or provider profiles"; "Upgrade all participants together"; in-flight flows must restart [CITED: better-auth.com/docs/plugins/oauth-proxy] |

**`disabledPaths` matching:** 1.7.29 compares the normalized literal request path (`disabledPaths.includes(normalizedPath)`), so templates don't match. Production must list `"/callback/google/oauth-proxy"` literally [VERIFIED: dist/api/index.mjs:169-171].

### Pattern 4: Better Auth 1.7 runtime schema validation
Since 1.7.3, "schema validation during initialization by default, including in production, and rejected authentication requests on detected mismatches" [CITED: GitHub release v1.7.3]. For Prisma, `@better-auth/prisma-adapter` reads `prisma._runtimeDataModel` (present on our generated client) and diffs it against `getExpectedSchema(options)`. It can report:
- missing tables
- missing columns
- required columns without a default that Better Auth never writes

**But with this app's generated client only the first two can fire.** `introspectPrismaDataModel` sets `nullable: field.isRequired !== true` and `hasDefault: field.hasDefaultValue === true || …`, and its own comment says "a compact model reports missing tables and columns but never a required column". This app's Prisma 7 client is compact: `generated/prisma/internal/class.ts` `config.runtimeDataModel` carries only `name`/`kind`/`type` per field (no `isRequired`/`hasDefaultValue`), so every column counts as nullable [VERIFIED: @better-auth/prisma-adapter@1.7.29 dist + local generated client (7.8 generator; re-check after 42-03)]. So `auth check` exit 0 does **not** prove there are no extra NOT NULL columns. Today the auth models (`User`, `Session`, `Account`, `Verification`) have none: every required column is a core field Better Auth writes or has a default, so the conclusion holds.

The comparison is in memory, with no DB query. `prisma/schema.prisma` already has every core and admin-plugin field. The 1.7.29 core tables and admin schema are field-identical to 1.6.12 (only index metadata was added), so the check should pass. Confirm with `bunx auth@1.7.29 check --config src/lib/auth.ts`, which runs the same registered check (`context.explicitSchemaCheck`). Exit codes: **0 = pass, 1 = `SCHEMA_MISMATCH`, 2 = could not run** (bad directory, config failed to load, no config found, adapter has no schema check, or any other error) [VERIFIED: auth@1.7.29 `checkSchemaAction`]. Treat 2 as inconclusive, never as a pass (this matters for A5).

### Anti-Patterns to Avoid
- **`git add -A` / `git commit -a`**: the working tree also carries the owner's uncommitted `.gitignore` and `CLAUDE.md` edits and the target `package.json`. Stage explicit paths only.
- **`bun update --latest`** (suggested in an old memory note): rewrites `package.json` specifiers and would jump `prisma` to the `8.0.0-rc.40` `latest` tag.
- **Running Phase 42 in worktrees**: the target `package.json` and `.env.local` exist only on the main tree.
- **Removing the `kysely` resolution in PR A**: Better Auth 1.6.12's kysely-adapter sqlite dialect chunks (`node-sqlite-dialect.mjs`, `bun-sqlite-dialect-*.mjs`, `d1-sqlite-dialect-*.mjs`) import `DEFAULT_MIGRATION_LOCK_TABLE`/`DEFAULT_MIGRATION_TABLE` from `kysely`, and kysely 0.29's root has no such runtime export (`index.d.ts` types them as `KyselyTypeError<"import from 'kysely/migration' instead">`). Those chunks load only through dynamic `import()` inside the adapter, so the failure is a missing ESM export in the sqlite dialect chunks; a bundler or runtime error is likely, but "the build breaks" was not reproduced. Keep the pin until PR B either way.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| State verification identifier | `` `auth-state:${state}` `` string literal | `getAuthStateVerificationIdentifier` from `better-auth` | Follows upstream if the prefix changes |
| Symmetric decrypt of the proxy profile | custom AES | `symmetricDecrypt` from `better-auth/crypto` | Same envelope parsing and key-version handling as the plugin |
| Purpose-key derivation | any custom KDF | Node `crypto.hkdfSync('sha256', …)` with the plugin's exact salt/info, plus a **parity test** against `node_modules/better-auth/dist/crypto/purpose.mjs` | `derivePurposeKey` is not exported. HKDF is the standard primitive; the parity test trips if upstream changes parameters |
| Schema drift detection | custom DMMF diff | `bunx auth@1.7.29 check` + copy `prisma/schema.prisma` to `<scratch>/schema.prisma`, then `auth generate --output <scratch>/schema.prisma --yes` + `bunx prisma migrate diff --from-schema … --to-schema … --script` | Upstream's own checker, and Prisma's own diff. The generator reads and writes the `--output` file, so it must be a copy of the real schema |
| R2 cleanup verification | AWS CLI install | inline `bun -e` with `@aws-sdk/client-s3` `ListObjectsV2Command` / `HeadObjectCommand` and `normalizeR2Endpoint` | Already a dependency. Read-only |
| Package-manager version enforcement | custom script | CI's pinned `oven-sh/setup-bun` `bun-version: 1.3.14` | Already in place |

## Runtime State Inventory

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | Neon `verification` rows. 1.6 stored OAuth state under the raw `state`; 1.7.29 looks up `auth-state:<state>`. Rows are short-lived (10 min) and only in-flight sign-ins at cutover are affected. `session.token` lookup is unchanged (plain token, same cookie name `better-auth.session_token`), so existing sessions survive PR B [VERIFIED: 1.7.29 internal-adapter/cookies]. Phase 42 changes no Photo/Collection data. The UAT album/photo is created and deleted through the app (D-07). | None (no data migration). Owner signs in again only if an in-flight flow fails at cutover. |
| Live service config | Vercel project: install = auto `bun install` (Bun 1 from `bun.lock`), env vars unchanged; `ENABLE_EXPERIMENTAL_COREPACK` must **not** be set, or `packageManager: bun@…` would route through Corepack [CITED: Vercel docs]. Google OAuth console: unchanged, since only the production callback is registered and 1.7 keeps that model [CITED: oauth-proxy docs]. GitHub "auto-delete head branches" is on (D-06). | Check the PR A preview build log for "bun install" and the Bun version. No Google Console change. |
| OS-registered state | None. No launchd/cron/pm2 for this app; deploy is Vercel only. | None |
| Secrets/env vars | `BETTER_AUTH_SECRET` unchanged. 1.7 derives purpose keys from it via HKDF, so no rotation is needed. The optional oAuthProxy `secret` option (a dedicated proxy secret) is not adopted; it only matters for cookie state storage (GHSA-r4xp), and this app uses database state. | None |
| Build artifacts | `node_modules/` (stale pnpm layout, ignores `resolutions.kysely`), `.next/` (pnpm-era build cache), `generated/prisma/` (regenerated by `postinstall`, gitignored), `tsconfig.tsbuildinfo` (incremental cache), untracked `pnpm-lock.yaml` / `pnpm-workspace.yaml` (already gitignored). | DEPS-01: `rm -rf node_modules .next pnpm-lock.yaml pnpm-workspace.yaml`. Optionally delete `tsconfig.tsbuildinfo`. `bun install --frozen-lockfile` regenerates the client. |

## Common Pitfalls

### Pitfall 1: The 1.7 guard silently stops guarding
**What goes wrong:** `guardOAuthProxyCallback` returns early because `ctx.path` is now `/callback/:id/oauth-proxy`. Decryption with the raw secret fails, which falls through by design. `findVerificationValue(state)` misses the `auth-state:` prefix. Tests that keep calling `/oauth-proxy-callback` still pass through the deprecated endpoint.
**How to avoid:** match `ctx.path === "/callback/:id/oauth-proxy"`, decrypt with the `oauth-proxy-profile` derived key, and look up `getAuthStateVerificationIdentifier(state)`. Add `"/oauth-proxy-callback"` to `disabledPaths` in **every** environment, so the deprecated route can't bypass the guard. Rewrite the tests to call `/api/auth/callback/google/oauth-proxy`.
**Warning signs:** the login-CSRF test ("another user's fresh profile in a browser with its own pending sign-in") passes without the guard.

### Pitfall 2: Production serves the new hand-off endpoint
**What goes wrong:** `disabledPaths: ["/oauth-proxy-callback"]` no longer covers the 1.7 completion route. Production and previews share the database, so production could consume a preview's pending state.
**How to avoid:** set production `disabledPaths` to `["/oauth-proxy-callback", "/callback/google/oauth-proxy"]` (literal path) and update `auth-origins.test.ts`.

### Pitfall 3: Resolution cleanup before the next and Prisma bumps
**What goes wrong:** removing the `postcss` override while next is 16.2.6 lets next's exact `postcss 8.4.31` back in (GHSA-6g55, -fxqj, -qx2v, -r28c). Removing `@hono/node-server` while Prisma is 7.8.0 lets `@prisma/dev`'s exact `@hono/node-server 1.19.11` back in (4 advisories: GHSA-92pp, -frvp, -jpvv, -rmxm; the current 1.19.13 override has 3) [VERIFIED: bun.lock + OSV].
**How to avoid:** the resolution plan runs after 42-02 and 42-03. Afterwards `postcss` resolves to 8.5.34 (direct, tailwind, vite) plus next's nested 8.5.23, and no `hono` or `@hono/node-server` remain.

### Pitfall 4: Accidentally losing or committing the owner's target manifest
**What goes wrong:** a branch switch refuses because of the dirty `package.json` and someone runs `git checkout -- package.json`, or a commit stages the overlay.
**How to avoid:**
- Before any checkout, copy the target to the scratchpad and check `git hash-object` against the expected target content.
- Rebuild from the committed diff if the scratchpad was wiped.
- After every commit, check that `git diff --name-only --cached` is empty and that `git diff package.json` lists only unlanded keys.

### Pitfall 5: The Better Auth 1.7 runtime schema check takes auth down
**What goes wrong:** a stale generated client or a schema mismatch makes every auth request throw `SCHEMA_MISMATCH`.
**How to avoid:** run `bunx auth@1.7.29 check --config src/lib/auth.ts` locally in PR B (exit 0 only counts as a pass; exit 2 is inconclusive), then do a preview email sign-in (D-09) before merge. `postinstall` regenerates the client on Vercel.

### Pitfall 6: 1.7 error redirects carry `error_description`
**What goes wrong:** tests that assert an exact `location` of `/login?error=INVITE_REQUIRED` fail, because 1.7 rethrows the invite gate's `databaseHooks` APIError from `handleOAuthUserInfo` and redirects with `error_description=INVITE_REQUIRED` added (see Pattern 3).
**How to avoid:** assert on the parsed `URL(...).searchParams.get('error')`. The pages already read only `?error=` and map it through `AUTH_COPY`, so the UI is unaffected.

### Pitfall 7: `next dev` writes `AGENTS.md`
**What goes wrong:** since 16.3, `next dev` creates or updates a managed block in `AGENTS.md` by default (`agentRules`; disable with `agentRules: false`). Since 16.4, `experimental.agentUpgrade` (default `'security'`) adds an upgrade block in dev **and** runs an upgrade nudge in the background during `next build`, including Vercel builds (`dist/build/index.js:568-583`); `experimental.agentUpgrade: false` turns off both. Only `AGENTS.md` is written [CITED: nextjs.org/blog/next-16-3, /next-16-4, nextjs.org/docs/app/guides/ai-agents; VERIFIED: next 16.5.0 `start-server.js:463-464`, `config-shared.js:196`, `build/index.js`]. A stray `AGENTS.md` then appears in `git status`.
**How to avoid:** don't commit it. Ask the owner whether to set `agentRules: false` and `experimental.agentUpgrade: false` (see Open Questions). UAT runs on previews, so local `next dev` is optional anyway.

### Pitfall 8: Preview deployment protection
**What goes wrong:** curl probes of the preview get 401 (Vercel SSO), as in Phase 41.
**How to avoid:** run `/_next/image` and API probes as `fetch()` from the owner's authenticated Chrome tab (Claude in Chrome).

## Code Examples

### Subset and overlay (node, run from the repo root; no repo files added)
```bash
SCR=/private/tmp/claude-501/s/<session>/scratchpad    # executor's own scratchpad
# [1] save + verify the target (first plan: must print 0a08c23…)
cp package.json "$SCR/package.target.json" && git hash-object "$SCR/package.target.json"
# Recovery if the scratchpad is wiped:
#   git cat-file blob 8c60697 > "$SCR/package.target.json" && \
#   (8c60697 is a blob; or: git show 8af592f:package.json > "$SCR/package.target.json")
#   patch "$SCR/package.target.json" .planning/research/v7.0-package-json-targets.diff

# [2] SUBSET = HEAD + named target entries (+ optional structural edits)
git show HEAD:package.json > "$SCR/package.head.json"
node -e '
const fs=require("fs");const [head,target,...keys]=process.argv.slice(1);
const h=JSON.parse(fs.readFileSync(head,"utf8")), t=JSON.parse(fs.readFileSync(target,"utf8"));
for (const k of keys) for (const s of ["dependencies","devDependencies"])
  if (t[s] && k in t[s]) { (h[s] ??= {})[k]=t[s][k]; }
// structural edits for this plan go here, e.g. (42-05):
// for (const r of ["vite","postcss","@hono/node-server","defu"]) delete h.resolutions[r];
fs.writeFileSync("package.json", JSON.stringify(h,null,2)+"\n");
' "$SCR/package.head.json" "$SCR/package.target.json" next eslint-config-next sharp

# [3]-[5]
bun install && bun install --frozen-lockfile && bun run lint && bun run typecheck && bun run test
# [6]
git add package.json bun.lock && git commit -m "…"
# [7] OVERLAY: committed file + all target dep values
git show HEAD:package.json > "$SCR/package.head.json"
node -e '
const fs=require("fs");const [head,target]=process.argv.slice(1);
const h=JSON.parse(fs.readFileSync(head,"utf8")), t=JSON.parse(fs.readFileSync(target,"utf8"));
for (const s of ["dependencies","devDependencies"]) for (const [k,v] of Object.entries(t[s]??{})) (h[s] ??= {})[k]=v;
fs.writeFileSync("package.json", JSON.stringify(h,null,2)+"\n");
' "$SCR/package.head.json" "$SCR/package.target.json"
# [8]
git diff package.json   # only the unlanded target entries
```
**DEPS-01 (42-01):** the subset sets only `packageManager`. Insert it right after `"private": true` to keep a conventional key order.

**D-11 blocked entry:** leave the entry out of the subset. The overlay puts the target back into the working tree automatically.

### Guard adapted to 1.7.29 (sketch; source of the constants: `better-auth@1.7.29/dist/crypto/purpose.mjs`)
```ts
import { hkdfSync } from "node:crypto";
import { getAuthStateVerificationIdentifier } from "better-auth";
import { symmetricDecrypt, type SymmetricDecryptOptions } from "better-auth/crypto";

type Key = SymmetricDecryptOptions["key"]; // string | { keys: Map<number,string>; currentVersion: number; legacySecret?: string }
const derive = (secret: string, purpose: string) =>
  Buffer.from(hkdfSync("sha256", secret, "better-auth:oauth-encryption:v1", `better-auth:${purpose}:v1`, 32)).toString("hex");
export function deriveProxyKey(secret: Key, purpose: "oauth-proxy-profile" | "oauth-proxy-package" | "oauth-proxy-state"): Key {
  if (typeof secret === "string") return derive(secret, purpose);
  return {
    keys: new Map([...secret.keys].map(([v, s]) => [v, derive(s, purpose)])),
    currentVersion: secret.currentVersion,
    ...(secret.legacySecret && { legacySecret: derive(secret.legacySecret, purpose) }),
  } as Key;
}

export const OAUTH_PROXY_COMPLETION_ROUTE = "/callback/:id/oauth-proxy"; // hook ctx.path (route template)
// in guardOAuthProxyCallback:
//   if (ctx.path !== OAUTH_PROXY_COMPLETION_ROUTE) return;
//   payload = JSON.parse(await symmetricDecrypt({ key: deriveProxyKey(ctx.context.secretConfig, "oauth-proxy-profile"), data: profile }))
//   pending = await ctx.context.internalAdapter.findVerificationValue(getAuthStateVerificationIdentifier(state))
//   (signed "state" cookie comparison unchanged: createAuthCookie("state") + getSignedCookie)
```
Parity tripwire (test): `const up = await import(pathToFileURL(path.resolve("node_modules/better-auth/dist/crypto/purpose.mjs")).href)`, then assert `deriveProxyKey(s, p)` deep-equals `up.derivePurposeKey(s, p)` for a string secret and for a `SecretConfig`. Also update the version tripwire to `/^1\.7\./`.

### auth-origins for 1.7.29
```ts
export const LEGACY_OAUTH_PROXY_CALLBACK_PATH = "/oauth-proxy-callback";        // deprecated in 1.7.3
export const OAUTH_PROXY_COMPLETION_PATHS = ["/callback/google/oauth-proxy"];  // literal; disabledPaths does not match templates
// disabledPaths: isProduction
//   ? [LEGACY_OAUTH_PROXY_CALLBACK_PATH, ...OAUTH_PROXY_COMPLETION_PATHS]
//   : [LEGACY_OAUTH_PROXY_CALLBACK_PATH]
```

### SEC-05 next.config.ts
```ts
images: {
  // /_next/image is never used: every <Image> loads a pre-made R2 derivative
  // through /api/images. Disabling the optimizer removes its attack surface.
  unoptimized: true,
},
```
next-server 404s `/_next/image` when `images.unoptimized` is set (`if (imagesConfig.loader !== 'default' || imagesConfig.unoptimized) render404`) [VERIFIED: next@16.5.0 dist/server/next-server.js:189-192; the same check is already in 16.2.6 at :198]. That is the **self-hosted** `next start` path only, so SEC-05 does not depend on the next bump. On Vercel, `/_next/image` is answered by the platform optimizer from the build output's `images` config, not by next-server (the 16.5 blog says `imgOptSafeMode` "may be ignored in production if your deployment platform provides its own image optimization service, such as on Vercel"). Whether the platform optimizer is off depends on the build path (see A1), so the preview probe is required. Keep the per-component `unoptimized` props (harmless, explicit).

**Fallback if the preview probe still returns an image:** also set `images.localPatterns: []` and no `remotePatterns`, then re-probe. Not verified that Vercel treats an empty `localPatterns` list as deny-all; check on the preview. The SEC-05 config unit test must allow this shape (`{ unoptimized: true }` optionally plus `localPatterns: []`).

### Read-only R2 cleanup check (D-07; inline, nothing committed)
```bash
PHOTO_ID=<id> ALBUM_ID=<collectionId> bun --env-file=.env.local -e '
import { S3Client, ListObjectsV2Command, HeadObjectCommand } from "@aws-sdk/client-s3";
import { normalizeR2Endpoint } from "./src/lib/images";
const b=process.env.R2_BUCKET!, s3=new S3Client({ region:"auto", endpoint:normalizeR2Endpoint(process.env.R2_ENDPOINT!, b),
  credentials:{ accessKeyId:process.env.R2_ACCESS_KEY_ID!, secretAccessKey:process.env.R2_SECRET_ACCESS_KEY! } });
const id=process.env.PHOTO_ID!;
const d=await s3.send(new ListObjectsV2Command({ Bucket:b, Prefix:`derived/${id}` }));
console.log("derived keys:", d.KeyCount);
try { await s3.send(new HeadObjectCommand({ Bucket:b, Key:`originals/${process.env.ALBUM_ID}/${id}.webp` })); console.log("original: PRESENT"); }
catch (e) { console.log("original:", (e as {name?:string}).name); } // expect NotFound
'
```
The original key layout is `originals/{albumId}/{photoId}.webp` (`src/lib/images.ts`). The upload route decides which `albumId` is used, so confirm the actual `originalPath` in the Photo row before deletion with a read-only SELECT.

## Component-Level Findings

### Next 16.2.6 → 16.5.0 (16.3, 16.4, 16.5 posts read)
- **No breaking changes** are listed in 16.3, 16.4 or 16.5 for App Router, Server Actions, `proxy.ts`, `cacheComponents` or `next/image` [CITED: nextjs.org/blog/next-16-3, next-16-4, next-16-5].
- Every `next.config.ts` key in use is valid in the 16.5 schema:
  - `experimental.serverActions.bodySizeLimit`
  - `experimental.turbopackFileSystemCacheForDev` (already default `true` in 16.2.6, so redundant before and after the bump)
  - `cacheComponents`
  - `transpilePackages`
  - `reactStrictMode`
  - `poweredByHeader`
  - `images` (`remotePatterns`, `formats`)
  - `async redirects()`

  [VERIFIED: next@16.5.0 config-schema.js/config-shared.js]
- The App Router already runs Next's vendored React 19.3 canary (16.2.6: `19.3.0-canary-3f0b9e61-20260317`; 16.5.0: `19.3.0-canary-89d7b2b4-20261123`). Keeping `react` 19.2.6 matches next's peer `^19.0.0` [VERIFIED: tarballs].
- 16.3 made Turbopack disk caching for `next build` the default (`turbopackFileSystemCacheForBuild`: `false` in 16.2.6 → `true` in 16.5.0). 16.5 turns Turbopack GC on by default. Neither needs config.
- `experimental.imgOptSafeMode` (16.5) is irrelevant once the optimizer is disabled.

### sharp 0.34.5 → 0.35.6
- Breaking changes in 0.35.0:
  - Node ≥20.9.0
  - install script removed
  - `limitInputChannels` defaults to 5
  - removed `failOnError` and `metadata().paletteBitDepth`
  - `format.jp2k` → `jp2`
  - lossy AVIF tuning

  [CITED: sharp.pixelplumbing.com/changelog/v0.35.0]
- `src/lib/images.ts` uses only `rotate()`, `resize(w, null, { withoutEnlargement: true })`, `webp({ quality })`, `toBuffer()` and `metadata()` (`width`, `height`, `exif`). None of them changed. Phone photos have 3–4 channels, under the new limit of 5.
- 0.35.6 is not breaking, but it does contain behavior changes alongside the leak/validation fixes, e.g. #4660 (stats/metadata could resolve instead of reject, so they can now reject), #4652 (16-bit P3 input converted to sRGB for 8-bit output), #4630 (`null` no longer treated as an object during validation), #4621 (HEVC defaults to SSIM tuning), #4633, #4643 [CITED: sharp.pixelplumbing.com/changelog/v0.35.6]. None breaks the calls in `src/lib/images.ts`: `resize(w, null, …)` is still accepted because `is.defined` treats `null` as absent (sharp 0.35.6 `dist/is.cjs:10`, `dist/resize.cjs:276-284`). `extractExifDate` wraps `metadata()` in try/catch; the post-resize `metadata()` call (images.ts ~141) is not wrapped, but it reads a buffer sharp itself just produced. The real-binary check via `verify:roundtrip` and the preview upload stays the deciding test.
- `images.test.ts` mocks sharp, so only `verify:roundtrip` and preview UAT exercise the real binary.

### Prisma 7.8 → 7.10.1
- 7.9:
  - CLI completions
  - agent-safety checkpoint for destructive commands (now also `db push --accept-data-loss`)
  - adapter-pg/neon fix for a connection leak when an interactive transaction times out (`maxWait`)
- 7.9.1: fixes a transitive advisory via `@prisma/dev` (prisma issue #29780; "does not actually affect" the CLI, upgrade recommended)
- 7.10:
  - optional `prisma7.config.*` lookup; existing `prisma.config.ts` "continue[s] to work without migration or additional warnings"
  - Studio hardening
  - the agent-safety checkpoint now also covers **interactive** `prisma db push` data-loss confirmations, not only `--accept-data-loss` (#29793)
  - `@prisma/adapter-pg` now preserves database constraint names in `P2002` errors (#29587). No impact: `src/` has no `P2002`/`meta.target` handling, and the Better Auth prisma adapter checks only `P2025`
  - `moduleFormat` inference for the `prisma-client` generator changed under `module: node16/nodenext` (#29712). No impact: tsconfig uses `module: "esnext"`
  - `prisma generate` may offer a one-time agent-skills install prompt (#29690): skipped in CI, containers, Git hooks, npm lifecycle scripts (so `postinstall` skips it) and with `--no-hints`; 30s timeout; never fails generation. A local interactive `bunx prisma generate` may show it once
- 7.10.1:
  - nested `$transaction` options fix
  - `P3025` shadow-DB guard
  - dependency advisories

  [CITED: GitHub releases prisma/orm (formerly prisma/prisma) 7.9.0, 7.9.1, 7.10.0, 7.10.1]
- The `@prisma/adapter-pg` options surface (`onPoolError`, `onConnectionError`, …) is identical [VERIFIED: d.ts diff].
- **No migration**: `schema.prisma` is unchanged. Proof: `git diff --stat prisma/` is empty, `bunx prisma validate` passes, and `bun run typecheck` passes on the regenerated client.
- `effect` 3.20.0 (GHSA-7589, ReDoS) stays pinned exactly by `@prisma/config` 7.10.1. This is the already-accepted DEP-08 residual; record it in STATE.md.

### @aws-sdk/client-s3 3.1057 → 3.1185
- Changelog entries in range are additive (GetPart, Object Lock, annotations, replication) [CITED: aws-sdk-js-v3 client-s3 CHANGELOG].
- Internals were consolidated (`middleware-flexible-checksums` → `@aws-sdk/checksums`).
- Defaults are unchanged: `requestChecksumCalculation`/`responseChecksumValidation` `WHEN_SUPPORTED`, default algorithm `CRC32`. This is the same R2-compatible behavior production runs today [VERIFIED: checksums@3.1002.8 dist + installed 3.1057 middleware]. No client config change is needed.

### Resolutions (DEPS-04)
| Override | Why it exists | Pulled by | After the upgrades | Safe to remove |
|---|---|---|---|---|
| `vite: 8.0.16` | old floor | `vitest` 4.1.7 (`^6\|\|^7\|\|^8`), `@vitejs/plugin-react` (peer `^8`) | resolves `vite` 8.4.1 (OSV clean; ≤8.1.5 vulnerable) | Yes (42-05). Gate: `bun run test` |
| `postcss: 8.5.15` | old pin | next (exact), `@tailwindcss/postcss ^8.5.10`, vite `^8.5.15` | 8.5.34 direct/deduped + next's nested 8.5.23 (OSV clean) | Yes, **after 42-02** |
| `@hono/node-server: 1.19.13` | old floor | `@prisma/dev` 0.24.3 (exact 1.19.11) | gone with `@prisma/dev` 0.24.17 | Yes, **after 42-03** |
| `defu: 6.1.7` | old floor (6.1.4 GHSA-737v) | better-auth `^6.1.4`, c12/rc9 `^6.1.6` | resolves 6.1.7 (latest) | Yes |
| `kysely: 0.28.17` | 1.6.12 kysely-adapter imports `DEFAULT_MIGRATION_LOCK_TABLE` from `kysely` (dropped from the 0.29 root) | better-auth / `@better-auth/kysely-adapter` `^0.28.17 \|\| ^0.29.0` | 1.7.29 defines the constants locally. `kysely` 0.29.9 exports every symbol 1.7.29 imports | **PR B only**. Until then record "temporary exact pin; remove with better-auth 1.7.29" in STATE.md |

After PR B no override remains. Delete the `resolutions` key and let the `overrides` block disappear from `bun.lock`.

### zod 4.4.3 → 4.6.7
These minor releases add API (`z.compile`, `.validate()`, `.properties()`, …), but 4.5.0 and 4.6.0 also carry flagged (⚠️) behavior changes, i.e. soundness fixes where "a schema that relied on the old behavior may now reject input it used to accept":
- 4.5.0: `z.iso.datetime()` requires seconds; `.min()/.max()/.length()` count code points; record-key/intersection changes; `__proto__` always stripped; stricter ipv6/ulid/httpUrl formats.
- 4.6.0: error maps run lazily on first read of `error`; `z.emoji()` rejects component-only strings; numeric enum options drop reverse mappings; base64 patterns; the email pattern string changed (accept/reject unchanged); JSON Schema check folding; metadata getters.

4.6.6 fixes size-bound checks and lists no breaking changes; 4.6.7 is version-only [CITED: GitHub releases colinhacks/zod]. In this app zod is used only in `src/lib/schemas.ts` and `src/lib/form-utils.tsx` (type imports): `z.object`, `z.string().trim().min(1)`, `z.email()`, `z.enum([...strings])`, `.optional()`. None is affected, so the practical risk stays low.

better-auth 1.7.29 lists `zod ^4.5.4` as a regular **dependency** (not a peer); 1.6.12 lists `^4.3.6`. With root zod at 4.4.3, bun would install a nested ^4.5.4 copy for better-auth, and zod 4.6.7 also satisfies 1.6.12's range. Pairing zod with better-auth in PR B is therefore a D-01 choice (one deduped zod; PR B differs from production only in auth and zod), not a technical requirement. `@tanstack/zod-form-adapter` peers zod ^3 (warning only; DEP-05 is a later phase).

### Better Auth 1.7 items NOT affecting this app (checked)
- Account `issuer` column: only for installs that ran 1.7.0–1.7.2.
- Generic OAuth, SAML, SCIM, MCP, OIDC provider, Stripe, two-factor, magic link and Expo changes: plugins not used.
- `advanced.backgroundTasks.handler`: unset, so `runInBackgroundOrAwait` awaits inline. No used plugin calls `runInBackground`.
- `cookieCache` binding: the app doesn't use the cookie cache.
- Admin plugin: same 15 `/admin/*` endpoints and the same schema. Since 1.7.15 the ban check also runs outside endpoints (stricter, good). `guardAuthPaths` (`/admin/` prefix) is unaffected.
- `databaseHooks` ctx: now `tryGetCurrentAuthEndpointContext()`, the same endpoint context the invite gate reads (`getCookie`, `request`, `headers`).
- oAuthProxy `resolveCurrentURL`: 1.7.29 uses the request URL only if `ctx.context.isTrustedOrigin(origin)`; otherwise it falls back to `VERCEL_URL`/`baseURL` (1.6.12 used the request URL unconditionally). No impact: production pins `currentURL`, and previews trust both `VERCEL_BRANCH_URL` and `VERCEL_URL` (`src/lib/auth-origins.ts`).

[VERIFIED: 1.7.29 dist; CITED: 1.7 upgrade guide]

### Better Auth 1.7 pre-merge checks (PR B)
- **Duplicate account keys** (1.7 upgrade guide, "Before you upgrade"): "Check for duplicate (providerId, accountId) pairs before upgrading, including from 1.6"; 1.7 rejects account lookups when more than one row matches the key. This app's `Account` model has no unique constraint on `(providerId, accountId)` (only `@@index([userId])`), so the database does not prevent duplicates. Add an **owner-run, read-only** query to the PR B pre-merge checklist and expect zero rows:
  ```sql
  SELECT "providerId", "accountId", count(*) FROM account GROUP BY 1, 2 HAVING count(*) > 1;
  ```
  Resolve any rows (owner) before merging.
- Device-authorization changes in the guide don't apply (plugin not used).

**Schema / CLI:**
- For existing fields the 1.7.29 CLI Prisma generator `continue`s. It adds only missing fields and indexes, and core tables have no table-level indexes.
- `--output` is both the file the generator **reads** and the file it **writes** (`generatePrismaSchema`: `filePath = file || "./prisma/schema.prisma"`, `schemaPrismaExist = existsSync(...)`). If that file doesn't exist, it starts from `getNewPrisma()` (a blank generator/datasource stub) and adds only the Better Auth models; if `--output` is a directory, a default `schema.prisma` name is appended, which is also new. Either way the result is auth-only (no Photo/Collection/InviteToken models, no generator `output`), and a diff against `prisma/schema.prisma` would show every app table dropped [VERIFIED: auth@1.7.29 `dist/index.mjs` `generatePrismaSchema`, `resolveSchemaOutputPath`, `generateAction`].
- Since 1.7.19 the CLI exits 2 before a prompt when no TTY is attached (or `CI` is set) unless `--yes` is passed (`requireInteractive`).
- Procedure:
  1. `cp prisma/schema.prisma "$SCR/schema.prisma"`
  2. `bunx auth@1.7.29 generate --config src/lib/auth.ts --output "$SCR/schema.prisma" --yes`. The CLI merges into the copy: expect "Your schema is already up to date." or a rewrite of the copy.
  3. `bunx prisma migrate diff --from-schema prisma/schema.prisma --to-schema "$SCR/schema.prisma" --script` → empty migration. Flag names are `[ASSUMED]`; check with `--help`.
  - Alternative: run `generate` with no `--output` against the real file and inspect `git diff prisma/schema.prisma` (then restore it if the owner doesn't want the rewrite).

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `@better-auth/cli generate` | `auth` CLI (`npx auth generate`, `auth check`, `auth upgrade`) | Better Auth 1.7 | D-03's "@better-auth/cli" means `bunx auth@1.7.29` |
| `/oauth-proxy-callback` | `/callback/:id/oauth-proxy` | 1.7.3 (legacy removed "next minor") | Guard, `disabledPaths` and tests change |
| Raw-secret proxy encryption | HKDF purpose keys | 1.7.7 (GHSA-r4xp fix) | 1.6 and 1.7 deployments can't interoperate (D-03) |
| `middleware.ts` | `proxy.ts` | Next 16.0 | Already adopted (`src/proxy.ts`) |
| Per-component `unoptimized` | Global `images.unoptimized` | — | SEC-05 |

**Deprecated/outdated:** `@better-auth/cli` (latest 1.4.21) for 1.7 projects; `experimental.turbopackFileSystemCacheForDev` (already on by default in 16.2.6, still accepted).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | On Vercel, `images.unoptimized: true` also turns off the platform optimizer for `/_next/image`. **This depends on the build path.** The legacy `@vercel/next` builder (35.0.1 `dist/index.js:17082`) emits an `images` config only when `loader === "default"` and `unoptimized !== true`, so the claim holds there. The Next.js Vercel adapter (used when `NEXT_ENABLE_ADAPTER === "1"` and next ≥ 16.2.0-canary.28; `@vercel/next` sets `NEXT_ADAPTER_PATH`, which next 16.5 reads as `adapterPath`) always emits the `images` block from `getImagesConfig` (`dist/adapter/index.js:9570-9595`, used at :11332) and never checks `unoptimized`/`loader`. With next 16.5 defaults (`localPatterns: undefined`, `remotePatterns: []`, `qualities: [75]`) the platform optimizer would then stay live for every local path. Vercel sets the adapter flag on its side and is reported to be rolling it out | SEC-05 | Optimizer surface still live on Vercel. The preview probe `fetch('/_next/image?url=%2Fapi%2Fimages%2F<id>%3Fsize%3Dthumbnail&w=640&q=75')` from Chrome is **required**, not optional, and must not return an image. If it does, apply the fallback in §SEC-05 (`images.localPatterns: []`, no `remotePatterns`; deny-all behavior unverified) and re-probe. |
| A2 | `ENABLE_EXPERIMENTAL_COREPACK` is not set on the Vercel project | Runtime State | `packageManager: bun@1.3.14` could break the Vercel install. The PR A preview build log reveals it. |
| A3 | ~~The Vercel project Node version is ≥20.19 (Prisma) / ≥20.9 (sharp, next)~~ **Effectively settled:** Vercel currently offers only Node 22.x, 24.x and 26.x (26.x default) [CITED: vercel.com/docs/functions/runtimes/node-js/node-js-versions]; the repo has no `engines`, `.nvmrc` or `vercel.json`, so the dashboard setting applies, and every offered version meets the floors. Remaining runtime assumption: the Vercel build/runtime image provides glibc ≥2.28 for the sharp 0.35.6 linux-x64 prebuilts (expected for current images; not checked in this session) | Env | Build log `node -v` is optional confirmation. The PR A preview upload round-trip is the check for the glibc requirement as well as Node. |
| A4 | `bunx prisma migrate diff --from-schema/--to-schema --script` flag names in Prisma 7.10.1 | Code Examples | Wrong command. Run `--help` first. |
| A5 | `auth check` / `auth generate` load `src/lib/auth.ts` (tsconfig `@/` paths via get-tsconfig + jiti) without a DB connection | PR B | CLI errors (`auth check` exit 2 = could not load/run, which is inconclusive, not a pass). Fallback: `--config` path plus a temporary env, or rely on the preview email sign-in. |
| A6 | `bun audit --audit-level=high` exists in bun 1.3.14 | Validation | Use plain `bun audit` and read the output. |
| A7 | Safe Chain wraps `bunx`/`bun -e` transparently for non-install use | Code Examples | Minor. Run the command without the wrapper's flags. |
| A8 | Package legitimacy (slopcheck not run) | Legitimacy Audit | All are existing official deps. Gate only the `auth` CLI fetch. |

## Open Questions (RESOLVED)

1. **Disable Next 16.5's `AGENTS.md` writer?**
   - Known: `next dev` writes a managed `AGENTS.md` block by default (since 16.3). `agentRules: false` disables it (and removes an existing block). `experimental.agentUpgrade` (since 16.4, default `'security'`) adds an upgrade block in dev and also runs an upgrade nudge during `next build`, including Vercel builds; `experimental.agentUpgrade: false` disables both.
   - Unclear: whether the owner wants `AGENTS.md` at all. `CLAUDE.md` is now gitignored in their working tree.
   - Recommendation: ask the owner in the SEC-05/next plan. If yes, add `agentRules: false` in the same `next.config.ts` change.
   - RESOLVED: D-12. Both are turned off in `next.config.ts` in the next/sharp plan (42-02): `agentRules: false` and `experimental.agentUpgrade: false`.
2. **Should previews also disable the deprecated `/oauth-proxy-callback`?**
   - Recommendation: yes. 1.7.29's sign-in hook never generates it, and disabling it removes a guard-bypass surface. It is low risk because previews and production run the same version after PR B.
   - RESOLVED: D-13. `/oauth-proxy-callback` is disabled on every environment in PR B (42-09); production also lists `/callback/google/oauth-proxy` literally in `disabledPaths`.
3. **Run `bun run verify:roundtrip` in PR A?**
   - It exercises the real sharp 0.35 binary and the new AWS SDK against **production R2**: it writes three random-UUID keys and deletes them.
   - Recommendation: run it as an owner-approved step before the preview UAT. It is a fast local signal. The preview upload round-trip (D-07) remains authoritative.
   - RESOLVED: D-14. It runs in PR A as an owner-approved step before the preview UAT (42-07 Tasks 2-3); the D-07 preview upload remains authoritative.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| bun | all plans | ✓ | 1.3.14 (Safe Chain shell wrapper) | — |
| node | auth CLI (≥22.12), scripts | ✓ | 26.13.1 | — |
| npm (registry reads only) | publish-date checks | ✓ | 11.20.0 (Safe Chain wrapped) | — |
| git / gh | branches, PRs, merges (D-05/06) | ✓ | 2.56.1 / 2.106.0 | — |
| vercel CLI | build-log inspection | ✓ | 54.4.1 (needs `--scope hudson-dev`) | `gh api …/commits/<sha>/status` |
| psql / Neon MCP | read-only SELECTs (D-07) | ✓ | libpq psql | Neon MCP `run_sql` (read-only) |
| `.env.local` | postinstall `prisma generate`, R2/DB checks | ✓ (main tree only) | — | none in worktrees, so run sequentially on main |
| Claude in Chrome | preview UAT (D-08) | per session | — | owner manual steps |
| slopcheck | legitimacy gate | ✗ (install denied) | — | packages tagged [ASSUMED] |

**Missing dependencies with no fallback:** none.
**Missing dependencies with fallback:** slopcheck (see Package Legitimacy Audit).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.7 + happy-dom + Testing Library + MSW (42 test files) |
| Config file | `vitest.config.ts` (`src/**/*.test.{ts,tsx}`, setup `src/__tests__/setup.ts`) |
| Quick run command | `bun run test src/__tests__/lib/<file>.test.ts` |
| Full suite command | `bun run lint && bun run typecheck && bun run test` (same as CI) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DEPS-01 | pnpm files gone; `packageManager` is `bun@1.3.14`; lockfile in sync | smoke | `test ! -e pnpm-lock.yaml && test ! -e pnpm-workspace.yaml && node -p "require('./package.json').packageManager" && bun install --frozen-lockfile` | n/a (shell) |
| DEPS-01 | manifest hygiene stays true | unit | `bun run test src/__tests__/lib/package-hygiene.test.ts` (asserts `packageManager === "bun@1.3.14"`, no `pnpm-*` files at root) | ❌ Wave 0 |
| DEPS-02 | installed versions | smoke | `node -p "['next','eslint-config-next','sharp'].map(p=>p+'@'+require('./node_modules/'+p+'/package.json').version).join(' ')"` → 16.5.0 / 16.5.0 / 0.35.6 | n/a |
| DEPS-02 | sharp pipeline + R2 PutObject/GetObject/DeleteObjects | integration (live R2, owner-approved) | `bun run verify:roundtrip` | ✅ `scripts/round-trip-verify.ts` |
| DEPS-02 | upload round-trip + 7 photo surfaces | manual-only (preview UAT, D-07/D-08) | Claude in Chrome: DOM + `fetch()` status/content-type + console sweep; R2 list/head + read-only SELECTs | — |
| DEPS-03 | guard works on `/callback/:id/oauth-proxy` (binding, single use, CSRF, provider mismatch); production 404s both hand-off paths; tripwire `^1\.7\.` | unit/integration (memoryAdapter) | `bun run test src/__tests__/lib/auth-oauth-proxy.test.ts src/__tests__/lib/auth-origins.test.ts src/__tests__/lib/auth-integration.test.ts src/__tests__/lib/auth-hooks.test.ts` | ✅ (rewrite for 1.7) |
| DEPS-03 | purpose-key parity with upstream | unit | in `auth-oauth-proxy.test.ts` (deep import of `dist/crypto/purpose.mjs`) | ❌ Wave 0 (add) |
| DEPS-03 | Prisma data model satisfies 1.7 runtime schema check (missing tables/columns only; the compact client can't flag extra NOT NULL columns) | smoke | `bunx auth@1.7.29 check --config src/lib/auth.ts` (exit 0 = pass; 1 = mismatch; 2 = inconclusive) | n/a |
| DEPS-03 | no schema migration | smoke | `cp prisma/schema.prisma $SCR/schema.prisma && bunx auth@1.7.29 generate --config src/lib/auth.ts --output $SCR/schema.prisma --yes`, then `bunx prisma migrate diff --from-schema prisma/schema.prisma --to-schema $SCR/schema.prisma --script` → empty | n/a |
| DEPS-03 | no duplicate `(providerId, accountId)` account keys (1.7 upgrade guide) | manual-only (owner, read-only SELECT) | `SELECT "providerId", "accountId", count(*) FROM account GROUP BY 1, 2 HAVING count(*) > 1;` → 0 rows | — |
| DEPS-03 | email sign-in on preview; Google on production after merge | manual-only (D-03, D-09) | Chrome + owner password / Google | — |
| DEPS-04 | no `resolutions` (after PR B); none in PR A except `kysely`; `postcss` 8.5.34 direct | unit | `package-hygiene.test.ts`: `resolutions` is absent or only `{kysely:"0.28.17"}` in PR A; `dependencies.postcss === "8.5.34"` | ❌ Wave 0 |
| DEPS-04 | advisories closed | smoke | `bun audit` (expect none for vite/postcss/@hono/node-server/defu/kysely/next/sharp/better-auth/zod; `effect` residual noted) + hono check: after 42-03, no `"hono"` package entry and no `@hono/node-server` package entry, but `grep -c '"hono"\|"@hono/node-server"' bun.lock` still → 1 (the top-level `overrides` block mirrors `resolutions` and keeps `"@hono/node-server": "1.19.13"`); → 0 only after 42-05 removes the resolution | n/a |
| DEPS-05 | Prisma 7.10.1 client regenerated; no migration | smoke | `node -p "require('./node_modules/@prisma/client/package.json').version"`; `bunx prisma validate`; `bun run typecheck`; `git diff --stat HEAD~1 -- prisma/` empty | n/a |
| DEPS-05 | images lib unchanged behavior | unit | `bun run test src/__tests__/lib/images.test.ts src/__tests__/api/images-auth.test.ts src/__tests__/prod-readiness.test.ts` | ✅ |
| SEC-05 | `images` config is `{ unoptimized: true }`, optionally plus `localPatterns: []` (A1 fallback); no remotePatterns/formats | unit | `bun run test src/__tests__/lib/next-config.test.ts` (import `next.config.ts` default export) | ❌ Wave 0 |
| SEC-05 | `/_next/image` disabled on preview; all surfaces render | manual-only (preview; **required**, see A1) | Chrome `fetch('/_next/image?url=%2Fapi%2Fimages%2F<id>%3Fsize%3Dthumbnail&w=640&q=75')` → not an image (expect 404) + visual sweep. If it returns an image, apply the §SEC-05 fallback and re-probe | — |

### Sampling Rate
- **Per task commit:** the plan-specific quick tests, plus `bun install --frozen-lockfile` before every commit that touches `package.json`.
- **Per plan (before commit):** full `bun run lint && bun run typecheck && bun run test`.
- **Per PR:** CI green and a Vercel preview build green (check the `Vercel` commit status via `gh api`), then the preview UAT.
- **Phase gate:** both PRs merged, the production deployment of each merge SHA is `success`, the production Google sign-in passes (PR B), and the milestone branch exists.

### Wave 0 Gaps
- [ ] `src/__tests__/lib/package-hygiene.test.ts`: `packageManager`, no pnpm files, the `resolutions` policy, `postcss` direct version (DEPS-01/04).
- [ ] `src/__tests__/lib/next-config.test.ts`: `images.unoptimized === true`, no `remotePatterns`/`formats`; allow an optional `localPatterns: []` (A1 fallback) (SEC-05).
- [ ] `auth-oauth-proxy.test.ts` rewrite for 1.7 (PR B): new path, derived keys, `auth-state:` identifiers, `error_description`, provider-mismatch case, purpose-key parity, tripwire `^1\.7\.`.
- [ ] `auth-origins.test.ts`: production `disabledPaths` include `/callback/google/oauth-proxy`; previews disable the legacy path.

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Better Auth 1.7.29 (closes all five OSV advisories on 1.6.12: GHSA-r4xp, -965c, -86j7, -qq9h and GHSA-q84f-53jg-9ppm (device login approval; device-authorization plugin not used); none reachable today) |
| V3 Session Management | yes | Signed `state` cookie binding on the OAuth proxy hand-off (guard); unchanged session token storage |
| V4 Access Control | yes | `/admin/*` blocked (`guardAuthPaths`); production `disabledPaths` for both hand-off routes |
| V5 Input Validation | yes | zod 4.6.7 (GHSA-mrhx memory exhaustion fixed); sharp 0.35.6 input limits (`limitInputChannels`) |
| V6 Cryptography | yes | Better Auth `symmetricDecrypt` + standard HKDF (`node:crypto.hkdfSync`). No custom ciphers |
| V10 Malicious Code / V14 Config (dependencies) | yes | bun-only lockfile, Safe Chain 48h gate, resolutions removed, `bun audit` |
| V12 Files / SSRF | yes | `/_next/image` optimizer disabled (no remote fetch / AVIF decode surface) |

### Known Threat Patterns for this stack
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Login CSRF / profile replay via the OAuth proxy hand-off | Spoofing | Guard: payload state == signed state cookie, pending verification row; 1.7 single-use consumption (sequential replays only; read-then-delete, not atomic) |
| Production consuming a preview's pending state (shared DB) | Elevation | `disabledPaths` on production for `/oauth-proxy-callback` and `/callback/google/oauth-proxy` |
| Image optimizer SSRF / decoder RCE (Next advisories) | Tampering / EoP | `images.unoptimized: true` (404) |
| Malicious upload decoding (libvips/libheif) | EoP | sharp 0.35.6 |
| Supply-chain (fresh malicious versions) | Tampering | Aikido Safe Chain 48h; exact versions committed in `bun.lock`; frozen install in CI |
| Server Action DoS (GHSA-m99w: 16.x <16.2.11; GHSA-p3m5: 16.x <16.4.1) / Server Function endpoint disclosure (GHSA-955p: 16.x <16.2.11). Current 16.2.6 is affected by all three | DoS / Info disclosure | next 16.5.0 |

## Sources

### Primary (HIGH confidence)
- npm registry (`npm view … time/dependencies/peerDependencies/dist-tags`), via the Safe Chain wrapper: publish dates and dependency graphs for every target.
- Published tarballs read in the scratchpad: `better-auth@1.7.29`, `@better-auth/core@1.7.29`, `@better-auth/prisma-adapter@1.7.29`, `@better-auth/kysely-adapter@1.7.29`, `@better-auth/memory-adapter@1.7.29`, `auth@1.7.29`, `next@16.5.0`, `@aws-sdk/client-s3@3.1185.0`, `@aws-sdk/checksums@3.1002.8`, `@prisma/adapter-pg@7.10.1`, `kysely@0.29.9`. The local `node_modules` has 1.6.12, next 16.2.6, etc.
- api.osv.dev: advisory status for target and removed versions.
- Repo: `bun.lock`, `package.json` (HEAD blob 8c60697, target blob 0a08c23), `src/lib/auth*.ts`, `src/lib/images.ts`, `next.config.ts`, `prisma/schema.prisma`, `.github/workflows/ci.yml`, tests.

### Secondary (MEDIUM-HIGH, official docs)
- https://www.better-auth.com/docs/guides/1-7-upgrade-guide
- https://www.better-auth.com/docs/plugins/oauth-proxy (upgrading existing deployments)
- GitHub releases: better-auth v1.7.0–v1.7.30, prisma 7.9.0/7.10.0/7.10.1, colinhacks/zod v4.5.0–v4.6.7
- https://nextjs.org/blog/next-16-3, /next-16-4, /next-16-5; https://nextjs.org/docs/app/guides/ai-agents
- https://sharp.pixelplumbing.com/changelog/v0.35.0/, /v0.35.6/
- https://raw.githubusercontent.com/aws/aws-sdk-js-v3/main/clients/client-s3/CHANGELOG.md
- https://bun.com/docs/pm/cli/install; https://vercel.com/docs/package-managers; https://github.com/oven-sh/setup-bun

### Tertiary (LOW)
- Vercel image-optimization billing/behavior search results: did not explicitly confirm the platform behavior with global `unoptimized` (A1). Verify on the preview.

## Metadata

**Confidence breakdown:**
- Standard stack and dates: HIGH. Registry-verified; every target is over 48h old as of 2026-12-08.
- Better Auth 1.7 coupling: HIGH. Read from the 1.7.29 dist; the guard sketch still needs implementation and tests.
- Next/sharp/Prisma/AWS changes: HIGH. Official release notes plus dist inspection.
- Vercel-side behavior (Corepack, `/_next/image` 404 on the platform): MEDIUM. Docs plus the preview check.

**Research date:** 2026-12-08
**Valid until:** 2026-12-22 (fast-moving: better-auth 1.7.30+ and Prisma 8 RCs are being published; the targets themselves are pinned)

## Fact-check notes

Fact-check pass of 29 items. Each was re-checked against primary sources before editing: published dists (auth@1.7.29, better-auth@1.7.29, @better-auth/prisma-adapter@1.7.29, @vercel/next@35.0.1, next@16.5.0, sharp@0.35.6, kysely@0.29.9), the local 1.6.12/16.2.6 install, bun tag `bun-v1.3.14` source, api.osv.dev, the npm registry, GitHub releases (zod, prisma/orm, better-auth), the Better Auth 1.7 upgrade guide, nextjs.org blog posts 16.3/16.4/16.5, the sharp v0.35.6 changelog, and Vercel's Node.js versions doc.

**Applied (29; items 16 and 29 only in part):**
1. `auth generate --output`: the CLI reads and writes the `--output` file, so a non-existent or directory target gives an auth-only schema. The procedure is now copy → generate `--yes` into the copy → `migrate diff` (Alternatives, Don't Hand-Roll, Schema / CLI, Validation map). Added the non-TTY exit 2 (1.7.19 release notes).
2. Runtime schema check: with this app's compact generated client it detects only missing tables and columns. `auth check` exit 0 does not rule out extra NOT NULL columns; the auth models have none today (Pattern 4, Validation map).
3. Error redirect: the change comes from 1.7 rethrowing APIErrors from `handleOAuthUserInfo`. `redirectOnError` already supported `error_description` in 1.6.12 (Pattern 3, Pitfall 6).
4. 1.6.12 proxy key is `opts.secret ?? secretConfig` (Pattern 3).
5. zod 4.5.0/4.6.0 carry ⚠️ behavior changes; the app's zod usage is unaffected (Standard Stack, §zod).
6. zod is a regular dependency of better-auth, not a peer. Pairing it with PR B is a D-01 choice, not a requirement (§zod).
7. Better Auth 1.6.12 has five advisories; added GHSA-q84f (device authorization, plugin not used) (Security table).
8. Added the upgrade guide's duplicate `(providerId, accountId)` check as an owner-run read-only pre-merge step. The Account model has no unique constraint on that pair. Noted the 1.7.29 `resolveCurrentURL` trusted-origin change (no impact) (new §Better Auth 1.7 pre-merge checks, Validation map, Summary).
9. State consumption is read-then-delete, not atomic. Single use is best-effort against concurrent replays (Pattern 3, threat table).
10. `auth check` exit codes: 0 pass, 1 mismatch, 2 inconclusive (Pattern 4, Pitfall 5, A5, Validation map).
11. kysely: reworded from "build breaks" to "missing ESM export in dynamically imported sqlite dialect chunks; bundler or runtime error likely, not reproduced". Keeping the pin until PR B is unchanged (Anti-Patterns).
12. A1: Vercel behavior depends on the build path. The legacy builder drops `images` when `unoptimized` is set; the Next.js adapter path always emits it. The preview probe is now required, with a `localPatterns: []` fallback (unverified as deny-all), and the unit test allows that shape (A1, §SEC-05, Validation map, Wave 0).
13. next-server's `/_next/image` 404 under `unoptimized` is self-hosted only and already present in 16.2.6. SEC-05 does not depend on the bump (Phase Requirements, §SEC-05).
14. Server Action advisories: GHSA-m99w and GHSA-955p are fixed in 16.2.11, GHSA-p3m5 in 16.4.1. The "≤16.4.4" boundary was wrong (threat table).
15. Advisory inventory now includes next 16.2.6 (25) and sharp 0.34.5 (3). DEPS-02 is a security upgrade (Summary).
16. sharp 0.35.6 contains behavior changes (#4660, #4652, #4630, #4621, …), none breaking for `images.ts`. Rejected detail: the changelog page shows no "[behaviour]" markers, so that wording was not carried over; the entries themselves were (§sharp).
17. sharp 0.35.6 linux-x64 prebuilts need glibc ≥2.28 (was ≥2.26) (Standard Stack, A3).
18. A3: Vercel offers only Node 22/24/26, so the Node floors are met; A3 is effectively settled. The glibc requirement is noted as the remaining runtime assumption.
19. eslint-config-next 16.5.0's new `typescript <6.1.0` peer, plus typescript-eslint 8.x and eslint-plugin-react 7.37.5 (latest), blocks the owner's later TS 7 / ESLint 10 targets (Standard Stack).
20. Pitfall 7: the AGENTS.md block dates from 16.3 and `agentUpgrade` from 16.4. `agentUpgrade` also nudges during `next build` (Pitfall 7, Open Question 1).
21. `turbopackFileSystemCacheForDev` was already default true in 16.2.6. The 16.3 change is `turbopackFileSystemCacheForBuild` (Component findings, State of the Art).
22. Added `images` and `redirects` to the valid next.config keys.
23. Recovery: `8c60697` is a blob. Use `git cat-file blob 8c60697` or `git show 8af592f:package.json`, then `patch`. Both re-verified to produce 0a08c23 (Pattern 1, Code Examples).
24. bun 1.3.14 frozen-lockfile errors are generic, compare the whole lockfile and do not name the dependency (Pattern 1).
25. @hono/node-server 1.19.11 has 4 advisories, not 3 (Summary, Pitfall 3).
26. hono 4.12.24 (22 advisories, via `@prisma/dev` only) leaves the tree with 42-03; added the 42-03 grep check (Summary, Pattern 2).
27. The bun.lock `overrides` block keeps `@hono/node-server` until 42-05, so the combined grep is 1 after 42-03 and 0 after 42-05 (Validation map).
28. Prisma repo is now github.com/prisma/orm. The `prisma` CLI 7.10.0/7.10.1 lacks npm provenance (published by `prismabot`); install scripts are equivalent to 7.8.0 (Legitimacy Audit).
29. Prisma 7.9.1/7.10.0 notes added: interactive db-push checkpoint (7.10.0), adapter-pg P2002 constraint names, `moduleFormat` inference, and the agent-skills prompt. None affects the app (§Prisma).

**Rejected (parts of items 16 and 29):**
- Item 29: the re-attribution of the db-push checkpoint to 7.10.0 was rejected. The 7.9.0 release notes say "**Extended the guard to `db push --accept-data-loss`**, which previously bypassed the checkpoint", so the original 7.9 line is correct. 7.10.0 then extended the guard to *interactive* db push confirmations. The rest of that item was applied.
- Item 16: the evidence that the changelog "marks about 12 entries as [behaviour]" was rejected. The v0.35.6 changelog page has no such markers. The behavior-change entries themselves are real and were applied.

Nothing else was rejected. Two parts were applied without independent confirmation and are worded as such: whether Vercel actually enables the adapter path (A1), and the "minifier identifier renames only" detail of the Prisma preinstall comparison (only the byte size was re-checked).
