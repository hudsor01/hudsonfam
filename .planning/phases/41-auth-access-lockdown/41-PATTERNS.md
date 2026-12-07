# Phase 41: Auth & Access Lockdown - Pattern Map

**Mapped:** 2026-12-06
**Files analyzed:** 28 (7 new, 21 modified)
**Analogs found:** 24 / 28 (4 have no in-repo analog; use RESEARCH.md code examples)

Line numbers refer to current files under `/Users/richard/Developer/hudsonfam/src` unless noted.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `src/lib/auth-hooks.ts` (new) | service (auth hooks) | request-response / transform | `src/lib/auth.ts` (inline hooks 36-68) | role-match |
| `src/lib/auth.ts` (mod) | config | request-response | itself | exact |
| `src/lib/invite.ts` (new) | utility | request-response | `src/app/api/invite/validate/route.ts` (classification logic 11-27) | role-match |
| `src/lib/permissions.ts` (new) | utility | transform | `src/lib/session.ts` `requireRole` (role check 22-31) | partial |
| `src/lib/session.ts` (mod) | utility | request-response | itself | exact |
| `src/lib/dashboard-actions.ts` (mod) | service (server actions) | CRUD | itself (+ `collection-actions.ts` findUnique-then-throw 28-32) | exact |
| `src/lib/collection-actions.ts` (mod) | service (server actions) | CRUD | itself | exact |
| `src/app/(auth)/signup/actions.ts` (new) | server action | request-response | `src/lib/dashboard-actions.ts` `createInvite` (1-8, 59-82) | role-match |
| `src/app/(auth)/signup/page.tsx` (mod -> server) + `signup-form.tsx` (new, client) | page + component | request-response | current `signup/page.tsx` (client form 7-109); server page convention: `photos/albums/[id]/page.tsx` 15-23 | role-match |
| `src/app/(auth)/login/page.tsx` (mod) | component | request-response | itself | exact |
| `src/app/api/photos/route.ts` (mod) | route handler | file-I/O / CRUD | itself | exact |
| `src/app/api/images/placeholder/[id]/route.ts` (mod) | route handler | request-response | itself | exact |
| `src/app/api/invite/validate/route.ts` (mod) | route handler | request-response | itself | exact |
| `members/invite-form.tsx` (mod) | component | request-response | itself | exact |
| `members/member-actions.tsx` (mod) | component | request-response | itself | exact |
| `members/columns.tsx`, `members/page.tsx`, `members-data-table.tsx` (mod) | component / page | CRUD read | themselves (not read in detail; pass `currentUserId` prop through existing `userId` / `currentRole` / `isBanned` plumbing) | exact |
| `photos/page.tsx` (mod) | page (server) | CRUD read | `photos/albums/[id]/page.tsx` 15-50 | role-match |
| `photos/photo-actions.tsx` (mod) | component | request-response | itself | exact |
| `photos/upload/page.tsx` + `upload-form.tsx` (mod) | page / component | file-I/O | themselves | exact |
| `photos/albums/[id]/page.tsx` (mod) | page (server) | CRUD | itself | exact |
| `photos/albums/page.tsx` (mod, optional) | page | CRUD read | itself | exact |
| `components/dashboard/sortable-photo-grid.tsx`, `memorial/media/photo-library-picker.tsx` (mod) | component | request-response | `photo-actions.tsx` catch/toast pattern 56-62, 73-75 | role-match |
| `prisma/schema.prisma` + `prisma/migrations/<ts>_add_collection_created_by/migration.sql` (new) | migration | batch | `prisma/migrations/20260625190009_add_collections/migration.sql`, `20260626213012_remove_events` | role-match |
| `src/__tests__/mocks/prisma.ts` (mod) | test util | n/a | itself | exact |
| `src/__tests__/lib/auth-hooks.test.ts`, `session.test.ts` (new) | test | unit | `src/__tests__/lib/dashboard-actions.test.ts` | role-match |
| `src/__tests__/lib/collection-actions.test.ts`, `dashboard-actions.test.ts` (mod) | test | unit | themselves | exact |
| `src/__tests__/api/placeholder-svg.test.ts`, `photos-upload-authz.test.ts` (new) | test | route unit | `src/__tests__/api/invite-validate.test.ts` | exact (placeholder), role-match (upload) |
| `src/__tests__/components/photo-actions.test.tsx`, `auth-errors.test.tsx` (new) | test | component | `src/__tests__/components/ui.test.tsx` | role-match |

