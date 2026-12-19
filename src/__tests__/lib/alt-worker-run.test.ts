// @vitest-environment node
// QUAL-09 (D-15): the worker clone updates itself at the start of each run.
// The real shell script runs against throwaway git repos with fake bun and
// fake Safe Chain binaries; nothing touches the network or a real clone.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const SCRIPT_SRC = path.join(REPO_ROOT, "scripts/alt-worker-run.sh");
const PLACEHOLDER_DB = "postgresql://user:password@localhost:5432/db";

const GIT_ENV = {
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.invalid",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.invalid",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
};

let tmp: string;
let origin: string;
let clone: string;
let record: string;
let fakeBun: string;
let fakeSafeChain: string;
let envFile: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    env: { PATH: process.env.PATH ?? "", HOME: tmp, NODE_ENV: "test", ...GIT_ENV },
    encoding: "utf8",
    // Capture stderr: git's advisory warnings (cloning the empty origin) would
    // otherwise print on every run. A failing command still throws with it.
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/** Fake binary: records its args; fails while failFlag exists, or once if failOnceFlag exists. */
function writeFake(file: string, name: string, failFlag: string, failOnceFlag = `${failFlag}-once`) {
  fs.writeFileSync(
    file,
    [
      "#!/bin/sh",
      `echo "${name} $* DB=\${DIRECT_DATABASE_URL:-}" >> "${record}"`,
      `if [ -f "${failFlag}" ]; then exit 1; fi`,
      `if [ -f "${failOnceFlag}" ]; then rm -f "${failOnceFlag}"; exit 1; fi`,
      "exit 0",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
}

/** Commit a change on origin/main through a scratch work clone. */
function pushToOrigin(files: Record<string, string>) {
  const work = path.join(tmp, "work");
  fs.rmSync(work, { recursive: true, force: true });
  git(tmp, "clone", "--quiet", origin, work);
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(work, name)), { recursive: true });
    fs.writeFileSync(path.join(work, name), body);
    git(work, "add", name);
  }
  git(work, "commit", "--quiet", "-m", "change");
  git(work, "push", "--quiet", "origin", "main");
}

function run(extraEnv: Record<string, string> = {}) {
  const res = spawnSync("/bin/sh", ["scripts/alt-worker-run.sh", fakeBun, envFile], {
    cwd: clone,
    env: {
      PATH: process.env.PATH ?? "",
      HOME: tmp,
      NODE_ENV: "test",
      ALT_SAFE_CHAIN: fakeSafeChain,
      ...GIT_ENV,
      ...extraEnv,
    },
    encoding: "utf8",
  });
  const lines = fs.existsSync(record) ? fs.readFileSync(record, "utf8").split("\n").filter(Boolean) : [];
  return { status: res.status, out: `${res.stdout}${res.stderr}`, lines };
}

