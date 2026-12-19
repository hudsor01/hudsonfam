/**
 * Phase 49 alt-text worker core (D-01..D-03, D-06, D-08, D-14, D-17).
 *
 * The pure half: decisions and orchestration over injected IO. The script
 * `scripts/alt-text-worker.ts` (49-11) supplies Prisma, R2, spawn and fetch.
 * Candidate selection lives here twice, side by side: `altCandidateWhere` is the
 * Prisma where the script queries with (so `take` counts only real candidates,
 * cooled-down failures included in the filter), and `isCandidate` is the same
 * rule in JS, kept as a safety post-filter. Change them together.
 */

import { errorCode } from "@/lib/error-summary";
import { NOT_DELETED } from "@/lib/soft-delete";
import { buildChatRequest, parseModelContent } from "@/lib/alt-text-prompt";
import {
  ALT_REQUEST_TIMEOUT_MS,
  ALT_VLM_BASE_URL,
  ALT_VLM_MODEL,
  AltServerError,
  type VisionServer,
} from "@/lib/alt-text-server";
import { REGEN_REQUIRED_ENV, missingRegenEnv } from "@/lib/thumbnail-regen";

export const ALT_BATCH_LIMIT = 25;
export const ALT_FAILURE_COOLDOWN_HOURS = 6;
export const ALT_REQUIRED_ENV = REGEN_REQUIRED_ENV;
export const missingAltEnv = missingRegenEnv;

export type AltCandidate = {
  id: string;
  altRequestedAt: Date | null;
  altAttemptedAt: Date | null;
  altGeneratedAt: Date | null;
  altReviewedAt: Date | null;
};

export type AltWorkerIO = {
  listCandidates(limit: number, now: Date): Promise<AltCandidate[]>;
  getMedium(id: string): Promise<Buffer>;
  startServer(): Promise<VisionServer>;
  fetch: typeof fetch;
  writeSuggestion(
    id: string,
    data: { altText: string; captionSuggestion: string; at: Date },
    guard: { requestedAt: Date | null }
  ): Promise<boolean>;
  markAttempted(id: string, at: Date, guard: { requestedAt: Date | null }): Promise<void>;
  log(line: string): void;
  now(): Date;
};

export type AltRunSummary = {
  candidates: number;
  written: number;
  wouldWrite: number;
  failed: number;
  skipped: number;
  ms: number;
  readyMs: number | null;
  /** Set when the vision server did not start (PORT_BUSY, EXITED, ...); no photo was tried. */
  serverError: string | null;
};

/** Process exit code: 1 when any photo failed or the vision server did not start. */
export function altExitCode(summary: AltRunSummary): 0 | 1 {
  return summary.failed > 0 || summary.serverError !== null ? 1 : 0;
}

export type AltWorkerArgs = { dryRun: boolean; limit: number; quiet: boolean };

/** CLI flags: --dry-run, --limit N (1..ALT_BATCH_LIMIT), --quiet; a `--` separator is ignored. Null means usage error. */
export function parseAltWorkerArgs(argv: string[]): AltWorkerArgs | null {
  const parsed: AltWorkerArgs = { dryRun: false, limit: ALT_BATCH_LIMIT, quiet: false };
  const args = argv.filter((a) => a !== "--");
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--dry-run") {
      parsed.dryRun = true;
    } else if (a === "--quiet") {
      parsed.quiet = true;
    } else if (a === "--limit") {
      const raw = args[++i];
      if (raw === undefined || !/^\d+$/.test(raw)) return null;
      parsed.limit = Number(raw);
      if (parsed.limit < 1 || parsed.limit > ALT_BATCH_LIMIT) return null;
    } else {
      return null;
    }
  }
  return parsed;
}

/**
 * The CLI's own lines around a run, including the run's only summary line.
 * `--quiet` (the launchd schedule, every 15 minutes) prints nothing when there
 * was nothing to do, so the log only grows when photos were processed.
 */
