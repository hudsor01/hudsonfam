---
phase: 49-accessibility-alt-text-monitoring-docs
fixed_at: 2026-12-19
review: 49-REVIEW.md
findings_in_scope: 47
fixed: 46
skipped: 1
status: all_fixed
---

# Phase 49 Review Fixes

Three gsd-code-fixer passes on phase/49-closeout-3 (A worker/infra, C auth/theme plus WR-B01, then B photos UI and actions), plus 390fe95 (deprecated `useStore` alias replaced by `useSelector` in the five TanStack forms). Skipped: IN-B06 (invite revocation was dead code removed by plan in 49-14; outstanding invites expire after 7 days; a Members-page revoke control is a future item).

After all fixes: typecheck and lint clean; full suite 131 files, 2207 tests passed.


## Phase 49 Group A: Code Review Fix Report

Branch `phase/49-closeout-3`, committed directly on it as instructed (no worktree). Every finding was checked against the code and was real. No push, no amend, explicit paths only.

Final gates: `bun run typecheck` clean, `bun run lint --max-warnings=0` clean, 12 affected test files pass (210 tests), and the full suite minus the live-DB test passes (129 files, 2168 tests, DATABASE_URL unset).

| ID | Status | Commit | Test |
|----|--------|--------|------|
| WR-A01 + IN-A09 | fixed (needs a human to check the logic) | dfc62c9 | `altCandidateWhere` block in alt-text-worker.test.ts |
| WR-A02 | fixed (needs a human to check the logic) | e46d02b | "infrastructure failures" block; isAlive test in alt-text-server.test.ts |
| WR-A03 + WR-A04 | fixed | 07724e4 | onSpawned, bounded SIGKILL wait and childHandle tests in alt-text-server.test.ts |
| WR-A05 | fixed | 86be4ba | "rolls back and regenerates the old client when prisma generate fails" |
| WR-A06 | fixed | d0e2d8b | "gives up on a stalled fetch..." (a real socket that never answers), "bounds the fetch by default", up-to-date run asserts empty output |
| WR-A07 | fixed | 0f63214 | paginate/creator, past-page-one, look-alike issue tests |
| IN-A01 | fixed | 8541cc2 | server-not-started summary and `altExitCode` tests |
| IN-A02 | fixed | 5dc0954 | logging test asserts there is no core summary; altRunReport `readyMs` |
| IN-A03 | fixed | fac033b | new alt-text-vlm-log.test.ts (rotation, mode 0600, planted symlink) |
| IN-A04 | fixed | dc36707 | "caps replies at or under the review form limits" |
| IN-A05 | fixed | a3f18c7 | zero-width/bidi, C1 and invisible-only reply tests |
| IN-A06 | fixed | 0cd92f9 | status, hydration-error, `isHydrationError` and main() wiring tests |
| IN-A07 | fixed | d33492a | checked by hand: the test run now prints 0 git warnings (it printed 10) |
| IN-A08 | fixed (docstring only) | 213cb28 | none; behavior unchanged, as decided |

## Notes per finding

