# Phase 50: v7.0 Audit Tech Debt Cleanup - Pattern Map

**Mapped:** 2026-12-20
**Files analyzed:** 22 (new/modified)
**Analogs found:** 20 / 22 (two partial: sweep list/delete, dry-run script)

## Key Findings (answers to the orchestrator's questions)

1. **No ListObjectsV2 exists anywhere** in `src/` or `scripts/` (grep: only `DeleteObjectsCommand` in `src/lib/images.ts` and `scripts/round-trip-verify.ts`). The sweep is new code. Closest analogs: `deleteImageFiles` (Errors[] handling, error codes only), `getR2Client`/`getS3Client`/`R2_BUCKET` (client reuse), `purgePhotos` (bounded batch + counts-only logging).
2. **Only `Photo` stores R2 keys** (`originalPath`, `thumbnailPath` at `prisma/schema.prisma` lines 31-32). `Collection`, `CollectionPhoto`, `InviteToken`, `User` etc. have no key columns. No memorial-media table exists (the memorial is a `Collection` of kind surface that references `Photo` rows). So "no other table references the key" is satisfied by a single `photo.findMany({ where: { id: { in } } })` over parsed ids; the planner should note this as verified in the plan.
3. `Photo.originalPath` may be a legacy `/data/...` NAS path (see `deleteImageFiles` fallback). Sweep must treat parsed id from the key only; a Photo row is matched by id, so legacy rows are also protected.
4. No test pins the `lint` script string (`package.json:13` is `"lint": "eslint"`; `package-hygiene.test.ts` and `ci.yml` only mention lint in comments/`run: bun run lint`). D-10 needs a new assertion, add it to `src/__tests__/lib/package-hygiene.test.ts`.
5. Invite coverage: `classifyInvite` already has unit tests in `src/__tests__/lib/invite.test.ts` (lines 61-150: none for null/empty/unknown/email-less/blank, used x4 incl. fresh reservation, valid for stale reservation, expired, valid with normalized email). Deleting the route loses only the HTTP-shape tests, plus the `inviteTokenSchema` guard (covered in `schemas.test.ts` presumably).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `src/lib/r2-sweep.ts` (new; name at discretion) | service | batch | `src/lib/trash.ts` + `deleteImageFiles` in `src/lib/images.ts` | role-match |
| `src/lib/trash.ts` (modify: retry once) | service | batch | itself | exact |
| `src/app/api/cron/purge-trash/route.ts` (modify) | route | request-response | itself | exact |
| `scripts/sweep-orphans.ts` (new dry-run) | script | batch/file-I/O | `scripts/regen-thumbnails.ts` | exact |
| `src/__tests__/lib/r2-sweep.test.ts` (new) | test | batch | `src/__tests__/lib/trash.test.ts`, `src/__tests__/lib/images.test.ts` | role-match |
| `src/lib/collection-actions.ts` (modify) | service/server action | CRUD tx | itself | exact |
| `src/__tests__/lib/collection-actions.test.ts` (modify) | test | CRUD | itself | exact |
| `src/lib/photo-queries.ts` `getPublicAlbumCards` (modify) | service | CRUD read | itself (lines 103-141) | exact |
| `src/app/(public)/my-menu/actions.ts`, `src/lib/schemas.ts` (modify) | action/schema | transform | itself | exact |
| `src/components/public/menu-provider.tsx` (modify) | provider | event-driven | itself | exact |
| `package.json`, `package-hygiene.test.ts` | config/test | n/a | `package-hygiene.test.ts` | role-match |
| `next.config.ts`, `next-config.test.ts` | config/test | request-response | itself | exact |
| `src/lib/env.ts`, `env.test.ts`, `instrumentation.test.ts` | config/test | transform | itself | exact |
| `upload-form.tsx`, `api/photos/route.ts` | component/route | request-response | itself | exact |
| `src/lib/action-result.ts` + reorder copy | utility | n/a | itself | exact |
| `src/lib/auth-hooks.ts` | service | event-driven | itself (+ `error-summary.ts`) | exact |
| `src/lib/alt-text-state.ts` + test | utility | n/a | itself | exact |
| `src/app/api/invite/validate/route.ts` + 4 tests (delete/edit) | route | request-response | `invite.test.ts` | exact |

## Pattern Assignments

### Orphan sweep service (service, batch) - NEW

