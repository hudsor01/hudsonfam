---
phase: 47-correctness-data-integrity
plan: 08
subsystem: dashboard-photos
tags: [pagination, dashboard, shadcn, a11y]
requires:
  - "47-04 (Photos page list/count on NOT_DELETED, createdAt then id ordering)"
  - "47-07 (clean tree at 0978c82)"
provides:
  - "src/lib/pagination.ts: DASHBOARD_PAGE_SIZE (48), parsePageParam, totalPagesFor, pageItems, pageHref (pure, client-safe)"
  - "plural(n, noun, pluralNoun?) in src/lib/utils.ts"
  - "PaginationLink renders next/link; no href -> role=link aria-disabled span"
  - "DashboardPagination server component (Photos now, Trash in 47-10)"
  - "Dashboard Photos page: ?page= at 48 per page, out-of-range redirect, plural subtitle"
affects: [47-10, 47-19]
tech-stack:
  added: []
  patterns:
    - "Dashboard list paging: `parsePageParam((await searchParams).page)`, count first, `redirect(pageHref(base, totalPages))` when `total > 0 && page > totalPages`, then `findMany({ skip: (page - 1) * DASHBOARD_PAGE_SIZE, take: DASHBOARD_PAGE_SIZE })`"
    - "`<DashboardPagination basePath page totalPages />` below the grid; renders nothing for one page"
key-files:
  created:
    - src/lib/pagination.ts
    - src/components/dashboard/dashboard-pagination.tsx
    - src/__tests__/lib/pagination.test.ts
    - src/__tests__/lib/plural.test.ts
    - src/__tests__/components/dashboard-pagination.test.tsx
    - src/__tests__/lib/dashboard-photos-page.test.tsx
  modified:
    - src/lib/utils.ts
    - src/components/ui/pagination.tsx
    - src/app/(dashboard)/dashboard/photos/page.tsx
decisions:
  - "The Photos page counts first (in parallel with the collections read), redirects an out-of-range page, then runs the list query, so findMany never runs with an out-of-range or huge offset; one extra round-trip versus the RESEARCH all-parallel sketch"
  - "The disabled boundary span carries role=\"link\" so its aria-label (Go to previous/next page) is valid ARIA and it is announced as a disabled link; not focusable"
  - "pageItems keeps an ellipsis that hides exactly one page (UI-SPEC: dropped only when it would hide no page)"
metrics:
  duration: 4min
  completed: 2026-12-14
  tasks: 2
  files: 9
---

# Phase 47 Plan 08: dashboard photo pagination Summary

The dashboard Photos page now pages through the whole library at 48 per page via `?page=` on the installed shadcn Pagination, with no 60-photo cap (DATA-02; audit BUG-02). Page 1 is the bare path, junk values fall back to page 1, a page past the end redirects to the last page, and the subtitle reads `1 photo` / `N photos · Page p of N`.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | fe727d9 | `feat(47-08): shared dashboard pagination on the shadcn primitive` |
| 2 | 0b247d4 | `fix(47-08): dashboard photos page paginates with no 60-photo cap` |

## What changed

**pagination.ts (new, pure)**
- `DASHBOARD_PAGE_SIZE = 48`, never read from the request.
- `parsePageParam`: first value of a string or array, `z.coerce.number().int().min(1).catch(1)`. Missing, `""`, `abc`, `0`, `-2`, `2.5` all give 1.
- `totalPagesFor(total, size = 48)`: `max(1, ceil(total / size))`.
- `pageItems(page, totalPages)`: every page up to 7; otherwise the sorted unique set `{1, p-1, p, p+1, N}` clamped to `[1, N]`, with `"ellipsis"` only between numbers more than 1 apart.
- `pageHref(base, page)`: page 1 is `base`, else `base?page=N`.

**utils.ts**: `plural(n, noun, pluralNoun = noun + "s")`.

**ui/pagination.tsx (UI-SPEC additive)**
- `PaginationLink` renders `next/link` `Link`; props are `Link` props with `href` optional plus `isActive` and `size`.
- Without `href`: `<span role="link" aria-disabled="true">` with the same button classes plus `pointer-events-none opacity-50`, keeping the caller's `aria-label`.
- Every export kept; Previous/Next labels unchanged. No other consumer (the data table uses TanStack paging, not this primitive).

