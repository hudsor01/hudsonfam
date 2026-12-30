---
phase: 42
slug: security-dependency-upgrades-package-hygiene
status: verified
threats_total: 46
threats_closed: 46
threats_open: 0
asvs_level: 1
created: 2026-12-20
---

# Phase 42 - Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Verified against the CURRENT tree of branch `milestone/v7.0-audit` (later phases have bumped several versions; each mitigation was re-checked against what exists now). Register: 46 unique IDs from 12 plans (42 mitigate, 4 accept, 0 transfer). `T-42-SC` repeats in plans 01, 02, 04, 05, 09 and 10 and is counted once. Closed 46, open 0.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| npm registry -> install / build / runtime | Third-party code (next, sharp, prisma, better-auth, aws-sdk, postcss) enters CI, Vercel and the server | Package tarballs, install scripts |
| Working tree / owner's uncommitted files -> git history / public repo | Owner-local manifest, CLAUDE.md, .gitignore must not leak into PRs | Source, planning docs |
| Internet -> /_next/image, Server Actions | Unauthenticated optimizer and action surfaces | URL parameters, uploads |
| App / laptop -> Cloudflare R2, Neon (shared by previews and production) | UAT and round-trips write with production credentials | Photo objects, DB rows |
| Google -> production callback -> preview oauth-proxy hand-off | Encrypted profile crosses hosts; pending OAuth state lives in the shared `verification` table | Encrypted profile, auth-state rows |
| Claude -> GitHub merge / revert, production DB | Code and schema reach production | Commits, migrations |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Evidence (current tree) | Status |
|-----------|----------|-----------|-------------|-------------------------|--------|
| T-42-SC | Tampering | npm installs (next, eslint-config-next, sharp, prisma, aws-sdk, postcss, better-auth, zod, kysely, auth CLI) | mitigate | Owner legitimacy checkpoint recorded in 42-01 SUMMARY and STATE.md (42-03 provenance note). Exact versions pinned in `bun.lock` (`next@16.5.1`, `sharp@0.35.6`, `prisma@7.10.1`, `@aws-sdk/client-s3@3.1189.0`, `better-auth@1.7.30`, `zod@4.6.7`). `.github/workflows/ci.yml:68,112` run `bun install --frozen-lockfile`. `bun audit` today: "No vulnerabilities found (checked 942 packages)". 42-10 auth CLI was a one-off pinned fetch, never added to package.json | CLOSED |
| T-42-01 | Tampering | Owner target package.json lost or committed wholesale | mitigate | Procedural; 42-VERIFICATION (SC1) confirms committed manifest is bun-only and the diff gate passed. `package-hygiene.test.ts` pins manifest policy | CLOSED |
| T-42-02 | Tampering | Stale pnpm node_modules masking resolution | mitigate | No pnpm files tracked (`git ls-files` returns none for pnpm). `package-hygiene.test.ts:36-41` asserts no `pnpm-lock.yaml` / `pnpm-workspace.yaml`. CI installs from `bun.lock` frozen | CLOSED |
| T-42-03 | Denial of Service | `packageManager` rerouting Vercel through Corepack | accept | Accepted in 42-01 plan (A2). Verification: 42-07 SUMMARY line 22, preview build log shows `bun install` and `corepack` 0 times. `package.json` `packageManager: bun@1.4.5`; CI `bun-version: 1.4.5` (ci.yml:53,102) | CLOSED (accepted) |
| T-42-04 | Elevation of Privilege | next 16.2.6 optimizer / Server Actions advisories | mitigate | `bun.lock:1517` `next@16.5.1` (>= 16.5.0 target); optimizer disabled (T-42-15); `bun audit` clean | CLOSED |
| T-42-05 | Elevation of Privilege | sharp 0.34.5 libvips advisories | mitigate | `bun.lock:1731` `sharp@0.35.6` with libvips 1.3.5; single sharp matching next's optional `^0.35.6`; round-trip PASS in 42-07 and preview upload UAT in 42-08 (42-VERIFICATION SC2) | CLOSED |
| T-42-06 | Information Disclosure | Next 16.5 agent features writing AGENTS.md / upgrade nudges | mitigate | `next.config.ts:111` `agentRules: false`, `:117` `agentUpgrade: false`; pinned by `next-config.test.ts:135,139` | CLOSED |
| T-42-07 | Tampering | prisma 7.10.x CLI without npm provenance | mitigate | Owner approval in 42-01; provenance gap recorded in STATE.md line 108 for re-check on next Prisma bump (still `prisma@7.10.1`, `bun.lock:1619`, so no re-check trigger yet). Risk is residual-but-recorded, which is what the plan declared | CLOSED |
| T-42-08 | Elevation of Privilege | transitive hono / @hono/node-server via @prisma/dev | mitigate | `grep hono bun.lock` returns 0 entries | CLOSED |
| T-42-09 | Tampering | Accidental schema/migration change on production DB | mitigate | `git diff 4e198d7^ HEAD -- prisma/` shows only later-phase changes (`seed-content.ts` removal and later phase migrations; no Phase 42 schema edit); 42-VERIFICATION SC3 confirms `prisma/` unchanged across Phase 42 and owner chose "No migration" in 42-10 | CLOSED |
| T-42-10 | Denial of Service | effect 3.20.0 ReDoS (GHSA-7589) via @prisma/config | accept | Accepted in 42-03 plan and STATE.md line 107. Since superseded by mitigation: `package.json` `overrides.effect = 3.22.6`, `bun.lock:973` `effect@3.22.6`, allowed exactly by `package-hygiene.test.ts:56-60` (STATE.md 48-01, D-09) | CLOSED (accepted, since mitigated) |
| T-42-11 | Denial of Service | SDK checksum default change breaking R2 | mitigate | 42-04 SUMMARY: defaults confirmed `WHEN_SUPPORTED` offline; `src/lib/images.ts:49-56` `S3Client` config unchanged (no checksum options); live round-trip PASS in 42-07/42-08. Current `@aws-sdk/client-s3@3.1189.0` | CLOSED |
| T-42-12 | Tampering | Overrides forcing vulnerable vite / postcss / hono | mitigate | `package.json` has no `resolutions`; sole override is `effect`. `bun.lock`: no hono; postcss 8.5.35 direct (plus 8.5.34 under tailwind/vite, 8.5.23 under next; no 8.4.31); `bun audit` clean | CLOSED |
| T-42-13 | Tampering | Future reintroduction of a forcing override | mitigate | `package-hygiene.test.ts:50-60` asserts no `resolutions`, overrides restricted to `effect` pinned to a patched 3.x; `:81` postcss exact pin >= 8.5.34 | CLOSED |
| T-42-14 | Elevation of Privilege | kysely 0.28.17 exact pin through PR A | accept | Accepted in 42-05 plan and STATE.md line 109 as temporary. Removed in 42-09 (STATE.md line 116); `bun.lock:1319` kysely 0.28.17 resolves unforced and `package.json` has no kysely entry | CLOSED (accepted, expired as designed) |
| T-42-15 | Elevation of Privilege | /_next/image decoder | mitigate | `next.config.ts:10-12` `images: { unoptimized: true }`; `next-config.test.ts:127,154`. Production probes in 42-VERIFICATION SC5 return 400 `INVALID_IMAGE_OPTIMIZE_REQUEST`; 42-08 platform probe showed upstream fetch refused with nothing served | CLOSED |
| T-42-16 | Information Disclosure / SSRF | remotePatterns allowing optimizer fetches | mitigate | `next.config.ts` has no `remotePatterns`/formats/domains; `next-config.test.ts:157-164` asserts no other `images` keys | CLOSED |
| T-42-17 | Denial of Service | Photos broken without optimizer | mitigate | 42-VERIFICATION SC5: all 13 `<Image>` use `/api/images/...?size=thumbnail\|medium`; 42-08 UAT checked 8 surfaces returning 200 image/webp | CLOSED |
| T-42-18 | Tampering | Owner's uncommitted files leaking into PR A | mitigate | Procedural; 42-07 SUMMARY diff gate; CLAUDE.md remains untracked (project memory); no owner-local files in phase history per 42-VERIFICATION | CLOSED |
| T-42-19 | Tampering | R2 production writes from laptop | mitigate | `scripts/round-trip-verify.ts:36` `TEST_ALBUM_ID = "test-roundtrip"`, cleanup via `DeleteObjectsCommand` (:105); owner approval checkpoint and "3 keys cleaned" in 42-07 SUMMARY | CLOSED |
| T-42-20 | Denial of Service | packageManager routing Vercel via Corepack | mitigate | 42-07 SUMMARY:22 build log has `bun install` and 0 `corepack` | CLOSED |
| T-42-21 | Elevation of Privilege | Unreviewed code reaching production | mitigate | 42-07 did not merge; 42-08 required green checks, preview UAT and owner go (42-VERIFICATION: CI green on merge SHAs) | CLOSED |
| T-42-22 | Elevation of Privilege | Vercel platform optimizer still serving /_next/image | mitigate | Preview probe in 42-08 SUMMARY (nonexistent `/api/images/x` -> 404 from upstream, nothing optimized); production probes in 42-VERIFICATION SC5 return 400 non-image for real, fake and external URLs | CLOSED |
| T-42-23 | Tampering | UAT data left in shared DB/R2 | mitigate | 42-08 SUMMARY records SELECT-only and R2 list/head cleanup confirmation; 42-07 round-trip cleaned all keys | CLOSED |
| T-42-24 | Elevation of Privilege | Merge without review or of untested code | mitigate | 42-08 SUMMARY owner "go" and `--match-head-commit`; 42-VERIFICATION notes production runs merge 3935f67 whose tree equals the tested head | CLOSED |
| T-42-25 | Denial of Service | Broken production deploy after merge | mitigate | 42-08 SUMMARY deployment watched to success; 42-VERIFICATION live production check (200 image/webp) | CLOSED |
| T-42-26 | Spoofing | Google sign-in on preview with mixed Better Auth versions | accept | Accepted in 42-08 plan (D-02): both environments on 1.6.12 during PR A. Window closed: production and preview now both on `better-auth@1.7.30` (`bun.lock:827`) | CLOSED (accepted, expired) |
| T-42-27 | Spoofing | Login CSRF / leaked hand-off URL on `/callback/:id/oauth-proxy` | mitigate | `src/lib/auth-hooks.ts:4,117-171` guard on the 1.7 route using `deriveProxyKey(..., "oauth-proxy-profile")` and the auth-state identifier; `auth-oauth-proxy.test.ts` (mutation and wrong-key cases, lines 384, 595) | CLOSED |
| T-42-28 | Elevation of Privilege | Production consuming a preview's pending state | mitigate | `src/lib/auth-origins.ts:130-132` production `disabledPaths = [LEGACY_OAUTH_PROXY_CALLBACK_PATH, ...OAUTH_PROXY_COMPLETION_PATHS]`, consumed at `src/lib/auth.ts:39`; `auth-origins.test.ts:42-52` pins the exact list | CLOSED |
| T-42-29 | Spoofing | Deprecated `/oauth-proxy-callback` bypassing guard | mitigate | `auth-origins.ts:56,132` disabled in every environment (preview branch lists the legacy path, `auth-origins.test.ts:63`); `auth-oauth-proxy.test.ts:428` preview 404 | CLOSED |
| T-42-30 | Tampering | Hand-rolled crypto drifting from upstream | mitigate | `auth-hooks.ts:4,117` uses `node:crypto` `hkdfSync` sha256; parity against better-auth's own `purpose.mjs` in `auth-oauth-proxy.test.ts`; hygiene test guards the `^1.7` line (`package-hygiene.test.ts`) | CLOSED |
| T-42-31 | Elevation of Privilege | better-auth 1.6.12 and zod advisories | mitigate | `bun.lock:827` `better-auth@1.7.30`, `bun.lock:1941` `zod@4.6.7`; kysely pin removed; `bun audit` clean | CLOSED |
| T-42-32 | Denial of Service | 1.7 runtime schema check rejecting all auth | mitigate | 42-10 SUMMARY `auth check` exit 0; 42-VERIFICATION SC3 and live Google plus sign-up sessions created on 1.7.29; no schema change required | CLOSED |
| T-42-33 | Tampering | CLI rewriting prisma/schema.prisma | mitigate | 42-10 used scratch `--output`; `prisma/` diff gate empty across Phase 42 (42-VERIFICATION SC3) | CLOSED |
| T-42-34 | Tampering | Production schema changed by Claude | mitigate | Owner decided "No migration" in 42-10; no migrate/db push by Claude (42-VERIFICATION SC3) | CLOSED |
| T-42-35 | Denial of Service / Spoofing | Duplicate (providerId, accountId) rows | mitigate | 42-10 SUMMARY SELECT-only duplicate check before merge; sign-ins verified live on 1.7.29 | CLOSED |
| T-42-36 | Elevation of Privilege | Test member left unbanned with live sessions | mitigate | 42-11 SUMMARY rows 8 and 10: re-ban confirmed by SELECT (banned true, 0 sessions) | CLOSED |
| T-42-37 | Information Disclosure | Owner email in public repo | mitigate | Email-pattern scan over every `42-*.md` in the phase dir returned 0 matches; docs use `<owner>+uat-x` placeholders | CLOSED |
| T-42-38 | Denial of Service | 1.7 schema check rejecting auth on preview | mitigate | 42-11 SUMMARY preview get-session and sign-up/sign-in sessions; 42-VERIFICATION SC3 | CLOSED |
| T-42-39 | Spoofing | `/oauth-proxy-callback` reachable on previews | mitigate | `auth-origins.ts:132` plus `auth-oauth-proxy.test.ts:428`; 42-11 preview probe 404 | CLOSED |
| T-42-40 | Tampering | Owner's uncommitted files leaking into PR B | mitigate | Procedural; 42-11 SUMMARY diff gate; manifest delta limited to better-auth, zod, kysely | CLOSED |
| T-42-41 | Denial of Service | Production Google sign-in broken by 1.7 | mitigate | 42-VERIFICATION SC3: production Google sign-in created a session after deploy; revert path unused | CLOSED |
| T-42-42 | Elevation of Privilege | Production serving an OAuth proxy hand-off | mitigate | 42-12 SUMMARY post-deploy probes: `/api/auth/oauth-proxy-callback` 404 and `/api/auth/callback/google/oauth-proxy` 404 (lines 38-39); code at `auth-origins.ts:130-132` | CLOSED |
| T-42-43 | Elevation of Privilege | Merge of untested or unapproved code | mitigate | 42-12 SUMMARY owner go, `--match-head-commit`, planning-only post-UAT commits; CI green on merge SHAs (42-VERIFICATION) | CLOSED |
| T-42-44 | Tampering | Revert touching owner's dirty tree | mitigate | Revert path never executed (no revert needed per 42-12 SUMMARY); scratch-worktree procedure not exercised, no tree damage | CLOSED |
| T-42-45 | Spoofing | 1.7 hand-off guard mis-validating preview Google sign-ins | mitigate | 42-VERIFICATION SC3: preview hand-off through production 1.7 created an owner session; guard covered by `auth-oauth-proxy.test.ts` | CLOSED |

