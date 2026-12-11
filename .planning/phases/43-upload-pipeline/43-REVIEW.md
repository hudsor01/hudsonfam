---
phase: 43-upload-pipeline
reviewed: 2026-12-11T16:10:58Z
depth: standard
files_reviewed: 33
files_reviewed_list:
  - src/app/api/photos/route.ts
  - src/lib/images.ts
  - src/lib/image-sniff.ts
  - src/lib/taken-at.ts
  - src/lib/upload-limits.ts
  - src/lib/upload-constants.ts
  - src/lib/thumbnail-regen.ts
  - src/lib/dashboard-actions.ts
  - src/lib/collection-actions.ts
  - src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts
  - src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx
  - src/types/exifr-lite.d.ts
  - scripts/regen-thumbnails.ts
  - prisma/schema.prisma
  - prisma/migrations/20261211120000_cover_photo_fk_upload_index/migration.sql
  - next.config.ts
  - src/__tests__/api/photos-upload-atomic.test.ts
  - src/__tests__/api/photos-upload-authz.test.ts
  - src/__tests__/api/photos-upload-limits.test.ts
  - src/__tests__/api/photos-upload-validation.test.ts
  - src/__tests__/components/prepare-image.test.ts
  - src/__tests__/components/upload-form.test.tsx
  - src/__tests__/lib/collection-actions.test.ts
  - src/__tests__/lib/cover-photo-fk.test.ts
  - src/__tests__/lib/dashboard-actions.test.ts
  - src/__tests__/lib/image-sniff.test.ts
  - src/__tests__/lib/images.test.ts
  - src/__tests__/lib/next-config.test.ts
  - src/__tests__/lib/taken-at.test.ts
  - src/__tests__/lib/thumbnail-regen.test.ts
  - src/__tests__/lib/upload-limits.test.ts
  - src/__tests__/prod-readiness.test.ts
  - src/__tests__/production-bugs.test.ts
findings:
  critical: 1
  warning: 6
  info: 10
  total: 17
status: issues_found
---

# Phase 43: Code Review Report

**Reviewed:** 2026-12-11T16:10:58Z
**Depth:** standard (per-file, plus cross-file route.ts, images.ts, upload-limits.ts, upload-form.tsx and prepare-image.ts)
**Files Reviewed:** 33 (16 source, 17 test)
**Status:** issues_found

## Summary

The review covered the upload route, the image pipeline, the limit, sniff and date helpers, the client prepare and upload form, the delete paths, the FK migration, the thumbnail backfill, and every changed test. All 22 related test files pass (346 tests) and ESLint is clean on the phase files.

Most of the locked decisions are implemented correctly:

- **Auth order and limits:** 401, then banned 403, then collection 404/403, then Featured 409, then the 429 limit check, then the sniff and decode.
- **429 bodies:** each carries a stable `code` and a `Retry-After` header.
- **Burst and daily rules:** a rolling 60 s burst window that applies to everyone, and a daily cap on the America/Chicago calendar day with the owner exempt. The DST cases are tested and correct.
- **D-06:** `takenAt` is the wall-clock time from the raw EXIF string (`reviveValues: false`), validated on the server and stored as a UTC-labelled value.
- **Decode once:** the image is decoded once into a raw buffer. I checked 16-bit RGB, 16-bit grey and 8-bit grey inputs against sharp 0.35.6 and all come out correctly.
- **Upload cleanup:** a failed R2 write or a failed DB write removes the R2 objects already written.
- **Delete order:** the DB delete commits first, then R2 is cleaned best-effort.
- **Client limits:** the daily limit stops the batch, and the burst limit pauses for `Retry-After` and then resends once.

**Key concerns:**

- One code path still leaves orphaned R2 objects, which breaks UPL-05. The `sortOrder` count runs after the R2 writes and outside the compensating `try` (CR-01).
- The form has no unmount or cancel handling. A batch either hangs forever or keeps uploading in the background, depending on when the user navigates away (WR-01).
- The browser resize uses the canvas default `imageSmoothingQuality` ("low"). Under D-01 that resize *is* the stored original, so the aliasing is permanent (WR-02).
- HEIC routing trusts the file name and MIME over the actual bytes and never tries native decode first (WR-03).
- The limits count only successful uploads, so the decode cost of failing uploads is unbounded (WR-04).
- The size checks run before the collection checks, which contradicts the D-19 order the code comment says it keeps (WR-05).
- The thumbnail backfill's "no endpoint in logs" test does not cover the failure path, which is the path that can leak the endpoint (WR-06).

