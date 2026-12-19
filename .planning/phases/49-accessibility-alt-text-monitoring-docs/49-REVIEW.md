---
phase: 49-accessibility-alt-text-monitoring-docs
reviewed: 2026-12-19
depth: standard
diff_base: 9f491bc^
files_reviewed: 85
note: three parallel gsd-code-reviewer passes (A worker/infra, B photos UI and actions, C auth and theme), merged
findings:
  critical: 1
  warning: 24
  info: 22
  total: 47
status: issues_found
---

# Phase 49 Code Review

File lists per group are in each section below. IDs carry the group letter (CR-B01, WR-A01, IN-C01).


## Phase 49 (Group A): Code Review Report

**Reviewed:** 2026-12-19T12:15:00Z
**Depth:** standard
**Files Reviewed:** 26
**Status:** issues_found

### Summary

Scope: the alt-text worker (CLI script, pure core, vision-server lifecycle, prompt/parse), the self-updating launchd wrapper and plist renderer, the Photo alt columns (schema and migration), the Playwright hydration monitor and its alert script, and the related tests.

The guarded `updateMany` writes are correct. Reviewer and queue actions win races, as the cross-check against `src/lib/photo-alt-actions.ts` shows (`reviewAltText` sets `altReviewedAt`; `retryAltText` / `queueMissingAltText` set a fresh `altRequestedAt`). The migration matches the schema and only adds columns. Model output is schema-checked and length-capped before storage. The hydration check's `__next_f.push` patch check matches `node_modules/next/dist/client/app-index.js:209-216`. The plist renderer writes clean stdout (verified with `bun run alt:plist -- ...` to /tmp paths).

The defects are in failure handling. The candidate window can be starved by cooled-down failures. A vision server that dies mid-batch uses up queued "Try again" requests. A signal during model load can orphan the Python child. Child spawn errors are unhandled. The wrapper's prisma-generate rollback is asymmetric, and its `git fetch` has no timeout. The hydration alert's issue lookup is fragile. No BLOCKERs.

Verification run: all 12 in-scope test files pass (201 tests); `bun run typecheck` is clean.

## Narrative Findings (AI reviewer)

## Warnings

### WR-A01: Cooldown filter runs after `take`, so failed photos can starve the candidate window

**File:** `scripts/alt-text-worker.ts:117-134`, `src/lib/alt-text-worker.ts:194-198`
**Issue:** `listCandidates` fetches the oldest `limit * 4` (100) rows matching `altReviewedAt: null AND (altRequestedAt not null OR altGeneratedAt null)`, ordered by `createdAt asc`. The 6-hour cooldown (`isCandidate`) is applied only afterwards in JS. Never-generated photos that failed in the last 6 h still match the Prisma `where`, and they sort first because they are the oldest. If more than 75 of the first 100 are cooling down, throughput drops below the batch size. If all 100 are, no newer photo is ever processed. Any persistent failure keeps re-filling the window every 6 h: a missing `derived/{id}-medium.webp` (NoSuchKey, a case the image route already handles), or a photo the model always answers unparsably. A transient outage also fills it, because each failed run marks up to 25 rows (see WR-A02). The `* 4` over-fetch is a magic number that hides the problem rather than fixing it.
**Fix:** Move the cooldown into the query so `take` only counts real candidates. Keep `isCandidate` as a safety post-filter:
```ts
const cutoff = new Date(Date.now() - ALT_FAILURE_COOLDOWN_HOURS * 3_600_000);
where: {
  ...NOT_DELETED,
  altReviewedAt: null,
  OR: [
    { altRequestedAt: { not: null } },
    { altGeneratedAt: null, OR: [{ altAttemptedAt: null }, { altAttemptedAt: { lt: cutoff } }] },
  ],
},
take: limit,
```
Export an `altCandidateWhere(now)` builder from `src/lib/alt-text-worker.ts` so the rule still lives in one place.

### WR-A02: A vision server that dies mid-batch makes every remaining photo "fail" and uses up queued requests

**File:** `src/lib/alt-text-worker.ts:213-246`
**Issue:** The loop never checks whether the server is still alive. If mlx-vlm crashes (OOM on a 35B model, for example) after photo 1, every later `postOnce` fails fast with a connection error. Each failure goes through `markAttempted`, which sets `altAttemptedAt` and **clears `altRequestedAt`**. A user's "Try again" or "Queue missing" request is used up without a real model attempt. The dashboard then shows `failureAlert` (`altLastAttemptFailed`), and never-generated rows enter the 6 h cooldown (which feeds WR-A01). R2 being unreachable (Wi-Fi down) has the same effect through `getMedium`.
**Fix:** Separate infrastructure failures from per-photo failures. Expose liveness from `startVisionServer` (it already tracks `hasExited`), for example `{ readyMs, stop, isAlive(): boolean }`. On a fetch or connection error, check `isAlive()` and abort the batch without calling `markAttempted`:
```ts
} catch (err) {
  if (!server.isAlive() || isConnectionError(err)) {
    io.log(`vision server lost at photo ${i}/${total}: ${errorCode(err)}`);
    summary.failed += total - idx;
    break; // do not mark; the queue survives to the next run
  }
  ...
}
```

### WR-A03: SIGTERM/SIGINT during model load exits without stopping the spawned Python server

