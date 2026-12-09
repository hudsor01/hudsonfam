# Phase 42: Security Dependency Upgrades & Package Hygiene - Context

**Gathered:** 2026-12-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 42 delivers the following:
- The repo builds on bun only.
- The exploitable dependency advisories are closed.
- The Next.js image optimizer attack surface is removed.

Requirements: DEPS-01..05 and SEC-05. In scope:
- **Package manager:** remove the pnpm files and declare `packageManager: bun@1.3.14` (first plan).
- **Next.js and sharp:** `next` / `eslint-config-next` 16.5.0 and `sharp` 0.35.6.
- **Auth:** `better-auth` 1.7.29 and `zod` 4.6.7.
- **Resolutions:** remove the `vite`, `postcss`, `@hono/node-server`, `defu` and `kysely` resolutions, and make `postcss` 8.5.34 a direct dependency.
- **Database and storage:** `prisma` / `@prisma/client` / `@prisma/adapter-pg` 7.10.1 and `@aws-sdk/client-s3` 3.1185.0, with a regenerated client.
- **Images:** `images.unoptimized`.

Every other changed `package.json` entry belongs to the final dependency phase: react 19.3, radix-ui, tanstack table 9, vitest 5, msw 3, jest-dom 8, happy-dom 21, @types/*, eslint 10, TypeScript 7, motion/date-fns removal, and others.

</domain>

<decisions>
## Implementation Decisions

### Carried forward (locked at milestone scoping; not re-asked)
- The owner-edited `package.json` is the target manifest and is never reverted wholesale. Each plan commits `package.json` and `bun.lock` together, for the packages it lands only. Unlanded entries keep showing as uncommitted working-tree changes.
- bun is the only package manager.
- The Aikido Safe Chain 48h minimum package age is never bypassed: wait for the window to pass.
- The DEPS-01 bun re-baseline is the first plan.
- Database schema changes are applied by the owner. Claude never runs `prisma migrate` or `db push`.
- Claude never pushes to `main`.

### Release order and PRs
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

### Testing on shared data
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

### Image optimizer (SEC-05)
- **D-10:** Config-only change in `next.config.ts`: set `images.unoptimized: true` and remove `remotePatterns`, `formats` and the unused `images.unsplash.com` entry.
  - Every surface already requests a pre-made derivative (`?size=thumbnail` 400px, `?size=medium` 1200px), so no component changes are planned.
  - Confirm every photo surface renders the same sizes.
  - Larger or sharper thumbnails belong to the Phase 43 upload pipeline.

### Blocked upgrades
- **D-11:** If a target version breaks the build, lint, typecheck, tests or a page:
  1. First fix our code to work with it.
  2. If the cause is upstream, keep the last working version for that package, record the exact blocker plus a re-check note in STATE.md, and carry it to the final dependency phase.
  3. Leave that entry's target in the working-tree `package.json` uncommitted; don't overwrite the owner's target.
  - If a target is under 48h old when its plan runs, wait. Never bypass.

### Owner decisions from research (2026-12-08)
- **D-12:** Turn off Next.js 16.5's agent features in `next.config.ts`, in the next/sharp plan: `agentRules: false` (no managed `AGENTS.md`) and `experimental.agentUpgrade: false` (no upgrade nudge in dev or build).
- **D-13:** In PR B, disable the deprecated `/oauth-proxy-callback` on every environment, previews included. Production additionally lists `/callback/google/oauth-proxy` literally in `disabledPaths`, because `disabledPaths` does not match route templates.
- **D-14:** In PR A, run `bun run verify:roundtrip` against production R2 as an owner-approved step before the preview UAT. It writes 3 random-UUID keys and deletes them, and exercises sharp 0.35 plus the new AWS SDK. The D-07 preview upload round-trip remains the authoritative check.

### Claude's Discretion
- Plan split inside each PR (one package group per plan is preferred), and the order of plans after DEPS-01.
- How to verify the R2 cleanup read-only (a list/head via the existing R2 client in a throwaway script, or an S3 API call).
- Whether `@better-auth/cli generate` is run via `bunx` and how its diff is presented for owner confirmation.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope and requirements
- `.planning/ROADMAP.md` § "Phase 42: Security Dependency Upgrades & Package Hygiene": goal, success criteria, notes on the Better Auth coupling.
- `.planning/REQUIREMENTS.md`: DEPS-01..05 and SEC-05.
- `.planning/v7.0-AUDIT.md`: DEP-01 (runtime security upgrades, advisory list), DEP-02 (resolutions forcing vulnerable versions), DEP-03 (toolchain and in-range upgrades), DEP-06 (package-manager drift), SEC-10 (image optimizer).
- `.planning/research/v7.0-package-json-targets.diff`: the 37 owner target entries.
- `.planning/PROJECT.md` § v7.0: constraints (target manifest, Aikido 48h, bun only).

### Better Auth coupling (Phase 41)
- `.planning/phases/41-auth-access-lockdown/41-CONTEXT.md`: D-20 (zero-config preview auth via oAuthProxy; production `currentURL` pin; `disabledPaths`; the 1.6 → 1.7 coupling).
- `src/lib/auth-origins.ts`, `src/lib/auth.ts`, `src/lib/auth-hooks.ts` (`guardOAuthProxyCallback`, `inviteGateBefore`, `guardAuthPaths`).
- `src/__tests__/lib/auth-oauth-proxy.test.ts` (the 1.6.x version tripwire near line 511), `src/__tests__/lib/auth-integration.test.ts`, `src/__tests__/lib/auth-origins.test.ts`.
- `.planning/phases/41-auth-access-lockdown/41-09-SUMMARY.md`: the production UAT procedure and PR/merge mechanics to reuse.

### Build and config
- `package.json` (working tree = target manifest; `resolutions` block), `bun.lock`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (to remove).
- `next.config.ts` (`images` block).
- `prisma.config.ts`, `prisma/schema.prisma`, `generated/prisma/` (client output).
- `.github/workflows/ci.yml` (CI needs a placeholder `DIRECT_DATABASE_URL`; `DATABASE_URL` must stay unset), `renovate.json`.
- `CLAUDE.md` (stack, commands, color rules).

### Photo surfaces (upload round-trip and SEC-05 checks)
- `src/app/api/images/[...path]/route.ts`, `src/lib/images.ts`, `src/app/api/photos/route.ts`.
- `src/components/public/photo-grid-preview.tsx`, `album-photo-grid.tsx`, `lightbox.tsx`; `src/app/(public)/photos/page.tsx`; `src/app/(public)/richard-hudson-sr/page.tsx`.
- `src/components/dashboard/sortable-photo-grid.tsx`; `src/app/(dashboard)/dashboard/page.tsx`; `dashboard/photos/page.tsx`; `photos/upload/upload-form.tsx`; `memorial/media/photo-library-picker.tsx`.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `/api/images/[...path]` already serves R2 derivatives with `Cache-Control` and `CDN-Cache-Control`. With the optimizer off it is the only image path.
- All 10 `next/image` users pass `?size=thumbnail` or `?size=medium` sources, so `unoptimized` changes encoding only (no AVIF re-encode), not dimensions.
- The Phase 41 Chrome-driven UAT flow, the Neon SELECT audit and the `gh pr merge --match-head-commit` procedure can be reused.

### Established Patterns
- The local `node_modules` is a stale pnpm install. It ignores `resolutions.kysely` and breaks local `next build`, which DEPS-01 fixes. Vercel builds from `bun.lock`.
- Theme guards: `no-raw-colors`, `no-gradients` and `theme-globals` tests must keep passing through the next, Tailwind and PostCSS bumps.
- The Better Auth hooks are wired by path (`ctx.path` from `endpoint.path`). The 1.7 path changes must be re-checked against the hooks and tests.

### Integration Points
- `bun.lock` is the Vercel install source, and CI runs lint, typecheck and test on PRs.
- Prisma client regeneration goes to `./generated/prisma/` (not node_modules).
- R2 delete happens through the app's photo delete action. Cleanup verification is read-only.

</code_context>

<specifics>
## Specific Ideas

- The owner wants Claude to drive Chrome during UAT and hand over only the actions Claude can't perform (Google sign-in, passwords), one at a time, with plain instructions.
- The temporary UAT album is named `UAT – delete me`, so it is obvious if cleanup ever fails.

</specifics>

<deferred>
## Deferred Ideas

- **A separate preview database and storage bucket** (a Neon branch plus an R2 bucket for Vercel previews), so preview testing never touches live data. New infrastructure; candidate for a future phase or backlog.
- **Larger or sharper grid thumbnails on retina screens:** Phase 43 (upload pipeline).
- **Cleanup of the Phase 41 test data** (the banned `+uat-a` account, kept for D-09, and the unused `+uat-c` invite): the owner decides. Claude deletes nothing.
- **Turning off GitHub "Automatically delete head branches":** owner repo setting; recommended.

</deferred>

---

*Phase: 42-security-dependency-upgrades-package-hygiene*
*Context gathered: 2026-12-08*
