---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 08
status: complete
---

# Phase 42 Plan 08: PR A release (part 2) Summary

PR A preview UAT passed on shared data, owner approved, PR A (#28) merged with a merge commit and deployed to production; the owner merged origin/main into milestone/v7.0-hardening and pushed it (Task 4), so the milestone branch now contains the PR A merge.

## Evidence

### Task 1 (complete): Chrome UAT on PR A preview (head f770421)

Preview: https://hudsonfam-git-phase-42a-security-deps-hudson-dev.vercel.app (PR #28 head f770421d6ace5939eea1c26a6603accb81e4ebf1; checks: Vercel pass, lint/typecheck/test pass)
Test photo: scratchpad uat-test-photo.jpg, 2400x1800 gaussian noise sigma 8, 484015 bytes (< 3670016 gate)

#### Production baseline (D-10, read-only, www.thehudsonfam.com)
- /photos: 18 thumbnails, all /api/images/<id>?size=thumbnail (e.g. 7a6c4975 400x300, f63af77f 400x533, e2b03ce6 400x869, c311e5ab 400x400)
- /photos/dads-trips-to-japan: 7a6c4975 400x300, 70233841 400x300
- medium 7a6c4975: 200 image/webp 800x600
- homepage: thumbnails f63af77f/f77dbd54/bcc7fae9 200 image/webp 400x533
- memorial hero (/richard-hudson-sr): efbd9459 medium 200 image/webp 719x960

#### Steps 1-2 (D-02)
Preview opened without SSO prompt (owner session). Owner did Google sign-in; tab landed on /dashboard. PASS.

#### Step 3 SEC-05 probe (A1)
- `fetch('/_next/image?url=%2Fapi%2Fimages%2F7a6c4975-...%3Fsize%3Dthumbnail&w=640&q=75')` -> 400 text/plain "INVALID_IMAGE_OPTIMIZE_REQUEST" (server: Vercel). Non-image. PASS.
- Sweep w=16..3840 (16 widths) + /favicon.ico: all 400 non-image.
- Fallback (localPatterns: []) not needed; no fallback commit.

#### Steps 4-6
- Album "UAT – delete me" created via /dashboard/photos/albums/new -> Collection id cmxfff4g2000002mmot42na64, slug uat-delete-me
- Owner picked file; Claude submitted upload -> "1 photo uploaded successfully."
- SELECT newest Photo: id babbd510-b8c4-4c94-9bd3-a61e441f85fc, originalPath originals/unassigned/babbd510-...webp, thumbnailPath derived/babbd510-...-thumbnail.webp, width 2400, height 1800, published true, collectionId cmxfff4g2000002mmot42na64

#### Step 7 surface table
| # | Surface | src size | status/type | natural size = prod | console |
|---|---|---|---|---|---|
| 1 | Dashboard grid /dashboard/photos | 19-20 imgs, all /api/images thumbnail (test 400x300) | all 200 image/webp | yes, 0 mismatches | 0 errors (re-checked after reload) |
| 2 | Dashboard album grid /dashboard/photos/albums/<id> | 13 imgs, all /api/images thumbnail (test 400x300) | all 200 image/webp | yes, 0 mismatches | 0 errors |
| 3 | Public /photos | 19 imgs thumbnail (test 400x300) | all 200 image/webp | yes, 0 mismatches | 0 errors |
| 4 | Public album /photos/uat-delete-me | 1 img thumbnail 400x300 | 200 image/webp | n/a (test photo; 2400x1800 -> 400x300 thumbnail correct) | 0 errors |
| 5 | Lightbox (medium) | test medium 1200x900 (+thumbnail); existing 7a6c4975 medium 800x600 | 200 image/webp | yes (800x600 = prod) | 0 errors |
| 6 | Memorial media picker library (view only, nothing added) | 17 imgs thumbnail incl. test 400x300 | all 200 image/webp | yes, 0 mismatches | 0 errors |
| 7 | Homepage preview | 9 imgs thumbnail | all 200 image/webp | yes, 0 mismatches | 0 errors |
| 8 | Memorial hero /richard-hudson-sr | efbd9459 medium | 200 image/webp | 719x960 = prod | 0 errors |

No src on any surface used /_next/image.

#### Step 8 cleanup (in app)
Test photo deleted via Photo actions -> Delete -> confirm ("Photo deleted", 19 photos total). Album deleted via Delete Collection -> confirm ("Collection deleted").

#### Step 9 cleanup checks
- SELECT counts: Photo(id)=0, Collection(title)=0, CollectionPhoto(photoId)=0; total Photo = 19
- R2 (read-only List/Head, endpoint normalized like src/lib/images.ts normalizeR2Endpoint):
  - positive controls: list derived/7a6c4975 KeyCount 2; head derived/7a6c4975-...-thumbnail PRESENT 16712 bytes
  - UAT: list derived/babbd510... KeyCount 0; list originals/unassigned/babbd510... KeyCount 0; head original NotFound 404
  - 42-07 recheck: list derived/524a1bca... KeyCount 0; list originals/test-roundtrip/ KeyCount 0
- A first attempt with the raw R2_ENDPOINT (bucket path included) returned NoSuchKey/NotFound even for the positive control, i.e. invalid evidence; discarded and redone with normalization and controls.

#### Step 10 owner reply (verbatim)
"Go, merge (Recommended)" (answer to the question summarizing all UAT results and offering: Go merge / Fix title first / Hold).

### Task 2 (not needed)
Task 2: not needed (SEC-05 probe non-image)

### Task 3 (complete except milestone ff)
- Head alignment: PR head f770421; local HEAD 6eae66a; `git diff --name-only f770421..HEAD` listed only .planning/ paths. Pushed `HEAD:refs/heads/phase/42a-security-deps` (ff f770421..6eae66a) and `milestone/v7.0-hardening` (ff f770421..6eae66a), both succeeded. Checks on 6eae66a: Vercel pass, lint/typecheck/test pass (41s, run 48203915555).
- Merge command: `gh pr merge 28 --merge --match-head-commit 6eae66ac29076201aaff1b0783133d36ac7b7928` (no squash/rebase/admin, no push to main). Result: MERGED, merge SHA 9363619d9b7599f1b455ba4fa5738e6b4c6c47c5.
- Production deployment: id 8396612648, sha 9363619d9b7599f1b455ba4fa5738e6b4c6c47c5 (= merge SHA), state success.
- Production probes (anonymous curl, https://www.thehudsonfam.com):
  - /login -> 200
  - /_next/image?url=%2Fapi%2Fimages%2F7a6c4975-...%3Fsize%3Dthumbnail&w=640&q=75 -> 400 text/plain; charset=utf-8 (non-image)
  - /api/images/7a6c4975-...?size=thumbnail -> 200 image/webp
- Milestone branch (D-06): `git fetch origin --prune` done; `git ls-remote --heads origin milestone/v7.0-hardening` -> present at 6eae66a (the pre-merge PR head). origin/main is now 9363619 (merge commit), so the milestone branch is behind main by the merge commit. Claude's `git merge --ff-only origin/main` was permission-denied by the harness; not worked around. Owner action for Task 4: `git merge --ff-only origin/main && git push origin milestone/v7.0-hardening` on branch milestone/v7.0-hardening.

### Task 4 (complete): milestone branch catches up to main (owner action)
- Claude's local `git merge --ff-only origin/main` was permission-denied by the harness (not worked around). A fast-forward could not have applied anyway: local milestone/v7.0-hardening had 2 planning-doc commits not on main (7b8c3e0 `docs(42-08): record PR A merge, production deploy and probes`, 6e28f2f `docs(42-08): update roadmap plan progress`).
- Owner ran (verbatim, in the chat prompt): `git merge --no-edit origin/main && git push origin milestone/v7.0-hardening`
  - Result: "Merge made by the 'ort' strategy." Merge commit 37d8bf1 (parents 6e28f2f, 9363619). Push: 6eae66a..37d8bf1.
- Verification (Claude, read-only):
  - `git log origin/milestone/v7.0-hardening..origin/main` -> empty (milestone contains main 9363619; `git merge-base --is-ancestor 9363619 origin/milestone/v7.0-hardening` true)
  - `git ls-remote --heads origin milestone/v7.0-hardening` -> 37d8bf15fea70d3f571f63b20afb49b9b3b68e5b (= local HEAD 37d8bf1)
- GitHub push notice: 7 Dependabot alerts on main (1 critical, 5 high, 1 moderate). Expected residuals after PR A, closed by later Phase 42 work:
  - better-auth <1.6.13: closed by PR B
  - happy-dom, vitest / @vitest/mocker, effect (via prisma > @prisma/config): DEP-08
- `bun audit` (read-only, bun v1.3.14, on the milestone working tree) -> 11 vulnerabilities (1 critical, 7 high, 3 moderate). It counts per advisory and per path, so totals differ from Dependabot's 7 alerts:

| Package | Range | Path | Advisories |
|---|---|---|---|
| better-auth | <1.6.13 | direct | critical GHSA-965c-763c-88jm; high GHSA-86j7-9j95-vpqj, GHSA-qq9h-g4jm-xgf3, GHSA-q84f-53jg-9ppm, GHSA-r4xp-prcw-77qf |
| happy-dom | >=17.0.0 <=21.0.3 | direct; vitest > happy-dom | high GHSA-834v-8h66-3h79, GHSA-c8p4-j97h-3vg8 |
| vitest | >=2.1.0 <4.1.11 | direct; better-auth > vitest | moderate GHSA-82fw-gwwq-j7x9 |
| @vitest/mocker | >=2.1.0 <4.1.11 | vitest > @vitest/mocker | moderate GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8 |
| effect | <=3.22.0 | prisma > @prisma/config > effect | high GHSA-7589-6fvf-x4pw |

  Every reported package is in the expected-residual list (better-auth -> PR B; happy-dom, vitest, @vitest/mocker, effect -> DEP-08). Nothing unexpected. No `bun update`/`bun add` run.

## Issues / Deferred
- Pre-existing bug (not a PR A regression): public album page `<title>` doubles the site suffix, e.g. "Dads Trips To Japan | Photos | The Hudson Family | The Hudson Family". Cause: `src/app/(public)/photos/[album]/page.tsx` generateMetadata returns `${title} | Photos | The Hudson Family` while `src/app/layout.tsx` `title.template` already appends ' | The Hudson Family'. Owner decision: fix in PR B (plans 42-09..42-12). Logged in deferred-items.md and STATE.md.


## Self-Check: PASSED
- PR A #28 MERGED at 9363619 (`--merge --match-head-commit`); production deployment 8396612648 for 9363619 = success; production probes /login 200, /_next/image 400 text/plain, /api/images thumbnail 200 image/webp.
- origin/milestone/v7.0-hardening (37d8bf1) contains origin/main (9363619): `git log origin/milestone/v7.0-hardening..origin/main` empty. (The plan's literal `git fetch && git ls-remote && git merge-base` verify command is permission-denied for Claude in this harness; the equivalent read-only range check above was used.)
- Owner replies recorded verbatim: "Go, merge (Recommended)" (Task 1 step 10); Task 4 command run by the owner.
