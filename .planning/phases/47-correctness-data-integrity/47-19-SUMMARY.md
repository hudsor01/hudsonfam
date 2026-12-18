---
phase: 47-correctness-data-integrity
plan: 19
subsystem: deploy
tags: [push, vercel-preview, uat, trash, soft-delete, sortable, production-data]
requires:
  - "47-17 (all four migrations live, no drift)"
  - "47-18 (closed on owner decision D-22)"
provides:
  - "Phase branch pushed on the owner's go; Vercel preview built clean; anonymous surface checked; preview UAT passed with four disposable test photos; non-UAT library provably unchanged"
affects: [47-20, 47-21]
tech-stack:
  added: []
  patterns:
    - "Preview UAT on the shared production DB with dedicated test photos plus SELECT-only before/after count + md5 snapshots"
key-files:
  created: []
  modified: []
decisions:
  - "Pushed on the owner's explicit go for this push only; main untouched"
  - "Owner signed in on the preview and replied go; Claude ran the 11 UAT steps in the owner's Chrome session, touching only the UAT photos and UAT albums"
---

# Phase 47 Plan 19: Branch pushed, preview verified, UAT passed Summary

The phase branch is on GitHub, and Vercel built its preview cleanly. Every UAT step passed against the migrated production database. Only the four test photos and two test albums were created, and all of them were deleted at the end. The before/after snapshot of the real library is identical.

## Push go (Task 1)
- Question: "Push `phase/47-correctness-data-integrity` to GitHub now so Vercel builds a preview?"
- Reply (verbatim): "yes", recorded 2026-12-15T04:45:39Z, for HEAD ecb4f0a only

## Push and preview (Task 2, P-PUSH)
- Scoped tree clean (prisma, src, package.json, bun.lock); branch phase/47-correctness-data-integrity
- main before: 4217b387aeebbdac7be66b97107afd5b9729f67a; main after: unchanged (this plan never pushes main)
- `git push -u origin phase/47-correctness-data-integrity` (no --force); remote head = ecb4f0a357ea9484824b176fa66f7e6d23a87188
- Vercel status: success. Preview: https://hudsonfam-2z9sl70cu-hudson-dev.vercel.app
- Build log (read-only `vercel inspect --logs`): bun install ok, prisma generate ok, next build ok (TypeScript ok, 1033/1033 static pages), 0 warnings

### Anonymous checks
Plain curl got a 302 to Vercel SSO on every path, so the preview is protected. The checks were re-run from a browser tab that had only the Vercel SSO cookie and no site session:

| Check | Result | Verdict |
|---|---|---|
| GET /api/cron/purge-trash | 401 | PASS |
| robots.txt | `Sitemap: https://www.thehudsonfam.com/sitemap.xml` | PASS |
| sitemap.xml | 1007 www URLs, 0 apex | PASS |
| /dashboard/photos/trash signed out | lands on /login (HTTP 200 + meta refresh to /login + NEXT_REDIRECT digest, no Trash UI or storage keys in body) | PASS |
| /photos | 200 | PASS |

The signed-out dashboard response is a 200 with a streamed redirect, not a 307. /dashboard and /dashboard/photos behave the same way, and so does live production on the old main. This is how Next.js streams a redirect once rendering has started, so Phase 47 did not change it.

## UAT (Task 3)
- T0 2026-12-15T04:48:07Z. The Trash was empty before the test, so Empty Trash was allowed in step 9.
- The test images were four plain colour cards (1600x1200 JPEG, non-personal), generated locally and deleted afterwards.

| # | Step | Result |
|---|---|---|
| 1 | "Featured" title → inline `That title is reserved for a site page. Choose a different title.`, no toast; empty title → `Title is required`; "UAT 47" twice → slugs `uat-47`, `uat-47-2` | PASS |
| 2 | Upload A, add to `uat-47`; A on /photos and /photos/uat-47 | PASS |
| 3 | Move to Trash dialog copy matches UI-SPEC verbatim; toast `Photo moved to Trash`; dashboard count 20 → 19 | PASS |
| 4 | A gone from /photos and the album page immediately | PASS |
| 5 | `Trash (1)`; card shows `Deleted Dec 15, 2026` + `30 days left`; Tab reaches Restore and Delete permanently with focus rings and per-card names (`Restore uat-47-A`, `Delete uat-47-A permanently`); Delete dialog opens on Cancel, Escape returns focus to the trigger | PASS |
| 6 | Restore: toast `Photo restored`; focus to `Back to Photos`; A back on dashboard, /photos and album | PASS |
| 7 | Upload B, C, D; add B, C; drag C to first → `Order saved`, persists after refresh (C, A, B at 0, 1, 2); remove B (`Photo removed`), add D → C, A, D at 0, 1, 2, no duplicates, stable after refresh, public album order matches | PASS |
| 8 | /dashboard/photos lists all 23 photos, no pagination control | PASS |
| 9 | Trash A-D; Delete permanently on A (`Deleting...`, toast `Photo deleted permanently`, focus to next Restore); Empty Trash for B-D (`All 3 photos in Trash will be deleted permanently...`, `Emptying...`, toast `Trash emptied`, `Trash is empty.` + `Back to Photos` focused) | PASS |
| 10 | Both UAT 47 albums deleted (toast `Collection deleted`) | PASS |
| 11 | 4 UAT photos uploaded, 4 permanently deleted | PASS |

