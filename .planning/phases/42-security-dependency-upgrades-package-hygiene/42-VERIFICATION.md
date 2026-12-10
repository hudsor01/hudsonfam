---
phase: 42-security-dependency-upgrades-package-hygiene
verified: 2026-12-09T22:30:36Z
re_verified: 2026-12-10T12:50:00Z
status: passed
score: 5/5 success criteria verified; 6/6 requirements satisfied; 57/57 plan truths verified (2 closed by HUMAN-UAT 2026-12-10)
overrides_applied: 0
human_verification:
  - test: "Email/password sign-in as an existing credential user on Better Auth 1.7.29. Owner unbans the <owner>+uat-c test member on production /dashboard/members, signs in at https://www.thehudsonfam.com/login with that email and the password typed in 42-11, then re-bans the account."
    expected: "Lands on /dashboard as member (get-session role member, one new session row). After the re-ban, reload redirects to /login and the account has 0 sessions."
    why_human: "DEPS-03 / SC3 say email sign-in is verified on a preview. 42-11 replaced the planned <owner>+uat-a sign-in with an invite sign-up of <owner>+uat-c (owner decision, uat-a password unknown). Sign-up auto-signs in, so session creation on 1.7.29 is proven, but /sign-in/email with a valid password for an existing credential account was never exercised on 1.7.29, by hand or by a test (auth-integration.test.ts covers signUpEmail only). Needs the owner's password. Production now runs the same 1.7.29 tree as the PR B preview, so production is an equivalent target. Alternative: accept the substitution with an override (see report)."
  - test: "Milestone branch catch-up (D-06, 42-12 truth). On milestone/v7.0-hardening run `git merge --no-edit origin/main && git push origin milestone/v7.0-hardening`, then confirm `git log origin/milestone/v7.0-hardening..origin/main` is empty."
    expected: "Empty output. The milestone branch contains merge commit 3935f67 plus the 6 local commits (07443bf, 5ad681f and docs)."
    why_human: "Harness denies Claude's merge (42-08 and 42-12). origin/milestone/v7.0-hardening is at 60f4d61. Its tree equals origin/main (`git diff 60f4d61 origin/main` is empty), but it does not contain 3935f67, and the 6 local commits are not pushed."
---

# Phase 42: Security Dependency Upgrades & Package Hygiene Verification Report

**Phase Goal:** The repo builds on bun only and the exploitable dependency advisories are closed, with the image optimizer attack surface removed
**Verified:** 2026-12-09T22:30:36Z
**Status:** passed (human items closed 2026-12-10, see 42-HUMAN-UAT.md)
**Re-verification:** No (initial verification)
**Code under test:** local `milestone/v7.0-hardening` HEAD 5a94de1 (committed `package.json` / `bun.lock` read via `git show HEAD:`; working-tree `bun.lock` is byte-identical to HEAD). Production runs merge 3935f67. Its tree equals 60f4d61. The 4 non-doc files changed by 07443bf and 5ad681f are not on production yet.

## Goal Achievement

The goal holds in code and on production:
- **bun only:** `packageManager: bun@1.3.14` is committed, the pnpm files are gone, CI and Vercel install with bun, and a hygiene test guards all of it.
- **Advisories:** every runtime advisory that DEPS-01..05 target is closed. `bun audit` is down from 11 to 6 findings, and all 6 sit in dev, test or CLI tooling that REQUIREMENTS.md assigns to Phases 46 and 48.
- **Image optimizer:** `/_next/image` is disabled and returns 400 non-image on production, while every photo surface still serves `/api/images` derivatives.

Two items stay open, both procedural:
- A literal email **sign-in** for an existing credential user on 1.7.29 was never observed. 42-11 verified an email **sign-up**, by the owner's choice.
- The milestone branch has not absorbed the PR B merge commit.

Neither shows a code defect, but both need the owner.

### Roadmap Success Criteria

