---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 09
subsystem: auth
tags: [deps, better-auth, zod, kysely, oauth-proxy, security, pr-b, metadata]
requires: [42-08]
provides:
  - "better-auth 1.7.29 + zod ^4.6.7 committed; kysely resolution and resolutions key removed; bun.lock has no overrides"
  - "guardOAuthProxyCallback on the 1.7 completion route /callback/:id/oauth-proxy (HKDF purpose key, auth-state: identifiers, signed state-cookie binding)"
  - "deriveProxyKey (parity with upstream derivePurposeKey) and OAUTH_PROXY_COMPLETION_ROUTE exported from src/lib/auth-hooks.ts"
  - "D-13 disabledPaths: legacy /oauth-proxy-callback off everywhere; production also off /callback/google/oauth-proxy"
  - "Page titles no longer double the site name (owner-approved scope addition)"
affects: [42-10, 42-11, 42-12, 46, 48]
tech-stack:
  added: []
  patterns: [subset-install protocol P1-P8 from 42-01, mutation check on a security guard, upstream parity test via file-URL import]
key-files:
  created: [src/__tests__/lib/page-titles.test.ts]
  modified:
    - package.json
    - bun.lock
    - src/lib/auth-hooks.ts
    - src/lib/auth-origins.ts
    - src/lib/auth.ts
    - src/__tests__/lib/auth-oauth-proxy.test.ts
    - src/__tests__/lib/auth-origins.test.ts
    - src/__tests__/lib/package-hygiene.test.ts
    - src/app/(public)/photos/[album]/page.tsx
    - src/app/(public)/my-menu/page.tsx
    - src/app/(public)/recipes/page.tsx
decisions:
  - "42-09: oAuthProxy guard targets Better Auth 1.7.29's /callback/:id/oauth-proxy with deriveProxyKey (mirrors non-exported derivePurposeKey, parity-tested); /oauth-proxy-callback disabled everywhere, production also disables /callback/google/oauth-proxy (D-13)"
  - "42-09: resolutions key removed (FLOORS none); kysely resolves 0.28.17 through better-auth's ^0.28.17 || ^0.29.0 range"
  - "42-09: child route metadata titles never carry the site name; the root title.template adds it (page-titles.test.ts guard)"
requirements-completed: []
duration: ~45min
completed: 2026-12-09
---

# Phase 42 Plan 09: better-auth 1.7.29 + zod ^4.6.7, 1.7 oAuthProxy guard Summary

better-auth 1.7.29 and zod ^4.6.7 landed with the kysely resolution gone. The oAuthProxy guard now protects the 1.7 completion route `/callback/:id/oauth-proxy`, using HKDF purpose keys and `auth-state:` identifiers. The legacy `/oauth-proxy-callback` is disabled everywhere, and production also disables `/callback/google/oauth-proxy`. A mutation check showed the login-CSRF and leaked-URL tests fail without the guard. Separately, as an owner-approved addition, page titles no longer repeat the site name.

## Commits

| Commit | Message | Files |
|---|---|---|
| 4d9b219 | fix(42-09): better-auth 1.7.29 + zod 4.6.7; oAuthProxy guard on /callback/:id/oauth-proxy | package.json, bun.lock, src/lib/auth-hooks.ts, src/lib/auth-origins.ts, src/lib/auth.ts, src/__tests__/lib/auth-oauth-proxy.test.ts, src/__tests__/lib/auth-origins.test.ts, src/__tests__/lib/package-hygiene.test.ts |
| 2b85653 | fix(42-09): stop doubling the site name in page titles | src/app/(public)/photos/[album]/page.tsx, src/app/(public)/my-menu/page.tsx, src/app/(public)/recipes/page.tsx, src/__tests__/lib/page-titles.test.ts |

## Task 1: Subset install, origins (D-13), hygiene test, auth.ts comments

Preconditions:
- `git log HEAD..origin/main` was empty, so HEAD contains origin/main. This read-only equivalent replaced `git merge-base --is-ancestor`, which the harness denies.
- `gh pr view phase/42a-security-deps` returned MERGED.
- 42-01 approves better-auth@1.7.29 and zod@4.6.7.

P1:
- The target hashes to 0a08c23.
- The working tree was cmp-equal to overlay(HEAD 1dc4403, target).

**FLOORS: none.** HEAD's resolutions were exactly `{ "kysely": "0.28.17" }`.