- **WR-A01 / IN-A09:** `altCandidateWhere(now)` in `src/lib/alt-text-worker.ts` includes NOT_DELETED, not reviewed, and either queued or (never generated and `altAttemptedAt` null or `lte` the 6 h cutoff). The script uses it with `take: limit`, so the `* 4` over-fetch is gone. `listCandidates(limit, now)` now takes the clock from the core. `isCandidate` stays as the post-filter. A drop is logged as `candidate filter dropped N of M listed`, which can only happen if the query and the filter disagree. A test runs a small where-evaluator against `isCandidate` on the same fixtures.
- **WR-A02:** `startVisionServer` returns `VisionServer { readyMs, stop, isAlive }`. If a per-photo error arrives after the child exited, or carries a connection code (Node/undici `cause`/Bun fetch: ECONNREFUSED, ECONNRESET, ENOTFOUND, EAI_AGAIN, ENET*/EHOSTUNREACH, EPIPE, UND_ERR_*, ConnectionRefused/Closed, FailedToOpenSocket), the batch ends without `markAttempted` and the remaining photos count as failed. Log line: `run stopped at photo i/n: CODE`. TimeoutError, NoSuchKey, HTTP_5xx and UNPARSABLE still count as per-photo failures.
- **WR-A03 / WR-A04:** `startVisionServer` takes `onSpawned(stop)` and calls it right after spawn. The script sets `activeStop` there, so a signal during the model load stops the child. The new `childHandle()` in alt-text-server.ts listens for both `'exit'` and `'error'`. `stop()` now bounds the wait after SIGKILL by the grace period and logs `vlm exit not observed`.
- **WR-A05:** after the rollback, `prisma generate` runs again against the restored schema (`|| true`), mirroring the install branch. The fake bun gained a fail-once flag so the test can cover this.
- **WR-A06:** `git -c http.lowSpeedLimit=1000 -c "http.lowSpeedTime=$FETCH_STALL_SECONDS" fetch`. `FETCH_STALL_SECONDS` defaults to 30 and can be overridden with `ALT_FETCH_STALL_SECONDS` for tests, the same pattern as `ALT_SAFE_CHAIN`. Before writing the test I confirmed by hand that git aborts after 2 s against a listener that never answers. The worker clone's origin is HTTPS (49-21), so I added no SSH options: a `GIT_SSH_COMMAND` would override any `core.sshCommand` the owner has set. Curl's own connect timeout (about 300 s) still bounds a fetch whose TCP connect never completes. As decided, skip and rollback lines still log, and the up-to-date idle path logs nothing (now asserted).
- **WR-A07:** `github.paginate(issues.listForRepo, { state: "open", creator: "github-actions[bot]", per_page: 100 })`, then a client-side match on title plus `user.login === ISSUE_CREATOR`. There is no label filter, because the 403/422 fallback creates the issue without a label.
- **IN-A01:** `AltRunSummary.serverError` holds the code, `ms` is set on the early return, and `altExitCode(summary)` returns 1 when a photo failed or the server did not start. The script's header was updated to match.
- **IN-A02:** the core's `alt text: ...` line was removed. The CLI's `altRunReport` line is the only summary and now ends with `readyMs=N` when the server started.
- **IN-A03:** this adds a **new file**, `src/lib/alt-text-vlm-log.ts` (`openVlmLog(dir)`), so the fs logic can be tested outside the untestable script. It writes `vlm.log` and `vlm.previous.log` in `altWorkerLogDir(home)` = `~/Library/Logs/hudsonfam-alt-worker`. That helper is new in alt-text-launchd.ts, and render-alt-worker-plist.ts now uses it as its default. The file is opened `O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW` with mode 0600 after rotating the old one with rename. The plist renderer smoke run (`env -i ... bun --no-env-file`, scratchpad paths) prints the same log paths as before.
- **IN-A04:** `ALT_REPLY_MAX = Math.min(ALT_TEXT_MAX, 250)` and `CAPTION_REPLY_MAX = Math.min(ALT_CAPTION_MAX, 200)`, both exported. While I worked, Group B raised `ALT_CAPTION_MAX` to 1000, so the caption cap stays 200.
- **IN-A05:** this removes U+061C, U+200B–U+200F, U+202A–U+202E, U+2060–U+2069 and U+FEFF. It also widens the control class to C1 (U+007F–U+009F becomes a space).
- **IN-A06:** `evaluate` gains two checks, "page response was not 2xx" and "React reported a hydration error". `main()` records `page.goto`'s status and counts `pageerror` and console-error messages that match `isHydrationError`: dev text `/hydrat/i` or minified `#418/#423/#425`. React 19 prod reports recoverable hydration errors through `reportError` as "Minified React error #418", which `/hydrat/i` alone would miss (I checked this in `node_modules/next/dist/compiled/react-dom` and Next's `on-recoverable-error.js`). I updated the hydration.yml header comment to match. That is a Group A monitor file.
- **IN-A07:** the `git()` helper uses `stdio: ["ignore", "pipe", "pipe"]`.
- **IN-A08:** the docstring now says the test runs whenever DATABASE_URL is set (every local `bun run test`), skips in CI by design, and asserts `>= 1`. The live-DB behavior is kept as decided. I did not run it.

## Files touched outside the obvious Group A list

- `.github/workflows/hydration.yml`: header comment only (IN-A06).
- `src/lib/alt-text-vlm-log.ts` and `src/__tests__/lib/alt-text-vlm-log.test.ts`: new (IN-A03).

No Group B or Group C files were edited.

_Fixer: Claude (gsd-code-fixer), iteration 1_


## Phase 49: Code Review Fix Report (Group C + WR-B01)

**Fixed at:** 2026-12-19
**Source review:** .planning/phases/49-accessibility-alt-text-monitoring-docs/49-REVIEW.md
**Branch:** phase/49-closeout-3 (worked in place, as instructed; no worktree)
**Iteration:** 1