**The `react-hooks/set-state-in-effect` suppression (IN-01):** the current effect is correct under StrictMode. In dev it creates and revokes one extra set of URLs, and in production nothing is double-created. A cleaner lint-clean pattern does exist: create the URLs in the change handler and revoke on unmount with an empty-deps effect. It has a dev-only Fast Refresh caveat, described in IN-01.

## Critical Issues

### CR-01: The `sortOrder` count runs after the R2 writes and outside the compensating try, so a DB error leaves orphaned R2 objects (UPL-05)

**File:** `src/app/api/photos/route.ts:217-219`
**Issue:** `processImage` has already written all three R2 objects (lines 192-212) when this runs:

```ts
const sortOrder = collectionId
  ? await prisma.collectionPhoto.count({ where: { collectionId } })
  : 0;
```

The count is not inside the `try` at lines 223-259. If it rejects (Neon pooled-connection hiccup, the 5 s pool timeout, a cold start), the handler throws. Three things go wrong:

1. The original, thumbnail and medium objects for `photoId` stay in R2 with no DB row. The compensating `deleteImageFiles` never runs, and nothing logs the keys.
2. Next returns its default non-JSON 500. The client happens to map that to the Server error reason, but the route breaks its own `{ error }` contract.
3. The phase goal "uploads never leave orphans" (UPL-05, CONTEXT "Atomic upload: on any failure after the first R2 put, remove whatever was written") is not met on this path.

No test covers it: `photos-upload-atomic.test.ts` only rejects `photo.create`.

**Fix:** compute `sortOrder` before any R2 write, so a DB failure here happens while nothing exists to clean up. Put it with the limit check, before `processImage`:

```ts
// after checkUploadLimits(...), before randomUUID()/arrayBuffer()
const sortOrder = collectionId
  ? await prisma.collectionPhoto.count({ where: { collectionId } })
  : 0;
const finalPublished = resolvePublished(publishedRaw, collectionId);
```

Then remove lines 214-219. Add an atomic test in which `collectionPhoto.count` rejects. It should assert that `processImageMock` was not called, or, if you instead move the count inside the try, that `deleteImageFilesMock` was called. Either way the response should be a JSON 500 with `UPLOAD_COPY.server`.

## Warnings

### WR-01: The upload batch has no cancellation, so unmounting mid-batch either hangs the batch forever or keeps uploading in the background

**File:** `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx:101-105, 124-130, 142-249`
**Issue:** The unmount effect clears `timerRef` but never resolves the `pause()` promise, and `runBatch` has no cancellation check or `AbortController`. What happens depends on where the batch is when the user navigates away (client-side navigation via the sidebar while busy):

- **During a burst pause:** the timer is cleared and `await pause(ms)` never settles. The rest of the batch is silently dropped: no upload, no toast. The closure holds the prepared `FormData` (up to about 3.8 MB) until GC'd with the hung promise.
- **During prepare or fetch:** the loop keeps going after unmount. It prepares and uploads every remaining file in the background and fires the success and error toasts on whatever page the user is now on.

The two behaviours contradict each other, and neither was decided in the UI-SPEC. The `fetch` also cannot be aborted.

**Fix:** pick one behaviour and implement it. The recommended one is to stop on unmount:

```tsx
const cancelledRef = useRef(false);
const abortRef = useRef<AbortController | null>(null);
const pauseResolveRef = useRef<(() => void) | null>(null);

useEffect(() => {
  cancelledRef.current = false;
  return () => {
    cancelledRef.current = true;
    abortRef.current?.abort();
    if (timerRef.current) clearTimeout(timerRef.current);
    pauseResolveRef.current?.(); // let the awaiting loop exit
  };
}, []);

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    pauseResolveRef.current = resolve;
    timerRef.current = setTimeout(() => { timerRef.current = null; resolve(); }, ms);
  });

// in send(): abortRef.current = new AbortController();
//            fetch("/api/photos", { method: "POST", body, signal: abortRef.current.signal })
// in the loop: after every await, `if (cancelledRef.current) return;`
```

