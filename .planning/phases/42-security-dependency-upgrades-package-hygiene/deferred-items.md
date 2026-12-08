# Phase 42 deferred items

- 42-02: `next build` on Node 26 prints `[DEP0205] DeprecationWarning: module.register() is deprecated`. Source (traced with `--trace-deprecation`): `node_modules/@tailwindcss/node/dist/index.js:18` at the committed `@tailwindcss/postcss`/`tailwindcss` 4.3.0. Not caused by next/sharp. Re-check after the tailwind bump to the owner target `^4.3.5` lands; if it persists, track upstream in tailwindlabs/tailwindcss.
