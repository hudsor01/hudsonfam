---
phase: 44-http-hardening-exposure
plan: 14
status: passed
preview: https://hudsonfam-m5q0fgyr0-hudson-dev.vercel.app
pr: 32
head: 300e447
---

# Phase 44 HUMAN-UAT (preview)

Previews share production Neon and R2, so this run follows three rules:
- The UAT photo and album are created and deleted only through the app.
- Database checks are SELECT-only and record only ids, slugs, booleans and counts.
- R2 checks use head requests only.

No IP addresses, emails, cookies or token values are recorded in this file.

## Baselines (Task 1, read-only)

- PR #32 checks: CI `lint · typecheck · test` passed and Vercel passed, on head 300e447.
- Published sample photo id: `a7421376-d0eb-468c-a17f-be160c006856`.
- Album slugs that should appear in the sitemap (albums with at least one published photo):
  - `dads-trips-to-japan` (2 published photos)
  - `extending-1407-judy-driveway` (1)
  - `richard-jr-38th-birthday-dinner` (1)
- The `featured` and `memorial` collections have kind `surface`, so they are not albums.
- `rateLimit` rows: 0. The table is empty until the first rate-limited request reaches the new code.

## Fixture (run inside the preview tab)

```js
const canvas = Object.assign(document.createElement("canvas"), { width: 400, height: 300 });
const ctx = canvas.getContext("2d"); ctx.fillStyle = "#3a6ea5"; ctx.fillRect(0, 0, 400, 300);
const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.9));
const fd = new FormData();
fd.append("file", blob, "uat44.jpg");
fd.append("published", "false");
fd.append("title", "uat-44-unpublished");
const res = await fetch("/api/photos", { method: "POST", body: fd });
```

## Steps

| # | Step | Expected | Observed | Pass |
|---|------|----------|----------|------|
| 1 | Owner opens the preview | Home renders | Home renders in the owner's Chrome, signed out, h1 "The Hudson Family". Vercel protection was already satisfied | PASS |
| 2 | CSP, signed out (home, /photos, album, /recipes, recipe, memorial, /login) | 0 Report-Only messages; vercel.live counts as preview noise | 0 `csp-violation` reports on `/`, `/photos`, `/photos/dads-trips-to-japan`, `/recipes`, `/recipes/chocolate`, `/richard-hudson-sr` and `/login`. vercel.live did not load. Method below | PASS |
| 3 | Headers on `/` and the published thumbnail | next.config header set; `public, max-age=300`, no `immutable` | Both responses carry nosniff, `X-Frame-Options: DENY`, `strict-origin-when-cross-origin`, the Permissions-Policy, CSP `frame-ancestors 'none'` and the Report-Only CSP. Thumbnail: 200 `image/webp`, `cache-control: public, max-age=300`, no `immutable`, no `cdn-cache-control` (Vercel consumes it). HSTS is present but redacted by the tool; it is checked on production in 44-15 | PASS |
| 4 | robots, sitemap, titles, noindex | Matches D-01..D-06 and the baseline slugs | See the Indexing evidence below | PASS |
| 5 | `/images/recipes/_inbox/IMG_2716.jpeg` | 404 | 404 | PASS |
| 6 | Owner Google sign-in, then the token SELECT | /dashboard loads; access, refresh and id tokens all NULL | Owner replied "signed in". The preview loaded `/dashboard` (h1 "Dashboard") after the oAuthProxy hand-off. Token SELECT on the most recently updated Google account: access_null true, refresh_null true, id_null true, accessTokenExpiresAt null true; updatedAt was 5 s before the query | PASS |
| 7 | CSP, signed in (dashboard, photos, upload) | 0 Report-Only messages | 0 `csp-violation` reports on `/dashboard`, `/dashboard/photos` and `/dashboard/photos/upload` | PASS |
| 8 | Unpublished UAT photo | Signed in: 200 `private, no-store` + noindex. Signed out: 401 `no-store`. Not listed on /photos | Canvas JPEG POST with published=false returned 201, id `119096bb-5aa6-4b42-9d8e-a5ad0735f54a`. Keys: `originals/unassigned/119096bb-….webp`, `derived/119096bb-…-thumbnail.webp`. Signed in, the thumbnail returned 200 `image/webp`, `cache-control: private, no-store`, `x-robots-tag: noindex`, no cdn or vercel-cdn cache headers. The id does not appear in the `/photos` or `/` HTML. Signed-out result: see 8b | PASS (signed-in part) |
| 9 | Typed errors | SLUG_TAKEN toast copy; File in the title field gives 400 `invalid_fields` | Created album `UAT 44 delete me` ("Collection created"). Re-submitting the same title shows the toast and the inline alert "An album with that name already exists. Try a different title." Showing both is the form's existing behavior; only the copy is new. Upload POST with a File in `title` returned 400 `{"error":"Couldn't upload this photo. Check its details, then try again.","code":"invalid_fields"}` | PASS |
| 8b | Unpublished UAT photo, signed out | 401 `no-store` | Claude signed out through the app (POST `/api/auth/sign-out` returned 200; get-session then reports no session). The UAT photo's thumbnail returned 401 `cache-control: no-store` with `x-robots-tag: noindex`, and the original returned 401 `no-store`. The owner then signed in again for cleanup | PASS |
| 10 | 4 rapid fake sign-ins | 401/401/401/429; `ip_like` true, `no_ip` false | Ran signed out (same-origin, no app session) before step 6. Results: 401 `INVALID_EMAIL_OR_PASSWORD` ×3, then 429 "Too many requests. Please try again later." with `x-retry-after: 10`. rateLimit SELECT returned one row: path `/sign-in/email`, ip_like true, no_ip false, count 3. Assumption A1 holds | PASS |
| 11 | Owner triggers the rate limit on /login | Rate-limit alert shows; no "Sign in failed" line | The owner submitted the email form repeatedly with a wrong password. The owner's screenshot shows the destructive AuthAlert "Too many attempts. Wait a moment, then try again." and no "Sign in failed" line. The session survived: get-session afterwards reported signed in, role owner | PASS |
| 12 | Cleanup through the app | 0 rows; R2 NotFound x3; positive control returns 200 | Album `UAT 44 delete me` was removed with Delete Collection → Delete ("Collection deleted"). The UAT photo was removed with Photo actions → Delete → Delete ("Photo deleted"; dashboard count 20 → 19). Owner signed in again first; see 8b. SELECT: uat_photo 0, uat_albums 0, photos created in the last 2 h 0 (the `invalid_fields` POST created no row), total photos 19. R2 HeadObject: control `derived/a7421376-…-thumbnail.webp` 200; `originals/unassigned/119096bb-….webp`, `derived/119096bb-…-thumbnail.webp` and `derived/119096bb-…-medium.webp` all 404 (notFound=3, other=0) | PASS |
| 13 | Owner review | | Owner reviewed the step results | PASS |

