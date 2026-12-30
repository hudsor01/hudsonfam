---
phase: 49
slug: accessibility-alt-text-monitoring-docs
status: verified
threats_open: 0
asvs_level: 1
created: 2026-12-19
---

# Phase 49 - Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Verified against the CURRENT code on branch `phase/49-closeout-3` (after the code-review fixes), not against plan text. Register: 82 rows (72 mitigate, 10 accept, 0 transfer). Closed 82, open 0.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Photo pixels -> vision model | Text inside an uploaded photo is untrusted input to the local VLM | Photo medium derivative; model reply (untrusted text) |
| Worker (owner's Mac) -> Neon / R2 | Worker reads medium derivatives and writes suggestions with guarded `updateMany` | DB/R2 credentials via `--env-file`; alt text, captions |
| Worker -> mlx-vlm child process | Python child must not see secrets or be network reachable | Four non-secret env keys; loopback 127.0.0.1:8082 |
| Dashboard user -> review server actions | Members, admins, owner edit alt text on photos they may edit | Alt text (<=300), caption (<=1000) |
| Public site -> photo readers | Public pages must receive only `{ id, altText }` (+ memorial `CollectionPhoto.caption`) | Alt text; never title/caption/captionSuggestion/uploader/R2 keys |
| GitHub Actions -> public issue tracker | Hydration alert writes to a public repo with a scoped token | Date, run URL, fixed assertion names |
| Owner machine / production ops | Migration, installs, LaunchAgent, push/merge, each behind an owner go | Credentials (never printed), counts only |
| Supply chain | playwright, fallow, mlx-vlm, bun install in the worker clone | Third-party code at install time |

---

## Threat Register

Evidence is from the current tree. "Test" evidence was additionally re-run locally on 2026-12-19 (17 files, 272 tests pass: alt-text-prompt/server/worker/worker-guard/launchd/vlm-log, alt-worker-run, workflow-hygiene, hydration-check, theme-tokens, photo-alt-actions, public-exposure, memorial-page, photo-queries, placeholder-svg, docs-sync, signup-actions).

| Threat ID | Category | Component | Disposition | Evidence | Status |
|-----------|----------|-----------|-------------|----------|--------|
| T-49-01 | Tampering | placeholder SVG route | mitigate | `src/app/api/images/placeholder/[id]/route.ts:18` `export async function GET()` takes no args; SVG is module constant from `MUTED`/`TEXT_DIM` (lines 10-14); `placeholder-svg.test.ts` passes | CLOSED |
| T-49-02 | Repudiation | token drift globals.css vs mirror | mitigate | `src/__tests__/lib/theme-tokens.test.ts` asserts PRIMARY/PRIMARY_FOREGROUND/MUTED/TEXT_DIM equal `:root` tokens; passes | CLOSED |
| T-49-03 | Tampering | migration SQL | mitigate | `prisma/migrations/20261218120000_photo_alt_text/migration.sql` is one `ALTER TABLE ... ADD COLUMN` x6; `schema-integrity.test.ts:271-282` forbids NOT NULL/DEFAULT/DROP/UPDATE/CREATE INDEX | CLOSED |
| T-49-04 | Denial of Service | deploy before migration | mitigate | migration.sql header line 3 "Apply it BEFORE the deploy" (test at schema-integrity.test.ts:285-292); 49-16-SUMMARY: migrate deploy exit 0 before 49-18 push | CLOSED |
| T-49-05 | Information Disclosure | AI caption via memorial `caption` | mitigate | AI text only in `captionSuggestion`; public readers `src/lib/photo-queries.ts:44,93,178,203` select `{ id, altText }` (+ `CollectionPhoto.caption`), never `captionSuggestion`; worker writes `captionSuggestion` only (`scripts/alt-text-worker.ts` writeSuggestion) | CLOSED |
| T-49-06 | Information Disclosure | AI naming people | mitigate | `src/lib/alt-text-prompt.ts:11-12` rules 2,3,5; `buildChatRequest` user content = exactly text + image (lines ~84-93); worker-guard test asserts select has no title/caption; 49-22 forbidden-word count 0 | CLOSED |
| T-49-07 | Tampering | prompt injection via photo text | mitigate | `alt-text-prompt.ts:15` rule 4; `response_format` JSON schema; caps 250/200 (`ALT_REPLY_MAX`/`CAPTION_REPLY_MAX`); `clean()` strips invisible/control chars (lines 42-50, `altResponseSchema` line 55) | CLOSED |
| T-49-08 | Tampering | stored XSS via alt text | mitigate | plain-text, capped, control-stripped on both writers (`altResponseSchema`, `altTextReviewSchema` trim 1..300); `dangerouslySetInnerHTML` appears only in memorial JSON-LD (`richard-hudson-sr/page.tsx:146-147`, via `safeJsonLd`), not in the alt-text flow | CLOSED |
| T-49-09 | Information Disclosure | VLM reachable from LAN | mitigate | `alt-text-server.ts:74-86` `vlmServerArgs()` always `--host 127.0.0.1 --port 8082`; `alt-text-server.test.ts:107` bans `0.0.0.0`; 49-22-SUMMARY lsof: 127.0.0.1:8082 only | CLOSED |
| T-49-10 | Information Disclosure | secrets inherited by child | mitigate | `alt-text-server.ts:88-95` `vlmServerEnv` returns HOME, PATH, HF_HUB_CACHE, HF_HUB_OFFLINE; `alt-text-server.test.ts:112-114` asserts exact key set; `scripts/alt-text-worker.ts` passes `path: "/usr/bin:/bin"` and spawn `env` only | CLOSED |
| T-49-11 | Denial of Service | orphaned 19 GB server | mitigate | `alt-text-server.ts:134-138` SIGTERM then SIGKILL, bounded waits; worker-guard bans `detached`; `stop()` in `finally` (`alt-text-worker.ts` runAltWorker) | CLOSED |
| T-49-12 | Information Disclosure | forgot-password enumeration | mitigate | `src/app/(auth)/forgot/page.tsx:45-60` same sent-state for every well-formed request, error branches map to fixed AUTH_COPY only; forgot-page tests exist | CLOSED |
| T-49-13 | Spoofing | login error leaking Better Auth text | mitigate | `src/app/(auth)/login/page.tsx:32-106` all alerts are `AUTH_COPY.*`; no `error.message` rendered (grep across auth pages empty) | CLOSED |
| T-49-14 | Tampering | client-side validation bypass | accept | see Accepted Risks AR-01 | CLOSED |
| T-49-15 | Elevation of Privilege | visible controls implying rights | accept | see Accepted Risks AR-02 | CLOSED |
| T-49-16 | Elevation of Privilege | GITHUB_TOKEN scope | mitigate | `.github/workflows/hydration.yml` top-level `contents: read`; job-level `issues: write` only; triggers schedule + workflow_dispatch only; `workflow-hygiene.test.ts` asserts exactly one `: write` (passes) | CLOSED |
| T-49-17 | Tampering | third-party action | mitigate | `hydration.yml` github-script `@d746ffe35508b1917358783b479e04febd2b8f71 # v9.0.0`; hygiene test enforces 40-hex pin + version comment | CLOSED |
| T-49-18 | Information Disclosure | public issue contents | mitigate | `scripts/hydration-alert.cjs` `firstFailureBody/stillFailingBody/recoveredBody` contain date, run URL, fixed assertion strings from `hydration-check.mjs:41-53`; `hydration-check.test.ts` pins strings | CLOSED |
| T-49-19 | Tampering | supply chain (playwright) | mitigate | `package.json:75` exact `"playwright": "1.66.0"`, `bun.lock` pins playwright/playwright-core 1.66.0; `hydration.yml` `--frozen-lockfile --ignore-scripts`; 49-06-SUMMARY records human go, 191 h age, no install scripts | CLOSED |
| T-49-20 | Denial of Service | false alarms from CF challenge | mitigate | `scripts/hydration-check.mjs:22-23` `ATTEMPTS = 2`, `RETRY_WAIT_MS = 10000`; title assertion at line 52 names cause; 49-20-SUMMARY first dispatch verified | CLOSED |
| T-49-21 | Repudiation | workflow auto-disabled at 60 days | accept | see Accepted Risks AR-03 | CLOSED |
| T-49-SC (49-06) | Tampering | bun add playwright | mitigate | 49-06-SUMMARY Task 1: blocking human legitimacy checkpoint, registry facts recorded, only `playwright` line added to package.json/bun.lock | CLOSED |
| T-49-22 | Elevation of Privilege | invite-bound signup | mitigate | `src/app/(auth)/signup/signup-form.tsx:73,88,130` `claimInviteCookie()` -> `startInviteSignup` runs before both `signIn.social` and `signUp.email`; server action `signup/actions.ts:28`; `signup-actions.test.ts` passes | CLOSED |
| T-49-23 | Information Disclosure | signup/reset error copy | mitigate | `signup-form.tsx:59-134`, `reset/page.tsx:46-60` render only `AUTH_COPY`/fixed strings | CLOSED |
| T-49-24 | Tampering | ban reason input | accept | see Accepted Risks AR-04 | CLOSED |
| T-49-25 | Tampering | worker overwriting a human review | mitigate | `scripts/alt-text-worker.ts` writeSuggestion/markAttempted `where: { id, ...NOT_DELETED, altReviewedAt: null, altRequestedAt: guard.requestedAt }`; count !== 1 -> skipped; worker-guard test "every photo.updateMany is guarded" passes | CLOSED |
| T-49-26 | Information Disclosure | title/caption/uploader sent to model | mitigate | `alt-text-worker.ts` `postOnce` -> `buildChatRequest({dataUrl,...})` only; script `select` limited to id + four alt timestamps (worker-guard test, no `title`/`caption:`) | CLOSED |
| T-49-27 | Information Disclosure | logs leaking ids/text | mitigate | worker logs index/total + code/length only (`alt-text-worker.ts`); `alt-text-worker.test.ts:509-521` scans every log line for ids/text; script catch prints `errorCode` only | CLOSED |
| T-49-28 | Denial of Service | retry storms | mitigate | `requestAlt`: one 4xx fallback + one nudge; `ALT_REQUEST_TIMEOUT_MS` 120 s (`alt-text-worker.ts:204`); `ALT_FAILURE_COOLDOWN_HOURS = 6` now in `altCandidateWhere` Prisma where (lines 107-121); `ALT_BATCH_LIMIT = 25` | CLOSED |
| T-49-29 | Denial of Service | server left running | mitigate | `runAltWorker` returns before `startServer` when `batch.length === 0`; `try { ... } finally { await server.stop() }`; test "never starts the server with zero candidates" | CLOSED |
| T-49-30 | Elevation of Privilege | member reviewing others' photo | mitigate | `photo-alt-actions.ts:36-45` `authorizePhotoEdit` -> `canEditPhoto` for non-admins before every write (reviewAltText:66, retryAltText:92); `photo-alt-actions.test.ts` (19 pass) | CLOSED |
| T-49-31 | Elevation of Privilege | member bulk-queueing | mitigate | `photo-alt-actions.ts:117` `if (!isAdminish(...)) return actionError("PERMISSION_DENIED")` | CLOSED |
| T-49-32 | Tampering | oversized/empty alt text | mitigate | `schemas.ts:28-33,47-51` `altTextField` trim min 1 max 300, caption max 1000; `reviewAltText:63-64` returns INVALID_INPUT before any DB call | CLOSED |
| T-49-33 | Tampering | writes to trashed photos | mitigate | `photo-alt-actions.ts:70,99,120` all `updateMany` spread `NOT_DELETED`; count 0 -> NOT_FOUND (lines 76,101-110). retryAltText additionally requires `altReviewedAt: null` (IN-B02 fix) | CLOSED |
| T-49-34 | Information Disclosure | stale public alt after review | mitigate | `photo-alt-actions.ts:48-54` `updateTag(PUBLIC_PHOTOS_TAG)` + `revalidatePath` for /photos, /richard-hudson-sr, /, dashboard; called at line 79 | CLOSED |
| T-49-35 | Repudiation | who reviewed | accept | see Accepted Risks AR-05 | CLOSED |
| T-49-36 | Information Disclosure | title/caption/suggestion leaking publicly | mitigate | `photo-queries.ts:44,93,178,203` select `{ id, altText }`; `public-exposure.test.ts` forbids `.title`, `.caption`, `captionSuggestion`, `altText` in public components (passes) | CLOSED |
| T-49-37 | Information Disclosure | unreviewed AI alt shown publicly | accept | see Accepted Risks AR-06 | CLOSED |
| T-49-38 | Tampering | alt text injection into HTML | mitigate | React attribute escaping; plain text + caps from `altResponseSchema`/`altTextReviewSchema` (see T-49-07, T-49-32) | CLOSED |
| T-49-47 (49-10) | Information Disclosure | reviewed Photo.caption reaching memorial/OG alt | mitigate | `photo-queries.ts:201-210` memorial reader selects `CollectionPhoto.caption` + `Photo.altText` only; `richard-hudson-sr/page.tsx:38-42` OG alt = `firstPhoto.alt ?? "In loving memory of Richard Hudson Sr."`; `memorial-page.test.tsx` + `photo-queries.test.ts` pass | CLOSED |
| T-49-39 | Information Disclosure | credentials in child env/logs | mitigate | child env four keys (T-49-10); `scripts/alt-text-worker.ts` missing-env message prints names only; child output now `~/Library/Logs/hudsonfam-alt-worker/vlm.log` via `alt-text-vlm-log.ts` (dir 0700, file 0600, `O_EXCL|O_NOFOLLOW`), stdio `["ignore", fd, fd]` | CLOSED |
| T-49-40 | Tampering | worker overwriting reviews/trashed | mitigate | same guarded `updateMany` as T-49-25; worker-guard test checks every where clause includes `altReviewedAt: null`, `NOT_DELETED`, `altRequestedAt: guard.requestedAt` | CLOSED |
| T-49-41 | Information Disclosure | VLM exposed on network | mitigate | args fixed 127.0.0.1:8082 (`alt-text-server.ts:74-86`); worker-guard test bans `0.0.0.0`, `8081`, `detached` in the script | CLOSED |
| T-49-42 | Denial of Service | orphan after signal | mitigate | `scripts/alt-text-worker.ts:112-119` SIGINT/SIGTERM handlers call `activeStop` (set at spawn, line 150); no detached spawn (guard test); LaunchAgent has no detach | CLOSED |
| T-49-43 | Elevation of Privilege | plist injection via paths | mitigate | `alt-text-launchd.ts:43` `ABSOLUTE_PATH_REQUIRED` check, `esc()` XML-escape (line 29) on every string; `alt-text-launchd.test.ts` passes; 49-23-SUMMARY `plutil -lint` passed before install | CLOSED |
| T-49-44 | Spoofing | worker running stale code | mitigate | `scripts/alt-worker-run.sh` `update()` fast-forward-only from origin/main with rollback; 49-21-SUMMARY clone on `main` HEAD = origin/main; STATE.md Operations documents the procedure; `alt-worker-run.test.ts` (13) passes | CLOSED |
| T-49-45 | Elevation of Privilege | badge for non-editors | mitigate | `src/app/(dashboard)/dashboard/photos/page.tsx:255` `canEditPhoto(actor, photo) &&` wraps `AltTextReview`; actions re-check (T-49-30) | CLOSED |
| T-49-46 | Tampering | client-side length bypass | accept | see Accepted Risks AR-07 | CLOSED |
| T-49-47 (49-12) | Information Disclosure | caption helper wording vs memorial | mitigate | root fix verified as T-49-47 (49-10); `alt-text-config.ts` `captionHelper: "Only shown in the dashboard."` is true because memorial reader never selects `Photo.caption` (`photo-queries.ts:201-210`) | CLOSED |
| T-49-48 | Tampering | ?alt injection into queries | mitigate | `alt-text-state.ts` `parseAltFilter` whitelist (anything else -> "all"), `altFilterWhere` returns constant objects; used at `dashboard/photos/page.tsx:65,73,76` | CLOSED |
| T-49-49 | Elevation of Privilege | members seeing review controls for others | mitigate | page.tsx:255 `canEditPhoto`; page.tsx:67,159 `admin && <QueueMissingButton>`; page scope `admin ? {} : { uploadedById: actor.id }` (line 70); actions re-check | CLOSED |
| T-49-50 | Information Disclosure | counts revealing others' photos | accept | see Accepted Risks AR-08 | CLOSED |
| T-49-51 | Tampering | supply chain (bunx fallow) | mitigate | 49-14-SUMMARY: owner "approved" recorded, exact fallow 3.58.0, no package.json change; `package.json` has no fallow entry (grep empty) | CLOSED |
| T-49-52 | Denial of Service | removing live code | mitigate | 49-14-SUMMARY dual-proof table (analyzer + grep), kept list, P-GATE after each batch (lint 0, typecheck clean, 127 files pass); current tree typechecks per later gates (129 files / 2100 tests, 49-23) | CLOSED |
| T-49-53 | Elevation of Privilege | removed actions leaving routes | accept | see Accepted Risks AR-09 | CLOSED |
| T-49-SC (49-14) | Tampering | bunx download | mitigate | 49-14-SUMMARY analyzer section: human checkpoint approval 2026-12-18T21:00:39Z before the run | CLOSED |
| T-49-54 | Information Disclosure | usernames/paths in committed docs | mitigate | `docs-sync.test.ts:88-89` forbids `/Users/` in PROJECT/STATE (passes); STATE.md grep for `/Users/` empty; STATE uses `~` paths | CLOSED |
| T-49-55 | Information Disclosure | CLAUDE.md committed | mitigate | `git check-ignore -v CLAUDE.md` -> `.gitignore:55`; `git ls-files` lists no CLAUDE.md or `.env*`; no commit since 2026-12-18 touches them (108 commits checked) | CLOSED |
| T-49-56 | Tampering | wrong/extra migration | mitigate | 49-16-SUMMARY Task 3: pending list exactly one migration (checked before and just before deploy); deploy output "17 migrations found", only `20261218120000_photo_alt_text` applied | CLOSED |
| T-49-57 | Denial of Service | destructive migration | mitigate | additive-only SQL proven (T-49-03); 49-16-SUMMARY photo total 19 before and after | CLOSED |
| T-49-58 | Information Disclosure | DB host in logs/SUMMARY | mitigate | 49-16-SUMMARY "raw output was deleted"; scan of the Phase 49 SUMMARYs shows filtered views only, no DB/R2 host strings | CLOSED |
| T-49-59 | Elevation of Privilege | unauthorized schema change | mitigate | 49-16-SUMMARY Task 2: owner reply "yes" at 2026-12-18T21:17:09Z to a question naming `bunx prisma migrate deploy`. The plan's literal go word `go migration` was not used; owner authorization is explicit and recorded (see Notes) | CLOSED |
| T-49-SC (49-17) | Tampering | uv install of mlx-vlm tree | mitigate | 49-17-SUMMARY: version/age facts (0.8.5, ~74 h), owner go, exact pin `==0.8.5`, `--exclude-newer` > 48 h, Safe Chain wrapper, isolated `~/mlx-vlm-venv`, `requirements.lock.txt` 69 packages | CLOSED |
| T-49-60 | Denial of Service | breaking 8081 chat | mitigate | 49-17/22/23-SUMMARY before/after: same pid, `/v1/models` 200; separate venv and port 8082; worker-guard bans `8081` in script | CLOSED |
| T-49-61 | Elevation of Privilege | packages running at install time | accept | see Accepted Risks AR-10 | CLOSED |
| T-49-62 | Information Disclosure | secrets pushed | mitigate | 49-18-SUMMARY: none of 69 commits touch CLAUDE.md/.env*, PR body 0 `@` and no hosts; re-verified now: no `.env*`/CLAUDE.md in tracked files or in any commit since 2026-12-18 | CLOSED |
| T-49-63 | Elevation of Privilege | unreviewed push to main | mitigate | 49-18/19/20/21-SUMMARY: phase branch pushed, PR 39/41/42, each go names the pushes; SUMMARY commit held local until 49-19 go named it | CLOSED |
| T-49-64 | Tampering | CI bypass | mitigate | 49-19-SUMMARY: all four checks re-run and green before `gh pr merge 39 --merge` (no `--admin`); `workflow-hygiene` bans `gh pr` in workflows | CLOSED |
| T-49-65 | Tampering | merge with failing checks | mitigate | 49-19-SUMMARY: re-run checks passed after the summary push, merge go "go merge" named both actions; 49-20/21 PRs 41, 42 merged after 4 required checks | CLOSED |
| T-49-66 | Denial of Service | broken production deploy | mitigate | 49-19-SUMMARY: deploy success ~90 s, `/`, `/photos`, `/richard-hudson-sr` 200, `__next_f` present, 0 rocketscript, 3 albums render | CLOSED |
| T-49-67 | Repudiation | unexplained public issue | mitigate | 49-20-SUMMARY: owner go "go hydration" recorded; issue 40 body is date + run link + assertion name only (T-49-18); closed by next green run | CLOSED |
| T-49-68 | Denial of Service | false failure from runner IP | mitigate | two attempts per run (T-49-20); 49-20 run 1 recorded the failing assertion name and the root cause was diagnosed and fixed (PR 41) | CLOSED |
| T-49-69 | Tampering | worker running unreviewed code | mitigate | clone on `main` only, ff-only (`alt-worker-run.sh` update(): dirty tree / not-on-main / non-ff all skip); 49-21-SUMMARY clone clean at origin/main | CLOSED |
| T-49-70 | Information Disclosure | secrets copied to second checkout | mitigate | 49-21-SUMMARY: 0 `.env*` files in clone; plist uses `--env-file` to main checkout (49-23-SUMMARY, STATE.md) | CLOSED |
| T-49-SC (49-21) | Tampering | bun install in clone | mitigate | `alt-worker-run.sh` installs only via Safe Chain with `--frozen-lockfile`, fails closed and rolls back if Safe Chain is missing (`alt-worker-run.test.ts` rollback cases pass); 49-21-SUMMARY install exit 0, lockfile untouched, owner go | CLOSED |
| T-49-71 | Information Disclosure | model naming people | mitigate | prompt rules (T-49-06); 49-22-SUMMARY forbidden-word count 0 across 19 alt texts and captions; suggestions unreviewed in dashboard | CLOSED |
| T-49-72 | Denial of Service | memory exhaustion | mitigate | 49-22-SUMMARY headroom check, owner go, `--dry-run --limit 1` before backfill, min free memory 27%, server gone after (0 listeners/processes) | CLOSED |
| T-49-73 | Information Disclosure | server exposed | mitigate | 49-22-SUMMARY: server listened on `127.0.0.1:8082` only | CLOSED |
| T-49-74 | Information Disclosure | alt text/ids in reports | mitigate | 49-22/23-SUMMARY and STATE.md Operations lines 169-170 carry counts and timings only | CLOSED |
| T-49-75 | Elevation of Privilege | plist tampering | mitigate | plist generated by `renderAltWorkerPlist`, `plutil -lint` passed, owner reviewed (49-23-SUMMARY), installed in `~/Library/LaunchAgents`; path validation (T-49-43) | CLOSED |
| T-49-76 | Denial of Service | runaway restarts | mitigate | `alt-text-launchd.ts:69` `StartInterval` only, no `KeepAlive` key anywhere in the renderer (test asserts); `RunAtLoad` false; idle runs start no server (T-49-29) | CLOSED |
| T-49-77 | Denial of Service | collision with 8081 job | mitigate | separate label `com.thehudsonfam.alt-text-worker` and port; 49-23-SUMMARY: LaunchAgents 11 -> 12, 8081 same pid and 200 | CLOSED |

*Status: open / closed. Disposition: mitigate (implementation required) / accept (documented risk) / transfer (third-party).*

### Post-plan review fixes re-verified (mitigations that live in changed files)

| Change | Verification |
|--------|--------------|
| `retryAltText` rejects reviewed photos | `photo-alt-actions.ts:99` where includes `altReviewedAt: null`; reviewed -> INVALID_INPUT (lines 101-110); strengthens T-49-25/40 |
| Candidate cooldown in Prisma where | `alt-text-worker.ts:107-121` `altCandidateWhere` includes `NOT_DELETED`, `altReviewedAt: null`; JS `isCandidate` kept as post-filter |
| VLM log moved to `~/Library/Logs/hudsonfam-alt-worker/vlm.log` mode 0600 | `alt-text-vlm-log.ts` mkdir 0700, `O_EXCL|O_NOFOLLOW`, 0600; replaces tmpdir wording in T-49-39 with a stricter control |
| Hydration alert paginates and filters by creator | `hydration-alert.cjs:11,56-72` `github.paginate`, `creator: "github-actions[bot]"`, and `i.user.login` + title + `!pull_request` match; no new data in bodies |
| Review dialog no longer overwrites owner captions | UI-only; server write path (`reviewAltText`) unchanged and still bounded by `altTextReviewSchema` |

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-01 | T-49-14 | Client validation is UX only; Better Auth validates server-side (unchanged) | Plan 49-05 (owner-approved plan) | 2026-12-18 |
| AR-02 | T-49-15 | Visibility classes only; every action still runs `requireRole` and `canEditPhoto`/`canDeletePhoto` server-side (unchanged) | Plan 49-05 | 2026-12-18 |
| AR-03 | T-49-21 | Scheduled workflow may be auto-disabled after 60 idle days; documented in `hydration.yml` header, CLAUDE.md Monitoring and STATE.md; any push keeps it alive | Plan 49-06 | 2026-12-18 |
| AR-04 | T-49-24 | Ban reason: server already validates (`banUser` rejects trimmed length > `TEXT_LIMITS.banReason` = 500, `dashboard-actions.ts:67-70`); label change only | Plan 49-07 | 2026-12-18 |
| AR-05 | T-49-35 | Single-family site; `altReviewedAt` timestamp only, no reviewer column (D-17 schema) | Plan 49-09 | 2026-12-18 |
| AR-06 | T-49-37 | D-05 owner decision: AI suggestion is public until reviewed; D-08 prompt rules constrain content (forbidden-word count 0 on first backfill) | Owner (D-05) | 2026-12-18 |
| AR-07 | T-49-46 | Client-side length checks are UX; server schema enforces the same limits (`altTextReviewSchema`) | Plan 49-12 | 2026-12-18 |
| AR-08 | T-49-50 | Members already see every live photo on the dashboard page; filtered counts are scoped to their own uploads (`page.tsx:70`) | Plan 49-13 | 2026-12-18 |
| AR-09 | T-49-53 | Removed server actions (`setPhotoPublished`, `deleteInvite`) had no caller; removal shrinks the action surface | Plan 49-14 | 2026-12-18 |
| AR-10 | T-49-61 | uv installs wheels; risk accepted by the owner's go after verification; venv isolated from repo secrets (nothing in it reads `.env`) | Owner go, 49-17 | 2026-12-18 |

---

## Unregistered Flags

None. All 23 SUMMARY `## Threat Flags` sections report "None". No new attack surface found outside the register during verification.

## Notes (non-blocking)

- Owner gates for 49-16, 49-17, 49-18, 49-22, 49-23 were answered "yes"/"continue" to questions that named each action, not the plans' literal go words (`go migration`, `go install`, `go pr`, `go backfill`). The authorization is explicit, timestamped and action-specific, so T-49-59/T-49-63 are closed; the word deviation is recorded in each SUMMARY.
- T-49-39's plan text said the VLM log lives in the tmpdir; the shipped control (per-user log dir, 0700/0600, no-follow exclusive create) is stronger.
- T-49-28 allows up to three POSTs per photo (initial, 4xx fallback, nudge), each with a 120 s timeout and the 6 h failure cooldown, which matches the plan's "one fallback + one nudge".
- The only `/Users/` string in tracked docs is the pre-existing `docs/superpowers/plans/2026-06-01-hudson-recipes-bulk-digitization.md`, outside the phase-49 docs-sync scope (PROJECT.md, STATE.md).

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-19 | 82 | 82 | 0 | gsd-security-auditor (Claude) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-19
