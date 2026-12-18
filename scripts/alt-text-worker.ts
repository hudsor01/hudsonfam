/**
 * Phase 49 (D-01, D-03, D-14, D-15) — alt-text worker
 *
 * Generates alt text suggestions for photos with the local vision model and
 * stores them for owner review. Runs on the owner's Mac from the dedicated
 * `main` clone (49-21), every 15 minutes through launchd (49-23).
 *
 * Usage: bun run alt:generate [--dry-run] [--limit N]
 *
 * A `--` separator is ignored. Requires DB and R2 env, loaded from the main
 * checkout's .env.local with `--env-file`. The vision server binds
 * 127.0.0.1:8082 and lives only for this run; the general-chat job is never
 * touched. Exits 1 when any photo failed, 0 otherwise.
 *
 * Writes are guarded updateMany calls (not reviewed, not trashed, queue
 * request unchanged), so a review or re-queue made meanwhile always wins. The
 * worker cannot call updateTag, so public pages pick up new alt text within
 * their cache life (hours): the D-16 lag, documented in 49-15.
 */

import { GetObjectCommand } from "@aws-sdk/client-s3";
import { spawn } from "node:child_process";
import { closeSync, existsSync, openSync } from "node:fs";
import { createConnection } from "node:net";
import { homedir, tmpdir } from "node:os";
import type { Readable } from "node:stream";
import prisma from "../src/lib/prisma";
import { getS3Client, resolveImageKey } from "../src/lib/images";
import { NOT_DELETED } from "../src/lib/soft-delete";
import { errorCode } from "../src/lib/error-summary";
import {
  ALT_BATCH_LIMIT,
  missingAltEnv,
  runAltWorker,
  type AltWorkerIO,
} from "../src/lib/alt-text-worker";
import {
  AltServerError,
  startVisionServer,
  vlmPythonPath,
  type ServerDeps,
} from "../src/lib/alt-text-server";

const USAGE = "Usage: bun run alt:generate [--dry-run] [--limit N]";

function parseArgs(argv: string[]): { dryRun: boolean; limit: number } | null {
  let dryRun = false;
  let limit = ALT_BATCH_LIMIT;
  const args = argv.filter((a) => a !== "--");
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--dry-run") {
      dryRun = true;
    } else if (a === "--limit") {
      const raw = args[++i];
      if (raw === undefined || !/^\d+$/.test(raw)) return null;
      limit = Number(raw);
      if (limit < 1 || limit > ALT_BATCH_LIMIT) return null;
    } else {
      return null;
    }
  }
  return { dryRun, limit };
}

function probePort(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const done = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(1000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

function buildServerDeps(): ServerDeps {
  const home = homedir();
  return {
    spawn(cmd, args, env) {
      if (!existsSync(vlmPythonPath(home))) throw new AltServerError("VLM_NOT_INSTALLED");
      // Model output only; never inherit the parent's stdio.
      const fd = openSync(`${tmpdir()}/hudsonfam-alt-vlm.log`, "a");
      try {
        const child = spawn(cmd, args, {
          stdio: ["ignore", fd, fd],
          env: env as NodeJS.ProcessEnv,
        });
        return {
          kill: (signal) => {
            child.kill(signal);
          },
          exited: new Promise((resolve) => child.once("exit", (code) => resolve(code))),
        };
      } finally {
        closeSync(fd);
      }
    },
    probePort,
    fetch: globalThis.fetch,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
    log: (line) => console.log(line),
  };
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (!parsed) {
    console.error(USAGE);
    process.exit(1);
  }
  const missing = missingAltEnv(process.env);
  if (missing.length > 0) {
    // Names only, never values.
    console.error(`Missing required env: ${missing.join(", ")}. Pass --env-file with the main checkout's .env.local.`);
    process.exit(1);
  }

  const home = homedir();
  const serverDeps = buildServerDeps();
  let activeStop: (() => Promise<void>) | null = null;

  const onSignal = (code: number) => () => {
    const stop = activeStop;
    void (stop ? stop() : Promise.resolve()).finally(() => process.exit(code));
  };
  process.on("SIGINT", onSignal(130));
  process.on("SIGTERM", onSignal(143));

  const io: AltWorkerIO = {
    listCandidates(limit) {
      // Over-fetch: the pure candidate rule drops cooled-down photos afterwards.
      return prisma.photo.findMany({
        where: {
          ...NOT_DELETED,
          altReviewedAt: null,
          OR: [{ altRequestedAt: { not: null } }, { altGeneratedAt: null }],
        },
        select: {
          id: true,
          altRequestedAt: true,
          altAttemptedAt: true,
          altGeneratedAt: true,
          altReviewedAt: true,
        },
        orderBy: [{ altRequestedAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
        take: limit * 4,
      });
    },
    async getMedium(id) {
      const resp = await getS3Client().send(
        new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: resolveImageKey(id, "medium") })
      );
      const chunks: Buffer[] = [];
      for await (const chunk of resp.Body as Readable) chunks.push(Buffer.from(chunk));
      return Buffer.concat(chunks);
    },
    async startServer() {
      const server = await startVisionServer(serverDeps, {
        python: vlmPythonPath(home),
        home,
        path: "/usr/bin:/bin",
      });
      activeStop = server.stop;
      return server;
    },
    fetch: globalThis.fetch,
    async writeSuggestion(id, data, guard) {
      const res = await prisma.photo.updateMany({
        where: { id, ...NOT_DELETED, altReviewedAt: null, altRequestedAt: guard.requestedAt },
        data: {
          altText: data.altText,
          captionSuggestion: data.captionSuggestion,
          altGeneratedAt: data.at,
          altAttemptedAt: data.at,
          altRequestedAt: null,
        },
      });
      return res.count === 1;
    },
    async markAttempted(id, at, guard) {
      await prisma.photo.updateMany({
        where: { id, ...NOT_DELETED, altReviewedAt: null, altRequestedAt: guard.requestedAt },
        data: { altAttemptedAt: at, altRequestedAt: null },
      });
    },
    log: (line) => console.log(line),
    now: () => new Date(),
  };

  console.log(parsed.dryRun ? "Mode: dry run (no writes)" : "Mode: write suggestions");
  try {
    const summary = await runAltWorker(io, parsed);
    console.log(
      `candidates=${summary.candidates} written=${summary.written} wouldWrite=${summary.wouldWrite} failed=${summary.failed} skipped=${summary.skipped} ms=${summary.ms}`
    );
    process.exitCode = summary.failed > 0 ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  // Code only: Prisma and SDK messages can embed the Neon or R2 host.
  console.error(`alt-text-worker failed: ${errorCode(err)}`);
  process.exit(1);
});