The effect sets `cancelledRef.current = false` on mount so the StrictMode simulated unmount does not leave it `true`. Add a test that unmounts during a burst pause and asserts that no further `fetch` and no toast follow.

### WR-02: The canvas downscale uses the default "low" smoothing quality, and under D-01 that output is the archival original

**File:** `src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts:269-274`
**Issue:** `ctx.drawImage(image.source, 0, 0, size.width, size.height)` runs with the default `imageSmoothingQuality` of `"low"`. Chrome and Firefox then use single-pass bilinear, which aliases (moire, jagged edges) at the ratios this phase targets: 24 MP iPhone 5712 to 2400 is 2.4x, 48 MP 8064 to 2400 is 3.4x, and desktop HEIC from heic-to is full resolution.

D-01 makes this browser output the stored original. Every server derivative is built from it, and keeping the untouched camera file is deferred to UPL-F1, so the quality loss is permanent. That conflicts with the project's "perfect by all measures" visual standard.

**Fix:**

```ts
const ctx = canvas.getContext("2d") as AnyContext | null;
if (!ctx) throw new PrepareError("unreadable");
ctx.imageSmoothingEnabled = true;
ctx.imageSmoothingQuality = "high";
```

Set these after every `canvas.width` / `canvas.height` reassignment, because resizing a canvas resets context state. That means inside the loop, as written above. An alternative is to decode at the target size with `createImageBitmap(file, { resizeWidth, resizeHeight, resizeQuality: "high", imageOrientation: "from-image" })`, which also lowers peak memory (see IN-09).

### WR-03: HEIC routing trusts name and MIME over the bytes, and never tries native decode

**File:** `src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts:47-60, 310-312`; `upload-form.tsx:117`
**Issue:** `isHeicLike` returns true when the extension is `.heic` or `.heif` or the MIME is `image/heic` or `image/heif`, even when `head` sniffs as JPEG or PNG. It also always sends HEIC to the WASM converter, even in browsers that decode HEIC natively (Safari 17+ on macOS and iOS). This causes three problems:

1. A JPEG saved with a `.heic` name, which some export and messaging tools produce, goes to `heicTo`, fails, and is reported as "Couldn't read this iPhone photo", although `createImageBitmap` would decode it.
2. On Safari every HEIC pays the roughly 3 MB converter download and the WASM decode. On iPhone that also means a much higher memory peak than the native path, for no benefit.
3. `HEIC_BRANDS` includes `mif1` and `msf1`, which are generic HEIF/MIAF brands also used as the *major* brand by some AVIF encoders. Those AVIF files go to the converter instead of native decode. The pick-time `isHeicLike` call in `upload-form.tsx:117` has no `head` bytes, so the preview decision also rests only on name and MIME.

**Fix:** let the bytes decide and use the converter only as a fallback:

```ts
const sniffed = head ? sniffImageType(head) : null; // reuse src/lib/image-sniff.ts (pure, client-safe)
if (sniffed) return encodeFrom(await decodeStandard(file));
if (isHeicLike(file, head)) {
  try { return encodeFrom(await decodeStandard(file)); } // Safari native HEIC
  catch { return encodeFrom(await decodeHeic(file, hooks)); }
}
return encodeFrom(await decodeStandard(file));
```

Drop `mif1`/`msf1` from the brands that force the converter, or check the compatible-brands list for `avif` before treating them as HEIC.

### WR-04: Limits count only successful uploads, so the decode cost of failing requests is unbounded (UPL-02)

**File:** `src/lib/upload-limits.ts:75-112`; `src/app/api/photos/route.ts:168-212`
**Issue:** D-10 counts `Photo` rows, so the burst and daily limits only see uploads that reached `photo.create`. Requests rejected at 400 (sniff, or `ImageDecodeError` "decode"), 413 or 500 never count.

An authenticated account (for example a compromised member) can send unlimited roughly 4 MB JPEGs just under 40 MP that are truncated at the very end. With `failOn: "error"`, libjpeg decodes almost the whole image before it raises "premature end of JPEG image", which I confirmed against sharp 0.35.6. Each request therefore costs a near-full 40 MP decode, and the 30-per-minute burst limit never trips. UPL-02 names "abuse and decode cost" as the threat, and the limit layer does not bound it.

**Fix:** D-10 forbids a new table in this phase, so:

- Record the gap explicitly in STATE.md as an AUTHZ-08 (Phase 44) requirement: a Better Auth DB-backed rate-limit rule on `POST /api/photos` that counts *attempts*.
- Add a comment at `checkUploadLimits` stating that it bounds stored uploads, not decode attempts.
- If a cheap in-phase mitigation is wanted, call `sharp(buffer, SHARP_INPUT_OPTIONS).metadata()` (header-only) before the full decode and reject when `width * height` exceeds the 2400px-target budget a browser-prepared upload can produce (about 5.8 MP). Legitimate clients always send at most 2400px images, so anything larger is not from the form.

### WR-05: The 413 size checks run before the collection 404/403/409 checks, contrary to the 41 D-19 order the comment claims to keep

**File:** `src/app/api/photos/route.ts:91-98, 126-128` vs `132-165`
**Issue:** The code comment at line 91 says the Content-Length precheck "does not change the 401 -> 403 -> 404/403 -> 409 -> body-read order", but it returns 413 before the collection checks, and so does `file.size > MAX_FILE_SIZE` at line 126. A member who posts an oversized body to Featured or to another member's album gets "Too large to upload" instead of the permission copy, and a full Featured returns 413 instead of 409. The 41 D-19 / D-10 contract says collection 404/403 and Featured 409 come before the body is processed. The size checks are body validation, and the tests (`photos-upload-validation.test.ts`) never pin the order between 413 and 403/404/409.

**Fix:** keep the header-only Content-Length precheck as a documented DoS exception, and reword the comment to say it intentionally precedes the collection checks. Move the `file.size` check to after the collection block, next to the limit check:

```ts
// after the Featured 409 block, before checkUploadLimits
if (file.size > MAX_FILE_SIZE) {
  return NextResponse.json({ error: UPLOAD_COPY.tooLarge }, { status: 413 });
}
```

Add tests: an oversize file to a forbidden collection gets 403, and to a missing collection gets 404.

### WR-06: The thumbnail backfill logs raw SDK error messages on failure, and the "no endpoint" test only checks the success path

**File:** `src/lib/thumbnail-regen.ts:74-77`; `scripts/regen-thumbnails.ts:89-91`; `src/__tests__/lib/thumbnail-regen.test.ts:107-114`
**Issue:** On failure, `io.log(`failed ${step.id}: ${message}`)` prints `err.message`, and `main().catch` prints `err.message` too. AWS SDK and network errors routinely embed the R2 host, for example `getaddrinfo ENOTFOUND <bucket>.<account-id>.r2.cloudflarestorage.com`, or a signature-mismatch message that echoes the canonical request host. The test "never logs endpoint or credential-looking text" uses a fake IO that always succeeds, so it asserts a guarantee the code does not provide. Phase 42-08 deliberately omits the connection host from public artifacts (see 43-06-SUMMARY line 44), and this script's output is pasted into SUMMARY files.

**Fix:** log a sanitized code instead of the message:

```ts
const code = (err as { name?: string; Code?: string; code?: string })?.Code
  ?? (err as { code?: string })?.code ?? (err as Error)?.name ?? "Error";
summary.failed.push({ id: step.id, error: code });
io.log(`failed ${step.id}: ${code}`);
```

Add a test whose `getObject` rejects with `new Error("getaddrinfo ENOTFOUND b.acct.r2.cloudflarestorage.com")` and assert that no log line matches `/r2\.cloudflarestorage|http/i`. Do the same in `main().catch`.

## Info

### IN-01: The blob-URL effect's `set-state-in-effect` suppression is correct, but a cleaner lint-clean pattern exists

**File:** `src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx:85-99`
**Issue:** The effect is correct, including under StrictMode. In dev, React runs mount, cleanup, mount: URL set A is created and revoked, then set B is created, and both `setPreviewUrls` calls batch to B, so no revoked URL is ever rendered. In production it creates exactly one URL per file. It still needs the lint suppression, and it renders once with no URLs and then again with them. That second render is flushed synchronously for discrete `change` events, so there is no visible flash.

A lint-clean alternative with no double create or revoke, even under StrictMode, is to create the URLs where the selection changes, in the event handler, and keep only an unmount cleanup:

