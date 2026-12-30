# Phase 49: Accessibility, Alt Text, Monitoring & Docs - Pattern Map

**Mapped:** 2026-12-18
**Files analyzed:** 41 (new/modified, grouped by requirement)
**Analogs found:** 38 / 41 (3 have no codebase analog, listed at the end)

Scope note: the RESEARCH "SUPERSEDED" sections (AI Gateway, `ai` SDK, upload `after()`) are ignored. The authoritative design is CONTEXT D-01..D-18, the RESEARCH Addendum A1-A9 and UI-SPEC (worker-based, `ALT_WORKER_INTERVAL_MINUTES`, `Queue missing`, `altRequestedAt` queue).

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `prisma/schema.prisma` (Photo +6 cols) | model | CRUD | same file, `deletedAt` column (line 40) | exact |
| `prisma/migrations/20261218120000_photo_alt_text/migration.sql` | migration | batch | `prisma/migrations/20261214120000_photo_soft_delete/migration.sql` | exact |
| `src/lib/alt-text-prompt.ts` | utility | transform | `src/lib/trash-copy.ts` (pure constants) + `schemas.ts` (zod) | role-match |
| `src/lib/alt-text-worker.ts` | service | batch | `src/lib/thumbnail-regen.ts` | exact |
| `src/lib/alt-text-server.ts` (vlm server lifecycle, fake spawn) | service | event-driven | none | no analog |
| `src/lib/alt-text-config.ts` (`ALT_WORKER_INTERVAL_MINUTES`, `GENERIC_ALT`) | config | n/a | `src/lib/cache-tags.ts` / `src/lib/featured.ts` (plain constants) | role-match |
| `scripts/alt-text-worker.ts` | script | batch | `scripts/regen-thumbnails.ts` | exact |
| `package.json` (`alt:generate`) | config | n/a | `verify:roundtrip` script line | exact |
| `~/Library/LaunchAgents/com.hudsonfam.alt-text-worker.plist` + optional committed template | config | n/a | RESEARCH A5 plist (modelled on `com.mlx.general-chat.plist`, outside repo) | partial |
| `src/lib/photo-alt-actions.ts` (`reviewAltText`, `retryAltText`, `queueMissingAltText`) | controller (server actions) | request-response | `src/lib/collection-actions.ts` (`setPhotoPublished`) | exact |
| `src/lib/schemas.ts` (+ `altTextReviewSchema`, auth schemas) | model (validation) | transform | same file (`collectionFormSchema`, `inviteFormSchema`) | exact |
| `src/lib/action-result.ts` (copy only if needed) | utility | n/a | same file | exact |
| `src/lib/public-photo.ts` (`PublicPhoto = { id; alt }`) | model | transform | same file | exact |
| `src/lib/photo-queries.ts` (select `altText`, map to `alt`) | service | CRUD (cached read) | same file | exact |
| `src/app/(dashboard)/dashboard/photos/page.tsx` (badge, filter, Queue missing, focus-within) | component (server page) | CRUD | same file | exact |
| `src/app/(dashboard)/dashboard/photos/alt-text-review.tsx` (dialog, client) | component | request-response | `collection-form.tsx` (form) + `photo-actions.tsx` (dialog + toast) | role-match |
| `src/app/(dashboard)/dashboard/photos/queue-missing-button.tsx` | component | request-response | `photo-actions.tsx` `handleDelete` | role-match |
| `src/components/public/lightbox.tsx` (Radix rebuild) | component | event-driven | same file + `src/components/ui/dialog.tsx` | exact |
| `src/components/public/album-photo-grid.tsx`, `photo-grid-preview.tsx` (`alt`) | component | request-response | same files | exact |
| `src/components/dashboard/photo-library-picker.tsx` / `sortable-photo-grid.tsx` (focus-within) | component | event-driven | `sortable-photo-grid.tsx:165,174` | exact |
| `src/app/(auth)/login/page.tsx`, `forgot/page.tsx`, `reset/page.tsx`, `signup/signup-form.tsx` | component | request-response | `collection-form.tsx` + `invite-form.tsx` | role-match |
| `src/app/(auth)/field-validation.ts` (shrink) | utility | transform | same file | exact |
| `src/lib/theme-tokens.ts` | config | transform | `EMAIL_COLORS` in `src/lib/email-templates.ts` | exact |
| `src/app/icon.tsx`, `api/images/placeholder/[id]/route.ts` | component/route | transform | same files | exact |
| `src/components/ui/sonner.tsx` | component | n/a | same file (already compliant) | exact |
| `.github/workflows/hydration.yml` | config (CI) | event-driven (cron) | `.github/workflows/audit.yml` + `ci.yml` | exact |
| `scripts/hydration-check.mjs` | script | request-response | none (partial: `regen-thumbnails.ts` for pure-core/thin-shell split) | partial |
| `src/__tests__/lib/workflow-hygiene.test.ts` (edit) | test | n/a | same file | exact |
| `src/__tests__/lib/no-raw-colors.test.ts` (edit allowlist) | test | n/a | same file | exact |
| `src/__tests__/lib/theme-tokens.test.ts` | test | n/a | `email-template-colors.test.ts` | exact |
| `src/__tests__/lib/alt-text-worker.test.ts`, `alt-text-prompt.test.ts`, `alt-text-server.test.ts` | test | n/a | `src/__tests__/lib/thumbnail-regen.test.ts` | exact |
| `src/__tests__/lib/photo-alt-actions.test.ts` | test | n/a | `src/__tests__/lib/collection-actions.test.ts` | exact |
| `src/__tests__/lib/hydration-check.test.ts` | test | n/a | `thumbnail-regen.test.ts` (node env, pure fn) | role-match |
| `src/__tests__/components/lightbox.test.tsx`, `login-page.test.tsx`, `signup-form.test.tsx`, `alt-text-review.test.tsx` | test | n/a | `forgot-page.test.tsx`, `photo-actions.test.tsx` | exact |
| QUAL-07 deletions (`featured-recipes.ts`, `metric-card.tsx`, `widget-card.tsx`, `delete-button.tsx`, `postFormSchema`/`updateFormSchema`) | n/a | n/a | deletions only | n/a |
| QUAL-08 docs (STATE.md, PROJECT.md, `globals.css` comments; CLAUDE.md local only, never committed) | docs | n/a | RESEARCH stale-fact inventory | n/a |

