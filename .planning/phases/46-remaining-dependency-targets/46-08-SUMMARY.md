---
phase: 46-remaining-dependency-targets
plan: 08
subsystem: deps
tags: [deps, age-gate, catch-up, lucide, react-day-picker, react-resizable-panels]
status: complete
requires:
  - phase: 46-07
    provides: "eslint 10 / TypeScript 7 peer blockers recorded"
provides:
  - "lucide-react ^1.91.0, react-resizable-panels ^4.27.3 and react-day-picker ^10.0.3 at their TARGET values"
  - "STATE.md Deferred Items react-day-picker hold row resolved (one-time owner-approved age-gate bypass)"
affects: [46-09]
tech-stack:
  added: []
  patterns:
    - "execution-time P-AGE decides LAND/HOLD per package; held packages re-run the same plan after clears-at"
    - "an age-gate bypass needs explicit owner approval naming one package@version, registry checks first, and the Safe-Chain flag on that single install command only"
key-files:
  created:
    - .planning/phases/46-remaining-dependency-targets/46-08-SUMMARY.md
  modified:
    - package.json
    - bun.lock
    - .planning/STATE.md
    - .planning/ROADMAP.md
key-decisions:
  - "46-08: lucide-react 1.91.0 (56.6h) and react-resizable-panels 4.27.3 (50.5h) LANDED after the 48h age gate"
  - "46-08: react-day-picker 10.0.3 LANDED at ~27.6h through a one-time Safe-Chain minimum-age bypass that the owner approved for this package@version only (reply \"yes\", 2026-12-14T15:26:21Z); no other package used or may reuse it"
requirements-completed: [DEPS-06]
duration: ~6 min (first run) + ~10 min (completion run)
completed: 2026-12-14
---

# Phase 46 Plan 08: Age-gate catch-up Summary

All three targets are landed: lucide-react ^1.91.0, react-resizable-panels ^4.27.3 and react-day-picker ^10.0.3, with the full gate green each time. The first two had passed Aikido's 48h minimum age. react-day-picker 10.0.3 was still younger than 48h, so it was installed through a one-time Safe-Chain minimum-age bypass that the owner approved for that one package and version. Nothing was pushed.

## Commits

- b64bf52 `chore(46-08): land lucide-react@1.91.0 react-resizable-panels@4.27.3 after the 48h age gate` (package.json, bun.lock)
- d154792 `docs(46-08): record age-gated hold for react-day-picker` (.planning/STATE.md)
- 3ea9d08 `chore(46-08): land react-day-picker@10.0.3 (owner-approved age-gate bypass)` (package.json, bun.lock)

## Task 1: decision table (first run, checked 2026-12-14T14:52:55Z UTC)

P-AGE (`/private/tmp/claude-501/s/719011484484/scratchpad/age-check.cjs`) reads `time[<version>]` from read-only registry metadata.

| Package | Committed (46-01) | Target | Published (UTC) | Age (h) | Decision | Clears at (UTC) |
|---|---|---|---|---|---|---|
| lucide-react | ^1.90.0 | ^1.91.0 | 2026-12-12T06:14:49Z | 56.6 | LAND | 2026-12-14T06:14:49Z (already cleared) |
| react-resizable-panels | ^4.27.2 | ^4.27.3 | 2026-12-12T12:23:16Z | 50.5 | LAND | 2026-12-14T12:23:16Z (already cleared) |
| react-day-picker | ^10.0.2 | ^10.0.3 | 2026-12-13T11:48:41Z | 27.1 | HOLD, then LAND by owner-approved bypass (see below) | 2026-12-15T11:48:41Z |

## Task 2: land, lock, gate (first run: lucide-react, react-resizable-panels)

- package.json: two entries edited to the exact TARGET strings, `"lucide-react": "^1.91.0"` and `"react-resizable-panels": "^4.27.3"`. `bun install` reported `+ lucide-react@1.91.0` and `+ react-resizable-panels@4.27.3` (2 packages installed).
- P-LOCK (`/private/tmp/claude-501/s/719011484484/scratchpad/lockdiff-46-08.txt`): 4 changed lines. Two are workspace ranges and two are package entries (lucide-react 1.90.0 -> 1.91.0, react-resizable-panels 4.27.2 -> 4.27.3, new integrity hashes, peer ranges unchanged). **No new names.** `bun pm untrusted`: `Found 0 untrusted dependencies with scripts.`
- P-GATE exited 0 (log: `/private/tmp/claude-501/s/719011484484/scratchpad/g46-08.log`): frozen install with no changes, typecheck, lint, 80 files / 1359 tests and build (1031/1031 static pages) all passed.
- No call sites needed fixes.

## Completion run: react-day-picker 10.0.3 (owner-approved bypass)

### Owner approval (exact scope)

- Question: "Should I skip Aikido's 48-hour minimum for react-day-picker 10.0.3 only and install it now?"
- Owner reply, verbatim: **"yes"**, at **2026-12-14T15:26:21Z**.
- Scope: a one-time Aikido Safe-Chain minimum-age bypass for `react-day-picker@10.0.3` only. It was published at 2026-12-13T11:48:41Z, so it was about 27.6h old at approval. It would normally clear at 2026-12-15T11:48:41Z. No other package or install may reuse this bypass.

### Registry checks before install (read-only `GET https://registry.npmjs.org/react-day-picker`)

