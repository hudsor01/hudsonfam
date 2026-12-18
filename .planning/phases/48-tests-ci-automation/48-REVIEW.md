---
phase: 48-tests-ci-automation
reviewed: 2026-12-18T05:40:00Z
depth: standard
diff_base: 104cf11
files_reviewed: 28
files_reviewed_list:
  - .github/dependabot.yml
  - .github/workflows/audit.yml
  - .github/workflows/ci.yml
  - package.json
  - src/__tests__/api/images-auth.test.ts
  - src/__tests__/api/photos-upload-atomic.test.ts
  - src/__tests__/api/photos-upload-validation.test.ts
  - src/__tests__/components/album-photo-grid.test.tsx
  - src/__tests__/components/photo-actions.test.tsx
  - src/__tests__/components/public-layout-footer.test.tsx
  - src/__tests__/lib/collection-actions.test.ts
  - src/__tests__/lib/dashboard-collection-pages.test.tsx
  - src/__tests__/lib/dashboard-photos-page.test.tsx
  - src/__tests__/lib/images-single-decode.test.ts
  - src/__tests__/lib/images.test.ts
  - src/__tests__/lib/memorial-page.test.tsx
  - src/__tests__/lib/no-constant-copies.test.ts
  - src/__tests__/lib/noindex-metadata.test.ts
  - src/__tests__/lib/package-hygiene.test.ts
  - src/__tests__/lib/public-photo-pages.test.tsx
  - src/__tests__/lib/recipes-slug-guard-real.test.ts
  - src/__tests__/lib/recipes-slug-guard.test.ts
  - src/__tests__/lib/robots-sitemap.test.ts
  - src/__tests__/lib/session.test.ts
  - src/__tests__/lib/workflow-hygiene.test.ts
  - src/__tests__/prod-readiness.test.ts
  - src/__tests__/production-bugs.test.ts
  - src/__tests__/setup.ts
findings:
  critical: 0
  warning: 7
  info: 4
  total: 11
status: issues_found
---

# Phase 48: Code Review Report

**Reviewed:** 2026-12-18
**Depth:** standard (`bun.lock` excluded: its only change is the `effect` override; `renovate.json` deleted)
**Status:** issues_found

The reviewer read in full the workflows, `dependabot.yml`, `package.json` and the tests that carry the phase's claims: workflow-hygiene, package-hygiene, no-constant-copies, both recipe slug-guard files, session, images-auth and setup. It read most of photos-upload-atomic, noindex-metadata and images-single-decode, and parts of prod-readiness and production-bugs. It grepped or skimmed the remaining render tests.

## Summary

No critical findings. The workflows look sound:
- Every action is SHA-pinned.
- Every checkout sets `persist-credentials: false`.
- The trigger is `pull_request`, never `pull_request_target`.
- Permissions are `contents: read`, and no secrets are referenced.
- The build job leaves `DATABASE_URL` unset, so a prerender-time database read fails the build.
- `bun audit --audit-level=high` fails closed.

The warnings are all about tests that could pass while the behaviour they guard regresses, or that leak state between tests.

## Warnings

### WR-01: the log-leak assertion in images-auth can't catch a leaked message
**File:** `src/__tests__/api/images-auth.test.ts:183-191`
- **Issue:** `expect(spy.mock.calls[0]).not.toContain(raw)` only checks identity against the Error object. Logging `String(err)`, `err.message` or `err.stack` would leak the host and the test would still pass.
- **Spy leak:** `spy.mockRestore()` runs last, so a failing assertion leaves `console.error` mocked for the rest of the file.
- **Fix:** assert the serialized calls do not contain `secret-host`, and restore the spy in `finally`/`afterEach`.

### WR-02: the single-decode test counts decodes by buffer identity
**File:** `src/__tests__/lib/images-single-decode.test.ts:48`
- **Issue:** only `sharp()` calls whose input is the exact `upload` buffer are counted. A regression that decodes a copy or a transformed buffer would go uncounted.
- **Fix:** count every `sharp()` call that is not raw-pixel input, and expect exactly one.

