// @vitest-environment node
/**
 * Contract for src/lib/alt-text-worker.ts (49-08 Task 2 implements against it):
 *
 *   AltCandidate = { id; altRequestedAt; altAttemptedAt; altGeneratedAt; altReviewedAt }  (Dates | null)
 *   AltWorkerIO = {
 *     listCandidates(limit, now): Promise<AltCandidate[]>;
 *     getMedium(id): Promise<Buffer>;
 *     startServer(): Promise<{ readyMs; stop(): Promise<void>; isAlive(): boolean }>;
 *     fetch: typeof fetch;
 *     writeSuggestion(id, { altText, captionSuggestion, at }, { requestedAt }): Promise<boolean>;
 *     markAttempted(id, at, { requestedAt }): Promise<void>;
 *     log(line): void;
 *     now(): Date;
 *   }
 *   AltRunSummary = { candidates; written; wouldWrite; failed; skipped; ms; readyMs | null; serverError | null }
 */
import { describe, it, expect, vi } from "vitest";
import {
  ALT_BATCH_LIMIT,
  altCandidateWhere,
  altExitCode,
  connectionErrorCode,
  isCandidate,
  runAltWorker,
  missingAltEnv,
  parseAltWorkerArgs,
  altRunReport,
  type AltCandidate,
  type AltWorkerIO,
} from "@/lib/alt-text-worker";
import { missingRegenEnv } from "@/lib/thumbnail-regen";
import { buildChatRequest } from "@/lib/alt-text-prompt";
import { ALT_VLM_BASE_URL, ALT_VLM_MODEL, AltServerError } from "@/lib/alt-text-server";

const NOW = new Date("2026-12-18T12:00:00.000Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

function cand(partial: Partial<AltCandidate> = {}): AltCandidate {
  return {
    id: "photo-secret-id-1",
    altRequestedAt: null,
    altAttemptedAt: null,
    altGeneratedAt: null,
    altReviewedAt: null,
    ...partial,
  };
}

const goodReply = (alt = "A red barn in a field", caption = "Barn day") =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ alt, caption }) } }],
    }),
    { status: 200 }
  );

const textReply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

function makeIO(candidates: AltCandidate[], overrides: Partial<AltWorkerIO> = {}) {
  const logs: string[] = [];
  const stop = vi.fn(async () => {});
  const calls: { url: string; body: string }[] = [];
  const io: AltWorkerIO = {
    listCandidates: vi.fn(async () => candidates),
    getMedium: vi.fn(async () => Buffer.from("medium-bytes")),
    startServer: vi.fn(async () => ({ readyMs: 1234, stop, isAlive: () => true })),
    fetch: vi.fn(async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), body: String(init?.body) });
      return goodReply();
    }) as unknown as typeof fetch,
    writeSuggestion: vi.fn(async () => true),
    markAttempted: vi.fn(async () => {}),
    log: (line: string) => {
      logs.push(line);
    },
    now: () => NOW,
    ...overrides,
  };
  return { io, logs, stop, calls };
}

describe("isCandidate", () => {
  it("is false when reviewed", () => {
    expect(isCandidate(cand({ altReviewedAt: hoursAgo(1), altRequestedAt: hoursAgo(1) }), NOW)).toBe(
      false
    );
  });
  it("is true when queued and never attempted", () => {
    expect(isCandidate(cand({ altRequestedAt: hoursAgo(1) }), NOW)).toBe(true);
  });
  it("is true when queued after the last attempt", () => {
    expect(
      isCandidate(
        cand({ altRequestedAt: hoursAgo(1), altAttemptedAt: hoursAgo(2), altGeneratedAt: hoursAgo(5) }),
        NOW
      )
    ).toBe(true);
  });
  it("is false when queued before a more recent attempt on a generated photo", () => {
    expect(
      isCandidate(
        cand({ altRequestedAt: hoursAgo(3), altAttemptedAt: hoursAgo(2), altGeneratedAt: hoursAgo(9) }),
        NOW
      )
    ).toBe(false);
  });
  it("is true when never generated and never attempted", () => {
    expect(isCandidate(cand(), NOW)).toBe(true);
  });
  it("is false when never generated and the last attempt is under 6 h old", () => {
    expect(isCandidate(cand({ altAttemptedAt: hoursAgo(5.9) }), NOW)).toBe(false);
  });
  it("is true again once 6 h have passed", () => {
    expect(isCandidate(cand({ altAttemptedAt: hoursAgo(6) }), NOW)).toBe(true);
    expect(isCandidate(cand({ altAttemptedAt: hoursAgo(7) }), NOW)).toBe(true);
  });
  it("is false for a generated, unqueued photo", () => {
    expect(isCandidate(cand({ altGeneratedAt: hoursAgo(10) }), NOW)).toBe(false);
  });
});

