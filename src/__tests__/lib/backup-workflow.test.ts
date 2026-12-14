// @vitest-environment node
// DATA-06 / D-11..D-14, D-19: static guard for the nightly backup workflow.
// The repository is public, so anyone can read run logs: the rules below keep
// secrets out of scripts, dumps out of artifacts, and backups append-only.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const workflow = readFileSync(join(root, '.github/workflows/backup.yml'), 'utf8');
const lines = workflow.split('\n');

const RCLONE_SHA256 = '76e009a1d5d9325eeec3f9e0f6140c48f7b06a8cc66cec4d8ce8f1024ffa6c31';
const PGDG_FINGERPRINT = 'B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8';

// Every `run:` script body: the lines indented deeper than the `run:` key.
function runBlocks(): string[] {
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:- )?run:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const indent = m[1].length;
    const inline = m[2].trim();
    if (inline !== '' && inline !== '|' && inline !== '>' && !/^[|>][-+]?$/.test(inline)) {
      blocks.push(inline);
      continue;
    }
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const line = lines[j];
      if (line.trim() === '') {
        body.push('');
        continue;
      }
      if (line.length - line.trimStart().length <= indent) break;
      body.push(line);
    }
    blocks.push(body.join('\n'));
    i = j - 1;
  }
  return blocks;
}

// Script text only (comment lines dropped), so commentary cannot satisfy or trip a rule.
const scriptLines = lines.filter((l) => !l.trim().startsWith('#'));
const script = scriptLines.join('\n');