## Pattern Assignments

### `src/lib/auth-hooks.ts` (new, service, request-response)

**Analog:** `src/lib/auth.ts` current inline hooks, plus RESEARCH.md "Hook module (testable)" example (use that code verbatim as the skeleton; it is the only source for `APIError`/`createAuthMiddleware`, no in-repo usage exists).

**Existing hook shape to migrate** (`src/lib/auth.ts` 36-68):
```typescript
databaseHooks: {
  user: {
    create: {
      after: async (user) => {
        const ownerEmail = process.env.OWNER_EMAIL;
        if (ownerEmail && user.email === ownerEmail) {
          await prisma.user.update({ where: { id: user.id }, data: { role: "owner" } });
        }
      },
    },
  },
  session: { create: { after: async (session) => {
    const ownerEmail = process.env.OWNER_EMAIL;
    if (!ownerEmail) return;
    const u = await prisma.user.findUnique({ where: { id: session.userId } });
    if (u && u.email === ownerEmail && u.role !== "owner") {
      await prisma.user.update({ where: { id: u.id }, data: { role: "owner" } });
    }
  } } },
},
```
Changes (D-16): both after-hooks must also require `emailVerified === true` (`user.emailVerified` / `u.emailVerified`) and compare case-insensitively. `inviteFinalizeAfter` keeps owner promotion and adds `prisma.inviteToken.updateMany({ where: { token, usedById: null }, data: { usedById: user.id } })`.

**Imports (module convention):** `import prisma from "@/lib/prisma";` (default import; `@/` alias). Pure, exported, no `@/lib/auth` import (tests must not load Better Auth).

**Core:** `inviteGateBefore`, `readInviteCookie`, `inviteError` (message === code, space-free), `blockAdminPaths`/`guardAuthPaths` per RESEARCH Pattern 1-3 (atomic `updateMany` claim, 5-min stale reservation reclaim, fail closed when `ctx` null).

---

### `src/lib/auth.ts` (mod, config)

**Analog:** itself. Wiring points:
- Imports (1-4): add `import { createAuthMiddleware } from "better-auth/api";` and `import { inviteGateBefore, inviteFinalizeAfter, guardAuthPaths } from "@/lib/auth-hooks";`
- Plugin (31-35) unchanged: `admin({ defaultRole: "member" })`.
- Replace `create.after` (38-47) with `before: inviteGateBefore, after: inviteFinalizeAfter`; keep `session.create.after` (54-67) with `emailVerified` guard.
- Delete the `session.cookieCache` block (70-75) entirely (D-15).
- Add `hooks: { before: createAuthMiddleware(guardAuthPaths) }` and `onAPIError: { errorURL: "/login" }`.
- Keep `export type Session = typeof auth.$Infer.Session;` (78). Cast hook fns at wiring site if `HookCtx` structural type mismatches.

---

### `src/lib/invite.ts` (new, utility)

**Analog:** `src/app/api/invite/validate/route.ts` (11-27), the only existing classification logic:
```typescript
const invite = await prisma.inviteToken.findUnique({ where: { token } });
if (!invite) { /* invalid */ }
if (invite.usedAt) { /* used */ }
if (invite.expiresAt < new Date()) { /* expired */ }
return { valid: true, email: invite.email, role: invite.role };
```
Export `INVITE_COOKIE = "hf_invite"` and `classifyInvite(token)` returning `{kind: "valid"|"used"|"expired"|"none", expiresAt?, email?}`; treat `usedAt && usedById` as used and fresh `usedAt` (<5 min) with null `usedById` as used/in-progress. Share with signup page and `startInviteSignup`.