P5: `pkg-subset.cjs head target better-auth zod --drop-resolution kysely --drop-resolutions-key` exited 0. The diff against HEAD contained only these changes:
- better-auth 1.6.12 -> 1.7.29
- zod ^4.4.3 -> ^4.6.7
- the `resolutions` block removed

P6:
- `bun install` ran with Safe Chain on and no bypass. It installed `+ better-auth@1.7.29` (12 packages). Safe Chain printed its usual min-age suppression notice.
- `bun install --frozen-lockfile` then reported no changes (896 installs, 990 packages).
- Resolved versions: `better-auth@1.7.29 zod@4.6.7 kysely@0.28.17`. **The resolved kysely is 0.28.17**, now unforced, via better-auth's `^0.28.17 || ^0.29.0`.
- Version-gate grep output:
  ```
  better-auth@1.7.29
  zod@4.6.7
  ```
- `grep -c '"overrides"' bun.lock` printed 0.
- bun.lock package-list diff (scratchpad lock-before-42-09.txt vs lock-after-42-09.txt):
  - Version changes only:
    - `@better-auth/*` 1.6.12 -> 1.7.29
    - `@better-auth/utils` 0.4.1 -> 0.5.1
    - `@better-fetch/fetch` 1.1.21 -> 1.3.3
    - `better-call` 1.3.5 -> 1.4.6
    - `rou3` 0.7.12 -> 0.9.2
  - One removal: `@opentelemetry/semantic-conventions`.
  - **No new package names were added.**

Upstream facts, checked in node_modules after the install:
- **derivePurposeKey is synchronous.** It is `function derivePurposeKey(secret, purpose)` in `node_modules/better-auth/dist/crypto/purpose.mjs` and uses @noble/hashes HKDF-SHA256 with:
  - salt `"better-auth:oauth-encryption:v1"`
  - info `` `better-auth:${purpose}:v1` ``
  - 32 bytes, hex output
  - For a versioned config it maps every key and keeps `currentVersion`. It adds `legacySecret` only when it is truthy.
  - All of this matches RESEARCH.
- **`getAuthStateVerificationIdentifier`** is exported from the `better-auth` root (`dist/index.mjs:17`, `dist/index.d.mts`). It is re-exported from `@better-auth/core/utils/state` as `` (state) => `auth-state:${state}` ``.
- The completion route is `createAuthEndpoint("/callback/:id/oauth-proxy")`. It calls `parseGenericState(ctx, state, { skipStateCookieCheck: true })`, and its provider check is `ctx.params.id !== payload.account.providerId` -> `provider_mismatch`.
- `disabledPaths` compares `normalizePathname(req.url, basePath)` literally (`dist/api/index.mjs:169-171`).

Source changes:
- **auth-origins.ts:**
  - `LEGACY_OAUTH_PROXY_CALLBACK_PATH` replaces the old constant.
  - `OAUTH_PROXY_COMPLETION_PATHS = ["/callback/google/oauth-proxy"] as const` is new.
  - `disabledPaths` is `[legacy, ...completion]` in production and `[legacy]` everywhere else.
  - The header JSDoc and the why-comment are updated.
- **auth-origins.test.ts:**
  - The production case deep-equals both paths.
  - The non-production `it.each` is renamed "disables only the legacy hand-off path and is not production" and asserts `["/oauth-proxy-callback"]`.
- **package-hygiene.test.ts:** `expect(pkg.resolutions).toBeUndefined()`, with the comment updated. The postcss and packageManager assertions are kept.
- **auth.ts:** only the two comments changed. The `disabledPaths: authOrigins.disabledPaths` line and the hooks wiring are unchanged.
- Results:
  - auth-origins, package-hygiene and schemas: 3 files / 33 tests passed.
  - The only remaining non-LEGACY `OAUTH_PROXY_CALLBACK_PATH` reference was `src/lib/auth-hooks.ts` (fixed in Task 3).
  - Nothing was committed in Task 1.

## Task 2: auth-oauth-proxy.test.ts rewritten (RED)

What changed:
- Paths:
  - `PROXY_PATH = '/api/auth/callback/google/oauth-proxy'`
  - `LEGACY_PROXY_PATH = '/api/auth/oauth-proxy-callback'`