**File:** `scripts/alt-text-worker.ts:107-114`, `scripts/alt-text-worker.ts:144-151`
**Issue:** `activeStop` is assigned only after `startVisionServer` resolves, and that can take up to `ALT_VLM_READY_TIMEOUT_MS` (5 min) while the model loads. A signal in that window runs `process.exit(code)` with `activeStop === null`. The already-spawned `mlx_vlm.server` child is never sent SIGTERM. It keeps the model in memory and holds 127.0.0.1:8082, so every later run fails with `PORT_BUSY` until someone kills it by hand. Under launchd, the default `AbandonProcessGroup=false` usually reaps the child. A plain `kill <bun-pid>` of a manual run does not. Cleanup should not depend on an implicit launchd default.
**Fix:** Record the child at spawn time in `buildServerDeps` and kill it from the signal handler when `activeStop` is not yet set:
```ts
let spawned: ChildProcess | null = null;
// in spawn(): spawned = child;
const onSignal = (code: number) => () => {
  const stop = activeStop ?? (spawned ? async () => { spawned!.kill("SIGTERM"); } : null);
  void (stop ? stop() : Promise.resolve()).finally(() => process.exit(code));
};
```
Alternatively, have `startVisionServer` accept an `onSpawned(stop)` callback so the script gets `stop` before the readiness loop starts.

### WR-A04: Spawned child has no `'error'` listener; `exited` can never resolve and `stop()` can hang

**File:** `scripts/alt-text-worker.ts:70-79`, `src/lib/alt-text-server.ts:101-105`
**Issue:** `spawn()` reports asynchronous failures (EACCES, ENOEXEC, EMFILE) through an `'error'` event. There is no listener, so Node or Bun throws an uncaught exception that bypasses `main().catch` and its log-safe `errorCode` output. Node's docs also say `'exit'` "may or may not fire after an error". In that case `exited` (`child.once("exit", ...)`) never settles. `startVisionServer` would then poll for the full 5 minutes, call `stop()`, and block forever at `await exitedP` after SIGKILL (`alt-text-server.ts:104`). The `existsSync` pre-check covers only ENOENT.
**Fix:**
```ts
exited: new Promise((resolve) => {
  child.once("exit", (code) => resolve(code));
  child.once("error", () => resolve(null));
}),
```
Also bound the post-SIGKILL wait in `stop()`: `await Promise.race([exitedP, deps.sleep(ALT_VLM_STOP_GRACE_MS)])`.

### WR-A05: The prisma-generate rollback does not restore the old generated client

**File:** `scripts/alt-worker-run.sh:65-70`
**Issue:** `generated/` is gitignored (`.gitignore:43-44`), so `git reset --hard "$old"` does not restore the Prisma client. If `prisma generate` fails after writing part of `./generated/prisma/`, the worker runs the old commit against a partial or new-schema client. The install branch handles this same problem by reinstalling the old lockfile after rollback (line 61). The generate branch does not, and no test covers this path (`src/__tests__/lib/alt-worker-run.test.ts` has no "prisma generate failed" case).
**Fix:**
```sh
if ! DIRECT_DATABASE_URL="$PLACEHOLDER_DB" "$BUN" x prisma generate; then
  rollback "$old"
  DIRECT_DATABASE_URL="$PLACEHOLDER_DB" "$BUN" x prisma generate || true
  log "prisma generate failed, update rolled back"
  return 0
fi
```
Then add a test with a fake bun that fails on `x prisma generate`, mirroring "rolls back when the install fails".

### WR-A06: `git fetch` has no timeout; one stalled fetch blocks every later worker run

**File:** `scripts/alt-worker-run.sh:36`
**Issue:** launchd never starts a second instance of a job while one is running. Git has no default timeout for stalled HTTPS transfers (`http.lowSpeedLimit` is unset), and SSH waits on a dead TCP connection. A half-open connection, a captive portal, or sleep/wake in the middle of a fetch can leave the wrapper stuck before `exec`. No alt text is generated until someone kills the process, and nothing is logged. On top of that, the "fetch failed" and "working tree has changes" lines (lines 29, 37) print on every 15-minute run while offline or dirty. That contradicts the "idle run logs nothing" goal stated at line 4.
**Fix:** Bound the fetch without GNU `timeout` (not on stock macOS):
```sh
if ! GIT_SSH_COMMAND='ssh -o BatchMode=yes -o ConnectTimeout=10 -o ServerAliveInterval=10 -o ServerAliveCountMax=3' \
     git -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=30 fetch --quiet origin main; then
```
To stop log spam, consider writing the skip reason only when it changes (keep a state file in the log dir).

### WR-A07: The hydration alert's issue lookup reads one page and trusts any issue with the title

**File:** `scripts/hydration-alert.cjs:51-58`
**Issue:** `listForRepo({ state: "open", per_page: 100 })` reads only the first page, and its results include pull requests. Once there are more than 100 open issues and PRs, an older alert issue drops off the page and every failure opens a duplicate. The match is on title only. The workflow treats the issue tracker as public (hydration.yml:12), so anyone can open an issue titled "Production hydration check failed". The bot would then comment on or close a third party's issue instead of keeping its own.
**Fix:** Filter on the server by creator and label, and fall back to a title match across all pages:
```js
const open = await github.paginate(issues.listForRepo, {
  owner, repo, state: "open", creator: "github-actions[bot]", per_page: 100,
});
const issue = open.find((i) => !i.pull_request && i.title === ISSUE_TITLE) ?? null;
```
Update the `runAlert` test fake to match.

## Info

### IN-A01: Vision server failing to start exits 0 and reports `ms=0`

**File:** `src/lib/alt-text-worker.ts:203-210`, `scripts/alt-text-worker.ts:183`
**Issue:** When `startServer` throws (PORT_BUSY, VLM_NOT_INSTALLED, EXITED, READY_TIMEOUT), `runAltWorker` returns with `failed: 0` and `ms: 0`. The process exits 0, which contradicts "Exits 1 when any photo failed" (header line 15) in spirit, and `launchctl list` shows a healthy last exit status while no work is done.
**Fix:** Add a `serverFailed: boolean` (or `serverError` code) to `AltRunSummary`, set `summary.ms` before the early return, and set `process.exitCode = 1` when the server did not start.

### IN-A02: Two summary lines per run

**File:** `src/lib/alt-text-worker.ts:252-254`, `scripts/alt-text-worker.ts:181-182`
**Issue:** `runAltWorker` logs `alt text: N written ...` and the CLI then prints `candidates=... written=...`, so the same counts appear twice in `worker.log`.
**Fix:** Keep one. Either drop the `io.log` summary in the core, or skip `report.after` when the core already logged.