```tsx
type Picked = { id: string; file: File; heic: boolean; url: string | null };
const liveUrls = useRef(new Set<string>());

const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  for (const u of liveUrls.current) URL.revokeObjectURL(u);
  liveUrls.current.clear();
  const next = Array.from(e.target.files ?? []).map((file) => {
    const heic = isHeicLike({ name: file.name, type: file.type });
    const url = heic ? null : URL.createObjectURL(file);
    if (url) liveUrls.current.add(url);
    return { id: crypto.randomUUID(), file, heic, url };
  });
  setPicked(next); setStates({}); setRun({ total: 0, finished: 0 });
};

useEffect(() => () => {
  for (const u of liveUrls.current) URL.revokeObjectURL(u);
  liveUrls.current.clear();
}, []);
// batch end: revoke picked.find(...).url for doneIds and delete it from liveUrls
```

Under StrictMode, the simulated unmount happens on first mount while `liveUrls` is empty, so nothing is revoked. Creation happens only in the handler, so nothing is double-created. The `previewUrls` state disappears too.

Caveat: Fast Refresh re-runs empty-deps effects, so after a hot edit in dev the previews show the file-name fallback until files are reselected. This only affects dev. Either pattern is acceptable. If you keep the current one, also add a `<StrictMode>` render test that asserts live (created minus revoked) URLs equal the number of picked non-HEIC files.

### IN-02: Production code uses optional chaining (`request.headers?.get`) only to accommodate test stubs

**File:** `src/app/api/photos/route.ts:92`
**Issue:** `NextRequest.headers` always exists. The `?.` exists only because the test helpers build `{ formData }` objects without headers (`photos-upload-atomic.test.ts:40`, `photos-upload-limits.test.ts:40`, and the `photos-upload-validation.test.ts` test "proceeds when the request stub has no headers").
**Fix:** give the stubs `headers: new Headers()`, use `request.headers.get(...)`, and delete the test that only exists for the missing-headers case.

### IN-03: The `Photo(uploadedById)` index is now redundant

**File:** `prisma/schema.prisma:26-27`; `src/__tests__/lib/cover-photo-fk.test.ts:33`
**Issue:** `@@index([uploadedById, createdAt])` serves every query that `@@index([uploadedById])` serves (left-prefix), so the single-column index only adds write cost. The test also locks the redundant index in.
**Fix:** drop it in the next owner-applied migration (`DROP INDEX "Photo_uploadedById_idx";`) and remove the assertion.

### IN-04: Limit numbers are duplicated as literals in UI copy and in the Retry-After value

**File:** `src/lib/upload-constants.ts:16-19`; `src/lib/upload-limits.ts:8-10, 90`
**Issue:** "300", "30" and "per minute" are hard-coded in `UPLOAD_COPY`, separately from `UPLOAD_DAILY_MAX`, `UPLOAD_BURST_MAX` and `UPLOAD_BURST_WINDOW_MS`. `retryAfterSeconds: 60` repeats the window. Changing one constant would silently desync the server copy from the enforced limit.
**Fix:** use `retryAfterSeconds: UPLOAD_BURST_WINDOW_MS / 1000`, and add a test asserting that `UPLOAD_COPY.dailyLimit` contains `String(UPLOAD_DAILY_MAX)` and `burstLimit` contains `String(UPLOAD_BURST_MAX)`. Keeping the copy literal is fine; the test is what prevents drift.

### IN-05: Dead `_originalFilename` parameter behind an eslint-disable

**File:** `src/lib/images.ts:123-125`; `src/app/api/photos/route.ts:198`
**Issue:** The parameter is unused, the lint warning is suppressed, and the route still passes `file.name`.
**Fix:** remove the parameter and the suppression, and drop the fourth argument at the call site and in the tests.

### IN-06: Route error logs dump whole error objects

**File:** `src/app/api/photos/route.ts:210, 243-257`
**Issue:** `console.error(..., err)` prints the full error. Prisma's known-request errors embed the invocation arguments (title, caption, `uploadedById`, `takenAt`). Prisma init and connection errors and AWS SDK network errors can include the Neon or R2 hostname. Vercel logs are private, but this is broader than the "log ids and keys only" intent of the orphan logs.
**Fix:** log `{ photoId, name: err.name, code: (err as {code?:string}).code }` and, for the orphan line, the keys. Skip the raw `err`, or log only `err.message` behind a length cap.

### IN-07: `deletePhoto` turns a concurrent delete into an unhandled error