---

### `src/lib/permissions.ts` (new, utility, transform)

**Analog:** `src/lib/session.ts` role derivation (27):
```typescript
const userRole = (session.user as { role?: string }).role || "member";
```
Use that same `|| "member"` default when building `Actor`. Body: copy RESEARCH Pattern 6 verbatim (`PERMISSION_DENIED`, `isAdminish`, `canMutateCollection`, `canEditPhoto`, `canAddPhotoToCollection`). `null createdById` means owner-created, so members are denied.

---

### `src/lib/session.ts` (mod, utility)

**Analog:** itself (whole file, 1-31):
```typescript
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) { redirect("/login"); }
  return session;
}
export async function requireRole(allowedRoles: string[]): Promise<Session> {
  const session = await requireSession();
  const userRole = (session.user as { role?: string }).role || "member";
  if (!allowedRoles.includes(userRole)) { redirect("/"); }
  return session;
}
```
Add in `requireSession` after the null check: if `(session.user as {banned?: boolean}).banned` then `await prisma.session.deleteMany({ where: { userId: session.user.id } }); redirect("/login?reason=banned");`. Needs `import prisma from "@/lib/prisma";`. Note `redirect()` throws (returns `never`), so tests mock it (`mockRedirect`, see dashboard-actions test 6-13).

---

### `src/lib/dashboard-actions.ts` (mod, service, CRUD)

**Analog:** itself. Pattern to keep: `requireRole([...])` first, prisma write, `revalidatePath("/dashboard/members")`.

**Current (10-34)** to harden:
```typescript
export async function updateUserRole(userId: string, role: string) {
  await requireRole(["owner"]);
  await prisma.user.update({ where: { id: userId }, data: { role } });
  revalidatePath("/dashboard/members");
}
```
Target: `const session = await requireRole(["owner"]);` then zod `z.enum(["member","admin"]).parse(role)` (project zod standard; schemas live in `src/lib/schemas.ts`), `findUnique` target (throw if missing, use `throw new Error("...")` like `collection-actions.ts` 32), reject `target.role === "owner"` or `userId === session.user.id`, then `await prisma.$transaction([prisma.user.update(...), prisma.session.deleteMany({ where: { userId } })])`. Same guards + transaction in `banUser`; add owner/self guard to `unbanUser`.

**`createInvite` (59-82)** current:
```typescript
const email = formData.get("email") as string | null;
const rawRole = formData.get("role") as string | null;
const allowedRoles = ["member", "admin"];
const role = rawRole && allowedRoles.includes(rawRole) ? rawRole : "member";
...
data: { token, email: email || null, role, expiresAt, createdBy: session.user.id },
```
Target: delete `rawRole`/`allowedRoles`; validate `z.string().trim().email()` (throw on invalid); store `email: email.toLowerCase()`, `role: "member"`. `deletePhoto` (37-57) unchanged (owner/admin).

---

### `src/lib/collection-actions.ts` (mod, service, CRUD)

**Analog:** itself. Replace `const EDIT_ROLES = ["owner","admin","member"];` (8) usage pattern:
```typescript
export async function removePhotoFromCollection(collectionId: string, photoId: string) {
  await requireRole(EDIT_ROLES);
  await prisma.collectionPhoto.delete({ where: { collectionId_photoId: { collectionId, photoId } } });
  await revalidateSurfaces();
}
```
Target for every mutation: `const session = await requireRole(EDIT_ROLES);` -> `const actor = { id: session.user.id, role: (session.user as {role?:string}).role || "member" };` -> load via the existing lookup idiom (28-32):
```typescript
const target = await prisma.collection.findUnique({ where: { id: collectionId }, select: { kind: true, slug: true } });
if (!target) throw new Error("Collection not found");
```
(extend `select` with `createdById`) -> `if (!canMutateCollection(actor, target)) throw new Error(PERMISSION_DENIED);`. Keep FEATURED_MAX check (36-43) and album exclusivity transaction (45-59) untouched. `createCollection` (107-120): add `createdById: session.user.id` to `data`. `setPhotoPublished`: load photo `uploadedById`, `canEditPhoto`. `deleteCollection` (140-147) already owner-only; leave. Reorder: also `count` that all `photoIds` belong to the collection.