### IN-A03: VLM log file in `tmpdir()` grows without bound, and its path is predictable

**File:** `scripts/alt-text-worker.ts:68`
**Issue:** `hudsonfam-alt-vlm.log` is opened in append mode on every run with work and is never rotated. The plist passes only HOME and PATH (`src/lib/alt-text-launchd.ts:59-63`). If `TMPDIR` is unset under launchd, `os.tmpdir()` falls back to the shared `/tmp`, and `openSync(..., "a")` follows a symlink pre-planted at that fixed name.
**Fix:** Write to the per-user log dir already used by the plist (for example `~/Library/Logs/hudsonfam-alt-worker/vlm.log`), opened with `O_NOFOLLOW`, and truncate or rotate it at startup.

### IN-A04: Reply caps duplicate (and diverge from) the shared alt-text limits

**File:** `src/lib/alt-text-prompt.ts:25-26` vs `src/lib/alt-text-config.ts:13-14`
**Issue:** `ALT_REPLY_MAX = 250` and `CAPTION_REPLY_MAX = 200` are local literals, separate from `ALT_TEXT_MAX = 300` and `ALT_CAPTION_MAX = 200`. If the config limits are ever lowered below the reply caps, the worker stores text that the review form then rejects on Accept.
**Fix:** Import from `alt-text-config` and use `Math.min(ALT_TEXT_MAX, 250)`, or assert the relation in `alt-text-prompt.test.ts`.

### IN-A05: `clean()` keeps bidi and zero-width characters in untrusted model output

**File:** `src/lib/alt-text-prompt.ts:36-41`
**Issue:** C0 and DEL are stripped, but U+200B-U+200F, U+202A-U+202E and U+2066-U+2069 pass through. Prompt injection through text in a photo could produce visually misleading alt text (an RTL override, for example) in the dashboard and on public pages. React escaping prevents XSS, so this is cosmetic or integrity-level only.
**Fix:** Add `.replace(/[​-‏‪-‮⁦-⁩﻿]/g, "")` before whitespace collapsing.

### IN-A06: Hydration check proves the runtime booted, not that hydration succeeded; no HTTP status check

**File:** `scripts/hydration-check.mjs:46-60`
**Issue:** `__next_f.push` is patched when `app-index.js` is evaluated, before React hydrates. A recoverable hydration mismatch (React 19 re-renders on the client and logs a console error) passes. A 5xx page rendered through the root layout (title "The Hudson Family") also passes, because the `page.goto` response status is never checked. The header comment ("asserts that Next.js hydrated") overstates what is checked.
**Fix:** Capture `const resp = await page.goto(...)` and fail on `!resp?.ok()`. Collect `page.on("pageerror")` and console errors matching `/hydrat/i` as an extra fixed-name assertion.

### IN-A07: Test suite prints git warnings on every run

