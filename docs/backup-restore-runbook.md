# Backup and restore runbook

How hudsonfam data is protected and how to get it back. The owner runs every command here; nothing in this runbook is automated except the nightly workflow (`.github/workflows/backup.yml`).

This repository is public. Every command uses `<placeholders>`. Type real values only into your own terminal at a hidden `read -rs` prompt. Never paste a connection string, key, account id or host name into a file, a commit, an issue, a pull request or a chat.

## What is protected where

| Layer | What it covers | How far back | Where it lives |
|---|---|---|---|
| Trash (soft delete) | Photos deleted from the dashboard | 30 days, then purged | Same database and main bucket; nothing is removed until the purge |
| Neon point-in-time restore | The whole database | 6 hours on this project (`history_retention_seconds: 21600`) | Neon |
| Nightly dump | The whole database, except the rows of `session`, `verification` and `rateLimit` (their tables are dumped empty) | The newest 30 nightly dumps | `<backup-bucket>/db/hudsonfam-<UTC timestamp>.dump` |
| Photo mirror | Every object in the main bucket | Forever; the mirror only adds | `<backup-bucket>/r2/`, same keys as the main bucket |

Things to know:

- Only the owner and admins can delete photos, and only the owner sees and manages the Trash.
- Trash is not an instant takedown. Pages stop listing a trashed photo right away, but an image the public site already served can stay in the Vercel CDN for up to 55 minutes (and in a visitor's browser for up to 5 minutes).
- The purge (the daily cron, Empty Trash, or Delete permanently) never touches the backup bucket. Privacy note: a purged photo stays in `<backup-bucket>/r2/` forever, and its database row stays in older dumps until they rotate out (30 nights). To erase a photo everywhere, also delete its three objects from the backup bucket by hand in the Cloudflare dashboard.
- Restoring a dump signs everyone out: session, verification and rate-limit rows are left out on purpose because they are live tokens and counters.
- Not covered by this job: environment variables (Vercel), Cloudflare and Neon settings, and the GitHub secrets below. Application code lives in Git.

## Recover a deleted photo

**Within 30 days of deleting it:** Dashboard, Photos, Trash, then Restore. The photo returns to the same albums, in the same positions, with its caption and layout. If one of its albums was deleted in the meantime, it shows under All Photos instead.

**After it was purged:** the row is gone from the database and the objects are gone from the main bucket, so both come back from the backups. This writes to production; do it deliberately.

1. Find the photo id and a dump from before the purge. Any dump taken while the photo was in the Trash or before it was deleted has the row.
2. Restore that dump into an empty `restore_check` database on a throwaway branch (see "Restore from a nightly dump", steps 1 to 5).
3. Export the photo row and its album memberships from `restore_check` (run in the work folder from that section, with `RESTORE_URL` still set):

   ```sh
   docker run --rm -i -e RESTORE_URL -v "$PWD:/work" -w /work postgres:18 \
     sh -c 'psql "$RESTORE_URL" -v ON_ERROR_STOP=1 -f -' <<'SQL'
   \copy (SELECT * FROM "Photo" WHERE id = '<photo-id>') TO 'photo.csv' CSV HEADER
   \copy (SELECT * FROM "CollectionPhoto" WHERE "photoId" = '<photo-id>') TO 'collection-photo.csv' CSV HEADER
   SQL
   ```

   Note the row's `originalPath`, `thumbnailPath` and `mediumPath`.
4. Put the three objects back in the main bucket (see "Restore photos from the backup bucket", one photo).
5. Import into production with a direct connection string for the database owner role (`PROD_URL`, read with `read -rs`):

   ```sh
   printf 'Production owner URL: '; read -rs PROD_URL; echo; export PROD_URL
   docker run --rm -i -e PROD_URL -v "$PWD:/work" -w /work postgres:18 \
     sh -c 'psql "$PROD_URL" -v ON_ERROR_STOP=1 --single-transaction -f -' <<'SQL'
   \copy "Photo" FROM 'photo.csv' CSV HEADER
   UPDATE "Photo" SET "deletedAt" = NULL, "deletedById" = NULL WHERE id = '<photo-id>';
   SQL
   docker run --rm -i -e PROD_URL -v "$PWD:/work" -w /work postgres:18 \
     sh -c 'psql "$PROD_URL" -v ON_ERROR_STOP=1 --single-transaction -f -' <<'SQL'
   \copy "CollectionPhoto" FROM 'collection-photo.csv' CSV HEADER
   SQL
   ```

   If the schema changed since the dump, list the columns in the `\copy` commands. If the photo import fails because a referenced row is gone (for example the uploader's account), stop and decide with the data in front of you. If the membership import fails (an album is gone), skip it; the photo then shows under All Photos and can be added to an album from the dashboard.
6. Make one album change in the dashboard (for example reorder and save) so the public photo cache refreshes, then check the photo on the site.
7. Delete the throwaway branch and the two CSV files.

## Neon point-in-time restore (6 hours)

Use this when the whole database went wrong in the last 6 hours (a bad migration, a mass delete). Everything written after the chosen moment is lost. Timestamps are RFC 3339 in UTC, for example `2026-01-31T09:15:00Z`.

**Inspect first (safe, recommended):** create a branch from the moment before the damage and look at it.

- Console: Branches, New branch, choose the production branch as parent and pick the point in time.
- CLI: `neon branches create --name pitr-check-<yyyymmdd> --parent <timestamp>`

To run the app on that branch instead of restoring in place, set `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct) in Vercel Production to the new branch, redeploy, and update the `BACKUP_DATABASE_URL` secret to the new branch's direct host (the `backup_ro` role is copied with the branch).

**Restore in place:** rewinds the production branch itself and keeps its connection strings, so no environment change is needed.

- Console: the production branch, Restore, pick the timestamp, keep the option that saves the current state as a backup branch.
- CLI:

  ```sh
  neon branches restore <production-branch> ^self@<timestamp> --preserve-under-name <production-branch>_before_restore_<yyyymmdd>
  ```

The pre-restore state is kept under the preserve name; delete it once you are sure. After either path, make one album change in the dashboard so the public photo cache refreshes. Photos uploaded after the restore point leave unused objects in the main bucket; they are harmless.

## Restore from a nightly dump

A dump must go into an EMPTY database. A Neon branch starts with a full copy of its parent's data, so the dump goes into a new `restore_check` database inside a throwaway branch, never into an existing database.

Use the `postgres:18` image for every PostgreSQL command. It matches the server and the workflow; the local Mac client is 19, and a newer `pg_restore` can emit settings an older server rejects.

1. Open a work folder and read the backup bucket credentials (token B):

   ```sh
   mkdir -p ~/hudsonfam-restore && cd ~/hudsonfam-restore
   printf 'R2 account id: '; read -rs R2_ACCOUNT_ID; echo
   printf 'Backup token access key id: '; read -rs RCLONE_CONFIG_DST_ACCESS_KEY_ID; echo
   printf 'Backup token secret: '; read -rs RCLONE_CONFIG_DST_SECRET_ACCESS_KEY; echo
   export RCLONE_CONFIG_DST_ACCESS_KEY_ID RCLONE_CONFIG_DST_SECRET_ACCESS_KEY
   export RCLONE_CONFIG_DST_TYPE=s3 RCLONE_CONFIG_DST_PROVIDER=Cloudflare RCLONE_CONFIG_DST_REGION=auto RCLONE_CONFIG_DST_NO_CHECK_BUCKET=true
   export RCLONE_CONFIG_DST_ENDPOINT="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"

   rclone_docker() {
     docker run --rm -v "$PWD:/data" -w /data \
       -e RCLONE_CONFIG_DST_TYPE -e RCLONE_CONFIG_DST_PROVIDER -e RCLONE_CONFIG_DST_REGION \
       -e RCLONE_CONFIG_DST_ACCESS_KEY_ID -e RCLONE_CONFIG_DST_SECRET_ACCESS_KEY \
       -e RCLONE_CONFIG_DST_ENDPOINT -e RCLONE_CONFIG_DST_NO_CHECK_BUCKET \
       -e RCLONE_CONFIG_SRC_TYPE -e RCLONE_CONFIG_SRC_PROVIDER -e RCLONE_CONFIG_SRC_REGION \
       -e RCLONE_CONFIG_SRC_ACCESS_KEY_ID -e RCLONE_CONFIG_SRC_SECRET_ACCESS_KEY \
       -e RCLONE_CONFIG_SRC_ENDPOINT -e RCLONE_CONFIG_SRC_NO_CHECK_BUCKET \
       -e RCLONE_CONFIG_MAIN_TYPE -e RCLONE_CONFIG_MAIN_PROVIDER -e RCLONE_CONFIG_MAIN_REGION \
       -e RCLONE_CONFIG_MAIN_ACCESS_KEY_ID -e RCLONE_CONFIG_MAIN_SECRET_ACCESS_KEY \
       -e RCLONE_CONFIG_MAIN_ENDPOINT -e RCLONE_CONFIG_MAIN_NO_CHECK_BUCKET \
       rclone/rclone:1.76.1 "$@"
   }
   ```

   `-e NAME` without a value passes the variable through from your shell, so values never appear on a command line.
2. Pick and download a dump (names sort oldest to newest), then check it:

   ```sh
   rclone_docker lsf "dst:<backup-bucket>/db/"
   rclone_docker copyto "dst:<backup-bucket>/db/hudsonfam-<UTC timestamp>.dump" "/data/hudsonfam-<UTC timestamp>.dump"
   docker run --rm -v "$PWD:/work" -w /work postgres:18 pg_restore --list "hudsonfam-<UTC timestamp>.dump" > /dev/null && echo "archive OK"
   ```

3. Create a throwaway branch from production in the Neon console (name it `restore-check-<yyyymmdd>`). Copy its direct connection string (pooling off) for the database owner role, and read it:

   ```sh
   printf 'Throwaway branch URL: '; read -rs BRANCH_URL; echo; export BRANCH_URL
   docker run --rm -e BRANCH_URL postgres:18 sh -c 'psql "$BRANCH_URL" -c "CREATE DATABASE restore_check"'
   ```

4. Read the same URL again with the database name changed to `restore_check`, then restore:

   ```sh
   printf 'restore_check URL: '; read -rs RESTORE_URL; echo; export RESTORE_URL
   docker run --rm -e RESTORE_URL -v "$PWD:/work" -w /work postgres:18 \
     sh -c 'pg_restore -v --no-owner --dbname "$RESTORE_URL" "hudsonfam-<UTC timestamp>.dump"'
   ```

   It must end without errors. Any error line means the restore is not trustworthy; stop and look at it.
5. Compare row counts on `restore_check` and on production (the read-only role is enough for production):

   ```sh
   docker run --rm -i -e RESTORE_URL postgres:18 sh -c 'psql "$RESTORE_URL" -At -f -' <<'SQL'
   SELECT 'Photo', count(*) FROM "Photo"
   UNION ALL SELECT 'Collection', count(*) FROM "Collection"
   UNION ALL SELECT 'CollectionPhoto', count(*) FROM "CollectionPhoto"
   UNION ALL SELECT 'user', count(*) FROM "user"
   UNION ALL SELECT 'InviteToken', count(*) FROM "InviteToken"
   UNION ALL SELECT 'account', count(*) FROM "account"
   UNION ALL SELECT '_prisma_migrations', count(*) FROM "_prisma_migrations";
   SQL
   ```

   For the production side, run the same command with `-e BACKUP_DATABASE_URL` and `"$BACKUP_DATABASE_URL"` after reading it with `read -rs`.

   Counts can differ only by what changed since the dump was taken. `session`, `verification` and `rateLimit` restore empty by design.
6. Real recovery only (cutover): plan a short maintenance window. Point `DATABASE_URL` (pooled) and `DIRECT_DATABASE_URL` (direct) in Vercel Production at the restored database, redeploy, re-run the `backup_ro` grants from "Owner setup" there (the dump carries no privileges), and update the `BACKUP_DATABASE_URL` secret. Everyone signs in again.
7. Teardown: delete the throwaway branch in the Neon console (this removes `restore_check` with it), then `rm` the dump from the work folder and close the terminal so the variables are gone.

## Restore photos from the backup bucket

The backup keeps the main bucket's keys under `r2/`:

- `r2/originals/<album-id>/<photo-id>.webp`
- `r2/derived/<photo-id>-thumbnail.webp`
- `r2/derived/<photo-id>-medium.webp`

The exact keys of a photo are its `originalPath`, `thumbnailPath` and `mediumPath`.

Neither backup token can write to the main bucket (token A only reads it). For a restore, create a short-lived R2 token with Object Read & Write on `<main-bucket>` only, and revoke it when done. In the work folder from the previous section:

```sh
printf 'Main bucket write key id: '; read -rs RCLONE_CONFIG_MAIN_ACCESS_KEY_ID; echo
printf 'Main bucket write secret: '; read -rs RCLONE_CONFIG_MAIN_SECRET_ACCESS_KEY; echo
export RCLONE_CONFIG_MAIN_ACCESS_KEY_ID RCLONE_CONFIG_MAIN_SECRET_ACCESS_KEY
export RCLONE_CONFIG_MAIN_TYPE=s3 RCLONE_CONFIG_MAIN_PROVIDER=Cloudflare RCLONE_CONFIG_MAIN_REGION=auto RCLONE_CONFIG_MAIN_NO_CHECK_BUCKET=true
export RCLONE_CONFIG_MAIN_ENDPOINT="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"
```

**One photo:** put its three keys in `keys.txt` (as stored in the row, without the `r2/` prefix), one per line, then dry-run and copy:

```sh
rclone_docker copy "dst:<backup-bucket>/r2" "main:<main-bucket>" --files-from-raw /data/keys.txt --ignore-existing --checksum --dry-run
rclone_docker copy "dst:<backup-bucket>/r2" "main:<main-bucket>" --files-from-raw /data/keys.txt --ignore-existing --checksum
```

**Everything missing from the main bucket:**

```sh
rclone_docker copy "dst:<backup-bucket>/r2" "main:<main-bucket>" --ignore-existing --checksum --transfers 8 --dry-run
rclone_docker copy "dst:<backup-bucket>/r2" "main:<main-bucket>" --ignore-existing --checksum --transfers 8
rclone_docker check "dst:<backup-bucket>/r2" "main:<main-bucket>" --one-way --checksum
```

`--ignore-existing` restores only keys that are missing, so nothing already in the main bucket is overwritten. A full restore also brings back objects of photos that were purged on purpose; with no database row they are never served, but delete them if they must be gone. Never use any rclone command that removes objects (`sync`, `move`, `delete`, `purge`) against either bucket, except `purge` on a scratch prefix as in the restore test.

## Owner setup and secret rotation

One-time setup (the workflow cannot run until all of this exists):

1. **Backup bucket.** In Cloudflare R2, create a private bucket `<backup-bucket>` in the same account. No public access, no custom domain.
2. **Token A (read the main bucket).** R2 API token with Object Read only, applied to `<main-bucket>` only.
3. **Token B (write the backup bucket).** R2 API token with Object Read & Write, applied to `<backup-bucket>` only. Token B can read every dump, and dumps contain password hashes from `account`, so treat it as the most sensitive key here.
4. **Read-only database role.** In the Neon SQL editor on the production branch, as the database owner role, with a long random password from your password manager:

   ```sql
   CREATE ROLE backup_ro WITH LOGIN PASSWORD '<owner-chosen-password>';
   GRANT CONNECT ON DATABASE <database> TO backup_ro;
   GRANT USAGE ON SCHEMA public TO backup_ro;
   GRANT SELECT ON ALL TABLES IN SCHEMA public TO backup_ro;
   GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO backup_ro;
   ALTER DEFAULT PRIVILEGES FOR ROLE <owner-role> IN SCHEMA public GRANT SELECT ON TABLES TO backup_ro;
   ALTER DEFAULT PRIVILEGES FOR ROLE <owner-role> IN SCHEMA public GRANT SELECT ON SEQUENCES TO backup_ro;
   ```

   Check it can read and cannot write:

   ```sql
   SELECT has_table_privilege('backup_ro', '"Photo"', 'SELECT') AS can_read,
          has_table_privilege('backup_ro', '"Photo"', 'INSERT') AS can_write;
   ```

   Expect `true` and `false`. Clear the editor's query history afterwards if it kept the password.
5. **Connection string.** `postgresql://backup_ro:<password>@<direct-host>/<database>?sslmode=require`. Use the direct endpoint: its host name has no `-pooler` part. Dumps over the pooler can fail.
6. **GitHub secrets.** Repository Settings, Secrets and variables, Actions, or `gh secret set <NAME>` (it prompts for the value, so nothing lands in shell history):

   | Secret | Value |
   |---|---|
   | `BACKUP_DATABASE_URL` | The connection string from step 5 |
   | `R2_ACCOUNT_ID` | Cloudflare account id |
   | `R2_SRC_ACCESS_KEY_ID` | Token A access key id |
   | `R2_SRC_SECRET_ACCESS_KEY` | Token A secret |
   | `R2_SRC_BUCKET` | `<main-bucket>` |
   | `R2_DST_ACCESS_KEY_ID` | Token B access key id |
   | `R2_DST_SECRET_ACCESS_KEY` | Token B secret |
   | `R2_DST_BUCKET` | `<backup-bucket>` |

7. **Trash purge cron.** Set `CRON_SECRET` in Vercel Production (letters and digits only, at least 32 characters), then redeploy production; a deployment only picks it up at build. After the next 06:17 UTC run, confirm it returned 2xx in the Vercel project's Cron Jobs log. Until it is set, the purge route rejects every call and nothing is purged.
8. **First run.** Once the workflow is on the default branch: Actions, Backup, Run workflow. Check that the run is green and its summary shows a dump size, the kept-dump count and the object count.

Rotation (any time, and at once if a value might have leaked):

- **An R2 token:** create the new token, update its two secrets, run the workflow by hand, then revoke the old token.
- **The database role:** `ALTER ROLE backup_ro WITH PASSWORD '<new-password>';`, update `BACKUP_DATABASE_URL`, run the workflow by hand.
- **`CRON_SECRET`:** set the new value in Vercel Production and redeploy.

Monthly check (5 minutes):

- Actions, Backup: the latest scheduled run is green. GitHub disables scheduled workflows after 60 days without repository activity; if the workflow shows as disabled, choose Enable workflow and run it once by hand.
- `<backup-bucket>/db/` holds a dump from the last day or two, and up to 30 in total.
- After a new migration adds a table, confirm the next run is still green (the default privileges above cover new tables created by `<owner-role>`).

## Manual backup (same commands as the workflow)

Use this for a backup before a risky change, or when the workflow cannot run. The flags match `.github/workflows/backup.yml` exactly.

```sh
mkdir -p ~/hudsonfam-manual-backup && cd ~/hudsonfam-manual-backup
printf 'BACKUP_DATABASE_URL: '; read -rs BACKUP_DATABASE_URL; echo; export BACKUP_DATABASE_URL
export TS=$(date -u +%Y%m%dT%H%M%SZ)

docker run --rm -i -e BACKUP_DATABASE_URL -e TS -v "$PWD:/work" -w /work postgres:18 sh -s <<'SH'
set -eu
pg_dump --format=custom --no-owner --no-privileges \
  --exclude-table-data='public.session' \
  --exclude-table-data='public.verification' \
  --exclude-table-data='public."rateLimit"' \
  --dbname "$BACKUP_DATABASE_URL" \
  --file "hudsonfam-$TS.dump"
pg_restore --list "hudsonfam-$TS.dump" > /dev/null
echo "dump OK"
SH
```

The quoted heredoc (`<<'SH'`) means `$BACKUP_DATABASE_URL` is expanded inside the container, so the value never appears on a command line.

Upload it with token B (set up `rclone_docker` and the `dst` variables as in "Restore from a nightly dump", step 1), then confirm it is listed:

```sh
rclone_docker copyto "/data/hudsonfam-$TS.dump" "dst:<backup-bucket>/db/hudsonfam-$TS.dump"
rclone_docker lsf --files-only "dst:<backup-bucket>/db/" | grep -Fx "hudsonfam-$TS.dump"
```

To mirror photos by hand as well, set the `src` variables the same way with token A (`RCLONE_CONFIG_SRC_*`, same endpoint), then:

```sh
rclone_docker copy "src:<main-bucket>" "dst:<backup-bucket>/r2" --checksum --transfers 8 --fast-list
```

The next scheduled run prunes old dumps; a manual dump counts toward the 30 kept. Delete the local dump file when done.

## When a backup fails

GitHub emails failures of scheduled runs to the person who last changed the schedule in the workflow file. Open the failed run in Actions and find the failed step:

- **Install PostgreSQL 18 client:** an apt or network error usually clears on a re-run. "PGDG key fingerprint mismatch" means the downloaded signing key is not the one pinned: stop, do not bypass it, and check the PostgreSQL apt wiki for a key change before updating the pinned fingerprint.
- **Install rclone:** a checksum failure means the download is not the pinned release: stop and investigate. Only change the hash as part of a deliberate upgrade, taking it from the release's `SHA256SUMS` and checking it matches the GitHub release.
- **Check server version:** "Server is PostgreSQL N" means Neon moved to a newer major. Raise the client in the workflow (package name and `/usr/lib/postgresql/<N>/bin` paths) and the `postgres:<N>` image in this runbook together. An authentication error means the `backup_ro` password and the secret no longer match.
- **Dump, verify and upload:** "permission denied for table" means a table is missing the `backup_ro` grant; re-run the `GRANT SELECT ON ALL TABLES` line. A 403 from rclone means token B was revoked, expired or is scoped to the wrong bucket, or `R2_ACCOUNT_ID` is wrong.
- **Mirror photos:** a 403 points at token A or `R2_SRC_BUCKET`.

The photo mirror still runs when the dump fails, and old dumps are pruned only after a new dump was uploaded and confirmed, so a broken run never shrinks the backup. Re-run with Re-run jobs, or Actions, Backup, Run workflow. If the workflow was disabled for inactivity, enable it and run it once by hand.

## Restore test record

The one-time restore test (D-15): a dump made exactly as the workflow makes it is restored into an empty `restore_check` database on a throwaway branch, row counts are compared with production, a sample of mirrored photos is copied to the scratch prefix `<backup-bucket>/restore-check/` and checked against the main bucket, and then the branch and the scratch prefix are removed. Never against production data in place. Record dates, counts and pass or fail only. Counts are source / restored.

| Date (UTC) | Dump used | Photo | Collection | CollectionPhoto | user | InviteToken | account | _prisma_migrations | R2 objects checked | Teardown confirmed | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|---|

No restore test is recorded yet; the 47-18 rehearsal fills the first row.
