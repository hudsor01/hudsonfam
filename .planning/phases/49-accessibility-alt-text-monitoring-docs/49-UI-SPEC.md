---
phase: 49
slug: accessibility-alt-text-monitoring-docs
status: approved
reviewed_at: 2026-12-18
shadcn_initialized: true
preset: none (existing new-york / radix / zinc base; every color overridden in globals.css)
created: 2026-12-18
---

# Phase 49 — UI Design Contract

> Visual and interaction contract for: the alt-text review flow on the Photos dashboard (badge, filter, Queue missing, review dialog; generation runs in a worker on the owner's Mac, so these controls only queue photos and the UI says so), the public lightbox rebuilt as a Radix dialog, keyboard-visible photo actions, labeled/migrated auth and invite forms, token-only toasts and favicon, and the copy for the hydration-monitor alert issue. Pre-populated from 49-CONTEXT.md (D-01..D-12 and Claude's Discretion) and 47-UI-SPEC.md (spacing, type, color and dashboard conventions are reused as-is). No new design tokens, no new shadcn components, no new dependencies for UI. Nothing was asked of the user; open points are decided in favor of existing patterns and marked "default".

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn (`components.json` present; style new-york, base radix, Tailwind v4) |
| Preset | not applicable (tokens live in `src/styles/globals.css`) |
| Component library | radix (via shadcn) |
| Icon library | lucide-react (`Sparkles`, `Clock`, `RotateCcw`, `X`, `ChevronLeft`, `ChevronRight`, `Check`) |
| Font | Headings `font-serif` (Georgia); body `font-sans` (system-ui), from `globals.css` |

Components reused (all installed; none added, none removed): `dialog`, `badge`, `button`, `card`, `input`, `textarea`, `label`, `sonner`, `dropdown-menu`, `tooltip`, `alert-dialog` (unchanged), plus `src/lib/form-utils.tsx` field helpers.

