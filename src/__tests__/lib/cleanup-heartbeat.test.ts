// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

const send = vi.fn();
vi.mock("@/lib/images", () => ({ getS3Client: () => ({ send }) }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

import { CLEANUP_STALE_MS, isCleanupCurrent, recordCleanupSuccess } from "@/lib/cleanup-heartbeat";
import { SWEEP_PREFIXES } from "@/lib/r2-sweep";
import { GET } from "@/app/api/health/trash-cleanup/route";

const HOUR = 60 * 60 * 1000;
const ago = (ms: number) => ({ LastModified: new Date(Date.now() - ms) });

beforeEach(() => {
  send.mockReset();
  vi.stubEnv("R2_BUCKET", "test-bucket");
});

describe("cleanup heartbeat", () => {
  it("writes one object, outside the folders the orphan sweep deletes from", async () => {
    send.mockResolvedValue({});
    await recordCleanupSuccess();
    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input.Bucket).toBe("test-bucket");
    for (const prefix of SWEEP_PREFIXES) expect(command.input.Key.startsWith(prefix)).toBe(false);

    send.mockResolvedValue(ago(0));
    await isCleanupCurrent();
    const read = send.mock.calls[1][0];
    expect(read).toBeInstanceOf(HeadObjectCommand);
    expect(read.input.Key).toBe(command.input.Key);
  });

  it("tolerates one missed daily run, not two", async () => {
    expect(CLEANUP_STALE_MS).toBe(49 * HOUR);
    send.mockResolvedValue(ago(26 * HOUR));
    expect(await isCleanupCurrent()).toBe(true);
    send.mockResolvedValue(ago(50 * HOUR));
    expect(await isCleanupCurrent()).toBe(false);
  });

  it("is not current when no run was ever recorded", async () => {
    send.mockRejectedValue(Object.assign(new Error("x"), { name: "NotFound" }));
    expect(await isCleanupCurrent()).toBe(false);
  });
});

describe("GET /api/health/trash-cleanup", () => {
  it("answers ok, briefly cached", async () => {
    send.mockResolvedValue(ago(HOUR));
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.get("Vercel-CDN-Cache-Control")).toBe("public, max-age=300");
  });

  it("answers 503 stale, never cached", async () => {
    send.mockResolvedValue(ago(72 * HOUR));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "stale" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers 503 unknown with no details when storage cannot be read", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    send.mockRejectedValue(Object.assign(new Error("https://host.example"), { name: "TimeoutError" }));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unknown" });
    expect(err).toHaveBeenCalledWith("trash-cleanup status: read failed", { code: "TimeoutError" });
  });
});