Owner verdict: "passed"

## Follow-ups (not blocking)

- **44-15 production check:** public pages and published thumbnails must carry no `x-robots-tag: noindex`, because previews add that header for every response. HSTS must also be present on production.
- **Pre-existing UX:** the collection form shows each server error twice, as an inline alert and as a toast. This predates Phase 44.
- **Pre-existing deprecation:** `src/app/(public)/richard-hudson-sr/page.tsx:190` uses the deprecated `priority` prop on next/image (Next 16). This needs its own quick task.

## Evidence

### CSP method (step 2)

The Claude in Chrome console reader does not capture CSP reports. The positive control confirms this: a probe `new Image()` pointing at `https://example.com/csp-probe.png` fired a `securitypolicyviolation` event (img-src, disposition report), but the console reader showed nothing.

Each page was therefore checked after load with `new ReportingObserver(cb, { types: ["csp-violation"], buffered: true })`. Buffered mode returns every violation since navigation. On the album page the same observer returned exactly the probe and nothing else.

### Preview-only header noise

Vercel adds `x-robots-tag: noindex` to every response on preview deployments, including `/` and the published thumbnail. This is platform behavior, not app code. 44-15 confirms on production that public pages and published thumbnails carry no `noindex`.

Because of Vercel deployment protection, requests made with `credentials: "omit"` receive an opaque redirect on the preview. "Signed-out" probes were therefore sent same-origin with no app session cookie: only Vercel's protection cookie, while signed out of the app.

### Indexing (step 4)

robots.txt:
```
User-Agent: *
Allow: /
Allow: /api/images/
Disallow: /dashboard
Disallow: /admin
Disallow: /api/
Disallow: /api/images/placeholder/

Sitemap: https://thehudsonfam.com/sitemap.xml
```

sitemap.xml has 1007 URLs. Its album URLs are exactly the 3 baseline slugs (`/photos/extending-1407-judy-driveway`, `/photos/richard-jr-38th-birthday-dinner`, `/photos/dads-trips-to-japan`), and it also lists `/photos`, `/recipes` and `/richard-hudson-sr`.

Titles and robots meta, from server HTML:

| Path | `<title>` | robots meta |
|------|-----------|-------------|
| `/` | The Hudson Family | none |
| `/photos` | Photos \| The Hudson Family | none |
| `/photos/dads-trips-to-japan` | Dads Trips To Japan \| The Hudson Family | none |
| `/recipes` | Grandma Hudson's Recipes \| The Hudson Family | none |
| `/recipes/chocolate` | Chocolate \| The Hudson Family | none |
| `/richard-hudson-sr` | Richard Hudson Sr. — In Loving Memory \| The Hudson Family | `index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1` (existing explicit index; D-03) |
| `/my-menu` | My Menu \| The Hudson Family | `noindex, nofollow` |
| `/login`, `/signup`, `/forgot` | The Hudson Family (default per UI-SPEC) | `noindex, nofollow` |

Each title contains the site suffix exactly once.
