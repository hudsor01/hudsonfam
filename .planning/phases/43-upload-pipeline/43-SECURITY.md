---
phase: 43
slug: upload-pipeline
status: verified
threats_open: 0
asvs_level: 1
created: 2026-12-11
---

# Phase 43 - Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Browser -> POST /api/photos | Authenticated family member uploads an image (multipart) | Image bytes, takenAt string, collectionId, title/caption |
| Route -> sharp decoder | Untrusted bytes decoded server-side | Image bytes (decompression/pixel-flood risk) |
| App -> Cloudflare R2 | Server writes/deletes originals and derivatives | Re-encoded WebP objects (EXIF stripped) |
| App -> Postgres (Neon) | Photo rows, per-user upload counts, Collection cover FK | Row data, user ids |
| Owner/CLI -> production DB and R2 | Migration apply, thumbnail backfill | Schema change, derived objects |
| Repo (public) / PR / UAT docs | Planning artifacts committed publicly | Must carry rules, ids, counts only |
| npm registry -> repo | heic-to and exifr dependencies | Third-party code (browser only, lazy-loaded) |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation (evidence) | Status |
|-----------|----------|-----------|-------------|-----------------------|--------|
| T-43-01 | Tampering | sniffImageType | mitigate | Magic-byte-only sniff, HEIC/short buffers return null: src/lib/image-sniff.ts:7-48; route rejects null at src/app/api/photos/route.ts (sniffImageType call, 400 unreadable); src/__tests__/lib/image-sniff.test.ts | closed |
| T-43-02 | Tampering | parseTakenAt | mitigate | Strict regex, round-trip check, 1900..now+1 day, null otherwise: src/lib/taken-at.ts:13-24; src/__tests__/lib/taken-at.test.ts | closed |
| T-43-03 | Denial of Service | checkUploadLimits | mitigate | Burst 30/60 s all roles, daily 300 non-owner on Chicago day, counts Photo rows: src/lib/upload-limits.ts:84-116; constants src/lib/upload-constants.ts:10-16; test src/__tests__/lib/upload-limits.test.ts | closed |
| T-43-04 | Tampering | branch creation | mitigate | 43-07/43-12 SUMMARY: owner files (.gitignore, CLAUDE.md, package.json) still modified and untouched; git status confirms same three owner-modified files at audit time; merge not conflicted | closed |
| T-43-05 | Information Disclosure | committed source | accept | See Accepted Risks Log (AR-43-01) | closed |
| T-43-06 | Denial of Service | formData() on huge bodies | mitigate | Content-Length precheck > MAX_FILE_SIZE + MAX_REQUEST_OVERHEAD -> 413 before formData(): route.ts (contentLength block); file.size > 4 MiB -> 413; constants upload-constants.ts:3-6; tests src/__tests__/api/photos-upload-validation.test.ts | closed |
| T-43-07 | Tampering | renamed/polyglot files, HEIC | mitigate | sniffImageType on buffer bytes; file.type never read in route.ts; null -> 400 | closed |
| T-43-08 | Denial of Service | upload spam / storage abuse | mitigate | checkUploadLimits called in route.ts before body processing; 429 with Retry-After header. Residual: failed decode attempts are not counted (WR-04, deferred to AUTHZ-08, recorded in STATE.md and upload-limits.ts doc comment); per-request decode cost bounded by MAX_UPLOAD_INPUT_PIXELS. Plan's stated mitigation (counts from Photo table) is present | closed |
| T-43-09 | Elevation of Privilege | check order | mitigate | route.ts order: getSession 401 -> isBannedSession 403 -> (Content-Length 413 documented exception) -> collection 404/403 -> Featured 409 -> file.size -> checkUploadLimits -> sniff; tests photos-upload-validation.test.ts / photos-upload-atomic.test.ts | closed |
| T-43-10 | Tampering | takenAt form field | mitigate | route.ts photo.create uses parseTakenAt(takenAtRaw, new Date()); invalid -> null | closed |
| T-43-11 | Information Disclosure | error bodies | mitigate | Route responses use UPLOAD_COPY strings only (upload-constants.ts:19-30); no file.type echo; collection errors fixed strings | closed |
| T-43-12 | Denial of Service | decompression bomb / pixel flood | mitigate | limitInputPixels = 2400*2400 (6.25 MP, stricter than planned 40 MP) via SHARP_INPUT_OPTIONS: src/lib/images.ts:80-83; pixel_limit mapped to 413 in route; single decode; stored-read path keeps 40 MP (images.ts:90); tests images.test.ts | closed |
| T-43-13 | Tampering | corrupt/truncated input | mitigate | failOn: "error" -> ImageDecodeError("decode") (images.ts:80-83,128-135); route maps to 400 | closed |
| T-43-14 | Information Disclosure | EXIF/GPS in stored files | mitigate | No keepMetadata/withMetadata anywhere in src (grep empty); test asserts input has EXIF and every output has none: src/__tests__/lib/images.test.ts:180-183 | closed |
| T-43-15 | Repudiation | orphaned R2 objects after partial writes | mitigate | processImage catch calls deleteImageFiles, logs errorSummary on cleanup failure, rethrows: images.ts:165-174 | closed |
| T-43-16 | Denial of Service | Server Action body limit 10mb | mitigate | No bodySizeLimit in next.config.ts (comment at experimental block states default applies); test src/__tests__/lib/next-config.test.ts | closed |
| T-43-17 | Repudiation | orphan R2 objects after failed DB write | mitigate | Compensating deleteImageFiles in photo.create catch, orphan keys logged on failure: route.ts; test photos-upload-atomic.test.ts | closed |
| T-43-18 | Tampering | half-linked rows | mitigate | Single nested create (collections: { create }) in route.ts photo.create | closed |
| T-43-19 | Repudiation | dangling DB row after failed R2 delete | mitigate | DB delete first, R2 best-effort with logged orphan ids, revalidate always: src/lib/dashboard-actions.ts:83-117 | closed |
| T-43-20 | Denial of Service | unhandled P2003 on cover update | mitigate | isForeignKeyViolation -> actionError("COVER_NOT_IN_COLLECTION"): src/lib/collection-actions.ts:219,256-257 | closed |
| T-43-21 | Information Disclosure | error bodies leaking exception text | mitigate | Route returns UPLOAD_COPY only; details via errorSummary to logs (src/lib/error-summary.ts); deletePhoto logs errorSummary (dashboard-actions.ts:106-111) | closed |
| T-43-22 | Elevation of Privilege | delete authz | accept | AR-43-02; verified unchanged requireRole(["owner","admin"]) at dashboard-actions.ts:84 | closed |
| T-43-23 | Tampering | unreviewed migration applied automatically | mitigate | 43-06-SUMMARY: migration pending until owner ran migrate deploy; Claude ran SELECT-only; migration hand-authored header at migration.sql:1-2 | closed |
| T-43-24 | Denial of Service | ADD CONSTRAINT on dangling covers | mitigate | Pre-check SELECT documented in migration.sql:3-4; executed in 43-06 (0 rows) | closed |
| T-43-25 | Tampering | referential integrity of coverPhotoId | mitigate | FK ON DELETE SET NULL in migration.sql:12 and schema.prisma:42 (onDelete: SetNull); test src/__tests__/lib/cover-photo-fk.test.ts | closed |
| T-43-26 | Information Disclosure | docs in a public repo | mitigate | Grep of phase dir for emails, postgres URLs, r2 hostnames, neon hosts: only generic example hostnames in review/plan text; no real identifiers | closed |
| T-43-27 | Tampering | automatic/unreviewed schema change | mitigate | 43-06-SUMMARY: owner ran migrate deploy; Claude read-only SELECT via MCP; no migrate/db push by Claude | closed |
| T-43-28 | Denial of Service | failed ADD CONSTRAINT | mitigate | 43-06-SUMMARY: pre-check 0 rows, no data fix needed, apply succeeded | closed |
| T-43-29 | Tampering | previews sharing prod DB | mitigate | 43-06 applied before 43-11 UAT (commit order c7b3055 before b33796e); code tolerates FK present | closed |
| T-43-30 | Information Disclosure | SUMMARY in public repo | mitigate | 43-06-SUMMARY:44 omits connection host; grep finds no connection strings | closed |
| T-43-SC | Tampering | npm install heic-to / exifr | mitigate | 43-07-SUMMARY: blocking owner checkpoint with license/provenance/age/install-script table (both >48 h, no install scripts), exact pins package.json:36,38 ("7.1.3","1.6.7"), bun.lock committed in 22b89af; heic-to only dynamic import (prepare-image.ts:238), no static import (grep empty); exifr dynamic import (prepare-image.ts:210) | closed |
| T-43-31 | Tampering | owner target package.json | mitigate | 43-07-SUMMARY: scratch-dir install, update-index --cacheinfo, sha256 backup, owner-hunk equality check; git diff-tree shows only 2 added lines; owner diff still present | closed |
| T-43-32 | Elevation of Privilege | install scripts | mitigate | 43-07-SUMMARY evidence table: Install scripts "no" for both packages, checked before install | closed |
| T-43-33 | Repudiation | LGPL-3.0 dependency | accept | AR-43-03 | closed |
| T-43-34 | Information Disclosure | EXIF GPS in uploads | mitigate | Client canvas re-encode + only DateTimeOriginal string sent (prepare-image.ts exifr lite block-level date read, canvas toBlob at :302); server re-encode strips again (T-43-14 evidence) | closed |
| T-43-35 | Tampering | malicious HEIC/EXIF decoder bugs | accept | AR-43-04 | closed |
| T-43-36 | Tampering | client bypass (direct POST) | mitigate | Server independently enforces size, sniff, pixel limit, takenAt (route.ts, images.ts); no client trust | closed |
| T-43-37 | Denial of Service | memory exhaustion on large decodes | mitigate | MAX_EDGE 2400 (prepare-image.ts:8), bitmap.close() (:223,:378) and finally cleanup (:281,:344,:377); sequential one-file-at-a-time batch | closed |
| T-43-38 | Information Disclosure | raw error text shown to users | mitigate | Client renders reason codes mapped to UPLOAD_COPY via classifyResponse (prepare-image.ts:136-160), never raw status/exception text | closed |
| T-43-39 | Denial of Service | blob URL leak | mitigate | createObjectURL tracked in liveUrlsRef, revoked on change, completion, unmount: upload-form.tsx:96,105,131,137 | closed |
| T-43-40 | Denial of Service | client hammering on 429 | mitigate | retryAfterMs clamped 1-120 s (prepare-image.ts:131-135); daily_limit stops batch (upload-form.tsx:254-256); pause uses outcome.retryAfterMs (:240) | closed |
| T-43-41 | Spoofing | passthrough copy injection | accept | AR-43-05 | closed |
| T-43-42 | Tampering | accidental production writes | mitigate | Dry-run default, writes only with --apply, unknown args exit 1 (scripts/regen-thumbnails.ts:36-41); grep finds no delete code in script or src/lib/thumbnail-regen.ts | closed |
| T-43-43 | Information Disclosure | secrets in logs/public repo | mitigate | Script logs env var names and errorCode() only (regen-thumbnails.ts:42-48,104-106; thumbnail-regen.ts:96-101); grep of phase docs shows no endpoints/creds | closed |
| T-43-44 | Denial of Service | memory blowup on large originals | mitigate | Sequential for-loop (thumbnail-regen.ts:74-100); buildThumbnail keeps 40 MP limit (images.ts:90,111) | closed |
| T-43-45 | Repudiation | partial runs | mitigate | Per-photo try/catch with failed-id summary, idempotent same-key writes (thumbnail-regen.ts:86-101); test thumbnail-regen.test.ts | closed |
| T-43-46 | Tampering | shared production data during UAT | mitigate | 43-HUMAN-UAT.md and 43-11-SUMMARY: temporary UAT album, app-only create/delete, SELECT-only DB checks | closed |
| T-43-47 | Spoofing | credentials handled by Claude | mitigate | 43-HUMAN-UAT.md: owner performed sign-ins and the SQL UPDATE; no credentials in docs | closed |
| T-43-48 | Information Disclosure | PR body / UAT docs in public repo | mitigate | 43-11-SUMMARY diff hygiene (no .env/CLAUDE.md/.gitignore in PR; package.json diff only 2 lines); phase-doc grep clean | closed |
| T-43-49 | Elevation of Privilege | unreviewed code reaching production | mitigate | 43-11 made no merge; CI + preview checks + owner "passed" verdict (43-HUMAN-UAT.md:51) precede merge in 43-12 | closed |
| T-43-50 | Tampering | merging a different head than reviewed | mitigate | 43-12-SUMMARY:21 gh pr merge --match-head-commit 1be5e17; merge commit c5625ed | closed |
| T-43-51 | Elevation of Privilege | merge without approval | mitigate | 43-12-SUMMARY: blocking checkpoint, merge after owner go | closed |
| T-43-52 | Denial of Service | broken production deploy | mitigate | 43-12-SUMMARY: deployment watched, read-only probes returned 200 image/webp | closed |
| T-43-53 | Tampering | bulk production overwrite | mitigate | 43-13-SUMMARY: fresh dry run (19/0 failed) then owner approval; derived-only same-key writes; originals/medium/DB untouched; no delete code | closed |
| T-43-54 | Information Disclosure | credentials in output | mitigate | Script prints counts/ids only (see T-43-43); 43-13-SUMMARY records counts only | closed |
| T-43-55 | Repudiation | partially regenerated set | mitigate | 43-13-SUMMARY: wrote=19 failed=0, spot checks via R2 GetObject | closed |
| T-43-56 | Denial of Service | stale CDN thumbnails | accept | AR-43-06 | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-43-01 | T-43-05 | Committed upload source holds only constants and pure logic; no env values or identifiers | Plan 43-01 | 2026-12-11 |
| AR-43-02 | T-43-22 | Delete authz unchanged from Phase 41 (owner/admin only); verified in dashboard-actions.ts:84 | Plan 43-04 | 2026-12-11 |
| AR-43-03 | T-43-33 | LGPL-3.0 heic-to used unmodified as a separate lazy-loaded chunk; owner approved at the 43-07 gate | Owner (43-07 checkpoint) | 2026-12-11 |
| AR-43-04 | T-43-35 | Decoder bugs confined to the uploader's own browser sandbox; server never trusts client output | Plan 43-08 | 2026-12-11 |
| AR-43-05 | T-43-41 | Passthrough strings originate from our own route and are rendered as escaped React text | Plan 43-09 | 2026-12-11 |
| AR-43-06 | T-43-56 | Thumbnails cached immutable 1 year; owner informed in 43-13; Phase 44 owns cache headers | Plan 43-13 (owner informed) | 2026-12-11 |

Residual notes (not new threats): WR-04 failed-attempt accounting deferred to AUTHZ-08 (see T-43-08). Content-Length precheck precedes collection checks as a documented exception to the 41 D-19 order (route.ts comment).

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-11 | 57 | 57 | 0 | gsd-security-auditor |

Unregistered flags: none (no SUMMARY contains a "## Threat Flags" section).

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-11