describe('backup workflow safety (DATA-06, D-13)', () => {
  it('runs only on a schedule and on manual dispatch', () => {
    expect(workflow).toMatch(/^on:\s*$/m);
    expect(workflow).toMatch(/^\s+schedule:\s*$/m);
    expect(workflow).toMatch(/^\s+- cron: "23 7 \* \* \*"\s*$/m);
    expect(workflow).toMatch(/^\s+workflow_dispatch:/m);
    expect(workflow).not.toMatch(/pull_request/);
    expect(workflow).not.toMatch(/^\s+push:/m);
  });

  it('has read-only permissions, a non-cancelling concurrency group and a job timeout', () => {
    expect(workflow).toMatch(/^permissions:\s*\n\s+contents: read\s*$/m);
    expect(workflow).not.toMatch(/:\s*write\b/);
    expect(workflow).toMatch(/^concurrency:\s*\n\s+group: backup\s*\n\s+cancel-in-progress: false\s*$/m);
    expect(workflow).toMatch(/^\s+timeout-minutes: \d+\s*$/m);
  });

  it('pins every action by full SHA with a version comment and never uploads artifacts', () => {
    const uses = scriptLines.filter((l) => /^\s*(?:- )?uses:/.test(l));
    for (const line of uses) {
      expect(line).toMatch(/@[0-9a-f]{40} # v\d/);
    }
    expect(workflow).not.toMatch(/upload-artifact/);
  });

  it('starts every run block with strict mode and never enables tracing', () => {
    const blocks = runBlocks();
    expect(blocks.length).toBeGreaterThanOrEqual(6);
    for (const block of blocks) {
      expect(block.trim().split('\n')[0].trim()).toBe('set -euo pipefail');
    }
    expect(workflow).not.toMatch(/set -[a-wyz]*x/);
    expect(workflow).not.toMatch(/set -o xtrace/);
  });

  it('never interpolates secrets or expressions into a run script', () => {
    for (const block of runBlocks()) {
      expect(block).not.toContain('${{');
      expect(block).not.toMatch(/secrets\./);
    }
    // Secrets reach scripts only as env values.
    for (const line of scriptLines.filter((l) => l.includes('secrets.'))) {
      expect(line).toMatch(/^\s+[A-Z0-9_]+: .*\$\{\{ secrets\.[A-Z0-9_]+ \}\}/);
    }
  });

  it('verifies the PGDG signing key fingerprint before adding the apt source', () => {
    expect(workflow.match(new RegExp(PGDG_FINGERPRINT, 'g'))).toHaveLength(1);
    const gpgAt = script.indexOf('gpg --show-keys');
    const fprAt = script.indexOf(PGDG_FINGERPRINT);
    const sourceAt = script.indexOf('https://apt.postgresql.org/pub/repos/apt');
    expect(gpgAt).toBeGreaterThan(-1);
    expect(fprAt).toBeGreaterThan(gpgAt);
    expect(sourceAt).toBeGreaterThan(fprAt);
    expect(script).toMatch(/::error::PGDG key fingerprint mismatch/);
    expect(script).toContain('noble-pgdg main');
    expect(script).toContain('postgresql-client-18');
    expect(workflow).toMatch(/runs-on: ubuntu-24\.04/);
  });

  it('installs a pinned rclone only after its SHA256 checks out', () => {
    expect(workflow.match(new RegExp(RCLONE_SHA256, 'g'))).toHaveLength(1);
    expect(script).toContain('https://downloads.rclone.org/v1.76.1/rclone-v1.76.1-linux-amd64.zip');
    expect(script).toMatch(new RegExp(`echo "${RCLONE_SHA256}  rclone-v1\\.76\\.1-linux-amd64\\.zip" \\| sha256sum -c -`));
    expect(script.indexOf('sha256sum -c')).toBeLessThan(script.indexOf('unzip'));
    expect(script).not.toMatch(/curl[^\n]*\|\s*(?:sudo\s+)?(?:ba)?sh/);
  });

  it('dumps with a PG18 client, excludes token tables and checks the archive', () => {
    expect(script).toContain('/usr/lib/postgresql/18/bin/pg_dump --format=custom --no-owner --no-privileges');
    expect(script).toContain("--exclude-table-data='public.session'");
    expect(script).toContain("--exclude-table-data='public.verification'");
    expect(script).toContain(`--exclude-table-data='public."rateLimit"'`);
    expect(script).toContain('pg_restore --list');
    expect(script).toContain('SHOW server_version_num');
    expect(script).toMatch(/hudsonfam-\$TS\.dump/);
  });

  it('only ever adds to the backup bucket, pruning nothing but old dumps under db/', () => {
    expect(script).toMatch(/rclone copy "src:\$SRC_BUCKET" "dst:\$DST_BUCKET\/r2"/);
    expect(script).not.toMatch(/rclone\s+(?:sync|move|moveto|delete|purge|rmdir|rmdirs|cleanup|dedupe)\b/);
    const deletes = scriptLines.filter((l) => l.includes('deletefile'));
    expect(deletes.length).toBeGreaterThan(0);
    for (const line of deletes) {
      expect(line).toContain('/db/');
    }
    expect(script).toContain('head -n -30');
    expect(script).toMatch(/\^hudsonfam-\[0-9\]\{8\}T\[0-9\]\{6\}Z\\\.dump\$/);
  });

  it('keeps the photo mirror running when the dump fails and prunes only after a verified upload', () => {
    expect(workflow).toMatch(/if: \$\{\{ steps\.dump\.outcome == 'success' \}\}/);
    expect(workflow).toMatch(/if: \$\{\{ !cancelled\(\) && steps\.rclone\.outcome == 'success' \}\}/);
  });
});

const runbook = readFileSync(join(root, 'docs/backup-restore-runbook.md'), 'utf8');

const RUNBOOK_HEADINGS = [
  '## What is protected where',
  '## Recover a deleted photo',
  '## Neon point-in-time restore (6 hours)',
  '## Restore from a nightly dump',
  '## Restore photos from the backup bucket',
  '## Owner setup and secret rotation',
  '## Manual backup (same commands as the workflow)',
  '## When a backup fails',
  '## Restore test record',
];

describe('backup and restore runbook (DATA-06, D-14)', () => {
  it('has the nine required sections in order', () => {
    const headings = runbook.split('\n').filter((l) => l.startsWith('## '));
    expect(headings).toEqual(RUNBOOK_HEADINGS);
  });

  it('uses the same dump flags and archive check as the workflow', () => {
    expect(runbook).toContain('pg_dump --format=custom --no-owner --no-privileges');
    expect(runbook).toContain("--exclude-table-data='public.session'");
    expect(runbook).toContain("--exclude-table-data='public.verification'");
    expect(runbook).toContain(`--exclude-table-data='public."rateLimit"'`);
    expect(runbook).toContain('pg_restore --list');
    expect(runbook).toContain('postgres:18');
    expect(runbook).toContain('rclone/rclone:1.76.1');
    expect(runbook).toContain('read -rs');
  });

  it('names every secret the workflow reads', () => {
    const names = new Set(
      [...workflow.matchAll(/\$\{\{ secrets\.([A-Z0-9_]+) \}\}/g)].map((m) => m[1]),
    );
    expect(names.size).toBe(8);
    for (const name of names) {
      expect(runbook).toContain(`\`${name}\``);
    }
  });

  it('keeps a restore test record table with the agreed columns', () => {
    const record = runbook.slice(runbook.indexOf('## Restore test record'));
    expect(record).toMatch(
      /^\| Date \(UTC\) \| Dump used \| Photo \| Collection \| CollectionPhoto \| user \| InviteToken \| account \| _prisma_migrations \| R2 objects checked \| Teardown confirmed \| Outcome \|$/m,
    );
  });

  it('contains no emails, hosts, ids or bucket names (public repo)', () => {
    expect(runbook).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(runbook).not.toMatch(/neon\.tech/);
    expect(runbook).not.toMatch(/vercel\.app/);
    // Connection strings carry placeholders only, host included.
    expect(runbook).not.toMatch(/postgres(?:ql)?:\/\/[^\s`]*@(?!<)/);
    expect(runbook).not.toMatch(/postgres(?:ql)?:\/\/(?!<|backup_ro:<)/);
    expect(runbook).not.toMatch(/\bep-[a-z0-9-]{6,}/);
    expect(runbook).not.toMatch(/\bbr-[a-z0-9-]{6,}/);
    expect(runbook).not.toMatch(/\b[a-z]+-[a-z]+-\d{8}\b/);
    expect(runbook).not.toMatch(/-pooler\.[a-z0-9]/);
    expect(runbook).not.toMatch(/\b\d{1,3}(?:\.\d{1,3}){3}\b/);
    expect(runbook).not.toMatch(/[0-9a-f]{32}/);
    expect(runbook).not.toMatch(/hudsonfam-(?:photos|backup)\b/);
    for (const m of runbook.matchAll(/([^\s/"]*)\.r2\.cloudflarestorage\.com/g)) {
      expect(['<account-id>', '$R2_ACCOUNT_ID']).toContain(m[1]);
    }
  });
});
