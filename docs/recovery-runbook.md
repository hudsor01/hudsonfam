# Recovery runbook

How hudsonfam data can be recovered, and the one setting the Trash purge needs. There is no separate backup copy of the database or the photos: the owner decided on 2026-12-15 that the Trash and Neon's built-in restore are enough for this site.

This repository is public. Every command uses `<placeholders>`. Type real values only into your own terminal or the provider's dashboard. Never paste a connection string, key, account id or host name into a file, a commit, an issue, a pull request or a chat.

## What is protected where

| Layer | What it covers | How far back | Where it lives |
|---|---|---|---|
| Trash (soft delete) | Photos deleted from the dashboard | 30 days, then purged | Same database and photo bucket; nothing is removed until the purge |
| Neon point-in-time restore | The whole database | 6 hours on this project (`history_retention_seconds: 21600`) | Neon |

Things to know:

- Only the owner and admins can delete photos, and only the owner sees and manages the Trash.
- Trash is not an instant takedown. Pages stop listing a trashed photo right away, but an image the public site already served can stay in the Vercel CDN for up to 55 minutes (and in a visitor's browser for up to 5 minutes).
- A purge (the daily cron, Empty Trash, or Delete permanently) is final. It removes the database row and the three image files from the photo bucket, and there is no other copy.
- Not covered: environment variables (Vercel), Cloudflare and Neon settings. Application code lives in Git.

## Recover a deleted photo

**Within 30 days of deleting it:** Dashboard, Photos, Trash, then Restore. The photo returns to the same albums, in the same positions, with its caption and layout. If one of its albums was deleted in the meantime, it shows under All Photos instead.

**After it was purged:** it cannot be recovered. Upload the original again if you still have it.

## Neon point-in-time restore (6 hours)

Use this when the whole database went wrong in the last 6 hours (a bad migration, a mass delete). Everything written after the chosen moment is lost. Timestamps are RFC 3339 in UTC, for example `2026-01-31T09:15:00Z`.

**Inspect first (safe, recommended):** create a branch from the moment before the damage and look at it.

- Console: Branches, New branch, choose the production branch as parent and pick the point in time.
- CLI: `neon branches create --name pitr-check-<yyyymmdd> --parent <timestamp>`

To run the app on that branch instead of restoring in place, first follow **Before any restore or database switch** below, then set `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct) in Vercel Production to the new branch and redeploy.

**Restore in place:** rewinds the production branch itself and keeps its connection strings, so no environment change is needed. Follow **Before any restore or database switch** below first.

- Console: the production branch, Restore, pick the timestamp, keep the option that saves the current state as a backup branch.
- CLI:

  ```sh
  neon branches restore <production-branch> ^self@<timestamp> --preserve-under-name <production-branch>_before_restore_<yyyymmdd>
  ```

The pre-restore state is kept under the preserve name; delete it once you are sure. After either path, make one album change in the dashboard so the public photo cache refreshes.

**Before any restore or database switch:** this covers restoring in place, pointing Production `DATABASE_URL` at a branch, and switching it back later.

1. Disable the purge cron in Vercel (Project, Settings, Cron Jobs) **before** the restore or the switch. While it is disabled the Trash is not purged either; trashed photos just stay in the Trash.
2. Know what you lose. A photo uploaded after the restore point (or, when switching databases, any photo that exists only in the database you are leaving) keeps its files in the photo bucket but has no database row. The app cannot show, list or restore it, and nothing can attach those files to a row again.
3. Know what re-enabling does. The orphan sweep treats those files as orphans: once they are 48 hours old, the next run after you re-enable the cron deletes them permanently. There is no other copy.
4. Keep the cron disabled until you have uploaded again, from the phone or computer that took them, every photo from that window you want to keep. The new uploads get their own rows and files, so the sweep leaves them alone.
5. Then re-enable the cron. The old, unreachable files are deleted on a later run; that is expected.

The reverse case needs a clean-up. A photo purged after the restore point comes back as a database row, but its image files are gone for good, so it shows as a placeholder tile (on the public site too, if it was published). After the restore, remove each such photo: Move to Trash, then Delete permanently in the Trash. Deleting a photo whose files are already missing is safe.

## Trash purge cron

The daily purge (`/api/cron/purge-trash`, 06:17 UTC, `vercel.json`) only runs when `CRON_SECRET` is set:

1. Set `CRON_SECRET` in Vercel Production only: letters and digits, at least 32 characters (`openssl rand -hex 32`).
2. Redeploy production; a deployment only picks it up at build.
3. After the next 06:17 UTC run, confirm it returned 2xx in the Vercel project's Cron Jobs log.

Until it is set, the route rejects every call and nothing is purged; trashed photos simply stay in the Trash.

To rotate it, set the new value in Vercel Production and redeploy.

### Orphan sweep

After purging the Trash, the same daily run sweeps photo-bucket files that have no database row. It deletes only on the production deployment; on a preview deployment or a local server it counts and deletes nothing (the response shows `sweep.dryRun: true`). It only looks under `originals/` and `derived/`, only deletes files older than 48 hours, never touches files of photos still in the Trash, and removes at most 1000 files per run. Each run reads at most 20,000 file names per folder; once the photo library is larger than that, each day's run starts further along and wraps around, so every file is checked within a few days. It skips the run entirely if the photo table looks empty or most files look orphaned. Logs show counts and error codes only, never file names.

An abort (`orphan sweep aborted`) or a failed delete (`orphan sweep delete failures`) is logged at error level in the Vercel function logs, and the cron response carries `sweep.aborted` and `sweep.errorCodes`. The `orphan_ratio` abort does not clear by itself: nothing reduces the orphan count while the sweep is skipping, so it repeats every day. When you see it:

1. Run the dry run below and confirm the counts look like real leftovers (for example after a bucket outage during a large Trash purge), not a database that does not match the bucket.
2. If the database is the wrong one, fix `DATABASE_URL` first; the sweep is doing its job by refusing.
3. If the orphans are real, clearing them needs a one-off, supervised run with the ratio guard relaxed, done as a reviewed code change. There is deliberately no setting or option that relaxes the guard.

Dry run (counts only, never deletes; run from the main checkout, which has `.env.local`):

```sh
bun run scripts/sweep-orphans.ts
```

Before restoring the database or pointing the app at another database, follow **Before any restore or database switch** above: disable the cron first and keep it disabled until the photos you want from that window are uploaded again.