// Evaluates the small Prisma where subset altCandidateWhere uses, so the query
// and isCandidate can be checked against the same fixtures.
type Where = Record<string, unknown>;
function matches(row: Record<string, Date | string | null>, where: Where): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === "OR") return (cond as Where[]).some((w) => matches(row, w));
    const value = row[key] ?? null;
    if (cond === null) return value === null;
    const c = cond as { not?: null; lte?: Date };
    if ("not" in c) return value !== null;
    if (c.lte) return value instanceof Date && value.getTime() <= c.lte.getTime();
    throw new Error(`unhandled condition on ${key}`);
  });
}

describe("altCandidateWhere", () => {
  const fixtures: Record<string, AltCandidate> = {
    never: cand(),
    queuedNever: cand({ altRequestedAt: hoursAgo(1) }),
    queuedAfterAttempt: cand({ altRequestedAt: hoursAgo(1), altAttemptedAt: hoursAgo(2), altGeneratedAt: hoursAgo(5) }),
    cooling: cand({ altAttemptedAt: hoursAgo(5.9) }),
    cooledExactly: cand({ altAttemptedAt: hoursAgo(6) }),
    cooledLong: cand({ altAttemptedAt: hoursAgo(30) }),
    generated: cand({ altGeneratedAt: hoursAgo(10), altAttemptedAt: hoursAgo(10) }),
    reviewed: cand({ altReviewedAt: hoursAgo(1), altRequestedAt: hoursAgo(1) }),
  };

  it("excludes trashed and reviewed photos", () => {
    const where = altCandidateWhere(NOW);
    expect(where.deletedAt).toBeNull();
    expect(where.altReviewedAt).toBeNull();
  });

  it("agrees with isCandidate, cooldown included", () => {
    const where = altCandidateWhere(NOW);
    for (const [name, c] of Object.entries(fixtures)) {
      expect({ name, match: matches({ ...c, deletedAt: null }, where) }).toEqual({
        name,
        match: isCandidate(c, NOW),
      });
    }
  });

  it("keeps cooled-down failures out of the query, so they cannot fill the window", () => {
    const where = altCandidateWhere(NOW);
    const cooling = Array.from({ length: 100 }, () => cand({ altAttemptedAt: hoursAgo(1) }));
    expect(cooling.filter((c) => matches({ ...c, deletedAt: null }, where))).toEqual([]);
  });
});

describe("runAltWorker: idle", () => {
  it("never starts the server nor logs with zero candidates", async () => {
    const { io, logs } = makeIO([]);
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.startServer).not.toHaveBeenCalled();
    expect(logs).toEqual([]);
    expect(summary).toMatchObject({ candidates: 0, written: 0, failed: 0, wouldWrite: 0 });
  });

  it("treats candidates that fail isCandidate as none and logs the mismatch", async () => {
    const { io, logs } = makeIO([cand({ altReviewedAt: hoursAgo(1) })]);
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.startServer).not.toHaveBeenCalled();
    expect(logs).toEqual(["candidate filter dropped 1 of 1 listed"]);
    expect(summary.candidates).toBe(0);
  });
});