- Keys: profile, package and state now use `deriveProxyKey(..., 'oauth-proxy-profile' | 'oauth-proxy-package' | 'oauth-proxy-state')`. The wrong-secret forge also derives its key.
- Verification identifiers are checked with `getAuthStateVerificationIdentifier`.
- Every error redirect is asserted with the new `expectErrorRedirect`, which parses the URL and checks origin, pathname and `searchParams.get('error')`. The file has zero `toBe('/login?error=` assertions left.
- New tests:
  - provider_mismatch on `/callback/github/oauth-proxy`: no session, and the state is still pending.
  - Preview legacy route returns 404.
  - Production returns 404 for both paths (`it.each`).
  - Parity: 3 purposes × (string secret, versioned config with and without legacySecret), against the upstream `purpose.mjs` imported via `pathToFileURL`, without `await` on the call.
- The tripwire is renamed "is on better-auth 1.7.x" and asserts `/^1\.7\./`.
- Describe titles now name `/callback/:id/oauth-proxy`.

**RED run: 30 failed / 2 passed (32).** The main failure was `deriveProxyKey is not a function`. The two passing tests were the tripwire and the production sign-in start.

## Task 3: guard GREEN, mutation, commit, overlay

auth-hooks.ts:
- Imports added: `hkdfSync` from `node:crypto` and `getAuthStateVerificationIdentifier` from `better-auth`. The old constant import is removed.
- `OAUTH_PROXY_COMPLETION_ROUTE = "/callback/:id/oauth-proxy"` is new.
- `deriveProxyKey` mirrors purpose.mjs exactly, including omitting a falsy legacySecret. No constants differed from RESEARCH.
- The guard checks that path, decrypts with the `oauth-proxy-profile` key, and calls `findVerificationValue(getAuthStateVerificationIdentifier(state))`. Its JSDoc is rewritten for 1.7.29.
- `ProxyCallbackCtx` is unchanged, and the module still never imports `@/lib/auth`.

Results:
- Focused run (auth-oauth-proxy, auth-origins, auth-integration, auth-hooks, package-hygiene): **5 files / 119 tests passed.**
- **Auth test edits: none.**
- **Mutation check:** with `return;` inserted as the first statement of `guardOAuthProxyCallback`, auth-oauth-proxy failed 5 / passed 27. The failing tests:
  - rejects a leaked hand-off URL opened in another browser (no state cookie)
  - rejects login CSRF: another user's fresh profile in a browser with its own pending sign-in
  - rejects a profile without a state
  - rejects a forged state cookie (unsigned value)
  - sends a state_mismatch to the absolute preview errorURL with the code appended
- The replay test still passed under the mutation, because 1.7 consumes the state itself.
- The mutation was removed by restoring the saved green file. `git diff` has no `+  return;` line, and the rerun was 32/32 green.

Gates on the subset manifest, before the commit:

| Gate | Result |
|---|---|
| bun run lint | exit 0 |
| bun run typecheck | exit 0 |
| bun run test | exit 0, **44 files / 700 tests** |
| bun install --frozen-lockfile | **exit 0**, no changes |

### bun audit (subset in place, before the overlay; exit 1 from the residuals only)

```
happy-dom  >=17.0.0 <=21.0.3
  (direct dependency)
  vitest › happy-dom
  high: Happy DOM: Incomplete fix for CVE-2026-33943: unsanitized import alias leads to host code execution - https://github.com/advisories/GHSA-834v-8h66-3h79
  high: Happy DOM: SSRF via iframe and link stylesheet when parsing untrusted HTML - https://github.com/advisories/GHSA-c8p4-j97h-3vg8

vitest  >=2.1.0 <4.1.11
  (direct dependency)
  better-auth › vitest
  moderate: Vitest: Path Traversal / Arbitrary File Read via @vitest/mocker Redirect Mock - https://github.com/advisories/GHSA-82fw-gwwq-j7x9

effect  <=3.22.0
  prisma › @prisma/config › effect
  high: Effect: ReDoS in Schema.TemplateLiteral compiled regex - https://github.com/advisories/GHSA-7589-6fvf-x4pw

@vitest/mocker  >=2.1.0 <4.1.11
  vitest › @vitest/mocker
  moderate: Vitest: Path Traversal / Arbitrary File Read via @vitest/mocker Redirect Mock - https://github.com/advisories/GHSA-82fw-gwwq-j7x9
  moderate: Vitest: Code injection via unauthenticated manual mock registration - https://github.com/advisories/GHSA-qxg6-89mg-rqv8

6 vulnerabilities (3 high, 3 moderate)
```

