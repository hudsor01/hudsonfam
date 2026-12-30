---
phase: 42-security-dependency-upgrades-package-hygiene
plan: 04
subsystem: infra
tags: [deps, aws-sdk, r2, pr-a]
requires: [42-03]
provides:
  - "@aws-sdk/client-s3 3.1185.0 committed (exact pin) and pinned in bun.lock"
  - "Offline confirmation that S3 checksum defaults stay WHEN_SUPPORTED/WHEN_SUPPORTED"
affects: [42-05, 42-07, 42-08]
tech-stack:
  added: []
  patterns: [subset-install protocol P1-P8 from 42-01]
key-files:
  created: []
  modified: [package.json, bun.lock]
decisions:
  - "@aws-sdk/client-s3 3.1185.0 keeps SDK checksum defaults (WHEN_SUPPORTED for both); no S3Client config added in src/lib/images.ts"
requirements-completed: [DEPS-05]
duration: ~3min
completed: 2026-12-08
---

# Phase 42 Plan 04: @aws-sdk/client-s3 3.1185.0 Summary

Landed `@aws-sdk/client-s3` 3.1185.0 through the subset install. The checksum defaults stay `WHEN_SUPPORTED` for both request and response, so R2 behavior is unchanged and the client config was not touched. This completes DEPS-05 together with 42-03.

## Commits

| Commit | Message | Files |
|---|---|---|
| b6d42f3 | chore(42-04): @aws-sdk/client-s3 3.1185.0 | package.json, bun.lock |

## Task 1: dependency landing

Preflight (P1):
- The branch is `milestone/v7.0-hardening`. The only modified paths were `package.json`, `.gitignore` and `CLAUDE.md`.
- The target rebuilt from blob 8c60697 plus the diff hashes to 0a08c23. It is byte-identical to `package.target.json` and `owner-target-package.json`.
- The working tree was cmp-equal to overlay(HEAD e4b676b, target), hashing e20ee1c.
- The scratchpad helpers match the 42-01 P2 interface. The self-test cmp passed.

Precondition: the 42-01 `Legitimacy:` line approves @aws-sdk/client-s3@3.1185.0 (row 7; the missing npm provenance was accepted by the owner).

P5 subset: the only manifest change was `@aws-sdk/client-s3` 3.1057.0 -> 3.1185.0.

P6 `bun install`: 24 packages installed in 1.53s, with "Saved lockfile". Postinstall regenerated Prisma Client 7.10.1. Safe Chain printed its standard minimum-age suppression note and did not block. No bypass was used.

Version gate: `node_modules` prints `3.1185.0`, and bun.lock contains `"@aws-sdk/client-s3@3.1185.0"`. This matches the approved version, so no checkpoint was needed.

Lockfile delta: 25 insertions and 69 deletions, all AWS SDK and Smithy transitives.
- **Bumped:** @aws-sdk/checksums 3.1000.3 -> 3.1002.8, @aws-sdk/core 3.974.19 -> 3.981.3, the credential-provider-* family, @aws-sdk/middleware-sdk-s3, nested-clients, signature-v4-multi-region, token-providers 3.1185.0, types, xml-builder, @aws/lambda-invoke-store 0.3.0, @smithy/core 3.42.0, and @smithy fetch-http-handler, node-http-handler, signature-v4, types and credential-provider-imds.
- **Removed:** @aws-crypto/* (crc32, crc32c, sha1/sha256-browser, sha256-js, supports-web-crypto, util), @aws-sdk/middleware-bucket-endpoint, middleware-expect-continue, middleware-flexible-checksums, middleware-location-constraint, middleware-ssec and util-locate-window, @smithy/is-array-buffer, util-buffer-from and util-utf8 (2.x), plus fast-xml-parser, fast-xml-builder, @nodable/entities, path-expression-matcher, strnum and xml-naming.
- No non-AWS dependency changed.

Gates on the subset manifest, all run before the overlay:

| Gate | Result |
|---|---|
| bun install --frozen-lockfile | exit 0, 0.4s, "Checked 936 installs across 991 packages (no changes)". bun.lock was byte-stable |
| bun run lint | exit 0, 0 warnings |
| bun run typecheck | exit 0 |
| bun run test | exit 0: 44 files, 686 tests (vitest 1.69s) |
| images, images-auth and prod-readiness tests | exit 0: 3 files, 66 tests (317ms) |

No D-11 hold was needed, so STATE.md `## Blockers` is unchanged.

P8 overlay:
- The working tree is cmp-equal to overlay(b6d42f3, target) and still hashes e20ee1c.
- `git diff --cached --name-only` is empty.
- `git diff package.json | grep -c '"@aws-sdk/client-s3"'` prints 0.
- The diff has no packageManager or resolutions changes. The single `resolutions` grep hit is an unchanged context line.
- `.gitignore` and `CLAUDE.md` are still uncommitted.

## Task 2: checksum defaults (offline)

`bun -e` constructed `new S3Client({ region: "auto", endpoint: "https://example.invalid", credentials: {...} })` and sent no request. Output:

```
WHEN_SUPPORTED WHEN_SUPPORTED
```

The exit code was 0. `grep -rn "requestChecksumCalculation\|responseChecksumValidation" src scripts` returned no matches (grep exit 1). `getR2Client()` in `src/lib/images.ts` still sets only region, endpoint and credentials, so production runs the SDK defaults, the same R2-compatible behavior as before. The live R2 round-trip remains with 42-07 (D-14) and the 42-08 preview (D-07).

## Deviations from Plan

None. The plan executed as written. Task 2's offline check ran before the Task 1 commit so that the commit body could cite the confirmed defaults. Task 2 modifies no files.

## Requirement status note

DEPS-05 was already checked by 42-03 ahead of this work. With 42-04 landed, every package named in DEPS-05 is now at its target. `requirements.mark-complete DEPS-05` was re-run as the plan specifies.

## Known Stubs

None.

## Self-Check: PASSED

- Commit b6d42f3 exists, and `git show HEAD:package.json` contains `"@aws-sdk/client-s3": "3.1185.0"`.
- `git show --stat b6d42f3` lists only package.json and bun.lock.
- The installed version is 3.1185.0. The final overlay is cmp-equal to overlay(b6d42f3, target), and nothing is staged.