## Pattern Assignments

### `prisma/schema.prisma` Photo columns (model, CRUD)

**Analog:** same model, `deletedAt` line (`prisma/schema.prisma:40`), nullable timestamp with trailing comment.

```prisma
  deletedAt     DateTime? // soft delete (DATA-06); null = live, set = in the Trash
```

Add six nullable columns in this style (D-17): `altText String?`, `captionSuggestion String?`, `altGeneratedAt DateTime?`, `altReviewedAt DateTime?`, `altRequestedAt DateTime?`, `altAttemptedAt DateTime?`. No index (19 rows). Run `bunx prisma generate` after. `schema-integrity.test.ts` must be extended to assert the six columns and an additive-only migration.

### `prisma/migrations/20261218120000_photo_alt_text/migration.sql` (migration)

**Analog:** `prisma/migrations/20261214120000_photo_soft_delete/migration.sql` (whole file). Copy header style, PRE-CHECK comment, additive `ALTER TABLE`.

```sql
-- Phase 47 (DATA-06, D-06): Photo soft-delete columns (deletedAt, deletedById) and the Trash lookup index.
-- Hand-authored; applied by the owner's go in plan 47-14 with `bunx prisma migrate deploy`, never automatically.
-- PRE-CHECK (read-only; informational, both columns must not exist yet):
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'Photo' AND column_name IN ('deletedAt', 'deletedById');

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "deletedById" TEXT;
```

Difference: this migration must be applied to production BEFORE deploying code that selects the columns (D-18 gate 1). Say so in the header. Never `db push`.

### `src/lib/alt-text-worker.ts` (service, batch) and `scripts/alt-text-worker.ts` (script)

**Analog:** `src/lib/thumbnail-regen.ts` (logic behind injected `IO`, summary object, code-only error logging) and `scripts/regen-thumbnails.ts` (thin wiring). Same split, same file names style, same test style.

**IO injection + required-env check** (`thumbnail-regen.ts:17-44`):
```typescript
export type RegenIO = {
  listPhotos(cursor: string | null, take: number): Promise<RegenPhoto[]>;
  getObject(key: string): Promise<Buffer>;
  putObject(key: string, body: Buffer): Promise<void>;
  build(source: Buffer): Promise<{ data: Buffer; width: number; height: number }>;
  log(line: string): void;
};
export const REGEN_REQUIRED_ENV = ["DATABASE_URL","R2_BUCKET","R2_ENDPOINT","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY"] as const;
export function missingRegenEnv(env: Record<string, string | undefined>): string[] {
  return REGEN_REQUIRED_ENV.filter((name) => !env[name]?.trim());
}
```
New worker: `AltWorkerIO` with `selectCandidates`, `getMediumObject(key)`, `generate(dataUrl)` (mocked `fetch`), `guardedWrite(...)`, `markAttempted(...)`, `log`. Reuse `missingRegenEnv`'s shape for a new `missingAltEnv` (names only).

**Per-item try/catch with code-only logging** (`thumbnail-regen.ts:89-95`):
```typescript
      } catch (err) {
        // Never log the raw message: SDK and network errors embed the R2 host,
        // and this output is pasted into SUMMARY files.
        const code = errorCode(err);
        summary.failed.push({ id: step.id, error: code });
        io.log(`failed ${step.id}: ${code}`);
      }
```
Import: `import { errorCode } from "@/lib/error-summary";` and `import { resolveImageKey } from "@/lib/images";` (`resolveImageKey(id, "medium")` gives `derived/{id}-medium.webp`; the library module must not import Prisma or the network, only types).

