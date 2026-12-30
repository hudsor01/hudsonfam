---
phase: 41-auth-access-lockdown
plan: 05
subsystem: authorization
tags: [upload, authorization, xss, headers]

requires:
  - "41-02: permissions.ts (actorFromSession, canMutateCollection), action-result.ts (PERMISSION_DENIED_MESSAGE), featured.ts (FEATURED_SLUG, FEATURED_MAX, FEATURED_FULL_MESSAGE), generated Collection.createdById"
provides:
  - "src/app/api/photos/route.ts: POST rejects banned sessions (403), checks surface owner-only / album creator-admin-owner via canMutateCollection (403), and caps Featured at FEATURED_MAX (409), all before the buffer read and processImage; resolvePublished still exported"
  - "src/app/api/images/placeholder/[id]/route.ts: zero-arg GET returning a constant theme-colored SVG with X-Content-Type-Options: nosniff and CSP default-src 'none'; style-src 'unsafe-inline'; sandbox"
  - "src/__tests__/api/photos-upload-authz.test.ts: 15 upload authz cases"
  - "src/__tests__/api/placeholder-svg.test.ts: 5 SEC-01 regression cases"
affects: [41-06, 41-07, upload-form.tsx error display, photo NoSuchKey fallback]

tech-stack:
  added: []
  patterns:
    - "Route handlers return UI-SPEC copy strings directly in { error } (not ActionResult codes); D-19 codes stay server-action only"
    - "Route tests stub NextRequest as { formData: async () => fd } to avoid happy-dom multipart parsing"
    - "Handlers that must ignore request input take no arguments; tests widen the type to pass (request, { params }) like Next.js does"

key-files:
  created:
    - src/__tests__/api/photos-upload-authz.test.ts
    - src/__tests__/api/placeholder-svg.test.ts
  modified:
    - src/app/api/photos/route.ts
    - src/app/api/images/placeholder/[id]/route.ts

key-decisions:
  - "Banned check runs immediately after the 401 check, before form parsing, so a banned session costs no multipart read"
  - "collection.findUnique selects only { id, kind, slug, createdById }"
  - "Placeholder GET takes no arguments (instead of _request/_context) so lint stays at zero warnings; the [id] param physically cannot reach the output"

requirements-completed: [SEC-01]  # AUTHZ-04 server half (actions + upload route) done; member-facing UI (41-06/07) still pending

duration: 4min
completed: 2026-12-07
---

# Phase 41 Plan 05: Upload Route Authz and Placeholder SVG Summary

**`POST /api/photos` now rejects banned sessions, non-owner uploads into surfaces, member uploads into albums they didn't create, and uploads into a full Featured, all before any R2 write. The placeholder SVG route returns a constant image with nosniff and a sandboxing CSP, so the path id can no longer be reflected.**

## Performance

- **Duration:** ~4 min
- **Completed:** 2026-12-07
- **Tasks:** 2 (both TDD: RED then GREEN)
- **Files modified:** 4

## Accomplishments

- Upload route check order: 401 no session -> 403 banned -> form/file validation -> 404 unknown collection -> 403 `canMutateCollection` false -> 409 Featured at 9 -> buffer read + `processImage`. A rejected request never creates R2 objects (T-41-26..T-41-30).
- Error bodies use `PERMISSION_DENIED_MESSAGE` and `FEATURED_FULL_MESSAGE`, which `upload-form.tsx` renders from `errData.error`.
- `resolvePublished` export unchanged; `photos-published-default.test.ts` still passes.
- Placeholder SVG: removed the `Photo ${id}` text node, the navy-gold palette and the `parseInt` index (Pitfall 7). Constant `#f0e7d6` rect (`--muted`) and `HF` glyph `#9a8c7c` (`--text-dim`) at 0.3 opacity. Headers: `image/svg+xml`, `nosniff`, `default-src 'none'; style-src 'unsafe-inline'; sandbox`, immutable cache (T-41-31).

## Task Commits

