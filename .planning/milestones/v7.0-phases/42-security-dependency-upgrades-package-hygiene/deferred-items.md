# Phase 42 deferred items

- 42-02: `next build` on Node 26 prints `[DEP0205] DeprecationWarning: module.register() is deprecated`. Source (traced with `--trace-deprecation`): `node_modules/@tailwindcss/node/dist/index.js:18` at the committed `@tailwindcss/postcss`/`tailwindcss` 4.3.0. Not caused by next/sharp. Re-check after the tailwind bump to the owner target `^4.3.5` lands; if it persists, track upstream in tailwindlabs/tailwindcss.
- 42-08 (found in UAT, pre-existing, not a PR A regression): public album page `<title>` doubles the site suffix, e.g. "Dads Trips To Japan | Photos | The Hudson Family | The Hudson Family". Cause: `src/app/(public)/photos/[album]/page.tsx` generateMetadata returns `${title} | Photos | The Hudson Family` while `src/app/layout.tsx` `title.template` already appends ' | The Hudson Family'. Owner decision: fix in PR B (Phase 42 plans 42-09..42-12).
  - **Resolved in 42-09 (commit 2b85653):** album title is now `${title} | Photos`; the same doubled-site-name pattern was also fixed in `my-menu/page.tsx` ("My Menu") and `recipes/page.tsx` ("Grandma Hudson's Recipes"). `src/__tests__/lib/page-titles.test.ts` pins the album title and guards every child route title against ending with the site name.

## From 42-REVIEW (deferred)
- IN-05: page-titles.test.ts matches only literal title strings and also scans openGraph/twitter titles (which `title.template` does not apply to). Refine in Phase 48.
- IN-06: README.md is still create-next-app boilerplate (it refers to app/page.tsx and Geist). Rewrite in Phase 48 docs.