**Summary:**
- Findings in scope: 15 (WR-B01, WR-C01..WR-C09, IN-C01..IN-C05)
- Fixed: 15 (all checked against the code first; all were real)
- Skipped: 0

**Gates (final):** `bun run typecheck` clean. `bun run lint --max-warnings=0` clean. 42 affected test files, 705 tests pass: all of `src/__tests__/components`, plus schemas, alt-text-prompt, theme-tokens, theme-globals, no-raw-colors, no-gradients, forms-guard, docs-sync, no-constant-copies, dashboard-actions, photo-alt-actions, dashboard-collection-pages, and the photos-upload validation/limits tests. I did not run the full suite because neon-connection.test.ts hits the live DB (IN-A08).

## Contrast ratios (WCAG relative luminance, `:root` hex values; 10% tints blended in sRGB)

| Pairing | Ratio |
|---|---|
| `success` text on `bg-success/10` over background (old invite notice) | 3.89:1 (fails) |
| `success` text on `bg-success/10` over card | 4.17:1 (fails) |
| `foreground` on `bg-success/10` over background / card | 9.68:1 / 10.37:1 |
| `accent` text on background (old invite link) | 2.08:1 (fails) |
| `foreground` on background (new invite link) | 10.88:1 |
| `--input`/`--border` #eadfce on card / background / muted (old field edge) | 1.30 / 1.20 / 1.07 (fails 3:1) |
| `muted-foreground` #7a6a5a on card / background / muted (new `input-border`) | 5.12 / 4.75 / 4.24 |
| `foreground/30` on card (old Input `contrast-more` border) | 1.76:1 (fails) |
| `text-dim` on background (rejected candidate for the edge) | 2.99:1 |

## Fixed Issues

### WR-B01: Caption limit 200 in the review form vs 1000 at upload
**Commit:** 8dd1de6
**Files:** src/lib/alt-text-config.ts, src/lib/schemas.ts, src/__tests__/lib/schemas.test.ts, src/__tests__/lib/alt-text-prompt.test.ts, src/__tests__/components/alt-text-review.test.tsx
**Applied fix:** `ALT_CAPTION_MAX = 1000`, and `TEXT_LIMITS.caption` now points at `ALT_CAPTION_MAX`, so there is one source of truth. The review counter in alt-text-review.tsx now shows `/1000` without any edit to that file. Group A's `CAPTION_REPLY_MAX = Math.min(ALT_CAPTION_MAX, 200)` keeps model captions at 200.
**Tests:** a new test checks that the limits are equal and that a 1000-char caption passes upload, the review form and the review server schemas. The over-limit test now uses `ALT_CAPTION_MAX + 1`. The constant and copy assertions in alt-text-prompt.test.ts and the counter assertion in alt-text-review.test.tsx now expect 1000 (one line each).

### WR-C01: Client email check accepted addresses the server rejects
**Commit:** 7e6ff97
**Files:** src/lib/schemas.ts, src/app/(auth)/login/page.tsx, src/__tests__/lib/schemas.test.ts, src/__tests__/components/login-page.test.tsx
**Applied fix:** I confirmed with zod 4.6.7 that `a@b.c`, `josé@example.com`, `a..b@example.com` and `a@-x.com` passed the regex but fail `z.email()`, which Better Auth 1.7.30 runs at sign-in.mjs:318 and password.mjs:26. `authEmail` now uses `.trim().min(1, {abort}).pipe(z.email(AUTH_COPY.invalidEmail))`. `EMAIL_PATTERN` is removed; it had no non-test users. Login maps a server `INVALID_EMAIL` to a field error on Email (aria-invalid/aria-describedby, focus, cleared on change) instead of "Sign in failed".
**Tests:** table tests show the four addresses are rejected by both login and forgot schemas, and that valid ones pass. A login test covers the server INVALID_EMAIL field error and a client-side rejection of `a@b.c` with no request sent.

### WR-C02: Inline "Sign in failed" / "Sign up failed" not announced
**Commits:** d6f2a3a, plus test follow-up f8473dd
**Files:** login/page.tsx, signup/signup-form.tsx, login-page.test.tsx, signup-form.test.tsx, auth-errors.test.tsx
**Applied fix:** both messages now render through `AuthAlert` (`role="alert"`, the UI-SPEC form-level error pattern), in the same place as before.
**Tests:** login and signup assert `role="alert"` with the copy. My first WR-C02 commit left three auth-errors.test.tsx tests failing, because they asserted *no* alert for the neutral failure. f8473dd updates them to assert exactly one alert containing only the neutral copy. I committed it separately because I don't amend.

