---
phase: 43-upload-pipeline
plan: 07
status: complete
requirements-completed: []
key-files:
  created: []
  modified: [package.json, bun.lock]
completed: 2026-12-11
---

# 43-07 SUMMARY: package legitimacy gate and install

The owner approved heic-to@1.6.7 and exifr@7.1.3. They were installed in a scratch directory and committed through the index in 22b89af (package.json and bun.lock only). The owner's working-tree package.json keeps every original hunk, plus the same two lines inserted as text.

## Task 1: registry evidence (read-only `npm view`, 2026-12-11; nothing installed)

| Package | Published (UTC) | Age at check | License | Repository | Maintainers | Provenance | Install scripts | Deps | npm |
|---------|-----------------|--------------|---------|------------|-------------|------------|-----------------|------|-----|
| heic-to@1.6.7 | 2026-10-27T15:43:33Z | ~1080 h | LGPL-3.0 | github.com/hoppergee/heic-to | 1 | no | no | 0 | https://www.npmjs.com/package/heic-to/v/1.6.7 |
| exifr@7.1.3 | 2021-08-05T08:00:59Z | ~46904 h | MIT | github.com/MikeKovarik/exifr | 1 | no | no | 0 | https://www.npmjs.com/package/exifr/v/7.1.3 |
| libheif-js@1.23.7 (fallback) | 2026-12-07T04:41:47Z | ~107 h | LGPL-3.0 | github.com/catdad-experiments/libheif-js | 1 | yes (SLSA v1) | no | 0 | https://www.npmjs.com/package/libheif-js/v/1.23.7 |

All three are older than the 48 h minimum age. slopcheck is unavailable, so all three are [ASSUMED]; this gate is blocking-human.

Legitimacy: owner chose "heic-to + exifr (Recommended)" on 2026-12-11 after reviewing the evidence above (license, provenance, maintainers, dates, install scripts, libheif-js fallback).
HEIC package: heic-to@1.6.7

## Task 2: scratch install and index-only commit

- **Preflight:** on branch `phase/43-upload-pipeline`. The only modified files were the owner's `.gitignore`, `CLAUDE.md` and `package.json`. `bun.lock` was clean and the index was empty.
- **Backup:** `package.json` was copied to the scratchpad. Both files have sha256 `c88fcfc8cf925632bdf65cfef7e1b1b13be87b83bc470dd7e2f5bd028d27d49a`. The owner's diff was saved to `owner.diff` (83 lines).
- **Scratch install:** in `scratchpad/43-install`, using HEAD's `package.json` and `bun.lock`, ran `bun add --exact heic-to@1.6.7 exifr@7.1.3`.
  - Safe Chain stayed active and blocked nothing.
  - The first run resolved the packages, but the project's own `postinstall` (`prisma generate`) failed because the scratch directory has no schema.
  - Re-ran with `--ignore-scripts`, as the plan allows. The two packages have no install scripts of their own.
- **Scratch result:** `package.json` gained 2 lines (`"exifr": "7.1.3"`, `"heic-to": "1.6.7"`). `bun.lock` gained 2 workspace dependency lines and 2 package entries with sha512 integrity hashes. No other package changed.
- **Index-only commit:** `git hash-object -w` and `git update-index --cacheinfo` were used for `package.json`; `bun.lock` was copied and added.
  - `git diff --cached --name-only` showed exactly `bun.lock` and `package.json`.
  - The `-U0` diff showed only the 2 added lines.
  - Committed as **22b89af**.
- **Working tree:** the 2 lines were inserted as text in alphabetical position inside `"dependencies"`, with no JSON rewrite.
  - `diff <(git diff package.json | grep -E '^[+-] ') <(grep -E '^[+-] ' owner.diff)` exits 0, so the owner's hunks are unchanged.
- **node_modules:** only `node_modules/exifr` and `node_modules/heic-to` were copied from the scratch install. No `bun install` or `bun add` ran inside the repo. `bun run typecheck` exits 0.
- **Acceptance:** `git diff-tree HEAD` lists exactly `bun.lock` and `package.json`, with 2 `+` lines and 0 `-` lines in `package.json`. The index is empty afterwards. `git diff --name-only` still lists `.gitignore`, `CLAUDE.md` and `package.json`.

## Deviations

- The first `bun add` attempt failed on the project's own `prisma generate` postinstall, which has no schema in the scratch directory. The plan's `--ignore-scripts` fallback was used, so the age policy was not affected.
- Claude ran this plan inline because it contains a blocking owner gate.

## Self-Check: PASSED