### WR-03: R2 env vars leak in images.test.ts
**File:** `src/__tests__/lib/images.test.ts:427-428`
- **Issue:** `= original ?? ''` turns an originally unset variable into `''`.
- **Fix:** delete the variable when it was originally undefined, as the sibling variables do, or use `vi.stubEnv` with `vi.unstubAllEnvs()`.

### WR-04: mock implementations carry over between images-auth tests
**File:** `src/__tests__/api/images-auth.test.ts` (each `beforeEach`)
- **Issue:** `vi.clearAllMocks()` keeps implementations, so a new test that forgets to set the session would inherit an earlier test's session, possibly an owner's.
- **Fix:** reset `mockGetSession` (default `null`) and `mockSend` in each `beforeEach`.

### WR-05: workflow-hygiene skips `.yaml` workflows
**File:** `src/__tests__/lib/workflow-hygiene.test.ts:15-17`
- **Fix:** match `/\.ya?ml$/`.

### WR-06: workflow-hygiene's secret and injection checks are thin
**File:** `src/__tests__/lib/workflow-hygiene.test.ts:68-85`
- **Secrets ban:** it matches only the literal `${{ secrets.` and misses `${{secrets.`, `secrets: inherit`, `secrets[` and `toJSON(secrets)`.
- **Injection:** nothing stops untrusted context (`github.event.*`, `github.head_ref`, `inputs.*`) being interpolated into `run:`.
- **Fix:** normalize whitespace before matching, ban those forms, and fail on any `run:` that interpolates untrusted context.

### WR-07: no-constant-copies has undocumented coverage limits
**File:** `src/__tests__/lib/no-constant-copies.test.ts:30-40`
- **Coverage gaps:** only `export const UPPER_NAME` in `lib`/`app`/`components` is collected, and only `const NAME =` copies are flagged. `let`/`var` copies and `export { X }` re-exports are missed.
- **Dependabot setting:** the workflow-hygiene Dependabot check cannot see the repo-level "security updates OFF" setting. Verified by the orchestrator read-only on 2026-12-18: `automated-security-fixes` is `{"enabled":false}` and vulnerability alerts are enabled (HTTP 204). That matches D-06.
- **Fix:** flag `let`/`var` copies too, collect `export { NAME }` and `export const NAME` from all non-test `src` directories, and document the scope in the header.

## Info

### IN-01: the recipe metadata assertion is always true
**File:** `src/__tests__/lib/noindex-metadata.test.ts:62-68`
- **Issue:** `expect(meta.title).toBeDefined()` also passes for not-found metadata.
- **Fix:** assert the title equals the recipe's frontmatter title.
- **Not changed:** the live-content dependency (`almond-cookies`) is deliberate in the real-file tests.

### IN-02: noindex-metadata keeps a `'use client'` scan
**File:** `src/__tests__/lib/noindex-metadata.test.ts:48-51`. This is documented as a deliberate structural guard (D-11). No change.

### IN-03: package-hygiene doesn't check that the lockfile honours the override
**File:** `src/__tests__/lib/package-hygiene.test.ts:60-72`
- **Issue:** `bun.lock` resolves `effect@3.22.6` today, but nothing fails if it drifts back.
- **Fix:** assert `bun.lock` has no `effect@3.20`.

### IN-04: the workflow bun pin can drift from `packageManager`
**Files:** `.github/workflows/ci.yml`, `.github/workflows/audit.yml`
- **Issue:** `bun-version: 1.4.5` is repeated in both workflows, and nothing checks it against `package.json` `packageManager`.
- **Fix:** assert they match.
- **Also noted, no change:**
  - `cancel-in-progress: true` on `main` pushes is pre-existing and documented in the `ci.yml` header.
  - The required `audit` check turning PRs red on a new advisory is intended (D-02).

---

_Reviewed: 2026-12-18_
_Reviewer: gsd-code-reviewer (standard)_
