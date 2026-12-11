# Phase 43: Upload Pipeline - Research

**Researched:** 2026-12-11
**Domain:** Browser-side image prep (HEIC, EXIF, resize) + hardened Next.js route-handler upload + sharp single-decode + R2/DB atomicity + FK migration
**Confidence:** MEDIUM-HIGH (server side verified by running sharp 0.35.6 locally; browser HEIC/iOS behaviours rest on docs plus assumptions that need desktop/iPhone UAT)

<user_constraints>
## User Constraints (from 43-CONTEXT.md)

### Locked Decisions
- Carried forward: browser-side resize (presigned upload = UPL-F1, deferred). Migrations hand-authored by Claude, applied by owner (`npx prisma migrate deploy`); Claude NEVER runs `prisma migrate` / `db push`. bun only; Aikido 48h min age never bypassed; `package.json` + `bun.lock` committed together with only the entries a plan lands; owner's uncommitted `package.json`, `.gitignore`, `CLAUDE.md` edits stay out of phase commits; every new package needs provenance + install-script check + owner OK (42-01 precedent). Dedicated phase branch + PR to `main`; Claude never pushes to `main`; merge via `gh pr merge --merge --match-head-commit <sha>` after green checks + owner go; then watch prod deploy and re-probe. UAT: Claude drives owner's Chrome, one owner action at a time; previews share prod Neon + R2; use D-07 round trip (temporary `UAT – delete me` album; verify with read-only SELECTs + R2 list/head against normalized endpoint + positive control). Permissions (Phase 41): surfaces owner-only incl. `collectionId` on upload; `FEATURED_MAX` = 9; members mutate only own photos/albums they created; deleting is owner/admin only; route handlers return UI-copy strings in `{ error }`; check order 401, 403 banned, collection 404/403, Featured 409, then body read. Image optimizer off (`images.unoptimized: true`); `/api/images` derivatives are the only image path.
- **D-01:** Browser-shrunk upload IS the stored original. Server re-encodes to WebP under `originals/{albumId}/{photoId}.webp`. Untouched camera file = UPL-F1. Existing photos not reprocessed.
- **D-02:** Stored original capped at 2400px on the LONG edge (landscape 2400 wide; portrait ~1800x2400). Apply cap in browser resize AND server (`resize` `fit: 'inside'`, `withoutEnlargement`). Existing 2400x3200 portrait originals stay.
- **D-03:** Thumbnails 400px -> 800px; medium stays 1200px. New uploads make 800px thumbs; existing thumbs rebuilt from stored originals by a one-time script, owner-approved, against production R2, sequential on the main working tree (`.env.local` gitignored, not in worktrees). Key name `derived/{id}-thumbnail.webp` unchanged.
- **D-04:** HEIC/HEIF picked on a computer converted in the browser, converter lazy-loaded only when a HEIC/HEIF file is picked; converted image goes through the same resize path. New package passes the usual gate (48h age, provenance, install-script review, owner OK). Server still rejects HEIC/HEIF bytes; `image/heic` and `image/heif` leave `ALLOWED_TYPES`. File input keeps accepting HEIC. iOS keeps transcoding to JPEG on its own.
- **D-05 (amended 2026-12-10):** Failed files do not stop the batch; each failed file listed with plain reason (too large / unreadable-unsupported / daily limit / network / server); one "Retry failed" button re-sends only failed files; non-JSON 413 shows a clear size message, never "Upload failed". AMENDMENT: daily limit STOPS the batch and the remaining files go into the Retry-failed list; per-minute (burst) limit PAUSES about 60s then resumes automatically; every 429 body carries a stable `code` (`daily_limit` or `burst_limit`).
- **D-06:** `takenAt` = camera wall-clock time, NO timezone conversion; `OffsetTimeOriginal` ignored. Existing `takenAt DateTime?` (timestamp without tz) holds the wall-clock value, no schema change. Convention: wall-clock components written as a UTC-labelled `Date`; any future display must format with `timeZone: 'UTC'`. Document in code and PROJECT.md; remove WR-04 from STATE.md Deferred Items.
- **D-07:** Photos without a camera date leave `takenAt` null.
- Capture date is read in the BROWSER from the source file before resizing and sent as a form field; server validates format `YYYY-MM-DDTHH:MM:SS` and range 1900..now+1 day; anything invalid -> null. Existing photos cannot be backfilled.
- **D-08:** Daily cap 300 uploads/person; message "Daily upload limit reached (300). Try again tomorrow."; owner exempt from the daily cap only.
- **D-09:** Burst limit 30 uploads/minute/person, everyone including owner.
- **D-10:** Counts from the `Photo` table by `uploadedById` + `createdAt` (no new table/package). Over limit -> 429 with UI-copy message. Check runs after auth, banned and collection checks and before the body is processed. Small overshoot under concurrency acceptable.