export function altRunReport(opts: { dryRun: boolean; quiet: boolean }): {
  before: string | null;
  after(summary: AltRunSummary): string | null;
} {
  return {
    before: opts.quiet ? null : opts.dryRun ? "Mode: dry run (no writes)" : "Mode: write suggestions",
    after(summary) {
      if (opts.quiet && summary.candidates === 0) return null;
      const ready = summary.readyMs === null ? "" : ` readyMs=${summary.readyMs}`;
      return `candidates=${summary.candidates} written=${summary.written} wouldWrite=${summary.wouldWrite} failed=${summary.failed} skipped=${summary.skipped} ms=${summary.ms}${ready}`;
    },
  };
}

type ParsedAlt = NonNullable<ReturnType<typeof parseModelContent>>;

const HOUR_MS = 3_600_000;

/** Queued for (re)generation, and not yet attempted since being queued. */
function isQueued(c: AltCandidate): boolean {
  if (!c.altRequestedAt) return false;
  return !c.altAttemptedAt || c.altAttemptedAt.getTime() < c.altRequestedAt.getTime();
}

/**
 * The candidate rule as a Prisma `where` for `photo.findMany`: not trashed, not
 * reviewed, and either queued or never generated and outside the failure
 * cooldown. The cooldown is in the query so a window full of recent failures
 * can never hide newer photos.
 */
export function altCandidateWhere(now: Date) {
  const cutoff = new Date(now.getTime() - ALT_FAILURE_COOLDOWN_HOURS * HOUR_MS);
  return {
    ...NOT_DELETED,
    altReviewedAt: null,
    OR: [
      { altRequestedAt: { not: null } },
      {
        altGeneratedAt: null,
        OR: [{ altAttemptedAt: null }, { altAttemptedAt: { lte: cutoff } }],
      },
    ],
  };
}

export function isCandidate(c: AltCandidate, now: Date): boolean {
  if (c.altReviewedAt) return false;
  if (isQueued(c)) return true;
  if (c.altGeneratedAt) return false;
  if (!c.altAttemptedAt) return true;
  return now.getTime() - c.altAttemptedAt.getTime() >= ALT_FAILURE_COOLDOWN_HOURS * HOUR_MS;
}

/** Queued photos first (oldest request first), then never-generated ones in input order. */
export function orderCandidates(list: AltCandidate[]): AltCandidate[] {
  const queued = list
    .filter((c) => c.altRequestedAt)
    .sort((a, b) => (a.altRequestedAt as Date).getTime() - (b.altRequestedAt as Date).getTime());
  const rest = list.filter((c) => !c.altRequestedAt);
  return [...queued, ...rest];
}

/**
 * Network failure codes (Node, undici, Bun fetch). One of these means the
 * vision server or R2 is unreachable, not that this photo is bad.
 */
const CONNECTION_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "ENETDOWN",
  "EPIPE",
  "UND_ERR_SOCKET",
  "UND_ERR_CONNECT_TIMEOUT",
  "ConnectionRefused",
  "ConnectionClosed",
  "FailedToOpenSocket",
]);

