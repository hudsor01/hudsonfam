# Phase 50: v7.0 Audit Tech Debt Cleanup - Context

**Gathered:** 2026-12-20
**Status:** Ready for planning
**Source:** `.planning/v7.0-MILESTONE-AUDIT.md` (status tech_debt, 61/61 requirements). The owner chose to clean up before close-out and to skip discuss-phase, because the audit fixes the scope. Research is skipped: every item names its file and the fix is local.

<domain>
## Phase Boundary

Fix at the root every code, CI and process item the v7.0 milestone audit left open, so v7.0 closes with no known defects. This adds no new requirement IDs and no new features. Each item was re-checked against main at 4566d77 on 2026-12-20.

Out of scope: the deferred items in STATE.md Deferred Items, and the owner items (Aikido key rotation, Vercel R2_ENDPOINT and Node settings). Also out of scope: eslint 10 / TypeScript 7 (peer-blocked), per-account failed-decode accounting (43 WR-04), invite revocation (IN-B06), uploads publishing immediately, and a purge-health monitor.

</domain>

<decisions>
## Implementation Decisions

### Album cover integrity (44 WR-02)
- **D-01:** Clear `Collection.coverPhotoId` wherever membership ends. Do it inside the same transaction as the write:
  - `removePhotoFromCollection` (`src/lib/collection-actions.ts`) does `updateMany({ where: { id: collectionId, coverPhotoId: photoId }, data: { coverPhotoId: null } })`.
  - The COLL-01 album-exclusivity `deleteMany` in `addPhotoToCollection` clears the cover on every other album whose cover is this photo.
  - Audit any other code path that deletes `CollectionPhoto` rows (collection delete cascades; check batch helpers) and apply the same rule.
- **D-02:** Defense in depth in `getPublicAlbumCards` (`src/lib/photo-queries.ts`): use the cover only when it is published, not trashed, and still a member of this album. Membership is checked from a selected relation, not assumed. Otherwise fall back to the first visible photo, as today.
- **D-03:** No data migration. Production has 0 albums with a cover set (SELECT 2026-12-20), so there are no stale rows to clean.

### Menu slugs (44 WR-04)
- **D-04:** `getMenuRecipes` (`src/app/(public)/my-menu/actions.ts`) validates elements, not the whole list. It drops non-strings, empty strings and slugs over 200 characters, dedupes, then caps at 200. One bad entry never empties the menu. `menuSlugsSchema` in `src/lib/schemas.ts` is changed or replaced to match; keep a hard bound on the raw array length as a DoS guard (for example 5000), rejecting only above it.
- **D-05:** `menu-provider.tsx` enforces the same bounds when reading localStorage (slug length at most 200) and caps saved items at the same 200 the server honors. Adding past the cap does not silently corrupt state. Exact UX is at Claude's discretion: refuse with a toast, or keep the newest.

### Publish inside the membership transaction (DATA-01)
- **D-06:** In `addPhotoToCollection`, the `published: true` flip moves into the membership transaction. It becomes a guarded `updateMany` on `{ id: photoId, deletedAt: null }`. If the count is 0 (trashed or vanished), the transaction rolls back and the action returns `NOT_FOUND`, so a trashed photo is never published and a membership never exists without its publish.

### Purge cleanup retry (DATA-06)
- **D-07:** Keep the D-09 order: the guarded DB delete runs first, so a concurrent Restore wins. Add an R2 orphan sweep for objects whose Photo row no longer exists. No schema change, no new table.
  - The sweep lists only the `originals/` and `derived/` prefixes and parses the photo id from the key (`originals/{albumId|unassigned}/{id}.webp`, `derived/{id}-{thumbnail|medium}.webp`).
  - It deletes an object only when all of these hold:
    - the id parses;
    - no `Photo` row exists with that id, trashed rows included;
    - no other table references the key (planner verifies, for example memorial media);
    - `LastModified` is older than a safety age, at least 24 h, so an upload whose row commits after its R2 write is never touched.
  - It is bounded per run and logs counts only, never keys.
  - It runs from the existing daily cron (`/api/cron/purge-trash`) after `purgeExpiredTrash`. The cron response adds its counts.
- **D-08:** `purgePhotos` also retries a failed `deleteImageFiles` once in the same run before counting it as failed. The sweep is the durable fallback.
- **D-09:** The sweep gets a local dry-run mode (a script or flag that lists candidate counts without deleting). It runs once against production R2 before merge, with the owner's go for that run. Credentials come from `.env.local`, values never printed. Only counts are shown to the owner.

### CI lint gate (QUAL-02)
- **D-10:** The `lint` script in `package.json` becomes `eslint --max-warnings=0`, so local runs and CI (`bun run lint` in `.github/workflows/ci.yml`) enforce the same rule. Update CLAUDE.md (local, untracked) and any test that pins the script.

### Phase 44 info items
- **D-11 (IN-01):** Under `next start` and `next dev`, the placeholder route keeps its own strict CSP. Fix the site-wide `headers()` entry in `next.config.ts` so it does not apply the conflicting CSP header to `/api/images/placeholder/:id`; the route's own header then wins everywhere. Keep the existing behavior on Vercel and add a config test.
- **D-12 (IN-02):** Derive `REQUIRED_SERVER_ENV` from `SERVER_ENV_SCHEMA` in `src/lib/env.ts`, the required keys being those whose schema rejects `undefined`. There is no hand-kept second list.
- **D-13 (IN-03):** `BETTER_AUTH_SECRET` requires at least 32 characters. This can fail boot on Vercel production and preview if a current value is shorter, so it has an **owner gate before merge**: the owner confirms that both scopes hold a value of 32 characters or more. The owner checks the length; Claude never reads the value. Planner: check whether Better Auth 1.7.30 itself already enforces or warns on length, and cite it.
- **D-14 (IN-04):** The upload form truncates the derived title to `TEXT_LIMITS.title` before sending. Server validation is unchanged.
- **D-15 (IN-05):** Correct the order comment in `src/app/api/photos/route.ts` to match the code: formData and the zod field parse run before the collection checks.
- **D-16 (IN-06):** Reordering past the 2000-id bound returns a dedicated error code with honest copy, not `INVALID_INPUT` with "refresh the page". The bound stays.
- **D-17 (IN-07):** `src/lib/auth-hooks.ts` logs `errorSummary(err)` for the invite-finalize failure.

