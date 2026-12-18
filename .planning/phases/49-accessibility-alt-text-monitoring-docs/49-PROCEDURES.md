# Phase 49 shared procedures

Referenced by every `49-NN-PLAN.md` (`@.planning/phases/49-accessibility-alt-text-monitoring-docs/49-PROCEDURES.md` in each plan's context). A plan's own `<procedures>` block adds plan-specific steps only.

## Paths

- `$REPO` = the main working tree, `~/Developer/hudsonfam` (set it with `REPO="$HOME/Developer/hudsonfam"`). Every code plan runs here, sequentially. No worktrees: `.env.local` is gitignored, so live DB, R2 and worker steps cannot run in one, and `generated/` (the Prisma client from 49-02) lives only here.
- `$SCR` = `/private/tmp/claude-501/s/719011484484/scratchpad`. Run `mkdir -p "$SCR"` first. Never inside the repo. All test output, logs, commit messages and drafts go here.
- Branch: `phase/49-accessibility-alt-text-monitoring-docs`. `git branch --show-current` must print it before any commit.

## Invariants

- **I-1 bun only.** `bun install`, `bun add`, `bun run`, `bunx`. Never npm, npx, pnpm or yarn. No install, add, remove or update except in a task that names it: 49-06 (`playwright`), 49-14 (one `bunx fallow` run), 49-17 (`uv` install of `mlx-vlm==0.8.5`), 49-21 (`bun install --frozen-lockfile` in the worker clone). The Aikido Safe Chain 48 h minimum package age is never bypassed: no `--safe-chain-skip-minimum-package-age`, no `SAFE_CHAIN_*` variable, no `--exclude-newer` later than 48 h before now. If a resolve is held by the age gate, stop and report; do not pick a different package.
- **I-2 Staging.** Stage explicit paths only (`git rm` for deletions). Never `git add -A`, `git add .`, `git commit -a`, `--amend` or `--no-verify`. Never stage `CLAUDE.md` (gitignored, local only), `.env*`, `generated/`, anything under `$SCR`, or any file the plan does not list. The owner may have unrelated local files: leave them untouched and unstaged.
- **I-3 Secrets.** Never read, cat, grep, source or print `.env*`. Never run `env`, `printenv` or `set`. Never echo a secret value. Logs and SUMMARYs carry `errorCode(err)` codes only, never raw SDK, Prisma or network messages (they embed hosts).
- **I-4 Remote writes.** No `git push`, PR, merge, tag, `gh` write, or GitHub/Vercel setting change, except the actions named in these checkpoint questions, each after its recorded owner go: 49-18 (push `phase/49-accessibility-alt-text-monitoring-docs` and open one pull request into `main`), 49-19 (push the 49-18 SUMMARY commit to the PR branch and merge the PR) and 49-20 (`gh workflow run`). A go covers only the actions named in its question. Every additional push, including a later SUMMARY or STATE commit, must be named in a checkpoint question before it runs; a go for one push never covers a later one. Otherwise `gh` is read-only (GET).
- **I-5 Public repo.** Committed files contain no emails, secrets, tokens, IP addresses, database or R2 hostnames, Neon project ids, real photo or user ids, album slugs other than `memorial`/`featured`, or absolute home-directory paths. SUMMARYs record counts, booleans and timings only.
- **I-6 Root fixes.** Never suppress a warning, skip or `.only` a test, or add an allowlist entry without a reason string. `bun run lint --max-warnings=0` stays at 0 and the `src/__tests__/setup.ts` warning collector stays green.
- **I-7 Replaced tests (Phase 48 D-10).** When a test's expectation changes, write the new behavioural assertion first, run it RED against the current code and record the failing output, then change the code, then delete or rewrite the old assertion. Brand-new test files must also be shown RED before the implementation exists (record the output).
- **I-8 Database.** Live reads are SELECT-only through the Neon MCP `run_sql` tool, project id from the executor memory note `vercel-debugging-access.md` (never written into a committed file). Schema checks via `information_schema` filter `table_schema = 'public'`. Never `prisma db push`, `prisma migrate dev`, `prisma migrate reset` or `prisma migrate resolve`. The only production schema write in the phase is 49-16's `bunx prisma migrate deploy` after its go. The only production data writes are the worker's guarded `updateMany` calls in 49-22 after its go and the reviewer's own dashboard actions.
- **I-9 Mac services.** Never touch the `com.mlx.general-chat` launchd job (port 8081), `~/mlx-server-venv`, Tailscale (no install, upgrade, login, logout, `tailscale up`), or any LaunchAgent other than `com.thehudsonfam.alt-text-worker`. A read-only `curl -s http://127.0.0.1:8081/v1/models` and `launchctl print gui/$(id -u)/com.mlx.general-chat` are allowed.
- **I-10 Owner gos.** A go covers exactly the actions its checkpoint question names (one question may name several) and never carries over to another action, task or plan. Checkpoints are never auto-approved (`workflow.auto_advance` is ignored). Record the reply verbatim with `date -u +%Y-%m-%dT%H:%M:%SZ`. Any reply other than the named go word stops the plan and is reported.

## P-TEST `<label>` `<files...>`

`mkdir -p "$SCR" && bunx vitest run <files...> > "$SCR/<label>.log" 2>&1; s=$?; tail -n 40 "$SCR/<label>.log"; exit $s`

On a failure, copy the failing file, test name, assertion message and stack verbatim from `$SCR/<label>.log` into the report and the SUMMARY. Never re-run to make a failure disappear.

## P-GATE

In `$REPO`, stopping at the first failure, each command to its own full log:

1. `bun run lint --max-warnings=0 > "$SCR/<plan>-lint.log" 2>&1` exits 0.
2. `bun run typecheck > "$SCR/<plan>-typecheck.log" 2>&1` exits 0. On TS2882 under `./.next/types` run `rm -f next-env.d.ts` and re-run once.
3. `bun run test > "$SCR/<plan>-test.log" 2>&1` exits 0. Record the file and test counts from the last lines of the log.

## P-HERMETIC (mirrors the CI `prisma validate · build` job; never runs in `$REPO`)

1. `rm -rf "$SCR/hb49" && git clone --quiet --no-hardlinks "$REPO" "$SCR/hb49"` (committed HEAD only; untracked `.env*` files are not copied).
2. `cp -cR "$REPO/node_modules" "$SCR/hb49/node_modules"` (APFS clone, no download).
3. `ls -a "$SCR/hb49" | grep -c '^\.env'` prints `0`.
4. `(cd "$SCR/hb49" && unset DATABASE_URL RESEND_API_KEY CRON_SECRET OWNER_EMAIL R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET R2_ENDPOINT R2_PUBLIC_URL && export DIRECT_DATABASE_URL=postgresql://user:password@localhost:5432/db BETTER_AUTH_URL=http://localhost:3000 BETTER_AUTH_SECRET=ci-placeholder-secret-0123456789abcdef GOOGLE_CLIENT_ID=ci-placeholder GOOGLE_CLIENT_SECRET=ci-placeholder NEXT_TELEMETRY_DISABLED=1 && bunx prisma generate > "$SCR/hb49-gen.log" 2>&1 && bunx prisma validate && bun run build) > "$SCR/hb49.log" 2>&1; echo "exit=$?"`
5. Pass = `exit=0`, `grep -E "Generating static pages.*\(([0-9]+)/\1\)" "$SCR/hb49.log"` matches (record the count), and `grep -inE "warn|error" "$SCR/hb49.log" | grep -v "No build cache found"` prints nothing.

## P-COMMIT

Write the message to `$SCR/commit-49-NN-T.txt` with the Write tool. It ends with exactly these two lines:

    [hudsor01]
    Claude-Session: https://claude.ai/code/session_01GRxPBnnbLJD8zXTzG7jtKX

Stage the task's explicit paths. `git diff --cached --name-only` must list exactly those paths. Then `git commit -F "$SCR/commit-49-NN-T.txt"`.

## P-CLOSE (last step of every plan)

1. Write `.planning/phases/49-accessibility-alt-text-monitoring-docs/49-NN-SUMMARY.md` from `$HOME/.claude/get-shit-done/templates/summary.md`. Include gate counts, RED proofs, decisions taken at execution, deviations and any verbatim failure text. Counts and booleans only (I-5).
2. `gsd-sdk query roadmap.update-plan-progress 49` then `gsd-sdk query state.advance-plan`.
3. P-COMMIT with exactly the SUMMARY, `.planning/STATE.md` and `.planning/ROADMAP.md` (plus any planning file the plan names), subject `docs(49-NN): plan summary`.
4. `git status --porcelain` shows no file this plan touched left modified or untracked.

## P-OWNER-GO `<action>`

Present the checkpoint's context, stop, and wait. Record the reply verbatim with a UTC timestamp in the `$SCR` draft. Only the go word named by the checkpoint continues. Nothing in the checkpoint task itself runs the action.
