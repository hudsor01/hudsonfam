# Phase 43: Upload Pipeline - Context

**Gathered:** 2026-12-10
**Status:** Ready for planning

<domain>
## Phase Boundary

Family members can upload real phone photos reliably and safely, and uploads and deletes never leave orphans. Requirements: UPL-01..06.

In scope:
- **Browser-side processing:** resize and re-encode in the browser before upload, so every request stays under Vercel's 4.5 MB body limit. HEIC files are converted in the browser.
- **Server validation:** the server rejects HEIC/HEIF bytes and anything whose magic bytes are not JPEG/PNG/WebP/GIF. sharp runs with an input-pixel limit and a single full-resolution decode.
- **Limits:** a per-user burst limit and a daily cap.
- **Capture date:** EXIF `takenAt` is recorded under a defined rule. This closes WR-04.
- **Atomicity:** atomic upload and delete (no orphaned R2 objects or DB rows), plus a `Collection.coverPhotoId` FK with `onDelete: SetNull`.
- **Preview blob URLs:** one blob URL per file, revoked on cleanup.
- **Thumbnails:** 800px thumbnails, including regenerating the existing ones (D-03).

Not in scope:
- Presigned direct-to-R2 upload (UPL-F1, deferred).
- Better Auth DB-backed rate limiting (AUTHZ-08) and zod FormData validation (SEC-07). Both are Phase 44.
- Photo cache headers and the published filter (Phase 44).
- Keeping raw full-resolution originals and soft delete (DATA-06, Phase 47).
- Showing or sorting by `takenAt` anywhere on the site.

</domain>

<decisions>
## Implementation Decisions

### Carried forward (locked earlier; not re-asked)
- **Upload architecture:** browser-side resize (PROJECT.md:80, :114). Presigned upload stays deferred as UPL-F1.
- **Migrations:** hand-authored by Claude, applied by the owner (`npx prisma migrate deploy`), and never auto-applied. Claude never runs `prisma migrate` or `db push` (41 D-08, 42-CONTEXT.md:34, ROADMAP.md:250). The `coverPhotoId` FK is such an owner-confirmed migration (ROADMAP.md:338).
- **Dependencies:** bun only. The Aikido 48h minimum age is never bypassed. Packages land as `package.json` and `bun.lock` committed together, with only the entries a plan lands. The owner's uncommitted `package.json`, `.gitignore` and `CLAUDE.md` edits stay out of phase commits. Any new package gets a provenance and install-script check plus the owner's OK (42-01 precedent).
- **Release:** a dedicated phase branch and PR to `main`. Claude never pushes to `main`. The merge happens after green checks and the owner's go, using `gh pr merge --merge --match-head-commit <sha>`. After the merge, Claude watches the production deployment and re-probes (42 D-05, D-06; 41 D-18).
- **UAT:** Claude drives the owner's Chrome and gives the owner one action at a time (42 D-08). Previews share the production Neon database and R2 bucket. Use the D-07 round-trip: a temporary `UAT – delete me` album, upload, check every photo surface, delete in the app, then verify with read-only SELECTs and an R2 list/head check against the normalized endpoint plus a positive control (42-08 gotcha).
- **Permissions (Phase 41):**
  - Surface collections (Memorial, Featured) are owner-only, including `collectionId` on upload. `FEATURED_MAX` is 9 (41 D-06).
  - Members mutate only their own photos and the albums they created (41 D-07).
  - Deleting is owner or admin only.
  - Route handlers return UI-copy strings in `{ error }` (41 D-19). Check order: 401, then 403 banned, then collection 404/403, then Featured 409, then the body read.
- **Image path:** the image optimizer is off (`images.unoptimized: true`). The `/api/images` derivatives are the only image path.

### Originals and sizes
- **D-01: The browser-shrunk upload is the stored original.**
  - The server re-encodes it to WebP under `originals/{albumId}/{photoId}.webp` as today.
  - Keeping the untouched camera file stays with UPL-F1 (deferred).
  - Existing photos are not reprocessed.
- **D-02: The stored original is capped at 2400px on the long edge.**
  - Landscape stays 2400 wide; portrait becomes about 1800x2400.
  - Apply the cap in both places: the browser resize and the server (`resize` with `fit: 'inside'`, `withoutEnlargement`). Today the cap is width-only (`resize(2400, null)`).
  - Existing 2400x3200 portrait originals stay as they are.