- The five better-auth advisories (GHSA-r4xp, -965c, -86j7, -qq9h, -q84f) are closed. The audit went from 11 vulnerabilities after 42-05 to 6 now.
- The audit lists none of better-auth, zod, kysely, vite, postcss, @hono/node-server, defu, next or sharp.
- This install added no package names.

Audit residuals:
- happy-dom (>=17.0.0 <=21.0.3), vitest (<4.1.11) and @vitest/mocker (<4.1.11): carried to Phase 46/48 (STATE.md note).
- effect (<=3.22.0): the accepted DEP-08 residual.
- None of these block PR B.

Commit 4d9b219 contains exactly the 8 base files.

P8 overlay:
- `package.json` was restored to overlay(HEAD 4d9b219, target) and is cmp-verified.
- `git diff --cached --name-only` is empty.
- `git diff package.json | grep -cE '^[+-] +"(better-auth|zod|kysely)":|resolutions'` prints 0.
- package-hygiene passes with the overlay in place (5/5).
- .gitignore and CLAUDE.md are still uncommitted and were never staged.

## Owner-approved scope addition: page titles (commit 2b85653)

The owner decided on 2026-12-09, answering "Go, merge (Recommended)" with PR B named as the place to log and fix the bug, that this pre-existing bug from the 42-08 UAT gets fixed here. The root `title.template` (`"%s | The Hudson Family"`) already appends the site name, so these child titles rendered it twice. A grep of every metadata title in `src/app` found three instances:

| File | Before | After |
|---|---|---|
| src/app/(public)/photos/[album]/page.tsx | `${title} \| Photos \| The Hudson Family` | `${title} \| Photos` |
| src/app/(public)/my-menu/page.tsx | `My Menu \| Hudson Family` | `My Menu` |
| src/app/(public)/recipes/page.tsx | `Grandma Hudson's Recipes \| Hudson Family` | `Grandma Hudson's Recipes` |

The last two use the "Hudson Family" variant of the same doubled suffix (for example "My Menu | Hudson Family | The Hudson Family"). They were fixed the same way so the result is consistent.

`src/__tests__/lib/page-titles.test.ts` checks three things:
- The root template is `%s | The Hudson Family`.
- The album `generateMetadata` returns `'Dads Trips To Japan | Photos'`.
- A guard scans every `page`/`layout` file under src/app except the root layout and fails on any `title:` string literal ending in `| (The )Hudson Family`.

TDD results:
- RED: 2 failed / 1 passed. The guard listed exactly the three files above.
- GREEN: 3/3.
- Full gates after the fix: lint 0, typecheck 0, test **45 files / 703 tests**.

deferred-items.md marks the entry resolved.

## Deviations from Plan

1. **[Owner decision] zod is a manifest-range-only change.** zod 4.6.7 was already in bun.lock from the owner-accepted 42-05 full re-resolve. The 42-09 zod change only moves the range from `^4.4.3` to `^4.6.7`, and bun.lock keeps zod 4.6.7. The version gate still printed `zod@4.6.7`, so no npm view evidence or extra approval was needed.
2. **[Owner decision] Scope addition: the page title fix** (commit 2b85653, a separate commit as directed). It went beyond the album page to two more titles with the same doubled-site-name pattern ("| Hudson Family"). The owner's request to "fix every instance consistently" covers them. The RED test was run but not committed on its own, because the owner specified a single fix commit holding the src files and the test.
3. **[Harness substitution] Precondition ancestry check.** `git log HEAD..origin/main` (empty) replaced `git merge-base --is-ancestor origin/main HEAD`. This is a read-only equivalent.
4. **DEPS-03 not marked complete.** Its text also requires the `@better-auth/cli generate` schema migration and preview sign-in verification (42-10..42-12), so the requirement stays Pending. DEPS-04 was already marked Complete by 42-05.

## TDD Gate Compliance

- Task 2 RED (30 failed) and Task 3 GREEN (32 passed) ran as the plan directs. They land in a single `fix` commit because the plan sets that atomicity: Tasks 1 and 2 do not commit.
- The page-title fix also ran RED (2 failed) before GREEN, in one commit per the owner's instruction.
- No separate `test(...)` commits exist, by design.

## Threat model coverage

| Threat | How it is covered |
|---|---|
| T-42-27 | Guard on the 1.7 route; the mutation check proves it is load-bearing |
| T-42-28 | Production disables `/callback/google/oauth-proxy`, with a 404 test |
| T-42-29 | Legacy route disabled everywhere, with preview and production 404 tests |
| T-42-30 | Parity test against upstream purpose.mjs, plus the ^1.7. tripwire |
| T-42-31 | 1.7.29 landed and the audit is clean for better-auth/zod; no overrides |
| T-42-SC | 42-01 approval, Safe Chain on, frozen lockfile |

