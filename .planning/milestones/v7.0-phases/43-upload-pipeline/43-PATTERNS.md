# Phase 43: Upload Pipeline - Pattern Map

**Mapped:** 2026-12-11
**Files analyzed:** 27 (11 new source/test-support, 6 modified source, 10 new tests, 5 modified tests; some counted once per group)
**Analogs found:** 25 / 27 (2 partial: browser prep helpers, Chicago day helper)

Sources: 43-CONTEXT.md, 43-RESEARCH.md (Orchestrator Verification wins), 43-UI-SPEC.md. Repo is PUBLIC: no secrets in excerpts or docs.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/app/api/photos/route.ts` (modify) | route handler | request-response, file-I/O | itself (existing check order) | exact (self) |
| `src/lib/images.ts` (modify) | service | transform + file-I/O (R2) | itself | exact (self) |
| `src/lib/image-sniff.ts` (new) | utility (pure) | transform | `src/lib/permissions.ts` (pure, no-import predicates) | role-match |
| `src/lib/upload-limits.ts` (new) | utility/service | CRUD (count) | `src/lib/featured.ts` + route Featured count check | role-match |
| `src/lib/taken-at.ts` (new) | utility (pure) | transform | `src/lib/permissions.ts` | role-match |
| `src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts` (new) | utility (browser) | transform | none (no browser-API helper exists) | no analog |
| `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx` (modify) | component (client) | request-response, event-driven | itself + `photo-actions.tsx` (toast/Alert use) | exact (self) |
| `src/lib/dashboard-actions.ts` `deletePhoto` (modify) | server action | CRUD | itself (:78-98) | exact (self) |
| `src/lib/collection-actions.ts` (modify, only if cover handling needed) | server action | CRUD | itself `deleteCollection` :254-263 | exact (self) |
| `prisma/schema.prisma` (modify) | model | CRUD | `CollectionPhoto` relation (:44-53) | exact |
| `prisma/migrations/<ts>_cover_photo_fk_upload_index/migration.sql` (new) | migration | batch | `20261206210000_add_collection_created_by/migration.sql` | exact |
| `scripts/regen-thumbnails.ts` (new) | script | batch, file-I/O | `scripts/round-trip-verify.ts` | role-match |
| `next.config.ts` (modify) | config | n/a | itself :60-63 | exact (self) |
| `src/__tests__/lib/images.test.ts` (rewrite) | test | unit | itself (S3 mock block) | exact (self) |
| `src/__tests__/prod-readiness.test.ts` (modify :86-95) | test | static source scan | itself | exact (self) |
| `src/__tests__/lib/next-config.test.ts` (modify :18-20) | test | static | itself | exact (self) |
| `src/__tests__/production-bugs.test.ts` (modify :291-340) | test | unit | itself | exact (self) |
| `src/__tests__/lib/dashboard-actions.test.ts` (extend `deletePhoto`) | test | unit | itself :222-239 | exact (self) |
| `src/__tests__/api/photos-upload-authz.test.ts` (adjust) | test | route unit | itself | exact (self) |
| `src/__tests__/api/photos-upload-validation.test.ts` (new) | test | route unit | `photos-upload-authz.test.ts` | exact |
| `src/__tests__/api/photos-upload-limits.test.ts` (new) | test | route unit | `photos-upload-authz.test.ts` | exact |
| `src/__tests__/api/photos-upload-atomic.test.ts` (new) | test | route unit | `photos-upload-authz.test.ts` | exact |
| `src/__tests__/lib/image-sniff.test.ts`, `taken-at.test.ts`, `upload-limits.test.ts`, `cover-photo-fk.test.ts` (new) | test | pure unit | `src/__tests__/lib/permissions.test.ts` / `next-config.test.ts` (node env + static) | role-match |
| `src/__tests__/components/prepare-image.test.ts` (new) | test | pure unit | `src/__tests__/components/photo-actions.test.tsx` (pure model section) | role-match |
| `src/__tests__/components/upload-form.test.tsx` (new) | test | component | `src/__tests__/components/photo-actions.test.tsx` | exact |
| `src/__tests__/mocks/prisma.ts` | test support | n/a | no change needed (`photo.count/create/delete` exist) | n/a |

## Pattern Assignments

### `src/app/api/photos/route.ts` (route handler, request-response)

Analog is the file itself; the hardening inserts into the existing order. Keep: 401 (:71-74), banned 403 + `revokeBannedSessions` (:78-84), `actorFromSession` (:87), then add Content-Length precheck, `formData()` (:90-98), then file checks, then collection 404/403/409 (:132-165), then NEW rate limit, then buffer read.

**Imports to extend** (lines 1-16):
```typescript
import { NextRequest, NextResponse } from "next/server";
import { getSession, isBannedSession, revokeBannedSessions } from "@/lib/session";
import prisma from "@/lib/prisma";
import { processImage } from "@/lib/images";
import { randomUUID } from "crypto";
import { PERMISSION_DENIED_MESSAGE } from "@/lib/action-result";
import { actorFromSession, canMutateCollection } from "@/lib/permissions";
import { FEATURED_SLUG, FEATURED_MAX, FEATURED_FULL_MESSAGE } from "@/lib/featured";
```
Add: `sniffImageType` from `@/lib/image-sniff`, `checkUploadLimits` from `@/lib/upload-limits`, `parseTakenAt` from `@/lib/taken-at`, `deleteImageFiles` from `@/lib/images`.

**Constants to change** (:18-29): `MAX_FILE_SIZE` 20 MB -> 4 MB and `export` it (so `production-bugs.test.ts` imports it); delete `ALLOWED_TYPES` (heic/heif removed, MIME no longer decides). NOTE the authz test mocks `@/lib/images` with only `processImage`; adding `deleteImageFiles` to the route means that mock factory must add `deleteImageFiles` (vi.mock returns only listed keys).

**Error-response shape (copy everywhere, UI-copy strings)** (:94-97, :138-141):
```typescript
return NextResponse.json({ error: "Collection not found" }, { status: 404 });
```
New 429: `NextResponse.json({ error, code }, { status: 429, headers: { "Retry-After": String(n) } })`.

**Featured count + check-order location for rate limit** (:152-164): insert limit check immediately after this block (before `photoId = randomUUID()` at :168).

**Core process pattern to replace** (:167-222): existing `processImage` try/catch returns 500 "Failed to process image" (:175-189) - keep; replace `photo.create` + separate `collectionPhoto.create` with one nested create, wrapped in try/catch with compensating delete:
```typescript
// existing sortOrder source, :211-214
const sortOrder = await prisma.collectionPhoto.count({ where: { collectionId } });
```
Target shape (RESEARCH Pattern 5):
```typescript
let photo;
try {
  photo = await prisma.photo.create({
    data: { id: photoId, /* ...existing fields..., takenAt: parseTakenAt(raw, new Date()) */
      uploadedById: session.user.id,
      ...(collectionId ? { collections: { create: { collectionId, sortOrder } } } : {}) },
  });
} catch (err) {
  console.error("Photo save failed:", err);
  await deleteImageFiles(photoId, imageMetadata.originalPath).catch((e) => console.error("compensating delete failed", e));
  return NextResponse.json({ error: "Failed to save photo" }, { status: 500 });
}
```
IMPORTANT test impact: `photos-upload-authz.test.ts:131-133,146` asserts `prismaMock.collectionPhoto.create` is called with `{collectionId, sortOrder}` and `:204` asserts it is NOT called when no collection. With nested create those assertions move to `photo.create.mock.calls[0][0].data.collections.create`. Plan must update that test (or keep two writes inside `prisma.$transaction`; the mock already supports `$transaction` as seen in dashboard-actions.test.ts:56-58 but authz test does not set it). Nested create is the RESEARCH recommendation.

**Request mock shape for route tests**: route tests pass `{ formData: async () => fd } as unknown as NextRequest` (authz test :32-37) - there is NO `headers` on this stub. The new Content-Length precheck MUST tolerate `request.headers` being undefined (`request.headers?.get(...)`) or the existing 13 authz tests break; new validation tests should build a request with `headers: new Headers({'content-length': ...})`.

**Existing exported-for-test pattern** (:42-50): `resolvePublished` is exported and tested directly in `photos-published-default.test.ts`. Export `MAX_FILE_SIZE` the same way.

---

### `src/lib/images.ts` (service, transform + R2 file-I/O)

Analog: itself. Keep `normalizeR2Endpoint` (:25-40), `getR2Client` (:42-55), `resolveImageKey` (:203-221), `deleteImageFiles` (:232-266), `getS3Client` (:271). Changes confined to `processImage` (:114-194) and removal of `extractExifDate` (:72-100).

**Imports** (:1-6) keep as-is (`sharp`, `S3Client`, `PutObjectCommand`, `DeleteObjectsCommand`).

**Core to replace** - current 3-decode shape (:134-184) becomes RESEARCH Pattern 1 (single decode -> raw buffer -> three encodes). Keep key layout (:127-129) and `ContentType: "image/webp"` Put shape (:145-152). Thumbnail 400 -> 800, still width-only (`resize({ width: 800, withoutEnlargement: true })`, Open Question 1 resolved width-only); original becomes `fit: "inside"` 2400x2400.

**Compensating cleanup in `processImage`**: track written keys; on any failure call the existing batch-delete (reuse `deleteImageFiles(photoId, originalKey)` semantics: it ignores NoSuchKey, throws on real errors, so `.catch(log)` it) then rethrow.

**Return shape** (:186-193) keeps `ImageMetadata`; `takenAt` field leaves the interface (server no longer parses EXIF; takenAt comes from the form field). Authz test mock (:50-56) still returns `takenAt: null`; harmless but route must stop reading `imageMetadata.takenAt` (:205).

**Test guard impact**: `prod-readiness.test.ts:86-95` counts `.rotate()` >= `.resize(`; after refactor 1 rotate vs 3 resizes fails. Replace per RESEARCH with a regex assert of exactly one `sharp(buffer` followed by `.rotate()`.

---

### `src/lib/image-sniff.ts` (utility, pure transform)

**Analog:** `src/lib/permissions.ts` header convention (:1-5): "pure ... No imports, no prisma, no directives" and typed exports.
```typescript
// Phase 41 (D-06..D-09): pure, client-safe permission predicates.
// No imports, no prisma, no directives ...
export type Role = "owner" | "admin" | "member";
```
Copy: header comment explaining purity, named type export + pure function. Body: RESEARCH Pattern 2 (`sniffImageType(b: Uint8Array): "jpeg"|"png"|"webp"|"gif"|null`). Test bytes from authz test (`[0xff,0xd8,0xff]`, authz :34) must sniff as jpeg.

### `src/lib/taken-at.ts` (utility, pure transform)

Same pure-module convention as `permissions.ts`. Implements `parseTakenAt(raw: string|null, now: Date): Date|null` (RESEARCH Pitfall 4: regex `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$`, `new Date(raw+"Z")`, round-trip `toISOString().slice(0,19) === raw`, year >= 1900, <= now+1 day) and `exifDateToTakenAt` (client-safe, reused by `prepare-image.ts`). Header comment must carry the D-06 wall-clock/UTC-label convention ("format with timeZone: 'UTC'").

### `src/lib/upload-limits.ts` (utility/service, CRUD count)

**Analog (count style + constants module):** route Featured check (route.ts:154-164) and `src/lib/featured.ts` (constants `FEATURED_MAX`, `FEATURED_FULL_MESSAGE`, imported as a pair).
```typescript
if (collection.slug === FEATURED_SLUG) {
  const count = await prisma.collectionPhoto.count({ where: { collectionId } });
  if (count >= FEATURED_MAX) { return NextResponse.json({ error: FEATURED_FULL_MESSAGE }, { status: 409 }); }
}
```
Copy: export named constants + message strings (`UPLOAD_DAILY_MAX = 300`, `UPLOAD_BURST_MAX = 30`, daily message exactly "Daily upload limit reached (300). Try again tomorrow.", burst message from UI-SPEC), `chicagoDayStart` (RESEARCH Pattern 4, verified across DST), and `checkUploadLimits(prismaClient, actor, now)` returning `null | { error, code, retryAfter }`. Use `prisma.photo.count({ where: { uploadedById, createdAt: { gte } } })` (`photo.count` already in prisma mock). Owner (`actor.role === "owner"`) skips daily only. The route maps the result to the 429 response so the lib stays NextResponse-free (testable like `permissions.ts`).

---

### `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx` (client component, request-response + state machine)

**Analog:** itself (rewrite per UI-SPEC). Sibling client components for conventions: `photo-actions.tsx` (toast usage, shadcn imports; see its test for the mocking style).

**Imports to keep** (:1-14):
```typescript
"use client";
import Image from "next/image";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
```
Add: `Link from "next/link"` (replaces plain `<a>` at :224-229), `useEffect, useMemo`, lucide `Loader2, Check, CircleAlert`, helpers from `./prepare-image`.

**FormData fields to keep** (:55-61): `file`, `collectionId` (guard `!== "__none__"`), `published: "true"`, `title: file.name.replace(/\.[^/.]+$/, "")`; ADD `takenAt` (only when non-null) from `prepareFile`. The uploaded file is the prepared JPEG `Blob` wrapped as a `File` with the original-derived name.

**Existing fetch skeleton to restructure** (:63-78): replace `res.json().catch(() => ({ error: "Upload failed" }))` (:73-74) with `classifyResponse(res)` (RESEARCH Code Examples) checking `res.status === 413` BEFORE parsing; never emit bare "Upload failed".

**Existing result/alert markup to keep with spacing change** (:183, :188): `bg-success/10 border border-success/25 rounded-lg px-4 py-3 text-sm text-success` and destructive equivalent; UI-SPEC changes `py-3` -> `py-4` and adds `role="alert"` / `role="status"`. Do not switch to the shadcn `Alert` component (UI-SPEC says reuse only Button/Progress/Select/sonner/Link/Image); the `Alert` file exists at `src/components/ui/alert.tsx` with matching destructive tokens (:13) if the planner prefers.

**Existing toast convention** (:88-89) keep exactly:
```typescript
if (uploaded > 0) toast.success(`${uploaded} photo${uploaded !== 1 ? "s" : ""} uploaded`);
if (failed > 0) toast.error(`${failed} upload${failed !== 1 ? "s" : ""} failed`);
```
**Existing progress block** (:170-177): `<Progress value=... />` + `text-xs text-muted-foreground` caption; becomes `Uploading {finished} of {total}...` with `role="status" aria-live="polite"`.

**Remove:** dead `const [, setError]` (:33, :40, :49); inline `URL.createObjectURL` in render (:149); index keys (:145, :194). Blob URL effect: RESEARCH Pattern 8 (create in effect keyed on file list, return cleanup revoking).

**Preview tile classes to keep** (:146): `aspect-square bg-card border border-border rounded-lg overflow-hidden` (+ `relative`); grid `grid grid-cols-4 gap-2` (:142). `next/image` with `unoptimized` stays (:154).

**Input accept** (:129) stays unchanged (HEIC still pickable).

---

### `src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts` (browser utility, transform)

**No codebase analog** (no existing canvas/createImageBitmap/dynamic-import helper). Use RESEARCH Pattern 7 + Code Examples. Conventions to copy from the repo: pure helpers exported separately from browser-API functions so tests cover them in happy-dom (`computeTargetSize`, `exifDateToTakenAt`, `classifyResponse`, HEIC brand sniff). Package imports must be dynamic (`await import("heic-to")`, `await import("exifr/dist/lite.esm.mjs")`) and need the `declare module` shim (Orchestrator Verification row 4). File lives next to `upload-form.tsx` per RESEARCH structure; it is client-only, add `// client-only` comment, no `"use server"`.

---

### `src/lib/dashboard-actions.ts` `deletePhoto` (server action, CRUD)

**Analog:** itself. Current (:78-98):
```typescript
export async function deletePhoto(id: string): Promise<ActionResult> {
  await requireRole(["owner", "admin"]);
  const photo = await prisma.photo.findUnique({ where: { id }, select: { originalPath: true, thumbnailPath: true } });
  if (!photo) return actionError("NOT_FOUND");
  await prisma.photo.delete({ where: { id } });
  if (photo.originalPath) { await deleteImageFiles(id, photo.originalPath); }   // unguarded throw
  revalidatePath("/dashboard/photos");
  revalidatePath("/photos");
  return actionOk();
}
```
Change only the R2 step to `try { await deleteImageFiles(...) } catch (e) { console.error("deletePhoto: R2 cleanup failed (orphans)", { id, originalPath: photo.originalPath }, e); }` so revalidate and `actionOk()` always run (RESEARCH Pattern 5). Error-contract convention: expected failures return `actionError(code)`, never throw (header comment :12-13). FK `onDelete: SetNull` clears covers; no code change to clear `coverPhotoId`.

### `src/lib/collection-actions.ts` (server action)

**Analog:** `deleteCollection` (:254-263) which relies on schema cascade ("CollectionPhoto rows cascade"). Likely no code change: FK is DB-level. `updateCollection` already writes `coverPhotoId` (:247); after the FK, an invalid photo id will now throw a Prisma FK error (P2003) - planner should check whether `updateCollection` should map that to `actionError("INVALID_INPUT")` or `NOT_FOUND` (use the same `actionError` convention). Existing test `collection-actions.test.ts:607-625` covers cover updates.

---

### `prisma/schema.prisma` (model)

**Analog for relation form** (:44-53):
```prisma
model CollectionPhoto {
  collectionId String
  collection   Collection @relation(fields: [collectionId], references: [id], onDelete: Cascade)
  photoId      String
  photo        Photo      @relation(fields: [photoId], references: [id], onDelete: Cascade)
```
Current Photo (:11-27, `@@index([uploadedById])`, `@@index([published])`, `collections CollectionPhoto[]`) and Collection (:29-42, `coverPhotoId String?` at :35, `@@index([createdById])`). Apply RESEARCH Pattern 6 verbatim: `coverOf Collection[] @relation("CollectionCover")` on Photo; `coverPhoto Photo? @relation("CollectionCover", fields: [coverPhotoId], references: [id], onDelete: SetNull)` on Collection; add `@@index([uploadedById, createdAt])` and `@@index([coverPhotoId])`. Claude may run `npx prisma generate` and `prisma validate`, NEVER `migrate`/`db push`.

### `prisma/migrations/<ts>_cover_photo_fk_upload_index/migration.sql` (migration)

**Analog:** `prisma/migrations/20261206210000_add_collection_created_by/migration.sql` (whole file, 18 lines). Copy: leading `--` comment block naming the phase/decision, "Hand-authored; applied by the owner ..., never automatically.", `-- AlterTable` / `-- CreateIndex` section headers, quoted mixed-case identifiers.
```sql
-- Phase 41 (D-08): album ownership.
-- ...
-- Hand-authored; applied by the owner (plan 41-08), never automatically.

-- CreateIndex
CREATE INDEX "Collection_createdById_idx" ON "Collection"("createdById");
```
Use folder timestamp later than `20261206210000` (e.g. `20261211120000_cover_photo_fk_upload_index`). SQL body = RESEARCH Pattern 6 (2 CREATE INDEX + `ALTER TABLE "Collection" ADD CONSTRAINT "Collection_coverPhotoId_fkey" FOREIGN KEY ("coverPhotoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;`), verified byte-for-byte against `prisma migrate diff`. Include the dangling-cover pre-check SELECT in the header comment.

---

### `scripts/regen-thumbnails.ts` (script, batch + R2 file-I/O)

**Analog:** `scripts/round-trip-verify.ts`.

**Header/usage doc convention** (:1-22): block comment with purpose, requirements ("Requires ... in .env.local"), "Usage: bun run scripts/...".

**Imports** (:24-32):
```typescript
import { readFileSync } from "fs";
import { randomUUID } from "crypto";
import { S3Client, GetObjectCommand, DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { processImage, normalizeR2Endpoint } from "../src/lib/images";
import type { Readable } from "stream";
```
Relative `../src/lib/...` imports (not `@/`), since run by bun directly. Prefer `getS3Client()` from `../src/lib/images` (:271) over rebuilding the client; the verifier rebuilds it only to exercise `normalizeR2Endpoint`. DB access via `../src/lib/prisma` default export (RESEARCH).

**Stream-to-buffer read pattern** (:74-82):
```typescript
const resp = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: meta.thumbnailPath }));
const chunks: Uint8Array[] = [];
for await (const chunk of resp.Body as Readable) { chunks.push(chunk as Uint8Array); }
const bytes = Buffer.concat(chunks);
```
**Entrypoint/error convention** (:115-118):
```typescript
main().catch((err) => { console.error("round-trip-verify FAILED:", err); process.exit(1); });
```
**try/finally cleanup guard** (:72, :95-112) - not needed for regen (no deletes) but per-photo try/catch continue + summary is the equivalent. Add `--apply` flag (dry-run default), cursor pagination, skip `/data/` originals (matches `resolveImageKey` :215), sequential. Bucket via `process.env.R2_BUCKET!` (:55). Do not print endpoint/credentials (public repo). Other scripts in `scripts/` (`verify-db-state.ts`, `fix-photo-data.ts`) are DB-script siblings worth a glance for prisma-import style.

Shared thumbnail builder: export a pure `buildThumbnail(buf)` from `images.ts` (or inline) so tests cover it (RESEARCH Validation row D-03).

### `next.config.ts` (config)

**Analog:** itself (:60-63):
```typescript
experimental: {
  agentUpgrade: false,
  serverActions: {
    bodySizeLimit: "10mb", // Allow photo uploads
  },
```
Remove the `serverActions` block (default 1 MB) with a comment citing Phase 43; no Server Action receives a file. Keep style: each setting carries a comment citing the decision id.

---

## Test Pattern Assignments

### `src/__tests__/api/photos-upload-{validation,limits,atomic}.test.ts` (new; route unit)

**Analog:** `src/__tests__/api/photos-upload-authz.test.ts` (exact). Copy its harness verbatim.

**Hoisted mocks + module mocks** (:4-24):
```typescript
const { getSessionMock, processImageMock } = vi.hoisted(() => ({ getSessionMock: vi.fn(), processImageMock: vi.fn() }));
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: getSessionMock } } }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/images', () => ({ processImage: processImageMock }));   // add deleteImageFiles mock for atomic test
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
import { POST } from '@/app/api/photos/route';
```
**Session/request helpers** (:26-37): `session(role, id, banned)` and `request(collectionId?)` building FormData with a `File` of `[0xff,0xd8,0xff]`. Extend `request()` to accept `{ takenAt, bytes, type, headers }` for validation tests (HEIC bytes `ftyp`, renamed non-image with `type: 'image/jpeg'`, oversize via `content-length` header).

**beforeEach reset block** (:47-68): `mockReset()` per mock and `photo.create.mockImplementation(async ({data}) => ({...data, createdAt: new Date(...)}))`. For limits tests add `prismaMock.photo.count.mockReset()` and mock resolved values per call (burst first, then daily; `mockResolvedValueOnce` order must match route order). Assert order: 404/403/409 take precedence and `processImageMock` not called (pattern at :101, :110, :120).

**Banned-path assertion style** (:78-86) for check-order tests.

### `src/__tests__/api/photos-upload-authz.test.ts` (adjust)
Must still pass: update `collectionPhoto.create` assertions (:131-133, :146, :204) for nested create; add `photo.count` default (`mockResolvedValue(0)`) in `beforeEach` since the route now calls `prisma.photo.count` for limits (the mock `count` returns undefined -> `undefined >= 30` is false, so it passes by accident; set it explicitly). Add `deleteImageFiles` to the `@/lib/images` factory.

### `src/__tests__/lib/images.test.ts` (rewrite)
**Analog:** itself. Keep the S3 mock block (:29-67; `S3ClientMock` capturing endpoint, `PutObjectCommandMock`, `DeleteObjectsCommandMock`, `mockSend`) and the `normalizeR2Endpoint`/`deleteImageFiles` describes untouched. Drop the sharp mock (:3-26, :69+) - the chained fake (`metadata/rotate/resize/webp/toBuffer`) cannot model `.raw()` + `resolveWithObject`. Per RESEARCH Pitfall 8 use REAL sharp with a tiny generated JPEG and add `// @vitest-environment node` (pattern at `next-config.test.ts:1`). Update old assertions: `resize(2400, null, ...)`/`400` (:112-114) -> output widths 2400 long edge / 1200 / 800; rotate-count test (:116-124) -> assert one decode. Remove `extractExifDate` tests. Add mid-put failure cleanup and `limitInputPixels` rejection tests.

### `src/__tests__/prod-readiness.test.ts` (modify :86-95)
Current guard:
```typescript
const resizeCount = (images.match(/\.resize\(/g) || []).length;
const rotateCount = (images.match(/\.rotate\(\)/g) || []).length;
expect(resizeCount).toBeGreaterThan(0);
expect(rotateCount).toBeGreaterThanOrEqual(resizeCount);
```
Replace with: exactly one `sharp(buffer` match, and it matches `/sharp\(buffer[^)]*\)\s*\.rotate\(\)/` (note `sharp(buffer, { limitInputPixels: ..., failOn })` contains `)` only at the end so `[^)]*` works only if the options object has no parentheses; keep the options literal paren-free). Retain the explanatory comment (:82-85) about EXIF orientation.

### `src/__tests__/lib/next-config.test.ts` (modify :18-20)
Replace
```typescript
it('keeps the 10mb Server Action body limit for photo uploads', () => {
  expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe('10mb');
});
```
with an assertion that `bodySizeLimit` is `undefined` (key removed). File is `// @vitest-environment node` and imports `nextConfig from '../../../next.config'`; header comment lists decision ids per describe, add a Phase 43 note there.

### `src/__tests__/production-bugs.test.ts` (modify :291-340)
Currently re-declares `ALLOWED_TYPES` (:298-305, :330-337) and `MAX_FILE_SIZE = 20 * 1024 * 1024` (:323-326) locally (tests nothing real). Replace with `import { MAX_FILE_SIZE } from '@/app/api/photos/route'` asserting `4 * 1024 * 1024`; delete the local `ALLOWED_TYPES` re-declarations, move SVG/heic/dangerous-type checks to sniff tests (`sniffImageType` returns null for SVG text/HEIC `ftyp`/JS).

### `src/__tests__/lib/dashboard-actions.test.ts` (extend `deletePhoto`, :222-239)
**Analog:** itself:
```typescript
describe('deletePhoto', () => {
  it('deletes photo (owner/admin only)', async () => {
    prismaMock.photo.findUnique.mockResolvedValue({ originalPath: null, thumbnailPath: null });
    expect(await deletePhoto('photo-1')).toEqual({ ok: true });
    expect(mockRequireRole).toHaveBeenCalledWith(['owner', 'admin']);
```
Add cases: R2 throws -> still `{ ok: true }`, `console.error` spied, `revalidatePath` called; call order DB delete before `deleteImageFiles`. Check the file head (:1-27, not excerpted here) for how `@/lib/images` and `next/cache` are mocked and reuse that mock handle. `beforeEach` (:50-62) already wires `prismaMock.photo.delete`.

### `src/__tests__/components/upload-form.test.tsx` (new; component)
**Analog:** `src/__tests__/components/photo-actions.test.tsx`.

**Header/mocks** (:1-17):
```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
```
Add: stub `URL.createObjectURL/revokeObjectURL` (happy-dom unreliable), `vi.mock('@/app/(dashboard)/dashboard/photos/upload/prepare-image', ...)` to bypass browser APIs, `global.fetch` mock, `vi.useFakeTimers()` for the burst pause (injectable pause duration, RESEARCH Pitfall 6). Mock the shadcn `Select` or interact via the `__none__` default; `next/image` renders in happy-dom (used already by other tested components).

### `src/__tests__/components/prepare-image.test.ts`, `lib/image-sniff|taken-at|upload-limits.test.ts` (pure unit)
**Analog for pure-predicate tests:** `src/__tests__/lib/permissions.test.ts` (pure module, table style) and the pure `buildPhotoMenu` section of `photo-actions.test.tsx` (:26-45). Use `it.each` tables (as at authz test :196-197). `upload-limits.test.ts` uses the verified DST table from RESEARCH Pattern 4 (`2026-12-11T05:59:59Z -> 2026-12-10T06:00Z`, etc.) and `// @vitest-environment node`.

### `src/__tests__/lib/cover-photo-fk.test.ts` (static schema/migration test)
**Analog:** `next-config.test.ts` (node env static assertion) and `prod-readiness.test.ts` (fs read of source via `fs.readFile(path.join(process.cwd(), ...))`, :90-93). Read `prisma/schema.prisma` and the migration folder; assert `onDelete: SetNull`, `ON DELETE SET NULL`, index present.

---

## Shared Patterns

### Route check order and UI-copy errors
**Source:** `src/app/api/photos/route.ts:71-165`. Order: 401 -> banned 403 (+revoke) -> body parse -> file validation -> collection 404 -> `canMutateCollection` 403 -> Featured 409 -> (NEW) rate limit 429 -> buffer read -> sniff -> `processImage`. All errors `NextResponse.json({ error: <UI copy> }, { status })`; permission copy from `PERMISSION_DENIED_MESSAGE` (`@/lib/action-result`). CONTEXT order says "401, then 403 banned, then collection 404/403, then Featured 409, then the body read" and the limit check "after auth, banned and collection checks and before the body is processed". Today the file/size checks sit before the collection check (:106-128); keep that, but the Content-Length precheck goes before `formData()`.

### Pure-module convention (client-safe, no side effects)
**Source:** `src/lib/permissions.ts:1-5` (header + zero imports). Apply to `image-sniff.ts`, `taken-at.ts`, and the pure half of `upload-limits.ts`.

### Server-action error contract
**Source:** `src/lib/dashboard-actions.ts:12-13, :78-98`. Expected failures `return actionError(code)`; unexpected throw; best-effort external cleanup is try/catch + `console.error`; `revalidatePath` always runs.

### R2 key layout and delete semantics
**Source:** `src/lib/images.ts:127-129, :232-266`. Keys `originals/{albumId}/{id}.webp`, `derived/{id}-thumbnail.webp`, `derived/{id}-medium.webp`; `deleteImageFiles` treats NoSuchKey/NotFound as success and throws on real errors. Reuse for both compensating delete and delete flow.

### Prisma mock usage in tests
**Source:** `src/__tests__/mocks/prisma.ts:1-62`. `import '../mocks/prisma'; import { prismaMock } from '../mocks/prisma';` (the first import registers `vi.mock('@/lib/prisma')`). Available: `photo.{findMany,findUnique,create,update,delete,count}`, `collectionPhoto.*`, `collection.*`, `session.deleteMany`, `$transaction`. No new methods needed for this phase (counts use `photo.count`; nested create uses `photo.create`).

### Migrations hand-authored, owner-applied
**Source:** `prisma/migrations/20261206210000_add_collection_created_by/migration.sql:1-6`. Header states "Hand-authored; applied by the owner ..., never automatically". Claude never runs `prisma migrate`/`db push`.

### Colors and alerts
**Source:** `upload-form.tsx:183,188`; CLAUDE.md. Tokens only (`bg-success/10 border border-success/25 text-success`, `bg-destructive/10 border border-destructive/25 text-destructive`, `bg-background/70` scrim, `bg-success text-background`). No raw Tailwind palette, no gradients (enforced by `src/__tests__/lib/no-gradients.test.ts` and `no-raw-colors.test.ts`).

### Vitest environment directives
**Source:** `next-config.test.ts:1` (`// @vitest-environment node`) for sharp/config/fs tests; default happy-dom for components.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `.../upload/prepare-image.ts` | browser utility | transform | No existing browser canvas/createImageBitmap/HEIC/EXIF code; use RESEARCH Pattern 7 and Code Examples. Pure helpers still follow `permissions.ts` convention. |
| `chicagoDayStart` in `upload-limits.ts` | utility | transform | No existing timezone-window helper; use verified RESEARCH Pattern 4 (PROJECT.md:110 documents the America/Chicago display rule only). |
| `exifr` module shim (`declare module "exifr/dist/lite.esm.mjs"`) | type declaration | n/a | No existing `.d.ts` shims checked; search `src/**/*.d.ts` when planning. |

## Metadata

**Analog search scope:** `src/app/api/photos`, `src/lib`, `src/app/(dashboard)/dashboard/photos/upload`, `scripts/`, `prisma/`, `src/__tests__/{api,lib,components,mocks}`, `next.config.ts`
**Files read:** route.ts, images.ts, upload-form.tsx, round-trip-verify.ts, photos-upload-authz.test.ts, dashboard-actions.ts (1-115), migration.sql, plus targeted excerpts of schema.prisma, next.config(.test).ts, prod-readiness/production-bugs/images/dashboard-actions/upload-page/photo-actions tests, permissions.ts, collection-actions.ts
**Pattern extraction date:** 2026-12-11
