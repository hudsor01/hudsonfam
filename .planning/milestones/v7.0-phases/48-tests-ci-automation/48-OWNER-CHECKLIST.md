# Phase 48 Owner Checklist

Exact steps to turn the Phase 48 gates on for `main`. Claude does the push, PR and merge steps only after your explicit go in chat for that specific action. Claude never changes GitHub or Vercel settings.

1. **Push (Owner go, then Claude).** Say "go push". Claude runs `git push -u origin phase/48-tests-ci-automation` (no `--force`). Verified by `git ls-remote origin phase/48-tests-ci-automation` equalling the local HEAD.

2. **Open the PR (Owner go, then Claude).** Say "go PR". Claude runs `gh pr create --base main` with a body ending in the two attribution lines (`[hudsor01]` and the session URL). Verified by `gh pr checks` listing `lint · typecheck · test`, `prisma validate · build`, `audit` and `Vercel`, all green.

3. **Add the required checks (Owner only, after step 2 shows all four green).** GitHub > Settings > Branches > edit the `main` rule > "Require status checks to pass before merging":
   - keep `lint · typecheck · test`
   - search for and add `prisma validate · build`, `audit` and `Vercel`
   - keep "Require branches to be up to date before merging" on
   - leave force pushes off, deletions off, and "Do not allow bypassing the above settings" (enforce admins) on
   - Save.

   `audit` is required by decision D-02, so a newly published high or critical advisory blocks every merge until a bump lands. That is intended.

4. **Verify protection (Claude, read-only).** `gh api repos/hudsor01/hudsonfam/branches/main/protection --jq '.required_status_checks.contexts'` must list exactly the four contexts (`lint · typecheck · test`, `prisma validate · build`, `audit`, `Vercel`), and `--jq '.required_status_checks.strict'` must print `true`. Today (2026-12-18) only `lint · typecheck · test` is listed.

5. **Confirm CRON_SECRET (Owner only).** In Vercel, Production scope, confirm `CRON_SECRET` is at least 32 characters (the minimum raised in 48482a9). Only confirm the length; do not paste the value anywhere. If it is shorter: generate a new one locally with `openssl rand -hex 32` (64 characters), paste it only into Vercel, and redeploy. Never put it in chat, issues or files.

6. **Merge (Owner go).** Say "go merge". Either you merge in GitHub, or Claude runs `gh pr merge` only on that explicit go. Then confirm the Vercel production deploy is green.

7. **First audit run (Owner go, after merge).** Actions > Audit > Run workflow on `main` (or wait for the 06:17 UTC run). It must be green. GitHub emails failed scheduled runs to the account that last edited the cron line, and disables the scheduled workflow after 60 days without repository activity in a public repo (re-enable from the Actions tab; any push keeps it alive).