- **D-03: Thumbnails move from 400px to 800px**, so they are sharp on Retina and phone screens. Medium stays 1200px.
  - New uploads produce 800px thumbnails. Existing thumbnails are rebuilt from their stored originals by a one-time script.
  - The owner approves the script run, which goes against production R2 sequentially on the main working tree (`.env.local` is gitignored, so it can't run in worktrees).
  - The derived key name `derived/{id}-thumbnail.webp` does not change, so URLs stay the same.

### iPhone HEIC photos
- **D-04: HEIC/HEIF chosen on a computer is converted in the browser.**
  - The converter is lazy-loaded only when a HEIC/HEIF file is picked, so most users never download it.
  - The converted image then goes through the same resize path.
  - The new package passes the usual gate before landing: 48h minimum age, provenance, install-script review, then the owner's OK.
  - The server still rejects HEIC/HEIF bytes (UPL-01). `image/heic` and `image/heif` leave `ALLOWED_TYPES`.
  - The file input keeps accepting HEIC so desktop users can pick these files.
  - iOS keeps transcoding to JPEG on its own.
- **D-05: When files in a batch fail, the form keeps going.**
  - The rest of the batch finishes.
  - Each failed file is listed with a plain reason: too large, unreadable or unsupported, daily limit reached, network error, or server error.
  - One **Retry failed** button re-sends only the failed files.
  - A non-JSON 413 from the platform shows a clear size message, never "Upload failed".
  - **Amended 2026-12-10 (owner, during UI-SPEC review):** hitting the daily limit stops the batch, and the remaining files go into the Retry failed list. Hitting the per-minute limit pauses about 60s, then resumes automatically. Every 429 body carries a stable `code` (`daily_limit` or `burst_limit`).

### Photo date rule (closes WR-04)
- **D-06: `takenAt` records the camera clock time (wall-clock), with no timezone conversion.**
  - A 9:00 AM Tokyo photo is stored and shown as 9:00 AM on that date.
  - `OffsetTimeOriginal` is ignored.
  - The existing `takenAt DateTime?` column (timestamp without time zone) holds the wall-clock value, so no schema change is needed.
  - Convention: the wall-clock components are written as a UTC-labelled `Date`, and any future display must format with `timeZone: 'UTC'`.
  - Document this rule in code and in PROJECT.md, and remove WR-04 from STATE.md Deferred Items.
- **D-07: Photos without a camera date leave `takenAt` empty.** This covers screenshots, scans, and edited or messaging-app images. Upload time is already in `createdAt`.
- Because the browser re-encode strips EXIF, the capture date is read in the browser from the source file before resizing and sent as a form field.
  - The server validates the value: format `YYYY-MM-DDTHH:MM:SS`, and a plausible range from 1900 to now plus one day.
  - Anything invalid is stored as null.
- Existing photos can't be backfilled, because their stored WebP copies carry no EXIF.

### Upload limits
- **D-08: Daily cap of 300 uploads per person.**
  - Message: "Daily upload limit reached (300). Try again tomorrow."
  - The owner is exempt from the daily cap only.
- **D-09: Burst limit of 30 uploads per minute per person, for everyone including the owner.**
- **D-10: Counts come from the `Photo` table by `uploadedById` and `createdAt`, so there is no new table or package.**
  - Over a limit, the server returns 429 with the UI-copy message.
  - The check runs after the auth, banned and collection checks and before the body is processed.
  - Small overshoot under concurrent requests is acceptable, the same best-effort stance as the Featured cap.

### Claude's Discretion
- **Browser encode format and quality:** pick the best mix of quality and size under about 4 MB, for example JPEG at about 0.9.
- **Server body limit:** use about 4 MB so the app's message wins over the platform's 413.
- **Server Actions body limit:** decide whether to remove `serverActions.bodySizeLimit: "10mb"` or lower it to about 1 MB (audit #7/#31), and update `next-config.test.ts`.
- **Sharp settings:**
  - `limitInputPixels`: about 40 MP, per the audit.
  - `failOn`: use `failOn` ('error' or similar). sharp 0.35 removed `failOnError` (42-RESEARCH.md:470-473).
  - Single decode: decode once, then derive medium and thumbnail from the 2400px buffer, or use `.clone()`.
  - Animated GIFs keep the first frame.
- **Magic-byte sniffing:** hand-rolled or a small vetted helper. Use the actual bytes for format, never `file.type`.
- **EXIF reader in the browser:** a maintained small library, or a minimal parser for DateTimeOriginal (tag 0x9003). A library is subject to the D-04 package gate.
- **Daily window:** recommend the America/Chicago calendar day, which matches the site's display timezone and the "try again tomorrow" copy.
- **Count index:** whether to add a `Photo(uploadedById, createdAt)` index in the same owner-applied migration as the FK.
- **Atomic upload:**
  - Write the Photo and CollectionPhoto rows in one `$transaction`.
  - On any failure after the first R2 put, remove whatever was written with a compensating `deleteImageFiles`.
  - Handle a failed `photo.create`, which today has no try.
- **Atomic delete:** commit the DB delete, then delete from R2 best-effort with logging, and always revalidate.
- **Cover photos:** before the FK, check for dangling `coverPhotoId` values with a SELECT. Any data fix is an owner-approved step.
- **Preview blob URLs:** use a `useMemo`/`useEffect` keyed on the file list, revoked on removal, after upload and on unmount.
- **Thumbnail regeneration:** how the script handles cached 400px copies. Cache headers are Phase 44's, but note any stale-cache effect.
- **Plans and PRs:** the split of plans and PRs. Recommended: one PR, with an owner-gated migration checkpoint and an owner-gated thumbnail backfill checkpoint.
- **Phase branch:** the branch may be cut from `origin/main` if `milestone/v7.0-hardening` is still one merge commit behind (the trees are identical). Otherwise the owner catches it up first.
- **Real-phone UAT:**
  - The owner uploads from their iPhone by hand, one action at a time.
  - Claude covers the desktop runs: a 12 MB JPEG, a HEIC file in Chrome, a renamed non-image, the limit messages, and a failure followed by Retry failed.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and scope
- `.planning/REQUIREMENTS.md` (lines 55-62, :100, :109): UPL-01..06 verbatim. UPL-F1 is deferred, and presigned upload is out of scope.
- `.planning/ROADMAP.md` (Phase 43, lines 323-339): the success criteria, owner-decision line and the FK migration note.

### Audit evidence and recommended fixes
- `.planning/v7.0-AUDIT.md` §3 (lines 85-103): UPL-01 (4.5 MB limit and HEIC), UPL-02 (abuse and decode cost), UPL-03 (`takenAt` never extracted), UPL-04 (orphans and `coverPhotoId`), UPL-05 (blob URL leak).
- `.planning/research/v7.0-audit-raw.json`: raw findings #7, #9, #13, #23, #31, #34, #38, #51, #52, #54, #61, #68, #69 and #72. These hold the extra detail: the 413 non-JSON handling, the `serverActions` limit, `limitInputPixels`/`failOn`, the EXIF tag ID 0x9003, and the compensating delete.

### Prior decisions and procedures
- `.planning/phases/41-auth-access-lockdown/41-CONTEXT.md`: D-06, D-07, D-08, D-09, D-18 and D-19 (permissions, migration precedent, error contract).
- `.planning/phases/42-security-dependency-upgrades-package-hygiene/42-CONTEXT.md`: D-05..D-08 (release and UAT), D-10 (thumbnails deferred to 43), D-11 (dependency fallback), D-14 (`verify:roundtrip`).
- `.planning/phases/42-security-dependency-upgrades-package-hygiene/42-RESEARCH.md` (lines 470-479): sharp 0.35 option changes.
- `.planning/phases/42-security-dependency-upgrades-package-hygiene/42-08-SUMMARY.md`: the R2 verification procedure (normalized endpoint plus positive control).
- `.planning/PROJECT.md` (:89 WR-04, :110 America/Chicago display rule).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/lib/images.ts`:
  - `processImage` (:114): today 5 sharp instances, 3 full decodes and 3 sequential `PutObjectCommand`s.
  - `deleteImageFiles` (:232-266): one `DeleteObjectsCommand`; ignores NoSuchKey and throws on real errors.
  - `resolveImageKey` (:203-221).
  - `normalizeR2Endpoint` and `getR2Client`.
- `src/lib/permissions.ts`: `canMutateCollection` (:30-34), `canDeletePhoto` (:53).
- `src/lib/featured.ts`: `FEATURED_MAX` and `FEATURED_FULL_MESSAGE`.
- shadcn `Progress`, Sonner toasts and `AlertDialog`, already used by the upload form and photo actions.
- The `bun run verify:roundtrip` script (42 D-14) is the base for R2 checks and the thumbnail backfill pattern.

### Established Patterns
- **The upload route** is `POST /api/photos`, a Route Handler (`src/app/api/photos/route.ts:69`), not a Server Action. It is the only server entry point.
  - Check order: auth, banned, collection 404, `canMutateCollection` 403, Featured 409, then the buffer read.
  - `MAX_FILE_SIZE` is 20 MB (:19) and is checked after the whole `formData()` has been parsed.
  - The type check (:114-121) trusts `file.type`.
  - `photoId` is `randomUUID()` (:168).
  - `photo.create` (:195) has no try.
  - The `collectionPhoto` write (:211-222) is not in a transaction.
- **The upload UI** is `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx`, the only client caller.
  - It sends files sequentially, one `FormData` per file.
  - `accept=` includes heic/heif (:129).
  - `URL.createObjectURL` is called inline in render (:149), with no revoke anywhere in `src`.
  - The 413 fallback is "Upload failed" (:73-74).
  - The `error` state is dead (`const [, setError]`).
  - "View all photos" is a plain `<a>` (:224).
- **Delete:**
  - `deletePhoto` (`src/lib/dashboard-actions.ts:78-98`) deletes the DB row, then R2, with no catch. It doesn't clear `coverPhotoId`.
  - `deleteCollection` (`src/lib/collection-actions.ts:254-263`) keeps the photos.
  - `Collection.coverPhotoId` is a plain `String?` with no FK (`prisma/schema.prisma:35`), and no UI sets it today.
  - The public /photos page uses `coverPhotoId ?? first photo` (`(public)/photos/page.tsx:46-50`).
- **EXIF:** `extractExifDate` (`images.ts:76-100`) regex-scans for the ASCII name `DateTimeOriginal`, which real EXIF never contains (it stores tag ID 0x9003). `takenAt` is therefore always null today; this was verified with sharp `withExif`.
- **HEIC in sharp:** the prebuilt sharp 0.35.6 reports `heif.input.fileSuffix = ['.avif']`, so it has no HEVC decoder. HEIC can't be decoded server-side.
- **Schema:** `Photo` has no `mediumPath` column (the key is derived). `uploadedById` is not an FK. There are no rate-limit tables.
- **Tests:**
  - Mocked sharp/S3 tests live in `src/__tests__/lib/images.test.ts`.
  - Route authz is covered in `src/__tests__/api/photos-upload-authz.test.ts`.
  - `src/__tests__/production-bugs.test.ts:291-340` re-declares `ALLOWED_TYPES` and `MAX_FILE_SIZE` locally. It should import them, or be replaced.
  - `src/__tests__/prod-readiness.test.ts:86-95` requires at least as many `.rotate()` calls as `.resize(` calls in `images.ts`. The single-decode refactor must keep this check meaningful.
  - `src/__tests__/lib/next-config.test.ts:18-19` locks the 10 MB `serverActions` limit.
  - No tests cover: a positive `takenAt`, partial failure, MIME/size rejection, or `UploadForm` behaviour.

### Integration Points
- Upload page: `src/app/(dashboard)/dashboard/photos/upload/page.tsx` (`requireRole` for all roles; the collection list is pre-filtered).
- The image read route `src/app/api/images/[...path]/route.ts` serves `?size=thumbnail|medium`. A missing R2 object redirects (307) to the placeholder; a missing DB row returns 404 JSON.
- The migration for the `coverPhotoId` FK goes in `prisma/migrations/`, hand-authored and applied by the owner.

</code_context>

<specifics>
## Specific Ideas

- AirDropped iPhone photos uploaded from the owner's Mac in Chrome must just work. That is the reason for D-04.
- Limit message copy: "Daily upload limit reached (300). Try again tomorrow."
- HEIC copy, used only if conversion fails: a plain reason, for example "Couldn't read this iPhone photo. Try exporting it as JPEG."
- The owner will do family-archive bulk loads, hence the daily-cap exemption.

</specifics>

<deferred>
## Deferred Ideas

- Keeping the untouched full-resolution camera file, together with presigned direct-to-R2 upload: UPL-F1, and DATA-06 in Phase 47.
- Showing or sorting photos by capture date: a new capability for a future phase.
- Better Auth DB-backed rate limiting and zod FormData validation: Phase 44 (AUTHZ-08, SEC-07).
- Photo cache headers, including stale thumbnails after the backfill: Phase 44.

</deferred>

---

*Phase: 43-upload-pipeline*
*Context gathered: 2026-12-10*