**Script wiring** (`scripts/regen-thumbnails.ts:22-33, 43-50, 54-65, 91-107`): relative imports (`../src/lib/...`, no `@/` in scripts), `prisma from "../src/lib/prisma"`, `getS3Client` from `../src/lib/images`, GetObject body drained via `for await (const chunk of resp.Body as Readable)`, names-only env error, `try { ... } finally { await prisma.$disconnect(); }`, and:
```typescript
main().catch((err) => {
  // Code only: Prisma and SDK messages can embed the Neon or R2 host.
  console.error(`regen-thumbnails failed: ${errorCode(err)}`);
  process.exit(1);
});
```
Also copy the header doc-comment idiom ("run from the main working tree only, never a worktree", dry-run flag). Add `--dry-run` and `--limit N` per RESEARCH A5. Guards: `scripts-guard.test.ts:9-10` forbids UUID and cuid literals in `scripts/*.ts` (selection must be query-driven); `bunfig.toml` preload makes `server-only` imports work under bun.

**Guarded write** (RESEARCH A2; copy the `updateMany` + count pattern from `collection-actions.ts:~314`): `prisma.photo.updateMany({ where: { id, deletedAt: null, altReviewedAt: null, altRequestedAt: readValue }, data: {...} })`, `count === 0` is a silent skip.

### `src/lib/alt-text-prompt.ts` (utility, transform)

**Analog:** zod schema style in `src/lib/schemas.ts` (trim + max). D-08 rules are string-pinned by `alt-text-prompt.test.ts`.
```typescript
// schemas.ts:28-35
export const collectionFormSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(TEXT_LIMITS.title, FIELD_TOO_LONG_MESSAGE),
  ...
```
New: `altResponseSchema = z.object({ alt: z.string().trim().min(1).max(250), caption: z.string().trim().min(1).max(200) })` and `z.toJSONSchema(...)` for `response_format`. Never send title or caption in the request (test pins it).

### `src/lib/alt-text-config.ts` (config)

**Analog:** `src/lib/cache-tags.ts` (plain constant, no directive, no server-only so client and tests import it).
```typescript
export const PUBLIC_PHOTOS_TAG = "public-photos";
```
Export `ALT_WORKER_INTERVAL_MINUTES = 15` and `GENERIC_ALT = "The Hudson Family photo"`. Used by UI copy, worker constants and a test that pins the plist `StartInterval` to `ALT_WORKER_INTERVAL_MINUTES * 60` (D-15). Check `no-constant-copies.test.ts` for rules about duplicating constants before adding string copies.

### `src/lib/photo-alt-actions.ts` (server actions, request-response)

**Analog:** `src/lib/collection-actions.ts` `setPhotoPublished` (lines 278-304) and its header (1-53). Order is `requireRole` -> zod `safeParse` -> `canEditPhoto` -> `updateMany` guarded by `NOT_DELETED` -> invalidate -> `actionOk()`.

**Imports** (`collection-actions.ts:1-28`, trim to what is used):
```typescript
"use server";

import prisma from "@/lib/prisma";
import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_PHOTOS_TAG } from "@/lib/cache-tags";
import { requireRole } from "@/lib/session";
import { actorFromSession, isAdminish, canEditPhoto } from "@/lib/permissions";
import { actionOk, actionError } from "@/lib/action-result";
import type { ActionResult } from "@/lib/action-result";
import { idSchema } from "@/lib/schemas";
import { NOT_DELETED } from "@/lib/soft-delete";
const EDIT_ROLES = ["owner", "admin", "member"];
```

**Core pattern** (`collection-actions.ts:278-304`):
```typescript
  const session = await requireRole(EDIT_ROLES);
  const pid = idSchema.safeParse(photoId);
  if (!pid.success || !flag.success) return actionError("INVALID_INPUT");
  const actor = actorFromSession(session);
  if (!isAdminish(actor)) {
    const photo = await loadPhoto(photoId);               // select { uploadedById, deletedAt }
    if (!photo || photo.deletedAt !== null) return actionError("NOT_FOUND");
    if (!canEditPhoto(actor, photo)) return actionError("PERMISSION_DENIED");
  }
  const { count } = await prisma.photo.updateMany({ where: { id: photoId, ...NOT_DELETED }, data: {...} });
  if (count === 0) return actionError("NOT_FOUND");
  await revalidateSurfaces();   // updateTag(PUBLIC_PHOTOS_TAG) + revalidatePath("/dashboard/photos")...
  return actionOk();
```
Notes: `reviewAltText` writes `altText`, `captionSuggestion`/`caption` (accepted), `altReviewedAt = now` and calls `updateTag(PUBLIC_PHOTOS_TAG)` (immediate). `retryAltText` sets `altRequestedAt = now`, `altReviewedAt = null` (RESEARCH A4). `queueMissingAltText` is owner/admin only: check `isAdminish(actor)` -> `PERMISSION_DENIED`, then `updateMany({ where: { deletedAt: null, altText: null, altReviewedAt: null }, data: { altRequestedAt: now } })`, return `actionOk({ queued: count })`. Unlike `setPhotoPublished`, a member who is not the uploader needs the `loadPhoto` check for every non-admin. Reuse existing codes: `PERMISSION_DENIED`, `NOT_FOUND`, `INVALID_INPUT`, `FIELD_TOO_LONG` (UI-SPEC: no new codes). Expected failures are RETURNED, never thrown (file header comment lines 34-39).