### Claude's Discretion
Browser encode format/quality (best mix under ~4 MB); server body limit (~4 MB so the app's message beats the platform 413); `serverActions.bodySizeLimit: "10mb"` remove-or-lower (~1 MB) + update `next-config.test.ts`; sharp settings (`limitInputPixels` ~40 MP, `failOn` 'error' or similar, single decode via once-decode-then-derive or `.clone()`, animated GIF = first frame); magic-byte sniffing (hand-rolled or small vetted helper, never `file.type`); browser EXIF reader (small maintained lib or minimal DateTimeOriginal 0x9003 parser; lib subject to D-04 gate); daily window (recommend America/Chicago calendar day); whether to add `Photo(uploadedById, createdAt)` index in the same owner-applied migration; atomic upload (one `$transaction` for Photo + CollectionPhoto; compensating `deleteImageFiles` on any failure after first R2 put; handle failed `photo.create`); atomic delete (commit DB delete, then R2 best-effort with logging, always revalidate); cover photos (dangling `coverPhotoId` SELECT pre-check; any data fix owner-approved); preview blob URLs (`useMemo`/`useEffect` keyed on file list; revoke on removal, after upload, on unmount); thumbnail regeneration script + stale-cache note; plan/PR split (recommended one PR with owner-gated migration checkpoint and owner-gated backfill checkpoint); phase branch (may cut from `origin/main` if `milestone/v7.0-hardening` still one merge commit behind); real-phone UAT split (owner does iPhone by hand; Claude does desktop runs).

### Deferred Ideas (OUT OF SCOPE)
Untouched full-resolution camera file + presigned direct-to-R2 (UPL-F1; DATA-06 Phase 47); showing/sorting by capture date; Better Auth DB-backed rate limiting + zod FormData validation (Phase 44: AUTHZ-08, SEC-07); photo cache headers incl. stale thumbnails after backfill (Phase 44).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UPL-01 | 12 MB phone JPEG / iPhone HEIC upload; browser resizes ~2400px; server rejects HEIC; oversize shows clear message | Client pipeline (heic-to + canvas JPEG), 4 MB server cap + Content-Length precheck, 413 handling, magic-byte sniff rejects `ftyp` HEIC |
| UPL-02 | Magic-byte validation regardless of declared type; sharp pixel limit + single full-res decode | `sniffImageType()` hand-rolled; sharp `limitInputPixels: 40e6`, `failOn: 'error'`, decode-once raw intermediate (verified locally) |
| UPL-03 | Per-user rate limit + daily cap, clear error | Prisma count queries, Chicago day window helper (verified), 429 `{error, code}` + `Retry-After` |
| UPL-04 | `takenAt` from EXIF under documented tz rule | exifr lite in browser, `reviveValues:false`, server validator; remove broken server regex |
| UPL-05 | Upload + delete atomic; no orphan R2 objects / DB rows; deleting an album cover clears `coverPhotoId` via FK | Nested create (atomic), compensating delete, DB-first delete, FK migration SQL |
| UPL-06 | The upload preview creates one blob URL per file and revokes it on cleanup (REQUIREMENTS.md:62, verbatim) | Effect-based blob URLs (Pattern 8). Note: 800px thumbnails + regen script are D-03 decisions supporting UPL-01, not a separate requirement |
</phase_requirements>

## Summary

The server work is low-risk and fully verified: sharp 0.35.6 decodes once into a raw buffer capped at 2400 long-edge, and original/medium/thumbnail are encoded from that raw buffer (about 100 ms for a 12 MP source on this machine). `limitInputPixels` throws "Input image exceeds pixel limit". Prebuilt sharp cannot decode HEVC HEIC (`heif.input.fileSuffix = ['.avif']`), so magic-byte rejection of `ftyp` brands is correct and sharp's own error on a HEIC buffer is a corrupt-header error, not a clean one — sniff first. The exact route-level changes are: 4 MB cap with Content-Length precheck, magic sniffing, rate limits (after collection checks, before buffer read), nested `photo.create` (atomic with `CollectionPhoto`), compensating R2 delete, `takenAt` form field validator.

The browser side is the risky part. HEIC converter recommendation: **`heic-to@1.6.7`** (published 2026-10-27, libheif 1.23.7, picks the PRIMARY image so grid/multi-image HEICs work, decodes in a Worker, can return an `ImageBitmap` so no intermediate lossy JPEG). Its drawbacks must be surfaced to the owner at the package gate: LGPL-3.0, **no npm provenance attestation**, single maintainer, ~3.2 MB JS (≈0.8 MB gzip, wasm inlined) loaded lazily. Fallback if the owner rejects it: `libheif-js@1.23.7` (provenance present, published 2026-12-07, LGPL-3.0, no install scripts) with ~30 lines of hand-written decode-to-canvas. `heic2any` is dead (last release 2023-03-29, old libheif) and must not be used. EXIF: `exifr@7.1.3` lite build (12 KB gzip, JPEG+HEIC) — stale (last release 2021-08-05) with no provenance but MIT, zero deps, no scripts, and no maintained alternative with HEIC support is lighter.

Slopcheck could not run (no pip on this machine), so every package below is tagged `[ASSUMED]`: the planner MUST gate each install behind a `checkpoint:human-verify` (owner OK is already required by D-04).

**Primary recommendation:** One PR, 5 waves: (1) pure helpers + tests (sniff, takenAt validator, Chicago day window, limits, single-decode `processImage`), (2) route hardening + atomic delete/upload, (3) form rewrite + browser prep helpers + packages (owner-gated install), (4) owner-gated FK migration, (5) owner-gated thumbnail backfill; desktop UAT then owner iPhone UAT.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| HEIC -> bitmap, resize to 2400, JPEG encode, EXIF date read | Browser / Client | — | Only way to stay under Vercel's 4.5 MB body limit; server sharp has no HEVC decoder |
| Magic-byte validation, pixel limit, WebP re-encode, EXIF strip | API / Backend (route handler) | — | Never trust client; sharp strips metadata by default |
| Rate limit / daily cap | API / Backend | Database (count + index) | Authoritative server check; counts from `Photo` |
| Atomic write (Photo + CollectionPhoto) | Database (nested create = single tx) | API (compensating R2 delete) | R2 is not transactional; DB write is the commit point |
| Delete order (DB then R2) | API / Backend (server action) | Database (FK SET NULL, cascade) | DB is source of truth; R2 orphans are recoverable, dangling rows are not |
| `coverPhotoId` integrity | Database (FK ON DELETE SET NULL) | — | Referential integrity belongs in DB |
| Blob URL lifecycle, retry/pause UX | Browser / Client | — | Pure client state |
| Thumbnail regeneration | Script (bun, owner machine) | R2 | One-time ops task, needs `.env.local` |

## Standard Stack

### Core (already installed, versions confirmed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| sharp | 0.35.6 `[VERIFIED: node_modules/sharp/package.json + local run]` | Server decode/resize/WebP | Already in use; Phase 42 pinned |
| zod | ^4.6.7 | Not needed for this phase (SEC-07 is Phase 44) | Hand-validate `takenAt` with regex + Date round trip |
| @aws-sdk/client-s3 | existing | R2 Put/Get/DeleteObjects | Existing `getS3Client()` |
| next | 16.5.0 | Route handler | No body-size config for route handlers `[CITED: node_modules/next/dist/docs/.../serverActions.md — bodySizeLimit applies to Server Actions only]` |

### New packages (ALL gated: owner OK + checkpoint:human-verify; slopcheck unavailable so all `[ASSUMED]`)
| Library | Version | Published | Purpose | Notes |
|---------|---------|-----------|---------|-------|
| heic-to | 1.6.7 | 2026-10-27 (45 days) | HEIC/HEIF -> ImageBitmap/JPEG in browser | libheif 1.23.7; picks `is_primary()` image (handles grid); Worker-based; LGPL-3.0; no provenance; no install scripts; dist JS 3.2 MB (793 KB gzip) `[VERIFIED: npm view + tarball inspection]` |
| exifr | 7.1.3 | 2021-08-05 | Read `DateTimeOriginal` from JPEG + HEIC File in browser | MIT; zero deps; no install scripts; no provenance; import `exifr/dist/lite.esm.mjs` (45 KB min / ~12 KB gzip, JPEG+HEIC) `[VERIFIED: tarball + README]` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| heic-to | libheif-js 1.23.7 (2026-12-07, provenance SLSA v1, LGPL-3.0, no install scripts; `wasm-bundle` entry embeds wasm, 2.0 MB js / 723 KB gzip) | Better supply-chain posture; you write decode (`new libheif.HeifDecoder().decode(buf)`, pick `is_primary()`, `image.display(ImageData, cb)`) and run it off-main-thread yourself. Use if owner rejects "no provenance" |
| heic-to | heic2any 0.0.4 | REJECT: last release 2023-03-29 (old libheif), unmaintained |
| heic-to | heic-decode 2.1.0 | Node-oriented (wraps libheif-js); no gain |
| exifr | exifreader 4.57.0 (MPL-2.0, provenance yes, published 2026-12-09 = only 2 days, has `postinstall: node bin/build.js --only-with-config`) | REJECT: postinstall script + too new |
| exifr | exif-reader 2.0.3 | JPEG/TIFF/EXIF-blob parser only, no HEIC container extraction; useless for HEIC |
| exifr | hand-rolled | JPEG APP1 TIFF walk is ~60 lines but HEIC needs ISOBMFF `iloc`/`iinf` parsing; do not hand-roll |
| hand-rolled magic sniff | file-type 22.3.0 (MIT, 137 KB, ESM, 2026-11-16) | Not needed: 4 formats, ~25 lines. No new dep |

**Installation (only when owner approves, one at a time, bun only):**
```bash
bun add heic-to@1.6.7 exifr@7.1.3
# commit package.json + bun.lock together (only these two entries); owner's other uncommitted package.json edits must be excluded (git add -p)
```

**Version verification (done 2026-12-11):** `npm view heic-to version time` -> 1.6.7 / 2026-10-27T15:43Z; `npm view libheif-js` -> 1.23.7 / 2026-12-07T04:41Z, `dist.attestations.provenance` present; `npm view exifr` -> 7.1.3 / 2021-08-05 (corrected by orchestrator re-check); `npm view heic-to dist.attestations` -> none; `scripts.postinstall` empty for heic-to, exifr, libheif-js, heic2any.

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| heic-to | npm | first 2025 (1.0.0 table), current 45 d | not checked | github.com/hoppergee/heic-to | unavailable | `[ASSUMED]` — Flagged: no provenance, LGPL-3.0, single maintainer. Planner: checkpoint:human-verify + owner OK before install |
| exifr | npm | 4+ yrs | not checked | github.com/MikeKovarik/exifr | unavailable | `[ASSUMED]` — Flagged: stale (2021-08-05), no provenance. checkpoint:human-verify |
| libheif-js (fallback only) | npm | 2019+, 4 d current | not checked | github.com/catdad-experiments/libheif-js | unavailable | `[ASSUMED]` — provenance present; only if heic-to rejected |

**Removed [SLOP]:** none (tool unavailable). **Flagged [SUS]:** none formally; the two above are manually flagged. Owner can run the Aikido/`bun` gate and add the two entries. Note the local npm is wrapped by a min-age filter ("Safe-chain: suppressed due to minimum package age" printed when querying exifreader) — consistent with the Aikido policy.

## Architecture Patterns

### System Architecture Diagram

```
Owner/member picks files (input accept = jpeg,png,webp,gif,heic,heif)
   |
   v
[Effect keyed on file list] -> one createObjectURL per file (revoke on change/after-upload/unmount)
   |
   v  (sequential, one file at a time)
prepareFile(file)
   |-- read EXIF date  (exifr lite, reviveValues:false) ---------> takenAt string "YYYY-MM-DDTHH:MM:SS" | null   (from ORIGINAL file, before anything else)
   |-- is HEIC/HEIF? --yes--> dynamic import("heic-to") -> heicTo({blob, type:"bitmap"}) -> ImageBitmap
   |                 --no---> createImageBitmap(file, {imageOrientation:"from-image"})
   |-- scale to long edge <= 2400, draw on canvas (white fill), toBlob("image/jpeg", 0.9)
   |-- if blob > 3.8 MB: retry q 0.8 / 0.7, then shrink 0.85x
   v
POST /api/photos  (FormData: file, collectionId?, published, title, takenAt?)
   |
   v  ROUTE
401 -> 403 banned -> Content-Length precheck (>4 MB+64 KB => 413 JSON) -> formData() -> file/size check (4 MB)
 -> collection 404/403 -> Featured 409 -> RATE LIMIT (burst 30/min all; daily 300/Chicago-day non-owner => 429 {error, code} + Retry-After)
 -> arrayBuffer -> sniffImageType (magic bytes; else 400) -> processImage:
        sharp(buffer,{limitInputPixels:40e6, failOn:'error'}).rotate().resize({2400,2400,fit:inside,withoutEnlargement}).raw() [ONE decode]
          -> original webp q85 / medium 1200 q85 / thumb 800 q80 (from raw) -> 3 PutObjects (track written keys)
 -> prisma.photo.create({... collections:{create:{...}}})  [single atomic nested write]
        on failure: deleteImageFiles (compensating) -> 500 JSON
   v
201 JSON  ->  client moves tile to uploaded grid; 413/non-JSON/429(code)/network mapped to UI-SPEC reasons

DELETE: deletePhoto -> findUnique -> prisma.photo.delete (CollectionPhoto cascades; Collection.coverPhotoId -> NULL via FK)
        -> try deleteImageFiles catch console.error(orphan keys) -> revalidate (always)
```

### Recommended Project Structure
```
src/lib/
├── images.ts              # processImage (single decode), deleteImageFiles, no EXIF reader
├── image-sniff.ts         # sniffImageType(bytes) -> 'jpeg'|'png'|'webp'|'gif'|null (pure, testable)
├── upload-limits.ts       # chicagoDayStart/nextChicagoDayStart, checkUploadLimits(prisma, user) -> null | {error, code, retryAfter}
├── taken-at.ts            # parseTakenAt(raw, now) -> Date|null ; exifToTakenAtString (client helper reused in tests)
src/app/(dashboard)/dashboard/photos/upload/
├── upload-form.tsx        # state machine, UI per 43-UI-SPEC
└── prepare-image.ts       # client-only: computeTargetSize (pure), prepareFile (browser APIs)
scripts/regen-thumbnails.ts
prisma/migrations/<ts>_cover_photo_fk_upload_index/migration.sql
```

### Pattern 1: Single-decode sharp pipeline (VERIFIED locally on sharp 0.35.6)
```ts
// Decode user bytes exactly once; derive all three outputs from the capped raw buffer.
const { data, info } = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: "error" })
  .rotate()                                   // bake EXIF orientation (metadata is dropped by default on output)
  .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
  .raw()
  .toBuffer({ resolveWithObject: true });
const raw = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
const [original, medium, thumb] = await Promise.all([
  raw().webp({ quality: 85 }).toBuffer(),
  raw().resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 85 }).toBuffer(),
  raw().resize({ width: 800, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
]);
// width/height for the DB row = info.width / info.height (no extra metadata() decode)
```
Measured: 3000x4000 source -> raw 1800x2400x3, outputs 3 buffers in ~100 ms. `limitInputPixels:1e6` on that source throws `Input image exceeds pixel limit`. Default `failOn` in sharp is `'warning'` (strictest); a truncated JPEG was accepted only with `failOn:'none'`; `'truncated'`, `'error'` and `'warning'` all rejected it with `VipsJpeg: premature end of JPEG image`. `'error'` is the recommended explicit setting. `.clone()` shares options but each pipeline would still decode its own input for Buffer sources, so the raw intermediate is the real single-decode. Animated GIF: sharp reads page 1 by default (first frame) `[CITED: sharp docs `pages` default 1]`. Sharp metadata/EXIF is NOT copied to output unless `.keepMetadata()`/`withMetadata` — GPS is stripped `[VERIFIED: output is WebP via sharp default]`.

Test impact: `prod-readiness.test.ts:86-95` (`.rotate()` count >= `.resize(` count) will fail (1 rotate, 3 resize). Replace with: exactly one `sharp(buffer` occurrence AND it is followed by `.rotate()` (regex `/sharp\(buffer[^)]*\)\s*\.rotate\(\)/`). That keeps the guard meaningful and asserts single decode.

### Pattern 2: Magic-byte sniff (no dependency)
```ts
export type SniffedImage = "jpeg" | "png" | "webp" | "gif" | null;
export function sniffImageType(b: Uint8Array): SniffedImage {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return "gif"; // GIF87a / GIF89a
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp"; // RIFF....WEBP
  return null; // includes HEIC/HEIF (bytes 4-7 = "ftyp")
}
```
Existing authz test posts bytes `[0xff,0xd8,0xff]` -> passes the JPEG sniff (processImage is mocked there). Drop `file.type` and `ALLOWED_TYPES` MIME checks from the decision path (keep a size check only). Export `MAX_FILE_SIZE` (4 MB) so `production-bugs.test.ts:291-340` imports it instead of redeclaring.

### Pattern 3: Route body limits
- Vercel Functions reject request bodies > 4.5 MB with `413 FUNCTION_PAYLOAD_TOO_LARGE` before the handler runs; response is the platform's non-JSON error page `[CITED: vercel.com/docs/functions/limitations, "Request body size"]`. A 20 MiB beta exists (needs Performance 4 GB memory + env flag) — do NOT use; browser resize makes it unnecessary.
- Route handlers have no Next body-size config; `experimental.serverActions.bodySizeLimit` applies only to Server Actions. No Server Action in `src` receives a file (only `/api/photos` and `invite-form.tsx`/`dashboard-actions` FormData for text), so remove the key (default 1 MB) and change `next-config.test.ts:18-19` to assert it is undefined/<= 1mb. Recommended: delete the key and assert `bodySizeLimit` is `undefined`.
- App cap: `MAX_FILE_SIZE = 4 * 1024 * 1024` (4,194,304). Multipart overhead + small fields stays below 4.5 MB. Add a cheap early reject: `Number(request.headers.get("content-length")) > MAX_FILE_SIZE + 64 * 1024` -> `413 { error: "Too large to upload. Try a smaller photo." }` before `formData()`. Client target: JPEG <= 3.8 MB so the app message essentially never fires from the official form.
- Client mapping: `res.status === 413` -> size reason regardless of body (platform 413 body is not JSON); `res.ok === false` and JSON parse fails and status != 413 -> "Server error" reason (UI-SPEC copy).

### Pattern 4: Rate limits (Prisma counts + Chicago day window, no deps)
```ts
const TZ = "America/Chicago";
const fmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
function wall(d: Date) { const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value])); return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second }; }
function offsetMs(d: Date) { const w = wall(d); return Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s) - Math.floor(d.getTime() / 1000) * 1000; }
export function chicagoDayStart(now = new Date()): Date {
  const w = wall(now); const guess = Date.UTC(w.y, w.m - 1, w.d);
  let t = guess - offsetMs(new Date(guess)); t = guess - offsetMs(new Date(t));
  return new Date(t);
}
// next midnight (for Retry-After on daily): chicagoDayStart(new Date(start.getTime() + 25 * 3600_000))
```
VERIFIED in node across DST: `2026-12-11T05:59:59Z -> 2026-12-10T06:00Z`; `06:00Z -> 2026-12-11T06:00Z`; spring-forward day `2026-03-08T08:30Z -> 06:00Z`; `2026-03-09 -> 05:00Z`; fall-back `2026-11-01T06:30Z -> 05:00Z`, `2026-11-02T06:30Z -> 06:00Z`. Use this (no `date-fns-tz`).

```ts
// after auth/banned/collection/featured checks, before arrayBuffer():
const now = new Date();
const burst = await prisma.photo.count({ where: { uploadedById: uid, createdAt: { gte: new Date(now.getTime() - 60_000) } } });
if (burst >= 30) return 429 {error: "Too many uploads at once (30 per minute max). Wait a minute, then retry.", code: "burst_limit"}, headers { "Retry-After": "60" }
if (role !== "owner") { const day = await prisma.photo.count({ where: { uploadedById: uid, createdAt: { gte: chicagoDayStart(now) } } });
  if (day >= 300) return 429 {error: "Daily upload limit reached (300). Try again tomorrow.", code: "daily_limit"}, Retry-After = seconds to next Chicago midnight }
```
Notes: `Photo.createdAt` is `timestamp(3)` without tz written as UTC by Prisma, so pass real UTC instants. The counted row is created AFTER processing (~1-2 s), so overshoot is bounded by concurrent in-flight requests; the client is sequential, acceptable per D-10. Deleting photos lowers the count (loophole accepted: only members' own deletes via owner/admin anyway). Check `owner` via `actor.role` (see `actorFromSession` in `src/lib/permissions.ts`). The burst copy reuses UI-SPEC text; daily copy is D-08 exactly. Index: add `@@index([uploadedById, createdAt])` (composite replaces need for existing `@@index([uploadedById])`; leave the old one to keep the migration minimal).

### Pattern 5: Atomic upload (nested create) and compensating delete
`prisma.photo.create({ data: {..., collections: { create: { collectionId, sortOrder } } } })` is a single atomic write (Prisma wraps nested writes in one transaction) — no interactive `$transaction` needed and mocks stay simple. Keep the pre-computed `sortOrder` count (race acceptable). Wrap in try/catch: on failure `await deleteImageFiles(photoId, imageMetadata.originalPath).catch(log)` then `500 { error: "Failed to save photo" }`. `processImage` must itself clean up: track keys successfully put; if any put/encode throws, best-effort `DeleteObjectsCommand` for the written keys then rethrow. Use sequential or `Promise.all` puts (Promise.all is fine because cleanup deletes all three keys; deleting a missing key is a success per existing `deleteImageFiles` semantics).

Delete (`deletePhoto`): keep order DB first, then
```ts
await prisma.photo.delete({ where: { id } });
try { await deleteImageFiles(id, photo.originalPath); } catch (e) { console.error("deletePhoto: R2 cleanup failed (orphans)", { id, keys: [...] }, e); }
revalidatePath("/dashboard/photos"); revalidatePath("/photos");   // always
```
(Also revalidate any collection paths already used elsewhere in this file.) The existing `if (photo.originalPath)` guard stays. After the FK exists, deleting a photo that is an album cover sets `coverPhotoId` NULL automatically; the public `/photos` page already falls back to the first photo.

### Pattern 6: Prisma 7 schema + hand-authored migration
```prisma
model Photo {
  ...
  collections   CollectionPhoto[]
  coverOf       Collection[]      @relation("CollectionCover")
  @@index([uploadedById])
  @@index([uploadedById, createdAt])
  @@index([published])
}
model Collection {
  ...
  coverPhotoId String?
  coverPhoto   Photo?   @relation("CollectionCover", fields: [coverPhotoId], references: [id], onDelete: SetNull)
  @@index([createdById])
  @@index([coverPhotoId])   // optional; Postgres does not auto-index FK columns
}
```
Explicit relation name is not strictly required (Collection <-> Photo link otherwise goes through `CollectionPhoto`), but naming it prevents a future ambiguity error. After editing the schema Claude may run `npx prisma generate` (not migrate). Migration folder name: e.g. `20261211120000_cover_photo_fk_upload_index/migration.sql` (timestamp after `20261206210000`):
```sql
-- Phase 43 (UPL-05, D-10): Collection.coverPhotoId FK (ON DELETE SET NULL) + upload-count index.
-- Hand-authored; applied by the owner via `npx prisma migrate deploy`, never automatically.
-- PRE-CHECK (read-only SELECT, run before applying; must return 0 rows):
--   SELECT c."id", c."coverPhotoId" FROM "Collection" c
--   LEFT JOIN "Photo" p ON p."id" = c."coverPhotoId"
--   WHERE c."coverPhotoId" IS NOT NULL AND p."id" IS NULL;
-- If rows exist, the owner approves a data fix first: UPDATE "Collection" SET "coverPhotoId" = NULL WHERE "id" IN (...);

-- CreateIndex
CREATE INDEX "Photo_uploadedById_createdAt_idx" ON "Photo"("uploadedById", "createdAt");
CREATE INDEX "Collection_coverPhotoId_idx" ON "Collection"("coverPhotoId");

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_coverPhotoId_fkey"
  FOREIGN KEY ("coverPhotoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```
The ADD CONSTRAINT fails if any dangling value exists, so the pre-check is mandatory; run it with Neon read-only SELECT (project id in `.claude/memory`, do not put credentials in docs). Constraint/index names follow Prisma's default naming so `prisma migrate dev`/diff later reports no drift. Also run `npx prisma validate` (safe, no DB) in the plan. Mixed-case table names `"Photo"`/`"Collection"` match the 20261206 migration style. `[ASSUMED]` that Photo/Collection are the actual quoted table names (no `@@map`); the existing migration quotes `"Collection"` so Collection is confirmed, Photo has no `@@map` in schema either.

### Pattern 7: Client prepare pipeline (pure helpers extracted for tests)
```ts
// prepare-image.ts
export const MAX_EDGE = 2400, TARGET_BYTES = 3.8 * 1024 * 1024;
export function computeTargetSize(w: number, h: number, max = MAX_EDGE) {   // PURE — unit-test in happy-dom
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}
export function exifDateToTakenAt(raw: unknown): string | null { /* "YYYY:MM:DD HH:MM:SS" -> "YYYY-MM-DDTHH:MM:SS"; reject "0000:00:00 00:00:00" */ }

export async function prepareFile(file: File) {
  const takenAt = await readTakenAt(file);                    // BEFORE conversion (canvas output has no EXIF)
  const heic = await isHeicLike(file);                        // magic bytes ftyp brand OR type/ext
  let bitmap: ImageBitmap;
  if (heic) { const { heicTo } = await import("heic-to"); bitmap = await heicTo({ blob: file, type: "bitmap" }); }
  else bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  // draw: canvas (OffscreenCanvas if available), white fill (JPEG has no alpha), drawImage(bitmap, 0,0,w,h), bitmap.close()
  // encode: toBlob/convertToBlob("image/jpeg", q) with q 0.9 -> 0.8 -> 0.7, then scale *0.85 until <= TARGET_BYTES
}
async function readTakenAt(file: File) {
  try { const exifr = (await import("exifr/dist/lite.esm.mjs")).default;
        const t = await exifr.parse(file, { pick: ["DateTimeOriginal"], reviveValues: false });  // raw "YYYY:MM:DD HH:MM:SS", no tz
        return exifDateToTakenAt(t?.DateTimeOriginal); } catch { return null; }
}
```
- `reviveValues: false` returns the raw string; the default (`true`) returns a local-time `Date`, which would silently apply the browser timezone and violate D-06. `[CITED: github.com/MikeKovarik/exifr README]`.
- `heicTo(..., type: "bitmap")` returns an `ImageBitmap` (README), so there is no intermediate lossy JPEG and no HEIC orientation guesswork: libheif applies HEIF `irot`/`imir` transforms while decoding `[ASSUMED]` — verify with a rotated iPhone HEIC in UAT.
- HEIC detection: do not rely on `file.type` (Chrome gives empty string for HEIC); sniff bytes 4-12 for `ftyp` + brand in {heic, heix, hevc, hevx, mif1, msf1, heim, heis, hevm, hevs} or use `isHeic` from heic-to (but that requires importing the heavy package; hand-roll a 15-line brand check so the lazy import only happens for HEIC).
- Output format: **JPEG q0.9**, not WebP. Safari's `toBlob("image/webp")` historically falls back to PNG `[ASSUMED: training knowledge, MEDIUM]`; JPEG is universal. A 2400x1800 photo at q0.9 is typically 1-2.5 MB (`[ASSUMED]`, so keep the loop that steps quality down and finally scales down until <= 3.8 MB). The server re-encodes to WebP so the double-lossy cost is small at q0.9.
- Transparency: PNG/GIF with alpha become JPEG; fill canvas white first. Animated GIF -> first frame only (matches CONTEXT). GIF/PNG under the limits could skip re-encode, but always re-encoding keeps one code path and strips EXIF/GPS in the browser as well.
- `createImageBitmap(file, { imageOrientation: "from-image" })`: supported Chrome, Firefox 111+, Safari 15+/iOS 15+ `[CITED: caniuse via search: from-image supported Safari iOS 15–26.6]`; WebKit had wrong handling for EXIF orientations 5–8 in 15.0–15.x (fixed 15.2, reports persisted in 15.5) `[CITED: WebKit Bugzilla 231063 search results]`. Fallback for robustness: if `createImageBitmap` throws or the dimensions are unexpected, fall back to `HTMLImageElement` + `decode()` (browsers auto-apply EXIF orientation to `<img>` by default via `image-orientation: from-image`).
- iOS canvas area limit is ~16.7 MP (16,777,216 px) `[ASSUMED: training knowledge, not re-verified]`. Our canvas is at most 2400x2400 = 5.8 MP, so output is safe. The risk is DECODING a 48 MP iPhone JPEG source into an ImageBitmap on iOS (192 MB RGBA). iPhone photo-picker normally delivers a JPEG at full 12/24/48 MP depending on camera mode. Mitigation: wrap decode in try/catch -> reason "Couldn't read this file…" and cover on the owner's iPhone UAT; if it fails, switch the decode to `createImageBitmap(file, { resizeWidth, resizeHeight, resizeQuality: "high" })` with dimensions derived from EXIF `ExifImageWidth/ExifImageHeight` read by exifr in the same pass (LOW confidence; only if UAT fails).
- Memory: always `bitmap.close()` and set canvas size to 0/1 after `toBlob`; process strictly one file at a time (UI-SPEC already requires).
- Lazy-load in Next 16: `await import("heic-to")` inside the async handler of a `"use client"` module; Turbopack code-splits it into a separate chunk loaded only on first HEIC. heic-to's default build spawns its Worker from a Blob URL (no `unsafe-eval` needed? the README says use `heic-to/csp` when a CSP forbids `unsafe-eval`). `src/proxy.ts` CSP is scoped to `/admin/*`, so the default import is fine today; if the UAT shows a worker/CSP error use `heic-to/csp`. `heic-to/next` is documented for "call in web workers" — do not use. `[CITED: heic-to README; verified tarball src/index.js, src/worker.js]`.

### Pattern 8: Blob URL lifecycle (UPL-06)
```tsx
const previews = useMemo(() => files.map((f) => ({ id: crypto.randomUUID(), file: f })), [files]);  // stable per-file ids
const [urls, setUrls] = useState<Record<string, string>>({});
useEffect(() => {
  const next = Object.fromEntries(previews.map((p) => [p.id, URL.createObjectURL(p.file)]));
  setUrls(next);
  return () => Object.values(next).forEach(URL.revokeObjectURL);   // selection change + unmount; StrictMode double-invoke safe (create/revoke pairs)
}, [previews]);
```
Additionally revoke a single URL when a file moves to the uploaded grid (remove from state + revoke). Test: spy `URL.createObjectURL`/`revokeObjectURL` in happy-dom (define stubs; happy-dom lacks them reliably), render, assert `createObjectURL` call count == files.length per selection (not per render) and revoke called on unmount.

### Anti-Patterns to Avoid
- `heic2any` (unmaintained) and converting HEIC server-side (sharp prebuilt has no HEVC).
- `reviveValues: true` (browser-local timezone leaks into `takenAt`).
- Trusting `file.type` for HEIC detection (empty on Chrome) or for server validation.
- Calling `URL.createObjectURL` in render (leak on every re-render).
- Reading `formData()` of arbitrarily large bodies without the Content-Length precheck.
- Deleting R2 objects before the DB row (a failed DB delete would leave a row pointing at nothing).
- Adding a rate-limit table or Redis (D-10).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HEVC/HEIC decode | any decoder | `heic-to` (libheif wasm) | HEVC is patent/complexity heavy; primary-image/grid handling already solved |
| HEIC EXIF extraction | ISOBMFF `iloc` parser | `exifr` lite | HEIC container walk is error-prone |
| Image decode/resize/orientation (server) | custom pixel code | sharp | already in use |
| S3 batch delete | per-key loops | existing `deleteImageFiles` (`DeleteObjectsCommand`) | already ignores NoSuchKey |
| TZ day boundary | `date-fns-tz`/manual offsets | the `Intl.DateTimeFormat` helper above | verified across DST, no dep |
| Magic-byte sniff | `file-type` dep | 25-line pure function | only 4 formats |

**Key insight:** the only components worth a dependency are the two that parse binary containers (HEVC, ISOBMFF). Everything else is small, pure, and testable.

## Runtime State Inventory (thumbnail regeneration = data migration)

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | R2 `derived/{id}-thumbnail.webp` objects at 400px for every existing photo; DB `Photo.thumbnailPath` keys unchanged; `Collection.coverPhotoId` values possibly dangling (unknown until SELECT) | Backfill script (owner-run); pre-check SELECT before FK migration |
| Live service config | Vercel CDN caches `/api/images/{id}?size=thumbnail` with `max-age=31536000, s-maxage=31536000, immutable` (`src/app/api/images/[...path]/route.ts:139-146`) | Regenerated thumbnails at the same URL stay stale at the CDN and in browsers; users see 400px until cache expiry/purge. Phase 44 owns headers. Options for owner: accept, or purge Vercel CDN cache after backfill. Document in runbook |
| OS-registered state | None — verified: no scheduled jobs reference photos | none |
| Secrets/env vars | Script needs `R2_*` and `DATABASE_URL` from `.env.local` (gitignored). No new env vars | Run on main tree only; never write values into docs (repo is public) |
| Build artifacts | `generated/prisma` must be regenerated after schema edit (`npx prisma generate`) | add to plan task |

Legacy rows: some `originalPath` values may start with `/data/` (NAS era; see `resolveImageKey`) — script must skip or fall back to the medium key, and log them.

## Thumbnail regeneration script design (D-03)
`scripts/regen-thumbnails.ts` (run `bun run scripts/regen-thumbnails.ts [--apply]`), modelled on `scripts/round-trip-verify.ts` (it imports `normalizeR2Endpoint`/`getS3Client` from `src/lib/images`). Dry run by default; `--apply` required. Loop: cursor-paginate `prisma.photo.findMany({ orderBy: {id:'asc'}, take: 50, cursor })` (use `src/lib/prisma`), for each photo: skip if `originalPath` startsWith `/data/`; `GetObject(originalPath)` -> buffer; `sharp(buf,{limitInputPixels:40e6}).resize({width:800, withoutEnlargement:true}).webp({quality:80})` (no `.rotate()` needed: stored originals were already oriented and have no EXIF; verify by assert that output aspect equals original aspect); `PutObject(derived/{id}-thumbnail.webp, ContentType image/webp)`; log id + bytes; per-photo try/catch (continue, print summary of failures); strictly sequential; idempotent (re-run safe). Verification per 42-08: read back one key through the normalized client plus positive control, and read-only SELECT `count(*)`. Do not delete anything. Owner approval checkpoint before `--apply`; only the owner's main tree.

## Common Pitfalls

### Pitfall 1: HEIC passes `accept` but arrives as empty `file.type`
**What goes wrong:** Chrome reports `""` for `.heic`; code that branches on MIME skips conversion and the server later rejects the bytes. **Avoid:** detect by `ftyp` brand bytes + extension. **Warning:** failure panel "Couldn't read this file" on every HEIC.

### Pitfall 2: Canvas output silently loses the date and GPS
That is the point (privacy), but it means `takenAt` MUST be read from the original `File` first, and the same File object is used for the preview (HEIC cannot render in `<img>` outside Safari: show the UI-SPEC `bg-muted` file-name tile).

### Pitfall 3: `exifr` default converts to a local `Date`
Use `reviveValues:false` and string-reformat. Treat `"0000:00:00 00:00:00"` and non-matching strings as null.

### Pitfall 4: Server `takenAt` validation
Regex `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$`, then `const d = new Date(raw + "Z")`; reject if `isNaN` or `d.toISOString().slice(0,19) !== raw` (catches Feb 30), year < 1900, or `d > now + 1 day`. Store `d` as is (UTC-labelled wall-clock; Prisma writes it to the tz-less column unchanged). Add a documented comment + PROJECT.md paragraph; remove WR-04 line from `.planning/STATE.md:57` and `.planning/PROJECT.md:89` ("Deferred Items" / known issues).

### Pitfall 5: 413 from the platform has no JSON body
`await res.json()` throws -> historically produced "Upload failed". Check status before parsing; also guard `res.json()` with try/catch for 5xx HTML.

### Pitfall 6: Retry-After + burst pause in tests
Use fake timers (`vi.useFakeTimers()`) and make the pause duration injectable (default 60_000, honor `Retry-After` clamped 1..120 s). Do not use real 60 s waits in tests.

### Pitfall 7: Stale 400px thumbnails after backfill
Immutable 1-year caching (above). Not a Phase 43 bug; record it in the plan summary and tell the owner.

### Pitfall 8: Prod-readiness / existing tests
`prod-readiness.test.ts:86-95` and `images.test.ts` (mocks `metadata`, `rotate`, `resize`, `webp`, `toBuffer`; tests `extractExifDate` indirectly) must be updated; new sharp mock needs `raw`, and `toBuffer` returning `{data, info}` when called with `resolveWithObject`. Prefer an integration-style images test using the REAL sharp (it works in vitest, `@vitest-environment node`) with a tiny generated JPEG; mock only S3.

### Pitfall 9: iOS Safari 48 MP source decode (see Pattern 7) — LOW confidence, owner iPhone UAT covers it.

## Code Examples

### Route: error responses (UI-copy strings, stable `code`)
```ts
return NextResponse.json({ error: "Daily upload limit reached (300). Try again tomorrow.", code: "daily_limit" },
  { status: 429, headers: { "Retry-After": String(secondsToNextChicagoMidnight) } });
```

### Client: response classification (pure, testable)
```ts
export type FailReason = "too_large" | "unreadable" | "heic" | "daily_limit" | "burst_limit" | "network" | "server" | { passthrough: string };
export async function classifyResponse(res: Response): Promise<{ ok: true; data: unknown } | { ok: false; reason: FailReason; retryAfterMs?: number }> {
  if (res.ok) return { ok: true, data: await res.json() };
  if (res.status === 413) return { ok: false, reason: "too_large" };
  const body = await res.json().catch(() => null) as { error?: string; code?: string } | null;
  if (res.status === 429 && body?.code === "daily_limit") return { ok: false, reason: "daily_limit" };
  if (res.status === 429 && body?.code === "burst_limit") return { ok: false, reason: "burst_limit", retryAfterMs: clamp((Number(res.headers.get("Retry-After")) || 60) * 1000, 1000, 120000) };
  if ([401, 403, 404, 409].includes(res.status) && body?.error) return { ok: false, reason: { passthrough: body.error } };
  if (res.status === 400) return { ok: false, reason: "unreadable" };
  return { ok: false, reason: "server" };
}
```
Map `reason` to the exact UI-SPEC strings in one table.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `heic2any` | `heic-to` tracking libheif releases | heic2any last release 2023-03-29 | heic2any lacks modern libheif fixes |
| sharp `failOnError` | `failOn: 'none'|'truncated'|'error'|'warning'` | sharp 0.30; removed in 0.35 | use `failOn` (42-RESEARCH) |
| 3 sharp decodes | decode once -> raw -> derive | this phase | ~3x less decode CPU |
| createImageBitmap `imageOrientation: "none"` | `"from-image"` | spec rename (Firefox 111) | use `from-image` |

**Deprecated:** `heic2any`; regex EXIF scraping server-side; `file.type` trust.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | slopcheck unavailable here; all new packages unverified by slopcheck | Package audit | Planner must gate installs (already required by D-04) |
| A2 | libheif applies HEIF `irot`/`imir` transforms in `image.display` (so converted HEIC is upright) | Pattern 7 | Sideways HEIC from Chrome; verify in UAT, fallback: read EXIF/`irot` orientation and rotate on canvas |
| A3 | iOS canvas area limit ~16.7 MP and Safari `toBlob('image/webp')` unsupported | Pattern 7 | Wrong only changes justification; JPEG + <=5.8 MP canvas is safe either way |
| A4 | iPhone 48 MP JPEG decodes via `createImageBitmap` on iOS | Pitfall 9 | iPhone UAT may fail; need resize-on-decode fallback |
| A5 | JPEG q0.9 at 2400 px lands <= ~2.5 MB typical | Pattern 7 | Mitigated by quality/scale loop |
| A6 | Prisma table names are `"Photo"`/`"Collection"` (no `@@map`) | Migration | Migration SQL fails at apply; owner dry-checks with `prisma migrate diff` (read-only) |
| A7 | Thumbnail "800px" means 800 WIDTH (existing `resize(400, null)` semantics) rather than 800 long edge | Pattern 1 / script | Portrait thumbs 800x1067 vs 600x800; confirm with owner (see Open Question 1) |
| A8 | `exifr` lite parses HEIC from a `File` correctly for iPhone files | Pattern 7 | `takenAt` null for HEIC; non-fatal (D-07) but check in UAT |

## Orchestrator Verification (2026-12-11)

Independent re-checks after the research pass (no installs, no DB contact):

| Claim | Result | Evidence |
|-------|--------|----------|
| heic-to 1.6.7 metadata (LGPL-3.0, no install scripts, no provenance, single maintainer, published 2026-10-27) | CONFIRMED | `npm view`; scripts only `s`/`build` |
| heic-to picks primary image | CONFIRMED | tarball `src/worker.js:17` `data.find((img) => img.is_primary()) \|\| data[0]` |
| heic-to `type: "bitmap"` returns `ImageBitmap`, `options: ImageBitmapOptions` | CONFIRMED | `dist/heic-to.d.ts`; exports `.`, `./csp`, `./next` |
| exifr 7.1.3 publish date | CORRECTED -> 2021-08-05 (doc said 2022-05-01) | `npm view exifr time` |
| exifr lite deep import `exifr/dist/lite.esm.mjs` | CONFIRMED, with caveat: package has NO `exports` map (deep import resolves) and types exist only at root `index.d.ts` — the deep path has no types, so the plan needs a small `declare module "exifr/dist/lite.esm.mjs"` shim (re-export types from `exifr`) or a typed wrapper | tarball `package.json` (`types: index.d.ts`, no exports) |
| libheif-js 1.23.7 provenance present; `fetch` script is not an install hook | CONFIRMED | `npm view` |
| heic2any last release 2023-03-29 | CONFIRMED | `npm view` |
| Single-decode sharp pipeline | CONFIRMED on sharp 0.35.6: PNG alpha preserved (4 ch, hasAlpha true); EXIF orientation 6 baked (4000x3000 -> 1800x2400); output EXIF stripped; truncated JPEG -> `VipsJpeg: premature end of JPEG image`; `limitInputPixels` -> `Input image exceeds pixel limit`; ~155 ms per 12 MP source; width-only 800 thumb of portrait = 800x1067 | scratch script |
| Pattern 6 schema + migration SQL | CONFIRMED byte-for-byte: `prisma validate` passes on the edited schema; `prisma migrate diff --from-schema <current> --to-schema <edited> --script` (offline, no DB) emits exactly the two CREATE INDEX statements and the `Collection_coverPhotoId_fkey ... ON DELETE SET NULL ON UPDATE CASCADE` FK in the doc. Prisma 7 flag is `--from-schema/--to-schema` (not `--from-schema-datamodel`) | CLI output |
| UPL-06 mapping | CORRECTED: UPL-06 is the blob-URL requirement (REQUIREMENTS.md:62); UPL-05 is atomicity + FK only | REQUIREMENTS.md:55-62 |

## Open Questions (RESOLVED)

1. **Thumbnail 800px: width or long edge?** RESOLVED (orchestrator, Claude's discretion): width-only, matching existing medium/thumbnail behaviour; portrait thumb = 800x1067 (verified). Current thumbs/medium use width-only `resize(w, null)`; D-02 changed only the original to fit-inside. Recommend keeping width-only for thumbnail (800) and medium (1200) — preserves existing crop behaviour in the `object-cover` tiles. Planner: state this explicitly in the plan; if owner wants long-edge, change to `fit:'inside'` for both script and processImage.
2. ~~UPL-06 text~~ RESOLVED: UPL-06 = one blob URL per file, revoked on cleanup (Pattern 8).
3. RESOLVED: handled by plan 43-07 (owner package-legitimacy checkpoint; libheif-js fallback). **heic-to provenance gap** (no attestation, LGPL-3.0, single maintainer): owner decides at the install checkpoint; fallback libheif-js documented.
4. RESOLVED: handled by plan 43-06 (read-only pre-check SELECT; owner-approved data fix if rows exist, before owner applies migration). **Dangling `coverPhotoId` rows**: unknown until the SELECT is run (owner-approved read-only Neon SELECT; Claude may run SELECT only).
5. RESOLVED: handled by plan 43-05 Task 2. **ROADMAP.md wording fix:** line 337 (and 405) says "keep full-resolution originals in R2" — superseded by CONTEXT D-01 (browser-shrunk upload is the stored original; full-size originals deferred to UPL-F1/DATA-06). Flag as a doc fix task (edit ROADMAP.md line 337 to "Originals stored as browser-shrunk 2400px WebP (D-01); full-resolution deferred to UPL-F1").

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| node | local scripts/tests | yes | present (sharp ran) | — |
| bun | install, scripts | yes (project policy; 42-01 recorded bun 1.3.14) | 1.3.14 `[CITED: 42-01-SUMMARY]` | — |
| sharp native | server + tests | yes | 0.35.6 | — |
| slopcheck / pip | package gate | no (`pip` missing) | — | manual registry/provenance check (done) + owner checkpoint |
| Neon read-only SQL | pre-check SELECT | yes via Neon MCP/CLI (SELECT only) | — | owner runs it |
| `.env.local` (R2 + DB) | backfill + round trip | main tree only | — | no worktrees for those tasks |
| Real iPhone / Chrome HEIC | UAT | owner | — | — |

**Missing with no fallback:** none. **Missing with fallback:** slopcheck.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 5.1.2, happy-dom default env (per-file `// @vitest-environment node` for sharp tests), Testing Library, MSW |
| Config file | `vitest.config.ts` (`include: src/**/*.test.{ts,tsx}`, `setupFiles: src/__tests__/setup.ts`) |
| Quick run command | `bun run test src/__tests__/lib/images.test.ts src/__tests__/api/photos-upload-authz.test.ts` (or `bunx vitest run <path>`) |
| Full suite command | `bun run test` (plus `bun run lint`, `bun run typecheck` as CI does) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UPL-01 | 4 MB cap, Content-Length precheck -> JSON 413, HEIC bytes rejected 400, `ALLOWED_TYPES` has no heic | unit (route) | `bunx vitest run src/__tests__/api/photos-upload-validation.test.ts` | Wave 0 |
| UPL-01 | `computeTargetSize` (landscape 4000x3000 -> 2400x1800; portrait -> 1800x2400; small unchanged), `classifyResponse` (413 non-JSON -> too_large) | unit (pure, happy-dom) | `bunx vitest run src/__tests__/components/prepare-image.test.ts` | Wave 0 |
| UPL-01 | HEIC conversion in browser | manual UAT (Claude in owner's Chrome w/ real .heic; owner iPhone) | — | manual, HUMAN-UAT |
| UPL-02 | `sniffImageType` for jpeg/png/gif87a/gif89a/webp/heic/junk/short buffers; route rejects renamed non-image with `file.type=image/jpeg` | unit | `bunx vitest run src/__tests__/lib/image-sniff.test.ts` | Wave 0 |
| UPL-02 | `processImage` real sharp: single decode (assert exactly one `sharp(buffer`), `limitInputPixels` rejects oversized, outputs 2400-long-edge/1200/800 widths, portrait 1800x2400 | unit (real sharp, node env) | `bunx vitest run src/__tests__/lib/images.test.ts` | exists, needs rewrite |
| UPL-02 | prod-readiness guard updated | unit | `bunx vitest run src/__tests__/prod-readiness.test.ts` | exists, update |
| UPL-03 | burst 30/min -> 429 `burst_limit` + Retry-After; daily 300 -> 429 `daily_limit`; owner exempt from daily not burst; check order after collection 404/403/409 and before `processImage`; `chicagoDayStart` DST table | unit | `bunx vitest run src/__tests__/lib/upload-limits.test.ts src/__tests__/api/photos-upload-limits.test.ts` | Wave 0 |
| UPL-04 | `parseTakenAt` valid/invalid/range/Feb-30/null; `exifDateToTakenAt`; route stores valid date, null on invalid; no server EXIF parse remains | unit | `bunx vitest run src/__tests__/lib/taken-at.test.ts` | Wave 0 |
| UPL-05 | photo.create failure -> `deleteImageFiles` called, 500; nested create with collection; processImage mid-put failure cleanup | unit (route/images) | `bunx vitest run src/__tests__/api/photos-upload-atomic.test.ts` | Wave 0 |
| UPL-05 | `deletePhoto`: DB delete then R2; R2 throws -> still `{ok:true}`, error logged, revalidate called | unit | `bunx vitest run src/__tests__/lib/dashboard-actions.test.ts` | exists, extend |
| UPL-05 | Schema has `coverPhoto` relation `onDelete: SetNull`; migration SQL contains FK `ON DELETE SET NULL` + index; `prisma validate` | static test + CLI | `bunx vitest run src/__tests__/lib/cover-photo-fk.test.ts && npx prisma validate` | Wave 0 |
| UPL-05 | FK actually nulls cover on photo delete | owner-gated live check (SELECT after UAT delete) | manual | HUMAN-UAT |
| UPL-06 | Blob URLs: one per file, revoked on change/unmount | component (RTL) | `bunx vitest run src/__tests__/components/upload-form.test.tsx` | Wave 0 |
| UPL-05/D-05 | Failure panel, Retry failed resends only failures, daily limit stops batch and marks remainder failed, burst pause resumes (fake timers) | component | same file | Wave 0 |
| D-03 | Thumbnail 800 in `processImage`; script dry-run logic (extract `buildThumbnail(buf)` pure fn) | unit | `bunx vitest run src/__tests__/lib/images.test.ts` | exists |
| next-config | `serverActions.bodySizeLimit` removed/<=1mb | unit | `bunx vitest run src/__tests__/lib/next-config.test.ts` | exists, update |
| production-bugs | import `MAX_FILE_SIZE`/types instead of redeclaring | unit | `bunx vitest run src/__tests__/production-bugs.test.ts` | exists, update |

### Sampling Rate
- **Per task commit:** the single touched test file via `bunx vitest run <file>`
- **Per wave merge:** `bun run test && bun run lint && bun run typecheck`
- **Phase gate:** full suite green + `npx prisma validate` + desktop UAT + owner iPhone UAT before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `src/__tests__/lib/image-sniff.test.ts`, `taken-at.test.ts`, `upload-limits.test.ts`
- [ ] `src/__tests__/api/photos-upload-validation.test.ts`, `photos-upload-limits.test.ts`, `photos-upload-atomic.test.ts`
- [ ] `src/__tests__/components/prepare-image.test.ts`, `upload-form.test.tsx` (stub `URL.createObjectURL/revokeObjectURL`, `createImageBitmap`, canvas; mock `heic-to`/`exifr` dynamic imports with `vi.mock`)
- [ ] `src/__tests__/lib/cover-photo-fk.test.ts`
- [ ] Extend `src/__tests__/mocks/prisma.ts` only if a new Prisma method is needed (nested create uses existing `photo.create`; counts use existing `photo.count`)
- Browser-only APIs (createImageBitmap, canvas toBlob, Worker) are NOT reliably testable in happy-dom: extract pure helpers (`computeTargetSize`, `exifDateToTakenAt`, `classifyResponse`, brand sniff) and test those; cover real conversion by UAT.

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (existing) | Better Auth session; unchanged |
| V3 Session Management | yes (existing) | banned-session revoke path unchanged |
| V4 Access Control | yes | `canMutateCollection`, owner-only surfaces, owner/admin delete (unchanged, check order preserved) |
| V5 Input Validation | yes | magic-byte sniff, size cap, `takenAt` validator, `limitInputPixels`; zod FormData is Phase 44 |
| V6 Cryptography | no | R2 keys use `randomUUID()` |
| V12 Files | yes | re-encode to WebP strips metadata/GPS; no user-controlled paths (`albumId` fixed "unassigned") |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Decompression bomb / pixel flood | DoS | `limitInputPixels: 40e6`, 4 MB body cap |
| Polyglot / renamed file | Tampering | magic bytes decide format, sharp re-encodes |
| Upload spam / storage abuse | DoS | burst 30/min + daily 300 (owner exempt daily) |
| EXIF GPS leakage | Info disclosure | browser canvas re-encode + sharp WebP output both drop EXIF |
| Orphaned objects | Repudiation/cost | compensating delete + DB-first delete + backfill logging |
| Secrets in public repo | Info disclosure | do not paste R2 endpoint/IDs/emails in planning docs or script output |
| heic-to LGPL/no provenance supply chain | Tampering | pinned exact version, lockfile, lazy-load only, owner gate |

## Project Constraints (from CLAUDE.md)
- Next.js 16.5 App Router; route handlers return `{ error }` UI copy; client components start with `"use client"`; never pass event handlers from Server to Client props.
- Forms use `@tanstack/react-form` + zod (`src/lib/schemas.ts`); never `react-hook-form`. (The upload form is imperative file/batch UI; keep existing structure, do not introduce react-hook-form.)
- Colors only via `globals.css` tokens; no raw Tailwind palette, **no gradients** (enforced by test) — the UI-SPEC already complies.
- shadcn components: never remove unused ones; import from `@/components/ui/<name>`.
- Prisma v7 generated to `./generated/prisma/`; migrations via `DIRECT_DATABASE_URL`; run `npx prisma generate` after schema changes; Claude never migrates.
- Images only through `/api/images/[...path]`; originals always `.webp`.
- Tests: Vitest + happy-dom + Testing Library + MSW; Prisma mocked via `src/__tests__/mocks/prisma.ts`.
- Global: `@supabase/ssr` rules N/A. Developer profile: terse, no workarounds, "fix all", exhaustive.
- Repo is PUBLIC: no secrets/emails/R2 endpoint in docs or committed script output. Bun only; Aikido 48h min age (all recommended versions >= 4 days old: heic-to 45 d, exifr 4 y, libheif-js 4 d).

## Sources

### Primary (HIGH confidence)
- Local execution: sharp 0.35.6 single-decode pipeline, `limitInputPixels`, `failOn` behaviours, HEIC buffer error, `heif.input.fileSuffix=['.avif']`, Chicago day window across DST (node, scratchpad scripts)
- Tarball inspection: `npm pack heic-to@1.6.7` (src/index.js, src/worker.js, README), `libheif-js@1.23.7` (package.json, sizes), `exifr@7.1.3` (dist sizes)
- npm registry: `npm view` for heic2any, heic-to, libheif-js, exifr, exifreader, exif-reader, heic-decode, file-type (versions, times, licenses, provenance, postinstall)
- https://vercel.com/docs/functions/limitations (Request body size 4.5 MB, 413 FUNCTION_PAYLOAD_TOO_LARGE; page last_updated 2026-08-24)
- `node_modules/next/dist/docs/.../serverActions.md` (bodySizeLimit is a Server Actions option)
- Repo files: `src/app/api/photos/route.ts`, `src/lib/images.ts`, `upload-form.tsx`, `dashboard-actions.ts`, `prisma/schema.prisma`, `next.config.ts`, tests listed above, `src/app/api/images/[...path]/route.ts` cache headers

### Secondary (MEDIUM confidence)
- https://github.com/MikeKovarik/exifr README (bundle table, `reviveValues`)
- https://github.com/catdad-experiments/libheif-js README (decoder API, wasm-bundle)
- caniuse / WebKit Bugzilla 231063 search results (`from-image` support; EXIF orientation 5-8 bug in Safari 15.x)

### Tertiary (LOW confidence)
- iOS canvas 16.7 MP limit; Safari WebP `toBlob` fallback; typical JPEG sizes; libheif `irot` handling in `display` (all `[ASSUMED]`, UAT-verified)

## Metadata

**Confidence breakdown:**
- Standard stack: MEDIUM — registry facts verified; slopcheck unavailable; heic-to provenance gap
- Architecture / server: HIGH — sharp behaviour executed locally, Vercel limits from docs
- Browser pipeline: MEDIUM — API-level correct; iOS memory + HEIC orientation need UAT
- Pitfalls: HIGH for server/DB, MEDIUM for browser

**Research date:** 2026-12-11
**Valid until:** 2027-01-10 (heic-to/libheif release monthly; re-check versions and the 48h rule at install time)
