---
phase: 44-http-hardening-exposure
plan: 14
subsystem: uat
tags: [uat, preview, csp, oauth, rate-limit]
requires: [44-13]
provides: ["Phase 44 behavior observed on a real deployment"]
affects: [44-15]
key-files:
  created: [.planning/phases/44-http-hardening-exposure/44-HUMAN-UAT.md]
  modified: []
metrics:
  tasks: 2
---

# Phase 44 Plan 14: Preview HUMAN-UAT — Summary

All 13 UAT steps passed on preview `hudsonfam-m5q0fgyr0-hudson-dev.vercel.app` (PR #32, head 300e447). Owner verdict: "passed". Evidence is in 44-HUMAN-UAT.md.

## Results

- **CSP:** 0 Report-Only violations on 7 signed-out pages and 3 signed-in pages. This was measured with a buffered `ReportingObserver` and confirmed by a positive-control probe. The Claude in Chrome console reader does not capture CSP reports.
- **Headers and caching:**
  - The full next.config header set is present.
  - Published thumbnail: `public, max-age=300`.
  - Unpublished photo: signed in it returns 200 `private, no-store` and noindex; signed out it returns 401 `no-store`.
- **Indexing:**
  - robots.txt matches D-04.
  - The sitemap lists exactly the 3 albums that have published photos.
  - Titles carry the site suffix once.
  - `/login`, `/signup`, `/forgot` and `/my-menu` are noindex.
- **Inbox:** the old `_inbox` URL returns 404.
- **D-14:** after a fresh Google sign-in through the oAuthProxy hand-off, the access, refresh and ID tokens and their expiry are all NULL.
- **Rate limiting:**
  - Four requests returned 401/401/401/429, with `x-retry-after: 10`.
  - Rate-limit keys are IP-based (ip_like true, no_ip false). Assumption A1 holds.
  - The owner saw the rate-limit AuthAlert.
- **Typed errors:** SLUG_TAKEN copy and the upload error `invalid_fields` both observed.
- **Cleanup:** done through the app. The database has 0 UAT rows, and R2 returns NotFound for all 3 UAT keys (positive control 200).

## Deviations

1. **Probes sent with Vercel's cookie:** `credentials: "omit"` probes hit Vercel deployment protection, which returned an opaque redirect. The signed-out probes were therefore sent same-origin, carrying only Vercel's protection cookie and no app session.
2. **Rate-limit step run early:** step 10 ran before the owner's Google sign-in, while signed out.
3. **Extra sign-out:** no unpublished photo existed before UAT, so the signed-out 401 check (8b) required signing out through the app after creating the UAT photo. The owner then signed in again for cleanup.

## Follow-ups

- **44-15:** confirm production has no `x-robots-tag: noindex` on public responses, and that HSTS is present.
- **Pre-existing, not part of Phase 44:**
  - The collection form shows each server error twice, as inline text and as a toast.
  - `priority` is deprecated on the memorial page image.

## Self-Check: PASSED