### `src/lib/schemas.ts` additions (validation)

**Analog:** `collectionFormSchema` and `inviteFormSchema` (`schemas.ts:28-35, 70-72`).
```typescript
export const inviteFormSchema = z.object({
  email: z.string().trim().pipe(z.email(INVITE_EMAIL_ERROR)),
});
```
Add `altTextReviewSchema` (alt trimmed 1..300, caption trimmed 0..200; messages from UI-SPEC: "Alt text is required", "Alt text must be 300 characters or fewer", "Caption must be 200 characters or fewer"). Add `loginFormSchema`, `signupFormSchema`, `forgotFormSchema`, `resetFormSchema` built from `AUTH_COPY` strings in `@/lib/auth-errors` (pure module, safe to import) and the rules in `src/app/(auth)/field-validation.ts:12-38` (EMAIL_PATTERN, min 8, max 128). Keep copy identical so `auth-errors.test.tsx`, `forgot-page.test.tsx`, `reset-page.test.tsx` stay green. Delete `postFormSchema`/`updateFormSchema` (QUAL-07; update `schemas.test.ts`).

### `src/lib/public-photo.ts` and `src/lib/photo-queries.ts` (alt plumbing)

**Analog:** same files. Current shape and mapping:
```typescript
export type PublicPhoto = { id: string };
// photo-queries.ts:43,50
        select: { photo: { select: { id: true } } },
  return collection.photos.map((cp) => ({ id: cp.photo.id }));
// photo-queries.ts:92
    select: { id: true },
```
Change to `PublicPhoto = { id: string; alt: string | null }`, select `altText: true` (never `title`, `caption`, `captionSuggestion`) in `getFeaturedPhotos`, `getPublicUncollectedPhotos`, `readPublicAlbumBySlug`, and map `alt: row.altText?.trim() || null` (UI-SPEC: components apply the generic fallback with `photo.alt ?? "The Hudson Family photo"`). Keep `"use cache: remote"` / `cacheTag(PUBLIC_PHOTOS_TAG)` / `cacheLife("hours")` blocks untouched. `PublicMemorialPhoto` stays as is. Update `public-exposure.test.ts` to allow exactly the `alt` field (T-48-21 tests stay green for title/caption).

### `src/app/(dashboard)/dashboard/photos/page.tsx` (server page)

**Analog:** itself. Excerpts to extend:

**searchParams + counts + pagination** (lines 30-68): extend the `searchParams` type with `alt?: string | string[]`, add count queries for `review`/`queued`/`missing` to the existing `Promise.all` (lines 44-51), and fold the filter into `where` (currently `NOT_DELETED`) for both `count` and `findMany`. Keep `redirect(pageHref(BASE_PATH, totalPages))` guard. Pagination base path must carry `?alt=`.

**Action row pill recipe** (lines 90-119): reuse the exact class string for inactive filter pills:
```tsx
className="text-sm text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg px-4 py-2 transition-colors"
```
(UI-SPEC pills use `px-3 py-1.5`.) Owner-only gating pattern: `{isOwner && (<Link ...>)}`; `Queue missing` uses `isAdminish(actor)` from `@/lib/permissions`.

**Card + hover-only actions bug to fix** (lines 168-184):
```tsx
<div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
  <PhotoActions photoId={photo.id} role={actor.role} isPhotoOwner={photo.uploadedById === actor.id} ... />
```
Replace the classes with the UI-SPEC string: `opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:opacity-100`. Footer (`p-2`, line 161) gets the badge button below the album label. Thumbnail alt (line 153) becomes `photo.altText || photo.title || "Photo"`. Server-action prop pattern for per-photo actions (lines 177-182): `{...(canDelete && { deleteAction: async () => { "use server"; return deletePhoto(photo.id); } })}` can be copied for passing review actions.

Existing test to extend: `src/__tests__/lib/dashboard-photos-page.test.tsx`.

### `src/app/(dashboard)/dashboard/photos/alt-text-review.tsx` (client dialog)