**File:** `src/__tests__/lib/alt-worker-run.test.ts:102`
**Issue:** `git clone` of the empty bare origin prints "warning: You appear to have cloned an empty repository." ten times per run (seen in this review's test run). `execFileSync` inherits stderr, and `--quiet` does not suppress this warning. The noise conflicts with the project's no-warnings standard.
**Fix:** Pass `stdio: ["ignore", "pipe", "pipe"]` in the `git()` helper, or build the clone with `git init` + `git remote add origin` + `git push -u` instead of cloning an empty repo.

### IN-A08: `neon-connection.test.ts` hits the live database on every local `bun run test`, and its docstring is stale

**File:** `src/__tests__/lib/neon-connection.test.ts:4-6`, `:12`
**Issue:** bun auto-loads `.env.local`, so `bun run test` locally always sets `DATABASE_URL` and runs read-only count queries against the production Neon database. This review's test run did too. The docstring says it asserts "1 user, 1 album, 1 photo", but the assertions are `>= 1`.
**Fix:** Gate on an explicit opt-in (`process.env.RUN_LIVE_DB_TESTS === "1"`) rather than on `DATABASE_URL` being present, and correct the docstring.

### IN-A09: `--limit N` cannot exceed 25, but `take: limit * 4` and the cooldown interact silently

**File:** `scripts/alt-text-worker.ts:133`
**Issue:** The `* 4` factor is an undocumented magic number tied to the post-filter (see WR-A01). If WR-A01 is not fixed, at least name it and log when the post-filter drops rows, so starvation is visible in `worker.log`.
**Fix:** `const ALT_CANDIDATE_OVERFETCH = 4;` exported from the core, plus a log line when `listed.length - batch.length > 0` under a non-quiet run.

---

_Reviewed: 2026-12-19T12:15:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_


## Phase 49 (Group B): Code Review Report

**Reviewed:** 2026-12-19T18:07:32Z
**Depth:** standard
**Files Reviewed:** 36
**Status:** issues_found

## Narrative Findings (AI reviewer)

### Summary

I reviewed the alt-text review surface (`/dashboard/photos` filters, badge and dialog, Queue missing), the `photo-alt-actions` server actions, the alt-text state model, the narrowing of public photos to `PublicPhoto {id, alt}`, the Radix lightbox, the memorial OG alt and the keyboard and touch visibility changes.

What holds up:
- **Authorization:** every action runs `requireRole`, then zod `safeParse`, then returns a typed `ActionResult`.
- **Cache invalidation:** `reviewAltText` calls `updateTag(PUBLIC_PHOTOS_TAG)` plus the public paths. Retry and queue touch only the dashboard.
- **Public exposure:** public readers select only `id` and `altText`, and public components never touch caption, title or R2 keys.
- **Checks:** the 18 scoped test files pass (477 tests), and typecheck and ESLint are clean on the scoped files.

Key concerns:
1. **Silent data loss (blocker):** the review dialog overwrites or wipes a caption the owner wrote, without showing it.
2. **State model contradicts the UI-SPEC:** a photo that has a suggestion and is re-queued shows as "Queued" / "Add alt text" and drops out of "Needs review".
3. **Focus is lost in two flows:** in the lightbox, when Prev/Next becomes disabled while focused, and after Queue missing succeeds.
4. **Alt text is hidden in the album grid:** the thumbnail `aria-label` overrides the image alt, so screen-reader users never hear it there.
5. **Reviewed alt text can never be edited again** from the UI.

## Critical Issues

### CR-B01: Review dialog silently replaces or erases an owner-written `Photo.caption`

**File:** `src/app/(dashboard)/dashboard/photos/alt-text-review.tsx:142`, `:182-188`; `src/lib/photo-alt-actions.ts:68-77`
**Issue:**
- The caption field is prefilled with `review.captionSuggestion ?? review.caption ?? ""`. When the worker has written a `captionSuggestion` (it always writes one with each alt suggestion, `src/lib/alt-text-worker.ts:231`), the existing human caption is never shown.
- Pressing **Accept** sends the AI suggestion as `caption`, and `reviewAltText` writes `caption` plus `captionSuggestion: null`. The owner's caption is overwritten with no indication it existed.
- **Reject** (`handleReject`) clears the caption field to `""` too, and saving stores `caption: null` (schema transform `v || null`). Rejecting a bad *alt* suggestion therefore also deletes the human caption.
- `caption` is the "owner-reviewed field" (D-17) and can be entered at upload (`uploadTextFieldsSchema.caption`, up to 1000 chars), so this is a real path to data loss. Live data has 0 captions today (D-19), but every new upload with a caption is exposed.

**Fix:** never let the suggestion replace an existing caption without showing it, and make Reject clear only the suggestion:
```tsx
// defaultValues
caption: review.caption ?? review.captionSuggestion ?? "",
// show the suggestion separately when a caption already exists, with a "Use suggestion" button
// handleReject
form.setFieldValue("altText", "");
form.setFieldValue("caption", review.caption ?? "");
```
Add a test: a photo with `caption: "Mom's 60th"` and `captionSuggestion: "A warm moment"` → Accept submits `caption: "Mom's 60th"`, and Reject keeps it.

## Warnings

### WR-B01: Caption limit 200 in the review form vs 1000 at upload blocks review of photos with longer captions

**File:** `src/lib/schemas.ts:27` (`altCaptionField` max `ALT_CAPTION_MAX` = 200) vs `src/lib/schemas.ts:7`/`:64` (`TEXT_LIMITS.caption` = 1000); prefill at `alt-text-review.tsx:142`
**Issue:**
- A photo uploaded with a caption of 201–1000 chars and no `captionSuggestion` opens the dialog with that caption prefilled. Submit then fails `Caption must be 200 characters or fewer`, and `altTextReviewSchema` rejects it server-side too.
- The reviewer cannot save alt text without cutting the owner's caption down to 200 chars. That is forced data truncation, and it is the same field CR-B01 already puts at risk.

**Fix:** use one limit for both paths (raise `ALT_CAPTION_MAX` to `TEXT_LIMITS.caption`, or cap upload captions at 200). Alternatively, leave `caption` out of the review payload when it is unchanged, so an over-long legacy caption never blocks an alt-text save.

### WR-B02: The "queued" state takes precedence over an existing suggestion, contradicting UI-SPEC Surface 1 and the filter definitions

**File:** `src/lib/alt-text-state.ts:22-27`, `:47-52`; consumers at `alt-text-review.tsx:50-70`, `:212`
**Issue:**
- `altReviewState` returns `"queued"` whenever `altRequestedAt` is set, even when `altText` (a suggestion) exists. `altFilterWhere("queued")` likewise ignores `altText`, and `"review"` requires `altRequestedAt: null`.
- 49-UI-SPEC.md:116 says the "Review alt text" badge "stays the badge even when a fresh suggestion has been queued via Try again (the existing suggestion is still there to review)". UI-SPEC:134 defines `queued` as "photos with **no suggestion**, no reviewed alt and a pending request".
- Result: after **Try again** on a suggested photo, the following go wrong:
  - the badge flips to "Queued: add alt text for …";
  - the dialog title reads "Add alt text" while the field is prefilled with a suggestion and the primary button says "Accept";
  - the photo disappears from "Needs review", so the counts misreport.

**Fix:**
```ts
export function altReviewState(p) {
  if (p.altReviewedAt) return "reviewed";
  if (p.altText?.trim()) return "review";
  if (p.altRequestedAt) return "queued";
  return "missing";
}
// review: { altReviewedAt: null, altText: { not: null } }
// queued: { altReviewedAt: null, altText: null, altRequestedAt: { not: null } }
```
Keep the dialog's `showQueued` status line driven by `altRequestedAt`, passed as a separate boolean.

### WR-B03: Lightbox Prev/Next become `disabled` while focused, so focus drops to `<body>`: arrow keys stop working and the focus trap leaks

**File:** `src/components/public/lightbox.tsx:118-140` (`disabled={!hasPrev}` / `disabled={!hasNext}`), `:91` (`onKeyDown` on `DialogContent`)
**Issue:**
- A keyboard user who activates **Next** until the last photo leaves focus on a button that becomes `disabled`. HTML focus fixup then moves focus to `<body>`.
- `handleKeyDown` is attached to `DialogContent`, so ArrowLeft/ArrowRight no longer reach it and navigation silently stops. Escape still works because Radix listens on `document`.
- The next Tab starts from `<body>` into the aria-hidden page behind the dialog. Radix FocusScope then tries to restore focus to the last focused element, which is the disabled button, and that fails.
- The test at `lightbox.test.tsx` "navigates with the Next and Previous buttons" uses `fireEvent.click` and never checks focus, so this is untested.

**Fix:** use `aria-disabled` plus a no-op handler instead of `disabled`, or move focus when an end is reached:
```tsx
<Button aria-disabled={!hasNext} onClick={hasNext ? goNext : undefined}
  className={cn(CONTROL_CLASS, !hasNext && "opacity-50 cursor-default")} …>
```
Add a test: focus Next, click it to the last photo, and assert `document.activeElement` is still inside the dialog.

### WR-B04: Closing the lightbox flashes the first photo during the exit animation

**File:** `src/components/public/album-photo-grid.tsx:49` (`index={lightboxIndex ?? 0}`); `src/components/public/lightbox.tsx:44`, `:142-158`
**Issue:**
- On close, `lightboxIndex` becomes `null`, so `index` becomes `0` straight away.
- Radix keeps `DialogContent` mounted for the `data-[state=closed]:animate-out fade-out-0 zoom-out-95` exit (`src/components/ui/dialog.tsx:64`, not removed for users without reduced motion). During that time the image swaps to photo 1 and the `role="status"` region announces "1 of N".
- So closing photo 7 visibly flashes a different photo.

**Fix:** keep the last index while closing:
```tsx
const [index, setIndex] = useState(0);
const [open, setOpen] = useState(false);
// open: setIndex(i); setOpen(true); close: setOpen(false) (index untouched)
```

### WR-B05: "Queue missing" loses keyboard focus after every successful queue

**File:** `src/app/(dashboard)/dashboard/photos/queue-missing-button.tsx:41-83`; `page.tsx:159`
**Issue:**
- A successful queue flags *every* missing photo, so the revalidated page always re-renders with `count === 0`.
- The component then returns a different element tree (the `TooltipProvider`/`Tooltip` branch), so the focused `<Button>` is unmounted and focus falls to `<body>`. The sr-only status region unmounts as well.
- The 49-13 plan requires "focus stays on the button". The test mocks the action, never re-renders with `count={0}`, and so misses this.

**Fix:** render one stable button in both states and toggle `aria-disabled` and the tooltip content, rather than swapping trees:
```tsx
const empty = count === 0;
<Tooltip open={empty ? undefined : false}>
  <TooltipTrigger asChild>
    <Button aria-disabled={empty || pending} onClick={empty ? (e) => e.preventDefault() : handleClick} …/>
  </TooltipTrigger>
  {empty && <TooltipContent>{ALT_COPY.queueDisabledTooltip}</TooltipContent>}
</Tooltip>
```
Add a test that rerenders with `count={0}` after success and asserts focus is retained.

### WR-B06: Album thumbnails' `aria-label` overrides the image alt, so screen-reader users never hear alt text in the grid

**File:** `src/components/public/album-photo-grid.tsx:27`, `:36`
**Issue:**
- The button's accessible name is `aria-label="View photo 3 of 20"`. An `aria-label` replaces name-from-content, so the `<img alt={photo.alt}>` inside is never exposed.
- The phase's purpose (QUAL-09: meaningful alt on public photos) is therefore unmet on album pages. A blind visitor can only learn what a photo shows by opening the lightbox one photo at a time.
- The label text is mandated by UI-SPEC:209, but the outcome is an accessibility defect.

**Fix:** keep the position text and expose the alt, e.g. drop `aria-label` and add a visually hidden suffix:
```tsx
<button type="button" …>
  <Image alt={photo.alt ?? GENERIC_ALT} … />
  <span className="sr-only">{`, photo ${index + 1} of ${photos.length}`}</span>
</button>
```
Or use `aria-label={`${photo.alt ?? GENERIC_ALT}, photo ${index + 1} of ${photos.length}`}`.

### WR-B07: Reviewed alt text cannot be corrected from the UI

**File:** `src/app/(dashboard)/dashboard/photos/alt-text-review.tsx:48`; `page.tsx:249-257`
**Issue:**
- `AltTextReview` returns `null` for `state === "reviewed"`, and it is the only caller of `reviewAltText` and `retryAltText` (`grep AltTextReview` → `page.tsx:251` only).
- Once alt text is saved, no dashboard control can open the dialog again. A typo, or a reviewer accepting a poor AI description that is now public, can never be fixed by anyone, including the owner.

**Fix:** for reviewed photos, render a low-emphasis "Edit alt text" control (or a PhotoActions menu item) that opens the same dialog, prefilled with the reviewed values.

### WR-B08: Homepage preview link's accessible name is now up to nine concatenated AI descriptions and never says where it goes

**File:** `src/components/public/photo-grid-preview.tsx:13-31`
**Issue:**
- The whole 3×3 grid is one `<Link href="/photos">` whose only content is nine `<img>` elements. Its accessible name is the alts joined together, which is now up to 9 × 300 = 2,700 chars of AI text.
- Nothing in the name says it goes to the photo gallery (WCAG 2.4.4 Link Purpose). Before this phase it was nine copies of the generic text, which was also uninformative; this change makes it much longer.

**Fix:** give the link an explicit name and keep the images inside it as content:
```tsx
<Link href="/photos" aria-label="View all family photos" className="block group">
```
Alternatively, keep the image alts and add an sr-only "View all photos" heading or label.

## Info

### IN-B01: Badge state and filter `where` disagree on empty or whitespace `altText`

**File:** `src/lib/alt-text-state.ts:25` vs `:48`, `:52`; `src/lib/public-photo.ts:13`
**Issue:** `altReviewState` treats `""` as missing (truthiness check), while `altFilterWhere("review")` uses `altText: { not: null }`, which matches `""`, and `"missing"` requires `altText: null`. `toPublicPhoto` also trims, so `"   "` is public-null but counted as "Needs review". The header comment ("can never disagree") does not hold for these values.
**Fix:** normalise at write time (worker and action store `null` for blank), or treat blank as null in both helpers.

### IN-B02: `retryAltText` clears `altReviewedAt` on an already reviewed photo

**File:** `src/lib/photo-alt-actions.ts:94-97`
**Issue:** The UI never offers retry for reviewed photos, but a direct call (any editor of the photo) resets `altReviewedAt: null`. That re-enables worker writes, which would replace the reviewer's public alt text and defeats the D-17 "never overwrites reviewed text" guard.
**Fix:** add `altReviewedAt: null` to the `where` clause (return `NOT_FOUND`/`INVALID_INPUT` for reviewed photos), or document that the reset is deliberate (it pairs with WR-B07).

### IN-B03: `cn()` (tailwind-merge) used to build `aria-describedby` id lists

**File:** `src/app/(dashboard)/dashboard/photos/alt-text-review.tsx:254`, `:289`
**Issue:** `twMerge` is a class-conflict resolver. Current ids survive (verified), but an id that happens to look like a Tailwind utility would be deduplicated or dropped.
**Fix:** `[helperId, error && errorId].filter(Boolean).join(" ")`.

### IN-B04: Dashboard alt sources are inconsistent and ignore `altText` in two grids

**File:** `photo-library-picker.tsx:70` (`caption ?? title ?? "Photo"`), `sortable-photo-grid.tsx:185` (`caption ?? "Photo"`), `photos/page.tsx:235` (`altText || title || "Photo"`)
**Issue:**
- The memorial and featured pickers and the sortable grid never use the now-available `altText`. They also use `??`, so an empty-string title or caption produces `alt=""`, which marks the image decorative.
- `title` is the upload file base name (e.g. `IMG_1234`), a poor alt fallback.
**Fix:** select `altText` and use `altText || caption || "Photo"` consistently.

### IN-B05: Untitled photos get identical accessible names

**File:** `photos/page.tsx:253`, `:265` (`photo.title || "photo"`); `sortable-photo-grid.tsx:177` (`"Remove photo"`)
**Issue:** Untitled photos all read "Actions for photo" or "Review alt text for photo", and every remove button reads "Remove photo", so screen-reader users cannot tell them apart in the links/controls list.
**Fix:** fall back to the alt text or a position ("photo 4"), e.g. `photo.title || photo.altText?.slice(0, 40) || \`photo ${i + 1}\``.

### IN-B06: Removing `deleteInvite` leaves no way to revoke an outstanding invite

**File:** `src/lib/dashboard-actions.ts` (removed at the former lines 174-185)
**Issue:** The action was unused (dead code), but it was the only revocation path. A mis-sent or leaked invite now stays valid until its 7-day expiry (`dashboard-actions.ts:155`); `auth-hooks.ts` only consumes tokens.
**Fix:** none required if accepted. Otherwise record the 7-day expiry as the accepted mitigation, or keep revocation under a Members-page control.

### IN-B07: Lightbox no longer closes on a backdrop click

**File:** `src/components/public/lightbox.tsx:94`
**Issue:** `DialogContent` is full-viewport (`fixed inset-0 h-dvh w-screen`), so there is no outside area for Radix's pointer-down-outside dismissal. The old lightbox closed on any click outside the image. Escape and the Close button still work.
**Fix:** close on clicks whose `target === currentTarget` on the content wrapper, if the old behavior is wanted.

### IN-B08: Picker `aria-label` uses `??` and can produce "Add "

**File:** `src/app/(dashboard)/dashboard/memorial/media/photo-library-picker.tsx:90`
**Issue:** `photo.title ?? photo.caption ?? "photo"` keeps an empty-string title, which yields the name "Add ". The visible text at line 81 has the same `??` issue.
**Fix:** use `||`.

---

_Reviewed: 2026-12-19T18:07:32Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_


## Phase 49 (Group C): Code Review Report

**Reviewed:** 2026-12-19T12:10:00Z
**Depth:** standard
**Files Reviewed:** 23
**Status:** issues_found

### Summary

Scope: the auth forms moved to TanStack Form through `useZodForm` (login, signup, forgot, reset), AuthAlert, the members invite form and member actions, the zod schemas, the theme-token mirror used by `icon.tsx` and the SVG placeholder route, globals.css, and the forms-guard, no-raw-colors and theme-tokens tests.

Checks run: the 11 in-scope test files pass (168 tests) and `bun run typecheck` is clean. I read TanStack form-core 1.33.6 `_handleSubmit` and confirmed `onSubmitInvalid` fires on every invalid submit, including after `canSubmit` turns false, so focus-first-error works. Input's `error` prop sets `aria-invalid` and `aria-describedby` correctly. No form leaks whether an account exists: forgot treats every 2xx the same, login shows one generic failure, and EMAIL_NOT_VERIFIED and BANNED only follow a correct password. The token mirror matches globals.css `:root`, and there are no raw Tailwind colors or gradients in scope.

Problems found:
- **Client/server email parity:** the client regex accepts addresses Better Auth's `z.email()` rejects.
- **Unannounced errors:** the inline sign-in and sign-up failure messages are not announced to screen readers.
- **Live regions:** success status regions are mounted together with their text, so screen readers may not announce them.
- **Contrast:** the invite form still uses two pairings below AA. One of them, success text on its 10% tint, is the pairing this phase already fixed in AuthAlert.
- **Member controls:** the role Select has no accessible name.
- **Ban reason:** there is no client-side length limit, and the dialog closes before the server answers.

Contrast numbers come from the WCAG relative-luminance formula, the same one `theme-tokens.test.ts` uses, applied to the `:root` hex values. Pairings the owner already accepted in D-13 (`primary-foreground` on `primary`, `primary` text, existing `text-dim` metadata uses, `success` on linen) are not reported, except where new or information-bearing text uses them.

## Warnings

### WR-C01: Client email check accepts addresses the server rejects; login then shows a misleading generic failure

**File:** `src/lib/schemas.ts:85-92`, `src/app/(auth)/login/page.tsx:89-101`, `src/app/(auth)/forgot/page.tsx:41-45`
**Issue:** `authEmail` validates with `EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/`. Better Auth 1.7.30 validates with `z.email()`: `sign-in.mjs:318` throws BAD_REQUEST INVALID_EMAIL, and `password.mjs:26` uses `email: z.email()` in the body schema. I checked with zod: `a@b.c`, `josé@example.com`, `a..b@example.com` and `a@-x.com` all pass the client schema and fail `z.email()`. Effects:
- **Login:** INVALID_EMAIL falls through to the `else` branch (`setError("Sign in failed")`, line 100), so the user is told the credentials failed when the address format was the problem.
- **Forgot:** the field shows as valid, yet the 400 produces the "Enter a valid email" alert above it. That contradicts the field state.

The phase goal was client/server schema parity. It holds for passwords but not for email.
**Fix:**
```ts
// schemas.ts — validate with the same validator the server uses
const authEmail = z
  .string()
  .trim()
  .min(1, { error: AUTH_COPY.emailRequired, abort: true })
  .pipe(z.email(AUTH_COPY.invalidEmail));
```
In login, also map INVALID_EMAIL to a field-level error, as reset/signup do with `serverPasswordError`. If `EMAIL_PATTERN` stays exported, keep it for tests only.

### WR-C02: Inline "Sign in failed" / "Sign up failed" messages are not announced (WCAG 4.1.3)

**File:** `src/app/(auth)/login/page.tsx:190`, `src/app/(auth)/signup/signup-form.tsx:237`
**Issue:** `{error && <p className="text-destructive text-xs">{error}</p>}` has no `role="alert"` or `aria-live`, and focus stays on the submit button. A screen-reader user who submits a wrong password hears nothing: the button just re-enables. This is the most common failure on these pages. Every other failure goes through `AuthAlert` (`role="alert"`). The message is also not tied to either field.
**Fix:** render it through the shared alert, e.g. `{error && <AuthAlert message={error} />}` placed above the form, or at least `<p role="alert" className="text-destructive text-xs">`.

### WR-C03: Invite success notice uses the success-on-tint pairing this phase fixed in AuthAlert (3.89:1)

**File:** `src/app/(dashboard)/dashboard/members/invite-form.tsx:127`
**Issue:** `bg-success/10 border border-success/25 text-success` sits on the linen page background (members `page.tsx:55-58`, no card). `#5e7a52` on a 10% tint over `#faf4ea` is 3.89:1, below 4.5:1 for 14px text. `auth-alert.tsx:17-24` was changed in this phase for exactly this reason: text moved to `text-foreground` and the color moved to the icon. The invite notice was missed. `theme-tokens.test.ts:72-76` only pins `success` on `popover`, so this pairing has no test.
**Fix:**
```tsx
? "mt-3 rounded-lg px-4 py-3 text-sm bg-success/10 border border-success/25 text-foreground"
```
Ideally render it through the same success component as AuthAlert (icon in `text-success`), and add a tint-contrast assertion to `theme-tokens.test.ts`.

### WR-C04: Invite link text is `text-accent` on background, 2.08:1

**File:** `src/app/(dashboard)/dashboard/members/invite-form.tsx:139`
**Issue:** `<code className="text-xs text-accent ...">{inviteLink}</code>` sits on `bg-background`. `#d9a24b` on `#faf4ea` is 2.08:1, and this is 12px information-bearing text: the fallback link the owner must read or copy when the email fails (D-31). `accent` as text is not one of the D-13 accepted residuals, and the UI-SPEC says new information-bearing text uses `foreground` or `muted-foreground`.
**Fix:** `className="text-xs text-foreground font-mono flex-1 select-all truncate"`. Keep the accent only on the border, as now.

### WR-C05: Member role Select has no accessible name; per-row Ban/Unban controls are indistinguishable

**File:** `src/app/(dashboard)/dashboard/members/member-actions.tsx:98-128`, call site `src/app/(dashboard)/dashboard/members/columns.tsx:142-147`
**Issue:** `<SelectTrigger className="w-[100px] h-7 text-xs"><SelectValue /></SelectTrigger>` renders a Radix `role="combobox"` button with no `aria-label` or `aria-labelledby`, and `src/components/ui/select.tsx:11-23` adds none. Combobox does not take its name from content, so screen readers announce an unnamed combobox (WCAG 4.1.2, 1.3.1; axe `aria-input-field-name`). Every row also renders identical "Ban"/"Unban" buttons with no user context (2.4.6). `MemberActions` never receives the member's name.
**Fix:** pass `userName` (name or email) from `columns.tsx`, then:
```tsx
<SelectTrigger aria-label={`Role for ${userName}`} ...>
<button aria-label={`Ban ${userName}`} ...>Ban</button>
<button aria-label={`Unban ${userName}`} ...>Unban</button>
```

### WR-C06: Ban reason has no client limit, and the dialog closes before the server answers

**File:** `src/app/(dashboard)/dashboard/members/member-actions.tsx:139-150`; server limit at `src/lib/dashboard-actions.ts:67-70`, `src/lib/schemas.ts:7`
**Issue:** The server rejects reasons over `TEXT_LIMITS.banReason` (500) with FIELD_TOO_LONG. The `<Input id="ban-reason">` has no `maxLength` and no validation. `AlertDialogAction` is Radix `AlertDialogPrimitive.Action` (`alert-dialog.tsx:94-98`), which closes the dialog synchronously on click. So:
1. An over-long reason is only reported by a toast after the dialog has closed, with no field error and no focus return to the field.
2. `{loading ? "Banning..." : "Ban User"}` and `disabled={loading}` on the action (line 149) can never be seen.
**Fix:** add `maxLength={TEXT_LIMITS.banReason}` (import from `@/lib/schemas`). Make the dialog controlled (`open`/`onOpenChange`), call `e.preventDefault()` in the action's `onClick`, and close only when `result.ok`. The loading label then shows, and an error can be shown inside the dialog.

### WR-C07: Password requirement is not programmatically associated (reset) and missing entirely (signup)

**File:** `src/app/(auth)/reset/page.tsx:106-123`, `src/app/(auth)/signup/signup-form.tsx:216-232`
**Issue:**
- **Reset:** "At least 8 characters." is a bare `<p className="text-xs text-text-dim">` with no id. The Input gets no `aria-describedby` for it, so screen-reader users never hear the rule until they fail it. It also uses `text-dim` (3.22:1 on card) for an instruction rather than metadata, against the D-13 guidance.
- **Signup:** the same 8-character rule is enforced by `newPassword` (`schemas.ts:94-98`) but stated nowhere before the error (WCAG 3.3.2).
**Fix:**
```tsx
<Input ... aria-describedby={error ? undefined : "reset-password-hint"} error={error} />
{!error && (
  <p id="reset-password-hint" className="text-xs text-muted-foreground">
    At least {PASSWORD_MIN_LENGTH} characters.
  </p>
)}
```
Add the same hint and wiring to the signup password field.

### WR-C08: Success status regions are mounted together with their text, so announcements are unreliable

**File:** `src/app/(auth)/auth-alert.tsx:16-27`, used at `src/app/(auth)/login/page.tsx:116`; `src/app/(dashboard)/dashboard/members/invite-form.tsx:122-135`
**Issue:** `AuthAlert` success and the invite notice create a new `role="status"` element in the same render that supplies its message (`{alert && <AuthAlert .../>}`, `{notice && <p role="status">}`). Polite live regions are only reliably announced when content changes inside a region that already exists. NVDA/JAWS and some VoiceOver versions skip regions inserted with content.

Concrete case: on login, `ResendVerification` calls `onAlert(null)` and then `onAlert({ variant: "success" })` (`resend-verification.tsx:36,50`). The "link resent" confirmation therefore arrives in a brand-new status node and may never be spoken. For the invite form this is the only signal that the email was or was not sent; errors go to toasts, but success does not.
**Fix:** render a persistent, empty live container and swap only its text, e.g. `<div role="status" aria-live="polite">{alert?.variant === "success" && <SuccessBody/>}</div>`. Errors can keep `role="alert"`, which is announced on insertion.

### WR-C09: Input boundary contrast is 1.30:1 on card (WCAG 1.4.11), now on every auth field

**File:** `src/styles/globals.css:156-157` (`--border` / `--input: #eadfce`), consumed by `src/components/ui/input.tsx:42` and every Input in `login/page.tsx`, `signup-form.tsx`, `forgot/page.tsx`, `reset/page.tsx`, `invite-form.tsx`, `member-actions.tsx`
**Issue:** The migrated fields render `border-input` with `bg-transparent`. `#eadfce` against the `#fffdf8` card is 1.30:1, below the 3:1 that 1.4.11 requires for the visual boundary of a text input. The old raw inputs used the same `border-border` color, so this is inherited. It is not in the D-13 accepted-residual list, and the phase now routes every field through this one component, so a single class change would fix all of them.
**Fix:** without changing token values (D-13), give the Input a stronger boundary, e.g. `border-muted-foreground/60` (or a new semantic `--input-border` alias on an existing palette value). Get owner sign-off if a token change is preferred.

## Info

### IN-C01: Reset hardcodes the password minimum instead of the shared constant

**File:** `src/app/(auth)/reset/page.tsx:114,123`
**Issue:** `minLength={8}` and the "At least 8 characters." copy duplicate `PASSWORD_MIN_LENGTH` (`schemas.ts:82`). Changing the schema would leave the hint wrong.
**Fix:** import `PASSWORD_MIN_LENGTH` and use it in both places.

### IN-C02: Signup sends the untrimmed name; schema trims for validation only

**File:** `src/app/(auth)/signup/signup-form.tsx:119-126`, `src/lib/schemas.ts:107`
**Issue:** TanStack Form passes raw `state.values` to `onSubmit` (form-core `FormApi.js` `onSubmit({ value: this.state.values })`), not the zod output. `"  Bob  "` passes `.trim().min(1)` but is stored with its spaces. Email fields are unaffected because `type="email"` values are browser-sanitized, but `name` is `type="text"`. `schemas.test.ts` asserts that trimmed input passes, which hides this gap.
**Fix:** `const { name, password } = signupFormSchema.parse(value);` inside `onSubmit` (and the same pattern in the other auth forms, for consistency).

### IN-C03: Google sign-in leaves a stale "Sign in failed" message on screen

**File:** `src/app/(auth)/login/page.tsx:46-48`
**Issue:** `handleGoogleSignIn` clears `alert` and `unverifiedEmail` but not `error`. After a failed password attempt, a Google failure shows the Google alert while "Sign in failed" stays under the form. Signup's `handleGoogleSignUp` (lines 82-83) clears both.
**Fix:** add `setError("");` at the top of `handleGoogleSignIn`.

### IN-C04: forms-guard heuristics are easy to satisfy without meeting the rule

**File:** `src/__tests__/lib/forms-guard.test.ts:34-51`
**Issue:** The check is "file contains `<form` and the substring `useZodForm(`", so a file that calls `useZodForm` but wires a second raw form passes. The raw-control scan only matches `<input`, so raw `<textarea>` and `<select>` outside `components/ui` are not caught, even though the stated rule is that text fields go through the shared components.
**Fix:** extend the raw-element regex to `/<(input|textarea|select)[\s>]/` and count `<form` elements against `useZodForm(` calls per file.

### IN-C05: Comment contradicts behavior in altTextReviewFormSchema

**File:** `src/lib/schemas.ts:27-33`
**Issue:** The doc says "caption kept as typed", but `altCaptionField` applies `.trim()`, so the parsed caption is trimmed. Only the `null` transform is omitted.
**Fix:** reword to "caption not mapped to null" (or drop `.trim()` from the form variant if as-typed is intended).

---

_Reviewed: 2026-12-19T12:10:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