*Status: CLOSED (verified in code, test, config or recorded execution evidence) / OPEN*
*Disposition: mitigate / accept / transfer*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-42-01 | T-42-03 | Vercel only honors `packageManager` with experimental Corepack flag; build log verified no Corepack | Plan 42-01 (D-decision), verified 42-07 | 2026-12-09 |
| AR-42-02 | T-42-10 | effect ReDoS build-time config dependency; later fixed by `overrides.effect = 3.22.6` | Plan 42-03, STATE.md; superseded 48-01 | 2026-12-09 |
| AR-42-03 | T-42-14 | kysely exact pin required by better-auth 1.6.12 adapter, temporary; removed in 42-09 | Plan 42-05, STATE.md | 2026-12-09 |
| AR-42-04 | T-42-26 | Preview and production both on 1.6.12 during PR A (D-02); expired at PR B | Plan 42-08 | 2026-12-09 |

---

## Observations (non-blocking)

- HUMAN-UAT closed the two procedural items from 42-VERIFICATION (email sign-in leg on 1.7.29, milestone branch catch-up). Nothing open.
- The prisma CLI provenance gap (T-42-07) remains recorded for re-check on the next Prisma bump.
- No `## Threat Flags` sections exist in any 42-*-SUMMARY.md, so there are no unregistered flags.
- Several mitigations are one-time operational gates (diff gates, owner approvals, UAT cleanup, post-deploy probes). Their evidence is the recorded SUMMARY/VERIFICATION results; the durable code and test guards are cited where they exist.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-20 | 46 | 46 | 0 | gsd-security-auditor (ASVS 1, block_on high) |