/** The connection code on the error or its cause, or null for a per-photo failure. */
export function connectionErrorCode(err: unknown): string | null {
  for (let e: unknown = err, depth = 0; e && typeof e === "object" && depth < 3; depth++) {
    const code = errorCode(e);
    if (CONNECTION_CODES.has(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return null;
}

function coded(code: string): Error {
  return Object.assign(new Error(code), { code });
}

async function postOnce(
  io: AltWorkerIO,
  dataUrl: string,
  opts: { withResponseFormat: boolean; nudge: boolean }
): Promise<{ status: number; content: string }> {
  const body = buildChatRequest({ dataUrl, model: ALT_VLM_MODEL, ...opts });
  const res = await io.fetch(`${ALT_VLM_BASE_URL}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ALT_REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) return { status: res.status, content: "" };
  let content = "";
  try {
    const json = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const c = json.choices?.[0]?.message?.content;
    if (typeof c === "string") content = c;
  } catch {
    content = "";
  }
  return { status: res.status, content };
}

/** One 4xx fallback (no response_format) and one nudge retry per photo (A1, A2). */
async function requestAlt(
  io: AltWorkerIO,
  dataUrl: string
): Promise<ParsedAlt> {
  let withResponseFormat = true;
  let nudge = false;
  let reply = await postOnce(io, dataUrl, { withResponseFormat, nudge });
  if (reply.status >= 400 && reply.status < 500) {
    withResponseFormat = false;
    reply = await postOnce(io, dataUrl, { withResponseFormat, nudge });
  }
  if (reply.status < 200 || reply.status >= 300) throw coded(`HTTP_${reply.status}`);
  const first = parseModelContent(reply.content);
  if (first) return first;
  nudge = true;
  reply = await postOnce(io, dataUrl, { withResponseFormat, nudge });
  if (reply.status < 200 || reply.status >= 300) throw coded(`HTTP_${reply.status}`);
  const second = parseModelContent(reply.content);
  if (!second) throw coded("UNPARSABLE");
  return second;
}

export async function runAltWorker(
  io: AltWorkerIO,
  opts: { dryRun: boolean; limit: number }
): Promise<AltRunSummary> {
  const startedAt = io.now().getTime();
  const summary: AltRunSummary = {
    candidates: 0,
    written: 0,
    wouldWrite: 0,
    failed: 0,
    skipped: 0,
    ms: 0,
    readyMs: null,
    serverError: null,
  };

  const now = io.now();
  const listed = await io.listCandidates(opts.limit, now);
  const batch = orderCandidates(listed.filter((c) => isCandidate(c, now))).slice(0, opts.limit);
  // The query already applies the rule, so a drop means the two disagree.
  const dropped = listed.length - batch.length;
  if (dropped > 0) io.log(`candidate filter dropped ${dropped} of ${listed.length} listed`);
  summary.candidates = batch.length;
  if (batch.length === 0) return summary;

  let server: VisionServer;
  try {
    server = await io.startServer();
  } catch (err) {
    summary.serverError = err instanceof AltServerError ? err.code : errorCode(err);
    summary.ms = io.now().getTime() - startedAt;
    io.log(`vision server not started: ${summary.serverError}`);
    return summary;
  }
  summary.readyMs = server.readyMs;

  try {
    const total = batch.length;
    for (const [idx, c] of batch.entries()) {
      const i = idx + 1;
      try {
        const medium = await io.getMedium(c.id);
        const dataUrl = `data:image/webp;base64,${medium.toString("base64")}`;
        const { alt, caption } = await requestAlt(io, dataUrl);
        if (opts.dryRun) {
          summary.wouldWrite++;
          io.log(
            `would write photo ${i}/${total}: alt ${alt.length} chars, caption ${caption.length} chars`
          );
          continue;
        }
        const at = io.now();
        const wrote = await io.writeSuggestion(
          c.id,
          { altText: alt, captionSuggestion: caption, at },
          { requestedAt: c.altRequestedAt }
        );
        if (wrote) summary.written++;
        else summary.skipped++;
      } catch (err) {
        // Infrastructure down: stop without marking, so queued requests and the
        // never-generated rows keep their place for the next run.
        const lost = !server.isAlive() ? "EXITED" : connectionErrorCode(err);
        if (lost) {
          summary.failed += total - idx;
          io.log(`run stopped at photo ${i}/${total}: ${lost}`);
          break;
        }
        summary.failed++;
        io.log(`photo ${i}/${total} failed: ${errorCode(err)}`);
        if (opts.dryRun) continue;
        try {
          await io.markAttempted(c.id, io.now(), { requestedAt: c.altRequestedAt });
        } catch (markErr) {
          io.log(`photo ${i}/${total} mark failed: ${errorCode(markErr)}`);
        }
      }
    }
  } finally {
    await server.stop();
  }

  // No summary line here: the CLI prints the one per-run summary (altRunReport).
  summary.ms = io.now().getTime() - startedAt;
  return summary;
}