### WR-C03: Invite success notice used success-on-tint text (3.89:1)
**Commit:** cb9d6c6
**Files:** members/invite-form.tsx, theme-tokens.test.ts, member-actions.test.tsx
**Applied fix:** the notice text is `text-foreground` (9.68:1) and a `CircleCheck` icon (`text-success`, aria-hidden) carries the color. This is the same pattern as AuthAlert.
**Tests:** theme-tokens.test.ts adds a `tint()` helper and asserts `foreground` on `bg-success/10` over background and card is ≥ 4.5:1. member-actions.test asserts the notice has text-foreground and not text-success, and that the icon has text-success, like the AuthAlert test.

### WR-C04: Invite link text was text-accent on background (2.08:1)
**Commit:** affb028
**Files:** members/invite-form.tsx, theme-tokens.test.ts, member-actions.test.tsx
**Applied fix:** the `<code>` link is now `text-foreground font-mono` (10.88:1). The accent stays on the border only.
**Tests:** a contrast assertion for foreground on background, and a class assertion on the link (text-foreground, not text-accent).

### WR-C05: Role Select unnamed; Ban/Unban indistinguishable
**Commit:** 4e27290
**Files:** members/member-actions.tsx, members/columns.tsx, member-actions.test.tsx
**Applied fix:** `MemberActions` takes a new `userName` prop, which columns.tsx passes as `name?.trim() || email`. The trigger gets `aria-label="Role for {userName}"` and the buttons get `aria-label="Ban {userName}"` / `"Unban {userName}"`. The visible text stays first, so WCAG 2.5.3 (label in name) holds.
**Tests:** the Select mock now forwards aria-label as a combobox. New tests check the combobox and button names for both a name and an email fallback, and the existing queries use the new names.

### WR-C06: Ban reason had no client limit; dialog closed before the server answered
**Commit:** e3c1f24
**Files:** members/member-actions.tsx, member-actions.test.tsx
**Applied fix:**
- The reason input has `maxLength={TEXT_LIMITS.banReason}`.
- The dialog is controlled (`open`/`onOpenChange`). The action's onClick calls `e.preventDefault()`, which Radix `composeEventHandlers` honors, and it closes only on `result.ok`. Closing is blocked while a request is in flight.
- "Banning..." now shows, with `aria-disabled` rather than `disabled` so the focused button keeps focus (the same class of bug as WR-B03).
- Ban failures render inside the dialog as a `role="alert"` destructive alert instead of a toast. The modal sets aria-hidden on siblings, so a toast would not be announced while the dialog is open. Success still toasts after the dialog closes. Unban and role changes still toast.
**Tests:** the maxlength attribute; the dialog staying open with "Banning..." and aria-disabled until the request resolves, then closing with the success toast; and in-dialog alert copy for OWNER_ACCOUNT_LOCKED and the thrown-error fallback. These two tests used to assert toasts.

### WR-C07 + IN-C01: Password rule not associated (reset) and missing (signup); hardcoded 8
**Commit:** 899e55f
**Files:** reset/page.tsx, signup/signup-form.tsx, reset-page.test.tsx, signup-form.test.tsx
**Applied fix:**
- Both password fields show `At least {PASSWORD_MIN_LENGTH} characters.` in `text-muted-foreground` (it was text-dim, 3.22:1), with ids `reset-password-hint` / `signup-password-hint`.
- The hint is wired through `aria-describedby` while no error is shown. When an error appears, describedby points at the error.
- Reset uses `PASSWORD_MIN_LENGTH` for `minLength`.
**Tests:** hint id, class (muted-foreground, not text-dim) and describedby on both forms, and the switch to the error id on failure.

### WR-C08: Success status regions mounted together with their text
**Commit:** e456e9c
**Files:** (auth)/auth-alert.tsx, login/page.tsx, verify/page.tsx, members/invite-form.tsx, auth-alert.test.tsx, verify-page.test.tsx, member-actions.test.tsx
**Applied fix:**
- New `AuthAlerts({ alert })` keeps an empty `role="status" aria-live="polite" aria-atomic="true"` region mounted and renders the success box inside it. Errors render as `AuthAlert` (`role="alert"`).
- `AuthAlert` is now error-only (no `variant` prop), so a success notice can't be inserted as a new region again. Login and verify use `AuthAlerts`; verify's wrapper is always mounted.
- The invite notice renders inside an always-mounted status region.
**Tests:**
- auth-alert.test checks the empty region on null, success inside the region, and the foreground/icon contrast classes. It also checks that switching null, then success, then error keeps the *same* status node.
- verify-page checks that the region exists and is empty before resend and that the same node then holds the text. The cooldown test's selector is narrowed to the resend control's own sr-only region.
- member-actions checks that the invite region exists, empty, before submit and keeps its node identity. The other invite status assertions use waitFor.