**dashboard-pagination.tsx (new, server component)**
- `null` when `totalPages <= 1`; `<Pagination className="mt-8" aria-label="Photo pages">`.
- Previous, numbers and ellipses (`hidden sm:block`), a `sm:hidden` `Page {p} of {N}` item (`text-sm text-muted-foreground`), Next. Active page `isActive` (outline, `aria-current="page"`). Previous on page 1 and Next on the last page get no href.

**photos/page.tsx**
- `PhotosPage({ searchParams })`; `connection()` then `requireRole(["owner","admin","member"])` unchanged, then the page parse.
- `photo.count({ where: NOT_DELETED })` with the collections read, then the redirect check (only when total > 0), then `findMany` with `where: NOT_DELETED`, `orderBy: [{ createdAt: "desc" }, { id: "desc" }]`, `skip: (page - 1) * 48`, `take: 48`.
- Subtitle via `plural`, plus ` · Page p of N` when paged; `DashboardPagination` below the grid. Trash link and owner empty-state line stay for 47-10.

## Verification

| Gate | Result |
|------|--------|
| Baseline (end of 47-07) | 88 files / 1542 tests |
| Task 1 RED (new tests, no implementation) | 3 files failed (modules/export missing) |
| Task 1 verify (pagination, plural, dashboard-pagination) | 34/34 |
| Task 1 P-GATE | typecheck clean, lint clean, 91 files / 1576 tests |
| Task 2 RED (new test, old page) | 11 of 13 failed; the 2 that passed (connection/role order, empty-library no redirect) are regression guards |
| Task 2 verify (dashboard-photos-page + soft-delete-filters) | 31/31 |
| Task 2 P-GATE | typecheck clean, lint clean, 92 files / 1589 tests |
| Final gate with this SUMMARY present | typecheck clean, lint clean, 92 files / 1589 tests |

Acceptance greps:
- `ui/pagination.tsx`: `next/link` 1, `aria-disabled` 2
- `dashboard-pagination.tsx`: `"use client"` 0
- `photos/page.tsx`: `take: 60` 0, `DashboardPagination` 2, `photos total` 0

## Deviations from Plan

**1. [Rule 2 - Correctness] Count before the list query**
- **Issue:** with the list query in parallel with the count (RESEARCH sketch), an out-of-range `?page=` (up to `Number.MAX_SAFE_INTEGER`) would run `findMany` with a huge offset before the redirect (T-47-30).
- **Fix:** count and collections in parallel, redirect, then `findMany`. Tests assert `findMany` is not called on a redirect.
- **Commit:** 0b247d4

**2. [Rule 2 - A11y] `role="link"` on the disabled boundary span**
- **Issue:** `aria-label` is prohibited on a generic `span`, so the "Go to previous/next page" name would be invalid ARIA on the disabled boundaries.
- **Fix:** the span gets `role="link"` alongside the specified `aria-disabled="true"`; still no href, not focusable.
- **Commit:** fe727d9

## TDD Gate Compliance

The plan prescribes one commit per task (two commits), so no separate `test(...)` RED commits exist. Both RED states were proven by running the new tests before the implementation (outputs in the session scratchpad).

## Test flakes

None. Every `bun run test` run exited 0.

## Known Stubs

None.

## Threat Flags

None. Mitigated as planned:
- T-47-29: zod coerce int >= 1 with `.catch(1)` on the first value; skip computed server-side.
- T-47-30: page size fixed at 48 server-side; out-of-range pages redirect before the list query.
- T-47-31: `requireRole` stays in the page, same role list, still before any query (dashboard-auth-checks green).

## State updates

STATE.md edited by hand (position 8/21, 47-08 decision); `roadmap.update-plan-progress 47` run. DATA-02 stays Pending in REQUIREMENTS.md: 47-19 lists it for the owner UAT.

## Self-Check: PASSED

- FOUND: src/lib/pagination.ts, src/components/dashboard/dashboard-pagination.tsx, src/__tests__/lib/pagination.test.ts, src/__tests__/lib/plural.test.ts, src/__tests__/components/dashboard-pagination.test.tsx, src/__tests__/lib/dashboard-photos-page.test.tsx
- FOUND: fe727d9, 0b247d4