### Snapshot (Neon MCP, SELECT only; counts and digests only)
| Measure | Before | After | Verdict |
|---|---|---|---|
| Non-UAT CollectionPhoto memberships | 14 · 23426497d2ff1e3dea15da0b5fbb5439 | 14 · 23426497d2ff1e3dea15da0b5fbb5439 | MATCH |
| Non-UAT Photo rows | 19 · 7ce376b6408dff9ad065c90c38c9cc51 | 19 · 7ce376b6408dff9ad065c90c38c9cc51 | MATCH |
| Trashed photos | 0 | 0 | MATCH |
| Albums | 3 | 3 | MATCH |
| Photos created since T0 | 0 | 0 | MATCH |

### Storage after purge
- Uncached image requests for the purged UAT photos return 404 (no-store). The row and the stored objects are gone.
- A thumbnail URL that was fetched while A was public kept returning 200 from the Vercel CDN (`x-vercel-cache: HIT`, age 472 s). This is the accepted ≤55-minute CDN residue (T-47-37), documented in docs/recovery-runbook.md and in the image route.

## Findings (not Phase 47 regressions)
1. **Keyboard reorder never saves (WCAG 2.1.1).**
   - `src/components/ui/sortable.tsx` `onDragEnd` returns early when `event.activatorEvent.defaultPrevented`.
   - dnd-kit's KeyboardSensor calls `preventDefault()` on the Enter or Space key that starts the drag, so every keyboard drop is discarded. The item snaps back and no server call is made.
   - Pointer drags work. The code dates from the component's addition (0491e6e); Phase 47 did not touch this file.
   - Reproduced on the preview: Enter, then ArrowRight showed the move preview, and Enter left the order unchanged.
   - **Fixed in 39b3ee2** (owner go to fix in Phase 47): the bail-out is removed from onDragStart, onDragEnd and onDragCancel, with a regression test (`src/__tests__/components/sortable-keyboard.test.tsx`). See the keyboard re-check below.
2. **Upload publishes immediately.** Photo.published was true straight after upload, before any album was added. Existing upload behaviour, so exposure starts at upload rather than at add-to-album.
3. **Extension focus stop.** An unnamed Tab stop after the Trash cards is an attribute-less zero-size div injected by a browser extension (it also appears on the plain-text robots.txt). It is not part of the app.

## Deviations
- The upload form's collection picker shows titles only, so the two "UAT 47" albums could not be told apart there. Photos were uploaded with no album and then added to `uat-47` from the card menu, which is the same server action as step 2.
- A pointer drag on the image body does nothing. Reordering needs the card's grip handle, which is the designed behaviour.

## Keyboard re-check (after 39b3ee2)
- Push go "yes" recorded 2026-12-16T13:10:13Z for HEAD 39b3ee2 only. b18bc0d and 39b3ee2 pushed to the phase branch; main still 4217b387, unchanged.
- Preview https://hudsonfam-ft1qdzdoh-hudson-dev.vercel.app: Vercel status success, build 1033/1033 pages, 0 warnings.
- T0 2026-12-17T02:47:28Z. One test album (`UAT 47 Keyboard`) and two plain colour test photos (A, B) uploaded into it; the Trash was empty before the test.

| # | Step (keyboard only: focus on the grip handle, no pointer) | Result |
|---|---|---|
| 1 | Space, ArrowRight, Space on A: toast `Order saved`; DB B=0, A=1 | PASS |
| 2 | Reload: order B, A persists | PASS |
| 3 | Enter, ArrowLeft, Enter on A: toast `Order saved`; DB A=0, B=1 | PASS |
| 4 | Space, ArrowRight, Escape: no toast, order unchanged (A=0, B=1) | PASS |
| 5 | Cleanup: album deleted; A and B moved to Trash; Empty Trash (`All 2 photos in Trash...`) | PASS |

| Measure | Before | After | Verdict |
|---|---|---|---|
| Non-UAT CollectionPhoto memberships | 14 · 23426497d2ff1e3dea15da0b5fbb5439 | 14 · 23426497d2ff1e3dea15da0b5fbb5439 | MATCH |
| Non-UAT Photo rows | 19 · 7ce376b6408dff9ad065c90c38c9cc51 | 19 · 7ce376b6408dff9ad065c90c38c9cc51 | MATCH |
| Trashed photos | 0 | 0 | MATCH |
| Albums | 3 | 3 | MATCH |
| Photos created since T0 | 0 | 0 | MATCH |
| UAT albums | 0 | 0 | MATCH |

## Self-Check: PASSED