## Self-Check: PASSED

- Commits 4d9b219 and 2b85653 exist on milestone/v7.0-hardening.
- `git show HEAD:package.json` has better-auth 1.7.29, zod ^4.6.7 and no resolutions.
- `src/__tests__/lib/page-titles.test.ts` exists.
- The working-tree package.json is cmp-equal to overlay(HEAD, target).

## Post-review fixes

Two independent reviewers approved 4d9b219 and 2b85653 with two MINOR findings. Both are fixed in commit 4d636c0 on milestone/v7.0-hardening (not pushed).

### Finding 1: route comments overstated the disabledPaths control

- **Issue:** `src/lib/auth-origins.ts` and `src/lib/auth.ts` said production never serves either hand-off route (404). On better-auth 1.7.29, `disabledPaths` is an exact `includes()` check on `normalizePathname()`, which strips the base path and trailing slashes but does not percent-decode or case-fold. So `/callback/google/oauth-proxy` (with or without a trailing slash) 404s, but `/callback/Google/oauth-proxy` and `/callback/%67oogle/oauth-proxy` still reach `/callback/:id/oauth-proxy`. Every spelling of the static `/oauth-proxy-callback` route 404s.
- **Fix:** The comments now describe the layers accurately. The literal `disabledPaths` entries block the canonical paths. Variant spellings still reach `guardOAuthProxyCallback` and the plugin's provider check (`ctx.params.id !== payload.account.providerId`, where params are not decoded). Neither layer is claimed as the only control. The test-file header and the production describe name ("never completes a hand-off") were corrected the same way.
- **Tests:** These are in `src/__tests__/lib/auth-oauth-proxy.test.ts` and run against the production config. Each one uses the strongest possible input: an existing linked user, a fresh profile for a pending state, and the matching signed state cookie.
  - The canonical completion path, the canonical path with a trailing slash, the legacy route, the legacy route with a trailing slash, `/OAuth-Proxy-Callback` and `/oauth%2Dproxy-callback` all return 404, with no session and the state left unconsumed.
  - `/callback/{Google,GOOGLE,%67oogle}/oauth-proxy` with no bound cookie fail with `state_mismatch`. That proves the guard ran, because the plugin alone would have returned `provider_mismatch` first.
  - The same paths with a bound cookie and a pending state pass the guard, then the plugin rejects them with `provider_mismatch`. No session is created.

### Finding 2: no test covered the guard's `pending` clause

- **Reachability:** The scenario can happen. The signed state cookie is valid and matches the profile, but the `auth-state:<state>` row is gone. With database state storage and no secondaryStorage, the plugin's `parseGenericState` also rejects a missing row with `state_mismatch`. So a fresh payload cannot tell whether the clause is there. However, the plugin runs its provider and payload-age checks before parsing the state. That means a payload past maxAge would reach a different branch (`payload_expired`) if the guard did not reject first.
- **Fix:** A new `it.each` in "hand-off is bound to the starting browser and single use" deletes the verification row before the hand-off. With a fresh payload it checks the end-to-end `state_mismatch` (this case does not discriminate). With a payload past maxAge it checks the guard's `state_mismatch`, and this case does discriminate. A comment at the clause in `src/lib/auth-hooks.ts` records how the clause relates to the plugin's own rejection of a missing row.
- **Mutation evidence:** The mutants were scratch copies wired in with a vitest config alias, so no tracked file was changed.
  - Removing `&& pending` from the guard fails exactly one test: "rejects a bound hand-off whose OAuth state is no longer pending (a payload past maxAge)", with `expected 'payload_expired' to be 'state_mismatch'`. The other 43 pass.
  - Removing `...OAUTH_PROXY_COMPLETION_PATHS` from production `disabledPaths` fails exactly one test: "404s the 1.7 completion route /callback/google/oauth-proxy ...", with `expected 302 to be 404`. This shows the canonical 404 test depends on that entry.
  - With the real code, the file has 44 passing tests.
- **Note:** The hooks mutant was made before the comment-only edit to `auth-hooks.ts`. The logic it changes is identical.

### Gates

`bun run lint` passed, `bun run typecheck` passed, and `bun run test` passed (45 files, 715 tests).