**Analogs:** `collection-form.tsx` (TanStack form with focus on invalid, toast on result) and `photo-actions.tsx` (Dialog + pending state + `actionErrorMessage`).

**Imports** (`collection-form.tsx:1-18`):
```typescript
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrorMessage, useZodForm } from "@/lib/form-utils";
import { actionErrorMessage, ACTION_FALLBACK_MESSAGE, type ActionResult } from "@/lib/action-result";
```
Add `Dialog*` from `@/components/ui/dialog` and `Textarea` from `@/components/ui/textarea` (`textarea.tsx` already exists; UI-SPEC says add only if absent, so no new file needed beyond optional `error`/aria wiring).

**Form + submit-invalid focus + result handling** (`collection-form.tsx:55-90`):
```typescript
  const form = useZodForm({
    defaultValues: { title: initial?.title ?? "", description: initial?.description ?? "" },
    schema: collectionFormSchema,
    onSubmit: async ({ value }) => {
      try {
        const result = await action({ ... });
        if (!result.ok) { toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE)); return; }
        toast.success("Collection updated");
      } catch { toast.error(ACTION_FALLBACK_MESSAGE); }
    },
    onSubmitInvalid: () => {
      const meta = form.state.fieldMeta;
      if (meta.title?.errors.length) titleRef.current?.focus();
      ...
```
**Pending-while-open dialog** (`photo-actions.tsx:166-193`): keep the dialog open while the action runs and close only on settle; `onClick={(e) => { e.preventDefault(); void handleDelete(); }}` plus `disabled={loading}` and a pending label (`"Moving..."` becomes `"Saving..."`/`"Queuing..."`). `router.refresh()` on success per UI-SPEC. Initial focus on the alt textarea via `onOpenAutoFocus`. Server actions are imported directly from `@/lib/photo-alt-actions` in client components (as `photo-actions.tsx:27-30` does with `collection-actions`).

### `src/app/(dashboard)/dashboard/photos/queue-missing-button.tsx` (client)

**Analog:** `photo-actions.tsx` `handleDelete` (lines 67-83): try/`result.ok`/`toast.error(actionErrorMessage(...))`/`catch -> ACTION_FALLBACK_MESSAGE`/`finally setLoading(false)`. Use `plural()` from `@/lib/utils` for `Queued {n} photo(s)` copy (`page.tsx:19,72` imports it). `Button variant="outline" size="sm"` from `@/components/ui/button`.

### `src/components/public/lightbox.tsx` (Radix rebuild)

**Analog:** itself (preserve behaviour) on `src/components/ui/dialog.tsx` (primitive; `showCloseButton` prop already exists at `dialog.tsx:50-57`, so no primitive change is needed).

**Preserve** (current file): swipe handlers lines 61-85; `hasPrev`/`hasNext`/`goNext`/`goPrev` lines 23-33 (no wrap); `Image` props lines 174-183 (`unoptimized`, `width=1200 height=800`, `draggable={false}`). **Remove** the document keydown listener, `document.body.style.overflow`, and the outer `onClick={onClose}` wrappers (lines 35-59, 88-94, 170-172); Radix supplies Escape, scroll lock, focus trap and focus return. **Change**: `alt={photo.alt ?? GENERIC_ALT}` (was line 176 `alt="The Hudson Family photo"`); `aria-label="Close lightbox"` becomes `"Close photo viewer"` per UI-SPEC (update any test); counter in a `role="status"` region.

**Skeleton** (RESEARCH + UI-SPEC):
```tsx
<Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
  <DialogContent showCloseButton={false} className="fixed inset-0 max-w-none translate-x-0 translate-y-0 rounded-none border-0 bg-overlay/95 p-0 text-overlay-foreground motion-reduce:animate-none"
    onKeyDown={(e) => { if (e.key === "ArrowLeft") goPrev(); if (e.key === "ArrowRight") goNext(); }}
    onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd}>
    <DialogTitle className="sr-only">Photo viewer</DialogTitle>
    <DialogDescription className="sr-only">Photo {i} of {n}. Use the left and right arrow keys to move between photos.</DialogDescription>
```
Note `DialogContent` has a built-in `top-[50%] left-[50%] ... sm:max-w-lg` (dialog.tsx:64); the override must also neutralize `top/left`, `sm:max-w-lg` (`sm:max-w-none`) and `gap-4` through `cn`/tailwind-merge. Controls: `Button variant="ghost" size="icon"` with `size-11` from `@/components/ui/button`; icons from `lucide-react` (`X`, `ChevronLeft`, `ChevronRight`). Grid openers in `album-photo-grid.tsx:20-24` are already real `<button>`s; add `aria-label="View photo {i} of {n}"`. Props `photos: PublicPhoto[]` flow through unchanged (now `{id, alt}`). Test pattern: render in portal, `screen.getByRole("dialog", { name: "Photo viewer" })`; background queries need `{ hidden: true }`.