| # | Success criterion | Status | Evidence |
|---|---|---|---|
| 1 | pnpm files gone, `packageManager` is `bun@1.3.14`, clean `bun install --frozen-lockfile` plus lint, typecheck and test pass on the real tree | VERIFIED | `git show HEAD:package.json` line 5: `"packageManager": "bun@1.3.14"`. No `pnpm-lock.yaml` or `pnpm-workspace.yaml` on disk or in `git ls-files`. `.github/workflows/ci.yml` runs `setup-bun` 1.3.14, then `bun install --frozen-lockfile`, lint, typecheck and test; CI is green on main for 9363619 and 3935f67 (`gh run list`). Local run this session: `bun run lint` exit 0 (0 warnings), `bun run typecheck` exit 0, `bun run test` 46 files / 720 tests passed. Guard: `src/__tests__/lib/package-hygiene.test.ts` (bun pin policy, pnpm absence). |
| 2 | next/eslint-config-next 16.5.0 and sharp 0.35.6 installed; upload round-trip and every photo surface work | VERIFIED | HEAD `bun.lock`: `next@16.5.0`, `eslint-config-next@16.5.0`, `sharp@0.35.6` (one sharp, matching next's optional `^0.35.6`). `node_modules` resolves the same versions. Round-trip: 42-07 `verify:roundtrip` PASS (37160 bytes, image/webp, 3 keys cleaned); 42-08 preview upload UAT across 8 surfaces, all 200 image/webp with sizes matching production, cleanup confirmed by SELECT and R2 list/head. Live production check this session: `/api/images/f63af77f-…?size=thumbnail` returns 200 image/webp (29818 bytes). |
| 3 | better-auth 1.7.29 and zod 4.6.7 installed; Google and email sign-in work on a Vercel preview; any CLI schema changes migrated with owner confirmation | UNCERTAIN (email leg) | **Installed:** HEAD `bun.lock`: `better-auth@1.7.29`, `zod@4.6.7`, `kysely@0.28.17` (unforced). **Schema:** 42-10 shows `auth check` exit 0, `generate` on a scratch copy byte-identical, owner chose "No migration", and `prisma/` is unchanged across the phase (`git diff 4e198d7^ HEAD -- prisma/` is empty). **Google:** the 42-12 preview hand-off through production 1.7 created an owner session at 22:18:12Z; production Google sign-in created one at 22:05:14Z. **Email:** 42-11 covered invite sign-up plus auto sign-in of `+uat-c` on the preview: it landed on /dashboard as member, and the ban redirected to /login. A `/sign-in/email` with a valid password for an existing account was not exercised on 1.7.29, and no test calls `signInEmail`. See Human Verification 1. |
| 4 | vite, postcss, @hono/node-server, defu and kysely overrides removed (postcss 8.5.34 direct); prisma family 7.10.1 and @aws-sdk/client-s3 3.1185.0 with a regenerated client | VERIFIED | **Manifest:** `git show HEAD:package.json` has no `resolutions` key and `"postcss": "8.5.34"` in dependencies. **Lockfile:** HEAD `bun.lock` has 0 `"overrides"`, 0 `hono` / `@hono/node-server` entries, `vite@8.4.1` (above the vulnerable <=8.1.5), `defu@6.1.7`, and postcss only at 8.5.34 plus next's nested 8.5.23. It pins `prisma@7.10.1`, `@prisma/client@7.10.1`, `@prisma/adapter-pg@7.10.1` and `@aws-sdk/client-s3@3.1185.0`. **Client:** `generated/prisma` has `"clientVersion": "7.10.1"`. |
| 5 | `/_next/image` disabled via `images.unoptimized`; every photo still renders | VERIFIED | `next.config.ts:10-12` `images: { unoptimized: true }`, with no remotePatterns, formats or unsplash entry (guarded by `next-config.test.ts` SEC-05 block). All 13 `<Image>` elements in 10 files load `/api/images/...?size=thumbnail\|medium`, a local blob preview, or `r.thumbnailUrl`, which comes from `/api/images`. Live production probes this session: `/_next/image` with a real photo URL, a fake id and an external unsplash URL each return 400 text/plain `INVALID_IMAGE_OPTIMIZE_REQUEST`. `/photos` HTML has 0 `/_next/image` references, and the derivative returns 200 image/webp. |

**Score:** 4/5 success criteria verified, 1 uncertain (needs a human).

### Requirements Coverage

| Requirement | Source Plan(s) | Description (short) | Status | Evidence |
|---|---|---|---|---|
| DEPS-01 | 42-01, 42-07, 42-08 | bun-only re-baseline | SATISFIED | SC1. README dev commands are bun-only (README.md:8-9). |
| DEPS-02 | 42-02, 42-07, 42-08 | next/eslint-config-next 16.5.0, sharp 0.35.6, upload round-trip, photo surfaces | SATISFIED | SC2. The D-12 agent features are off: `agentRules: false` and `experimental.agentUpgrade: false`, guarded by a test. No AGENTS.md exists. |
| DEPS-03 | 42-09..42-12 | better-auth 1.7.29, zod 4.6.7, schema migrated, Google + email sign-in on preview, kysely resolution removed | SATISFIED in code; email sign-in leg NEEDS HUMAN | SC3. `REQUIREMENTS.md:39,127` still shows `[ ]` / Pending, and ROADMAP shows Phase 42 at "10/12 In Progress" (stale bookkeeping, not a code gap). |
| DEPS-04 | 42-05, 42-09 | no forcing resolutions; postcss 8.5.34 direct | SATISFIED | SC4. The policy test asserts `resolutions` is undefined and postcss is an exact pin >= 8.5.34. |
| DEPS-05 | 42-03, 42-04 | prisma family 7.10.1, @aws-sdk/client-s3 3.1185.0, client regenerated | SATISFIED | SC4. `src/lib/images.ts:47` `new S3Client({ region: "auto", endpoint, credentials })` is unchanged, so the checksum defaults stay WHEN_SUPPORTED (42-04). |
| SEC-05 | 42-06, 42-08 | `/_next/image` disabled, no remotePatterns/formats, photos render | SATISFIED | SC5 |

**Orphaned requirements:** none. `REQUIREMENTS.md:125-130` maps exactly DEPS-01..05 and SEC-05 to Phase 42, and each one is claimed by at least one plan.

### Residual `bun audit` findings vs. the goal ("exploitable advisories closed")

`bun audit` (bun 1.3.14, run this session on the committed lock) reports 6 findings (3 high, 3 moderate):

| Package | Path | Runtime-reachable? | Owner | Consistent? |
|---|---|---|---|---|
| happy-dom <=21.0.3 | devDependency (test DOM) | No (vitest only) | DEPS-11 `happy-dom` 21.0.4, Phase 46 | Yes, because 21.0.4 is above the vulnerable range |
| vitest <4.1.11 | devDependency; `better-auth › vitest` | No (test runner) | DEPS-08 `vitest` 5.1.2, Phase 46; DEPS-17 audit gate, Phase 48 | Yes |
| @vitest/mocker <4.1.11 | `vitest › @vitest/mocker` | No | as vitest | Yes |
| effect <=3.22.0 | `prisma › @prisma/config › effect` (CLI/config, exact pin 3.20.0 upstream) | No. `@prisma/client` depends only on `@prisma/client-runtime-utils` | DEPS-17 (Phase 48) names this residual explicitly | Yes; recorded in STATE.md (42-03 bullet) |

The audit lists none of the packages DEPS-01..05 target (next, sharp, better-auth, zod, kysely, vite, postcss, @hono/node-server, defu, prisma runtime, aws-sdk). All 5 better-auth advisories (1 critical, 4 high) are gone. Nothing left is reachable from the production runtime, and each finding maps to a later requirement whose wording closes it. The carry-forward is consistent with the requirement wording and the REQUIREMENTS.md mapping.

### Plan must-haves (57 truths)

| Plan | Truths | Result | Notes |
|---|---|---|---|
| 42-01 | 6 | 6 VERIFIED | Commit 4e198d7 touches package.json, README.md and the hygiene test only (no bun.lock). The working-tree overlay diff has 0 packageManager, resolutions or Phase-42 package lines. The legitimacy table rests on the SUMMARY (owner reply recorded verbatim). |
| 42-02 | 4 | 4 VERIFIED | 8062bd3 contains package.json and bun.lock only. D-12 is in `next.config.ts:54-63`, tested. |
| 42-03 | 4 | 4 VERIFIED | Lock pins confirmed. `prisma/` is unchanged. hono is absent. STATE.md:86 records the effect residual. |
| 42-04 | 3 | 3 VERIFIED | Lock pin 3.1185.0. No checksum config anywhere in `src`. Tests are green. |
| 42-05 | 5 | 5 VERIFIED (superseded) | The literal "resolutions exactly `{kysely}`" was intentionally superseded by 42-09 (resolutions removed). postcss, hono, vite and audit verified above. |
| 42-06 | 4 | 4 VERIFIED | Config and test verified. The self-hosted `next start` 404 rests on the SUMMARY (no servers started here), but production returns a 400 non-image and the config is tested. |
| 42-07 | 4 | 4 VERIFIED | PR #28 MERGED. The PR A diff vs. its base parent touches no .gitignore, CLAUDE.md, AGENTS.md or pnpm files. CI is green. The build log and round-trip rest on the SUMMARY. |
| 42-08 | 6 | 6 VERIFIED | Production deployment of 9363619 succeeded (SUMMARY), CI on main succeeded (`gh`). Probes were re-run this session. The milestone branch contains 9363619 (ancestor of HEAD). |
| 42-09 | 7 | 7 VERIFIED | Guard: `auth-hooks.ts:158-202` fires on `OAUTH_PROXY_COMPLETION_ROUTE`, uses the HKDF `oauth-proxy-profile` key and `getAuthStateVerificationIdentifier`. Wiring: `auth.ts:92` `await guardOAuthProxyCallback(ctx)` and `auth.ts:31` `disabledPaths: authOrigins.disabledPaths`. Production paths: `auth-origins.ts:130-132` gives `['/oauth-proxy-callback','/callback/google/oauth-proxy']`. Tripwire: `auth-oauth-proxy.test.ts:684-688` asserts `/^1\.7\./`. The parity test exists. Mutation evidence rests on the SUMMARY. |
| 42-10 | 4 | 4 VERIFIED | Rests on SUMMARY evidence: DB not reachable from here; the Neon MCP re-check is recorded. `prisma/` is unchanged. |
| 42-11 | 5 | 4 VERIFIED, 1 UNCERTAIN | The `<owner>+uat-a` email sign-in truth was replaced by the `+uat-c` invite sign-up (owner decision). See Human Verification 1. |
| 42-12 | 5 | 4 VERIFIED, 1 UNCERTAIN | Merge and deploy confirmed by `gh` (PR #29 MERGED at 3935f67, deployment 8424207626 success). Production probes were re-run here: both hand-off paths 404, get-session 200. Google sign-ins rest on the SUMMARY plus the caller's production record. The milestone branch exists but does not contain origin/main: see Human Verification 2. |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| `package-hygiene.test.ts` | `package.json` | `fs.readFileSync(path.resolve(ROOT,'package.json'))` | WIRED |
| `next-config.test.ts` | `next.config.ts` | `import nextConfig from '../../../next.config'` | WIRED |
| `package.json` postinstall | `generated/prisma` | `prisma generate` (clientVersion 7.10.1 on disk) | WIRED |
| `src/lib/images.ts getR2Client` | `S3Client` | `new S3Client({ region: "auto", endpoint, credentials })` | WIRED |
| `<Image src=/api/images/...?size=...>` (13 elements) | `api/images/[...path]/route.ts` | direct src, `unoptimized` on every element | WIRED (production 200 image/webp) |
| `auth.ts hooks.before` | `guardOAuthProxyCallback` | `await guardOAuthProxyCallback(ctx)` (auth.ts:92) | WIRED |
| `auth.ts` | `resolveAuthOrigins().disabledPaths` | `disabledPaths: authOrigins.disabledPaths` (auth.ts:31) | WIRED (production 404s) |
| `auth-hooks.ts` | `getAuthStateVerificationIdentifier` | `import from "better-auth"` (auth-hooks.ts:4) | WIRED |
| `auth-config.test.ts` | `socialProviders` / `OAUTH_PROXY_COMPLETION_PATHS` | provider tripwire (5ad681f) | WIRED |
| PR merge commits | Vercel Production | GitHub deployments API | WIRED (3935f67 deployment 8424207626 success) |

### Behavioral Spot-Checks (this session)

| Behavior | Command | Result | Status |
|---|---|---|---|
| Lint | `bun run lint` | exit 0, 0 warnings | PASS |
| Typecheck | `bun run typecheck` | exit 0 | PASS |
| Tests | `bun run test` | 46 files / 720 tests passed | PASS |
| Installed versions | `node -p require(.../package.json).version` | next 16.5.0, eslint-config-next 16.5.0, sharp 0.35.6, better-auth 1.7.29, zod 4.6.7, postcss 8.5.34, prisma family 7.10.1, client-s3 3.1185.0, vite 8.4.1, kysely 0.28.17; no hono | PASS |
| Advisory scan | `bun audit` | 6 findings, all dev/test/CLI and mapped to 46/48 | PASS (see table) |
| Legacy hand-off disabled | `curl /api/auth/oauth-proxy-callback` | 404 | PASS |
| 1.7 completion route disabled on production | `curl /api/auth/callback/google/oauth-proxy` | 404 | PASS |
| Session endpoint healthy | `curl /api/auth/get-session` | 200 `null` | PASS |
| Login page | `curl /login` | 200 | PASS |
| Optimizer off | `curl /_next/image?url=<real photo>&w=640&q=75` | 400 `INVALID_IMAGE_OPTIMIZE_REQUEST` | PASS |
| Optimizer refuses external | `curl /_next/image?url=https://images.unsplash.com/...` | 400 | PASS |
| Derivative serves | `curl /api/images/f63af77f-…?size=thumbnail` | 200 image/webp 29818 B | PASS |
| Phase 41 regression: admin endpoints | `curl /api/auth/admin/list-users` | 403 `ADMIN_ENDPOINTS_DISABLED` | PASS |
| Phase 41 regression: invite gate on 1.7 | POST `/api/auth/sign-up/email` without invite | 403 `INVITE_REQUIRED` (no user created) | PASS |
| Email sign-in endpoint on 1.7 (unknown user) | POST `/api/auth/sign-in/email` | 401 `INVALID_EMAIL_OR_PASSWORD` | PASS (valid-credential path not exercised) |

### Probe Execution

Step 7c: no `scripts/*/tests/probe-*.sh` exists and no plan declares one. The live production probes above stand in.

### Phase 41 Regression Check

41-VERIFICATION is `passed`, with 1 override. Phase 42 rewrote `guardOAuthProxyCallback` for 1.7.29 and changed `disabledPaths`. On production 1.7.29:
- Admin endpoints are still 403.
- The invite gate still returns 403.
- The legacy hand-off still returns 404.
- The full suite, including the Phase 41 auth-hooks, auth-integration and dashboard-actions tests, passes.

The 1.6.x tripwire was deliberately replaced by a 1.7.x tripwire (D-03). 41-VERIFICATION's file:line citations for `auth-hooks.ts` and the `admin.d.mts` 1.6.12 reference are now stale, but the behavior they describe holds. No regressions.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| (17 non-doc files modified in phase) | — | TBD/FIXME/XXX/TODO/HACK/placeholder | none found | — |
| `README.md` | 14-16 | create-next-app boilerplate (`app/page.tsx`, Geist) | Info | Review IN-06, deferred to Phase 48 |
| `CLAUDE.md` (HEAD) | 13-19 | Documents `npm run` / `npx` commands | Info | Not bun-only wording. The file is owner-managed, and the uncommitted `.gitignore` overlay untracks it, so it is left to the owner. Not part of DEPS-01's wording. |
| `src/lib/auth-hooks.ts` | 168-172 | Guard returns (falls through) on an undecryptable profile | Info | Review WR-01, refuted by two reviewers: no custom proxy secret is set, the plugin rejects with `invalid_profile`, and `auth-origins.test.ts` pins the options. |

### Production vs. branch delta (not a gap)

07443bf (guard errorURL re-checked against `trustedOrigins`, from an Aikido SAST finding) and 5ad681f (review fixes: version-pin policy tests, provider tripwire, fragment-aware error param) are verified locally (tests green) but not on production. On production:
- The payload errorURL is authenticated ciphertext, so the pre-07443bf behavior is not externally exploitable.
- These commits are hardening only.

They ship in the planned follow-up PR, which depends on Human Verification 2 (milestone branch catch-up).

### Human Verification Required

#### 1. Email/password sign-in for an existing account on 1.7.29

**Test:**
1. On production `/dashboard/members`, unban `<owner>+uat-c`.
2. On https://www.thehudsonfam.com/login, sign in with that email and the password set in 42-11.
3. Re-ban the account.

**Expected:** Sign-in lands on /dashboard as member, `get-session` shows role member, and one new session row exists. After the re-ban, a reload goes to /login and the account has 0 sessions.

**Why human:** SC3 and DEPS-03 call for email sign-in on 1.7.29. 42-11 proved only sign-up plus auto sign-in. No automated test calls `signInEmail`. The check needs the owner's password. Production runs the same tree as the PR B preview.

**If the owner accepts the 42-11 substitution instead**, add to this frontmatter:

```yaml
overrides:
  - must_have: "Google and email sign-in work on a Vercel preview (SC3 / DEPS-03 email leg; 42-11 uat-a email sign-in)"
    reason: "Owner substituted the +uat-c invite email sign-up (auto sign-in, landed on /dashboard as member, ban enforced) on the 1.7.29 preview because the +uat-a password was unrecoverable; production has no real email/password users."
    accepted_by: "owner"
    accepted_at: "<ISO timestamp>"
```

#### 2. Milestone branch catch-up (D-06)

**Test:** On `milestone/v7.0-hardening`, run `git merge --no-edit origin/main && git push origin milestone/v7.0-hardening`. Then run `git log origin/milestone/v7.0-hardening..origin/main`.

**Expected:** The log is empty, and the 6 local commits (including 07443bf and 5ad681f) are on origin, ready for the follow-up PR.

**Why human:** The harness denies Claude's merge. `origin/milestone/v7.0-hardening` is at 60f4d61: tree-identical to main but missing merge commit 3935f67.

### Gaps Summary

There are no code gaps:
- All six requirements are implemented and wired.
- The committed manifest and lock match the targets.
- The test, lint and typecheck gates are green.
- Production shows the optimizer off and the 1.7 hand-off paths disabled.

The residual `bun audit` findings are dev, test or CLI only and map explicitly to DEPS-08, DEPS-11 and DEPS-17 (Phases 46/48).

Two items need the owner:
1. Observe (or formally accept the absence of) an existing-account email sign-in on 1.7.29.
2. Merge origin/main into the milestone branch so the follow-up PR can carry 07443bf and 5ad681f to production.

Bookkeeping to update on close:
- REQUIREMENTS.md DEPS-03 checkbox and traceability row (still Pending).
- ROADMAP Phase 42 progress (10/12).

---

_Verified: 2026-12-09T22:30:36Z_
_Verifier: Claude (gsd-verifier)_

## Human Verification Resolution (2026-12-10)

| Item | Result | Evidence |
|------|--------|----------|
| Existing-account email/password sign-in on Better Auth 1.7.29 | PASS | Preview hudsonfam-piz80oaxz (60f4d61, same tree as production). <owner>+uat-c signed in with its password and landed on /dashboard; get-session role=member; Neon showed 1 new session. Re-banned on production: banned=true, 0 sessions; preview reload landed on /login. |
| Milestone branch catch-up (D-06) | PASS | Owner merged origin/main and pushed (60f4d61..62bb769); `git log origin/milestone/v7.0-hardening..origin/main` is empty. |

SC3 / DEPS-03 email leg is now verified, so the phase status is passed.