### Dead code and drift
- **D-18:** Delete `ALT_REVIEW_SELECT` (`src/lib/alt-text-state.ts:66`) and its test-only uses.
- **D-19:** Delete `GET /api/invite/validate` (`src/app/api/invite/validate/route.ts`). It has no caller: signup uses `classifyInvite` through `signup/page.tsx` and `startInviteSignup`. It is unauthenticated and returns the invite's bound email. Move its behavioral coverage onto `classifyInvite` unit tests where it is not already covered. Update `prod-readiness.test.ts`, `production-bugs.test.ts`, `invite-validate.test.ts` and the `auth-errors.test.tsx` fetch mock. Coverage of the invite states (valid, used, expired, invalid, reservation expiry) must not drop.
- **D-20:** Fix the stale "Better Auth 1.7.29" comment in `src/lib/auth-hooks.ts:145`. Prefer wording that does not go stale, such as pointing at the pinned version and its parity test.

### Process
- **D-21 [informational]:** Produce SECURITY.md for phases 41, 42 and 44 with the gsd-secure-phase workflow, run by the orchestrator, not by an executor plan.
- **D-22:** Check whether the Phase 42 follow-up commits 07443bf (oauth-proxy errorURL re-check) and 5ad681f (review fixes) are in main, then correct STATE.md line 45. If either is missing from main, stop and report; do not cherry-pick without an owner go.
- **D-23:** This phase's PR also carries the audit doc (`.planning/v7.0-MILESTONE-AUDIT.md`, commit 4f6d0d0) and the Phase 50 roadmap commit. After execution, update the audit's tech_debt entries to resolved with commit refs.

### Claude's Discretion
- Plan split and waves (small, independent plans; files must not overlap within a wave).
- Exact sweep batch size, safety age (at least 24 h), and the dry-run entry point name.
- Copy for the new reorder error and the menu-cap message, using existing copy patterns in `src/lib/` constants.

### Carried-forward constraints
- bun only; no new dependencies (the AWS S3 client already has `ListObjectsV2Command`).
- No Prisma schema change and no migration in this phase.
- Every server action keeps `requireRole` → zod `safeParse` → typed `ActionResult`.
- Tests and fixes at the root, never suppressed.
- Stage explicit paths only; never touch the owner's uncommitted files; never push, PR or merge without an owner go per action.
- Live R2/DB runs happen sequentially on the main checkout (no worktrees), using `.env.local` without reading or printing it.
- Hermetic test runs: `env -i PATH="$PATH" HOME="$HOME" bun --no-env-file ...`.
- The repo is public: no secrets, emails, ids or object keys in commits, docs or logs.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope source
- `.planning/v7.0-MILESTONE-AUDIT.md` — the audit; every item here comes from its tech_debt list
- `.planning/phases/44-http-hardening-exposure/44-REVIEW.md` — WR-02, WR-04 and IN-01..IN-07 with file:line and suggested fixes

### Prior decisions that bind this phase
- `.planning/phases/47-correctness-data-integrity/47-CONTEXT.md` — D-06..D-10 soft delete, purge order, trash retention
- `.planning/phases/43-upload-pipeline/43-CONTEXT.md` — upload route check order and R2 key layout
- `.planning/phases/41-auth-access-lockdown/41-CONTEXT.md` — invite gate, `classifyInvite`, D-19 check order
- `.planning/STATE.md` — Key Decisions (v7.0), Deferred Items, Operations

### Code
- `src/lib/collection-actions.ts`, `src/lib/photo-queries.ts` — WR-02, D-06
- `src/app/(public)/my-menu/actions.ts`, `src/components/public/menu-provider.tsx`, `src/lib/schemas.ts` — WR-04
- `src/lib/trash.ts`, `src/lib/images.ts`, `src/app/api/cron/purge-trash/route.ts` — D-07..D-09
- `next.config.ts`, `src/app/api/images/placeholder/[id]/route.ts` — IN-01
- `src/lib/env.ts`, `src/instrumentation.ts` — IN-02, IN-03
- `src/app/api/photos/route.ts`, `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx` — IN-04, IN-05
- `src/lib/auth-hooks.ts`, `src/lib/invite.ts`, `src/app/api/invite/validate/route.ts` — IN-07, D-19, D-20
- `package.json`, `.github/workflows/ci.yml` — D-10

</canonical_refs>

<specifics>
## Specific Ideas

- The sweep's safety and correctness matter more than its speed. Tests cover:
  - a fresh object younger than the safety age;
  - an object whose Photo row is trashed but present;
  - an unparseable key;
  - keys outside the two prefixes;
  - pagination (ContinuationToken);
  - a partial DeleteObjects failure.
- The dry-run shows the owner counts by prefix and age bucket, never keys.

</specifics>

<deferred>
## Deferred Ideas

- Purge-health alerting (cron 401s or repeated failures), a possible future monitoring item next to the hydration check.
- Everything already in STATE.md Deferred Items.

</deferred>

---

*Phase: 50-v7-0-audit-tech-debt-cleanup*
*Context gathered: 2026-12-20 from the v7.0 milestone audit*
