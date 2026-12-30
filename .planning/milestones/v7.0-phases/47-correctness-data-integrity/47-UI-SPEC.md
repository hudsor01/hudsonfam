---
phase: 47
slug: correctness-data-integrity
status: approved
reviewed_at: 2026-12-14
shadcn_initialized: true
preset: none (existing new-york / radix / zinc base; every color overridden in globals.css)
created: 2026-12-14
---

# Phase 47 — UI Design Contract

> Visual and interaction contract for the four UI surfaces in Correctness & Data Integrity: the owner-only Trash view, dashboard photo pagination with the new "Move to Trash" delete copy, collection-form validation and slug errors, and the SortablePhotoGrid server re-sync. Pre-populated from 47-CONTEXT.md (D-06..D-09, D-18, D-21 and Claude's Discretion), 47-RESEARCH.md (Patterns 6-9, Trash design) and the existing dashboard code. No new design tokens and no new shadcn components. Nothing here was asked of the user; open points were decided in favor of the existing dashboard patterns and are marked "default".

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn (`components.json` present; `shadcn info`: Next.js 16.5.1, Tailwind v4, style new-york, base radix, rsc yes) |
| Preset | not applicable (no preset code; tokens live in `src/styles/globals.css`) |
| Component library | radix (via shadcn) |
| Icon library | lucide-react (`Trash2`, `RotateCcw`, `ChevronLeft`/`ChevronRight` via Pagination) |
| Font | Headings `font-serif` (Georgia); body `font-sans` (system-ui). Both from `globals.css` |
| Layout shell | `src/app/(dashboard)/layout.tsx`: sidebar + `SidebarInset` with content `p-6`. Unchanged. `(dashboard)/loading.tsx` and `error.tsx` cover the new route; no new loading/error files |

Components reused (all already installed in `src/components/ui`; none added, none removed):
`pagination`, `badge`, `button`, `card`, `alert-dialog`, `tooltip`, `input`, `label`, `sonner` (toasts), `breadcrumb` (via `DashboardBreadcrumbs`), `section-header`, `dropdown-menu` (existing photo menu), `sortable` (existing grid).

Additive primitive changes (integrate, never remove):
1. `src/components/ui/pagination.tsx`: `PaginationLink` renders Next.js `<Link>` instead of `<a>` (props typed from `ComponentProps<typeof Link>`), so page changes are client navigations with no dashboard-shell flash. When `href` is omitted it renders a `<span aria-disabled="true">` with the same button classes plus `pointer-events-none opacity-50` (used for Previous on page 1 and Next on the last page). Pagination has no other consumer today (verified by grep), so nothing else changes.
2. `src/components/ui/badge.tsx`: add variant `destructive` = `bg-destructive/10 text-destructive border border-destructive/25` (matches the project's error-alert token recipe). Used only for the urgent days-left badge.
3. `src/components/ui/input.tsx`: when `error` is set, the input gets `aria-invalid="true"` and `aria-describedby="{inputId}-error"`, and the error `<p>` gets `id="{inputId}-error"`. Visual output unchanged.

---

## Spacing Scale

Declared values (multiples of 4; all from the existing dashboard):

| Token | Value | Usage in this phase |
|-------|-------|---------------------|
| xs | 4px | Pagination item gap (`gap-1`), date/badge row gap (`gap-y-1`) |
| sm | 8px | Trash card button gap (`gap-2`), date-to-badge gap (`gap-x-2`), icon-to-label gap in `size="sm"` buttons via explicit `gap-2` override (primitive default is 6px) |
| md | 16px | Breadcrumbs-to-header (`mb-4`), action row top margin (`mt-4`) |
| lg | 24px | Action row to grid (`mb-6`), page padding (`p-6`, layout), AlertDialog padding (primitive), collection form stack (`space-y-5` is existing 20px, see exceptions) |
| xl | 32px | Grid to pagination (`mt-8`) |
| 2xl | 48px | not used |
| 3xl | 64px | not used |

Exceptions (inherited, kept for visual consistency with the existing Photos grid; 12px and 20px are multiples of 4; 10px is component-internal padding not authored here):
- 12px: photo grid gap `gap-3`, action-row link gap `gap-3`, Trash card footer padding `p-3`.
- 20px: existing collection form stack `space-y-5`. Not changed.
- 10px: the `button` primitive's built-in `has-[>svg]:px-2.5` horizontal padding on `size="sm"` buttons with an icon (Restore, Empty Trash) and the Pagination primitive's `px-2.5` on Previous/Next. Inherited from shadcn primitives, not authored in this phase; no new markup sets it.
- Every new `size="sm"` button with an icon sets `gap-2` explicitly, which replaces the primitive's 6px `gap-1.5`. No 6px value appears in new markup.
- Touch targets: Trash card buttons are `size="sm"` / `size="icon-sm"` (32px). That meets WCAG 2.2 AA target size (24px min); 44px is not required for this owner-only desktop-first view. The photo menu trigger is unchanged.

---

## Typography

Tailwind v4 default line heights are used as-is.

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body (`text-sm`: buttons, empty-state text, subtitles, form inputs, toasts) | 14px | 400 (buttons 500 via primitive) | 20px (1.43) |
| Label / meta (`text-xs`: deletion date, days-left badge, field errors, input labels, photo album label) | 12px | 400 (badge 500 via primitive) | 16px (1.33) |
| Heading (`AlertDialogTitle` `text-lg`) | 18px | 600 (inherited from AlertDialogTitle primitive, not introduced by this phase) | 28px (1.56) |
| Display (page `h1` via `SectionHeader`, `text-3xl font-serif`) | 30px | 400 | 36px (1.2) |

This phase declares two weights: 400 (regular) and 500 (medium, via the button and badge primitives). The 600 in the Heading row comes from the existing `AlertDialogTitle` primitive (and the existing uppercase section labels on the Featured page). It is inherited, not introduced by this phase, and no new markup sets `font-semibold`.

---

## Color

Source of truth `src/styles/globals.css`. Tokens only in `.tsx` (no raw Tailwind color names, no hex, no gradients; enforced by `no-raw-colors` / `no-gradients` tests).

| Role | Token / Value | Usage |
|------|---------------|-------|
| Dominant (60%) | `background` #faf4ea | Page surface |
| Secondary (30%) | `card` #fffdf8, `border` #eadfce, `muted` #f0e7d6 | Photo/Trash cards, action-row links, empty-state card, dialogs, active pagination item (outline) |
| Accent (10%) | `primary` #c0673f (terracotta), `ring` #c0673f | See reserved list |
| Destructive | `destructive` #b23a2e | Destructive actions and errors only (see list) |

Accent reserved for (this phase, exhaustive):
- the existing "Upload Photos" primary button on the Photos page (unchanged)
- the collection form submit button (`Create Collection` / `Update Collection`, unchanged variant)
- focus rings (`ring`) on every new control

Never accent: Restore button (outline), pagination links (ghost / outline active), the Trash link, badges, empty-state actions.

The mustard `accent` token (#d9a24b) appears only through the existing outline/ghost button hover from the `button` primitive. Not used directly.

Destructive reserved for (this phase, exhaustive):
- "Move to Trash" confirm button (`AlertDialogAction` default style), and the photo menu's "Move to Trash" item (`variant="destructive"`)
- "Delete permanently" icon button and its confirm button
- "Empty Trash" header button as destructive *text* only (`variant="outline"` with `text-destructive hover:bg-destructive/10 hover:text-destructive`); the solid destructive fill is reserved for its confirm button inside the dialog
- the urgent days-left badge (`Badge variant="destructive"`, 3 days or fewer)
- collection form field errors (`text-destructive`, existing `Input` style)

Contrast rules for new text (measured against `card` #fffdf8):
- `muted-foreground` #7a6a5a = 5.1:1: used for deletion dates, page-range text, empty-state body, normal days-left badge.
- `destructive` #b23a2e = 5.8:1: urgent badge, field errors.
- Not used for any new information-bearing text: `text-dim` (#9a8c7c, about 3.0:1), `warning` (#c98a2e, about 2.9:1), `primary` as text (#c0673f, about 3.9:1). They stay where they already are.
- Inherited brand constraint, not changed here: `primary-foreground` on `primary` buttons is about 3.9:1. This is a brand-level item for Phase 49 (a11y), not for this phase.

---

## Surface 1 — Trash view (owner only)

**Route:** `/dashboard/photos/trash` (`src/app/(dashboard)/dashboard/photos/trash/page.tsx`, server component). The page runs `await connection(); await requireRole(["owner"])` itself. Non-owners get the existing `requireRole` redirect to `/`.

**Navigation (default):**
- No sidebar entry. The sidebar marks `/dashboard/photos*` active through `startsWith`, so a separate "Trash" entry would show two active items. Trash is a sub-page of Photos, like Featured and Collections.
- Entry point: the Photos page action row gets a "Trash" link, owner only. It sits after "Manage Featured" and before "Upload Photos". It uses the same classes as "Manage Featured": `text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors`. The label is `Trash` when empty and `Trash (n)` when it holds photos (owner-only `count` where `deletedAt` is not null).
- Breadcrumbs: `DashboardBreadcrumbs items={[{ label: "Photos", href: "/dashboard/photos" }, { label: "Trash" }]}`.

**Layout (top to bottom):**
1. Breadcrumbs (`mb-4`, component default).
2. `SectionHeader title="Trash"`, with subtitle `{n} photo(s) · Photos here are deleted for good after 30 days.` (when empty: `Photos here are deleted for good after 30 days.`). **No `action` prop**: `SectionHeader`'s action link renders in `text-dim` (about 3.0:1, fails AA). Navigation back is covered by the breadcrumbs and, when empty, the empty-state `Back to Photos` button.
3. Action row `flex gap-3 mt-4 mb-6`, rendered only when n > 0: `Button variant="outline" size="sm" className="gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive"` with `Trash2` icon and the label `Empty Trash`. It is deliberately quieter than the grid: an outline button with destructive text, not a solid fill. The solid destructive fill appears only on the `Empty Trash` confirm button inside its AlertDialog (`AlertDialogAction` default style).
4. **Focal anchor: the thumbnail grid.** The photos are what the owner scans and recognizes, so the grid carries the page's visual weight. The header, subtitle and Empty Trash button stay low-emphasis above it, and no element competes with the thumbnails. Grid `ul` with `grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3` (same breakpoints as the Photos grid) and `aria-label="Photos in Trash"`. Order is `deletedAt desc`, then `id desc`.
5. Pagination (Surface 2 component) below the grid at `mt-8`, only when there are more than 48 trashed photos. Same `?page=` contract, base path `/dashboard/photos/trash`.

**Trash card (`li`, client component `trash-grid.tsx`):**
```
li   bg-card border border-border rounded-lg overflow-hidden flex flex-col
 ├ div aspect-square overflow-hidden
 │   next/image src=/api/images/{id}?size=thumbnail width=400 height=400 unoptimized
 │   className="h-full w-full object-cover" loading="lazy"
 │   alt = photo.caption || photo.title || "Deleted photo"
 └ div p-3 flex flex-col gap-2
     ├ div flex flex-wrap items-center gap-x-2 gap-y-1
     │   <time dateTime={deletedAt ISO} class="text-xs text-muted-foreground">Deleted {Mon D, YYYY}</time>
     │   <Badge variant={daysLeft <= 3 ? "destructive" : "default"}>{days-left copy}</Badge>
     └ div flex items-center gap-2
         Button variant="outline" size="sm" class="flex-1 gap-2"
                aria-label="Restore {caption || title || 'photo'}"  [RotateCcw] Restore
         Tooltip "Delete permanently" →
           Button variant="ghost" size="icon-sm"
                  aria-label="Delete {caption || title || 'photo'} permanently"
                  class="text-destructive hover:bg-destructive/10 hover:text-destructive"  [Trash2]
```
- Thumbnails come through the owner-session proxy (D-18: `private, no-store`). They are shown at full opacity with no dimming or grayscale, so the owner can recognize each photo.
- Per-card accessible names: Restore is `aria-label="Restore {name}"` and Delete permanently is `aria-label="Delete {name} permanently"`, where `name = photo.caption || photo.title || "photo"` (e.g. "Restore photo", "Delete Beach day permanently"). The visible text (`Restore`) and the tooltip (`Delete permanently`) are unchanged, and both labels contain the visible words, so WCAG 2.5.3 Label in Name is satisfied. Screen-reader users can tell the 48 cards' buttons apart.
- Actions are always visible, not only on hover, and are reachable by keyboard in DOM order: Restore, then Delete permanently.
- Date format: `toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })`, the same as the members table.
- Days left: `daysLeft = max(0, ceil((deletedAt + 30d − now) / 1 day))`, computed on the server and passed as a number.

**Interaction states:**

| Action | Confirm | Pending | Success | Failure |
|--------|---------|---------|---------|---------|
| Restore | none (non-destructive) | the button reads `Restoring...` and its accessible name switches to `Restoring {name}` (keeps WCAG 2.5.3 label-in-name while pending), and both buttons are `disabled`; card `aria-busy="true"` with `opacity-60` | toast.success `Photo restored`; `router.refresh()` removes the card | toast.error via `actionErrorMessage(code, ACTION_FALLBACK_MESSAGE)`; card returns to idle |
| Delete permanently | AlertDialog (copy below) | the confirm button reads `Deleting...` and is `disabled`; the dialog stays open while pending (`onClick={(e) => { e.preventDefault(); void run(); }}`) and closes when the action settles | toast.success `Photo deleted permanently`; refresh removes the card | dialog closes; toast.error (same mapping) |
| Empty Trash | AlertDialog (copy below) | the confirm button reads `Emptying...`, `disabled`, and the dialog stays open while pending | toast.success `Trash emptied`; refresh shows the empty state | partial (`remaining > 0`): toast.error with the partial copy below; other failure: mapped toast.error |

- No optimistic removal. A card stays visible until the server refresh drops it, so a failed action never leaves a card that "came back".
- Focus after a card leaves: move focus to the Restore button of the card now at the same index, or the previous card if it was the last one. If Trash becomes empty (last Restore, last Delete permanently, or Empty Trash), move focus to the empty state's `Back to Photos` button. Radix returns focus to the trigger on dialog close, but the trigger has been removed, so this rule applies.
- Server actions (`trash-actions.ts`): `requireRole(["owner"])` → zod `idSchema` → act → `updateTag` → `ActionResult`. Codes in use: `NOT_FOUND` (already restored or purged), `PERMISSION_DENIED`, `INVALID_INPUT`. No new codes are needed.

**Empty state** (`Card padding="lg" className="text-center"`, the Photos page pattern):
- `p.text-sm.text-foreground`: `Trash is empty.`
- `p.text-sm.text-muted-foreground.mt-1`: `Deleted photos stay here for 30 days, then they're removed for good.`
- Action `mt-4`: `Button variant="outline" size="sm" asChild` → `<Link href="/dashboard/photos">Back to Photos</Link>`. This is a button rather than a primary text link, to keep new text at AA contrast.

---

## Surface 2 — Dashboard photo list: pagination and Move to Trash copy

**Data contract:** `PAGE_SIZE = 48`. `?page=` is parsed with `z.coerce.number().int().min(1).catch(1)`. A page above the last page redirects to the last page. Page 1 links to the bare path (`/dashboard/photos`, never `?page=1`). Ordering is `createdAt desc, id desc`. Trashed photos are excluded from the list and from the count.

**Shared component (default):** `src/components/dashboard/dashboard-pagination.tsx`, a server component with props `{ basePath: string; page: number; totalPages: number }`. It is used by Photos and Trash, built from `@/components/ui/pagination`, and renders nothing when `totalPages <= 1`.
- Wrapper: `<Pagination className="mt-8" aria-label="Photo pages">`.
- `sm` and up: Previous, then page numbers, then Next. Numbers: all pages when `totalPages <= 7`. Otherwise 1, ellipsis, p-1, p, p+1, ellipsis, N (an ellipsis is dropped when it would hide no pages). The current page is `isActive` (outline variant, `aria-current="page"`).
- Below `sm`: number items are `hidden sm:block`. A `sm:hidden` item shows `Page {p} of {N}` in `text-sm text-muted-foreground`, between icon-only Previous and Next. Their `aria-label`s "Go to previous page" / "Go to next page" come from the primitive.
- Boundaries: Previous on page 1 and Next on the last page render as disabled spans (no href, `aria-disabled="true"`). They stay in place so the bar doesn't shift.
- Navigation is client-side (`next/link`). The default Next.js scroll-to-top applies.

**Photos page header:** subtitle becomes `{total} photo` / `{total} photos`, plus ` · Page {p} of {N}` when `N > 1`. This also fixes the "1 photos" plural.

**Photos page empty state:** copy is unchanged (`No photos uploaded yet.` + `Upload your first photo`). For the owner only, when the library is empty but Trash is not, add a second line: `p.text-sm.text-muted-foreground.mt-1` `{n} photo(s) in Trash.` plus `Button variant="outline" size="sm" asChild` → `Open Trash`.

**Move to Trash (`photo-actions.tsx`), replacing the permanent-delete copy:**

| Element | Owner | Admin (cannot open Trash) |
|---------|-------|---------------------------|
| Menu item (`variant="destructive"`, `Trash2` icon) | `Move to Trash` | `Move to Trash` |
| Dialog title | `Move this photo to Trash?` | `Move this photo to Trash?` |
| Dialog description | `It disappears from the site and every album right away. You can restore it from Trash for 30 days, then it's deleted for good.` | `It disappears from the site and every album right away. The site owner can restore it from Trash for 30 days, then it's deleted for good.` |
| Confirm button | `Move to Trash` (pending `Moving...`) | same |
| Cancel | `Cancel` | `Cancel` |
| Success toast | `Photo moved to Trash` | `Photo moved to Trash` |
| Failure toast | `actionErrorMessage(code, ACTION_FALLBACK_MESSAGE)` | same |

- The confirm stays open while pending: `e.preventDefault()` on the action, close in `finally`. This makes the existing pending label actually visible.
- `photo-actions.test.tsx` pins the old copy and must be updated in the same task.
- The menu trigger's hover-only visibility (`opacity-0 group-hover:opacity-100`) is QUAL-06, Phase 49. It is out of scope here.

---

## Surface 3 — Collection form (DATA-03)

File: `src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx`. Fields are unchanged: Title and Description. **No slug input and no URL preview** (default). The slug is derived on the server, and a client preview could not know the `-2` suffix, so it would sometimes be wrong.

**Validation display:**
- Field errors come from `field.state.meta.errors` through a shared helper that maps Standard Schema issue objects to `message` strings, dedupes them and joins with `, `. `[object Object]` must never render.
- An error is shown when `field.state.meta.isBlurred || form.state.submissionAttempts > 0`. After that it updates live on each change. No error shows while typing into a fresh field before first blur.
- Title uses `Input error=...` (existing `text-xs text-destructive mt-1`, red border, plus the new `aria-invalid` / `aria-describedby`). Description's error `<p>` gets `id="description-error"`, and the textarea gets `aria-invalid` / `aria-describedby` and the same `border-destructive` when it is in error.

**Submit:**
- `useForm({ onSubmit })` with `await form.handleSubmit()`, replacing the racy `isValid` read.
- The submit button is wrapped in `<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>` and has `disabled={!canSubmit || isSubmitting}`.
- A pristine empty form starts enabled (TanStack `canSubmit` is true before the first validation). Clicking it shows `Title is required` under Title and disables the button until the title is valid. A disabled button is never the only signal, because the field error says why.
- On a failed submit attempt, focus moves to the first invalid field.
- Pending labels: `Creating...` (create) / `Saving...` (edit). Idle labels are unchanged: `Create Collection` / `Update Collection`. `Cancel` is unchanged.

**Slug behavior (server, `src/lib/slug.ts`), visible results only:**

| Title input | Result the user sees |
|-------------|----------------------|
| Normal title, slug free | toast.success `Collection created`, navigate to Collections (existing) |
| Title whose slug already exists | Created silently as `{slug}-2`, `-3`, ... Same success toast. No error |
| Title that slugifies to empty (e.g. emoji only) | Created as `album` (or `album-2`...). Same success toast |
| Title whose slug is reserved (`featured`, `memorial`, including accents/case/punctuation variants such as `Featured!` or `Mémorial`) | Inline field error under Title: `SLUG_RESERVED` copy. Focus moves to Title. No toast |
| Retry budget exhausted (`SLUG_TAKEN`, rare race) | Inline field error under Title: existing `SLUG_TAKEN` copy |
| Edit form | Slug never changes on title edit (existing behavior, kept). Reserved/taken checks don't apply on edit |

- Server field errors (`SLUG_RESERVED`, `SLUG_TAKEN`, `TITLE_REQUIRED`, `FIELD_TOO_LONG` for title) render inline under the matching field, via a local `serverError` state shown through `Input error`. That error clears on the next change to Title. Every other code (`PERMISSION_DENIED`, `NOT_FOUND`, `INVALID_INPUT`, unknown) stays a toast.error, as today.
- Add `SLUG_RESERVED` to `ACTION_ERROR_CODES` and `ACTION_ERROR_COPY`.

---

## Surface 4 — SortablePhotoGrid server re-sync (DATA-01)

- **No visual change.** The same markup, classes, toasts (`Order saved`, `Photo removed`) and empty copy.
- **Planner note:** SortablePhotoGrid uses the render-time previous-props sync defined here. It does **not** use the `key` remount wrapper in 47-RESEARCH.md Pattern 6. Where they conflict, this UI-SPEC wins; tasks and tests must assert that focus survives a refresh.
- **Sync mechanism (default, refines the CONTEXT "e.g. a key"):** sync local state from props during render when the server order changes. Use the React "store previous props" pattern: keep `serverKey = items.map(i => \`${i.photoId}:${i.layout}:${i.caption ?? ""}\`).join("|")` in state, and when it differs, call `setItems(initialItems)`. Do **not** remount through a `key`: a remount drops keyboard focus from the drag handle after a keyboard reorder, and closes any open layout `Select`. The public props API is unchanged (existing tests render `<SortablePhotoGrid collectionId items />`).
- **No loading or flash contract:** no skeleton, spinner or opacity change during `router.refresh()`. Thumbnail URLs are identical, so images don't reload. When server order equals the optimistic order, nothing visibly happens. When it differs (another tab or user changed it), the grid snaps to server order without animation. Focus stays on the same element when that element still exists.
- Trashed photos never appear in `items` (filtered on the server). Restoring one brings it back at its original `sortOrder` slot on the next render.

**Featured page side effects (D-21, DATA-05):**
- The cap counts only non-trashed members. A restore can push Featured above 9. When `count > FEATURED_MAX`, replace `(cap reached)` next to the Live Preview badge with `text-xs text-muted-foreground`: `Over the limit: the homepage shows the first 9. Remove {count − 9} to choose.` The badge reads `{count} / 9` as today.
- The absent-collection copy (now that the seed migration creates it): `The Featured collection is missing. Apply the latest database migrations, then reload this page.` Remove the "seeded in a future setup step" line. Keep the expected-slug line.

---

## Copywriting Contract

Voice: plain, warm, no exclamation marks. "Trash" is always capitalized as a place name. "Deleted for good" means permanent; "Move to Trash" means recoverable. The two are never mixed.

| Element | Copy |
|---------|------|
| Primary CTA (Trash) | `Restore` (per card); page-level `Empty Trash` |
| Primary CTA (Photos delete) | `Move to Trash` |
| Primary CTA (Collection form) | `Create Collection` / `Update Collection` (unchanged) |
| Trash subtitle | `{n} photo(s) · Photos here are deleted for good after 30 days.` |
| Days-left badge | `{n} days left` · `1 day left` · `Deletes today` (n = 0); destructive variant when n ≤ 3 |
| Deletion date | `Deleted {Mon D, YYYY}` |
| Empty state heading (Trash) | `Trash is empty.` |
| Empty state body (Trash) | `Deleted photos stay here for 30 days, then they're removed for good.` + `Back to Photos` |
| Empty state (Photos, owner, trash non-empty) | `{n} photo(s) in Trash.` + `Open Trash` |
| Trash link (Photos page, owner) | `Trash` / `Trash ({n})` |
| Pagination (mobile) | `Page {p} of {N}` |
| Photos subtitle | `{total} photo(s)` + ` · Page {p} of {N}` when paged |
| Success toasts | `Photo moved to Trash` · `Photo restored` · `Photo deleted permanently` · `Trash emptied` · `Collection created` / `Collection updated` (unchanged) |
| Pending labels | `Moving...` · `Restoring...` · `Deleting...` · `Emptying...` · `Creating...` · `Saving...` |
| Error: generic action | `ACTION_FALLBACK_MESSAGE` = `Something went wrong. Try again.` (existing) |
| Error: stale item | `NOT_FOUND` = `That item no longer exists. Refresh the page and try again.` (existing; covers restoring/purging something already restored or purged) |
| Error: Empty Trash partial | `Deleted {purged} photo(s).` + (`1 photo is still in Trash.` when remaining = 1, otherwise `{remaining} photos are still in Trash.`) + ` Choose Empty Trash again to finish.` Example: `Deleted 100 photos. 1 photo is still in Trash. Choose Empty Trash again to finish.` |
| Error: reserved slug (new `SLUG_RESERVED`) | `That title is reserved for a site page. Choose a different title.` |
| Error: slug taken (existing `SLUG_TAKEN`) | `An album with that name already exists. Try a different title.` |
| Error: title required (zod + `TITLE_REQUIRED`) | `Title is required` (existing; no period, matches schema) |
| Error: too long (existing) | `That text is too long. Shorten it and try again.` |
| Featured over cap | `Over the limit: the homepage shows the first 9. Remove {count − 9} to choose.` |
| Featured missing | `The Featured collection is missing. Apply the latest database migrations, then reload this page.` |
| Destructive confirmation: Move to Trash | Title `Move this photo to Trash?` · Body (owner) `It disappears from the site and every album right away. You can restore it from Trash for 30 days, then it's deleted for good.` · Body (admin) `It disappears from the site and every album right away. The site owner can restore it from Trash for 30 days, then it's deleted for good.` · Buttons `Cancel` / `Move to Trash` |
| Destructive confirmation: Delete permanently | Title `Delete this photo permanently?` · Body `It will be deleted now instead of in {n} day(s). You won't be able to restore it.` (n = 1: `...instead of in 1 day...`; n ≥ 2: `...instead of in {n} days...`) (n = 0: `It will be deleted now. You won't be able to restore it.`) · Buttons `Cancel` / `Delete permanently` |
| Destructive confirmation: Empty Trash | Title `Empty Trash?` · Body `All {n} photos in Trash will be deleted permanently. You won't be able to restore them.` (n = 1: `The photo in Trash will be deleted permanently. You won't be able to restore it.`) · Buttons `Cancel` / `Empty Trash` |

Pluralization: every `{n} photo(s)` and `{n} day(s)` string renders the correct singular or plural form (`1 photo` / `{n} photos`, `1 day` / `{n} days`), along with its verb (`1 photo is` / `{n} photos are`). This covers the subtitle, the Trash link count, the empty states, the days-left badge, the Delete permanently body, the Empty Trash body and the partial-failure toast. A literal "(s)" is never shown. Use one shared `plural(n, "photo")` / `plural(n, "day")` helper.

---

## Accessibility Contract (all surfaces)

- Every icon-only button has an `aria-label` and a matching `Tooltip` (Delete permanently). Per-card buttons carry the photo-specific names defined in the Trash card section. Icons are `aria-hidden` (lucide default in primitives).
- Field errors are programmatically tied to their inputs (`aria-invalid` + `aria-describedby`). They are not `role="alert"`, to avoid chatty live announcements on every keystroke.
- Toasts (sonner) remain the live region for action results.
- Dialogs: Radix AlertDialog focus trap and Escape-to-close. Cancel is the initially focused control (Radix default for AlertDialog).
- Trash grid is a `ul` / `li` list with an `aria-label`. `<time dateTime>` is used for deletion dates.
- Pagination: `nav` landmark with label `Photo pages`, `aria-current="page"` on the active item, and `aria-disabled` boundaries.
- Focus is visible on every new control through the primitive `focus-visible:ring-ring/50`.
- No new text below 4.5:1 (see Color).

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none added; reused installed `pagination`, `badge`, `button`, `card`, `alert-dialog`, `tooltip`, `input`, `label`, `sonner`, `breadcrumb`, `dropdown-menu` | not required |
| `@diceui` (declared in `components.json`) | none this phase (existing `sortable.tsx` reused, not re-pulled) | not applicable: no block fetched or installed this phase (components.json checked 2026-12-14) |
| `@aceternity` (declared in `components.json`) | none | not applicable: no block fetched or installed this phase (components.json checked 2026-12-14) |

No `npx shadcn add` runs in this phase.

---

## Decisions Recorded as Defaults (not asked; most consistent with the existing dashboard)

1. Trash is reached from the Photos page action row and breadcrumbs, not from the sidebar (the sidebar's `startsWith` active logic would double-highlight).
2. Trash uses a card grid matching the Photos grid, not `DataTable`. Photos are recognized visually.
3. Restore has no confirm; Delete permanently and Empty Trash do (D-09).
4. No optimistic removal in Trash. Focus moves to the neighboring card after removal.
5. The days-left badge turns destructive at 3 days or fewer. `warning` is not used (it fails text contrast).
6. Pagination is client-side through Next `Link` inside the shadcn primitive. On mobile it collapses to `Page p of N`. The same component serves Trash.
7. There is no slug field or URL preview. Reserved and race-exhausted slugs are inline Title errors; collisions are suffixed silently.
8. SortablePhotoGrid syncs through render-time previous-props comparison, not RESEARCH Pattern 6's `key` remount (keeps focus).
9. The Featured over-cap note and missing-collection copy are updated, as direct consequences of D-21 and DATA-05.
10. The Trash header has no `SectionHeader` action link (it renders in `text-dim`, which fails contrast). Empty Trash is an outline button with destructive text; the solid fill is only on the dialog confirm.
11. The admin's Move to Trash dialog says "The site owner", not a first name.

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: FLAG (10px inherited primitive padding; non-blocking)
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-12-14 (gsd-ui-checker, revision 1)