**Analog:** `src/lib/trash.ts` (bounded batch, counts-only) and `src/lib/images.ts`.

**R2 client + bucket reuse** (`src/lib/images.ts` lines 1-9, 44-60, 289-291): `getS3Client()` is the exported client; bucket is `process.env.R2_BUCKET` (private `R2_BUCKET()` helper is not exported; either export it or read env as `scripts/regen-thumbnails.ts` does). Add `ListObjectsV2Command` to the `@aws-sdk/client-s3` import in the new file (no new dependency).
```typescript
import "server-only";
import { DeleteObjectsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getS3Client } from "@/lib/images";
```

**Partial-failure handling to copy** (`src/lib/images.ts` 266-282): Quiet false, filter NoSuchKey/NotFound, error codes only:
```typescript
const realErrors = (result.Errors ?? []).filter(
  (e) => e.Code !== "NoSuchKey" && e.Code !== "NotFound"
);
if (realErrors.length) {
  const codes = [...new Set(realErrors.map((e) => e.Code ?? "Unknown"))].join(",");
  throw new Error(`DeleteObjects failed for ${realErrors.length} object(s): ${codes}`);
}
```
For the sweep, count `Errors.length` as `failed` instead of throwing, so one bad object does not stop the run (spec: "partial DeleteObjects failure" test).

**Key shapes to parse** (`src/lib/images.ts` ~lines 225-235 and `deleteImageFiles`): `originals/{albumId|unassigned}/{id}.webp`, `derived/{id}-thumbnail.webp`, `derived/{id}-medium.webp`. Use anchored regexes; ids are cuid (`idSchema` in `src/lib/schemas.ts`).

**Bounded + counts-only logging** (`src/lib/trash.ts` 25-26, 53-67): `export const PURGE_BATCH = 100;` and `console.error("purge: R2 cleanup failed", { id }, errorSummary(err));` The sweep must log counts only, never keys (T-47-34). Use `errorSummary`/`errorCode` from `@/lib/error-summary`.

**List shape (no analog; from SDK):** `ListObjectsV2Command({ Bucket, Prefix, ContinuationToken, MaxKeys })`; read `Contents[].Key/LastModified`, `NextContinuationToken`, `IsTruncated`. Stop at a per-run page cap. DeleteObjects max 1000 keys per call.

**Photo-row guard:** one query per page: `prisma.photo.findMany({ where: { id: { in: ids } }, select: { id: true } })` (no `deletedAt` filter, trashed rows count as existing).

### `src/lib/trash.ts` retry (D-08)

Change only the try block at lines 60-66:
```typescript
try {
  await deleteImageFiles(id, originalPath);
} catch (err) {
  failed++;
  console.error("purge: R2 cleanup failed", { id }, errorSummary(err));
}
```
to retry once inside, count failed only after second failure. Existing tests (`src/__tests__/lib/trash.test.ts`) use `mockDeleteImageFiles = vi.fn()` with `vi.mock('@/lib/images', ...)`, `prismaMock.photo.findMany/deleteMany/count`; the existing "counts failures" test must be updated (mockRejectedValue now gets 2 calls; use `mockRejectedValueOnce` x2 vs once-then-resolve).

### `src/app/api/cron/purge-trash/route.ts` (modify)

Core (lines 41-47): add sweep call after `purgeExpiredTrash()`, add counts to the log and the JSON body (both are counts-only, `NO_STORE_HEADERS`):
```typescript
const { purged, failed, remaining } = await purgeExpiredTrash();
console.info("purge-trash", { purged, failed, remaining });
if (purged > 0) revalidateTag(PUBLIC_PHOTOS_TAG, { expire: 0 });
return NextResponse.json({ purged, failed, remaining }, { headers: NO_STORE_HEADERS });
```
Look at the existing cron route test (grep `purge-trash` in `src/__tests__`) to extend; sweep failure should not 500 away the purge counts (wrap or catch with `errorSummary`).

### Dry-run script (script, batch) - `scripts/regen-thumbnails.ts`

