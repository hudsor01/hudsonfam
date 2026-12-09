---
phase: 42
slug: security-dependency-upgrades-package-hygiene
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-08
---

# Phase 42 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source: `42-RESEARCH.md` § Validation Architecture, `42-CONTEXT.md` D-01..D-14.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.7 + happy-dom + Testing Library + MSW (existing; 42 test files) |
| **Config file** | `vitest.config.ts` (`src/**/*.test.{ts,tsx}`, setup `src/__tests__/setup.ts`) |
| **Quick run command** | `bun run test src/__tests__/lib/<file>.test.ts` (the plan-specific test files) |
| **Full suite command** | `bun run lint && bun run typecheck && bun run test` (same as CI) |
| **Lockfile gate** | `bun install --frozen-lockfile` (before every commit that touches `package.json` / `bun.lock`) |
| **Estimated runtime** | quick ~10 seconds; full ~90 seconds (estimate; record the measured value in the first plan SUMMARY) |

Script mapping (from `package.json`): `npm test` / `bun run test` → `vitest run`; `npm run lint` / `bun run lint` → `eslint`; `npm run typecheck` / `bun run typecheck` → `tsc --noEmit`. Use `bun run` for all of them (bun is the only package manager).

---

## Sampling Rate

- **After every task commit:** Run the plan-specific quick tests (see Per-Requirement map). Run `bun install --frozen-lockfile` before every commit that touches `package.json` or `bun.lock`.
- **After every plan (before its commit):** Run the full suite `bun run lint && bun run typecheck && bun run test`.
- **Per PR (A and B):** CI green, plus the Vercel preview build green (check the `Vercel` commit status via `gh api`), then the preview UAT for that PR.
- **Before `/gsd:verify-work`:** Full suite must be green.
- **Phase gate:** both PRs merged; the production deployment of each merge SHA is `success`; the production Google sign-in after PR B passes; the PR B preview Google sign-in after production runs 1.7 passes (or is recorded as a gap); `origin/milestone/v7.0-hardening` still exists (D-06).
- **Max feedback latency:** 120 seconds.

---

## Per-Requirement Verification Map

Plan IDs as planned: PR A = 42-01..42-08 (42-07 opens PR A + D-14 roundtrip; 42-08 preview UAT + merge), PR B = 42-09..42-12 (42-09 code; 42-10 schema gate; 42-11 PR B + preview email UAT; 42-12 merge + production Google sign-in) (D-01, D-04).