const WORKER_LINE = () => `bun --env-file=${envFile} run scripts/alt-text-worker.ts --quiet DB=`;
const installLines = (lines: string[]) => lines.filter((l) => l.includes("install"));

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alt-worker-run-"));
  origin = path.join(tmp, "origin.git");
  clone = path.join(tmp, "clone");
  record = path.join(tmp, "record.txt");
  envFile = path.join(tmp, "worker.env");
  fakeBun = path.join(tmp, "bun");
  fakeSafeChain = path.join(tmp, "safe-chain");
  writeFake(fakeBun, "bun", path.join(tmp, "fail-bun"));
  writeFake(fakeSafeChain, "safe-chain", path.join(tmp, "fail-install"));
  fs.writeFileSync(envFile, "");

  git(tmp, "init", "--quiet", "--bare", "--initial-branch=main", origin);
  git(tmp, "clone", "--quiet", origin, clone);
  git(clone, "checkout", "--quiet", "-B", "main");
  fs.mkdirSync(path.join(clone, "scripts"), { recursive: true });
  fs.copyFileSync(SCRIPT_SRC, path.join(clone, "scripts/alt-worker-run.sh"));
  fs.writeFileSync(path.join(clone, "bun.lock"), "lock1\n");
  fs.writeFileSync(path.join(clone, "package.json"), "{}\n");
  fs.mkdirSync(path.join(clone, "prisma"));
  fs.writeFileSync(path.join(clone, "prisma/schema.prisma"), "// s1\n");
  git(clone, "add", ".");
  git(clone, "commit", "--quiet", "-m", "init");
  git(clone, "push", "--quiet", "-u", "origin", "main");
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("alt-worker-run.sh", () => {
  it("is committed executable and free of bypass flags", () => {
    const staged = git(REPO_ROOT, "ls-files", "-s", "scripts/alt-worker-run.sh");
    expect(staged.startsWith("100755")).toBe(true);
    const src = fs.readFileSync(SCRIPT_SRC, "utf8");
    for (const banned of ["--safe-chain-skip", "SAFE_CHAIN_", ".env.local", "8081"]) {
      expect(src).not.toContain(banned);
    }
  });

  it("runs the worker without installing or logging when up to date", () => {
    const r = run();
    expect(r.status).toBe(0);
    expect(installLines(r.lines)).toEqual([]);
    expect(r.lines).toEqual([WORKER_LINE()]);
    expect(r.out).toBe("");
  });

  it("fast-forwards and installs through Safe Chain on a bun.lock change", () => {
    const old = git(clone, "rev-parse", "HEAD");
    pushToOrigin({ "bun.lock": "lock2\n" });
    const r = run();
    expect(r.status).toBe(0);
    expect(git(clone, "rev-parse", "HEAD")).not.toBe(old);
    expect(r.lines).toEqual([
      `safe-chain ${fakeBun} install --frozen-lockfile DB=${PLACEHOLDER_DB}`,
      WORKER_LINE(),
    ]);
    expect(r.out).toContain("alt-worker-run: updated");
  });

  it("fast-forwards without installing on a source-only change", () => {
    const old = git(clone, "rev-parse", "HEAD");
    pushToOrigin({ "src/a.ts": "export {};\n" });
    const r = run();
    expect(git(clone, "rev-parse", "HEAD")).not.toBe(old);
    expect(r.lines).toEqual([WORKER_LINE()]);
  });

  it("runs prisma generate on a schema change", () => {
    pushToOrigin({ "prisma/schema.prisma": "// s2\n" });
    const r = run();
    expect(r.lines).toEqual([`bun x prisma generate DB=${PLACEHOLDER_DB}`, WORKER_LINE()]);
  });

  it("skips the update on a dirty tree and still runs the worker", () => {
    const old = git(clone, "rev-parse", "HEAD");
    pushToOrigin({ "bun.lock": "lock2\n" });
    fs.writeFileSync(path.join(clone, "package.json"), '{"dirty":true}\n');
    const r = run();
    expect(git(clone, "rev-parse", "HEAD")).toBe(old);
    expect(r.lines).toEqual([WORKER_LINE()]);
    expect(r.out).toContain("alt-worker-run:");
  });

  it("skips the update when not on main", () => {
    pushToOrigin({ "bun.lock": "lock2\n" });
    git(clone, "checkout", "--quiet", "-b", "other");
    const old = git(clone, "rev-parse", "HEAD");
    const r = run();
    expect(git(clone, "rev-parse", "HEAD")).toBe(old);
    expect(r.lines).toEqual([WORKER_LINE()]);
  });

  it("skips the update when fetch fails and still runs the worker", () => {
    const old = git(clone, "rev-parse", "HEAD");
    git(clone, "remote", "set-url", "origin", path.join(tmp, "missing.git"));
    const r = run();
    expect(git(clone, "rev-parse", "HEAD")).toBe(old);
    expect(r.lines).toEqual([WORKER_LINE()]);
  });

  it("gives up on a stalled fetch and still runs the worker", async () => {
    // Accepts connections and never answers: a half-open or captive-portal fetch.
    const sockets: net.Socket[] = [];
    const server = net.createServer((s) => sockets.push(s));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as net.AddressInfo;
    try {
      const old = git(clone, "rev-parse", "HEAD");
      git(clone, "remote", "set-url", "origin", `http://127.0.0.1:${port}/origin.git`);
      const startedAt = Date.now();
      const r = run({ ALT_FETCH_STALL_SECONDS: "1" });
      expect(Date.now() - startedAt).toBeLessThan(10_000);
      expect(r.status).toBe(0);
      expect(git(clone, "rev-parse", "HEAD")).toBe(old);
      expect(r.out).toContain("fetch failed, update skipped");
      expect(r.lines).toEqual([WORKER_LINE()]);
    } finally {
      for (const s of sockets) s.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 20_000);

  it("bounds the fetch by default", () => {
    const src = fs.readFileSync(SCRIPT_SRC, "utf8");
    expect(src).toContain('FETCH_STALL_SECONDS="${ALT_FETCH_STALL_SECONDS:-30}"');
    expect(src).toMatch(/git -c http\.lowSpeedLimit=1000 -c "http\.lowSpeedTime=\$FETCH_STALL_SECONDS" fetch/);
  });

  it("rolls back when Safe Chain is missing", () => {
    const old = git(clone, "rev-parse", "HEAD");
    pushToOrigin({ "bun.lock": "lock2\n" });
    const r = run({ ALT_SAFE_CHAIN: path.join(tmp, "no-such-safe-chain") });
    expect(git(clone, "rev-parse", "HEAD")).toBe(old);
    expect(r.lines).toEqual([WORKER_LINE()]);
    expect(r.out).toContain("Safe Chain not found, update rolled back");
  });

  it("rolls back when the install fails", () => {
    const old = git(clone, "rev-parse", "HEAD");
    pushToOrigin({ "bun.lock": "lock2\n" });
    fs.writeFileSync(path.join(tmp, "fail-install"), "");
    const r = run();
    expect(git(clone, "rev-parse", "HEAD")).toBe(old);
    expect(r.out).toContain("install failed, update rolled back");
    expect(r.lines[r.lines.length - 1]).toBe(WORKER_LINE());
    // new lockfile install, then a best-effort reinstall of the old one
    expect(installLines(r.lines).length).toBe(2);
  });

  it("rolls back and regenerates the old client when prisma generate fails", () => {
    const old = git(clone, "rev-parse", "HEAD");
    pushToOrigin({ "prisma/schema.prisma": "// s2\n" });
    fs.writeFileSync(path.join(tmp, "fail-bun-once"), "");
    const r = run();
    expect(git(clone, "rev-parse", "HEAD")).toBe(old);
    expect(fs.readFileSync(path.join(clone, "prisma/schema.prisma"), "utf8")).toBe("// s1\n");
    expect(r.out).toContain("prisma generate failed, update rolled back");
    // the failed generate for the new schema, then a rebuild against the old one
    expect(r.lines).toEqual([
      `bun x prisma generate DB=${PLACEHOLDER_DB}`,
      `bun x prisma generate DB=${PLACEHOLDER_DB}`,
      WORKER_LINE(),
    ]);
  });
});