---

### `src/app/(auth)/signup/actions.ts` (new, server action, request-response)

**Analog:** `src/lib/dashboard-actions.ts` header (`"use server";` first line, `import prisma from "@/lib/prisma"`). No existing `cookies()` usage in actions; copy RESEARCH "Server action sets cookie" block:
```typescript
"use server";
import { cookies } from "next/headers";
export async function startInviteSignup(token: string) {
  const state = await classifyInvite(token);
  if (state.kind !== "valid") return { ok: false as const, reason: state.kind };
  const maxAge = Math.min(3600, Math.floor((state.expiresAt.getTime() - Date.now()) / 1000));
  (await cookies()).set(INVITE_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth", maxAge });
  return { ok: true as const };
}
```
Note `await headers()` async-API usage already established in `session.ts` 6 and `api/photos/route.ts` 60.

---

### `src/app/(auth)/signup/page.tsx` (mod to server) + `signup-form.tsx` (new client)

**Analog (client form to move):** current `signup/page.tsx` 7-109. Reuse verbatim: input classes (99-101), Google button classes (88), divider (92-96), submit button (103-105). Remove `useEffect` fetch (19-39), the `/api/invite/validate` POST (73-78), `validating` state.

**Server page convention:** `photos/albums/[id]/page.tsx` 1-23:
```typescript
import { connection } from "next/server";
interface Props { params: Promise<{ id: string }>; }
export default async function EditCollectionPage({ params }: Props) {
  await connection();
  const { id } = await params;
```
Do the same with `searchParams: Promise<{ token?: string; error?: string }>`; call `classifyInvite`, render refusal alert or `<SignupForm token email />`. Keep the `<Suspense>` wrapper only if the client form uses `useSearchParams`.

**Client submit changes:** before `authClient.signUp.email(...)` (68) and `authClient.signIn.social(...)` (61) call `await startInviteSignup(token)`; Google call gains `errorCallbackURL: \`/signup?token=${token}\``; map `result.error.code` (not `.message`) to copy. Email field `readOnly` with `bg-muted` (UI-SPEC).

**Alert markup (shared signup/login, UI-SPEC + CLAUDE.md):**
```tsx
<div role="alert" className="bg-destructive/10 border border-destructive/25 text-destructive rounded-lg px-4 py-4 text-sm mb-4 flex gap-2">
```
Extract a shared error-code -> copy map (e.g. `src/lib/auth-errors.ts`) used by both pages: `INVITE_REQUIRED`, `INVITE_USED`, `INVITE_EXPIRED`, `INVITE_EMAIL_MISMATCH`, `BANNED_USER`, unknown -> generic invite-only copy.

---

### `src/app/(auth)/login/page.tsx` (mod, component)

**Analog:** itself (1-72). Edits:
- Add `useSearchParams` (import alongside `useRouter`, line 5) and wrap in `<Suspense>` (pattern in current `signup/page.tsx` 111-117).
- Line 15: `authClient.signIn.social({ provider: "google", callbackURL: "/dashboard", errorCallbackURL: "/login" })`.
- Line 28: replace `setError(result.error.message || "Sign in failed")` with code mapping (`result.error.code === "BANNED_USER"` -> banned copy; else neutral "Sign in failed").
- Render alert (see markup above) between subtitle (37) and Google button (39) when `?error=` or `?reason=banned`. Keep `{error && <p className="text-destructive text-xs">{error}</p>}` (61) for email/password failures.