**File:** `src/lib/dashboard-actions.ts:81-88`
**Issue:** The function calls `findUnique` and then `delete`. If two admins delete the same photo at once, the second `delete` throws P2025, which surfaces as a redacted Server Action error instead of `NOT_FOUND`.
**Fix:** wrap the delete:

```ts
try { await prisma.photo.delete({ where: { id } }); }
catch (e) { if ((e as {code?:string}).code === "P2025") return actionError("NOT_FOUND"); throw e; }
```

### IN-08: The backfill script does not validate its environment up front

**File:** `scripts/regen-thumbnails.ts:40-68`
**Issue:** If `R2_BUCKET`, `R2_ENDPOINT` or the keys are missing (for example when run from a worktree, which the memory notes warn about), every photo fails one by one with an SDK error. The run is then reported as N individual failures instead of one clear configuration error.
**Fix:** before `main` does any work, check `["DATABASE_URL","R2_BUCKET","R2_ENDPOINT","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY"]`. Print the missing *names* only and exit 1.

### IN-09: The client decodes at full resolution before resizing

**File:** `src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts:207-235`
**Issue:** `createImageBitmap(file, { imageOrientation })` decodes the full camera frame: about 96 MB RGBA for 24 MP and 195 MB for 48 MP. On iOS Safari under memory pressure that can fail, and the fallback `HTMLImageElement` path also decodes at full size. A legitimate photo then fails as "Couldn't read this file".
**Fix:** read the dimensions cheaply first (exifr `PixelXDimension`, or `img.decode()` on a non-rendered image), then call `createImageBitmap(file, { resizeWidth, resizeHeight, resizeQuality: "high", imageOrientation: "from-image" })`. This also fixes WR-02. Verify it in the iPhone UAT.

### IN-10: Test-quality gaps (no assertions fail today; these are blind spots and fragility)

**Files and lines:**
- `src/__tests__/api/photos-upload-atomic.test.ts`: no case for the `sortOrder` count rejecting after `processImage` (CR-01).
- `src/__tests__/components/upload-form.test.tsx`: no StrictMode render (IN-01), no unmount-mid-batch case (WR-01). The burst tests (lines 422-483) combine `shouldAdvanceTime: true` with "still 2 calls after 4000 ms of a 5000 ms pause" (line 440-442). Under a slow CI runner, real elapsed time adds to the fake clock, so the margin can be consumed and the test can flake.
- `src/__tests__/components/prepare-image.test.ts:263-284`: depends on the module-level `heicLoaded` flag. The converter-failure test only passes because the previous test already set it, so reordering or `.only` changes the outcome. Line 297 overwrites `URL.createObjectURL`/`revokeObjectURL` globally without restoring them.
- `src/__tests__/production-bugs.test.ts:298-300` and `src/__tests__/lib/image-sniff.test.ts:56-58`: duplicate tautological `MAX_FILE_SIZE` assertions. `production-bugs.test.ts:302-311` is a source-text grep that a comment containing `file.type` would break.
- `src/__tests__/api/photos-upload-limits.test.ts:90`: the daily `Retry-After` assertion of `'60'` only holds because `NOW` is exactly 60 s before Chicago midnight. Add a comment, or assert against `nextChicagoDayStart(NOW)`.

**Fix:** add the missing cases, give the HEIC tests `vi.resetModules()` plus a dynamic import (or export a test-only reset), restore the `URL` statics in `afterEach`, and widen the burst-test margins (for example advance 3000 ms of a 5000 ms pause).

---

_Reviewed: 2026-12-11T16:10:58Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

## Fixes Applied

**Applied:** 2026-12-11, on branch `phase/43-upload-pipeline`. One atomic commit per finding.
**Gates after all fixes:** `bun run test` passed (56 files, 960 tests), `bun run lint` was clean, and `bun run typecheck` was clean. No lint suppressions were added; two were removed (IN-01, IN-05).