| Check | Result |
|---|---|
| dist-tags | `latest: 10.0.3` (also `next: 10.0.0-next.6`, `legacy-v8: 8.10.2`) |
| 10.0.3 deprecated | no |
| unpublished | no (`time.unpublished` absent; 10.0.3 is present in `versions`) |
| Publisher | `GitHub Actions` trusted publisher (OIDC), same `oidcConfigId` as 10.0.2; maintainer `gpbl` |
| Provenance | `dist.attestations` present on both 10.0.2 and 10.0.3 |
| Install scripts | none (no install/preinstall/postinstall/prepare) |
| dependencies 10.0.2 | `date-fns ^4.1.0`, `@date-fns/tz ^1.4.1` |
| dependencies 10.0.3 | `date-fns ^4.1.0`, `@date-fns/tz ^1.5.0`, the same names. Only the `@date-fns/tz` floor moved, and locked `@date-fns/tz@1.5.0` already satisfies it |
| peerDependencies | unchanged (`react >=16.8.0`, `@types/react >=16.8.0`) |
| integrity 10.0.3 | `sha512-FIKiz+fa1xZfxaPV16vTuVwFMjGh+XCNcRNVht7wIyXjHUc+9ITlWAB5AqfuTMbAo0RKsl/9Vp0coWPJjVxBAA==` |

### Bypass mechanism

- `bun` in this shell is the Safe-Chain wrapper (`wrapSafeChainCommand bun` -> `safe-chain bun ...`), Safe-Chain 1.5.3.
- The flag form is the one Safe-Chain 1.5.3 prints in its own block message: "To disable this check, use: --safe-chain-skip-minimum-package-age". It is a per-invocation CLI argument that Safe-Chain reads. No environment variable or config file was set, and Safe-Chain was not torn down or disabled.

### Exact command (single install, 2026-12-14T15:27:30Z)

```
bun install --safe-chain-skip-minimum-package-age
```

The only manifest change before this command was `package.json` `"react-day-picker": "^10.0.2"` -> `"^10.0.3"` (the TARGET string). Output: `+ react-day-picker@10.0.3`, 1 package installed. The postinstall `prisma generate` ran as usual.

### Lockfile diff (`/private/tmp/claude-501/s/719011484484/scratchpad/lockdiff-46-08-rdp.txt`)

`bun.lock`: 2 insertions and 2 deletions. Nothing else moved.

```
-        "react-day-picker": "^10.0.2",
+        "react-day-picker": "^10.0.3",
...
-    "react-day-picker": ["react-day-picker@10.0.2", "", { "dependencies": { "@date-fns/tz": "^1.4.1", "date-fns": "^4.1.0" }, ... }, "sha512-QetiKt...WzeiA=="],
+    "react-day-picker": ["react-day-picker@10.0.3", "", { "dependencies": { "@date-fns/tz": "^1.5.0", "date-fns": "^4.1.0" }, ... }, "sha512-FIKiz+...JjVxBAA=="],
```

- The diff has the workspace range and the react-day-picker entry only. No other package version, integrity or name changed, and `@date-fns/tz` stays 1.5.0 and `date-fns` stays 4.4.0.
- Installed (node_modules): react-day-picker 10.0.3, @date-fns/tz 1.5.0.
- `bun pm untrusted`: `Found 0 untrusted dependencies with scripts.`

### Gate (log: `/private/tmp/claude-501/s/719011484484/scratchpad/g46-08-rdp.log`, exit 0, no warnings)

- `bun install --frozen-lockfile`: 985 installs across 988 packages, no changes
- `bun run typecheck`: pass
- `bun run lint`: pass
- `bun run test`: 80 files, 1364 tests passed
- `bun run build`: pass, 1031/1031 static pages
- `src/components/ui/calendar.tsx` needed no changes.

### Planning updates

- STATE.md Deferred Items: the react-day-picker hold row is marked resolved, with a note about the bypass and the commit.
- STATE.md Key Decisions: one entry records the one-time owner-approved bypass.
- ROADMAP.md: 46-08 is ticked complete.

## Final P-DIFF against 46-TARGET-package.json

react-day-picker, lucide-react and react-resizable-panels now match the TARGET file. The remaining differences were all decided in earlier plans: engines (46-06), the removals and dotenv (46-01), and eslint and typescript (46-07).

## Deviations from Plan

**1. [Owner decision] react-day-picker 10.0.3 was installed before it reached the 48h minimum age**
- **Plan truth affected:** "Any of the three still younger than 48h is NOT installed by any bypass."
- **Why:** The owner explicitly approved a one-time bypass for `react-day-picker@10.0.3` only (verbatim "yes", 2026-12-14T15:26:21Z).
- **Controls:** Registry metadata was checked before install (not deprecated, `latest`, same trusted publisher, provenance present, no install scripts, no new dependency names). The bypass flag applied to one `bun install` invocation. The lockfile diff was verified to touch only react-day-picker. `bun pm untrusted` stayed 0 and the full gate was green.
- **Commit:** 3ea9d08

## Known Stubs

None.

## Self-Check: PASSED

- 46-08-SUMMARY.md exists. Commits b64bf52, d154792 and 3ea9d08 exist on `phase/46-remaining-dependency-targets`.
- package.json has lucide-react ^1.91.0, react-resizable-panels ^4.27.3 and react-day-picker ^10.0.3. node_modules has react-day-picker 10.0.3.