1. **Task 1 RED:** `ebaa484` test(41-05): add failing upload route authorization tests
2. **Task 1 GREEN:** `e3cf655` feat(41-05): enforce role, banned, surface, album ownership and Featured cap on upload
3. **Task 2 RED:** `d6d75d2` test(41-05): add failing placeholder SVG reflection tests
4. **Task 2 GREEN:** `0e71c86` fix(41-05): serve a constant placeholder SVG with nosniff and sandbox CSP (SEC-01)

## Verification

- `npx vitest run src/__tests__/api/photos-upload-authz.test.ts src/__tests__/api/photos-published-default.test.ts src/__tests__/api/placeholder-svg.test.ts`: all pass
- `npm test`: 29 files, 560 tests passed
- `npm run lint`: 0 errors, 0 warnings
- `npm run typecheck`: clean
- Acceptance greps: `canMutateCollection(` at line 142 < `processImage(` at line 174; `status: 409` and `FEATURED_FULL_MESSAGE` present; no `${id}` or `parseInt` in the placeholder route; both header strings present.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Lint] Placeholder GET takes no arguments instead of keeping `(_request, { params }: RouteParams)`**
- **Found during:** Task 2
- **Issue:** The plan assumed a `_` prefix satisfies lint. This repo's eslint config (`eslint-config-next/typescript`) has no `argsIgnorePattern`, so `_request` and `_context` each raised `@typescript-eslint/no-unused-vars` warnings (the `_request` one was already present before this plan).
- **Fix:** Dropped the unused `RouteParams` interface and both parameters (`export async function GET()`, valid for Next.js route handlers). The test widens `GET`'s type and calls it with `(request, { params })` the way Next.js does, so the attacker-id cases still pass real payloads in. Lint is now at zero warnings across the repo.
- **Files modified:** src/app/api/images/placeholder/[id]/route.ts, src/__tests__/api/placeholder-svg.test.ts
- **Commit:** 0e71c86

## Known Stubs

None.

## Notes

- AUTHZ-04 is not marked complete: its server-action half (41-02) and upload-route half (this plan) are done, but "members see no owner-only controls / surfaces labelled by name" lands in 41-06/07.
- No migrate/db push, no installs, no live DB or R2 access. package.json, bun.lock and .gitignore untouched.

## Self-Check: PASSED

- FOUND: src/app/api/photos/route.ts
- FOUND: src/app/api/images/placeholder/[id]/route.ts
- FOUND: src/__tests__/api/photos-upload-authz.test.ts
- FOUND: src/__tests__/api/placeholder-svg.test.ts
- FOUND commits: ebaa484, e3cf655, d6d75d2, 0e71c86

## Review Fixes

Two independent reviewer findings (both minor) described the same defect; both confirmed real and fixed together.

**Fixed: upload route did not revoke a banned user's residual sessions (D-14/D-15)**
- **Issue:** `POST /api/photos` returned 403 for a banned session via an inline copy of the banned predicate but never deleted the session rows, unlike `getActiveSession`/`requireSession` from 41-04. A banned user's request did not sign them out.
- **Fix:** The route now resolves its session with `getSession` from `@/lib/session`, checks `isBannedSession`, and calls `revokeBannedSessions` (now exported) before returning. The 403 + `PERMISSION_DENIED_MESSAGE` response is kept because the plan's must_have and T-41-29 lock it; the reviewer's alternative (401 via `getActiveSession`) was not taken for that reason.
- **Tests:** banned case asserts `prisma.session.deleteMany({ where: { userId } })`; new case asserts no revocation for a non-banned uploader. Verified RED before the fix.
- **Files:** src/app/api/photos/route.ts, src/lib/session.ts, src/__tests__/api/photos-upload-authz.test.ts, src/__tests__/production-bugs.test.ts (stale comment)
- **Commits:** f51e55d, b1ce588

**Rejected:** none.

**Gate after fixes:** `npm test` 561/561 passed (29 files), `npm run lint` clean, `npm run typecheck` clean.