### `album-photo-grid.tsx` / `photo-grid-preview.tsx` (alt sites)

Change `alt="The Hudson Family photo"` (`album-photo-grid.tsx:27`, `photo-grid-preview.tsx:21`) to `alt={photo.alt ?? GENERIC_ALT}`. Existing tests (`album-photo-grid.test.tsx`, `public-photo-pages.test.tsx:103`) query by the generic alt; component-level `??` default keeps `{ id }` fixtures passing.

### `photo-library-picker.tsx` / `sortable-photo-grid.tsx` (keyboard visibility)

**Analog:** `src/components/dashboard/sortable-photo-grid.tsx` lines ~165,174 already use `focus-visible:opacity-100` on controls; add `group-focus-within:opacity-100` for consistency. Fix `photo-library-picker.tsx:91` (the `<span>` inside a button) by making the control a real focusable element (RESEARCH "Keyboard-visible photo actions"). Tests: extend `photo-actions.test.tsx` / `sortable-keyboard.test.tsx` to assert the wrapper class contains `group-focus-within:opacity-100` and no hover-only visibility remains.

### Auth forms: `login/page.tsx`, `forgot/page.tsx`, `reset/page.tsx`, `signup/signup-form.tsx` (QUAL-05/06)

**Analogs:** `invite-form.tsx` (labeled `Input` + `useZodForm` field render) and `collection-form.tsx` (`onSubmit` + `onSubmitInvalid`). Current forms use `useState` + `field-validation.ts` + raw `<input>` with no labels (e.g. `login/page.tsx:129-166`).

**Labeled field via the shared `Input`** (`invite-form.tsx:75-99`; `ui/input.tsx` renders `<label htmlFor>` and wires `error` -> `aria-invalid` + `aria-describedby`):
```tsx
<form.Field name="email">
  {(field) => {
    const showError = field.state.meta.errors.length > 0 &&
      (field.state.meta.isBlurred || form.state.submissionAttempts > 0);
    return (
      <Input id="invite-email" label="Email" type="email" name="email" required autoComplete="off"
        value={field.state.value} onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur} aria-invalid={showError || undefined} ... />
```
Use `error={showError ? fieldErrorMessage(field.state.meta.errors) : undefined}`. Keep `noValidate`, `name`, `autoComplete`, placeholders (existing tests use `getByPlaceholderText`, `forgot-page.test.tsx:36`), and the existing `AuthAlert`/`FieldError` for form-level alerts (`auth-alert.tsx`). Submit button: `<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting]}>` with idle labels unchanged and pending copy `Signing in...`, `Sending...`. Preserve all submit logic verbatim: Better Auth calls, `isRateLimitedError`, `normalizeAuthErrorCode`, unverified flow (`login/page.tsx:71-107`), enumeration-safe forgot flow (`forgot/page.tsx:48-51`). Note the existing `useZodForm` wrapper validates `onChange`; `onSubmit`/`onSubmitInvalid` are supported (`form-utils.tsx:14-29`), first-invalid focus replaces `reportFieldErrors`. After migration remove dead exports in `field-validation.ts` (QUAL-07) but keep `PASSWORD_MIN_LENGTH`/`MAX` if tests import them. Visual decision: `Input` is the h-9 shadcn style, unlike `fieldClass()`; UI-SPEC says labels via the shared field components, so adopt `Input`.

### `src/lib/theme-tokens.ts` + `icon.tsx` + placeholder route (QUAL-04)

**Analog:** `EMAIL_COLORS` in `src/lib/email-templates.ts` pinned by `email-template-colors.test.ts`. Reuse the exact `rootTokens()` parser (`email-template-colors.test.ts:14-21`):
```typescript
function rootTokens(css: string): Record<string, string> {
  const block = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '';
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)) out[m[1]] = m[2].toLowerCase();
  return out;
}
```
and the assertion shape `expect(EMAIL_COLORS).toEqual({ background: t['background'], ... })` (line 45). New `src/lib/theme-tokens.ts` (no `server-only`) exports `PRIMARY`, `PRIMARY_FOREGROUND`, `MUTED`, `TEXT_DIM`; `src/app/icon.tsx` lines 9-10 import them instead of local literals. Verify `--muted` and `--text-dim` are 6-digit hex in `:root` first (placeholder route comment claims `#f0e7d6`, `#9a8c7c`). Then in `no-raw-colors.test.ts:12-20` remove `'app/icon.tsx'` and the placeholder route from `LITERAL_COLOR_ALLOWLIST` and add `'lib/theme-tokens.ts': 'Satori/SVG token mirror pinned to globals.css by theme-tokens.test.ts'`. `ui/sonner.tsx` is already `theme="light"` with only `var(--...)` values (lines 12, 28-41): add a regression test, no code change. UI-SPEC also asks for a `success` contrast check at 4.5:1 in this test; if it fails, per UI-SPEC keep `popover-foreground` text.