---

### `src/app/api/photos/route.ts` (mod, route handler, file-I/O)

**Analog:** itself. Current auth (58-64) and collection check (99-110):
```typescript
const session = await auth.api.getSession({ headers: await headers() });
if (!session) { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
...
if (collectionId) {
  const collection = await prisma.collection.findUnique({ where: { id: collectionId } });
  if (!collection) { return NextResponse.json({ error: "Collection not found" }, { status: 404 }); }
}
```
Target: after session check, derive role (`(session.user as {role?:string}).role || "member"`), 403 if not owner/admin/member or banned. In the collection block (before `processImage` at ~126): `kind === "surface"` and role !== owner -> `NextResponse.json({ error: PERMISSION_DENIED }, { status: 403 })`; Featured (`collection.slug === FEATURED_SLUG`) with `count >= FEATURED_MAX` -> 409 `"Featured is full (9 photos max)."` (`import { FEATURED_SLUG, FEATURED_MAX } from "@/lib/featured"`; count via `prisma.collectionPhoto.count({ where: { collectionId } })` as at ~163); album -> `canMutateCollection`. Error style is `NextResponse.json({ error }, { status })` throughout. Update JSDoc line 46 ("any role").

---

### `src/app/api/images/placeholder/[id]/route.ts` (mod, route handler)

**Analog:** itself (1-35). Remove the echoed `<text>Photo ${id}</text>` (26) and id-derived `parseInt` index (20-21); palette -> `{ bg: "#f0e7d6", fg: "#9a8c7c" }` (UI-SPEC); keep `"HF"` glyph; headers (29-34) gain `"X-Content-Type-Options": "nosniff"` and `"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox"`. Keep `RouteParams` + `{ params }` signature (3-8); `id` may stay unused (prefix `_` to satisfy lint).

---

### `src/app/api/invite/validate/route.ts` (mod, route handler)

**Analog:** itself. Only change: line 27 drop `role: invite.role`. Existing test `src/__tests__/api/invite-validate.test.ts` may assert the shape; update only if so.

---

### `members/invite-form.tsx` (mod, component)

**Analog:** itself. Remove: `Select*` import block (7-13), `role` state (17), `formData.set("role", role)` (31), Role `<div>` (56-68). Change `if (email) formData.set("email", email)` (30) to unconditional; label (45) "Email"; add `required`; helper `<p className="text-xs text-text-dim mt-1">They'll join as a member.</p>`; submit `disabled={loading || !email}`; wrap `createInvite` (34) in try/catch with `toast.error(err instanceof Error ? err.message : ...)` and no link on failure (existing catch idiom: `member-actions.tsx` 31-36). Layout `flex items-end gap-4` (UI-SPEC; current is `gap-3` at 43).

---

### `members/member-actions.tsx` (mod, component)

**Analog:** itself. Props (25-29): add `currentUserId: string`; guard (81-83) becomes `if (currentRole === "owner" || userId === currentUserId) return null;`. Ban description (131-133) append "They will be signed out immediately." Role Select already `member`/`admin` only (95-96); it is controlled by `currentRole` so reverts on failure; keep try/catch + `toast.error` (32-34). Hooks run before the early return (existing structure) so keep that order.

---

### `photos/photo-actions.tsx` (mod, component)

**Analog:** itself. Props (36-41): add `role: "owner"|"admin"|"member"`, `isPhotoOwner: boolean`; `Collection` interface (30-34) add `canEdit?: boolean`. Edits:
- Surface group (106-117): render only when `role === "owner"`; delete the `(Memorial)` span (113-115).
- Sub-menu guard (96): compute `eligible = collections.filter(...)` server-filtered; render sub-menu only if `eligible.length > 0`.
- Delete (131-138) and preceding `DropdownMenuSeparator` (130): render only when `role === "owner" || role === "admin"`.
- Keep toast catch pattern (56-62, 73-75); for permission failures show fixed copy "You don't have permission to do that. Ask Richard if you need access." (Pitfall 6: prod redacts `err.message`).