| Requirement | Plan | Behavior | Test Type | Automated Command | File Exists |
|-------------|------|----------|-----------|-------------------|-------------|
| DEPS-01 | 42-01 | pnpm files gone; `packageManager` is `bun@1.3.14`; lockfile in sync | smoke | `test ! -e pnpm-lock.yaml && test ! -e pnpm-workspace.yaml && node -p "require('./package.json').packageManager" && bun install --frozen-lockfile` | n/a (shell) |
| DEPS-01 | 42-01 | README dev commands are bun-only | smoke | `test "$(grep -cE '^(npm run dev\|yarn dev\|pnpm dev)$' README.md)" = "0" && grep -qx 'bun run dev' README.md` | ✅ |
| DEPS-01 | 42-01 | manifest hygiene stays true | unit | `bun run test src/__tests__/lib/package-hygiene.test.ts` (asserts `packageManager === "bun@1.3.14"`, no `pnpm-*` files at root) | ❌ W0 |
| DEPS-02 | 42-02 | installed versions are next 16.5.0 / eslint-config-next 16.5.0 / sharp 0.35.6, and the bun.lock entries equal the 42-01-approved versions (a different resolved sharp needs npm view evidence + one-line owner approval before commit, or a D-11 hold) | smoke | `node -p "['next','eslint-config-next','sharp'].map(p=>p+'@'+require('./node_modules/'+p+'/package.json').version).join(' ')"`; `grep -oE '^    "(next\|eslint-config-next\|sharp)": \["[^"]+' bun.lock \| sed 's/.*\["//'` | n/a |
| DEPS-02 | 42-02 | theme guards survive the next/PostCSS bump | unit | `bun run test src/__tests__/lib/no-raw-colors.test.ts src/__tests__/lib/no-gradients.test.ts src/__tests__/lib/theme-globals.test.ts` | ✅ |
| DEPS-02 | 42-02 | Next 16.5 agent features off (D-12): `agentRules: false`, `experimental.agentUpgrade: false` | unit | `bun run test src/__tests__/lib/next-config.test.ts` | ❌ W0 |
| DEPS-02 / DEPS-05 | 42-07 (pre-UAT, D-14) | sharp 0.35 pipeline + AWS SDK PutObject/GetObject/DeleteObjects against production R2 (3 random-UUID keys, then deleted) | integration (live R2, owner-approved) | `bun run verify:roundtrip` | ✅ `scripts/round-trip-verify.ts` |
| DEPS-05 | 42-03 | Prisma 7.10.1 client regenerated; no migration; prisma CLI === @prisma/client === @prisma/adapter-pg === 7.10.1 in node_modules and bun.lock | smoke | `grep -oE '^    "(prisma\|@prisma/client\|@prisma/adapter-pg)": \["[^"]+' bun.lock \| sed 's/.*\["//' \| LC_ALL=C sort` → exactly the three `@7.10.1` lines; `node -p "require('./node_modules/@prisma/client/package.json').version"`; `bunx prisma validate`; `bun run typecheck`; `git diff --stat HEAD~1 -- prisma/` empty | n/a |
| DEPS-05 | 42-03 | transitive `hono` gone after the Prisma bump | smoke | `grep '"hono"' bun.lock` → no `hono` package entry; `grep -c '"hono"\|"@hono/node-server"' bun.lock` → 1 (only the `overrides` mirror) until 42-05 | n/a |
| DEPS-05 | 42-03 / 42-04 | images lib behavior unchanged (Prisma + AWS SDK) | unit | `bun run test src/__tests__/lib/images.test.ts src/__tests__/api/images-auth.test.ts src/__tests__/prod-readiness.test.ts` | ✅ |
| DEPS-05 | 42-04 | `@aws-sdk/client-s3` at 3.1185.0 | smoke | `node -p "require('./node_modules/@aws-sdk/client-s3/package.json').version"` | n/a |
| DEPS-04 | 42-05 | in PR A `resolutions` is only `{ kysely: "0.28.17" }`; after PR B it is absent (or holds only recorded D-11 floors, never kysely); `dependencies.postcss === "8.5.34"` | unit | `bun run test src/__tests__/lib/package-hygiene.test.ts` | ❌ W0 |
| DEPS-04 | 42-05 / 42-09 | advisories closed | smoke | `bun audit` (none for vite/postcss/@hono/node-server/defu/kysely/next/sharp/better-auth/zod; `effect` residual noted); `grep -c '"hono"\|"@hono/node-server"' bun.lock` → 0 after 42-05 | n/a |
| SEC-05 | 42-06 | `images` is `{ unoptimized: true }` (optionally plus `localPatterns: []`, A1 fallback); no `remotePatterns` / `formats` | unit | `bun run test src/__tests__/lib/next-config.test.ts` (imports the `next.config.ts` default export) | ❌ W0 |
| DEPS-03 | 42-09 | guard works on `/callback/:id/oauth-proxy` (state-cookie binding, single use, CSRF, provider mismatch, `error_description`); production 404s both hand-off paths; tripwire `^1\.7\.` | unit/integration (memoryAdapter) | `bun run test src/__tests__/lib/auth-oauth-proxy.test.ts src/__tests__/lib/auth-origins.test.ts src/__tests__/lib/auth-integration.test.ts src/__tests__/lib/auth-hooks.test.ts` | ✅ (rewrite for 1.7) |
| DEPS-03 | 42-09 | purpose-key (HKDF) parity with upstream | unit | in `auth-oauth-proxy.test.ts` (deep import of `dist/crypto/purpose.mjs`) | ❌ W0 (add) |
| DEPS-03 | 42-09 | `/oauth-proxy-callback` disabled on every environment; production `disabledPaths` also lists `/callback/google/oauth-proxy` literally (D-13) | unit | `bun run test src/__tests__/lib/auth-origins.test.ts` | ✅ (extend) |
| DEPS-03 | 42-10 | Prisma data model satisfies the 1.7 runtime schema check | smoke | `bunx auth@1.7.29 check --config src/lib/auth.ts` (exit 0 pass; 1 mismatch; 2 inconclusive) | n/a |
| DEPS-03 | 42-10 | no schema migration needed | smoke | `cp prisma/schema.prisma $SCR/schema.prisma && bunx auth@1.7.29 generate --config src/lib/auth.ts --output $SCR/schema.prisma --yes`, then `bunx prisma migrate diff --from-schema prisma/schema.prisma --to-schema $SCR/schema.prisma --script` → empty (scratch copy only; never write `prisma/schema.prisma`) | n/a |
| DEPS-03 | 42-09 | installed versions better-auth 1.7.29 / zod 4.6.7, equal to the 42-01-approved versions in bun.lock (a different resolved zod needs npm view evidence + one-line owner approval before commit, or a D-11 hold); no `kysely` resolution | smoke + unit | `node -p "['better-auth','zod'].map(p=>p+'@'+require('./node_modules/'+p+'/package.json').version).join(' ')"`; `grep -oE '^    "(better-auth\|zod)": \["[^"]+' bun.lock \| sed 's/.*\["//'`; `bun run test src/__tests__/lib/package-hygiene.test.ts` | ❌ W0 (hygiene test) |