| ID | Commit | Status | Notes |
|----|--------|--------|-------|
| CR-01 | c3b4750 | fixed | `sortOrder` count now runs before `processImage`; a count failure returns JSON 500 (`UPLOAD_COPY.server`) with no R2 write. Nothing async runs between `processImage` and the guarded create, so every later failure runs `deleteImageFiles`. Tests: count rejects (no `processImage`, no delete) and call order. |
| WR-01 | d822a09 | fixed: requires human verification | Cancelled ref (reset on mount for StrictMode), checked after every await. `AbortController` passed to `fetch`. The burst pause resolves on unmount. After unmount there are no uploads, state updates or toasts. Four tests. |
| WR-02 | 3e1fdb6 | fixed | `imageSmoothingEnabled = true` and `imageSmoothingQuality = "high"` are set after every canvas resize, before `drawImage`. The canvas stub asserts both on each pass. |
| WR-03 | d7baae0 | fixed: requires human verification | Routing uses the first 32 bytes: `ftyp` major or compatible brand in the HEVC set means HEIC. `mif1`/`msf1` count as HEIC only with no `avif`/`avis` brand. Detected HEIC tries native `createImageBitmap(from-image)` first and loads heic-to only if that fails, so the converter captions appear only then. A JPEG named `.heic` takes the normal path. `isHeicLike` is now a name/MIME preview hint only. Needs Safari/iPhone UAT. |
| WR-04 | 78f8a78 | fixed | Upload `limitInputPixels` = `MAX_UPLOAD_INPUT_PIXELS` = 2400 * 2400 (5,760,000). Tests: 2400x2400 passes, 2401x2400 is rejected, 42 MP is still rejected. **Deviation:** `buildThumbnail` keeps a separate 40 MP guard, because pre-phase-43 originals were width-capped only (`resize(2400, null)`), so legacy portraits can be 2400x3200 and the 43-13 backfill must still read them (test added). Per-account accounting of failed decodes is deferred to AUTHZ-08. |
| WR-05 | 146f9b4 | fixed | The `file.size` 413 check moved after the collection 404/403/409 block, before the limit check. The header-only Content-Length precheck stays first; its comment now says it is a cheap DoS guard and the only exception to the 41 D-19 order. Order tests cover 404, 403, 409 and 413, and the precheck. |
| WR-06 | 1003d62 | fixed | New `errorCode()` (`src/lib/error-summary.ts`) returns only an identifier-shaped AWS `Code`, a Node/Prisma `code`, or the error `name`. The regen core and `main().catch` log the photo id plus that code. Failure-path test asserts no `http` / `r2` / `cloudflarestorage` / `R2_` in the logs. |
| IN-01 | 58086c6 | fixed | Blob URLs are created in the change handler and tracked in a live Set. They are revoked on reselection, after upload, and in an unmount-only cleanup. The suppression and the `previewUrls` state are gone. Tests: StrictMode, partial failure, retry, and unmount mid-batch, each checking create/revoke counts. |
| IN-02 | 1547672 | fixed | Request stubs carry `new Headers()`, `request.headers.get(...)` has no optional chaining, and the missing-headers test is deleted. |
| IN-03 | none | deferred | The index is already applied in production; dropping it needs an owner-applied migration. |
| IN-04 | 22c4dfa | fixed | The limit constants moved to `upload-constants.ts` and are re-exported from `upload-limits.ts`. Copy uses template literals, and the rendered text is byte-identical (the UI-SPEC equality test is unchanged). Burst `retryAfterSeconds` = `UPLOAD_BURST_WINDOW_MS / 1000`. A drift test was added. |
| IN-05 | 367868f | fixed | The parameter and its `eslint-disable` are removed, along with the extra argument in the route and in `scripts/round-trip-verify.ts`. |
| IN-06 | a6f27eb | fixed | `errorSummary()` logs `{ name, code?, message }` with the message capped at 200 chars. It replaces raw `err` objects in the route logs and the `processImage` cleanup log. Orphan logs keep the photo id and keys. |
| IN-07 | c4b10cf | fixed | P2025 on `photo.delete` returns `actionError("NOT_FOUND")` and does not touch R2 (same pattern as `isForeignKeyViolation`). Test added. |
| IN-08 | d245057 | fixed | `missingRegenEnv()` checks DATABASE_URL and the R2_* vars. The script prints only the missing names and exits 1 before any work. Tests added. |
| IN-09 | none | deferred | The client full-resolution decode is covered by the iPhone UAT. |
| IN-10 | 7da7815 | fixed | Burst-test margins widened, URL statics restored, daily Retry-After asserted against `nextChicagoDayStart`, duplicate `MAX_FILE_SIZE` tautology dropped, and the route source check ignores comments. The sortOrder, StrictMode, unmount and `heicLoaded`-isolation gaps were closed in CR-01, IN-01, WR-01 and WR-03. |