describe("runAltWorker: ordering and limit", () => {
  it("asks listCandidates for the limit and processes queued first, oldest request first", async () => {
    const order: string[] = [];
    const list = [
      cand({ id: "never" }),
      cand({ id: "q-new", altRequestedAt: hoursAgo(1), altGeneratedAt: hoursAgo(50) }),
      cand({ id: "q-old", altRequestedAt: hoursAgo(5), altGeneratedAt: hoursAgo(50) }),
    ];
    const { io } = makeIO(list, {
      getMedium: vi.fn(async (id: string) => {
        order.push(id);
        return Buffer.from("x");
      }),
    });
    await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.listCandidates).toHaveBeenCalledWith(25, NOW);
    expect(order).toEqual(["q-old", "q-new", "never"]);
  });

  it("processes at most limit", async () => {
    const list = Array.from({ length: 5 }, (_, i) => cand({ id: `p${i}` }));
    const { io } = makeIO(list);
    const summary = await runAltWorker(io, { dryRun: false, limit: 2 });
    expect(io.getMedium).toHaveBeenCalledTimes(2);
    expect(summary.candidates).toBe(2);
  });
});

describe("runAltWorker: request", () => {
  it("posts the medium as base64 WebP with no candidate fields", async () => {
    const { io, calls } = makeIO([cand()]);
    await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${ALT_VLM_BASE_URL}/v1/chat/completions`);
    const expected = buildChatRequest({
      dataUrl: "data:image/webp;base64," + Buffer.from("medium-bytes").toString("base64"),
      model: ALT_VLM_MODEL,
    });
    expect(JSON.parse(calls[0].body)).toEqual(JSON.parse(JSON.stringify(expected)));
    expect(calls[0].body).not.toContain("photo-secret-id-1");
  });

  it("retries once without response_format after a 400", async () => {
    const bodies: string[] = [];
    const fetchFn = vi.fn(async (_u: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body));
      return bodies.length === 1 ? new Response("no", { status: 400 }) : goodReply();
    }) as unknown as typeof fetch;
    const { io } = makeIO([cand()], { fetch: fetchFn });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(bodies).toHaveLength(2);
    expect(JSON.parse(bodies[0]).response_format).toBeDefined();
    expect(JSON.parse(bodies[1]).response_format).toBeUndefined();
    expect(summary.written).toBe(1);
  });

  it("retries once without response_format after a 422", async () => {
    let n = 0;
    const fetchFn = vi.fn(async () =>
      ++n === 1 ? new Response("no", { status: 422 }) : goodReply()
    ) as unknown as typeof fetch;
    const { io } = makeIO([cand()], { fetch: fetchFn });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(summary.written).toBe(1);
  });

  it("retries once with the nudge on unparsable content", async () => {
    const bodies: string[] = [];
    const fetchFn = vi.fn(async (_u: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body));
      return bodies.length === 1 ? textReply("not json at all") : goodReply();
    }) as unknown as typeof fetch;
    const { io } = makeIO([cand()], { fetch: fetchFn });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toBe(
      JSON.stringify(
        buildChatRequest({
          dataUrl: "data:image/webp;base64," + Buffer.from("medium-bytes").toString("base64"),
          model: ALT_VLM_MODEL,
          nudge: true,
        })
      )
    );
    expect(summary.written).toBe(1);
  });

  it("counts a photo failed when both attempts are unparsable", async () => {
    const fetchFn = vi.fn(async () => textReply("nope")) as unknown as typeof fetch;
    const { io, logs } = makeIO([cand()], { fetch: fetchFn });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(summary.failed).toBe(1);
    expect(io.writeSuggestion).not.toHaveBeenCalled();
    expect(io.markAttempted).toHaveBeenCalledTimes(1);
    expect(logs).toContain("photo 1/1 failed: UNPARSABLE");
  });
});

describe("runAltWorker: writes", () => {
  it("writes a success with the guard and the clock", async () => {
    const requested = hoursAgo(2);
    const { io } = makeIO([cand({ altRequestedAt: requested, altGeneratedAt: hoursAgo(40) })]);
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.writeSuggestion).toHaveBeenCalledTimes(1);
    expect(io.writeSuggestion).toHaveBeenCalledWith(
      "photo-secret-id-1",
      { altText: "A red barn in a field", captionSuggestion: "Barn day", at: NOW },
      { requestedAt: requested }
    );
    expect(io.markAttempted).not.toHaveBeenCalled();
    expect(summary.written).toBe(1);
  });

  it("counts a false guard as skipped, not failed", async () => {
    const { io } = makeIO([cand()], { writeSuggestion: vi.fn(async () => false) });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(summary).toMatchObject({ skipped: 1, failed: 0, written: 0 });
    expect(io.markAttempted).not.toHaveBeenCalled();
  });

  it("marks attempted and continues when getMedium throws", async () => {
    const getMedium = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("host.example"), { code: "NoSuchKey" }))
      .mockResolvedValue(Buffer.from("ok"));
    const requested = hoursAgo(1);
    const { io, logs } = makeIO(
      [cand({ id: "a", altRequestedAt: requested, altGeneratedAt: hoursAgo(9) }), cand({ id: "b" })],
      { getMedium }
    );
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.markAttempted).toHaveBeenCalledWith("a", NOW, { requestedAt: requested });
    expect(io.writeSuggestion).toHaveBeenCalledTimes(1);
    expect(summary).toMatchObject({ failed: 1, written: 1 });
    expect(logs).toContain("photo 1/2 failed: NoSuchKey");
  });

  it("marks attempted when fetch throws", async () => {
    const fetchFn = vi.fn(async () => {
      throw Object.assign(new Error("timeout host"), { name: "TimeoutError" });
    }) as unknown as typeof fetch;
    const { io, logs } = makeIO([cand()], { fetch: fetchFn });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(summary.failed).toBe(1);
    expect(io.markAttempted).toHaveBeenCalledTimes(1);
    expect(logs).toContain("photo 1/1 failed: TimeoutError");
  });

  it("logs a mark failure and keeps going", async () => {
    const fetchFn = vi.fn(async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    const { io, logs } = makeIO([cand({ id: "a" }), cand({ id: "b" })], {
      fetch: fetchFn,
      markAttempted: vi.fn(async () => {
        throw Object.assign(new Error("db"), { code: "P1001" });
      }),
    });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(summary.failed).toBe(2);
    expect(logs).toContain("photo 1/2 failed: HTTP_500");
    expect(logs).toContain("photo 1/2 mark failed: P1001");
  });
});

describe("runAltWorker: infrastructure failures", () => {
  const three = () => [
    cand({ id: "a" }),
    cand({ id: "b", altRequestedAt: hoursAgo(1), altGeneratedAt: hoursAgo(9) }),
    cand({ id: "c" }),
  ];

  it("stops the batch without marking when the vision server has exited", async () => {
    let alive = true;
    let n = 0;
    const fetchFn = vi.fn(async () => {
      if (++n === 1) return goodReply();
      throw Object.assign(new Error("connect 127.0.0.1"), { code: "ConnectionRefused" });
    }) as unknown as typeof fetch;
    const { io, logs, stop } = makeIO(three(), {
      fetch: fetchFn,
      startServer: vi.fn(async () => ({ readyMs: 1, stop, isAlive: () => alive })),
      writeSuggestion: vi.fn(async () => {
        alive = false; // the model process dies after the first photo
        return true;
      }),
    });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.markAttempted).not.toHaveBeenCalled();
    expect(io.getMedium).toHaveBeenCalledTimes(2);
    expect(summary).toMatchObject({ written: 1, failed: 2 });
    expect(logs).toContain("run stopped at photo 2/3: EXITED");
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("stops without marking when R2 is unreachable", async () => {
    const getMedium = vi.fn(async () => {
      throw Object.assign(new Error("getaddrinfo ENOTFOUND r2.example"), { code: "ENOTFOUND" });
    });
    const { io, logs } = makeIO(three(), { getMedium });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(getMedium).toHaveBeenCalledTimes(1);
    expect(io.markAttempted).not.toHaveBeenCalled();
    expect(summary.failed).toBe(3);
    expect(logs).toContain("run stopped at photo 1/3: ENOTFOUND");
  });

  it("reads the code from an undici-style cause", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("fetch failed", { cause: Object.assign(new Error("x"), { code: "ECONNRESET" }) });
    }) as unknown as typeof fetch;
    const { io, logs } = makeIO(three(), { fetch: fetchFn });
    await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.markAttempted).not.toHaveBeenCalled();
    expect(logs).toContain("run stopped at photo 1/3: ECONNRESET");
  });

  it("connectionErrorCode ignores per-photo failures", () => {
    expect(connectionErrorCode(Object.assign(new Error("x"), { code: "NoSuchKey" }))).toBeNull();
    expect(connectionErrorCode(Object.assign(new Error("x"), { name: "TimeoutError" }))).toBeNull();
    expect(connectionErrorCode(new Error("UNPARSABLE"))).toBeNull();
    expect(connectionErrorCode(null)).toBeNull();
  });
});

describe("runAltWorker: dry run", () => {
  it("generates and logs lengths but writes nothing", async () => {
    const { io, logs } = makeIO([cand()]);
    const summary = await runAltWorker(io, { dryRun: true, limit: 25 });
    expect(io.writeSuggestion).not.toHaveBeenCalled();
    expect(io.markAttempted).not.toHaveBeenCalled();
    expect(logs).toContain("would write photo 1/1: alt 21 chars, caption 8 chars");
    expect(summary).toMatchObject({ wouldWrite: 1, written: 0 });
  });

  it("does not mark attempted on a dry-run failure", async () => {
    const fetchFn = vi.fn(async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    const { io } = makeIO([cand()], { fetch: fetchFn });
    const summary = await runAltWorker(io, { dryRun: true, limit: 25 });
    expect(io.markAttempted).not.toHaveBeenCalled();
    expect(summary.failed).toBe(1);
  });
});

describe("runAltWorker: server lifecycle", () => {
  it("starts the server once, after listing and before the first fetch, and stops once", async () => {
    const events: string[] = [];
    const stop = vi.fn(async () => {
      events.push("stop");
    });
    const { io } = makeIO([cand({ id: "a" }), cand({ id: "b" })], {
      listCandidates: vi.fn(async () => {
        events.push("list");
        return [cand({ id: "a" }), cand({ id: "b" })];
      }),
      startServer: vi.fn(async () => {
        events.push("start");
        return { readyMs: 5, stop, isAlive: () => true };
      }),
      fetch: vi.fn(async () => {
        events.push("fetch");
        return goodReply();
      }) as unknown as typeof fetch,
    });
    await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(io.startServer).toHaveBeenCalledTimes(1);
    expect(events.slice(0, 3)).toEqual(["list", "start", "fetch"]);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(events.at(-1)).toBe("stop");
  });

  it("stops the server when a fetch throws", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("boom");
    }) as unknown as typeof fetch;
    const { io, stop } = makeIO([cand()], { fetch: fetchFn });
    await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("stops the server when getMedium throws", async () => {
    const { io, stop } = makeIO([cand()], {
      getMedium: vi.fn(async () => {
        throw new Error("x");
      }),
    });
    await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("returns untouched, logs the code and reports the server error when it cannot start", async () => {
    let t = NOW.getTime();
    const { io, logs } = makeIO([cand()], {
      startServer: vi.fn(async () => {
        t += 1500;
        throw new AltServerError("PORT_BUSY");
      }),
      now: () => new Date(t),
    });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(logs).toContain("vision server not started: PORT_BUSY");
    expect(io.getMedium).not.toHaveBeenCalled();
    expect(io.writeSuggestion).not.toHaveBeenCalled();
    expect(io.markAttempted).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ written: 0, failed: 0, serverError: "PORT_BUSY", ms: 1500 });
    expect(altExitCode(summary)).toBe(1);
  });

  it("a run whose server started reports no server error", async () => {
    const { io } = makeIO([cand()]);
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(summary.serverError).toBeNull();
    expect(altExitCode(summary)).toBe(0);
  });
});

describe("runAltWorker: logging", () => {
  it("leaves the summary to the CLI and never logs ids, alt text, captions or keys", async () => {
    const { io, logs } = makeIO([cand(), cand({ id: "photo-secret-id-2" })], {
      fetch: vi
        .fn()
        .mockResolvedValueOnce(goodReply("Secret alt words", "Secret caption"))
        .mockResolvedValueOnce(new Response("x", { status: 500 })) as unknown as typeof fetch,
    });
    const summary = await runAltWorker(io, { dryRun: false, limit: 25 });
    expect(logs).toEqual(["photo 2/2 failed: HTTP_500"]);
    expect(altRunReport({ dryRun: false, quiet: true }).after(summary)).toBe(
      "candidates=2 written=1 wouldWrite=0 failed=1 skipped=0 ms=0 readyMs=1234"
    );
    for (const line of logs) {
      expect(line).not.toContain("photo-secret-id");
      expect(line).not.toContain("Secret");
      expect(line).not.toContain("originals/");
      expect(line).not.toContain("derived/");
    }
  });
});

describe("altExitCode", () => {
  const base = { candidates: 1, written: 1, wouldWrite: 0, failed: 0, skipped: 0, ms: 1, readyMs: 1, serverError: null };
  it("is 0 for a clean run and an idle run", () => {
    expect(altExitCode(base)).toBe(0);
    expect(altExitCode({ ...base, candidates: 0, written: 0, readyMs: null })).toBe(0);
  });
  it("is 1 when a photo failed or the server did not start", () => {
    expect(altExitCode({ ...base, failed: 1 })).toBe(1);
    expect(altExitCode({ ...base, written: 0, readyMs: null, serverError: "READY_TIMEOUT" })).toBe(1);
  });
});

describe("missingAltEnv", () => {
  it("matches the regen env check", () => {
    expect(missingAltEnv({})).toEqual(missingRegenEnv({}));
    expect(missingAltEnv({}).length).toBeGreaterThan(0);
  });
});

describe("parseAltWorkerArgs", () => {
  it("defaults to a loud write run at the batch limit", () => {
    expect(parseAltWorkerArgs([])).toEqual({ dryRun: false, limit: ALT_BATCH_LIMIT, quiet: false });
  });

  it("reads --dry-run, --limit, --quiet and ignores a -- separator", () => {
    expect(parseAltWorkerArgs(["--", "--dry-run", "--limit", "3", "--quiet"])).toEqual({
      dryRun: true,
      limit: 3,
      quiet: true,
    });
  });

  it("rejects unknown flags and bad limits", () => {
    for (const argv of [["--verbose"], ["--limit"], ["--limit", "0"], ["--limit", "x"], ["--limit", String(ALT_BATCH_LIMIT + 1)]]) {
      expect(parseAltWorkerArgs(argv)).toBeNull();
    }
  });
});

describe("altRunReport", () => {
  const summary = (candidates: number) => ({
    candidates,
    written: candidates,
    wouldWrite: 0,
    failed: 0,
    skipped: 0,
    ms: 7,
    readyMs: null,
    serverError: null,
  });

  it("prints the mode before and the counts after a normal run", () => {
    const r = altRunReport({ dryRun: true, quiet: false });
    expect(r.before).toBe("Mode: dry run (no writes)");
    expect(r.after(summary(0))).toBe("candidates=0 written=0 wouldWrite=0 failed=0 skipped=0 ms=7");
    expect(altRunReport({ dryRun: false, quiet: false }).before).toBe("Mode: write suggestions");
  });

  it("a quiet idle run prints nothing; a quiet run with work prints its counts", () => {
    const r = altRunReport({ dryRun: false, quiet: true });
    expect(r.before).toBeNull();
    expect(r.after(summary(0))).toBeNull();
    expect(r.after(summary(2))).toBe("candidates=2 written=2 wouldWrite=0 failed=0 skipped=0 ms=7");
    expect(r.after({ ...summary(2), readyMs: 900 })).toBe(
      "candidates=2 written=2 wouldWrite=0 failed=0 skipped=0 ms=7 readyMs=900"
    );
  });
});