---

## Per-Task Verification Map

*To be completed by the planner once task IDs exist. Each task row must point to a command from the Per-Requirement map above (or a Wave 0 file).*

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 42-01-01 | 01 | 1 | all (legitimacy) | T-42-SC | owner verifies every package before any install | manual (blocking-human) | `npm view next@16.5.0 version` (evidence) | n/a | ⬜ pending |
| 42-01-02 | 01 | 1 | DEPS-01 | T-42-01, T-42-02 | bun-only manifest and README; target never committed wholesale; helper-script interface defined once (P2) | unit + smoke | `bun run test src/__tests__/lib/package-hygiene.test.ts`; `bun install --frozen-lockfile`; README grep (no npm/yarn/pnpm dev lines; `bun run dev` present) | ❌ W0 (created here) | ⬜ pending |
| 42-02-01 | 02 | 2 | DEPS-02 | T-42-04, T-42-05, T-42-SC | next/sharp advisories closed; landed versions equal the approved ones | smoke | version `node -p` check; bun.lock `sharp@0.35.6` (or recorded `Version approval:` line); full suite | n/a | ⬜ pending |
| 42-02-02 | 02 | 2 | DEPS-02 (D-12) | T-42-06 | no AGENTS.md / upgrade nudge | unit | `bun run test src/__tests__/lib/next-config.test.ts` | ❌ W0 (created here) | ⬜ pending |
| 42-03-01 | 03 | 3 | DEPS-05 | T-42-07..09 | hono removed; no migration; CLI/client/adapter all exactly 7.10.1 | smoke | node_modules versions all 7.10.1; bun.lock grep = `@prisma/adapter-pg@7.10.1 @prisma/client@7.10.1 prisma@7.10.1`; `bunx prisma validate`; `grep -c '"hono@' bun.lock` = 0 | n/a | ⬜ pending |
| 42-03-02 | 03 | 3 | DEPS-05 | T-42-10 | residual recorded | smoke | `grep -c 'effect 3.20.0' .planning/STATE.md` | ✅ | ⬜ pending |
| 42-04-01 | 04 | 4 | DEPS-05 | T-42-SC | SDK landed | smoke | `node -p` version = 3.1185.0 | n/a | ⬜ pending |
| 42-04-02 | 04 | 4 | DEPS-05 | T-42-11 | R2 checksum defaults unchanged | smoke | `bun -e` S3Client config check = WHEN_SUPPORTED | n/a | ⬜ pending |
| 42-05-01 | 05 | 5 | DEPS-04 | T-42-12 | no forcing overrides; postcss clean | smoke | hono grep = 0; postcss scan filtered to manifests whose `name` is exactly `postcss` (excludes `@tailwindcss/postcss`) → only 8.5.23/8.5.34; `bun audit` | n/a | ⬜ pending |
| 42-05-02 | 05 | 5 | DEPS-04 | T-42-13, T-42-14 | resolutions policy pinned | unit | `bun run test src/__tests__/lib/package-hygiene.test.ts` | ✅ (extend) | ⬜ pending |
| 42-06-01 | 06 | 6 | SEC-05 | T-42-15, T-42-16 | optimizer off, no remote sources | unit | `bun run test src/__tests__/lib/next-config.test.ts` | ✅ (extend) | ⬜ pending |
| 42-06-02 | 06 | 6 | SEC-05 (D-10) | T-42-17 | self-hosted /_next/image 404; derivative sources | smoke | `bunx next start -p 3100` + curl probe → 404 | n/a | ⬜ pending |
| 42-07-01 | 07 | 7 | DEPS-01..05, SEC-05 | T-42-18, T-42-20 | clean PR diff; bun install on Vercel | smoke | `gh pr checks phase/42a-security-deps`; diff gate grep = 0 | n/a | ⬜ pending |
| 42-07-02 | 07 | 7 | DEPS-02/05 (D-14) | T-42-19 | owner approval before R2 writes | manual (decision) | — | n/a | ⬜ pending |
| 42-07-03 | 07 | 7 | DEPS-02/05 (D-14) | T-42-19 | live R2 roundtrip, no leftovers | integration (live R2) | `bun run verify:roundtrip` + List/Head check | ✅ | ⬜ pending |
| 42-08-01 | 08 | 8 | DEPS-02, SEC-05 (D-02, D-07, D-10) | T-42-22, T-42-23, T-42-26 | Vercel optimizer off; photo surfaces; cleanup | manual (Claude in Chrome) | Chrome `fetch('/_next/image…')` non-image; SELECT counts 0; R2 list/head | n/a | ⬜ pending |
| 42-08-02 | 08 | 8 | SEC-05 (D-10) | T-42-22 | conditional owner decision when `localPatterns: []` does not stop the Vercel optimizer: Proxy 404 / Firewall Deny / vercel.json 404 / hold; re-probe non-image | manual (decision) + unit (option-a) | SUMMARY `SEC-05 remedy:` or `Task 2: not needed` line; option-a: `bun run test src/__tests__/lib/proxy-image-block.test.ts`; Chrome re-probe non-image | ❌ (option-a creates it) | ⬜ pending |
| 42-08-03 | 08 | 8 | all PR A (D-05) | T-42-24, T-42-25 | merge after go; prod deploy success | smoke | deployments API sha = merge SHA | n/a | ⬜ pending |
| 42-08-04 | 08 | 8 | all PR A (D-06) | — | milestone branch survives | smoke | `git ls-remote --exit-code --heads origin milestone/v7.0-hardening` | n/a | ⬜ pending |
| 42-09-01 | 09 | 9 | DEPS-03 (D-13) | T-42-28, T-42-29, T-42-31, T-42-SC | 1.7.29 landed; bun.lock better-auth/zod equal the approved 1.7.29/4.6.7 (or recorded `Version approval:`); no overrides; disabledPaths | unit + smoke | bun.lock version grep; `bun run test src/__tests__/lib/auth-origins.test.ts src/__tests__/lib/package-hygiene.test.ts` | ✅ (extend) | ⬜ pending |
| 42-09-02 | 09 | 9 | DEPS-03 (D-03) | T-42-27, T-42-30 | 1.7 hand-off tests + parity + tripwire (RED) | integration | `bun run test src/__tests__/lib/auth-oauth-proxy.test.ts` | ✅ (rewrite) | ⬜ pending |
| 42-09-03 | 09 | 9 | DEPS-03 | T-42-27 | guard GREEN + mutation proof; auth-integration/auth-hooks tests edited only when 1.7.29 behaviour forces it (`Auth test edits:` line) | integration | auth-oauth-proxy, auth-origins, auth-integration, auth-hooks, package-hygiene tests | ✅ | ⬜ pending |
| 42-10-01 | 10 | 10 | DEPS-03 | T-42-32, T-42-33 | runtime schema check passes; no schema diff | smoke | `bunx auth@1.7.29 check --config src/lib/auth.ts`; `cmp` scratch copy | n/a | ⬜ pending |
| 42-10-02 | 10 | 10 | DEPS-03 | T-42-35 | no duplicate account keys | manual (SELECT) | duplicate-key SELECT → 0 rows | n/a | ⬜ pending |
| 42-10-03 | 10 | 10 | DEPS-03 | T-42-34 | owner-applied migration only if needed | manual (owner) | `bunx prisma migrate status` (read-only) | n/a | ⬜ pending |
| 42-11-01 | 11 | 11 | DEPS-03 | T-42-40 | clean PR B diff | smoke | `gh pr checks phase/42b-better-auth-1-7`; diff gate | n/a | ⬜ pending |
| 42-11-02 | 11 | 11 | DEPS-03 (D-09, D-13) | T-42-36..39 | email sign-in on preview; test member re-banned | manual (Claude in Chrome) | SELECT banned/session counts; preview legacy-path 404 | n/a | ⬜ pending |
| 42-12-01 | 12 | 12 | DEPS-03 (D-05, D-13) | T-42-42, T-42-43 | merge; production 404 on both hand-off paths | smoke | curl production probes 404/404/200/200 | n/a | ⬜ pending |
| 42-12-02 | 12 | 12 | DEPS-03 (D-03) | T-42-41, T-42-45 | production Google sign-in, then PR B preview Google sign-in (1.7 hand-off) | manual (owner) | SELECT newest owner session (after each sign-in) | n/a | ⬜ pending |
| 42-12-03 | 12 | 12 | DEPS-03 (D-03) | T-42-44 | revert on failure without touching main tree | smoke | revert PR merged + prod deploy success (only on failure) | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `src/__tests__/lib/package-hygiene.test.ts` — `packageManager === "bun@1.3.14"`, no `pnpm-lock.yaml` / `pnpm-workspace.yaml`, the `resolutions` policy (only `kysely` in PR A; absent after PR B, or only recorded D-11 floors), `dependencies.postcss === "8.5.34"` (DEPS-01, DEPS-04, DEPS-03 kysely)
- [ ] `src/__tests__/lib/next-config.test.ts` — `images.unoptimized === true`, no `remotePatterns` / `formats`, optional `localPatterns: []` allowed (A1 fallback); `agentRules === false` and `experimental.agentUpgrade === false` (SEC-05, D-12)
- [ ] `src/__tests__/lib/auth-oauth-proxy.test.ts` — rewrite for 1.7 (PR B): new `/callback/:id/oauth-proxy` path, HKDF purpose-derived keys, `auth-state:` identifiers, `error_description`, provider-mismatch case, purpose-key parity, tripwire `^1\.7\.` (DEPS-03)
- [ ] `src/__tests__/lib/auth-origins.test.ts` — production `disabledPaths` include `/callback/google/oauth-proxy`; every environment (previews included) disables `/oauth-proxy-callback` (DEPS-03, D-13)