### WR-C09: Input boundary contrast 1.30:1 (WCAG 1.4.11)
**Commit:** 9d0cc1f
**Files:** src/styles/globals.css, ui/input.tsx, ui/textarea.tsx, ui/select.tsx, ui/checkbox.tsx, ui/radio-group.tsx, theme-globals.test.ts, ui.test.tsx
**Applied fix:**
- Added the alias `--color-input-border: var(--muted-foreground)` to the `@theme inline` block, next to `--color-input`, with the ratios in a comment. No token value changed (D-13).
- Input, Textarea, SelectTrigger (it was `border-border`, the same #eadfce), Checkbox and RadioGroupItem now use `border-input-border`. SelectContent's popover border is unchanged because it is not a control edge.
- Input's `contrast-more:border-foreground/30` (1.76:1, lower than the new default) is now `contrast-more:border-foreground`.
- theme-tokens.ts is unchanged. It only mirrors literal hex values for Satori/SVG, and the alias isn't used there.
**Tests:**
- theme-globals.test compiles `border-input-border` with the real Tailwind compiler and asserts `border-color: var(--muted-foreground)`.
- It asserts muted-foreground is ≥ 3:1 on card, background and muted.
- A per-component guard asserts each control uses `border-input-border` and not `border-input` / `border-border`. I checked it fails when textarea is reverted.
- ui.test asserts the Input classes.

### IN-C02: Signup sent the untrimmed name
**Commit:** bdcc763
**Files:** signup-form.tsx, login/page.tsx, forgot/page.tsx, reset/page.tsx, signup-form.test.tsx, login-page.test.tsx, forgot-page.test.tsx
**Applied fix:** each auth form's `onSubmit` destructures from `<schema>.parse(value)`, so it submits the zod output (trimmed) rather than raw TanStack values. onSubmit only runs when the values are valid, so the parse never throws.
**Tests:** signup sends `"Bob Hudson"` for `"  Bob Hudson  "`. Login and forgot send the trimmed email.

### IN-C03: Google sign-in left a stale "Sign in failed"
**Commit:** 5014e03
**Files:** login/page.tsx, login-page.test.tsx
**Applied fix:** `setError("")` at the top of `handleGoogleSignIn`.
**Tests:** a failed password attempt followed by a failed Google attempt leaves only the Google alert and no "Sign in failed".

### IN-C04: forms-guard heuristics easy to satisfy
**Commit:** 7b1f942
**Files:** src/__tests__/lib/forms-guard.test.ts, photos/albums/collection-form.tsx, collection-form.test.tsx
**Applied fix:** the guard counts `<form[\s>]` elements (so `<form.Field>` doesn't count) and requires at least as many `useZodForm(` calls in each file. The raw-control scan is now `/<(input|textarea|select)[\s>]/`, and the upload-form exemption still applies only to `type="file"` inputs.
- The tighter guard found a real offender: the collection form's raw description `<textarea>`, which had the 1.30:1 `border-border` edge and a `text-dim` placeholder.
- It now uses the shared `Textarea`, with `resize-y` kept and `border-destructive` on error. Its existing error, describedby and focus wiring is unchanged.
- I fixed this in the same commit, because an allow-list entry would just suppress the guard.
**Tests:** the guard itself, plus a collection-form test that Description is the shared Textarea (`data-slot="textarea"`, `border-input-border`).

### IN-C05: Comment contradicted behavior in altTextReviewFormSchema
**Commit:** afd65f9
**Files:** src/lib/schemas.ts, src/__tests__/lib/schemas.test.ts
**Applied fix:** the doc now reads "caption trimmed but not mapped to null (empty stays "")".
**Tests:** the form-schema test is renamed and now asserts that `"  Rex  "` parses to `"Rex"` and that `""` stays `""`.

## Notes for the orchestrator

- **Shared files with other groups:**
  - I changed one line in alt-text-review.test.tsx (Group B's file): the counter assertion `9/200` → `9/1000` that WR-B01 requires.
  - I changed two assertions in alt-text-prompt.test.ts (Group A's file).
  - Both were committed in 8dd1de6, before the other fixers touched those files. I didn't touch alt-text-review.tsx.
- **Behavior change:** WR-C06 moves ban errors from a toast into the open dialog (role="alert"). Unban and role-change errors still toast.
- **API change:** AuthAlert lost its `variant` prop; use `AuthAlerts` for success. All call sites are updated.
- **CLAUDE.md:** not edited or staged. The color-system section could list `input-border` under Custom tokens if the owner wants it there; it's a local, untracked file.
- **Commits:** 14 for this group. The WR-B01 fix and the WR-C02 test follow-up use the same message format with the required trailer lines. Nothing was pushed or amended, and CLAUDE.md was never staged.

---

_Fixed: 2026-12-19_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_


## Phase 49 (Group B): Code Review Fix Report

**Fixed at:** 2026-12-19T18:37:53Z
**Source review:** .planning/phases/49-accessibility-alt-text-monitoring-docs/49-REVIEW.md (Group B)
**Branch:** phase/49-closeout-3 (worked directly on the branch in the main checkout, as instructed; no worktree)
**Iteration:** 1

**Summary:**
- Findings in scope: 15 (CR-B01, WR-B02..WR-B08, IN-B01..IN-B05, IN-B07, IN-B08)
- Fixed: 15 (14 commits; WR-B02 and IN-B01 share one)
- Out of scope: WR-B01 (already fixed in 8dd1de6), IN-B06 (deferred by decision)

**Final checks:** `bun run typecheck` clean, `bun run lint --max-warnings=0` clean. Full Vitest suite run with no env file loaded (`env -i PATH HOME bun --no-env-file x vitest run`, so no DB-backed test could run): 131 files, 2207 tests passed.

## Fixed Issues

### CR-B01: Review dialog silently replaces or erases an owner-written caption
**Status:** fixed: requires human verification (logic)
**Commit:** 0eca1d5
**Files:** `src/app/(dashboard)/dashboard/photos/alt-text-review.tsx`, `src/lib/alt-text-config.ts`, `src/__tests__/components/alt-text-review.test.tsx`
**Applied fix:** The caption field shows `Photo.caption` when one exists; the AI `captionSuggestion` prefills it only when there is no caption. A differing suggestion appears below the field ("Suggested caption" text plus a "Use suggestion" outline button; it is in the field's `aria-describedby`). Reject clears the alt text and resets the caption to the saved caption, which is "" only when there was none. An untouched Accept submits the existing caption. `captionSuggestion` stays dashboard-only.
**Tests added:** existing caption shown and suggestion offered; Accept keeps "Mom's 60th"; Reject keeps it and Save sends it; "Use suggestion" fills the field, moves focus and submits the suggestion; no offer when the suggestion equals the caption.
**UI-SPEC deviation:** Surface 2 says Reject "Clears BOTH fields". It now clears both only when the caption field held the AI caption. An owner-written caption is kept.

### WR-B02 + IN-B01: Queued precedence over a suggestion; badge and filter disagree on blank alt
**Status:** fixed: requires human verification (logic)
**Commit:** ee17d77
**Files:** `src/lib/alt-text-state.ts`, `src/lib/photo-alt-actions.ts`, `alt-text-review.tsx`, tests `alt-text-state.test.ts`, `alt-text-review.test.tsx`, `dashboard-photos-page.test.tsx`
**Applied fix:** Precedence is now reviewed, then review (suggestion present, even if re-queued), then queued, then missing. The where clauses are review `{altReviewedAt:null, altText:{not:null}}`, queued `{altReviewedAt:null, altText:null, altRequestedAt:{not:null}}` and missing `{altReviewedAt:null, altText:null, altRequestedAt:null}`, which is UI-SPEC:134. `AltReviewPhoto` gains `requested`, which drives the dialog's queued status line. Queue missing now uses `altFilterWhere("missing")`. IN-B01: both helpers treat a suggestion as `altText !== null`. Both writers (`altTextReviewSchema` and the worker's `altResponseSchema`) already store only trimmed, non-empty text, and existing tests pin that, so null is the one "no suggestion" value. The header comment records this.
**Tests added:** a re-queued suggestion stays `review`; a check over every combination that each row matches exactly the filter for its badge state; `requested` stays separate from state; the dialog keeps the "Review alt text" title, Accept and the queued status for a re-queued suggestion.

### IN-B02: retryAltText clears altReviewedAt on a reviewed photo
**Status:** fixed
**Commit:** 399b131
**Files:** `src/lib/photo-alt-actions.ts`, `src/__tests__/lib/photo-alt-actions.test.ts`
**Applied fix:** The write is guarded on `altReviewedAt: null` and no longer clears it. When nothing matches, a lookup returns `INVALID_INPUT` for a live reviewed photo and `NOT_FOUND` otherwise. The order requireRole, then safeParse, then ActionResult is unchanged, and only the dashboard path is revalidated.
**Tests added:** a reviewed photo gets INVALID_INPUT with no revalidation; a missing or trashed photo gets NOT_FOUND; the queue write never contains `altReviewedAt`.

### WR-B07: Reviewed alt text cannot be corrected from the UI
**Status:** fixed
**Commit:** 76ea2a6
**Files:** `alt-text-review.tsx`, `alt-text-config.ts`, `alt-text-review.test.tsx`
**Applied fix:** Reviewed photos show a low-emphasis text button "Edit alt text" (`h-6`, `text-muted-foreground`, underline on hover, ring on focus; aria-label "Edit alt text for {name}"). It opens the same dialog titled "Edit alt text", prefilled with the reviewed alt and caption. The footer has only Cancel and Save changes: no Reject, and no Try again, which the server now refuses (IN-B02). The failure and queued notices are hidden. Saving uses `reviewAltText` (updateTag and revalidation unchanged), and focus returns to the control.
**Tests added:** the control's look and name; the dialog's title, prefill, buttons and absent notices; saving and focus return.
**UI-SPEC deviation:** Surface 1 says "Reviewed: no badge". There is still no badge; the new control is a separate low-emphasis text button.

### IN-B03: cn() used to build aria-describedby id lists
**Status:** fixed
**Commit:** 6fbe8d4
**Files:** `alt-text-review.tsx`, `alt-text-review.test.tsx`
**Applied fix:** A local `idList()` function (filter(Boolean).join(" ")) replaces `cn()` for the alt and caption `aria-describedby`.
**Tests added:** the exact id lists with and without an error.

### WR-B05: Queue missing loses keyboard focus after a successful queue
**Status:** fixed
**Commit:** 648cbda
**Files:** `src/app/(dashboard)/dashboard/photos/queue-missing-button.tsx`, `src/__tests__/components/queue-missing-button.test.tsx`
**Applied fix:** The button is now one stable tree in every state: TooltipProvider, then a controlled Tooltip (`open={empty && tipOpen}`), then the Button, with the sr-only status region always mounted. Empty and pending states use `aria-disabled` and a no-op click, never `disabled`, so the focused button is neither unmounted nor disabled.
**Tests added:** focus stays on the same button node through pending and a rerender with `count={0}`; the tooltip never shows while there is work; a click while pending does nothing.
**UI-SPEC deviation:** Surface 1 says the pending button is `disabled`. It is now `aria-disabled` plus `aria-busy` with the same dimmed look, because a real `disabled` drops focus and 49-13 requires focus to stay.

### WR-B03: Lightbox Prev/Next become disabled while focused
**Status:** fixed
**Commit:** fb6885b
**Files:** `src/components/public/lightbox.tsx`, `src/__tests__/components/lightbox.test.tsx`
**Applied fix:** The ends use `aria-disabled` (styled `aria-disabled:opacity-50 cursor-default hover:bg-transparent`) instead of `disabled`, and `goPrev` and `goNext` already do nothing at the ends. Focus never falls to `<body>`, so the arrow keys and the focus trap keep working. There is still no wrap-around.
**Tests added:** focus Next, click to the last photo: focus is still on Next inside the dialog, another click does nothing, and ArrowLeft still navigates. The end-state test now asserts aria-disabled and that `disabled` is not set.

### WR-B04: Closing the lightbox flashes the first photo
**Status:** fixed
**Commit:** b63cedd
**Files:** `src/components/public/album-photo-grid.tsx`, `album-photo-grid.test.tsx`, `lightbox.test.tsx`
**Applied fix:** Separate `lightboxOpen` and `lightboxIndex` state; closing leaves the index alone.
**Tests added:** a recorded-props lightbox mock shows the index stays 1 after `onOpenChange(false)`. The "no dialog until activated" check moved to lightbox.test.tsx so it still runs against the real dialog.

### IN-B07: Lightbox no longer closes on a backdrop click
**Status:** fixed
**Commit:** 13fad68
**Files:** `lightbox.tsx`, `lightbox.test.tsx`
**Applied fix:** `onClick` on DialogContent closes when the target is the scrim itself or the empty stage wrapper around the image. Clicks on the image, the counter and the controls do not close it. Focus returns to the opener as before.
**Tests added:** a backdrop click closes and returns focus; clicks on the image, counter and Next do not close.

### WR-B06: Album thumbnail aria-label overrides the image alt
**Status:** fixed
**Commit:** e44530b
**Files:** `album-photo-grid.tsx`, `album-photo-grid.test.tsx`, `lightbox.test.tsx`
**Applied fix:** The aria-label is removed. An sr-only `Photo {i} of {n}:` comes before the `<Image alt>`, so the name from content is "Photo 2 of 3: Two kids at the lake" (or the generic fallback). Putting the position first avoids the stray space before a trailing comma that accessible-name computation adds.
**Tests added:** names include the alt and the position, and no thumbnail has an aria-label.
**UI-SPEC deviation:** Surface 3 line 209 mandated `aria-label="View photo {i} of {n}"`. That label is replaced as decided.

### WR-B08: Homepage preview link name is nine concatenated alts
**Status:** fixed
**Commit:** 938b288
**Files:** `src/components/public/photo-grid-preview.tsx`, new `src/__tests__/components/photo-grid-preview.test.tsx`
**Applied fix:** The link gets `aria-label="View all photos"`, matching the section header's own link to /photos. The images keep their alts, and PublicPhoto stays `{id, alt}`.
**Tests added:** a new test file (there was none for this component): the link name and href, and the image alts with the fallback.

### IN-B04: Dashboard alt sources inconsistent; ignore altText
**Status:** fixed
**Commit:** 106f829
**Files:** `photo-library-picker.tsx`, `src/components/dashboard/sortable-photo-grid.tsx`, memorial/media, photos/featured and photos/albums/[id] `page.tsx`, plus tests (`sortable-photo-grid`, `photo-library-picker`, `dashboard-collection-pages`)
**Applied fix:** The pickers and the sortable grid receive `altText` (selected in the library queries and mapped from `cp.photo.altText`) and use `altText || caption || "Photo"`. The title (a file name) is no longer an alt, and `||` means an empty string never produces `alt=""`. The sortable resync key includes altText.
**Tests added:** alt precedence and the empty-string fallback in both components; page wiring passes altText to the grid and the picker and selects `altText: true`.

### IN-B08: Picker aria-label uses `??` and can produce "Add "
**Status:** fixed
**Commit:** 54aa6ec
**Files:** `photo-library-picker.tsx`, `photo-library-picker.test.tsx`
**Applied fix:** One `nameOf()` with `||` feeds both the visible label and the aria-label.
**Tests added:** an empty title falls back to the caption, then to "photo", and the name "Add " never appears.

### IN-B05: Untitled photos get identical accessible names
**Status:** fixed
**Commit:** 78cac2f
**Files:** `src/lib/utils.ts` (new `photoLabel`), `photos/page.tsx`, `sortable-photo-grid.tsx`, tests (`utils-cn`, `sortable-photo-grid`, `dashboard-photos-page`)
**Applied fix:** `photoLabel([candidates], position)` returns the first non-blank candidate, cut at a word boundary near 40 characters with "…", else `photo {position}`. The Photos page uses `[title, altText]` with the position counted across pages, for the badge, Edit and actions names. The sortable grid uses `[altText, caption]` for "Remove {label}", and also for the drag handle "Drag {label} to reorder", which had the same identical-name defect.
**Tests added:** photoLabel unit tests; distinct remove and handle names; page names by alt or position, including the cross-page position.

## Out of scope / not fixed

### WR-B01: Caption limit mismatch
**Status:** already fixed in 8dd1de6 (ALT_CAPTION_MAX = 1000); not touched.

### IN-B06: Removing deleteInvite leaves no revocation path
**Status:** deferred (skip by decision). Invite revocation was dead code removed by plan 49-14. Outstanding invites expire after 7 days; a Members-page revocation control is a future item if wanted.

## Notes
- I worked directly on `phase/49-closeout-3` in the main checkout, as instructed ("stay on it"), not in an isolated worktree. A worktree also lacks node_modules and the generated Prisma client, so tests could not run there.
- UI-SPEC deviations are recorded under CR-B01, WR-B05, WR-B06 and WR-B07. UI-SPEC.md itself was not edited.
- CLAUDE.md was not touched or staged. Nothing was pushed and nothing touched production.

---

_Fixed: 2026-12-19T18:37:53Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