**Copy wholesale** (lines 1-58, 100-end): header doc comment (Requires R2_* and DATABASE_URL in `.env.local`, bun auto-loads, main tree only, dry run by default, `[--apply]`), `USAGE`, unknown-arg check, `missingRegenEnv(process.env)` (names only, never values), mode banner, `try { ... } finally { await prisma.$disconnect(); }`, and the top-level catch that logs code only:
```typescript
main().catch((err) => {
  // Code only: Prisma and SDK messages can embed the Neon or R2 host.
  console.error(`regen-thumbnails failed: ${errorCode(err)}`);
  process.exit(1);
});
```
Imports use relative paths (`../src/lib/prisma`, `../src/lib/images`); the `server-only` stub is preloaded via `bunfig.toml`. The script should print counts by prefix and age bucket only, never keys. Prefer sharing the sweep core with an injected IO object (`RegenIO` in `src/lib/thumbnail-regen.ts` is the DI analog; it makes the sweep unit-testable without mocking the SDK).

### `src/lib/collection-actions.ts` (D-01, D-06)

**Transaction/lock pattern** (lines 124-148, in `addPhotoToCollection`):
```typescript
await prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT 1 FROM "Collection" WHERE "id" = ${collectionId} FOR UPDATE`;
  const { _max } = await tx.collectionPhoto.aggregate({ where: { collectionId }, _max: { sortOrder: true } });
  if (target.kind === "album") {
    await tx.collectionPhoto.deleteMany({
      where: { photoId, collectionId: { not: collectionId }, collection: { is: { kind: "album" } } },
    });
  }
  await tx.collectionPhoto.create({ data: { collectionId, photoId, sortOrder: nextSortOrder(_max.sortOrder) } });
});
await prisma.photo.update({ where: { id: photoId }, data: { published: true } });   // line 149: move INTO the tx (D-06)
```
- D-06: replace line 149 with `const { count } = await tx.photo.updateMany({ where: { id: photoId, deletedAt: null }, data: { published: true } }); if (count === 0) throw <sentinel>` inside the tx, mapped to `actionError("NOT_FOUND")` in the catch (existing catch at 151-157 maps P2003/P2025 to NOT_FOUND; use a module-local sentinel error or return a flag from the tx and rollback via throw). `prismaMock.photo.updateMany` already exists in the mock.
- D-01 album-exclusivity: before that `deleteMany`, add `tx.collection.updateMany({ where: { id: { not: collectionId }, kind: "album", coverPhotoId: photoId }, data: { coverPhotoId: null } })`.
- D-01 remove: `removePhotoFromCollection` (161-185) currently does a plain `prisma.collectionPhoto.delete` with P2025 -> NOT_FOUND. Convert to `prisma.$transaction(async (tx) => { await tx.collectionPhoto.delete(...); await tx.collection.updateMany({ where: { id: collectionId, coverPhotoId: photoId }, data: { coverPhotoId: null } }); })`, keeping the P2025 catch.
- **Other deletion paths audited:** only two `collectionPhoto.delete*` calls in non-test source (lines 136, 176). `deleteCollection` (388-402) deletes the Collection itself (cascade), no stale cover. Photo purge in `trash.ts` cascades CollectionPhoto and `onDelete: SetNull` nulls cover (schema line ~70). A trashed (soft-deleted) photo stays a member, handled by D-02 read-side check. `setCollectionCover` flow: `COVER_NOT_IN_COLLECTION` exists in `action-result.ts`, so cover-setting already checks membership (see `updateCollection` ~330-380).

**Tests to extend** (`src/__tests__/lib/collection-actions.test.ts`): helpers at 96-110 (`SQL text of n-th $queryRaw`, lock-first assertion), `describe('addPhotoToCollection')` at 141 (passthrough `$transaction` via `passthroughTransaction`; `prismaMock.$queryRaw.mockResolvedValue([])`), "sets photo published: true" at 203 (currently asserts `photo.update`; change to `photo.updateMany` inside tx), "does NOT call photo.update" at 430 for remove, and `describe('removePhotoFromCollection')` at 413 (currently single `delete`; needs `$transaction` passthrough + `collection.updateMany` assertion). Check `prismaMock.collection.updateMany` exists in `src/__tests__/mocks/prisma.ts`; add if missing.

### `src/lib/photo-queries.ts` `getPublicAlbumCards` (D-02)

Current (lines 107-138): selects `coverPhoto: { select: { id, published, deletedAt } }` and uses it if `published && deletedAt === null`. Add a membership relation to the select, e.g. `photos: { where: { photoId: <cover> } }` cannot reference the sibling field in Prisma, so select a second `photos` slice is not possible. Options: select `coverPhotoId: true` and a distinct relation key `photos` with `select: { photoId: true }` over `PUBLISHED_PHOTO` members (bounded), or a follow-up `collectionPhoto.findMany({ where: { OR: pairs } })`. Existing pieces to reuse: `PUBLISHED_PHOTO`, `BY_SORT_ORDER`, `_count`. Tests: `src/__tests__/lib/photo-queries.test.ts`.

### Menu slugs (D-04, D-05)

`src/lib/schemas.ts:73`: `export const menuSlugsSchema = z.array(z.string().min(1).max(200)).max(500);`
`src/app/(public)/my-menu/actions.ts` 28-33: `safeParse` -> `[]` on failure, then `Array.from(new Set(parsed.data)).slice(0, 200)`. Replace with: schema `z.array(z.unknown()).max(5000)` for the DoS guard, then filter strings `1..200`, dedupe, cap 200. Tests: `src/__tests__/lib/my-menu-actions.test.ts`, `src/__tests__/lib/schemas.test.ts`. Provider (`menu-provider.tsx`): localStorage read at ~line 31, write at ~74; add `MENU_MAX = 200` constant shared with the action and slug length 200 filtering on read; toast refusal pattern: grep `toast` in `src/components/public` for the existing sonner usage.

### `next.config.ts` (D-11)

Current single rule (`source: "/:path*"`, lines 56-75) with six headers; test `src/__tests__/lib/next-config.test.ts` lines 13-40 asserts `rules` has length 1 and `rules[0].source === '/:path*'`, exactly six keys. Placeholder route sets its own CSP at `src/app/api/images/placeholder/[id]/route.ts:23`. Fix with a Next `source` that excludes the placeholder: `"/((?!api/images/placeholder/).*)"`-style negative lookahead (path-to-regexp syntax in Next `source`; verify with a regex test), or split into two rules (site-wide without CSP on the placeholder path). The existing test helper `rule()` will need updating (length and source assertions); add a test that the site-wide rule's regex does not match `/api/images/placeholder/abc` but matches `/`, and that every other header still applies to the placeholder path (nosniff, DENY etc.) if two rules are used. Keep Vercel behavior unchanged.

### `src/lib/env.ts` (D-12, D-13)

`REQUIRED_SERVER_ENV` (lines 10-20) is a hand list; `SERVER_ENV_SCHEMA` (31-52) holds the truth. Derive: `Object.entries(SERVER_ENV_SCHEMA.shape).filter(([, s]) => !s.safeParse(undefined).success).map(([k]) => k)`; keep `as const`-ish typing as `string[]`. Consumers/tests that pin it: `src/__tests__/lib/env.test.ts` (line 40: `invalid` equals sorted REQUIRED; line 78: CRON_SECRET not in it), `src/__tests__/lib/instrumentation.test.ts` line 7 (`for (const name of REQUIRED_SERVER_ENV)`). Add a test asserting the derived list equals the current nine names. D-13: change `BETTER_AUTH_SECRET: required` to `z.string().trim().min(32)`; analog for length rule is `CRON_SECRET` at line 51 (`z.string().trim().min(32).optional()`), env.test fixtures will need a 32+ char fabricated secret in the "valid env" helper.

### `package.json` lint (D-10)

`package.json:13`: `"lint": "eslint"` -> `"lint": "eslint --max-warnings=0"`. CI line `.github/workflows/ci.yml:71` `run: bun run lint` unchanged. Add a test beside existing script assertions in `src/__tests__/lib/package-hygiene.test.ts` (read package.json via fs, as that file does at ~line 126 for CI node version). CLAUDE.md (local, untracked): update the Commands/Testing wording, do not commit.

### IN-04 / IN-05 / IN-06 / IN-07

- IN-04: `upload-form.tsx:226` `body.append("title", baseName(entry.file.name));` -> truncate to `TEXT_LIMITS.title` (defined in `src/lib/schemas.ts` ~line 5-12; imported in `collection-actions.ts`).
- IN-05: comment at `src/app/api/photos/route.ts:101-105` says "(401 -> 403 -> 404/403 -> 409 -> body validation); every check that reads the body ... runs after the collection checks". Code runs `formData()` (115-117) and field parse (138-142) before collection checks. Reword to match.
- IN-06: error codes live in `src/lib/action-result.ts` `ACTION_ERROR_CODES` (add e.g. `TOO_MANY_PHOTOS`); bound is `photoIdListSchema = z.array(idSchema).min(1).max(2000)` at `src/lib/schemas.ts:52`; in `reorderCollectionPhoto` (collection-actions.ts ~187-195) the parse failure currently maps to `INVALID_INPUT` at line 194; distinguish the too-big case. Copy for error codes: grep the code map consumer (`dashboard` copy constants in `src/lib/`) for `COVER_NOT_IN_COLLECTION` to find where to add copy; likely also a copy-completeness test.
- IN-07: `src/lib/auth-hooks.ts:289` `console.error("[auth] invite finalize failed", err);` -> `console.error("[auth] invite finalize failed", errorSummary(err));` with `import { errorSummary } from "@/lib/error-summary"` (as used in `src/lib/trash.ts`).
- D-20: stale comment `src/lib/auth-hooks.ts:145` "written against Better Auth 1.7.29".

### Dead code (D-18, D-19)

- D-18: delete `ALT_REVIEW_SELECT` (`src/lib/alt-text-state.ts:66-74`); test-only use at `src/__tests__/lib/alt-text-state.test.ts` lines 6 (import) and 97 (assertion `Object.keys(ALT_REVIEW_SELECT)...`).
- D-19: delete `src/app/api/invite/validate/route.ts`; edit `src/__tests__/api/invite-validate.test.ts` (delete file), `src/__tests__/prod-readiness.test.ts` (import line 68, helper at ~76, plus header comment line 5), `src/__tests__/production-bugs.test.ts` (import line 75, helper ~97), `src/__tests__/components/auth-errors.test.tsx` line 68 (fetch mock branch for `/api/invite/validate`). Coverage destination: `src/__tests__/lib/invite.test.ts` `describe('classifyInvite')` lines 61-150 already covers every state; only add cases if the deleted tests assert a state not listed there (e.g. token-length bound is `inviteTokenSchema` at `schemas.ts:74`, test in schemas.test.ts or signup tests).

## Shared Patterns

### Counts-only, key-free logging
**Source:** `src/lib/error-summary.ts` (`errorCode`, `errorSummary`), `src/lib/trash.ts` lines 60-66, `scripts/regen-thumbnails.ts` lines 108-112.
**Apply to:** sweep service, cron route, dry-run script, retry. Log ids/counts and sanitized codes only (repo is public; T-47-34).

### Cron/route no-store responses
**Source:** `src/app/api/cron/purge-trash/route.ts` (`NO_STORE_HEADERS` from `@/lib/image-cache`).

### Server action chain
**Source:** `collection-actions.ts` (`requireRole(EDIT_ROLES)` -> `idSchema.safeParse` -> `actionError("INVALID_INPUT")` -> `loadCollection` -> permission -> mutation -> `prismaErrorCode` map -> `revalidateSurfaces()` -> `actionOk()`).

### Script env safety
**Source:** `scripts/regen-thumbnails.ts`: `missingRegenEnv` prints names only; never print endpoint/bucket; run on main checkout only; run hermetic tests with `env -i PATH="$PATH" HOME="$HOME" bun --no-env-file ...`.

### Prisma-mock testing
**Source:** `src/__tests__/mocks/prisma.ts` (`prismaMock`, `passthroughTransaction`), `trash.test.ts` (`vi.mock('@/lib/images', ...)`). The sweep test should mock `@/lib/images` `getS3Client` to return `{ send: vi.fn() }` and branch on `command.constructor.name` or `instanceof ListObjectsV2Command`. See `src/__tests__/lib/images.test.ts` for existing S3 mocking style.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| ListObjectsV2 pagination in the sweep | service | batch | No ListObjectsV2 usage anywhere; use SDK semantics (ContinuationToken) |
| Sweep age-bucket dry-run output | script | batch | New output shape; follow regen-thumbnails summary line style |

## Metadata

**Analog search scope:** `src/lib`, `src/app/api`, `scripts`, `src/__tests__/{lib,api,components}`, `prisma/schema.prisma`, `next.config.ts`, `package.json`, `.github/workflows/ci.yml`, `vercel.json`
**Process check (D-22):** commits 07443bf and 5ad681f are both reachable from `main` (git branch --contains lists main), so no stop-and-report is needed; STATE.md line 45 only needs correcting.
**Pattern extraction date:** 2026-12-20