Additive primitive changes (integrate, never remove):
1. `src/components/ui/dialog.tsx`: the close button's `sr-only` text stays `Close`. The lightbox passes its own `DialogContent` classes (full-screen, `bg-overlay`) and hides the default close in favor of its own, so the primitive needs no variant. If the primitive lacks a `showCloseButton={false}` prop, add it (default true; additive).
2. `src/components/ui/textarea.tsx` (if absent, add via the project's existing field pattern, not `npx shadcn add`): same `error` / `aria-invalid` / `aria-describedby` contract as `Input` (47-UI-SPEC primitive change 3).

---

## Spacing Scale

Same scale as Phase 47 (multiples of 4):

| Token | Value | Usage in this phase |
|-------|-------|---------------------|
| xs | 4px | Badge-to-label gap, filter pill gap (`gap-1`), counter/helper text margin |
| sm | 8px | Dialog footer button gap, label-to-field gap (`space-y-2`), pill row gap |
| md | 16px | Dialog field stack (`space-y-4`), lightbox control inset, auth label-to-next-field |
| lg | 24px | Dialog padding (primitive `p-6`), filter row to grid (`mb-6`), action row top margin |
| xl | 32px | Grid to pagination (`mt-8`, unchanged) |
| 2xl | 48px | not used |
| 3xl | 64px | not used |

Exceptions:
- 12px: photo grid gap `gap-3` (inherited), review-dialog preview-to-fields gap `gap-3`.
- 44px: public lightbox controls (close, previous, next) are `size-11` (44px) touch targets (public site, mobile-first). Dashboard controls stay 32px (`size-8` / `size="sm"`), consistent with 47-UI-SPEC and above the WCAG 2.2 24px minimum.
- 10px: inherited `px-2.5` on `size="sm"` icon buttons from the button primitive; not authored here. Icon buttons with text set `gap-2` explicitly.

---

## Typography

Reuses the Phase 47 roles. Exactly 4 sizes, 2 authored weights.

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body (`text-sm`: buttons, inputs, textareas, helper text, toasts, auth labels) | 14px | 400 (buttons 500 via primitive; labels 500 via `Label` primitive) | 20px (1.43) |
| Label / meta (`text-xs`: badges, filter pill counts, character counter, field errors, lightbox counter) | 12px | 400 (badge 500 via primitive) | 16px (1.33) |
| Heading (`DialogTitle`, `text-lg`) | 18px | 600 (inherited from the Dialog primitive, not introduced here) | 28px (1.56) |
| Display (`SectionHeader` h1, `text-3xl font-serif`, unchanged) | 30px | 400 | 36px (1.2) |

Authored weights: 400 and 500. The 600 on dialog titles is inherited from the primitive; no new markup sets `font-semibold`.

---

## Color

Source of truth `src/styles/globals.css`. Tokens only in `.tsx` (no raw Tailwind color names, no gradients, no hex or rgb; the extended color guard test enforces hex/rgb too).

| Role | Token / Value | Usage |
|------|---------------|-------|
| Dominant (60%) | `background` #faf4ea | Page surface |
| Secondary (30%) | `card` #fffdf8, `border` #eadfce, `muted` / `secondary` #f0e7d6 | Photo cards, dialog surface, filter pills (inactive), review badge, textarea/input surfaces |
| Accent (10%) | `primary` #c0673f, `ring` #c0673f | See reserved list |
| Destructive | `destructive` #b23a2e | Errors and the "No alt text" badge only (see list) |
| Scrim | `overlay` #281e16, `overlay-foreground` #fff7ec | Lightbox backdrop and its text/controls (existing tokens) |
| Success | `success` #5e7a52 | Success alerts and success-toast text only |

Accent (`primary`) reserved for (this phase, exhaustive):
- the review dialog's confirm button (`Accept` / `Save changes`)
- the auth forms' existing submit buttons (unchanged variant)
- the invite form's existing submit button (unchanged)
- focus rings (`ring`) on every control, including `:focus-visible` on photo actions and lightbox controls

Never accent: the "Review alt text" and "Queued" badges, filter pills, Queue missing, Reject, Try again, lightbox controls.

Destructive reserved for (exhaustive):
- the `No alt text` badge (`Badge variant="destructive"`, existing from Phase 47)
- field errors (`text-destructive`) in the review dialog, auth forms and invite form
- the AI-failure alert and form-level error alerts (`bg-destructive/10 border border-destructive/25 text-destructive`)
- error toast text (existing `--error-text`)

Not destructive: `Reject` is an outline button with normal text (it discards a suggestion, not data; nothing is lost that cannot be regenerated with Try again).

Contrast rules: new information-bearing text uses `foreground`, `muted-foreground` (5.12:1 on card, 4.75:1 on background; never on `bg-muted`, 4.24:1) or `destructive` (5.8:1). Not used for new text: `text-dim`, `warning`, `primary` as text. Success text (`success` on `popover`/`card`) must be verified at 4.5:1 in the token test added with the sonner/icon work; if it measures below 4.5:1, success toasts keep `popover-foreground` text and show the success color only on the icon. Inherited brand constraint (primary-foreground on primary about 3.9:1) is noted, not changed in this phase; large-text/bold use only, and the Accept button label is 14px/500, so it is recorded as a known residual in the audit notes rather than silently ignored.

Toasts (QUAL-04): `src/components/ui/sonner.tsx` stays `theme="light"` and maps every `--normal/-success/-error` variable to light-theme tokens (`--popover`, `--popover-foreground`, `--border`, `--success`, `--destructive`). No `dark:` utilities, no `useTheme`, no hard-coded color. Add a test asserting the file contains only `var(--...)` references and no `next-themes` import.

Favicon (QUAL-04): `src/app/icon.tsx` imports `PRIMARY` and `PRIMARY_FOREGROUND` from a new `src/lib/theme-tokens.ts` (no `server-only`, so tests and Satori can import it). A Vitest test parses `globals.css` `:root` and asserts `--primary` and `--primary-foreground` equal the module values. The placeholder SVG hex values become the same module constants (or `currentColor`-free token values from it).

---

## Surface 1 — Photos dashboard: review badge, filter, Queue missing

**Files:** `src/app/(dashboard)/dashboard/photos/page.tsx`, `photo-actions.tsx`, new `alt-text-review.tsx` (client), server actions in `src/lib/photo-alt-actions.ts`.

**Focal anchor:** the photo thumbnails stay the dominant element, as in 47-UI-SPEC. The filter row and badges are secondary, and the badge is the only new element on a card.

**Photo card changes (inside existing card markup):**
- Footer (`p-2`) keeps the album label (`text-xs text-muted-foreground truncate`). Below it (`mt-1`), when the photo needs attention, render ONE badge-styled `<button type="button">` that opens the review dialog (a real button, so it is Tab-reachable and Enter/Space activated):
  - Suggestion present and not yet reviewed: badge-styled with explicit classes `bg-secondary text-secondary-foreground border border-border` (`src/components/ui/badge.tsx` has no `secondary` variant; style the `<button>` with these classes, do not assume a variant), `Sparkles` icon (aria-hidden), label `Review alt text`. This stays the badge even when a fresh suggestion has been queued via Try again (the existing suggestion is still there to review).
  - Queued (no suggestion yet, no reviewed alt, and a suggestion has been requested so the worker will pick it up): badge-styled with explicit classes `bg-card text-muted-foreground border border-dashed border-border`, `Clock` icon (`muted-foreground` on `card` is 5.12:1; not `bg-muted`, where it is 4.24:1) (lucide, aria-hidden; add to the icon list), label `Queued`. The dashed border and Clock icon, not color alone, distinguish it from the solid `Review alt text` and destructive `No alt text` badges. It is still a button that opens the dialog, so a reviewer can write their own text without waiting.
  - No suggestion, not queued (never requested, or the worker recorded a failure if the schema stores one): `Badge variant="destructive"`, label `No alt text`. A worker failure is not a separate badge; it uses this state, and the dialog shows the failure alert (Surface 2).
  - Reviewed: no badge.
- Accessible name for each badge button includes the photo: `aria-label="Review alt text for {name}"` / `aria-label="Queued: add alt text for {name}"` / `aria-label="Add alt text for {name}"` where `name = photo.title || "photo"`. Visible text is a prefix of the label (WCAG 2.5.3).
- Thumbnail `alt`: `photo.altText || photo.title || "Photo"` (dashboard only; owner/members already see titles here).
- Button hit area: minimum 24px tall (`h-6 px-2`), per 47 convention.

**Photo actions keyboard visibility (QUAL-06):** the wrapper around `PhotoActions` changes from `opacity-0 group-hover:opacity-100` to:
`opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:opacity-100`
- Tab into the card focuses the menu trigger, which makes the wrapper visible via `focus-within`. The trigger shows the primitive focus ring (`focus-visible:ring-ring`).
- While the dropdown is open the trigger stays visible (`data-state=open`). On touch devices (`hover: none`) it is always visible.
- Trigger accessible name stays/gets `aria-label="Actions for {name}"`.
- A test renders the card, focuses the trigger and asserts the wrapper classes include `group-focus-within:opacity-100`; no hover-only visibility remains on any `PhotoActions` wrapper.

**Filter row** (new, server-rendered, above the grid; `flex flex-wrap items-center gap-2 mb-6`):
- Four link pills driven by `?alt=` (`all` default, `review`, `queued`, `missing`), preserving no other params except resetting `page`. Pills are `Link`s with `aria-current="page"` on the active one inside `<nav aria-label="Filter photos by alt text">`.
- Inactive pill: `text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-3 py-1.5` (same recipe as the Photos action-row links). Active pill: same plus `bg-secondary text-foreground border-ring` (not accent fill).
- Labels: `All photos`, `Needs review ({n})`, `Queued ({n})`, `No alt text ({n})`. The groups do not overlap: `queued` is photos with no suggestion, no reviewed alt and a pending request; `missing` is photos with no suggestion, no reviewed alt and no pending request. Counts come from server queries (published, not trashed). Counts of 0 still render the pill.
- Pagination base path carries the filter (`?alt=review&page=2`); page 1 omits `page`.
- Filtered empty state (Card `padding="lg" className="text-center"`): `review`: heading `Nothing to review.` body `Every suggestion has been handled.`; `queued`: heading `Nothing is queued.` body `No photos are waiting for the worker.`; `missing`: heading `Every photo has alt text.` body `Nothing is missing right now.`; all with `Button variant="outline" size="sm" asChild` → `Show all photos`.

**Queue missing** (client button in the existing action row, visible to owner and admin only, same roles that can review per D-07):
- `Button variant="outline" size="sm" className="gap-2"` with `Sparkles` icon, label `Queue missing`. Placed after Trash and before `Upload Photos`.
- Behavior: marks every live photo that has no suggestion and no reviewed alt text as queued, and returns at once. It never calls the model (Vercel cannot). Suggestions are written later by the worker on the owner's Mac. No batches, no waiting.
- Confirmation: none (non-destructive, idempotent; photos already queued, suggested or reviewed are untouched).
- Disabled with `aria-disabled` and a tooltip `Every photo already has a suggestion or is queued.` when the count of photos to queue is 0.
- Pending (brief, only for the round trip): label `Queuing...`, button `disabled`, `aria-busy="true"`; a polite live region (`sr-only`, `role="status"`) says `Queuing photos for alt text.` No long-running state exists.
- Success toast (`toast.success`, `plural`): `Queued {n} photo(s) for alt text. Suggestions arrive on the worker's next run, within about {ALT_WORKER_INTERVAL_MINUTES} minutes, while the Mac is on.` Nothing to queue (race): `Nothing to queue. Every photo already has a suggestion or is queued.`
- Failure: toast.error via `actionErrorMessage(code, ACTION_FALLBACK_MESSAGE)`. There is no partial-success state.
- On settle: `router.refresh()` (cards switch to the `Queued` badge); focus stays on the button.

---

## Surface 2 — Alt text review dialog (one per photo)

**Component:** `AltTextReviewDialog` (client) using `@/components/ui/dialog` (`Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`). Form uses `@tanstack/react-form` + a zod schema `altTextReviewSchema` in `src/lib/schemas.ts` (alt: trimmed, 1..300 chars, caption: trimmed, 0..200 chars). Never `react-hook-form`.

**Focal anchor:** the photo preview at the top of the dialog. The alt-text field directly below it is the primary input, and the caption field is secondary.

**Layout (`DialogContent` `sm:max-w-lg`, scrollable on small screens):**
1. `DialogTitle`: `Review alt text` (no suggestion yet, including queued: `Add alt text`).
2. `DialogDescription`: `Alt text is read aloud to people who can't see the photo. Describe what's visible. Add names only if you want them there.`
3. Preview: `next/image` of `/api/images/{id}?size=medium` (`aspect-[4/3] w-full object-contain bg-muted rounded-md`), `alt=""` (decorative here; the field below is the subject of the dialog).
4. Alt text field: `Label` `Alt text`, `Textarea rows=3`, helper `text-xs text-muted-foreground` `{n}/300`, programmatic `aria-describedby` to helper and error ids. Required.
5. Caption field: `Label` `Caption (optional)`, `Textarea rows=2`, helper `Only shown in the dashboard.` plus `{n}/200`.
6. Status region (`role="status"`, `aria-live="polite"`) shows the state messages below.
7. `DialogFooter` (`gap-2`, stacks on mobile, buttons in this DOM order so Tab order matches visual order): `Reject`, `Try again`, `Cancel`, `Accept`.

**Buttons:**

| Button | Variant | Behavior |
|--------|---------|----------|
| `Accept` | default (primary) | Saves current field values as reviewed. Label is `Accept` while the values equal the saved suggestion, `Save changes` once either field was edited or rejected-then-typed. Disabled when alt is empty (error shown). Pending `Saving...` |
| `Reject` | outline | Clears BOTH fields, moves focus to the Alt text field, and shows helper-state copy `Write your own alt text. It can't be empty.` (D-06: never reverts to the generic text). Does not save by itself; nothing changes server-side until the reviewer saves |
| `Try again` | ghost, `RotateCcw` icon, `gap-2` | Marks this photo for a fresh suggestion and returns at once. Fields stay editable and keep their current values; nothing is replaced in the dialog. The worker writes the new suggestion on its next run, and the reviewer sees it the next time they open the dialog. Pending is only the brief round trip: label `Queuing...`, then the status line below. Idempotent: pressing it again while queued changes nothing |
| `Cancel` | ghost | Closes without saving. If fields were edited: no confirm (edits are small, reopening restores saved values) |

- Edit is inline: fields are always editable; there is no separate edit mode.
- `Reject` and `Try again` are `disabled` while any request is pending; the dialog stays open while pending (use `onSelect`/`preventDefault` semantics, close only on success).
- Initial focus: the Alt text textarea (override Radix default via `onOpenAutoFocus`) so a reviewer can edit immediately. Escape closes (focus returns to the badge button that opened it; if the badge disappears after accept, focus moves to the photo's actions trigger on the same card, and if that is gone, to the filter nav).
- Permission: shown to whoever sees the photo's edit actions (uploader, admin, owner; reuse existing photo-edit authorization, D-07). Server action order `requireRole` → zod `safeParse` → `ActionResult`.

**States and copy:**

| State | Presentation |
|-------|--------------|
| Suggestion present (loaded) | Fields pre-filled, `Accept` enabled |
| Queued (opened on a queued photo, or after Try again succeeds) | Fields stay enabled and editable (empty if no suggestion yet, otherwise the current values). Status region (`role="status"`, plain `text-sm text-muted-foreground`): `A new suggestion is queued. It arrives on the worker's next run, within about {ALT_WORKER_INTERVAL_MINUTES} minutes, while the Mac is on. You can write your own now.` `Accept` works once alt is non-empty. No disabled or busy fields |
| Worker failure (only if the schema records a failure; otherwise this state does not exist and the photo shows as `No alt text` with no alert) | Alert above fields: `bg-destructive/10 border border-destructive/25 text-destructive rounded-md p-3 text-sm`, text `The last attempt to write a suggestion failed. Try again or write your own.` Fields enabled and empty. `Accept` works once alt is non-empty |
| Validation error | Under the field, `text-xs text-destructive mt-1`: alt empty `Alt text is required`; alt too long `Alt text must be 300 characters or fewer`; caption too long `Caption must be 200 characters or fewer`. Shown on blur or after a submit attempt (47 rule); first invalid field gets focus |
| Save success | Dialog closes, toast.success `Alt text saved`, `router.refresh()` |
| Save failure | Dialog stays open, toast.error via `actionErrorMessage(code, ACTION_FALLBACK_MESSAGE)` |
| Photo gone (`NOT_FOUND`) | Existing mapped copy; dialog closes |

No exclamation marks. The AI suggestion shape: alt text is a plain sentence without a "Photo of" prefix, no names, no guesses about identity/age/ethnicity/relationships (D-08); the caption is a short warm line. These rules live in the prompt; the dialog does not restate them beyond the description above.

---

## Surface 3 — Public lightbox (`src/components/public/lightbox.tsx`)

Rebuilt on `@/components/ui/dialog`. Props stay id-only plus the single new field: each photo is `{ id: string; alt: string | null }` (alt text is the one new public field; title and caption never reach this component, T-48-21 tests stay green; update the public-exposure test to allow exactly `alt`).

**Focal anchor:** the image, centered over the recessive `overlay` scrim. Controls and the counter stay visually subordinate.

**Structure:**
- `Dialog open onOpenChange` with `DialogContent` overridden to full-viewport: `fixed inset-0 max-w-none translate-x-0 translate-y-0 rounded-none border-0 bg-overlay/95 p-0 text-overlay-foreground` (the existing `overlay` scrim tokens; no gradients). Radix supplies `role="dialog"`, `aria-modal`, focus trap, Escape, scroll lock and focus return to the thumbnail that opened it.
- `DialogTitle` (`sr-only`): `Photo viewer`. `DialogDescription` (`sr-only`): `Photo {i} of {n}. Use the left and right arrow keys to move between photos.`
- Image: `next/image` (existing sizing), `alt={photo.alt ?? "The Hudson Family photo"}`. The generic fallback is used only when `alt` is null or blank. Never title or caption.
- Counter: `text-xs text-overlay-foreground/80` `{i} of {n}` in a `role="status"` `aria-live="polite"` region so changes are announced.
- Controls: Close (top right), Previous / Next (vertically centered, left / right). Each is `Button variant="ghost" size="icon"` forced to `size-11` (44px), `text-overlay-foreground hover:bg-overlay-foreground/10`, `focus-visible:ring-2 focus-visible:ring-ring`, icons `X`, `ChevronLeft`, `ChevronRight` (aria-hidden). Names: `aria-label="Close photo viewer"`, `Previous photo`, `Next photo`. Previous is `disabled` on the first photo and Next on the last only if the current behavior does not wrap; keep whatever wrap behavior exists today.
- Keyboard: `Escape` closes (Radix), `ArrowLeft` / `ArrowRight` navigate (keep existing handler, scoped to the dialog content, not `window`), Tab cycles Close → Previous → Next → Close (trapped).
- Initial focus: the Close button (Radix default first focusable is acceptable; set `onOpenAutoFocus` to focus Close explicitly so it is deterministic in tests).
- Focus return: on close, focus returns to the exact thumbnail trigger (the grid items are real `<button>`s with `aria-label="View photo {i} of {n}"`; they must be keyboard-activatable with Enter and Space).
- Reduced motion: dialog open/close uses the primitive's `animate-in`/`fade` classes; add `motion-reduce:animate-none motion-reduce:transition-none`.
- Tests: `role="dialog"` present with accessible name `Photo viewer`; Escape closes and focus returns to the opener; ArrowRight changes the counter; rendered `<img alt>` equals the passed alt, or the generic fallback when null; no title/caption string appears in the DOM.

**Other public alt sites** (`album-photo-grid.tsx`, `photo-grid-preview.tsx`): `alt={photo.alt ?? "The Hudson Family photo"}`. Readers in `src/lib/photo-queries.ts` select `altText` (the current effective alt: reviewed alt if reviewed, else the AI suggestion, else null, per D-05) and map it to `alt`. Title and caption are never selected for public shapes.

---

## Surface 4 — Auth and invite forms (QUAL-05, QUAL-06)

Files: login, signup, forgot, reset (under `src/app/(auth)/`) and the invite form on the Members page. All migrate to `@tanstack/react-form` + zod schemas in `src/lib/schemas.ts`. Behavior and existing error copy are preserved exactly.

**Field pattern (every input):**
```
div.space-y-2
 ├ Label htmlFor={id}        text-sm font-medium  (visible text, never placeholder-only)
 ├ Input id={id} name type autocomplete aria-invalid aria-describedby
 └ p#{id}-error             text-xs text-destructive   (only when invalid)
```
- Visible labels (default copy): login `Email`, `Password`; signup `Name`, `Email`, `Password`; forgot `Email`; reset `New password`, `Confirm new password` (if the form has a confirm field today; otherwise only `New password`); invite `Email`. Placeholders may remain as examples but are never the only label.
- `autocomplete`: `email`, `current-password` (login), `new-password` (signup, reset), `name`.
- Errors: displayed per the 47 rule (on blur or after a submit attempt); mapped from Standard Schema issues through the shared helper (never `[object Object]`). Field errors are tied by `aria-invalid` + `aria-describedby`; not `role="alert"`.
- Form-level errors (wrong password, unverified account notice, rate limit, server failures) keep their existing copy and render in the project alert pattern: `bg-destructive/10 border border-destructive/25 text-destructive rounded-md p-3 text-sm` with `role="alert"`. Success notices (e.g. reset link sent, verification sent) use `bg-success/10 border border-success/25 text-success` with `role="status"`. Since `success` text must clear 4.5:1 on its tint (see Color), if it does not, success alert text uses `text-foreground` with a `text-success` icon.
- Submit button wrapped in `<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>`; pending labels keep today's copy (default: existing labels with `...`, e.g. `Signing in...`); never change the idle labels. First invalid field is focused on a failed submit.
- The Google sign-in button and its four-color mark are unchanged (`callbackURL: "/dashboard"` unchanged).
- Account-existence privacy is unchanged: forgot/signup responses never reveal whether an account exists (existing copy kept).
- Tests: each form has a `getByLabelText` test for every input, an empty-submit test asserting the required-field error text, and a submit test asserting the existing success/failure copy.

Collection form: already TanStack per 47; verify only. If any non-TanStack form remains after the audit, it follows the pattern above.

---

## Surface 5 — Hydration monitor alert (non-visual copy)

No UI is rendered. The auto-opened GitHub issue (D-12) uses fixed text so the owner recognizes it:
- Title: `Production hydration check failed`
- Label (if the workflow can create it with the built-in token; otherwise none): `monitoring`
- Body (first failure): `The scheduled check of https://thehudsonfam.com failed on {date} (UTC). Failed assertions: {list from: window.__next_f missing or empty; script[type="text/rocketscript"] found; document.title missing "The Hudson Family"}. Run: {run URL}. This usually means Cloudflare Rocket Loader or a similar proxy rewrote the scripts. See SEED-007.`
- Later failures comment: `Still failing as of {date} (UTC). Run: {run URL}.`
- Green run closing comment: `The check passed on {date} (UTC). Closing.`

---

## Copywriting Contract

Voice: plain, warm, no exclamation marks, "alt text" lower case except at sentence start.

| Element | Copy |
|---------|------|
| Primary CTA (review dialog) | `Accept` (unchanged values) / `Save changes` (edited) |
| Primary CTA (page-level) | `Queue missing` |
| Review badge | `Review alt text` (suggestion present) · `Queued` (requested, waiting for the worker) · `No alt text` (none, not requested) |
| Filter pills | `All photos` · `Needs review ({n})` · `Queued ({n})` · `No alt text ({n})` |
| Filter empty (review) | `Nothing to review.` / `Every suggestion has been handled.` + `Show all photos` |
| Filter empty (queued) | `Nothing is queued.` / `No photos are waiting for the worker.` + `Show all photos` |
| Filter empty (missing) | `Every photo has alt text.` / `Nothing is missing right now.` + `Show all photos` |
| Dialog title | `Review alt text` · `Add alt text` (no suggestion, including queued) |
| Dialog description | `Alt text is read aloud to people who can't see the photo. Describe what's visible. Add names only if you want them there.` |
| Field labels | `Alt text` · `Caption (optional)` |
| Caption helper | `Only shown in the dashboard.` |
| Reject helper | `Write your own alt text. It can't be empty.` |
| Dialog buttons | `Reject` · `Try again` · `Cancel` · `Accept` / `Save changes` |
| Pending labels | `Saving...` · `Queuing...` · plus existing auth pending labels |
| Queued status (dialog) | `A new suggestion is queued. It arrives on the worker's next run, within about {ALT_WORKER_INTERVAL_MINUTES} minutes, while the Mac is on. You can write your own now.` |
| Queuing status (live region) | `Queuing photos for alt text.` |
| Success toasts | `Alt text saved` · `Queued {n} photo(s) for alt text. Suggestions arrive on the worker's next run, within about {ALT_WORKER_INTERVAL_MINUTES} minutes, while the Mac is on.` · `Nothing to queue. Every photo already has a suggestion or is queued.` · Try again: `Queued a new suggestion. It arrives on the worker's next run, within about {ALT_WORKER_INTERVAL_MINUTES} minutes, while the Mac is on.` |
| Error: worker failure (dialog alert, only if the schema records it) | `The last attempt to write a suggestion failed. Try again or write your own.` |
| Error: validation | `Alt text is required` · `Alt text must be 300 characters or fewer` · `Caption must be 200 characters or fewer` |
| Error: generic action | `ACTION_FALLBACK_MESSAGE` = `Something went wrong. Try again.` (existing) |
| Error: stale item | `NOT_FOUND` = `That item no longer exists. Refresh the page and try again.` (existing) |
| Queue disabled tooltip | `Every photo already has a suggestion or is queued.` |
| Lightbox labels | `Photo viewer` · `Close photo viewer` · `Previous photo` · `Next photo` · `{i} of {n}` · `View photo {i} of {n}` |
| Public alt fallback | `The Hudson Family photo` (only when no alt text exists) |
| Destructive confirmation | None new in this phase. `Reject` is not destructive: it only clears the form fields and saves nothing until the reviewer saves. Existing Move to Trash / Delete permanently confirmations (47-UI-SPEC) are unchanged |

Pluralization uses the shared `plural(n, "photo")` helper; a literal "(s)" never renders.

New action codes: none required. Reuse `PERMISSION_DENIED`, `NOT_FOUND`, `INVALID_INPUT`, `FIELD_TOO_LONG`. No `AI_UNAVAILABLE` code: the web app never calls the model.

---

## Accessibility Contract (all surfaces)

- Every control has an accessible name that contains its visible text (WCAG 2.5.3); per-card controls include the photo name.
- Every form input has a real `<label>` (auth, invite, review dialog); no placeholder-only labels.
- Field errors tied with `aria-invalid` + `aria-describedby`; status changes (queued, counter, lightbox position) announced through `role="status"` / `aria-live="polite"`; form-level errors use `role="alert"`.
- Photo actions are reachable and visible on keyboard focus (`focus-within`) and always visible on touch.
- Lightbox is a true `role="dialog"` with trapped focus, Escape, focus return and 44px targets; images have meaningful alt text.
- Dialogs: initial focus defined (review dialog: Alt text field; lightbox: Close); Escape closes; focus returns to the opener or the defined fallback.
- Focus visible on every new control through the primitive ring (full-strength `ring`, 3.65:1 on background per `globals.css`).
- Motion: dialog animations respect `motion-reduce`.
- No new information-bearing text below 4.5:1 (see Color).

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none added; reused installed `dialog`, `badge`, `button`, `card`, `input`, `label`, `sonner`, `dropdown-menu`, `tooltip` (and `textarea` if already installed) | not required |
| `@diceui` (declared in `components.json`) | none this phase | not applicable: no block fetched or installed (components.json checked 2026-12-18) |
| `@aceternity` (declared in `components.json`) | none | not applicable: no block fetched or installed (components.json checked 2026-12-18) |

No `npx shadcn add` runs in this phase.

---

## Decisions Recorded as Defaults (not asked)

1. The review badge is a real button in the card footer (not over the thumbnail), so it never collides with the hover/focus actions menu in the top-right corner.
2. Three badge states: `Review alt text` (secondary) when a suggestion exists, `Queued` (muted, dashed border, Clock icon) when requested and waiting for the worker, `No alt text` (destructive) when none and not requested, matching D-04's filter split plus a `Queued` pill.
3. Filter is server-side via `?alt=review|queued|missing` link pills (plus All, with no param) with counts, not a client-side toggle, so it composes with Phase 47 pagination.
4. Single dialog, always-editable fields; `Reject` clears both fields and requires the reviewer's own text (D-06); `Try again` only queues a new suggestion and never changes or locks the fields.
5. `Accept` becomes `Save changes` when edited; nothing is saved until Accept/Save changes.
6. `Queue missing` and `Try again` never generate. They mark photos for the Mac-side worker (D-03) and return at once; the UI states that suggestions arrive on the worker's next run, while the Mac is on. The minutes figure in every string comes from one shared constant `ALT_WORKER_INTERVAL_MINUTES` (in `src/lib/`), which the launchd timer interval must match. A test pins the plist `StartInterval` to that constant. No batches, no long pending state.
7. Alt limit 300 chars, caption 200 chars (zod), counters shown.
8. Public components receive `{ id, alt }`; alt equals reviewed alt or the AI suggestion, else null, then the generic fallback is applied in the component.
9. Lightbox controls are 44px on the public site; dashboard controls stay 32px.
10. Touch devices always show photo actions; keyboard users see them via `focus-within`.
11. Favicon colors come from `src/lib/theme-tokens.ts`, verified against `globals.css` by test.
12. Hydration-alert issue text is fixed as specified above.

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: FLAG (non-blocking: `Cancel` is a dismiss action, as in 47; Accept becomes `Save changes` once edited)
- [x] Dimension 2 Visuals: PASS (focal anchors added per surface after the checker's flag)
- [x] Dimension 3 Color: PASS (D-13 residuals acknowledged; no new failing pairings; badge styled by explicit classes)
- [x] Dimension 4 Typography: FLAG (non-blocking: 600 is inherited from the dialog primitive; no weight utilities are authored)
- [x] Dimension 5 Spacing: FLAG (non-blocking: 10px `px-2.5` is inherited from the button primitive, as in 47)
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-12-18 (gsd-ui-checker: APPROVED, 0 BLOCK, 4 FLAG; the Dim 2 and the badge-variant notes were fixed in the spec)

Revised 2026-12-18 for the self-hosted worker (D-01..D-03 revised). Re-verified: APPROVED, 0 BLOCK, 5 FLAG. The fixes were applied: the Queued badge moved to `bg-card` (5.12:1), the filter default lists all four states, and the timing copy comes from one constant. The remaining flags are the accepted `Cancel`, inherited 600 weight and inherited `px-2.5`.