---

### `photos/albums/[id]/page.tsx` (mod, page)

**Analog:** itself. Current load (21-34) has no role check; add after `notFound()` guard:
```typescript
const session = await requireRole(["owner", "admin", "member"]);
if (collection.kind === "surface") await requireRole(["owner"]);
const canManage = canMutateCollection(actor, collection);
```
Gate `DeleteCollectionButton` (line ~77 `collection.kind === "album"`), `CollectionForm`, `SortablePhotoGrid`, `PhotoLibraryPicker` on `canManage`. `getUncollectedPhotos()` (36-37): for members filter to `uploadedById === session.user.id` (extend select). `handleUpdate` server action (47-50) stays; enforcement is inside `updateCollection`.

---

### `photos/page.tsx`, `photos/upload/page.tsx`, `upload-form.tsx` (mod)

**Analog:** `albums/[id]/page.tsx` server-page conventions (`await connection()`, prisma query in page). Get session via `requireRole([...])` (returns `Session`), compute `role`, `isPhotoOwner = photo.uploadedById === session.user.id` (add `uploadedById` to select), filter collections: surface for owner only; album -> owner/admin all, member `createdById === me`. Remove legacy `kind === "memorial"` "(Memorial)" suffix in `upload-form.tsx`.

---

### `prisma/schema.prisma` + migration (new)

**Analog schema** (`prisma/schema.prisma` 29-39): add inside `model Collection`:
```prisma
createdById  String?
@@index([createdById])
```
(plain scalar like `Photo.uploadedById`, no relation.)

**Analog migration:** dated folder like `prisma/migrations/20260625190009_add_collections/migration.sql` (header `-- AlterTable` style, quoted identifiers). Use RESEARCH Pattern 7 SQL verbatim (`ALTER TABLE "Collection" ADD COLUMN "createdById" TEXT;` + backfill from `"user"` where `"role"='owner'` + `CREATE INDEX "Collection_createdById_idx"`). Name e.g. `20261206xxxxxx_add_collection_created_by`. Hand-author; run only `npx prisma generate`; applying is a `checkpoint:human-action` (D-08).

---

### Tests

**Mock analog:** `src/__tests__/mocks/prisma.ts` (4-52). Extend `inviteToken` (13-18) with `updateMany: vi.fn()`; add `session: { deleteMany: vi.fn() }`; ensure `$transaction` mock handles both array and callback forms.

**Action-test analog:** `src/__tests__/lib/dashboard-actions.test.ts` 1-45 and `collection-actions.test.ts` 1-60:
```typescript
const mockRequireRole = vi.fn();
vi.mock('@/lib/session', () => ({ requireRole: (...args: unknown[]) => mockRequireRole(...args) }));
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => mockRevalidatePath(...a) }));
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';
const fakeSession = { user: { id: 'user-1', name: 'Owner', email: 'owner@test.com', role: 'owner' }, session: { id: 'session-1', token: 'token' } };
```
Vary `role` per test (member/admin). Collection tests also mock `@/lib/auth` (`auth.api.getSession`). `session.test.ts` must mock `@/lib/auth`, `next/headers`, `next/navigation` (`redirect`).

**auth-hooks test:** call exported fns directly with fake ctx `{ getCookie: () => "tok" }`; never import `@/lib/auth`.

**Route-test analog:** `src/__tests__/api/invite-validate.test.ts` 1-20 (import `GET`, build `NextRequest`, assert on `await response.json()`); for placeholder use `GET(new Request(...), { params: Promise.resolve({ id: '<script>alert(1)</script>' }) })` and assert body lacks `<script`/id and headers set. Upload test: mock `@/lib/auth`, `next/headers`, `@/lib/images` (`processImage`), assert `processImage` not called on reject. Existing `photos-published-default.test.ts` imports from the route module directly, so route module must keep exporting `resolvePublished`.