### `.github/workflows/hydration.yml` (CI, cron)

**Analog:** `.github/workflows/audit.yml` (header comment style, `on:`/`concurrency`/`permissions` layout, steps) and `ci.yml` (`setup-node` SHA, `bun install`). Pinned lines to copy exactly:
```yaml
        uses: actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10 # v6.0.3
        with:
          persist-credentials: false
        uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0
        with:
          bun-version: 1.4.5
        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 26.x
```
`audit.yml:10-22` for `on:` (cron comment "off the top of the hour"; this one must not be minute 0 and not `17 6`), `permissions:\n  contents: read` top-level, `timeout-minutes`. Add job-level `permissions: contents: read` + `issues: write` (the only `: write` allowed, D-12). Issue open/comment/close via `actions/github-script@d746ffe35508b1917358783b479e04febd2b8f71 # v9.0.0` (full design in RESEARCH "hydration.yml"). Issue text per UI-SPEC Surface 5 (title `Production hydration check failed`, fixed bodies). Do not write `gh issue`, `secrets`, or `${{ github.event... }}`/`inputs`/`github.actor` in `run:` lines.

### `src/__tests__/lib/workflow-hygiene.test.ts` (edit)

**Analog:** itself. Change the blanket write ban at lines 143-152:
```typescript
  it("has read-only top-level permissions", () => {
    for (const w of workflows) {
      expect(w.code, `${w.file}: permissions`).toMatch(/^permissions:\s*\n\s+contents: read/m);
      expect(w.code.includes(": write"), `${w.file}: write permission`).toBe(false);
```
to: top-level `contents: read` required everywhere; `: write` allowed only as exactly one `issues: write`, in `hydration.yml`, on a line indented >= 6 spaces. Update line 34-38 (`has at least the ci and audit workflows`) to include `hydration.yml`. Add a `runs the hydration monitor...` test modelled on lines 166-174 (`wf("hydration.yml")`, regexes for `schedule`/`workflow_dispatch`, no `pull_request`/`push`, minute not 0, pinned github-script, `bun install --frozen-lockfile --ignore-scripts`). The existing banned list (lines 65-80, includes `gh issue`) and pinned-SHA regex (line 47: `uses: [\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+`) apply to the new file automatically.

### `scripts/hydration-check.mjs` + `hydration-check.test.ts`

Partial analog: pure-core / thin-shell split from `thumbnail-regen.ts` vs `regen-thumbnails.ts`. Export a pure `evaluate({ isArray, nextFLength, rocketScripts, title })` (RESEARCH snippet) and test it in `src/__tests__/lib/hydration-check.test.ts` with `// @vitest-environment node` (first line, as in `thumbnail-regen.test.ts:1`). Run under `node`, not bun. Add `playwright` as exact-pinned devDependency (`bun add -d -E`, Safe Chain 48h, owner checkpoint).

### Worker tests (`alt-text-worker.test.ts` etc.)

**Analog:** `src/__tests__/lib/thumbnail-regen.test.ts`: `// @vitest-environment node`, `makeIO(...)` factory returning `{ io, events, logs }` with `vi.fn` members and `overrides`, `describe` per exported function, assertions on event order and log lines (no raw error messages). For the `fetch` call use `vi.stubGlobal("fetch", ...)` or inject `generate` in the IO. Guard tests: `scripts-guard.test.ts` (auto-covers new `scripts/*.ts`), plus a new guard asserting no `ai`/`@ai-sdk` dependency and no `AI_GATEWAY` string in `src/` or `scripts/`, and that the upload route imports nothing alt-text related.

### `photo-alt-actions.test.ts`

**Analog:** `src/__tests__/lib/collection-actions.test.ts:1-70`: hoist `vi.mock('next/cache', ...)` with `updateTag`/`revalidateTag`/`revalidatePath` spies, `vi.mock('@/lib/session', ...)` with `mockRequireRole`, `vi.mock('@/lib/auth', ...)`, `import '../mocks/prisma'` and `prismaMock`, `fakeSession`/`adminSession` fixtures, and assert `mockUpdateTag` called with `PUBLIC_PHOTOS_TAG`.

### Component tests (`login-page`, `signup-form`, `alt-text-review`, `lightbox`)

**Analogs:** `forgot-page.test.tsx:1-40` (hoisted `authMocks`, `vi.mock('next/navigation')`, `vi.mock('@/lib/auth-client')`, `fillAndSubmit` helper, `cleanup` in `afterEach`) and `photo-actions.test.tsx:1-20` (hoisted action mocks and `vi.mock('sonner', () => ({ toast }))`). New label tests use `getByLabelText`.

## Shared Patterns

