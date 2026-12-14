---
phase: 47-correctness-data-integrity
plan: 07
subsystem: collections-forms
tags: [forms, tanstack-form, zod, slugs, a11y]
requires:
  - "47-06 (collection-actions.ts state after the sortOrder work)"
provides:
  - "src/lib/slug.ts: slugify, RESERVED_SLUGS, isReservedSlug, pickSlug (pure)"
  - "createCollection: reserved slug -> SLUG_RESERVED; collision -> base-2, base-3, ...; empty slug -> album; bounded 10-attempt P2002 retry -> SLUG_TAKEN"
  - "SLUG_RESERVED in ACTION_ERROR_CODES and ACTION_ERROR_COPY"
  - "useZodForm optional onSubmit / onSubmitInvalid; fieldErrorMessage helper"
  - "Input: aria-invalid + aria-describedby tied to the error paragraph id"
  - "CollectionForm: readable errors, canSubmit/isSubmitting gating, pending labels, inline server title errors, focus on first invalid field"
affects: [47-11, 47-21]
tech-stack:
  added: []
  patterns:
    - "TanStack Form submit: `useZodForm({ onSubmit, onSubmitInvalid })` + `await form.handleSubmit()`; submit button inside `<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>`"
    - "Field error display gate: `field.state.meta.isBlurred || form.state.submissionAttempts > 0`, message via `fieldErrorMessage(field.state.meta.errors)`"
key-files:
  created:
    - src/lib/slug.ts
    - src/__tests__/lib/slug.test.ts
  modified:
    - src/lib/collection-actions.ts
    - src/lib/action-result.ts
    - src/__tests__/lib/collection-actions.test.ts
    - src/__tests__/lib/action-result.test.ts
    - src/lib/form-utils.tsx
    - src/components/ui/input.tsx
    - src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx
    - src/__tests__/components/collection-form.test.tsx
    - src/__tests__/components/ui.test.tsx
decisions:
  - "createCollection re-reads `slug startsWith base` on every attempt and unions it with the slugs this call already lost to P2002, so a stale read can never hand back the same candidate"
  - "A title that slugifies to nothing is created as `album` (or `album-2` ...), so createCollection no longer returns TITLE_REQUIRED for that case; TITLE_REQUIRED stays for a blank title"
  - "useZodForm also accepts `onSubmitInvalid`: focusing the first invalid field without reading `form.state.isValid` after submit"
  - "Input merges a caller `aria-describedby` with the error id and passes a caller `aria-invalid` through when there is no `error` prop (invite form keeps its own wiring)"
metrics:
  duration: 5min
  completed: 2026-12-14
  tasks: 3
  files: 11
---

# Phase 47 Plan 07: collection form errors and safe album slugs Summary

The collection form now shows the zod messages (never `[object Object]`), cannot submit invalid input, and reports slug problems under Title. Album slugs fold diacritics, fall back to `album`, take the lowest free `-N` suffix on collision, survive create races with a bounded retry, and can never claim the `featured` or `memorial` surface slugs (DATA-03; audit BUG-03, BUG-04).

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 368407f | `feat(47-07): slug module with diacritic folding, album fallback and reserved surfaces` |
| 2 | c13232f | `fix(47-07): unique, safe album slugs with a reserved-slug error` |
| 3 | ffc08ca | `fix(47-07): collection form shows readable errors and gates submit on canSubmit` |

## What changed

**slug.ts (new, pure: no directive, no server-only)**
- `slugify(title)`: `normalize("NFKD")`, strip `\p{M}`, lowercase, `[^a-z0-9]+` -> `-`, trim edge dashes, cap 60, re-trim a trailing dash; empty -> `album`.
- `RESERVED_SLUGS = [FEATURED_SLUG, "memorial"] as const`; `isReservedSlug` is an exact match (`featured-2` is allowed).
- `pickSlug(base, taken)`: `base` if free, else the lowest `base-N` (N >= 2).

**collection-actions.ts / action-result.ts**
- Local `slugify` removed. `createCollection` keeps the trim, TITLE_REQUIRED and FIELD_TOO_LONG checks, then:
  - `base = slugify(title)`; `isReservedSlug(base)` -> `SLUG_RESERVED` with no reads or writes.
  - Up to 10 attempts: read `findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })`, add the slugs lost so far, `pickSlug`, `create`. P2002 adds the slug to the lost set and retries; any other error rethrows. Revalidation runs only on success.
  - After 10 lost races -> `SLUG_TAKEN`.
- `updateCollection` still never writes the slug.
- `SLUG_RESERVED` code and copy `That title is reserved for a site page. Choose a different title.` added beside `SLUG_TAKEN`.

**form-utils.tsx**
- `useZodForm` takes optional `onSubmit({ value })` and `onSubmitInvalid({ value })`, passed to `useForm`. The invite form passes neither and behaves as before.
- `fieldErrorMessage(errors)`: strings and `{ message }` entries, empties dropped, deduped, joined with `, `; `undefined` when nothing remains.

**input.tsx**
- With `error`: `aria-invalid="true"`, `aria-describedby` includes `{id}-error`, and the error `<p>` gets that id. The id base is the `id` prop, else the label-derived id, else `React.useId()`. A caller `aria-describedby` is kept in front of the error id. Classes and markup otherwise unchanged.

