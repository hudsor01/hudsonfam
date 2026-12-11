# Phase 43: Upload Pipeline - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-10
**Phase:** 43-upload-pipeline
**Areas discussed:** Originals & sizes, iPhone HEIC photos, Photo date rule, Upload limits

---

## Originals & sizes

| Option | Description | Selected |
|--------|-------------|----------|
| Shrunk copy is the original | Store the browser-shrunk photo as the master, same as every existing photo; full-size stays with UPL-F1 | ✓ |
| Also keep the full-size file | Pull direct-to-storage upload into this phase | |

| Option | Description | Selected |
|--------|-------------|----------|
| Long edge 2400px | Landscape 2400 wide, portrait ~1800x2400 | ✓ |
| Long edge 3200px | More detail, ~1.8x larger files | |
| Keep width-only 2400 | No change; portrait stays 2400x3200 | |

| Option | Description | Selected |
|--------|-------------|----------|
| 800px, redo existing | Owner-approved one-time script rebuilds existing thumbnails | ✓ |
| 800px for new uploads only | Existing keep 400px | |
| Keep 400px | No change | |

**User's choice:** all recommended options.

---

## iPhone HEIC photos

| Option | Description | Selected |
|--------|-------------|----------|
| Convert in the browser | Lazy-loaded ~1 MB converter; new package goes through the age/provenance/install-script checks and owner OK | ✓ |
| Clear 'convert first' message | No new package; desktop HEIC shows an export-as-JPEG message | |

| Option | Description | Selected |
|--------|-------------|----------|
| Keep going + 'Retry failed' | Finish the batch, list plain reasons, one button retries only failed files | ✓ |
| Keep going, list failures | Today's behaviour with clearer reasons | |

**User's choice:** recommended options.

---

## Photo date rule

| Option | Description | Selected |
|--------|-------------|----------|
| Camera clock time | Store what the camera showed (wall-clock), no conversion; fits existing column | ✓ |
| Exact moment, shown in Chicago | Use offset when present (assume Chicago), store an instant, show in Chicago time | |

| Option | Description | Selected |
|--------|-------------|----------|
| Leave it empty | Unknown stays unknown; upload time already stored | ✓ |
| Use the upload time | Every photo gets a date, possibly wrong | |

**User's choice:** recommended options.

---

## Upload limits

| Option | Description | Selected |
|--------|-------------|----------|
| 300 per day | Covers a large trip dump; clear message when reached | ✓ |
| 500 per day | More headroom | |
| 100 per day | Tighter | |

| Option | Description | Selected |
|--------|-------------|----------|
| Exempt from daily cap only | Owner bulk loads OK; burst limit still applies | ✓ |
| Fully exempt | No limits on the owner | |
| Same limits as everyone | No exceptions | |

| Option | Description | Selected |
|--------|-------------|----------|
| 30 per minute | ~2x the fastest real pace | ✓ |
| 60 per minute | Looser | |

**User's choice:** recommended options.

---

## Claude's Discretion

- Browser encode format and quality, server body limit (~4 MB), and the `serverActions.bodySizeLimit` change.
- sharp options (`limitInputPixels`, `failOn`, single decode), the magic-byte sniffer, and the browser EXIF reader.
- The daily-window definition (America/Chicago calendar day recommended) and an optional count index in the FK migration.
- Atomic upload/delete mechanics, the dangling-cover pre-check, and the blob-URL lifecycle.
- The plan/PR split (one PR recommended, with owner-gated migration and thumbnail-backfill checkpoints), the phase branch base, and the UAT split (the owner does the real iPhone upload).

## Deferred Ideas

- Full-resolution camera originals plus presigned upload (UPL-F1 / DATA-06).
- Showing or sorting by capture date (a future phase).
- Better Auth DB rate limiting and zod FormData validation (Phase 44).
- Photo cache headers, including stale thumbnails after the backfill (Phase 44).