### Server actions: role -> zod -> ActionResult
**Source:** `src/lib/collection-actions.ts:1-53, 278-304`; `src/lib/action-result.ts:27-48, 67-71`
**Apply to:** `photo-alt-actions.ts`. Return codes, never throw expected failures; `updateTag(PUBLIC_PHOTOS_TAG)` for review accepts (reads become immediate, D-16).

### Soft-delete filter on every query
**Source:** `src/lib/soft-delete.ts:11-15` (`NOT_DELETED`, `PUBLIC_PHOTO`)
**Apply to:** worker selection and write, queue actions, dashboard counts. `deletedAt: null` always.

### Permissions reuse
**Source:** `src/lib/permissions.ts:15-22, 39-42`
```typescript
export function canEditPhoto(actor: Actor, photo: { uploadedById: string }): boolean {
  return isAdminish(actor) || photo.uploadedById === actor.id;
}
```
**Apply to:** `reviewAltText`, `retryAltText` (D-07, no new permission concept); `isAdminish` for `queueMissingAltText`.

### Log-safe errors
**Source:** `src/lib/error-summary.ts:10-20` (`errorCode`)
**Apply to:** worker core, script `main().catch`, server lifecycle helper. Never log raw messages, keys, hosts, or env values.

### Forms
**Source:** `src/lib/form-utils.tsx:14-50` (`useZodForm`, `fieldErrorMessage`), `src/components/ui/input.tsx` (label/error), `collection-form.tsx`, `invite-form.tsx`
**Apply to:** all migrated auth forms and the review dialog. Never `react-hook-form`.

### Toasts and error copy
**Source:** `photo-actions.tsx:67-83`
```typescript
if (!result.ok) { toast.error(actionErrorMessage(result.error, ACTION_FALLBACK_MESSAGE)); return; }
...
} catch { toast.error(ACTION_FALLBACK_MESSAGE); }
```

### Alert tokens
**Source:** `src/app/(auth)/auth-alert.tsx` (`bg-destructive/10 border border-destructive/25 text-destructive`, `bg-success/10 border border-success/25 text-success`). Use for the worker-failure alert in the dialog.

### Color guard
**Source:** `src/__tests__/lib/no-raw-colors.test.ts:12-33`. New `.tsx` must contain no hex/rgb/hsl/oklch literal and no raw palette class. Also `no-gradients.test.ts`.

### Public exposure
**Source:** `src/lib/public-photo.ts` header ("Never add user ids or R2 object keys"), `public-exposure.test.ts`. Public components get `{ id, alt }` only.

### Server-only modules
`src/lib/prisma.ts`, `images.ts`, etc. begin with `import "server-only"`; Bun scripts rely on `bunfig.toml` preload. Pure modules (`alt-text-worker.ts`, `alt-text-prompt.ts`, `alt-text-config.ts`, `theme-tokens.ts`) must import neither Prisma nor `server-only` so tests and client components can use them. If a new module under `src/lib` imports Prisma/R2, check `server-only-guard.test.ts`.

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `src/lib/alt-text-server.ts` (spawn mlx-vlm per run, poll `/health`, kill in `finally` and on signals, refuse busy port 8082) | service | event-driven (child process) | No child-process lifecycle code exists. Use RESEARCH A1 "Per-run lifecycle" and inject `spawn`/`fetch` so a fake can be tested (`--host 127.0.0.1` always, never `0.0.0.0`). Follow the `IO` injection style of `thumbnail-regen.ts`. |
| `scripts/hydration-check.mjs` | script | request-response (Playwright) | No browser automation and no `.mjs` script exist. Use RESEARCH "scripts/hydration-check.mjs (shape)". `.mjs` is not scanned by `scripts-guard.test.ts` (`.ts` only) but is linted by ESLint. |
| launchd plist (and optional committed template + `alt-text-plist.test.ts`) | config | n/a | No plist in the repo. Use RESEARCH A5 verbatim; if a template is committed it must hold placeholders only; test pins `StartInterval` to `ALT_WORKER_INTERVAL_MINUTES * 60`, absolute paths, `--env-file`, never `0.0.0.0`/8081. |

## Metadata

**Analog search scope:** `src/lib`, `src/components/{ui,public,dashboard}`, `src/app/(auth)`, `src/app/(dashboard)/dashboard/{photos,members}`, `scripts`, `.github/workflows`, `prisma`, `src/__tests__/{lib,components}`
**Files scanned:** about 45 read in full or in targeted ranges
**Pattern extraction date:** 2026-12-18
**Notes for planner:** no `.env*` files were read. `src/components/ui/textarea.tsx` and `DialogContent showCloseButton` already exist, so the UI-SPEC "additive primitive changes" need no primitive edits (only optional `Textarea` error wiring). `collection-form.tsx` and `invite-form.tsx` are already TanStack; the remaining QUAL-05 work is login, signup, forgot, reset (the upload form has no `<form>`; decide at plan time).