---

## Shared Patterns

### Server action authorization
**Source:** `src/lib/collection-actions.ts` 25-32, `src/lib/dashboard-actions.ts` 10-12
**Apply to:** all mutating actions in `collection-actions.ts`, `dashboard-actions.ts`
`requireRole([...])` first (returns `Session`), then load target with `prisma.X.findUnique`, `if (!target) throw new Error("... not found")`, then permission check -> `throw new Error(PERMISSION_DENIED)`, then write, then `revalidatePath`.

### Route handler errors
**Source:** `src/app/api/photos/route.ts` 62-64, 106-110
**Apply to:** upload route, any new route handler
`return NextResponse.json({ error: "..." }, { status: 4xx })`. 401 unauthenticated, 403 permission, 404 missing, 409 conflict.

### Client action error handling
**Source:** `members/member-actions.tsx` 31-38; `photos/photo-actions.tsx` 56-62
**Apply to:** `invite-form.tsx`, `photo-actions.tsx`, `sortable-photo-grid.tsx`, `photo-library-picker.tsx`
```typescript
setLoading(true);
try { await action(...); toast.success("..."); }
catch (err) { toast.error(err instanceof Error ? err.message : "Failed to ..."); }
finally { setLoading(false); }
```
Phase-41 delta: permission failures use fixed UI-SPEC copy (prod redacts messages).

### Error/refusal alert styling
**Source:** CLAUDE.md "Error/Success Alerts" + UI-SPEC
**Apply to:** signup page, login page
`bg-destructive/10 border border-destructive/25 text-destructive` (error); `bg-success/10 border border-success/25 text-success` (success). No raw Tailwind colors; hex only inside the SVG route.

### Role derivation
**Source:** `src/lib/session.ts` 27
**Apply to:** `permissions.ts` callers, upload route, server pages
`(session.user as { role?: string }).role || "member"`.

### Prisma import
**Source:** all libs, e.g. `src/lib/dashboard-actions.ts` 4
`import prisma from "@/lib/prisma";` (default export; test mock registers via `vi.mock('@/lib/prisma')`).

### Server pages
**Source:** `photos/albums/[id]/page.tsx` 15-23
`await connection();` first; `params`/`searchParams` are Promises; guard with `notFound()` / `requireRole`.

## No Analog Found

| File / Concern | Role | Data Flow | Reason |
|---|---|---|---|
| `auth-hooks.ts` `APIError`, `createAuthMiddleware`, `hooks.before` | service | request-response | No existing use of Better Auth hook middleware in repo; use RESEARCH Patterns 1-3 and code examples |
| `startInviteSignup` `cookies().set()` | server action | request-response | No existing cookie-setting server action; use RESEARCH Pattern 5 |
| Shared auth error-code -> copy map (`src/lib/auth-errors.ts`) | utility | transform | No existing error-code mapping; define per UI-SPEC copy table |
| Hand-authored data-backfill migration SQL | migration | batch | Existing migrations are DDL-only; follow RESEARCH Pattern 7 SQL |
| Optional memory-adapter Better Auth integration test | test | integration | No existing Better Auth integration test (RESEARCH Validation section) |

## Metadata

**Analog search scope:** `src/lib`, `src/app/(auth)`, `src/app/api`, `src/app/(dashboard)/dashboard/{members,photos}`, `src/__tests__`, `prisma/`
**Files read:** auth.ts, session.ts, collection-actions.ts, dashboard-actions.ts, signup/login pages, auth layout, photos route (1-170 in two slices), placeholder + invite-validate routes, invite-form, member-actions, photo-actions, albums/[id]/page (1-80), prisma mock, 3 test heads, schema, migration head
**Not read (infer by plumbing):** members columns/page/data-table, photos/page.tsx, upload page/form, sortable-photo-grid, photo-library-picker, albums/page.tsx (planner should read before editing)
**Pattern extraction date:** 2026-12-06