**collection-form.tsx (UI-SPEC Surface 3)**
- `useZodForm({ onSubmit, onSubmitInvalid })` and `await form.handleSubmit()` replace the racy `isValid` read and the local `isPending` state.
- Errors show when `isBlurred || submissionAttempts > 0`, via `fieldErrorMessage`.
- Submit sits in `<form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>`, `disabled={!canSubmit || isSubmitting}`; labels `Creating...` / `Saving...` while submitting, idle labels unchanged.
- `onSubmitInvalid` focuses Title when it has errors, else Description.
- Server `SLUG_RESERVED`, `SLUG_TAKEN`, `TITLE_REQUIRED`, `FIELD_TOO_LONG` set a local `serverError` shown through `Input error`, focus Title, no toast; the next Title change clears it. Every other code still toasts once.
- Description: `<p id="description-error">`, textarea `aria-invalid` / `aria-describedby="description-error"` and `border-destructive` in error. Theme tokens only. No slug field or preview.

## Verification

| Gate | Result |
|------|--------|
| Baseline (end of 47-06) | 87 files / 1491 tests |
| Task 1 verify (slug) | 14/14 |
| Task 1 P-GATE | typecheck clean, lint clean, 88 files / 1505 tests |
| Task 2 verify (collection-actions + action-result) | 188/188 |
| Task 2 P-GATE | typecheck clean, lint clean, 88 files / 1520 tests |
| Task 3 verify (collection-form + ui) | 61/61 |
| Task 3 P-GATE | typecheck clean, lint clean, 88 files / 1542 tests (includes the invite form in member-actions.test.tsx) |
| Final gate with this SUMMARY present | typecheck clean, lint clean, 88 files / 1542 tests |

No warnings or act() notices in any full-suite output.

Acceptance greps:
- `slug.ts`: `server-only\|use server` 0; `FEATURED_SLUG` 2
- `collection-actions.ts`: `function slugify` 0; `pickSlug` present
- `action-result.ts`: `SLUG_RESERVED` 2
- `collection-form.tsx`: `errors.join(", ")` 0; `form.state.isValid` 0; `canSubmit` 3
- `input.tsx`: `aria-invalid` 4

RED check for Task 3: with the committed-before `collection-form.tsx` and `input.tsx` swapped back in from `git show HEAD:` (restored from a scratch copy afterwards, never stash), 16 of the new tests failed: every validation, server-field-error, pending-label and Input a11y case. The two that pass on old code (re-enable after a valid title, PERMISSION_DENIED toast) are regression guards.

## Deviations from Plan

**1. [Rule 3 - Blocking] `useZodForm` also takes `onSubmitInvalid`**
- **Issue:** UI-SPEC requires focus on the first invalid field after a failed attempt, and acceptance forbids reading `form.state.isValid` in the form. TanStack calls `onSubmitInvalid` synchronously from `handleSubmit` with the field metas already populated.
- **Fix:** optional `onSubmitInvalid` beside `onSubmit`, same pass-through pattern; existing callers unaffected.
- **Commit:** ffc08ca

**2. [Rule 2 - Correctness] Input keeps caller aria props**
- **Issue:** destructuring `aria-invalid` / `aria-describedby` to add the error wiring would otherwise drop or override a caller's values (the invite form sets both explicitly).
- **Fix:** caller `aria-describedby` is merged ahead of the error id; caller `aria-invalid` passes through when there is no `error`. Tests cover both.
- **Commit:** ffc08ca

**3. [Plan intent] Two existing createCollection tests updated**
- `'日本'` (slugifies to empty) used to expect TITLE_REQUIRED; it now expects a create with slug `album`.
- `create P2002 -> SLUG_TAKEN` now asserts the 10-attempt budget (`create` called 10 times).
- Every createCollection `beforeEach` now sets `collection.findMany` to `[]`.
- **Commit:** c13232f

## TDD Gate Compliance

The plan prescribes one commit per task (three commits), so no separate `test(...)` RED commits exist. Tasks 1 and 2 add new behavior whose tests could not pass without the implementation (new module, new error code, retry). Task 3's RED state was proven by the swap-back run above.

## Test flakes

None. Every `bun run test` run exited 0; outputs captured to the session scratchpad.

## Known Stubs

None.

## Threat Flags

None. Mitigated as planned:
- T-47-25: reserved slugs rejected after NFKD folding and punctuation collapse (`Featured!`, `FEATURED`, `Mémorial` covered); `/photos` holds only `[album]/`.
- T-47-26: the slug is derived on the server from the zod-validated title; charset `[a-z0-9-]`, 60-char cap; the client never sends a slug.
- T-47-27: 10-attempt bound, then SLUG_TAKEN, no revalidation on failure.
- T-47-28: accepted; inline messages are fixed copy strings.

## State updates

STATE.md edited by hand (position 7/21, 47-07 decision), as in earlier 47 plans; `roadmap.update-plan-progress 47` ticked 47-07 and set 7/21. DATA-03 stays Pending in REQUIREMENTS.md: 47-19 carries the owner UAT for the collection form and slug handling.

## Self-Check: PASSED

- FOUND: src/lib/slug.ts, src/__tests__/lib/slug.test.ts, src/lib/collection-actions.ts, src/lib/action-result.ts, src/lib/form-utils.tsx, src/components/ui/input.tsx, src/app/(dashboard)/dashboard/photos/albums/collection-form.tsx
- FOUND: 368407f, c13232f, ffc08ca