Framework already installed; no framework install needed.

---

## Manual-Only Verifications

All UAT is Claude-driven in the owner's Chrome (Claude in Chrome), one owner action at a time; Google sign-ins and passwords are the owner's (D-08). Previews share the production Neon database (`restless-glade-75250160`) and the production R2 bucket (D-07).

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Local sharp 0.35 + AWS SDK round-trip against production R2 | DEPS-02, DEPS-05 | Writes to live R2; needs owner approval (D-14) | Owner approves, then `bun run verify:roundtrip` before the PR A preview UAT. Expect 3 random-UUID keys written, read back and deleted. The D-07 preview round-trip remains authoritative. |
| PR A preview upload round-trip and photo surfaces | DEPS-02, DEPS-05, SEC-05 | Real upload through the deployed app against shared live DB/R2 (D-07) | On the PR A preview, signed in as owner: (1) create album `UAT – delete me`; (2) upload one test photo into it; (3) check dashboard grid, album grid, public photos page and album, lightbox (medium), homepage preview, and the memorial hero/media picker. For each, verify DOM `src` uses `/api/images/...?size=thumbnail|medium`, `fetch()` status 200 with an image content-type, same rendered sizes as before, and no console errors; (4) delete the photo and the album through the app; (5) read-only SELECTs confirm no Photo or Collection rows remain, and an R2 list/head confirms no objects under the photo's keys. Delete nothing outside the app. |
| `/_next/image` optimizer disabled on Vercel | SEC-05 | Vercel platform optimizer behavior depends on the build path (research A1); cannot be unit-tested | On the PR A preview, from Chrome: `fetch('/_next/image?url=%2Fapi%2Fimages%2F<id>%3Fsize%3Dthumbnail&w=640&q=75')` must NOT return an image (expect 404). **Required.** If it returns an image, apply the §SEC-05 fallback (`images.localPatterns: []`, no `remotePatterns`) and re-probe. If it still returns an image, the 42-08 Task 2 decision checkpoint gives the owner the remedies (Proxy 404 in `src/proxy.ts`, recommended; Vercel Firewall Deny rule; vercel.json 404 route; or hold the merge), then re-probe before the photo UAT. |
| PR A preview Google sign-in | DEPS-01..05, SEC-05 | Owner's Google account; preview and production both on Better Auth 1.6.x, so the Phase 41 oAuthProxy hand-off must still work (D-02) | Owner signs in with Google on the PR A preview; lands on `/dashboard`. |
| No duplicate `(providerId, accountId)` account keys | DEPS-03 | Owner runs read-only SQL on production (1.7 upgrade guide) | Before PR B merges: `SELECT "providerId", "accountId", count(*) FROM account GROUP BY 1, 2 HAVING count(*) > 1;` → 0 rows. |
| Owner migration for any `auth generate` schema diff | DEPS-03 | Schema changes are owner-applied; Claude never runs `prisma migrate` / `db push` | If the scratch-copy generate diff is non-empty, the owner migrates before PR B merges (as in 41-08). Expected: empty diff, no migration. |
| PR B preview email/password sign-in | DEPS-03 | Owner types the password; preview Google sign-in is expected to fail while preview is 1.7 and production is 1.6 (D-03) | Using test member `<owner>+uat-a` (D-09): (1) Claude unbans it from the Members page; (2) the owner types its password and signs in on the PR B preview; (3) Claude bans it again after the check. Never write the owner's email or its aliases into committed files. |
| Production Google sign-in after PR B merge | DEPS-03 | Owner's Google account on live production | Right after the PR B merge deploys (`success` for the merge SHA), the owner signs in with Google on production. If it fails, revert the PR (D-03). |
| PR B preview Google sign-in after production runs 1.7 | DEPS-03 (ROADMAP SC3) | Owner's Google account; exercises the rewritten 1.7 oAuthProxy hand-off (`/callback/google/oauth-proxy`, deriveProxyKey, `auth-state:` lookup), which only works once production runs 1.7 | After the production Google sign-in passes, the owner signs in with Google on the PR B preview URL; Claude confirms the preview /dashboard landing (no `error=`), get-session 200 and a new owner session row (SELECT). Failure is a STATE.md gap, not a revert. |
| Merge mechanics and milestone branch survival | all | GitHub/Vercel live state (D-05, D-06) | Claude merges only after CI + preview green and owner go: `gh pr merge --merge --match-head-commit <sha>`; watch the production deployment of the merge SHA; then confirm `origin/milestone/v7.0-hardening` still exists. If missing, the owner recreates it with `git merge --ff-only origin/main && git push origin milestone/v7.0-hardening`. |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags (`bun run test` = `vitest run`; never `test:watch`)
- [x] Feedback latency < 120s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
